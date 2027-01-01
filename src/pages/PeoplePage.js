import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../supabase'
import { useAppData } from '../context/AppDataContext'
import { ChatUserAvatar } from '../components/ChatUserAvatar'
import { ChatPersonCard } from '../components/ChatPersonCard'
import { autosizeTextarea, cn, getInitials, isUserOnline } from '../lib/utils'
import { canEditMessage, formatChatDayLabel, formatMessageTimeLabel, messageDayKey } from '../lib/format'
import { buildReplySnapshot } from '../lib/messageReply'
import { MessageReplyQuote, ReplyComposerBanner } from '../components/MessageReplyQuote'
import { PinnedMessageBanner } from '../components/PinnedMessageBanner'
import { RichText } from '../components/RichText'
import { IconArrowLeft, IconCopy, IconMore, IconPencil, IconPin, IconReply, IconSend, IconSmile, IconTrash } from '../components/icons/NavIcons'
import { MessageActionSheet, SwipeableMessage } from '../components/MessageGestures'
import { bucketDotCls } from '../constants/buckets'
import { ensureDirectConversation, fetchPartnerReadAt, findDirectConversation, markDirectConversationRead } from '../lib/directChat'
import { createGroupConversation, listMyGroupConversations, updateGroupMembers } from '../lib/groupChat'
import {
  buildDirectMessageNotification,
  buildGroupMessageNotification,
  buildReactionNotification,
  createNotification,
  groupIdFromNotification,
  parseGroupNotificationRef,
} from '../lib/notifications'

const GROUP_ORDER = [
  'Finance',
  'Předsednictvo',
  'Národní koordinátoři',
  'Kancelář prezidenta',
  'PR a komunikace',
  'Sociální sítě',
  'Marketing',
  'Technologie',
]

function teamNames(member) {
  const names = (member.memberships ?? []).map(m => m.bucket).filter(Boolean)
  if (names.length) return names
  return member.bucket && member.bucket !== 'all' ? [member.bucket] : []
}

function peopleCount(count) {
  if (count === 1) return '1 člověk'
  if (count >= 2 && count <= 4) return `${count} lidi`
  return `${count} lidí`
}

function unreadLabel(count) {
  if (count === 1) return '1 nepřečtená zpráva'
  if (count >= 2 && count <= 4) return `${count} nepřečtené zprávy`
  return `${count} nepřečtených zpráv`
}

function groupMemberLine(chat, members, meId) {
  const names = (chat.member_ids || [])
    .filter(id => String(id) !== String(meId))
    .map(id => members.find(member => String(member.id) === String(id))?.name?.split(' ')[0])
    .filter(Boolean)
  const count = peopleCount(chat.member_ids?.length || 0)
  return names.length ? `${count} · ${names.join(', ')}` : count
}

function authorName(members, authorId) {
  return members.find(member => String(member.id) === String(authorId))?.name || 'Člen'
}

function groupByTeam(list) {
  const map = new Map()
  for (const member of list) {
    const key = teamNames(member)[0] || 'Bez týmu'
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(member)
  }
  for (const team of map.values()) {
    team.sort((a, b) => a.name.localeCompare(b.name, 'cs'))
  }
  const ordered = []
  for (const name of GROUP_ORDER) {
    if (map.has(name)) ordered.push([name, map.get(name)])
  }
  for (const [name, team] of map) {
    if (!GROUP_ORDER.includes(name)) ordered.push([name, team])
  }
  return ordered
}

const MESSAGE_REACTIONS = ['👍', '👎', '❤️', '😂', '😢']

function messageWasSeen(message, partnerReadAt) {
  if (!partnerReadAt || !message?.created_at) return false
  return new Date(message.created_at).getTime() <= new Date(partnerReadAt).getTime()
}

function ReadMarks({ seen }) {
  return (
    <span
      className={cn('inline-flex shrink-0', seen ? 'text-white' : 'text-white/45')}
      title={seen ? 'Zobrazeno' : 'Odesláno'}
      aria-label={seen ? 'Zobrazeno' : 'Odesláno'}
    >
      <svg viewBox="0 0 22 12" className="w-[16px] h-[10px]" fill="none" aria-hidden>
        <path d="M1 6.4 4.1 9.6 10 2.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        {seen && (
          <path d="M7.2 6.4 10.3 9.6 16.2 2.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
    </span>
  )
}

function sameId(left, right) {
  return String(left).toLowerCase() === String(right).toLowerCase()
}

function groupedReactions(reactions, messageId, meId) {
  const rows = reactions.filter(item => sameId(item.message_id, messageId))
  return MESSAGE_REACTIONS.flatMap(emoji => {
    const people = rows.filter(item => item.emoji === emoji)
    if (!people.length) return []
    return [{
      emoji,
      count: people.length,
      mine: people.some(item => sameId(item.user_id, meId)),
    }]
  })
}

function PersonRow({ member, active, picked, creatingGroup, unread = 0, onClick, title, subtitle }) {
  const online = isUserOnline(member.last_seen)
  const showUnread = !creatingGroup && unread > 0
  const label = title || member.name
  return (
    <button
      type="button"
      aria-current={active ? 'true' : undefined}
      aria-pressed={creatingGroup ? picked : undefined}
      aria-label={showUnread ? `${label}, ${unreadLabel(unread)}` : undefined}
      className={cn(
        'relative w-full text-left pl-2.5 pr-8 py-2 flex items-center gap-3 border-0 cursor-pointer rounded-lg transition-colors duration-150',
        active || (creatingGroup && picked)
          ? 'bg-ctrl-accent/[0.14] shadow-[inset_3px_0_0_rgb(var(--ctrl-accent))]'
          : 'bg-transparent hover:bg-ctrl-overlay/[0.04]',
      )}
      onClick={onClick}
    >
      {creatingGroup && (
        <span className={cn(
          'w-4 h-4 shrink-0 border rounded',
          picked ? 'bg-ctrl-accent border-ctrl-accent' : 'border-ctrl-border2 bg-transparent',
        )} aria-hidden />
      )}
      <ChatUserAvatar
        initials={getInitials(member.name)}
        isOnline={online}
        status={member.status || 'active'}
      />
      <span className="min-w-0">
        <span className={cn(
          'block text-[13px] font-semibold truncate',
          (active || (creatingGroup && picked)) ? 'text-ctrl-accent' : showUnread && 'text-ctrl-text',
        )}>
          {label}
        </span>
        <span className="block text-[11px] text-ctrl-text2 truncate">
          {subtitle || member.role}
        </span>
      </span>
      {showUnread ? (
        <span className="absolute right-2.5 top-1/2 -translate-y-1/2 min-w-[18px] h-[18px] px-1.5 font-semibold flex items-center justify-center rounded-full bg-ctrl-danger text-white text-[11px] tabular-nums">
          {unread > 99 ? '99+' : unread}
        </span>
      ) : null}
    </button>
  )
}

function groupMemberPreview(chat, members, meId) {
  const names = (chat.member_ids || [])
    .filter(id => !sameId(id, meId))
    .map(id => members.find(member => sameId(member.id, id))?.name?.split(' ')[0])
    .filter(Boolean)
  const count = peopleCount(chat.member_ids?.length || 0)
  return names.length ? `${count} · ${names.join(', ')}` : count
}

