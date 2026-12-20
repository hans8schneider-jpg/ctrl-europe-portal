import { Fragment, useState, useEffect, useRef, useCallback, useMemo } from 'react'

import { supabase } from '../supabase'

import { ChatUserAvatar } from './ChatUserAvatar'
import { ChatMessageAttachments } from './ChatMessageAttachments'
import { MemberModal } from './MemberModal'

import { autosizeTextarea, cn, getInitials, isUserOnline } from '../lib/utils'
import { useAppData } from '../context/AppDataContext'

import { canEditMessage, formatChatDayLabel, formatMessageTimeLabel, messageDayKey } from '../lib/format'
import { buildReplySnapshot } from '../lib/messageReply'
import { MessageReplyQuote, ReplyComposerBanner } from './MessageReplyQuote'
import { PinnedMessageBanner } from './PinnedMessageBanner'
import { RichText } from './RichText'
import { IconCopy, IconMore, IconPaperclip, IconPencil, IconPin, IconReply, IconSend, IconTrash } from './icons/NavIcons'
import { MessageActionSheet, SwipeableMessage } from './MessageGestures'

import {
  MAX_ATTACHMENTS_PER_MESSAGE,
  removeChatAttachments,
  uploadChatAttachments,
  validateChatAttachment,
} from '../lib/chatAttachments'
import { createNotification, buildChatNotification, buildMentionNotification } from '../lib/notifications'

function currentUserMentionKey(name) {
  return name.replace(/\s/g, '').toLowerCase()
}

function messageMentionsUser(text, profileName) {
  if (!text || !profileName) return false
  const me = currentUserMentionKey(profileName)
  return text.split(/(@\S+)/g).some(part => {
    if (!/^@\S+$/.test(part)) return false
    const key = part.slice(1).toLowerCase()
    return key === 'všichni' || key === me
  })
}

const GROUP_GAP_MS = 5 * 60 * 1000

const ACTION_BTN_CLS =
  'w-7 h-7 rounded-full flex items-center justify-center border-0 bg-transparent text-ctrl-text3 cursor-pointer transition-colors hover:text-ctrl-text hover:bg-ctrl-overlay/[0.06]'

const MENU_ITEM_CLS =
  'w-full flex items-center gap-2.5 h-8 px-2.5 rounded-md border-0 bg-transparent text-left text-[13px] text-ctrl-text cursor-pointer transition-colors hover:bg-ctrl-overlay/[0.05]'

function continuesGroup(prev, next) {
  if (!prev || !next) return false
  if (String(prev.author_id) !== String(next.author_id)) return false
  if (next.reply_to_id) return false
  if (messageDayKey(prev.created_at) !== messageDayKey(next.created_at)) return false
  return new Date(next.created_at) - new Date(prev.created_at) < GROUP_GAP_MS
}

function renderMentionText(text, memberNameSet, profileName, memberByMentionKey, onMemberClick, linkCls, keyPrefix = 'm') {
  if (!text) return null
  const me = profileName ? currentUserMentionKey(profileName) : null
  const parts = text.split(/(@\S+)/g)
  return parts.flatMap((part, i) => {
    const key = `${keyPrefix}-${i}`
    if (/^@\S+$/.test(part)) {
      const mentionKey = part.slice(1).toLowerCase()
      if (mentionKey === 'všichni' || memberNameSet.has(mentionKey)) {
        const mentionsMe = me && (mentionKey === 'všichni' || mentionKey === me)
        const mentionCls = cn(
          'font-semibold rounded px-0.5',
          mentionsMe ? 'text-ctrl-warning bg-[rgb(var(--ctrl-warning)/0.18)]' : 'bg-white/10'
        )
        const member = mentionKey !== 'všichni' ? memberByMentionKey.get(mentionKey) : null
        if (member && onMemberClick) {
          return (
            <button
              key={key}
              type="button"
              className={cn(mentionCls, 'inline cursor-pointer hover:underline border-0 p-0 font-sans text-[inherit] leading-[inherit] align-baseline')}
              onClick={() => onMemberClick(member)}
            >
              {part}
            </button>
          )
        }
        return (
          <span key={key} className={mentionCls}>
            {part}
          </span>
        )
      }
    }
    return part.split(/(https?:\/\/\S+)/g).map((urlPart, j) => {
      if (/^https?:\/\//.test(urlPart)) {
        return (
          <a
            key={`${key}-${j}`}
            href={urlPart}
            target="_blank"
            rel="noopener noreferrer"
            className={cn('underline underline-offset-2 break-all', linkCls)}
          >
            {urlPart}
          </a>
        )
      }
      return urlPart
    })
  })
}

