import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { docsOrigin, isDocsHost } from './hosts'

function profileName(row) {
  const profile = row?.profiles
  const record = Array.isArray(profile) ? profile[0] : profile
  return record?.name || 'Bez jména'
}

function publicUrl(token) {
  if (!token) return ''
  const origin = isDocsHost() ? window.location.origin : docsOrigin()
  return `${origin}/s/${token}`
}

function czechShareError(error) {
  if (!error) return ''
  if (error.code === '23505') return 'Tento člověk už k dokumentu přístup má.'
  return 'Změnu se nepodařilo uložit.'
}

export function ShareDialog({ id, publicToken, publicRole, onChanged, onClose }) {
  const [members, setMembers] = useState([])
  const [profiles, setProfiles] = useState([])
  const [ownerId, setOwnerId] = useState(null)
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState('')
  const [addRole, setAddRole] = useState('view')
  const [token, setToken] = useState(publicToken || null)
  const [role, setRole] = useState(publicRole === 'edit' ? 'edit' : 'view')
  const [linkOn, setLinkOn] = useState(Boolean(publicToken))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const urlRef = useRef(null)

  useEffect(() => {
    setToken(publicToken || null)
    setLinkOn(Boolean(publicToken))
    setRole(publicRole === 'edit' ? 'edit' : 'view')
  }, [publicToken, publicRole])

  useEffect(() => {
    let cancelled = false
    async function load() {
      const [{ data: sessionData }, accessResult, profilesResult] = await Promise.all([
        supabase.auth.getSession(),
        supabase.from('document_access').select('user_id, role, profiles(id, name)').eq('document_id', id),
        supabase.from('profiles').select('id, name').order('name'),
      ])
      if (cancelled) return
      if (accessResult.error || profilesResult.error) {
        setError('Sdílení se nepodařilo načíst.')
      }
      setOwnerId(sessionData.session?.user?.id || null)
      setMembers(accessResult.data || [])
      setProfiles(profilesResult.data || [])
    }
    load()
    return () => { cancelled = true }
  }, [id])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const memberIds = useMemo(() => new Set(members.map(member => member.user_id)), [members])

  const candidates = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('cs')
    return profiles.filter(person => {
      if (!person?.id || person.id === ownerId || memberIds.has(person.id)) return false
      if (!q) return true
      return String(person.name || '').toLocaleLowerCase('cs').includes(q)
    })
  }, [profiles, query, ownerId, memberIds])

  const url = publicUrl(token)

  async function commitDocument(patch) {
    setBusy(true)
    setError('')
    const { data, error: updateError } = await supabase
      .from('documents')
      .update(patch)
      .eq('id', id)
      .select('public_token, public_role, updated_at')
      .maybeSingle()
    setBusy(false)
    if (updateError || !data) {
      setError(czechShareError(updateError) || 'Změnu se nepodařilo uložit.')
      return null
    }
    setToken(data.public_token || null)
    setLinkOn(Boolean(data.public_token))
    setRole(data.public_role === 'edit' ? 'edit' : 'view')
    if (onChanged) await onChanged(data)
    return data
  }

  async function enableLink() {
    const nextRole = publicRole === 'edit' || publicRole === 'view' ? publicRole : 'view'
    await commitDocument({
      public_token: crypto.randomUUID(),
      public_role: nextRole,
    })
  }

  async function disableLink() {
    await commitDocument({ public_token: null, public_role: null })
  }

  async function changePublicRole(nextRole) {
    const previous = role
    setRole(nextRole)
    const saved = await commitDocument({ public_role: nextRole })
    if (!saved) setRole(previous)
  }

  async function reloadMembers() {
    const { data, error: loadError } = await supabase
      .from('document_access')
      .select('user_id, role, profiles(id, name)')
      .eq('document_id', id)
    if (loadError) {
      setError('Sdílení se nepodařilo načíst.')
      return
    }
    setMembers(data || [])
  }

  async function addMember() {
    if (!selectedId) return
    setBusy(true)
    setError('')
    const { error: insertError } = await supabase.from('document_access').insert({
      document_id: id,
      user_id: selectedId,
      role: addRole,
    })
    setBusy(false)
    if (insertError) {
      setError(czechShareError(insertError))
      return
    }
    setSelectedId('')
    setQuery('')
    await reloadMembers()
    if (onChanged) await onChanged()
  }

  async function changeMemberRole(userId, nextRole) {
    setError('')
    const previous = members
    setMembers(current => current.map(member => (
      member.user_id === userId ? { ...member, role: nextRole } : member
    )))
    const { error: updateError } = await supabase
      .from('document_access')
      .update({ role: nextRole })
      .eq('document_id', id)
      .eq('user_id', userId)
    if (updateError) {
      setMembers(previous)
      setError(czechShareError(updateError))
    }
  }

  async function removeMember(userId) {
    setError('')
    const { error: deleteError } = await supabase
      .from('document_access')
      .delete()
      .eq('document_id', id)
      .eq('user_id', userId)
    if (deleteError) {
      setError(czechShareError(deleteError))
      return
    }
    setMembers(prev => prev.filter(member => member.user_id !== userId))
  }

  async function copyUrl() {
    setCopied(false)
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch {
      if (urlRef.current) {
        urlRef.current.focus()
        urlRef.current.select()
      }
      setError('Odkaz se nepodařilo zkopírovat. Zkopíruj ho z pole.')
    }
  }

  return (
    <div className="docs-no-print gdocs-dialog-backdrop" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        className="gdocs-dialog"
        onMouseDown={event => event.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-5">
          <h2 id="share-title">Sdílení</h2>
          <button type="button" onClick={onClose} className="ml-auto text-sm text-[#5f6368] hover:text-[#202124]">
            Zavřít
          </button>
        </div>

        <div className="mb-6">
          <div className="text-sm text-[#444746] mb-2">Veřejný odkaz</div>
          {linkOn ? (
            <>
              <p className="text-sm text-[#444746] mb-3">
                {role === 'edit'
                  ? 'Kdokoli s odkazem může dokument upravovat.'
                  : 'Kdokoli s odkazem může dokument číst.'}
              </p>
              <div className="flex gap-2 mb-3">
                <input
                  ref={urlRef}
                  readOnly
                  value={url}
                  className="flex-1 min-w-0 px-3 py-2 text-sm"
                  aria-label="Veřejný odkaz"
                />
                <button type="button" onClick={copyUrl} className="shrink-0 border border-[#dadce0] rounded px-3 py-2 text-sm text-[#1a73e8]">
                  {copied ? 'Zkopírováno' : 'Kopírovat'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-sm text-[#444746]" htmlFor="public-role">
                  Přístup odkazem
                </label>
                <select
                  id="public-role"
                  value={role}
                  disabled={busy}
                  onChange={event => changePublicRole(event.target.value)}
                  className="text-sm px-2 py-1.5"
                >
                  <option value="view">Čtení</option>
                  <option value="edit">Úpravy</option>
                </select>
                <button type="button" onClick={disableLink} disabled={busy} className="ml-auto text-sm text-[#d93025] disabled:opacity-50">
                  Vypnout odkaz
                </button>
              </div>
            </>
          ) : (
            <button type="button" onClick={enableLink} disabled={busy} className="gdocs-share disabled:opacity-50">
              Zapnout odkaz
            </button>
          )}
        </div>

        <div className="border-t border-[#dadce0] pt-5">
          <div className="text-sm text-[#444746] mb-3">Lidé s přístupem</div>
          {members.length === 0 ? (
            <p className="text-sm text-[#444746] mb-4">Zatím dokument s nikým dalším nesdílíš.</p>
          ) : (
            <ul className="mb-4 flex flex-col gap-2">
              {members.map(member => (
                <li key={member.user_id} className="flex items-center gap-2">
                  <span className="flex-1 min-w-0 truncate text-sm">{profileName(member)}</span>
                  <select
                    value={member.role === 'edit' ? 'edit' : 'view'}
                    aria-label={`Role pro ${profileName(member)}`}
                    onChange={event => changeMemberRole(member.user_id, event.target.value)}
                    className="text-sm px-2 py-1.5"
                  >
                    <option value="view">Čtení</option>
                    <option value="edit">Úpravy</option>
                  </select>
                  <button type="button" onClick={() => removeMember(member.user_id)} className="text-sm text-[#5f6368] hover:text-[#d93025]">
                    Odebrat
                  </button>
                </li>
              ))}
            </ul>
          )}

          <label className="text-sm text-[#444746] mb-2 block" htmlFor="member-search">
            Přidat člověka
          </label>
          <input
            id="member-search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Hledat jméno"
            className="w-full px-3 py-2 text-sm mb-2"
          />
          <div className="max-h-40 overflow-y-auto border border-[#dadce0] rounded mb-3">
            {candidates.length === 0 ? (
              <p className="px-3 py-2 text-sm text-[#80868b]">Nikdo k přidání.</p>
            ) : candidates.slice(0, 30).map(person => (
              <button
                key={person.id}
                type="button"
                onClick={() => setSelectedId(person.id)}
                className={`block w-full text-left px-3 py-2 text-sm hover:bg-[#f1f3f4] ${selectedId === person.id ? 'bg-[#d3e3fd]' : ''}`}
              >
                {person.name || 'Bez jména'}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <select
              value={addRole}
              onChange={event => setAddRole(event.target.value)}
              aria-label="Role nového člověka"
              className="text-sm px-2 py-1.5"
            >
              <option value="view">Čtení</option>
              <option value="edit">Úpravy</option>
            </select>
            <button
              type="button"
              onClick={addMember}
              disabled={busy || !selectedId}
              className="gdocs-share disabled:opacity-50"
            >
              Přidat
            </button>
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-[#d93025]">{error}</p>}
      </div>
    </div>
  )
}