function GroupInfoSheet({
  chat,
  members,
  meId,
  query,
  busyId,
  error,
  onClose,
  onQuery,
  onAdd,
  onRemove,
  onOpenPerson,
}) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const canManage = sameId(chat.created_by, meId)
  const memberSet = new Set((chat.member_ids || []).map(id => String(id).toLowerCase()))
  const current = (chat.member_ids || [])
    .map(id => members.find(member => sameId(member.id, id)))
    .filter(Boolean)
    .sort((a, b) => {
      if (sameId(a.id, meId)) return -1
      if (sameId(b.id, meId)) return 1
      return a.name.localeCompare(b.name, 'cs')
    })
  const q = query.trim().toLowerCase()
  const candidates = q
    ? members
      .filter(member => !memberSet.has(String(member.id).toLowerCase()) && !sameId(member.id, meId))
      .filter(member => `${member.name} ${member.role || ''} ${teamNames(member).join(' ')}`.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name, 'cs'))
      .slice(0, 8)
    : []

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-[rgba(0,0,0,0.72)] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="group-info-title"
        className="bg-ctrl-panel border border-ctrl-border w-full max-w-[420px] max-h-[min(88vh,720px)] flex flex-col shadow-[0_24px_80px_rgba(0,0,0,0.55)] rounded-t-2xl sm:rounded-2xl sm:mx-4"
        onClick={event => event.stopPropagation()}
      >
        <div className="relative shrink-0 px-5 pt-5 pb-4 border-b border-ctrl-border">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-transparent border border-ctrl-border text-ctrl-text2 text-lg leading-none cursor-pointer transition-colors hover:border-ctrl-text2 hover:text-ctrl-text"
            aria-label="Zavřít"
          >
            ×
          </button>
          <div className="flex items-center gap-3 pr-10">
            <span className="w-12 h-12 shrink-0 flex items-center justify-center text-[14px] font-bold border border-ctrl-accent text-ctrl-accent bg-[rgb(var(--ctrl-accent)/0.12)] rounded-full">
              {getInitials(chat.name)}
            </span>
            <div className="min-w-0">
              <h2 id="group-info-title" className="text-[17px] font-bold truncate">{chat.name}</h2>
              <div className="text-[11px] text-ctrl-text2">
                {peopleCount(chat.member_ids?.length || 0)}
              </div>
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-3">
          <div className="text-[10px] text-ctrl-text3 mb-2">Členové</div>
          <div className="flex flex-col">
            {current.map(person => {
              const mine = sameId(person.id, meId)
              return (
                <div key={person.id} className="flex items-center gap-2.5 py-2">
                  <button
                    type="button"
                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer"
                    onClick={() => onOpenPerson(person)}
                  >
                    <ChatUserAvatar
                      initials={getInitials(person.name)}
                      isOnline={isUserOnline(person.last_seen)}
                      status={person.status || 'active'}
                    />
                    <span className="min-w-0">
                      <span className="block text-[13px] font-semibold truncate">
                        {person.name}
                        {mine && (
                          <span className="ml-1.5 text-[11px] text-ctrl-text3">
                            ty
                          </span>
                        )}
                      </span>
                      <span className="block text-[11px] text-ctrl-text2 truncate">
                        {person.role}
                      </span>
                    </span>
                  </button>
                  {canManage && !mine && (
                    <button
                      type="button"
                      className="shrink-0 border border-ctrl-border bg-transparent text-ctrl-text2 text-[11px] px-2.5 py-1.5 cursor-pointer hover:border-ctrl-danger hover:text-ctrl-danger disabled:opacity-50 rounded-lg"
                      disabled={Boolean(busyId)}
                      onClick={() => onRemove(person.id)}
                    >
                      {sameId(busyId, person.id) ? '…' : 'Odebrat'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          {canManage && <div className="mt-4 pt-3 border-t border-ctrl-border">
            <div className="text-[10px] text-ctrl-text3 mb-2">Přidat</div>
            <input
              className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-2.5 px-3 text-[16px] lg:text-[13px] font-sans outline-none focus:border-ctrl-accent rounded-lg"
              placeholder="Hledat jméno"
              value={query}
              onChange={event => onQuery(event.target.value)}
            />
            {q && candidates.length === 0 && (
              <div className="mt-2 text-[12px] text-ctrl-text2">Nikdo takový tu není, nebo už ve skupině je.</div>
            )}
            {candidates.map(person => (
              <div key={person.id} className="flex items-center gap-2.5 py-2">
                <ChatUserAvatar
                  initials={getInitials(person.name)}
                  isOnline={isUserOnline(person.last_seen)}
                  status={person.status || 'active'}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold truncate">{person.name}</span>
                  <span className="block text-[11px] text-ctrl-text2 truncate">
                    {person.role}
                  </span>
                </span>
                <button
                  type="button"
                  className="shrink-0 border border-ctrl-accent bg-[rgb(var(--ctrl-accent)/0.16)] text-ctrl-accent text-[11px] px-2.5 py-1.5 cursor-pointer hover:bg-ctrl-accent hover:text-white disabled:opacity-50 rounded-lg"
                  disabled={Boolean(busyId)}
                  onClick={() => onAdd(person)}
                >
                  {sameId(busyId, person.id) ? '…' : 'Přidat'}
                </button>
              </div>
            ))}
          </div>}
          {error && <div className="mt-3 text-ctrl-danger text-[11px]">{error}</div>}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function PeoplePage() {
  const { userId, groupId } = useParams()
  const navigate = useNavigate()
  const {
    profile,
    members,
    notifications,
    markNotificationsAsRead,
    chatInbox: partners,
    chatInboxLoaded: partnersLoaded,
    chatInboxError: partnerError,
    noteChatPartner,
    clearChatUnread,
    setOpenDirectConversation,
  } = useAppData()
  const [query, setQuery] = useState('')
  const [conversationId, setConversationId] = useState(null)
  const [messages, setMessages] = useState([])
  const [loadingThread, setLoadingThread] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const [groupChats, setGroupChats] = useState([])
  const [groupsLoaded, setGroupsLoaded] = useState(false)
  const [creatingGroup, setCreatingGroup] = useState(false)
  const [groupName, setGroupName] = useState('')
  const [pickedIds, setPickedIds] = useState([])
  const [savingGroup, setSavingGroup] = useState(false)
  const [groupError, setGroupError] = useState(null)
  const [editingMembers, setEditingMembers] = useState(false)
  const [memberQuery, setMemberQuery] = useState('')
  const [memberBusyId, setMemberBusyId] = useState(null)
  const [memberError, setMemberError] = useState(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null)
  const [openMenuId, setOpenMenuId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editText, setEditText] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState(null)
  const [replyingTo, setReplyingTo] = useState(null)
  const [pinnedMsg, setPinnedMsg] = useState(null)
  const [profilePerson, setProfilePerson] = useState(null)
  const [reactions, setReactions] = useState([])
  const [reactionPickerId, setReactionPickerId] = useState(null)
  const [actionSheet, setActionSheet] = useState(null)
  const [partnerReadAt, setPartnerReadAt] = useState(null)
  const bottomRef = useRef(null)
  const listRef = useRef(null)
  const composerRef = useRef(null)
  const partnersRef = useRef(partners)
  partnersRef.current = partners

  const others = useMemo(
    () => members.filter(m => String(m.id) !== String(profile.id)),
    [members, profile.id],
  )

  const me = useMemo(
    () => members.find(m => sameId(m.id, profile.id)) || profile,
    [members, profile],
  )

  const selected = groupId
    ? null
    : sameId(userId, profile.id)
      ? me
      : (others.find(m => String(m.id) === String(userId)) ?? null)
  const selfNotes = Boolean(selected && sameId(selected.id, profile.id))
  const activeGroup = groupChats.find(chat => String(chat.id) === String(groupId)) ?? null
  const groupMissing = Boolean(groupId && groupsLoaded && !activeGroup)
  const threadOpen = Boolean(selected || groupId)
  const lastChatKey = `ctrl-last-chat:${profile.id}`

  useEffect(() => {
    const path = selected ? `/chat/${selected.id}` : activeGroup ? `/chat/skupina/${activeGroup.id}` : null
    if (!path) return
    try {
      localStorage.setItem(lastChatKey, path)
    } catch {}
  }, [selected, activeGroup, lastChatKey])

  useEffect(() => {
    if (!groupMissing) return
    try {
      if (localStorage.getItem(lastChatKey) === `/chat/skupina/${groupId}`) localStorage.removeItem(lastChatKey)
    } catch {}
  }, [groupMissing, groupId, lastChatKey])

  // On mobile, /chat is the conversation list itself, so only desktop jumps straight into a thread.
  useEffect(() => {
    if (userId || groupId) return
    if (!window.matchMedia('(min-width: 901px)').matches) return
    let lastPath = null
    try {
      lastPath = localStorage.getItem(lastChatKey)
    } catch {}
    if (lastPath) {
      navigate(lastPath, { replace: true })
      return
    }
    if (!partnersLoaded || partners.length === 0) return
    const latest = [...partners].sort((a, b) => String(b.lastAt || '').localeCompare(String(a.lastAt || '')))[0]
    if (latest?.otherId) navigate(`/chat/${latest.otherId}`, { replace: true })
  }, [userId, groupId, lastChatKey, partnersLoaded, partners, navigate])

  const partnerIds = useMemo(
    () => new Set(partners.map(partner => String(partner.otherId).toLowerCase())),
    [partners],
  )
  const lastAtById = useMemo(() => {
    const map = new Map()
    for (const partner of partners) map.set(String(partner.otherId).toLowerCase(), partner.lastAt || '')
    return map
  }, [partners])

  const unreadById = useMemo(() => {
    const map = new Map()
    for (const partner of partners) map.set(String(partner.otherId).toLowerCase(), partner.unreadCount || 0)
    return map
  }, [partners])

  const unreadByGroupId = useMemo(() => {
    const map = new Map()
    for (const item of notifications) {
      if (item.read) continue
      const id = groupIdFromNotification(item)
      if (!id) continue
      const key = String(id).toLowerCase()
      map.set(key, (map.get(key) || 0) + 1)
    }
    return map
  }, [notifications])

  const sortByRecent = useCallback((list) => (
    [...list].sort((a, b) => {
      const left = lastAtById.get(String(a.id).toLowerCase()) || ''
      const right = lastAtById.get(String(b.id).toLowerCase()) || ''
      if (left !== right) return right.localeCompare(left)
      return a.name.localeCompare(b.name, 'cs')
    })
  ), [lastAtById])

  const searching = query.trim().length > 0

  const matchesQuery = useCallback((member) => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    const teams = teamNames(member).join(' ')
    return `${member.name} ${member.role || ''} ${teams}`.toLowerCase().includes(q)
  }, [query])

  const notesMatch = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return true
    const labels = ['poznámky', 'poznamky', 'pro sebe', 'osobní', 'osobni']
    return labels.some(label => label.startsWith(q) || q.startsWith(label))
      || `${me.name || ''} ${me.role || ''}`.toLowerCase().includes(q)
  }, [query, me.name, me.role])

  const inboxPeople = useMemo(() => {
    const rows = others.filter(member => (
      partnerIds.has(String(member.id).toLowerCase())
      || (selected && sameId(member.id, selected.id))
    ))
    return sortByRecent(rows)
  }, [others, partnerIds, selected, sortByRecent])

  const existingSearch = useMemo(
    () => sortByRecent(others.filter(member => partnerIds.has(String(member.id).toLowerCase()) && matchesQuery(member))),
    [matchesQuery, others, partnerIds, sortByRecent],
  )

  const newSearch = useMemo(
    () => others
      .filter(member => !partnerIds.has(String(member.id).toLowerCase()) && matchesQuery(member))
      .sort((a, b) => a.name.localeCompare(b.name, 'cs')),
    [matchesQuery, others, partnerIds],
  )

  const groupPickerPeople = useMemo(() => {
    const picked = new Set(pickedIds.map(id => String(id).toLowerCase()))
    const rows = others.filter(member => picked.has(String(member.id).toLowerCase()) || (searching && matchesQuery(member)))
    const byId = new Map()
    for (const member of rows) byId.set(String(member.id), member)
    return groupByTeam([...byId.values()])
  }, [matchesQuery, others, pickedIds, searching])

  const visibleGroupChats = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return groupChats
    return groupChats.filter(chat => {
      const names = (chat.member_ids || [])
        .map(id => members.find(member => String(member.id) === String(id))?.name || '')
        .join(' ')
      return `${chat.name} ${names}`.toLowerCase().includes(q)
    })
  }, [groupChats, members, query])

  const loadThread = useCallback(async (otherId) => {
    setLoadingThread(true)
    setError(null)
    setMessages([])
    setPinnedMsg(null)
    setConversationId(null)
    try {
      const id = await findDirectConversation(supabase, profile.id, otherId)
      setConversationId(id)
      if (!id) return
      const { data, error: loadError } = await supabase
        .from('direct_messages')
        .select('*')
        .eq('conversation_id', id)
        .order('created_at', { ascending: true })
        .limit(200)
      if (loadError) throw loadError
      setMessages(data || [])
      setPinnedMsg((data || []).find(m => m.pinned) || null)
    } catch (e) {
      setError(e?.message || 'Zprávy se nepodařilo načíst.')
    } finally {
      setLoadingThread(false)
    }
  }, [profile.id])

  const loadGroupThread = useCallback(async (id) => {
    setLoadingThread(true)
    setError(null)
    setMessages([])
    setPinnedMsg(null)
    setConversationId(id)
    try {
      const { data, error: loadError } = await supabase
        .from('group_messages')
        .select('*')
        .eq('conversation_id', id)
        .order('created_at', { ascending: true })
        .limit(200)
      if (loadError) throw loadError
      setMessages(data || [])
      setPinnedMsg((data || []).find(m => m.pinned) || null)
    } catch (e) {
      setError(e?.message || 'Zprávy se nepodařilo načíst.')
    } finally {
      setLoadingThread(false)
    }
  }, [])

  useEffect(() => {
    setEditingMembers(false)
    setMemberQuery('')
    setMemberError(null)
    setMemberBusyId(null)
  }, [groupId])

  useEffect(() => {
    let cancelled = false
    listMyGroupConversations(supabase, profile.id)
      .then(rows => {
        if (cancelled) return
        setGroupChats(prev => {
          const byId = new Map(rows.map(row => [row.id, row]))
          for (const chat of prev) {
            if (!byId.has(chat.id)) byId.set(chat.id, chat)
          }
          return [...byId.values()].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        })
      })
      .catch(() => {
        if (!cancelled) setGroupError('Skupiny se nepodařilo načíst.')
      })
      .finally(() => {
        if (!cancelled) setGroupsLoaded(true)
      })
    return () => { cancelled = true }
  }, [profile.id])

  useEffect(() => {
    if (groupId || !conversationId) {
      setOpenDirectConversation(null)
      return undefined
    }
    setOpenDirectConversation(conversationId)
    return () => setOpenDirectConversation(null)
  }, [groupId, conversationId, setOpenDirectConversation])

  useEffect(() => {
    if (groupId || !conversationId || !selected?.id) return undefined
    const partner = partnersRef.current.find(item => sameId(item.otherId, selected.id))
    if (partner?.conversationId && !sameId(partner.conversationId, conversationId)) return undefined
    const otherId = selected.id
    let cancelled = false
    markDirectConversationRead(supabase, profile.id, conversationId)
      .then(() => {
        if (!cancelled) clearChatUnread(otherId)
      })
      .catch(() => {})
    return () => { cancelled = true }
  }, [groupId, conversationId, selected?.id, messages.length, profile.id, clearChatUnread])

  useEffect(() => {
    if (groupId || !conversationId) {
      setPartnerReadAt(null)
      return undefined
    }
    let cancelled = false
    fetchPartnerReadAt(supabase, conversationId, profile.id)
      .then(readAt => {
        if (!cancelled) setPartnerReadAt(readAt)
      })
      .catch(() => {})
    const channel = supabase
      .channel(`direct-read-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'direct_conversation_reads',
          filter: `conversation_id=eq.${conversationId}`,
        },
        payload => {
          const row = payload.new
          if (!row?.user_id || String(row.user_id) === String(profile.id)) return
          setPartnerReadAt(row.last_read_at || null)
        },
      )
      .subscribe()
    return () => {
      cancelled = true
      supabase.removeChannel(channel)
    }
  }, [groupId, conversationId, profile.id])

  useEffect(() => {
    const ids = groupId
      ? notifications
        .filter(item => {
          if (item.read) return false
          if (item.type === 'group') return sameId(item.ref_id, groupId)
          if (item.type !== 'direct' && item.type !== 'reaction') return false
          const fromRef = parseGroupNotificationRef(item.ref_id)
          return fromRef ? sameId(fromRef, groupId) : false
        })
        .map(item => item.id)
      : selected?.id
        ? notifications
          .filter(item => (
            (item.type === 'direct' || item.type === 'reaction')
            && !item.read
            && !parseGroupNotificationRef(item.ref_id)
            && (sameId(item.created_by, selected.id) || sameId(item.ref_id, selected.id))
          ))
          .map(item => item.id)
        : []
    if (ids.length) markNotificationsAsRead(ids)
  }, [groupId, selected?.id, notifications, markNotificationsAsRead])

  useEffect(() => {
    if (groupId) {
      if (!groupsLoaded) return
      if (groupMissing) {
        setConversationId(null)
        setMessages([])
        setLoadingThread(false)
        return
      }
      loadGroupThread(groupId)
      return
    }
    if (!selected) {
      setConversationId(null)
      setMessages([])
      setError(null)
      return
    }
    loadThread(selected.id)
  }, [groupId, groupsLoaded, groupMissing, selected, loadGroupThread, loadThread])

  useEffect(() => {
    const threadId = groupId || conversationId
    if (!threadId) return undefined
    if (groupId && groupMissing) return undefined
    const table = groupId ? 'group_messages' : 'direct_messages'
    const channel = supabase
      .channel(`${table}-${threadId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table,
          filter: `conversation_id=eq.${threadId}`,
        },
        payload => {
          setMessages(prev => {
            if (prev.some(m => m.id === payload.new.id)) return prev
            return [...prev, payload.new]
          })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table,
          filter: `conversation_id=eq.${threadId}`,
        },
        payload => {
          const updated = payload.new
          setMessages(prev => prev.map(m => {
            if (m.id === updated.id) return { ...m, ...updated }
            if (updated.pinned && m.pinned) return { ...m, pinned: false, pinned_by: null }
            return m
          }))
          setPinnedMsg(prev => {
            if (updated.pinned) return updated
            if (prev?.id === updated.id) return null
            return prev
          })
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'DELETE',
          schema: 'public',
          table,
          filter: `conversation_id=eq.${threadId}`,
        },
        payload => {
          setMessages(prev => prev.filter(m => m.id !== payload.old.id))
          setPinnedMsg(prev => (prev?.id === payload.old.id ? null : prev))
        },
      )
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [conversationId, groupId, groupMissing])

  useEffect(() => {
    setConfirmDeleteId(null)
    setOpenMenuId(null)
    setEditingId(null)
    setEditText('')
    setEditError(null)
    setReplyingTo(null)
    setPinnedMsg(null)
    setReactionPickerId(null)
    setActionSheet(null)
  }, [selected?.id, groupId])

  useEffect(() => {
    const threadId = groupId || conversationId
    if (!threadId) {
      setReactions([])
      return undefined
    }
    const scope = groupId ? 'group' : 'direct'
    let cancelled = false
    supabase
      .from('chat_message_reactions')
      .select('scope, message_id, user_id, emoji')
      .eq('conversation_id', threadId)
      .eq('scope', scope)
      .then(({ data }) => {
        if (!cancelled) setReactions(data || [])
      })
    const channel = supabase
      .channel(`chat-reactions-${scope}-${threadId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'chat_message_reactions',
          filter: `conversation_id=eq.${threadId}`,
        },
        payload => {
          if (payload.eventType === 'DELETE') {
            const row = payload.old
            if (!row?.message_id || (row.scope && row.scope !== scope)) return
            setReactions(prev => prev.filter(item => !(
              item.scope === scope
              && sameId(item.message_id, row.message_id)
              && sameId(item.user_id, row.user_id)
            )))
            return
          }
          const row = payload.new
          if (!row?.message_id || row.scope !== scope) return
          setReactions(prev => [
            ...prev.filter(item => !(
              item.scope === scope
              && sameId(item.message_id, row.message_id)
              && sameId(item.user_id, row.user_id)
            )),
            { scope, message_id: row.message_id, user_id: row.user_id, emoji: row.emoji },
          ])
        },
      )
      .subscribe()
    return () => {
      cancelled = true
      supabase.removeChannel(channel)
    }
  }, [groupId, conversationId])

  useEffect(() => {
    if (!reactionPickerId && openMenuId == null) return undefined
    const close = (event) => {
      if (event.target.closest?.('[data-reaction-picker]')) return
      if (event.target.closest?.('[data-chat-message-actions]')) return
      setReactionPickerId(null)
      setOpenMenuId(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [reactionPickerId, openMenuId])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, selected?.id, groupId])

  useEffect(() => {
    autosizeTextarea(composerRef.current)
  }, [input])

  const handleComposerFocus = () => {
    // Klávesnice se vysouvá animovaně, výška seznamu se mění se zpožděním.
    ;[0, 150, 350, 600].forEach((ms) =>
      setTimeout(() => {
        const el = listRef.current
        if (el) el.scrollTop = el.scrollHeight
      }, ms),
    )
  }

  const togglePick = (id) => {
    const key = String(id)
    setPickedIds(prev => (
      prev.some(item => String(item) === key)
        ? prev.filter(item => String(item) !== key)
        : [...prev, id]
    ))
  }

  const cancelGroup = () => {
    setCreatingGroup(false)
    setGroupName('')
    setPickedIds([])
    setGroupError(null)
  }

  const changeMembers = async (nextIds, busyId, failMessage) => {
    if (!activeGroup || memberBusyId) return
    if (nextIds.filter(id => !sameId(id, profile.id)).length < 1) {
      setMemberError('Ve skupině musí zůstat aspoň jeden další člověk.')
      return
    }
    setMemberBusyId(busyId)
    setMemberError(null)
    try {
      const saved = await updateGroupMembers(supabase, activeGroup.id, nextIds)
      setGroupChats(prev => prev.map(chat => (sameId(chat.id, saved.id) ? saved : chat)))
      setMemberQuery('')
    } catch (e) {
      setMemberError(e?.message || failMessage)
    } finally {
      setMemberBusyId(null)
    }
  }

  const addMember = (person) => {
    if (!activeGroup) return
    changeMembers([...(activeGroup.member_ids || []), person.id], person.id, 'Člověka se nepodařilo přidat.')
  }

  const removeMember = (personId) => {
    if (!activeGroup || sameId(personId, profile.id)) return
    const next = (activeGroup.member_ids || []).filter(id => !sameId(id, personId))
    changeMembers(next, personId, 'Člověka se nepodařilo odebrat.')
  }

  const submitGroup = async () => {
    const name = groupName.trim()
    if (!name || pickedIds.length < 2 || savingGroup) return
    setSavingGroup(true)
    setGroupError(null)
    try {
      const created = await createGroupConversation(supabase, profile.id, name, pickedIds)
      setGroupChats(prev => [created, ...prev.filter(chat => chat.id !== created.id)])
      cancelGroup()
      navigate(`/chat/skupina/${created.id}`)
    } catch {
      setGroupError('Skupinu se nepodařilo založit.')
    } finally {
      setSavingGroup(false)
    }
  }

  const startReply = (message) => {
    const name = sameId(message.author_id, profile.id)
      ? 'Ty'
      : (authorName(members, message.author_id) || 'Neznámý')
    const snapshot = buildReplySnapshot(message, name)
    if (!snapshot) return
    setReplyingTo(snapshot)
    setOpenMenuId(null)
    setConfirmDeleteId(null)
    setReactionPickerId(null)
    requestAnimationFrame(() => composerRef.current?.focus())
  }

  const pinMessage = async (message, pin = true) => {
    setOpenMenuId(null)
    const scope = groupId ? 'group' : 'direct'
    const { error: pinError } = await supabase.rpc('pin_people_message', {
      p_scope: scope,
      p_message_id: message.id,
      p_pin: pin,
    })
    if (pinError) {
      setError(pinError.message || 'Připnutí se nepodařilo.')
      return
    }
    setMessages(prev => prev.map(m => ({
      ...m,
      pinned: pin && m.id === message.id,
      pinned_by: pin && m.id === message.id ? profile.id : null,
    })))
    setPinnedMsg(pin ? { ...message, pinned: true, pinned_by: profile.id } : null)
  }

  const send = async () => {
    if (sending) return
    if (!groupId && !selected) return
    const text = input.trim()
    if (!text) return
    setSending(true)
    setError(null)
    const replyFields = replyingTo ? {
      reply_to_id: replyingTo.reply_to_id,
      reply_to_author_name: replyingTo.reply_to_author_name,
      reply_to_snippet: replyingTo.reply_to_snippet,
    } : {}
    try {
      if (groupId) {
        const { data: saved, error: insertError } = await supabase.from('group_messages').insert([{
          conversation_id: groupId,
          author_id: profile.id,
          text,
          ...replyFields,
        }]).select('*').single()
        if (insertError) throw insertError
        setMessages(prev => (prev.some(m => m.id === saved.id) ? prev : [...prev, saved]))
        const recipients = (activeGroup?.member_ids || []).filter(id => !sameId(id, profile.id))
        await Promise.allSettled(recipients.map(memberId => createNotification({
          ...buildGroupMessageNotification({
            authorName: profile.name,
            groupName: activeGroup?.name,
            messageText: text,
            recipientId: String(memberId),
            groupId,
          }),
          created_by: profile.id,
        })))
      } else {
        const id = conversationId || await ensureDirectConversation(supabase, profile.id, selected.id)
        if (!conversationId) setConversationId(id)
        const { data: saved, error: insertError } = await supabase.from('direct_messages').insert([{
          conversation_id: id,
          author_id: profile.id,
          text,
          ...replyFields,
        }]).select('*').single()
        if (insertError) throw insertError
        setMessages(prev => (prev.some(m => m.id === saved.id) ? prev : [...prev, saved]))
        noteChatPartner(selected.id, saved.created_at, id)
        markDirectConversationRead(supabase, profile.id, id)
          .then(() => clearChatUnread(selected.id))
          .catch(() => {})
        if (!sameId(selected.id, profile.id)) {
          await createNotification({
            ...buildDirectMessageNotification({
              authorName: profile.name,
              messageText: text,
              recipientId: String(selected.id),
              senderId: String(profile.id),
            }),
            created_by: profile.id,
          })
        }
      }
      setInput('')
      setReplyingTo(null)
    } catch (e) {
      setError(e?.message || 'Zprávu se nepodařilo odeslat.')
    } finally {
      setSending(false)
    }
  }

  const toggleReaction = async (message, emoji) => {
    const scope = groupId ? 'group' : 'direct'
    const threadId = groupId || conversationId
    if (!threadId) return
    const mine = reactions.find(item => (
      item.scope === scope
      && sameId(item.message_id, message.id)
      && sameId(item.user_id, profile.id)
    ))
    setReactionPickerId(null)
    if (mine?.emoji === emoji) {
      setReactions(prev => prev.filter(item => !(
        item.scope === scope
        && sameId(item.message_id, message.id)
        && sameId(item.user_id, profile.id)
      )))
      const { error: deleteError } = await supabase
        .from('chat_message_reactions')
        .delete()
        .eq('scope', scope)
        .eq('message_id', message.id)
        .eq('user_id', profile.id)
      if (deleteError) setError(deleteError.message || 'Reakci se nepodařilo sundat.')
      return
    }
    const row = {
      scope,
      message_id: message.id,
      conversation_id: threadId,
      user_id: profile.id,
      emoji,
    }
    setReactions(prev => [
      ...prev.filter(item => !(
        item.scope === scope
        && sameId(item.message_id, message.id)
        && sameId(item.user_id, profile.id)
      )),
      row,
    ])
    const { error: saveError } = await supabase
      .from('chat_message_reactions')
      .upsert(row, { onConflict: 'scope,message_id,user_id' })
    if (saveError) {
      setError(saveError.message || 'Reakci se nepodařilo uložit.')
      return
    }
    if (!sameId(message.author_id, profile.id)) {
      createNotification({
        ...buildReactionNotification({
          authorName: profile.name,
          emoji,
          messageText: message.text,
          recipientId: String(message.author_id),
          reactorId: String(profile.id),
          groupId: groupId || null,
          groupName: activeGroup?.name || null,
        }),
        created_by: profile.id,
      }).catch(() => {})
    }
  }

  const removeMessage = async (message) => {
    setConfirmDeleteId(null)
    setOpenMenuId(null)
    const { error: deleteError } = await supabase
      .from(groupId ? 'group_messages' : 'direct_messages')
      .delete()
      .eq('id', message.id)
      .eq('author_id', profile.id)
    if (deleteError) setError(deleteError.message || 'Zprávu se nepodařilo smazat.')
  }

  const startEdit = (message) => {
    if (!canEditMessage(message)) return
    setEditError(null)
    setEditingId(message.id)
    setEditText(message.text || '')
    setOpenMenuId(null)
    setConfirmDeleteId(null)
    setReactionPickerId(null)
  }

  const cancelEdit = () => {
    setEditingId(null)
    setEditText('')
    setEditError(null)
  }

  const saveEdit = async (message) => {
    if (!canEditMessage(message) || editSaving) return
    const text = editText.trim()
    if (!text) return

    setEditSaving(true)
    setEditError(null)
    const updatedAt = new Date().toISOString()
    const { data, error: saveError } = await supabase
      .from(groupId ? 'group_messages' : 'direct_messages')
      .update({ text, updated_at: updatedAt })
      .eq('id', message.id)
      .eq('author_id', profile.id)
      .select('id, text, updated_at')
      .maybeSingle()
    setEditSaving(false)

    if (saveError || !data) {
      setEditError(
        saveError?.message?.includes('policy')
          ? 'Úpravu zablokovalo oprávnění v databázi.'
          : 'Úpravu se nepodařilo uložit.'
      )
      return
    }

    setMessages(prev => prev.map(m => (
      m.id === message.id ? { ...m, text: data.text, updated_at: data.updated_at } : m
    )))
    cancelEdit()
  }

  return (
    <div className="grid grid-cols-[300px_minmax(0,1fr)] min-[1400px]:grid-cols-[340px_minmax(0,1fr)] h-[calc(100dvh-56px)] max-[900px]:grid-cols-1 max-[900px]:grid-rows-[minmax(0,1fr)] max-[900px]:h-auto max-[900px]:min-h-0 max-[900px]:flex-1 max-[900px]:overflow-hidden">
      <aside className={cn(
        'bg-ctrl-bg2 light:bg-ctrl-panel2 border-r border-ctrl-border flex flex-col min-h-0 overflow-hidden max-[900px]:bg-ctrl-panel max-[900px]:border max-[900px]:rounded-xl',
        threadOpen && 'max-[900px]:hidden',
      )}>
        <div className="shrink-0 px-3 pb-2">
          <div className="flex items-center gap-2 h-[60px] -mx-3 px-4 mb-3 border-b border-ctrl-border">
            <div className="flex-1 min-w-0 text-[15px] font-semibold text-ctrl-text">Zprávy</div>
            <button
              type="button"
              aria-pressed={creatingGroup}
              className={cn(
                'shrink-0 border text-[12px] font-medium px-2.5 h-7 cursor-pointer rounded-lg transition-colors',
                creatingGroup
                  ? 'border-ctrl-border bg-transparent text-ctrl-text2 hover:border-ctrl-danger hover:text-ctrl-danger'
                  : 'border-ctrl-border bg-transparent text-ctrl-text2 hover:border-ctrl-accent hover:text-ctrl-accent',
              )}
              onClick={() => (creatingGroup ? cancelGroup() : setCreatingGroup(true))}
            >
              {creatingGroup ? 'Zrušit' : '+ Skupina'}
            </button>
          </div>
          <input
            className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-2 px-3 text-[16px] lg:text-[13px] font-sans outline-none focus:border-ctrl-accent rounded-lg"
            placeholder={creatingGroup ? 'Hledat jméno do skupiny' : 'Najít člověka nebo poznámky'}
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          {creatingGroup && (
            <input
              className="w-full mt-2 bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-2 px-3 text-[16px] lg:text-[13px] font-sans outline-none focus:border-ctrl-accent rounded-lg"
              placeholder="Název skupiny"
              maxLength={60}
              value={groupName}
              onChange={e => setGroupName(e.target.value)}
            />
          )}
          {(groupError || partnerError) && !creatingGroup && (
            <div className="mt-2 text-ctrl-danger text-[11px]">{groupError || partnerError}</div>
          )}
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-2 pb-2">
          {visibleGroupChats.length > 0 && (
            <div>
              <div className="px-4 pt-4 pb-1.5 text-[11px] font-medium text-ctrl-text3">
                Skupiny
              </div>
              {visibleGroupChats.map(chat => {
                const active = String(chat.id) === String(groupId)
                const unread = unreadByGroupId.get(String(chat.id).toLowerCase()) || 0
                return (
                  <button
                    key={chat.id}
                    type="button"
                    aria-current={active ? 'true' : undefined}
                    aria-label={unread > 0 ? `${chat.name}, ${unreadLabel(unread)}` : undefined}
                    className={cn(
                      'relative w-full text-left pl-2.5 pr-8 py-2 flex items-center gap-3 border-0 cursor-pointer rounded-lg transition-colors duration-150',
                      active
                        ? 'bg-ctrl-accent/[0.14] shadow-[inset_3px_0_0_rgb(var(--ctrl-accent))]'
                        : 'bg-transparent hover:bg-ctrl-overlay/[0.04]',
                    )}
                    onClick={() => {
                      cancelGroup()
                      setQuery('')
                      navigate(`/chat/skupina/${chat.id}`)
                    }}
                  >
                    <span className="w-[34px] h-[34px] shrink-0 flex items-center justify-center text-[11px] font-semibold text-ctrl-violet bg-ctrl-violet/15 rounded-full">
                      {getInitials(chat.name)}
                    </span>
                    <span className="min-w-0">
                      <span className={cn(
                        'block text-[13px] font-semibold truncate',
                        active && 'text-ctrl-accent',
                      )}>
                        {chat.name}
                      </span>
                      <span className="block text-[11px] text-ctrl-text2 truncate">
                        {groupMemberLine(chat, members, profile.id)}
                      </span>
                    </span>
                    {unread > 0 ? (
                      <span className="absolute right-2.5 top-1/2 -translate-y-1/2 min-w-[18px] h-[18px] px-1.5 font-semibold flex items-center justify-center rounded-full bg-ctrl-danger text-white text-[11px] tabular-nums">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    ) : null}
                  </button>
                )
              })}
            </div>
          )}
          {creatingGroup && groupPickerPeople.map(([group, list]) => (
            <div key={group}>
              <div className="px-4 pt-4 pb-1.5 text-[11px] font-medium text-ctrl-text3 flex items-center gap-2">
                <span className={cn('w-1.5 h-1.5 rounded-full', bucketDotCls(group))} />
                {group}
              </div>
              {list.map(member => (
                <PersonRow
                  key={member.id}
                  member={member}
                  creatingGroup
                  picked={pickedIds.some(id => sameId(id, member.id))}
                  onClick={() => togglePick(member.id)}
                />
              ))}
            </div>
          ))}
          {creatingGroup && groupPickerPeople.length === 0 && (
            <div className="px-3 py-6 text-[12px] text-ctrl-text2 leading-relaxed">
              {searching ? 'Nikdo takový tu není.' : 'Napiš jméno do hledání a vyber aspoň dva lidi.'}
            </div>
          )}
          {!creatingGroup && !searching && (
            <div>
              <div className="px-4 pt-4 pb-1.5 text-[11px] font-medium text-ctrl-text3">
                Konverzace
              </div>
              <PersonRow
                member={me}
                title="Poznámky"
                subtitle="Jen pro tebe"
                active={!groupId && sameId(me.id, userId)}
                onClick={() => {
                  setQuery('')
                  navigate(`/chat/${me.id}`)
                }}
              />
              {inboxPeople.map(member => (
                <PersonRow
                  key={member.id}
                  member={member}
                  unread={unreadById.get(String(member.id).toLowerCase()) || 0}
                  active={!groupId && sameId(member.id, userId)}
                  onClick={() => {
                    setQuery('')
                    navigate(`/chat/${member.id}`)
                  }}
                />
              ))}
            </div>
          )}
          {!creatingGroup && searching && (notesMatch || existingSearch.length > 0) && (
            <div>
              <div className="px-4 pt-4 pb-1.5 text-[11px] font-medium text-ctrl-text3">
                Konverzace
              </div>
              {notesMatch && (
                <PersonRow
                  member={me}
                  title="Poznámky"
                  subtitle="Jen pro tebe"
                  active={!groupId && sameId(me.id, userId)}
                  onClick={() => {
                    setQuery('')
                    navigate(`/chat/${me.id}`)
                  }}
                />
              )}
              {existingSearch.map(member => (
                <PersonRow
                  key={member.id}
                  member={member}
                  unread={unreadById.get(String(member.id).toLowerCase()) || 0}
                  active={!groupId && sameId(member.id, userId)}
                  onClick={() => {
                    setQuery('')
                    navigate(`/chat/${member.id}`)
                  }}
                />
              ))}
            </div>
          )}
          {!creatingGroup && searching && newSearch.length > 0 && (
            <div>
              <div className="px-4 pt-4 pb-1.5 text-[11px] font-medium text-ctrl-text3">
                Začít chat
              </div>
              {newSearch.map(member => (
                <PersonRow
                  key={member.id}
                  member={member}
                  active={!groupId && sameId(member.id, userId)}
                  onClick={() => {
                    setQuery('')
                    navigate(`/chat/${member.id}`)
                  }}
                />
              ))}
            </div>
          )}
          {!creatingGroup && !searching && !partnersLoaded && (
            <div className="px-3 py-6 text-[12px] text-ctrl-text2">Načítám konverzace...</div>
          )}
          {!creatingGroup && !searching && partnersLoaded && inboxPeople.length === 0 && visibleGroupChats.length === 0 && (
            <div className="px-3 py-4 text-[12px] text-ctrl-text2 leading-relaxed">
              Ostatní lidi najdeš ve vyhledávání nahoře.
            </div>
          )}
          {!creatingGroup && searching && !notesMatch && existingSearch.length === 0 && newSearch.length === 0 && visibleGroupChats.length === 0 && (
            <div className="px-3 py-6 text-[12px] text-ctrl-text2">Nikdo takový tu není.</div>
          )}
        </div>
        {creatingGroup && (
          <div className="shrink-0 p-3 border-t border-ctrl-border">
            {groupError && <div className="text-ctrl-danger text-[11px] mb-2">{groupError}</div>}
            <button
              type="button"
              className="w-full border-0 py-2.5 text-[13px] font-semibold cursor-pointer bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50 rounded-lg"
              disabled={savingGroup || pickedIds.length < 2 || !groupName.trim()}
              onClick={submitGroup}
            >
              {savingGroup ? '…' : 'Založit skupinu'}
            </button>
            <div className="mt-2 text-[11px] text-ctrl-text2">
              {pickedIds.length < 2
                ? 'Hledej jména a vyber aspoň dva další lidi. Chat uvidí jen oni a ty.'
                : `Ve skupině budeš ty a ${peopleCount(pickedIds.length)}.`}
            </div>
          </div>
        )}
      </aside>

      <section className={cn(
        'bg-ctrl-panel flex flex-col min-h-0 min-w-0 overflow-hidden max-[900px]:bg-ctrl-bg',
        !threadOpen && 'max-[900px]:hidden',
      )}>
        {!threadOpen && (
          <div className="flex-1 flex items-center justify-center px-6 text-center">
            <div>
              <div className="text-[15px] font-bold mb-1">Napiš komukoli</div>
              <div className="text-[12px] text-ctrl-text2 max-w-sm">
                Nahoře máš Poznámky jen pro sebe. V seznamu jsou jinak jen lidé, se kterými už máš aspoň jednu zprávu. Ostatní najdeš ve vyhledávání.
              </div>
            </div>
          </div>
        )}

        {groupId && !groupsLoaded && (
          <div className="flex-1 flex items-center justify-center text-ctrl-text2 text-[13px]">Načítám skupinu...</div>
        )}

        {groupMissing && (
          <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-3">
            <div className="text-[13px] text-ctrl-text2">Tuhle skupinu nevidíš.</div>
            <button
              type="button"
              className="border border-ctrl-border bg-transparent text-ctrl-text2 text-[11px] px-2 py-1 cursor-pointer rounded-lg"
              onClick={() => navigate('/chat')}
            >
              Zpět
            </button>
          </div>
        )}

        {(selected || activeGroup) && (
          <>
            <div className="shrink-0 h-[60px] px-4 border-b border-ctrl-border flex items-center gap-3 max-[900px]:h-[60px] max-[900px]:pl-1 max-[900px]:pr-3 max-[900px]:gap-2 max-[900px]:bg-ctrl-panel">
              <button
                type="button"
                aria-label="Zpět na seznam chatů"
                className="hidden max-[900px]:flex w-11 h-11 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-ctrl-text cursor-pointer transition-colors active:bg-ctrl-overlay/[0.08]"
                onClick={() => navigate('/chat')}
              >
                <IconArrowLeft className="w-6 h-6" />
              </button>
              {selected ? (
                <button
                  type="button"
                  className="flex items-center gap-3 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer group/person"
                  onClick={() => setProfilePerson(selected)}
                >
                  <ChatUserAvatar
                    initials={getInitials(selected.name)}
                    isOnline={isUserOnline(selected.last_seen)}
                    status={selected.status || 'active'}
                  />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-bold truncate group-hover/person:text-ctrl-accent max-[900px]:text-[17px] max-[900px]:font-semibold">
                      {selfNotes ? 'Poznámky' : selected.name}
                    </span>
                    <span className="block text-[11px] text-ctrl-text2 truncate">
                      {selfNotes
                        ? 'Jen pro tebe'
                        : `${selected.role}${teamNames(selected).length > 0 ? ` · ${teamNames(selected).join(', ')}` : ''}`}
                    </span>
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  className="flex items-center gap-3 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer group/group"
                  onClick={() => setEditingMembers(true)}
                >
                  <span className="w-[34px] h-[34px] shrink-0 flex items-center justify-center text-[11px] font-semibold text-ctrl-violet bg-ctrl-violet/15 rounded-full">
                    {getInitials(activeGroup.name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-bold truncate group-hover/group:text-ctrl-accent max-[900px]:text-[17px] max-[900px]:font-semibold">
                      {activeGroup.name}
                    </span>
                    <span className="block text-[11px] text-ctrl-text2 truncate">
                      {groupMemberPreview(activeGroup, members, profile.id)}
                    </span>
                  </span>
                </button>
              )}
            </div>

            {pinnedMsg && (
              <div className="shrink-0 px-5 pt-2">
                <PinnedMessageBanner
                  authorName={
                    sameId(pinnedMsg.author_id, profile.id)
                      ? 'Ty'
                      : authorName(members, pinnedMsg.author_id)
                  }
                  text={pinnedMsg.text}
                  onOpen={() => document.getElementById(`msg-${pinnedMsg.id}`)?.scrollIntoView({
                    behavior: 'smooth',
                    block: 'center',
                  })}
                  onUnpin={() => pinMessage(pinnedMsg, false)}
                />
              </div>
            )}

            <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain py-5 px-6 max-[900px]:px-4 flex flex-col gap-2.5">
              {loadingThread && <div className="text-ctrl-text2 text-[13px]">Načítám zprávy...</div>}
              {!loadingThread && messages.length === 0 && (
                <div className="m-auto text-center text-ctrl-text2 text-[13px] max-w-xs leading-relaxed">
                  {activeGroup
                    ? 'Ještě tu nic není. Zprávu uvidí jen členové skupiny.'
                    : selfNotes
                      ? 'Sem si můžeš napsat poznámky. Vidíš je jen ty.'
                      : 'Ještě si nepíšete. Zprávu uvidíte jen vy dva.'}
                </div>
              )}
              {messages.map((message, index) => {
                const mine = String(message.author_id) === String(profile.id)
                const confirming = confirmDeleteId === message.id
                const menuOpen = openMenuId === message.id
                const editing = editingId === message.id
                const editable = canEditMessage(message)
                const previous = messages[index - 1]
                const showDay = messageDayKey(message.created_at) !== messageDayKey(previous?.created_at)
                const messageReactions = groupedReactions(reactions, message.id, profile.id)
                const pickerOpen = reactionPickerId === message.id
                const reactionButton = (
                  <div
                    className="relative mb-1 shrink-0 max-[900px]:hidden"
                    data-reaction-picker
                    onMouseDown={e => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      aria-label="Reakce na zprávu"
                      aria-expanded={pickerOpen}
                      className={cn(
                        'w-7 h-7 rounded-full border-0 bg-transparent text-ctrl-text3 text-[16px] leading-none cursor-pointer transition-opacity flex items-center justify-center',
                        pickerOpen
                          ? 'opacity-100 pointer-events-auto text-ctrl-text'
                          : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto max-[900px]:opacity-70 max-[900px]:pointer-events-auto',
                      )}
                      onClick={() => {
                        setOpenMenuId(null)
                        setConfirmDeleteId(null)
                        setReactionPickerId(current => current === message.id ? null : message.id)
                      }}
                    >
                      <IconSmile className="w-4 h-4" />
                    </button>
                    {pickerOpen && !editing && (
                      <div
                        className={cn(
                          'absolute bottom-full mb-1 z-30 flex gap-0.5 p-1 bg-ctrl-panel2 border border-ctrl-border shadow-[0_8px_24px_rgba(0,0,0,0.5)] rounded-full',
                          mine ? 'right-0' : 'left-0',
                        )}
                        role="listbox"
                        aria-label="Vybrat reakci"
                      >
                        {MESSAGE_REACTIONS.map(emoji => {
                          const active = messageReactions.some(item => item.emoji === emoji && item.mine)
                          return (
                            <button
                              key={emoji}
                              type="button"
                              aria-label={`Reakce ${emoji}`}
                              aria-pressed={active}
                              className={cn(
                                'w-8 h-8 rounded-full border-0 text-[16px] leading-none cursor-pointer transition-colors',
                                active
                                  ? 'bg-[rgb(var(--ctrl-accent)/0.2)]'
                                  : 'bg-transparent hover:bg-ctrl-panel',
                              )}
                              onClick={() => toggleReaction(message, emoji)}
                            >
                              {emoji}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
                return (
                  <Fragment key={message.id}>
                  {showDay && (
                    <div className="flex justify-center pt-1 pb-0.5">
                      <span className="text-[11px] text-ctrl-text3">
                        {formatChatDayLabel(message.created_at)}
                      </span>
                    </div>
                  )}
                  <SwipeableMessage
                    id={`msg-${message.id}`}
                    className={cn('group flex items-end gap-1.5', mine ? 'justify-end' : 'justify-start')}
                    disabled={editing}
                    onSwipeReply={() => startReply(message)}
                    onLongPress={rect => {
                      setOpenMenuId(null)
                      setReactionPickerId(null)
                      setConfirmDeleteId(null)
                      setActionSheet({ message, rect })
                    }}
                  >
                    {mine && !editing && (
                      <div
                        className="relative mb-1 shrink-0 max-[900px]:hidden"
                        data-chat-message-actions
                        onMouseDown={e => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          aria-label="Akce se zprávou"
                          aria-expanded={menuOpen || confirming}
                          className={cn(
                            'w-7 h-7 rounded-full border-0 bg-transparent text-ctrl-text3 text-[16px] leading-none cursor-pointer transition-opacity flex items-center justify-center',
                            menuOpen || confirming
                              ? 'opacity-100 pointer-events-auto text-ctrl-text'
                              : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto max-[900px]:opacity-70 max-[900px]:pointer-events-auto',
                          )}
                          onClick={() => {
                            setConfirmDeleteId(null)
                            setReactionPickerId(null)
                            setOpenMenuId(current => current === message.id ? null : message.id)
                          }}
                        >
                          <IconMore className="w-4 h-4" />
                        </button>
                        {menuOpen && (
                          <div className="absolute bottom-full right-0 mb-1 z-20 min-w-[120px] bg-ctrl-panel2 border border-ctrl-border shadow-[0_8px_24px_rgba(0,0,0,0.5)] rounded-md overflow-hidden">
                            <button
                              type="button"
                              className="w-full text-left py-2 px-3 text-[11px] text-ctrl-text hover:bg-ctrl-panel transition-colors duration-200"
                              onMouseDown={e => e.stopPropagation()}
                              onClick={() => startReply(message)}
                            >
                              Odpovědět
                            </button>
                            <button
                              type="button"
                              className="w-full text-left py-2 px-3 text-[11px] text-ctrl-text hover:bg-ctrl-panel transition-colors duration-200"
                              onMouseDown={e => e.stopPropagation()}
                              onClick={() => pinMessage(message, !message.pinned)}
                            >
                              {message.pinned ? 'Odepnout' : 'Připnout'}
                            </button>
                            <button
                              type="button"
                              className={cn(
                                'w-full text-left py-2 px-3 text-[11px] transition-colors duration-200',
                                editable
                                  ? 'text-ctrl-text hover:bg-ctrl-panel'
                                  : 'text-ctrl-text3 cursor-not-allowed opacity-50'
                              )}
                              title={editable ? undefined : 'Úpravu lze provést do 10 minut od odeslání'}
                              disabled={!editable}
                              onMouseDown={e => e.stopPropagation()}
                              onClick={() => startEdit(message)}
                            >
                              Upravit
                            </button>
                            <button
                              type="button"
                              className="w-full text-left py-2 px-3 text-[11px] text-ctrl-danger hover:bg-[rgb(var(--ctrl-danger)/0.1)] transition-colors duration-200"
                              onMouseDown={e => e.stopPropagation()}
                              onClick={() => {
                                setOpenMenuId(null)
                                setConfirmDeleteId(message.id)
                              }}
                            >
                              Smazat
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                    {mine && !editing && reactionButton}
                    <div className="max-w-[min(85%,26rem)] min-[1200px]:max-w-[min(70%,40rem)]">
                      <div data-message-bubble className={cn(
                        'px-3.5 py-2.5',
                        mine
                          ? 'rounded-[18px_18px_6px_18px] bg-ctrl-accent text-white shadow-[0_8px_20px_rgb(var(--ctrl-accent)/0.18)]'
                          : 'rounded-[18px_18px_18px_6px] bg-ctrl-panel2 text-ctrl-text',
                      )}>
                        {activeGroup && !mine && (
                          <button
                            type="button"
                            className="mb-1 border-0 bg-transparent p-0 text-left text-[11px] font-semibold text-ctrl-accent cursor-pointer hover:underline"
                            onClick={() => {
                              const person = members.find(member => String(member.id) === String(message.author_id))
                              if (person) setProfilePerson(person)
                            }}
                          >
                            {authorName(members, message.author_id)}
                          </button>
                        )}
                        {!editing && (
                          <MessageReplyQuote
                            message={message}
                            mine={mine}
                            onClick={() => {
                              if (!message.reply_to_id) return
                              document.getElementById(`msg-${message.reply_to_id}`)?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'center',
                              })
                            }}
                          />
                        )}
                        {editing ? (
                          <div onClick={e => e.stopPropagation()}>
                            {editError && (
                              <div className="text-white/90 text-[11px] mb-2 bg-[rgb(var(--ctrl-danger)/0.35)] px-2 py-1 rounded">
                                {editError}
                              </div>
                            )}
                            <textarea
                              className="w-full min-h-[60px] bg-white/15 border border-white/30 text-white py-2 px-2.5 text-[16px] lg:text-[13px] font-sans outline-none resize-y focus:border-white placeholder:text-white/50 rounded-lg"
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
                                  const next = `${editText.slice(0, start)}\n${editText.slice(end)}`
                                  setEditText(next)
                                  requestAnimationFrame(() => {
                                    el.selectionStart = el.selectionEnd = start + 1
                                  })
                                  return
                                }
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault()
                                  saveEdit(message)
                                }
                              }}
                            />
                            <div className="flex gap-2 mt-2 justify-end">
                              <button
                                type="button"
                                className="text-[11px] text-white/70 hover:text-white transition-colors"
                                disabled={editSaving}
                                onClick={cancelEdit}
                              >
                                Zrušit
                              </button>
                              <button
                                type="button"
                                className="text-[11px] text-white hover:text-white/90 transition-colors disabled:opacity-50"
                                disabled={editSaving || !editable || !editText.trim()}
                                onClick={() => saveEdit(message)}
                              >
                                {editSaving ? '…' : 'Uložit'}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <RichText
                            text={message.text}
                            className="text-[14px] leading-relaxed"
                            linkCls={mine ? 'text-white' : 'text-ctrl-accent hover:text-ctrl-accent2'}
                            codeCls={mine ? 'bg-white/15' : 'bg-ctrl-overlay/10'}
                          />
                        )}
                        {!editing && (
                          <div className={cn(
                            'mt-1 flex items-center gap-1 text-[11px]',
                            mine ? 'justify-end text-white/70' : 'text-ctrl-text3',
                          )}>
                            <span>{formatMessageTimeLabel(message)}</span>
                            {mine && !activeGroup && !selfNotes && (
                              <ReadMarks seen={messageWasSeen(message, partnerReadAt)} />
                            )}
                          </div>
                        )}
                      </div>
                      {confirming && (
                        <div className="mt-1.5 flex items-center justify-end gap-2">
                          <span className="text-[12px] text-ctrl-text2">Smazat tuhle zprávu?</span>
                          <button
                            type="button"
                            className="border border-ctrl-border bg-transparent text-ctrl-text2 text-[11px] px-2 py-1 cursor-pointer rounded-md"
                            onClick={() => setConfirmDeleteId(null)}
                          >
                            Ne
                          </button>
                          <button
                            type="button"
                            className="border-0 bg-ctrl-danger text-white text-[11px] font-semibold px-2.5 py-1 cursor-pointer rounded-md"
                            onClick={() => removeMessage(message)}
                          >
                            Smazat
                          </button>
                        </div>
                      )}
                      {messageReactions.length > 0 && !editing && (
                        <div className={cn('mt-1 flex flex-wrap gap-1', mine ? 'justify-end' : 'justify-start')}>
                          {messageReactions.map(item => (
                            <button
                              key={item.emoji}
                              type="button"
                              aria-pressed={item.mine}
                              className={cn(
                                'border px-1.5 py-0.5 rounded-full text-[12px] leading-none cursor-pointer',
                                item.mine
                                  ? 'border-ctrl-accent bg-[rgb(var(--ctrl-accent)/0.16)] text-ctrl-text'
                                  : 'border-ctrl-border bg-ctrl-bg3 text-ctrl-text2',
                              )}
                              onClick={() => toggleReaction(message, item.emoji)}
                            >
                              {item.emoji}{item.count > 1 ? ` ${item.count}` : ''}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {!mine && !editing && (
                      <div
                        className="relative mb-1 shrink-0 max-[900px]:hidden"
                        data-chat-message-actions
                        onMouseDown={e => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          aria-label="Akce se zprávou"
                          aria-expanded={menuOpen}
                          className={cn(
                            'w-7 h-7 rounded-full border-0 bg-transparent text-ctrl-text3 text-[16px] leading-none cursor-pointer transition-opacity flex items-center justify-center',
                            menuOpen
                              ? 'opacity-100 pointer-events-auto text-ctrl-text'
                              : 'opacity-0 pointer-events-none group-hover:opacity-100 group-hover:pointer-events-auto focus-visible:opacity-100 focus-visible:pointer-events-auto max-[900px]:opacity-70 max-[900px]:pointer-events-auto',
                          )}
                          onClick={() => {
                            setConfirmDeleteId(null)
                            setReactionPickerId(null)
                            setOpenMenuId(current => current === message.id ? null : message.id)
                          }}
                        >
                          <IconMore className="w-4 h-4" />
                        </button>
                        {menuOpen && (
                          <div className="absolute bottom-full left-0 mb-1 z-20 min-w-[120px] bg-ctrl-panel2 border border-ctrl-border shadow-[0_8px_24px_rgba(0,0,0,0.5)] rounded-md overflow-hidden">
                            <button
                              type="button"
                              className="w-full text-left py-2 px-3 text-[11px] text-ctrl-text hover:bg-ctrl-panel transition-colors duration-200"
                              onMouseDown={e => e.stopPropagation()}
                              onClick={() => startReply(message)}
                            >
                              Odpovědět
                            </button>
                            <button
                              type="button"
                              className="w-full text-left py-2 px-3 text-[11px] text-ctrl-text hover:bg-ctrl-panel transition-colors duration-200"
                              onMouseDown={e => e.stopPropagation()}
                              onClick={() => pinMessage(message, !message.pinned)}
                            >
                              {message.pinned ? 'Odepnout' : 'Připnout'}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                    {!mine && reactionButton}
                  </SwipeableMessage>
                  </Fragment>
                )
              })}
              <div ref={bottomRef} />
            </div>

            <div className="shrink-0 pt-2 pb-4 px-6 max-[900px]:px-3 max-[900px]:pb-[max(0.625rem,env(safe-area-inset-bottom))]">
              {error && <div className="text-ctrl-danger text-[11px] mb-2">{error}</div>}
              <ReplyComposerBanner reply={replyingTo} onCancel={() => setReplyingTo(null)} />
              <div className="flex gap-2 items-end">
                <textarea
                  ref={composerRef}
                  onFocus={handleComposerFocus}
                  rows={1}
                  className="flex-1 min-w-0 bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-3 px-4 text-[16px] lg:text-[14px] font-sans outline-none rounded-xl transition-colors focus:border-ctrl-accent resize-none min-h-[46px] max-h-[40vh] leading-snug max-[900px]:rounded-[24px] max-[900px]:min-h-[48px] max-[900px]:max-h-[30vh] max-[900px]:px-5 max-[900px]:bg-ctrl-panel2 max-[900px]:border-transparent"
                  placeholder={selfNotes ? 'Napsat poznámku…' : selected ? `Napsat ${selected.name.split(' ')[0]}…` : `Napsat do ${activeGroup.name}…`}
                  value={input}
                  disabled={sending}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault()
                      const el = e.target
                      const start = el.selectionStart ?? input.length
                      const end = el.selectionEnd ?? start
                      const next = `${input.slice(0, start)}\n${input.slice(end)}`
                      setInput(next)
                      requestAnimationFrame(() => {
                        el.selectionStart = el.selectionEnd = start + 1
                      })
                      return
                    }
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      send()
                    }
                  }}
                />
                <button
                  type="button"
                  className="w-[46px] h-[46px] shrink-0 flex items-center justify-center border-0 cursor-pointer rounded-xl bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-40 disabled:cursor-not-allowed max-[900px]:w-12 max-[900px]:h-12 max-[900px]:rounded-full max-[900px]:disabled:opacity-60"
                  disabled={sending || !input.trim()}
                  onClick={send}
                  aria-label="Odeslat"
                >
                  <IconSend className="w-[18px] h-[18px]" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
      {editingMembers && activeGroup && (
        <GroupInfoSheet
          chat={activeGroup}
          members={members}
          meId={profile.id}
          query={memberQuery}
          busyId={memberBusyId}
          error={memberError}
          onClose={() => {
            setEditingMembers(false)
            setMemberQuery('')
            setMemberError(null)
          }}
          onQuery={setMemberQuery}
          onAdd={addMember}
          onRemove={removeMember}
          onOpenPerson={(person) => {
            setEditingMembers(false)
            setMemberQuery('')
            setMemberError(null)
            setProfilePerson(person)
          }}
        />
      )}
      {actionSheet && (() => {
        const message = actionSheet.message
        const mine = sameId(message.author_id, profile.id)
        const editable = mine && canEditMessage(message)
        const actions = [
          { label: 'Odpovědět', Icon: IconReply, onClick: () => startReply(message) },
          ...(message.text ? [{
            label: 'Kopírovat',
            Icon: IconCopy,
            onClick: () => navigator.clipboard?.writeText(message.text).catch(() => {}),
          }] : []),
          { label: message.pinned ? 'Odepnout' : 'Připnout', Icon: IconPin, onClick: () => pinMessage(message, !message.pinned) },
          ...(mine ? [
            {
              label: 'Upravit',
              Icon: IconPencil,
              disabled: !editable,
              title: editable ? undefined : 'Úpravu lze provést do 10 minut od odeslání',
              onClick: () => startEdit(message),
            },
            { label: 'Smazat', Icon: IconTrash, danger: true, onClick: () => setConfirmDeleteId(message.id) },
          ] : []),
        ]
        return (
          <MessageActionSheet
            anchorRect={actionSheet.rect}
            mine={mine}
            reactions={MESSAGE_REACTIONS}
            activeReactions={groupedReactions(reactions, message.id, profile.id).filter(item => item.mine).map(item => item.emoji)}
            onReact={emoji => toggleReaction(message, emoji)}
            actions={actions}
            onClose={() => setActionSheet(null)}
            preview={(
              <div className={cn(
                'px-3.5 py-2.5',
                mine
                  ? 'rounded-[18px_18px_6px_18px] bg-ctrl-accent text-white'
                  : 'rounded-[18px_18px_18px_6px] bg-ctrl-panel2 text-ctrl-text',
              )}>
                {activeGroup && !mine && (
                  <div className="mb-1 text-[11px] font-semibold text-ctrl-accent">
                    {authorName(members, message.author_id)}
                  </div>
                )}
                <RichText
                  text={message.text}
                  className="text-[14px] leading-relaxed"
                  linkCls={mine ? 'text-white' : 'text-ctrl-accent'}
                  codeCls={mine ? 'bg-white/15' : 'bg-ctrl-overlay/10'}
                />
                <div className={cn('mt-1 text-[11px]', mine ? 'text-right text-white/70' : 'text-ctrl-text3')}>
                  {formatMessageTimeLabel(message)}
                </div>
              </div>
            )}
          />
        )
      })()}
      {profilePerson && (
        <ChatPersonCard
          member={profilePerson}
          onClose={() => setProfilePerson(null)}
          onMessage={
            String(profilePerson.id) === String(profile.id) || String(profilePerson.id) === String(selected?.id)
              ? null
              : () => {
                  const person = profilePerson
                  setProfilePerson(null)
                  navigate(`/chat/${person.id}`)
                }
          }
        />
      )}
    </div>
  )
}