export function Chat({ profile, activeBucket }) {
  const { members, tasks } = useAppData()
  const [selectedMember, setSelectedMember] = useState(null)

  const [messages, setMessages] = useState([])
  const [presenceByUserId, setPresenceByUserId] = useState({})
  const [presenceTick, setPresenceTick] = useState(0)

  const [input, setInput] = useState('')
  const [pendingFiles, setPendingFiles] = useState([])
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState(null)

  const [loading, setLoading] = useState(true)

  const [pinnedMsg, setPinnedMsg] = useState(null)

  const [openMenuId, setOpenMenuId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState(null)
  const [replyingTo, setReplyingTo] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [actionSheet, setActionSheet] = useState(null)

  const [mentionSearch, setMentionSearch] = useState(null)
  const [pendingMentions, setPendingMentions] = useState([])
  const [isDraggingOver, setIsDraggingOver] = useState(false)

  const bottomRef = useRef(null)
  const listRef = useRef(null)
  const stickToBottomRef = useRef(true)
  const lastMessageIdRef = useRef(null)
  const fileInputRef = useRef(null)
  const inputRef = useRef(null)

  const bucket = activeBucket || profile.bucket

  const canWrite = profile.layer !== 'pozorovatel'

  const memberNameSet = useMemo(
    () => new Set(members.map(m => m.name.replace(/\s/g, '').toLowerCase())),
    [members]
  )

  const memberByMentionKey = useMemo(() => {
    const map = new Map()
    for (const m of members) {
      map.set(m.name.replace(/\s/g, '').toLowerCase(), m)
    }
    return map
  }, [members])

  const mentionCandidates = useMemo(() => {
    if (mentionSearch === null) return []
    const q = mentionSearch.toLowerCase()
    const vsichni = { id: '__vsichni__', name: 'všichni' }
    const matched = members
      .filter(m => String(m.id) !== String(profile.id))
      .filter(m => {
        const memberships = m.memberships ?? []
        if (memberships.length) return memberships.some(mm => mm.bucket === bucket)
        return m.bucket === bucket
      })
      .filter(m => !q || m.name.toLowerCase().includes(q) || m.name.replace(/\s/g, '').toLowerCase().includes(q))
      .map(m => ({ id: m.id, name: m.name }))
    const showVsichni = !q || 'všichni'.startsWith(q)
    return [...(showVsichni ? [vsichni] : []), ...matched].slice(0, 8)
  }, [mentionSearch, members, profile.id, bucket])



  const loadMessages = useCallback(async () => {

    const { data } = await supabase.from('messages').select('*')

      .eq('bucket', bucket).order('created_at', { ascending: true }).limit(100)

    if (data) {
      setMessages(data)
      setPinnedMsg(data.find(m => m.pinned) || null)
    }

    setLoading(false)

  }, [bucket])



  useEffect(() => {

    loadMessages()

    const channel = supabase.channel(`chat-${bucket}`, { config: { broadcast: { self: true } } })

      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `bucket=eq.${bucket}` }, payload => {
        setMessages(prev => {
          if (prev.some(m => m.id === payload.new.id)) return prev
          return [...prev, payload.new]
        })
        if (payload.new.pinned) setPinnedMsg(payload.new)
      })

      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `bucket=eq.${bucket}` }, payload => {
        const updated = payload.new
        if (!updated?.id) return
        setMessages(prev => {
          const next = prev.map(m => {
            if (m.id === updated.id) return { ...m, ...updated }
            if (updated.pinned && m.pinned) return { ...m, pinned: false, pinned_by: null }
            return m
          })
          return next
        })
        setPinnedMsg(prev => {
          if (updated.pinned) return updated
          if (prev?.id === updated.id) return null
          return prev
        })
      })

      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages', filter: `bucket=eq.${bucket}` }, payload => {

        setMessages(prev => prev.filter(m => m.id !== payload.old.id))

        setPinnedMsg(prev => (prev?.id === payload.old.id ? null : prev))

      })

      .subscribe()

    return () => { supabase.removeChannel(channel) }

  }, [loadMessages, bucket])

  useEffect(() => {
    setReplyingTo(null)
    setOpenMenuId(null)
    setConfirmDeleteId(null)
    setActionSheet(null)
    lastMessageIdRef.current = null
    stickToBottomRef.current = true
  }, [bucket])

  useEffect(() => {
    const map = {}
    members.forEach(m => {
      map[String(m.id)] = { status: m.status || 'active', last_seen: m.last_seen }
    })
    setPresenceByUserId(map)
  }, [members])

  useEffect(() => {
    const tick = setInterval(() => setPresenceTick(t => t + 1), 60000)
    return () => clearInterval(tick)
  }, [])

  const openMemberProfile = (authorId) => {
    const member = members.find(m => String(m.id) === String(authorId))
    if (member) setSelectedMember(member)
  }

  const openMemberFromMention = (member) => {
    if (member) setSelectedMember(member)
  }

  const getAuthorPresence = (authorId) => {
    const id = String(authorId)
    const fromMembers = presenceByUserId[id]
    if (id === String(profile.id)) {
      return {
        status: fromMembers?.status ?? profile.status ?? 'active',
        last_seen: fromMembers?.last_seen ?? profile.last_seen,
        isOnline: true,
      }
    }
    return {
      status: fromMembers?.status ?? 'active',
      last_seen: fromMembers?.last_seen,
      isOnline: isUserOnline(fromMembers?.last_seen),
    }
  }

  const handleListScroll = () => {
    const el = listRef.current
    if (!el) return
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
  }

  useEffect(() => {
    const last = messages[messages.length - 1]
    const lastId = last?.id ?? null
    const isFirstPaint = lastMessageIdRef.current === null
    const isNewMessage = lastId !== lastMessageIdRef.current
    lastMessageIdRef.current = lastId
    if (!isNewMessage) return
    const own = last && String(last.author_id) === String(profile.id)
    if (isFirstPaint || own || stickToBottomRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: isFirstPaint ? 'auto' : 'smooth', block: 'end' })
    }
  }, [messages, profile.id])

  const handleInputFocus = () => {
    const el = listRef.current
    if (!el) return
    stickToBottomRef.current = true
    // Klávesnice se vysouvá animovaně, výška seznamu se mění se zpožděním.
    ;[0, 150, 350, 600].forEach((ms) =>
      setTimeout(() => {
        el.scrollTop = el.scrollHeight
      }, ms),
    )
  }

  useEffect(() => {
    autosizeTextarea(inputRef.current)
  }, [input])

  useEffect(() => {
    if (openMenuId == null) return
    const close = (e) => {
      if (e.target.closest('[data-chat-message-actions]')) return
      setOpenMenuId(null)
    }
    document.addEventListener('click', close)
    return () => document.removeEventListener('click', close)
  }, [openMenuId])



  const addPendingFiles = (fileList) => {
    if (!fileList?.length) return
    setUploadError(null)
    const next = [...pendingFiles]
    for (const file of fileList) {
      if (next.length >= MAX_ATTACHMENTS_PER_MESSAGE) {
        setUploadError(`Max ${MAX_ATTACHMENTS_PER_MESSAGE} souborů na zprávu.`)
        break
      }
      const err = validateChatAttachment(file)
      if (err) {
        setUploadError(err)
        continue
      }
      next.push(file)
    }
    setPendingFiles(next)
  }

  const handleDragOver = (e) => {
    e.preventDefault()
    if (canWrite && !isDraggingOver) setIsDraggingOver(true)
  }

  const handleDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setIsDraggingOver(false)
  }

  const handleDrop = (e) => {
    e.preventDefault()
    setIsDraggingOver(false)
    if (!canWrite) return
    const files = Array.from(e.dataTransfer.files)
    if (files.length) addPendingFiles(files)
  }

  const handleInputChange = (e) => {
    const val = e.target.value
    setInput(val)
    setPendingMentions(prev => prev.filter(m => {
      const tag = '@' + m.name.replace(/\s/g, '')
      return val.includes(tag)
    }))
    const caret = e.target.selectionStart ?? val.length
    const before = val.slice(0, caret)
    const atMatch = before.match(/@(\S*)$/)
    setMentionSearch(atMatch ? atMatch[1] : null)
  }

  const selectMention = (candidate) => {
    const tag = '@' + candidate.name.replace(/\s/g, '')
    const el = inputRef.current
    const caret = el?.selectionStart ?? input.length
    const newBefore = input.slice(0, caret).replace(/@(\S*)$/, tag + ' ')
    const newVal = newBefore + input.slice(caret)
    setInput(newVal)
    setMentionSearch(null)
    if (!pendingMentions.some(m => m.id === candidate.id)) {
      setPendingMentions(prev => [...prev, candidate])
    }
    setTimeout(() => {
      if (el) {
        el.focus()
        el.setSelectionRange(newBefore.length, newBefore.length)
      }
    }, 0)
  }

  const startReply = (msg) => {
    if (!canWrite) return
    const name = String(msg.author_id).toLowerCase() === String(profile.id).toLowerCase()
      ? 'Ty'
      : (msg.author_name || 'Neznámý')
    const snapshot = buildReplySnapshot(msg, name)
    if (!snapshot) return
    setReplyingTo(snapshot)
    setOpenMenuId(null)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  const sendMessage = async () => {
    if (!canWrite || uploading) return
    const text = input.trim()
    if (!text && !pendingFiles.length) return

    setUploading(true)
    setUploadError(null)
    let attachments = []
    const mentionsSnapshot = [...pendingMentions]
    const replyFields = replyingTo ? {
      reply_to_id: replyingTo.reply_to_id,
      reply_to_author_name: replyingTo.reply_to_author_name,
      reply_to_snippet: replyingTo.reply_to_snippet,
    } : {}
    try {
      if (pendingFiles.length) {
        attachments = await uploadChatAttachments(supabase, bucket, profile.id, pendingFiles)
      }
      const { error } = await supabase.from('messages').insert([{
        text: text || null,
        attachments,
        author_id: profile.id,
        author_name: profile.name,
        author_initials: getInitials(profile.name),
        bucket,
        pinned: false,
        ...replyFields,
      }])
      if (error) throw error
      setInput('')
      setPendingFiles([])
      setPendingMentions([])
      setReplyingTo(null)

      await Promise.allSettled([
        createNotification({
          ...buildChatNotification({
            authorName: profile.name,
            bucket,
            messageText: text || null,
            hasAttachments: attachments.length > 0,
          }),
          created_by: profile.id,
        }),
        ...mentionsSnapshot.map(m =>
          createNotification({
            ...buildMentionNotification({
              authorName: profile.name,
              bucket,
              messageText: text || null,
              targetUserId: m.id === '__vsichni__' ? null : String(m.id),
            }),
            created_by: profile.id,
          })
        ),
      ])
    } catch (e) {
      if (attachments.length) await removeChatAttachments(supabase, attachments)
      setUploadError(e?.message || 'Nahrání se nezdařilo.')
    } finally {
      setUploading(false)
    }
  }



  const pinMessage = async (msg, pin = true) => {
    if (!canWrite) return
    setOpenMenuId(null)
    const { error } = await supabase.rpc('pin_bucket_message', {
      p_message_id: msg.id,
      p_pin: pin,
    })
    if (error) {
      setUploadError(error.message || 'Připnutí se nepodařilo.')
      return
    }
    setMessages(prev => prev.map(m => ({
      ...m,
      pinned: pin && m.id === msg.id,
      pinned_by: pin && m.id === msg.id ? profile.id : null,
    })))
    setPinnedMsg(pin ? { ...msg, pinned: true, pinned_by: profile.id } : null)
  }



  const deleteMessage = async (msg) => {
    await removeChatAttachments(supabase, msg.attachments)
    const { error } = await supabase.from('messages').delete().eq('id', msg.id).eq('author_id', profile.id)
    if (!error) {
      setMessages(prev => prev.filter(m => m.id !== msg.id))
      setOpenMenuId(null)
      setConfirmDeleteId(null)
    }
  }

  const startEdit = (msg) => {
    if (!canEditMessage(msg)) return
    setEditError(null)
    setEditingId(msg.id)
    setEditText(msg.text || '')
    setOpenMenuId(null)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditText('')
    setEditError(null)
  }

  const saveEdit = async (msg) => {
    if (!canEditMessage(msg) || editSaving) return
    const text = editText.trim()
    const hasAttachments = (msg.attachments?.length ?? 0) > 0
    if (!text && !hasAttachments) return

    setEditSaving(true)
    setEditError(null)
    const updatedAt = new Date().toISOString()
    const { data, error } = await supabase
      .from('messages')
      .update({ text: text || null, updated_at: updatedAt })
      .eq('id', msg.id)
      .eq('author_id', profile.id)
      .select('id, text, updated_at')
      .maybeSingle()
    setEditSaving(false)

    if (error || !data) {
      setEditError(
        error?.message?.includes('policy')
          ? 'Úpravu zablokovalo oprávnění v databázi — spusť supabase/messages-edit-rls.sql.'
          : 'Úpravu se nepodařilo uložit.'
      )
      return
    }

    setMessages(prev => prev.map(m => (
      m.id === msg.id ? { ...m, text: data.text, updated_at: data.updated_at } : m
    )))
    cancelEdit()
  }

  if (loading) return <ChatSkeleton />

  const renderMessageText = (text, key, linkCls) =>
    renderMentionText(text, memberNameSet, profile.name, memberByMentionKey, openMemberFromMention, linkCls, key)

  return (
    <div
      className="flex flex-col h-[calc(100dvh-262px)] min-h-[420px] max-[900px]:h-auto max-[900px]:min-h-0 max-[900px]:flex-1 max-[900px]:overflow-hidden bg-ctrl-panel/50 border border-ctrl-border rounded-xl overflow-hidden relative animate-fade-in max-[900px]:border-0 max-[900px]:bg-transparent max-[900px]:rounded-none"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {isDraggingOver && (
        <div className="absolute inset-2 z-50 flex items-center justify-center bg-[rgb(var(--ctrl-accent)/0.1)] border-2 border-dashed border-ctrl-accent/70 rounded-xl pointer-events-none">
          <span className="text-ctrl-accent text-[14px] font-medium">Pusť soubory sem</span>
        </div>
      )}

      {pinnedMsg && (
        <div className="shrink-0 px-4 pt-3 max-[900px]:px-3">
          <PinnedMessageBanner
            authorName={pinnedMsg.author_name}
            text={pinnedMsg.text || (pinnedMsg.attachments?.length ? 'Příloha' : '')}
            canUnpin={canWrite}
            onOpen={() => document.getElementById(`msg-${pinnedMsg.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            onUnpin={() => pinMessage(pinnedMsg, false)}
          />
        </div>
      )}

      <div
        ref={listRef}
        onScroll={handleListScroll}
        className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-5 py-4 max-[900px]:px-3"
      >
        <div className="w-full flex flex-col">
          {messages.length === 0 && (
            <div className="my-16 text-center">
              <div className="text-[15px] font-semibold text-ctrl-text">Zatím tu je ticho</div>
              <div className="text-[13px] text-ctrl-text3 mt-1">
                {canWrite ? `Napiš první zprávu do buňky ${bucket}.` : 'V této buňce zatím nikdo nic nenapsal.'}
              </div>
            </div>
          )}

          {messages.map((m, idx) => {
            void presenceTick

            const isOwn = String(m.author_id).toLowerCase() === String(profile.id).toLowerCase()
            const mentionedMe = !isOwn && messageMentionsUser(m.text, profile.name)
            const editable = isOwn && canEditMessage(m)
            const editing = editingId === m.id
            const confirming = confirmDeleteId === m.id
            const menuOpen = openMenuId === m.id
            const { status, isOnline } = getAuthorPresence(m.author_id)
            const previous = messages[idx - 1]
            const next = messages[idx + 1]
            const showDay = messageDayKey(m.created_at) !== messageDayKey(previous?.created_at)
            const startsGroup = showDay || !continuesGroup(previous, m)
            const endsGroup = !continuesGroup(m, next)

            return (
              <Fragment key={m.id}>
                {showDay && (
                  <div className="flex items-center gap-3 my-4" role="separator">
                    <div className="flex-1 h-px bg-ctrl-border" />
                    <span className="text-[12px] font-medium text-ctrl-text3">
                      {formatChatDayLabel(m.created_at)}
                    </span>
                    <div className="flex-1 h-px bg-ctrl-border" />
                  </div>
                )}
                <SwipeableMessage
                  id={`msg-${m.id}`}
                  className={cn(
                    'group flex items-end gap-2 w-full',
                    isOwn ? 'flex-row-reverse' : 'flex-row',
                    startsGroup ? 'mt-3' : 'mt-0.5'
                  )}
                  disabled={editing}
                  onSwipeReply={canWrite ? () => startReply(m) : undefined}
                  onLongPress={rect => {
                    setOpenMenuId(null)
                    setConfirmDeleteId(null)
                    setActionSheet({ message: m, rect })
                  }}
                >
                  {!isOwn && (
                    <div className="w-[30px] shrink-0">
                      {endsGroup && (
                        <ChatUserAvatar
                          initials={m.author_initials}
                          status={status}
                          isOnline={isOnline}
                          onClick={() => openMemberProfile(m.author_id)}
                        />
                      )}
                    </div>
                  )}

                  <div className={cn('flex flex-col min-w-0 max-w-[min(78%,34rem)] min-[901px]:max-w-[min(72%,52rem)]', isOwn ? 'items-end' : 'items-start')}>
                    {!isOwn && startsGroup && (
                      <button
                        type="button"
                        className="mb-1 ml-1 border-0 bg-transparent p-0 text-[12px] font-medium text-ctrl-text2 cursor-pointer hover:text-ctrl-text"
                        onClick={() => openMemberProfile(m.author_id)}
                      >
                        {m.author_name}
                      </button>
                    )}

                    <div
                      data-message-bubble
                      className={cn(
                        'px-3.5 py-2 rounded-[18px] text-[14px] leading-relaxed',
                        isOwn
                          ? 'bg-ctrl-accent text-white'
                          : mentionedMe
                            ? 'bg-[rgb(var(--ctrl-warning)/0.1)] border border-[rgb(var(--ctrl-warning)/0.35)] text-ctrl-text'
                            : 'bg-ctrl-bg3 border border-ctrl-border text-ctrl-text',
                        isOwn
                          ? cn('rounded-br-md', !startsGroup && 'rounded-tr-md')
                          : cn('rounded-bl-md', !startsGroup && 'rounded-tl-md'),
                        editing && 'w-[min(34rem,78vw)] min-[901px]:w-[min(52rem,72%)]'
                      )}
                      title={endsGroup ? undefined : formatMessageTimeLabel(m)}
                    >
                      {!editing && (
                        <MessageReplyQuote
                          message={m}
                          mine={isOwn}
                          onClick={() => {
                            if (!m.reply_to_id) return
                            document.getElementById(`msg-${m.reply_to_id}`)?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'center',
                            })
                          }}
                        />
                      )}

                      {editing ? (
                        <div onClick={e => e.stopPropagation()}>
                          {editError && (
                            <div className="text-white text-[12px] mb-2 bg-[rgb(var(--ctrl-danger)/0.35)] px-2 py-1 rounded-md">{editError}</div>
                          )}
                          <textarea
                            className="w-full min-h-[60px] bg-white/15 border border-white/30 text-white py-2 px-2.5 text-[16px] lg:text-[14px] font-sans outline-none resize-y focus:border-white placeholder:text-white/50 rounded-lg"
                            value={editText}
                            disabled={editSaving}
                            autoFocus
                            onChange={e => setEditText(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === 'Escape') cancelEdit()
                              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                                e.preventDefault()
                                const el = e.target
                                const start = el.selectionStart ?? editText.length
                                const end = el.selectionEnd ?? start
                                const nextText = `${editText.slice(0, start)}\n${editText.slice(end)}`
                                setEditText(nextText)
                                requestAnimationFrame(() => {
                                  el.selectionStart = el.selectionEnd = start + 1
                                })
                                return
                              }
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                saveEdit(m)
                              }
                            }}
                          />
                          <div className="flex gap-3 mt-2 justify-end text-[12px]">
                            <button
                              type="button"
                              className="border-0 bg-transparent text-white/70 hover:text-white cursor-pointer"
                              disabled={editSaving}
                              onClick={cancelEdit}
                            >
                              Zrušit
                            </button>
                            <button
                              type="button"
                              className="border-0 bg-transparent font-semibold text-white hover:text-white/90 cursor-pointer disabled:opacity-50"
                              disabled={editSaving || !canEditMessage(m) || (!editText.trim() && !(m.attachments?.length))}
                              onClick={() => saveEdit(m)}
                            >
                              {editSaving ? 'Ukládám…' : 'Uložit'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <RichText
                          text={m.text}
                          renderText={renderMessageText}
                          linkCls={isOwn ? 'text-white' : 'text-ctrl-accent hover:text-ctrl-accent2'}
                          codeCls={isOwn ? 'bg-white/15' : 'bg-ctrl-overlay/10'}
                        />
                      )}

                      <ChatMessageAttachments attachments={m.attachments} isOwn={isOwn} />

                      {endsGroup && !editing && (
                        <div className={cn('mt-0.5 text-[11px] tabular-nums', isOwn ? 'text-right text-white/70' : 'text-ctrl-text3')}>
                          {formatMessageTimeLabel(m)}
                        </div>
                      )}
                    </div>

                    {confirming && (
                      <div className="mt-1.5 flex items-center gap-2">
                        <span className="text-[12px] text-ctrl-text2">Smazat tuhle zprávu?</span>
                        <button
                          type="button"
                          className="border border-ctrl-border bg-transparent text-ctrl-text2 text-[12px] px-2.5 py-1 cursor-pointer rounded-md hover:text-ctrl-text"
                          onClick={() => setConfirmDeleteId(null)}
                        >
                          Ne
                        </button>
                        <button
                          type="button"
                          className="border-0 bg-ctrl-danger text-white text-[12px] font-semibold px-2.5 py-1 cursor-pointer rounded-md"
                          onClick={() => deleteMessage(m)}
                        >
                          Smazat
                        </button>
                      </div>
                    )}
                  </div>

                  {canWrite && !editing && (
                    <div
                      className={cn(
                        'relative self-center flex items-center gap-0.5 transition-opacity duration-150 max-[900px]:hidden',
                        menuOpen
                          ? 'opacity-100'
                          : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                      )}
                      data-chat-message-actions
                      onMouseDown={e => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className={ACTION_BTN_CLS}
                        aria-label="Odpovědět"
                        title="Odpovědět"
                        onClick={() => startReply(m)}
                      >
                        <IconReply className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        className={cn(ACTION_BTN_CLS, menuOpen && 'bg-ctrl-overlay/[0.06] text-ctrl-text')}
                        aria-label="Další akce"
                        aria-expanded={menuOpen}
                        aria-haspopup="menu"
                        onClick={() => {
                          setConfirmDeleteId(null)
                          setOpenMenuId(menuOpen ? null : m.id)
                        }}
                      >
                        <IconMore className="w-4 h-4" />
                      </button>

                      {menuOpen && (
                        <div
                          role="menu"
                          className={cn(
                            'absolute z-30 min-w-[170px] p-1 bg-ctrl-panel2 border border-ctrl-border rounded-xl shadow-pop',
                            idx < 3 ? 'top-full mt-1' : 'bottom-full mb-1',
                            isOwn ? 'right-0' : 'left-0'
                          )}
                        >
                          <button type="button" role="menuitem" className={MENU_ITEM_CLS} onClick={() => startReply(m)}>
                            <IconReply className="w-4 h-4" /> Odpovědět
                          </button>
                          <button type="button" role="menuitem" className={MENU_ITEM_CLS} onClick={() => pinMessage(m, !m.pinned)}>
                            <IconPin className="w-4 h-4" /> {m.pinned ? 'Odepnout' : 'Připnout'}
                          </button>
                          {isOwn && (
                            <>
                              <button
                                type="button"
                                role="menuitem"
                                className={cn(MENU_ITEM_CLS, !editable && 'opacity-40 cursor-not-allowed hover:bg-transparent')}
                                title={editable ? undefined : 'Úpravu lze provést do 10 minut od odeslání'}
                                disabled={!editable}
                                onClick={() => startEdit(m)}
                              >
                                <IconPencil className="w-4 h-4" /> Upravit
                              </button>
                              <div className="h-px bg-ctrl-border my-1 mx-1" />
                              <button
                                type="button"
                                role="menuitem"
                                className={cn(MENU_ITEM_CLS, 'text-ctrl-danger hover:text-ctrl-danger hover:bg-[rgb(var(--ctrl-danger)/0.1)]')}
                                onClick={() => {
                                  setOpenMenuId(null)
                                  setConfirmDeleteId(m.id)
                                }}
                              >
                                <IconTrash className="w-4 h-4" /> Smazat
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </SwipeableMessage>
              </Fragment>
            )
          })}

          <div ref={bottomRef} />
        </div>
      </div>

      {canWrite ? (
        <div className="shrink-0 px-4 pb-4 pt-2 max-[900px]:px-3 max-[900px]:pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          <div className="w-full">
            {uploadError && (
              <div className="text-ctrl-danger text-[12px] mb-2">{uploadError}</div>
            )}
            <ReplyComposerBanner reply={replyingTo} onCancel={() => setReplyingTo(null)} />
            <div className="relative">
              {mentionCandidates.length > 0 && (
                <div className="absolute bottom-full left-0 right-0 mb-2 p-1 bg-ctrl-panel2 border border-ctrl-border rounded-xl shadow-pop z-50 max-h-[240px] overflow-y-auto">
                  {mentionCandidates.map(c => (
                    <button
                      key={c.id}
                      type="button"
                      className={MENU_ITEM_CLS}
                      onMouseDown={e => { e.preventDefault(); selectMention(c) }}
                    >
                      <span className="w-6 h-6 rounded-full bg-ctrl-panel3 text-ctrl-text2 text-[10px] font-semibold flex items-center justify-center shrink-0">
                        {c.id === '__vsichni__' ? '@' : getInitials(c.name)}
                      </span>
                      <span className="truncate">{c.id === '__vsichni__' ? 'všichni v buňce' : c.name}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="bg-ctrl-bg2 border border-ctrl-border rounded-2xl transition-colors duration-150 focus-within:border-ctrl-accent/60 max-[900px]:bg-transparent max-[900px]:border-0 max-[900px]:rounded-none">
                {pendingFiles.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 px-3 pt-3 max-[900px]:px-1 max-[900px]:pt-0 max-[900px]:pb-2">
                    {pendingFiles.map((f, i) => (
                      <span
                        key={`${f.name}-${i}`}
                        className="inline-flex items-center gap-1.5 max-w-[240px] text-[12px] py-1 pl-2.5 pr-1 bg-ctrl-panel2 border border-ctrl-border text-ctrl-text2 rounded-full"
                      >
                        <IconPaperclip className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{f.name}</span>
                        <button
                          type="button"
                          className="w-5 h-5 rounded-full flex items-center justify-center text-ctrl-text3 hover:text-ctrl-text hover:bg-ctrl-overlay/[0.06]"
                          aria-label="Odebrat soubor"
                          onClick={() => setPendingFiles(prev => prev.filter((_, j) => j !== i))}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex items-end gap-1 p-1.5 max-[900px]:gap-2 max-[900px]:p-0">
                  <div className="flex-1 min-w-0 flex items-end gap-1 max-[900px]:min-h-[48px] max-[900px]:py-1.5 max-[900px]:pl-1.5 max-[900px]:pr-4 max-[900px]:bg-ctrl-panel2 max-[900px]:rounded-[24px]">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt"
                    onChange={e => {
                      addPendingFiles(Array.from(e.target.files || []))
                      e.target.value = ''
                    }}
                  />
                  <button
                    type="button"
                    className="w-9 h-9 shrink-0 flex items-center justify-center rounded-xl border-0 bg-transparent text-ctrl-text3 cursor-pointer transition-colors hover:text-ctrl-text hover:bg-ctrl-overlay/[0.05] disabled:opacity-40 max-[900px]:rounded-full max-[900px]:text-ctrl-text2"
                    title="Přiložit soubor"
                    aria-label="Přiložit soubor"
                    disabled={uploading || pendingFiles.length >= MAX_ATTACHMENTS_PER_MESSAGE}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <IconPaperclip className="w-[18px] h-[18px]" />
                  </button>
                  <textarea
                    ref={inputRef}
                    onFocus={handleInputFocus}
                    rows={1}
                    className="flex-1 min-w-0 bg-transparent border-0 text-ctrl-text py-2 px-1 text-[16px] lg:text-[14px] font-sans outline-none resize-none min-h-[36px] max-h-[40vh] leading-snug placeholder:text-ctrl-text3 placeholder:whitespace-nowrap placeholder:overflow-hidden placeholder:text-ellipsis max-[900px]:max-h-[30vh]"
                    placeholder={`Napsat do ${bucket}…`}
                    value={input}
                    disabled={uploading}
                    onChange={handleInputChange}
                    onKeyDown={e => {
                      if (mentionCandidates.length > 0) {
                        if (e.key === 'Escape') { e.preventDefault(); setMentionSearch(null); return }
                        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
                          e.preventDefault()
                          selectMention(mentionCandidates[0])
                          return
                        }
                      }
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault()
                        const el = e.target
                        const start = el.selectionStart ?? input.length
                        const end = el.selectionEnd ?? start
                        const nextText = `${input.slice(0, start)}\n${input.slice(end)}`
                        handleInputChange({ target: { value: nextText, selectionStart: start + 1 } })
                        requestAnimationFrame(() => {
                          el.selectionStart = el.selectionEnd = start + 1
                        })
                        return
                      }
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        sendMessage()
                      }
                    }}
                  />
                  </div>
                  <button
                    type="button"
                    className="w-9 h-9 shrink-0 flex items-center justify-center rounded-xl border-0 bg-ctrl-accent text-white cursor-pointer transition-colors hover:bg-ctrl-accent2 disabled:bg-ctrl-panel3 disabled:text-ctrl-text3 disabled:cursor-not-allowed max-[900px]:w-12 max-[900px]:h-12 max-[900px]:rounded-full max-[900px]:disabled:bg-ctrl-accent max-[900px]:disabled:text-white max-[900px]:disabled:opacity-60"
                    aria-label="Odeslat"
                    disabled={uploading || (!input.trim() && !pendingFiles.length)}
                    onClick={sendMessage}
                  >
                    {uploading ? <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> : <IconSend className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="mt-1.5 px-1 text-[11px] text-ctrl-text3 max-[900px]:hidden">
                Enter odešle · Shift+Enter nový řádek · podporuje **tučné**, `kód` a odrážky
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="shrink-0 py-3 px-4 text-center text-ctrl-text3 text-[13px] border-t border-ctrl-border">
          Jako pozorovatel můžeš chat jen číst.
        </div>
      )}

      {actionSheet && (() => {
        const m = actionSheet.message
        const isOwn = String(m.author_id).toLowerCase() === String(profile.id).toLowerCase()
        const editable = isOwn && canEditMessage(m)
        const actions = [
          ...(canWrite ? [{ label: 'Odpovědět', Icon: IconReply, onClick: () => startReply(m) }] : []),
          ...(m.text ? [{
            label: 'Kopírovat',
            Icon: IconCopy,
            onClick: () => navigator.clipboard?.writeText(m.text).catch(() => {}),
          }] : []),
          ...(canWrite ? [{ label: m.pinned ? 'Odepnout' : 'Připnout', Icon: IconPin, onClick: () => pinMessage(m, !m.pinned) }] : []),
          ...(canWrite && isOwn ? [
            {
              label: 'Upravit',
              Icon: IconPencil,
              disabled: !editable,
              title: editable ? undefined : 'Úpravu lze provést do 10 minut od odeslání',
              onClick: () => startEdit(m),
            },
            { label: 'Smazat', Icon: IconTrash, danger: true, onClick: () => setConfirmDeleteId(m.id) },
          ] : []),
        ]
        if (!actions.length) return null
        return (
          <MessageActionSheet
            anchorRect={actionSheet.rect}
            mine={isOwn}
            actions={actions}
            onClose={() => setActionSheet(null)}
            preview={(
              <div className={cn(
                'px-3.5 py-2 rounded-[18px] text-[14px] leading-relaxed',
                isOwn ? 'bg-ctrl-accent text-white rounded-br-md' : 'bg-ctrl-bg3 border border-ctrl-border text-ctrl-text rounded-bl-md'
              )}>
                {!isOwn && (
                  <div className="mb-0.5 text-[12px] font-medium text-ctrl-text2">{m.author_name}</div>
                )}
                {m.text ? (
                  <RichText
                    text={m.text}
                    renderText={renderMessageText}
                    linkCls={isOwn ? 'text-white' : 'text-ctrl-accent'}
                    codeCls={isOwn ? 'bg-white/15' : 'bg-ctrl-overlay/10'}
                  />
                ) : (
                  <div className={isOwn ? 'text-white/80' : 'text-ctrl-text2'}>
                    Příloha ({m.attachments?.length || 0})
                  </div>
                )}
                <div className={cn('mt-0.5 text-[11px] tabular-nums', isOwn ? 'text-right text-white/70' : 'text-ctrl-text3')}>
                  {formatMessageTimeLabel(m)}
                </div>
              </div>
            )}
          />
        )
      })()}

      {selectedMember && (
        <MemberModal
          member={selectedMember}
          tasks={tasks}
          onClose={() => setSelectedMember(null)}
        />
      )}
    </div>
  )
}

function ChatSkeleton() {
  const rows = [
    { own: false, w: 'w-56' },
    { own: false, w: 'w-72' },
    { own: true, w: 'w-48' },
    { own: false, w: 'w-64' },
    { own: true, w: 'w-80' },
  ]
  return (
    <div className="flex flex-col gap-4 p-5 bg-ctrl-panel/50 border border-ctrl-border rounded-xl" aria-label="Načítám zprávy" aria-busy>
      {rows.map((r, i) => (
        <div key={i} className={cn('flex items-end gap-2', r.own && 'flex-row-reverse')}>
          {!r.own && <div className="w-[30px] h-[30px] rounded-full bg-ctrl-panel3 animate-pulse" />}
          <div className={cn('h-10 rounded-[18px] bg-ctrl-panel3 animate-pulse', r.w, 'max-w-[70%]')} />
        </div>
      ))}
    </div>
  )
}
