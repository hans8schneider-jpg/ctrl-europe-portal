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
    <div className="docs-no-print fixed inset-0 z-[300] flex items-end sm:items-center justify-center bg-black/60 p-4" onMouseDown={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-title"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-ctrl-panel border border-ctrl-border p-6"
        onMouseDown={event => event.stopPropagation()}
      >
        <div className="flex items-center gap-3 mb-5">
          <h2 id="share-title" className="text-lg font-bold">Sdílení</h2>
          <button type="button" onClick={onClose} className="ml-auto font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 hover:text-ctrl-text">
            Zavřít
          </button>
        </div>

        <div className="mb-6">
          <div className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 mb-2">Veřejný odkaz</div>
          {linkOn ? (
            <>
              <p className="text-sm text-ctrl-text2 mb-3">
                {role === 'edit'
                  ? 'Kdokoli s odkazem může dokument upravovat.'
                  : 'Kdokoli s odkazem může dokument číst.'}
              </p>
              <div className="flex gap-2 mb-3">
                <input
                  ref={urlRef}
                  readOnly
                  value={url}
                  className="flex-1 min-w-0 bg-ctrl-bg border border-ctrl-border text-ctrl-text px-3 py-2 text-sm outline-none"
                  aria-label="Veřejný odkaz"
                />
                <button type="button" onClick={copyUrl} className="shrink-0 border border-ctrl-border px-3 py-2 font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text2 hover:text-ctrl-text">
                  {copied ? 'Zkopírováno' : 'Kopírovat'}
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text2" htmlFor="public-role">
                  Přístup odkazem
                </label>
                <select
                  id="public-role"
                  value={role}
                  disabled={busy}
                  onChange={event => changePublicRole(event.target.value)}
                  className="bg-ctrl-bg border border-ctrl-border text-ctrl-text text-sm px-2 py-1.5"
                >
                  <option value="view">Čtení</option>
                  <option value="edit">Úpravy</option>
                </select>
                <button type="button" onClick={disableLink} disabled={busy} className="ml-auto font-mono text-[10px] tracking-[1px] uppercase text-ctrl-danger hover:text-ctrl-text disabled:opacity-50">
                  Vypnout odkaz
                </button>
              </div>
            </>
          ) : (
            <button type="button" onClick={enableLink} disabled={busy} className="bg-ctrl-accent text-white px-4 py-2 text-[12px] font-bold tracking-[1px] uppercase disabled:opacity-50">
              Zapnout odkaz
            </button>
          )}
        </div>

        <div className="border-t border-ctrl-border pt-5">
          <div className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 mb-3">Lidé s přístupem</div>
          {members.length === 0 ? (
            <p className="text-sm text-ctrl-text2 mb-4">Zatím dokument s nikým dalším nesdílíš.</p>
          ) : (
            <ul className="mb-4 flex flex-col gap-2">
              {members.map(member => (
                <li key={member.user_id} className="flex items-center gap-2">
                  <span className="flex-1 min-w-0 truncate text-sm">{profileName(member)}</span>
                  <select
                    value={member.role === 'edit' ? 'edit' : 'view'}
                    aria-label={`Role pro ${profileName(member)}`}
                    onChange={event => changeMemberRole(member.user_id, event.target.value)}
                    className="bg-ctrl-bg border border-ctrl-border text-ctrl-text text-sm px-2 py-1.5"
                  >
                    <option value="view">Čtení</option>
                    <option value="edit">Úpravy</option>
                  </select>
                  <button type="button" onClick={() => removeMember(member.user_id)} className="font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text2 hover:text-ctrl-danger">
                    Odebrat
                  </button>
                </li>
              ))}
            </ul>
          )}

          <label className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 mb-2 block" htmlFor="member-search">
            Přidat člověka
          </label>
          <input
            id="member-search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Hledat jméno"
            className="w-full bg-ctrl-bg border border-ctrl-border text-ctrl-text px-3 py-2 text-sm outline-none mb-2 focus:border-ctrl-accent"
          />
          <div className="max-h-40 overflow-y-auto border border-ctrl-border mb-3">
            {candidates.length === 0 ? (
              <p className="px-3 py-2 text-sm text-ctrl-text3">Nikdo k přidání.</p>
            ) : candidates.slice(0, 30).map(person => (
              <button
                key={person.id}
                type="button"
                onClick={() => setSelectedId(person.id)}
                className={`block w-full text-left px-3 py-2 text-sm hover:bg-[rgba(42,107,255,0.08)] ${selectedId === person.id ? 'text-ctrl-accent bg-[rgba(42,107,255,0.1)]' : 'text-ctrl-text'}`}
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
              className="bg-ctrl-bg border border-ctrl-border text-ctrl-text text-sm px-2 py-1.5"
            >
              <option value="view">Čtení</option>
              <option value="edit">Úpravy</option>
            </select>
            <button
              type="button"
              onClick={addMember}
              disabled={busy || !selectedId}
              className="bg-ctrl-accent text-white px-4 py-2 text-[12px] font-bold tracking-[1px] uppercase disabled:opacity-50"
            >
              Přidat
            </button>
          </div>
        </div>

        {error && <p className="mt-4 text-sm text-ctrl-danger">{error}</p>}
      </div>
    </div>
  )
}
