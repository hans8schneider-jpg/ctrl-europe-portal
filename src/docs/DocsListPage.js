import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { EMPTY_DOC, previewText } from './docModel'
import { DocMark } from './DocMark'
import { ShareDialog } from './ShareDialog'

function openedLabel(ts) {
  const date = ts ? new Date(ts) : null
  if (!date || Number.isNaN(date.getTime())) return ''
  return `Upraveno ${date.getDate()}. ${date.getMonth() + 1}. ${date.getFullYear()}`
}

function sameId(left, right) {
  return String(left) === String(right)
}

function isOwner(doc, userId) {
  return sameId(doc.owner_id, userId)
}

function canRename(doc, userId) {
  if (isOwner(doc, userId)) return true
  const rows = Array.isArray(doc.document_access) ? doc.document_access : []
  return rows.some(row => sameId(row.user_id, userId) && row.role === 'edit')
}

export function DocsListPage({ userId, query = '' }) {
  const navigate = useNavigate()
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [creating, setCreating] = useState(false)
  const [menuId, setMenuId] = useState(null)
  const [renameDoc, setRenameDoc] = useState(null)
  const [renameTitle, setRenameTitle] = useState('')
  const [renameBusy, setRenameBusy] = useState(false)
  const [deleteDoc, setDeleteDoc] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [shareDoc, setShareDoc] = useState(null)

  useEffect(() => {
    let cancelled = false
    async function load() {
      const { data, error: loadError } = await supabase
        .from('documents')
        .select('id, title, content, updated_at, owner_id, public_token, public_role, document_access(role, user_id)')
        .order('updated_at', { ascending: false })
      if (cancelled) return
      if (loadError) {
        setError('Dokumenty se nepodařilo načíst.')
        setDocs([])
      } else {
        setError('')
        setDocs(data || [])
      }
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    if (!menuId) return undefined
    function close(event) {
      if (event.target.closest('[data-doc-menu]')) return
      setMenuId(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuId])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return docs
    return docs.filter(doc => (doc.title || 'Bez názvu').toLowerCase().includes(needle))
  }, [docs, query])

  async function createDoc() {
    setCreating(true)
    setError('')
    const { data, error: insertError } = await supabase
      .from('documents')
      .insert({
        owner_id: userId,
        title: 'Bez názvu',
        content: EMPTY_DOC,
      })
      .select('id')
      .single()
    setCreating(false)
    if (insertError || !data?.id) {
      setError('Dokument se nepodařilo vytvořit.')
      return
    }
    navigate(`/d/${data.id}`)
  }

  function openRename(doc) {
    setMenuId(null)
    setRenameTitle(doc.title || '')
    setRenameDoc(doc)
  }

  async function saveRename() {
    if (!renameDoc) return
    const title = renameTitle.trim() || 'Bez názvu'
    setRenameBusy(true)
    setError('')
    const { data, error: updateError } = await supabase
      .from('documents')
      .update({ title })
      .eq('id', renameDoc.id)
      .select('title, updated_at')
      .maybeSingle()
    setRenameBusy(false)
    if (updateError || !data) {
      setError('Dokument se nepodařilo přejmenovat.')
      return
    }
    setDocs(prev => prev.map(doc => (doc.id === renameDoc.id ? { ...doc, title: data.title, updated_at: data.updated_at } : doc)))
    setRenameDoc(null)
  }

  async function confirmDelete() {
    if (!deleteDoc) return
    setDeleteBusy(true)
    setError('')
    const { error: deleteError } = await supabase.from('documents').delete().eq('id', deleteDoc.id)
    setDeleteBusy(false)
    if (deleteError) {
      setError('Dokument se nepodařilo smazat.')
      return
    }
    setDocs(prev => prev.filter(doc => doc.id !== deleteDoc.id))
    setDeleteDoc(null)
  }

  function onShareChanged(row) {
    if (!shareDoc || !row || !Object.prototype.hasOwnProperty.call(row, 'public_token')) return
    setDocs(prev => prev.map(doc => (
      doc.id === shareDoc.id
        ? { ...doc, public_token: row.public_token, public_role: row.public_role, updated_at: row.updated_at || doc.updated_at }
        : doc
    )))
    setShareDoc(current => (current ? { ...current, public_token: row.public_token, public_role: row.public_role } : current))
  }

  return (
    <div className="gdocs-home">
      <h2 className="gdocs-section-label">Vytvořit nový dokument</h2>
      <button type="button" className="gdocs-create" onClick={createDoc} disabled={creating} aria-label="Nový dokument">
        <span className="gdocs-plus" aria-hidden>
          <span />
          <span />
        </span>
      </button>

      {error && <p className="mt-4 text-sm text-[#d93025]">{error}</p>}

      <h2 className="gdocs-section-label" style={{ marginTop: 36 }}>Poslední dokumenty</h2>
      {loading && <p className="text-sm text-[#5f6368]">Načítám…</p>}
      {!loading && visible.length === 0 && (
        <p className="text-sm text-[#5f6368]">
          {docs.length === 0 ? 'Zatím tu nemáš žádné dokumenty.' : 'Nic neodpovídá hledání.'}
        </p>
      )}
      <div className="gdocs-grid">
        {visible.map(doc => {
          const owner = isOwner(doc, userId)
          const renameAllowed = canRename(doc, userId)
          return (
            <div key={doc.id} className="gdocs-card">
              <button type="button" className="gdocs-card-open" onClick={() => navigate(`/d/${doc.id}`)}>
                <div className="gdocs-card-sheet">{previewText(doc.content) || ' '}</div>
                <div className="gdocs-card-meta">
                  <DocMark />
                  <div className="min-w-0">
                    <div className="gdocs-card-title">{doc.title || 'Bez názvu'}</div>
                    <div className="gdocs-card-when">{openedLabel(doc.updated_at)}</div>
                  </div>
                </div>
              </button>
              <button
                type="button"
                className="gdocs-card-more"
                data-doc-menu
                aria-label={`Akce pro ${doc.title || 'Bez názvu'}`}
                aria-expanded={menuId === doc.id}
                onClick={() => setMenuId(current => (current === doc.id ? null : doc.id))}
              >
                ⋮
              </button>
              {menuId === doc.id && (
                <div className="gdocs-menu-panel gdocs-card-menu" data-doc-menu>
                  <button type="button" disabled={!renameAllowed} onClick={() => openRename(doc)}>Přejmenovat</button>
                  <button type="button" disabled={!owner} onClick={() => { setMenuId(null); setShareDoc(doc) }}>Sdílet</button>
                  <button type="button" disabled={!owner} onClick={() => { setMenuId(null); setDeleteDoc(doc) }}>Smazat</button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      {renameDoc && (
        <div className="gdocs-dialog-backdrop" onMouseDown={() => setRenameDoc(null)}>
          <div className="gdocs-dialog" role="dialog" aria-labelledby="rename-title" onMouseDown={event => event.stopPropagation()}>
            <h2 id="rename-title">Přejmenovat</h2>
            <input
              className="w-full px-3 py-2 text-sm mt-4"
              value={renameTitle}
              autoFocus
              aria-label="Nový název"
              onChange={event => setRenameTitle(event.target.value)}
              onKeyDown={event => {
                if (event.key === 'Enter') saveRename()
              }}
            />
            <div className="flex justify-end gap-2 mt-4">
              <button type="button" className="gdocs-quiet" onClick={() => setRenameDoc(null)}>Zrušit</button>
              <button type="button" className="gdocs-share" disabled={renameBusy} onClick={saveRename}>
                {renameBusy ? 'Ukládám…' : 'Uložit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteDoc && (
        <div className="gdocs-dialog-backdrop" onMouseDown={() => setDeleteDoc(null)}>
          <div className="gdocs-dialog" role="dialog" aria-labelledby="delete-title" onMouseDown={event => event.stopPropagation()}>
            <h2 id="delete-title">Smazat dokument?</h2>
            <p className="text-sm text-[#444746] mt-3">{deleteDoc.title || 'Bez názvu'} se smaže i pro lidi, se kterými je sdílený.</p>
            <div className="flex justify-end gap-2 mt-4">
              <button type="button" className="gdocs-quiet" onClick={() => setDeleteDoc(null)}>Zrušit</button>
              <button type="button" className="gdocs-share" disabled={deleteBusy} onClick={confirmDelete}>
                {deleteBusy ? 'Mažu…' : 'Smazat'}
              </button>
            </div>
          </div>
        </div>
      )}

      {shareDoc && (
        <ShareDialog
          id={shareDoc.id}
          publicToken={shareDoc.public_token}
          publicRole={shareDoc.public_role}
          onChanged={onShareChanged}
          onClose={() => setShareDoc(null)}
        />
      )}
    </div>
  )
}
