import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import LinkExtension from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import { supabase } from '../supabase'
import { EMPTY_DOC } from './docModel'
import { useAutosave } from './autosave'
import { exportDocx } from './exportDocx'
import { ShareDialog } from './ShareDialog'

export const docsEditorExtensions = [
  StarterKit,
  LinkExtension.configure({ openOnClick: false, autolink: true }),
  Placeholder.configure({ placeholder: 'Začni psát…' }),
]

function ToolButton({ active, disabled, title, onClick, children }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={event => event.preventDefault()}
      onClick={onClick}
      className={`px-2.5 py-1.5 font-mono text-[11px] border border-ctrl-border disabled:opacity-40 ${active ? 'text-ctrl-accent border-ctrl-accent bg-[rgba(42,107,255,0.12)]' : 'text-ctrl-text2 hover:text-ctrl-text'}`}
    >
      {children}
    </button>
  )
}

export function DocToolbar({ editor }) {
  if (!editor) return null
  const setLink = () => {
    const previous = editor.getAttributes('link').href || 'https://'
    const entered = window.prompt('Adresa odkazu', previous)
    if (entered === null) return
    const url = entered.trim()
    if (!url) {
      editor.chain().focus().extendMarkRange('link').unsetLink().run()
      return
    }
    const href = /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
  }
  return (
    <div className="docs-no-print flex flex-wrap gap-1 mb-4">
      <ToolButton title="Tučné" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><span className="font-bold">B</span></ToolButton>
      <ToolButton title="Kurzíva" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><span className="italic">I</span></ToolButton>
      <ToolButton title="Nadpis 1" active={editor.isActive('heading', { level: 1 })} onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}>H1</ToolButton>
      <ToolButton title="Nadpis 2" active={editor.isActive('heading', { level: 2 })} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}>H2</ToolButton>
      <ToolButton title="Odrážky" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}>Odrážky</ToolButton>
      <ToolButton title="Číslovaný seznam" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}>1.</ToolButton>
      <ToolButton title="Odkaz" active={editor.isActive('link')} onClick={setLink}>Odkaz</ToolButton>
      <ToolButton title="Zpět" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}>Zpět</ToolButton>
      <ToolButton title="Vpřed" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}>Vpřed</ToolButton>
    </div>
  )
}

function accessRole(doc, userId) {
  const rows = Array.isArray(doc?.document_access) ? doc.document_access : []
  return rows.find(row => row.user_id === userId)?.role || null
}

const actionCls = 'border border-ctrl-border px-3 py-1.5 font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text2 hover:text-ctrl-text hover:border-ctrl-accent disabled:opacity-50'

export function DocsEditorPage({ userId }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const [doc, setDoc] = useState(null)
  const [title, setTitle] = useState('')
  const [link, setLink] = useState({ public_token: null, public_role: null })
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [status, setStatus] = useState('')
  const [conflict, setConflict] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [shareOpen, setShareOpen] = useState(false)
  const [shareBusy, setShareBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [actionError, setActionError] = useState('')
  const hydratingRef = useRef(false)
  const onDocChangeRef = useRef(() => {})

  const canWrite = Boolean(doc) && (doc.owner_id === userId || accessRole(doc, userId) === 'edit')
  const isOwner = Boolean(doc) && doc.owner_id === userId

  const autosave = useAutosave({
    enabled: canWrite && !conflict,
    onStatus: setStatus,
    onConflict: () => setConflict(true),
    save: async ({ title: nextTitle, content, expected }) => {
      const { data, error } = await supabase
        .from('documents')
        .update({ title: nextTitle, content })
        .eq('id', id)
        .eq('updated_at', expected)
        .select('updated_at')
        .maybeSingle()
      if (error) throw error
      if (!data?.updated_at) return null
      return { updatedAt: data.updated_at }
    },
  })
  const autosaveRef = useRef(autosave)
  autosaveRef.current = autosave

  const editor = useEditor({
    extensions: docsEditorExtensions,
    content: EMPTY_DOC,
    editable: false,
    onUpdate: ({ editor: instance }) => {
      onDocChangeRef.current(instance.getJSON())
    },
  })

  onDocChangeRef.current = (json) => {
    if (hydratingRef.current) return
    autosave.markContent(json)
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setMissing(false)
      setLoadError('')
      setConflict(false)
      const { data, error } = await supabase
        .from('documents')
        .select('id, title, content, owner_id, public_token, public_role, updated_at, document_access(role, user_id)')
        .eq('id', id)
        .maybeSingle()
      if (cancelled) return
      if (error) {
        setLoadError('Dokument se nepodařilo načíst.')
        setLoading(false)
        return
      }
      if (!data) {
        setMissing(true)
        setDoc(null)
        setLoading(false)
        return
      }
      const content = data.content || EMPTY_DOC
      autosaveRef.current.hydrate({
        title: data.title || '',
        content,
        updatedAt: data.updated_at,
      })
      setTitle(data.title || '')
      setLink({ public_token: data.public_token, public_role: data.public_role })
      setDoc(data)
      setStatus('saved')
      setConfirmDelete(false)
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [id, reloadKey, userId])

  useEffect(() => {
    if (!editor || editor.isDestroyed || !doc) return
    hydratingRef.current = true
    editor.commands.setContent(doc.content || EMPTY_DOC, false)
    hydratingRef.current = false
  }, [editor, doc])

  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    editor.setEditable(canWrite)
  }, [editor, canWrite])

  function onTitle(event) {
    const value = event.target.value
    setTitle(value)
    if (!canWrite || conflict) return
    autosave.markTitle(value)
  }

  function reload() {
    autosave.discardLocal()
    setConflict(false)
    setStatus('')
    setReloadKey(key => key + 1)
  }

  async function openShare() {
    setShareBusy(true)
    setActionError('')
    await autosave.flushAndLock()
    setShareBusy(false)
    setShareOpen(true)
  }

  function closeShare() {
    setShareOpen(false)
    autosave.unlock()
  }

  async function onShareChanged(row) {
    if (row?.updated_at) autosave.setUpdatedAt(row.updated_at)
    if (row && Object.prototype.hasOwnProperty.call(row, 'public_token')) {
      setLink({ public_token: row.public_token, public_role: row.public_role })
    }
  }

  async function remove() {
    setDeleting(true)
    setActionError('')
    autosave.discardLocal()
    await autosave.whenIdle()
    const { error } = await supabase.from('documents').delete().eq('id', id)
    if (error) {
      setActionError('Dokument se nepodařilo smazat.')
      setDeleting(false)
      return
    }
    navigate('/')
  }

  async function download() {
    setActionError('')
    try {
      await exportDocx(title, editor ? editor.getJSON() : autosave.contentRef.current)
    } catch {
      setActionError('DOCX se nepodařilo vytvořit.')
    }
  }

  if (loading) {
    return <p className="max-w-[760px] mx-auto px-5 py-16 font-mono text-[11px] tracking-[2px] uppercase text-ctrl-text2">Načítám…</p>
  }

  if (loadError) {
    return (
      <div className="max-w-[760px] mx-auto px-5 py-16">
        <p className="text-ctrl-text2 mb-4">{loadError}</p>
        <button type="button" onClick={reload} className={actionCls}>Načíst znovu</button>
      </div>
    )
  }

  if (missing || !doc) {
    return (
      <div className="max-w-[760px] mx-auto px-5 py-16">
        <p className="text-ctrl-text mb-4">K tomuto dokumentu nemáš přístup.</p>
        <Link to="/" className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-accent">Zpět na seznam</Link>
      </div>
    )
  }

  const statusText = conflict
    ? ''
    : status === 'saving'
      ? 'Ukládám…'
      : status === 'saved'
        ? 'Uloženo'
        : status === 'error'
          ? 'Uložení se nepovedlo.'
          : ''

  return (
    <div className="max-w-[760px] mx-auto px-5 py-8">
      <div className="docs-no-print flex items-center gap-3 mb-5">
        <Link to="/" className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 hover:text-ctrl-accent">Dokumenty</Link>
        <span className={`ml-auto font-mono text-[10px] tracking-[2px] uppercase ${status === 'error' ? 'text-ctrl-danger' : 'text-ctrl-text3'}`}>
          {statusText}
        </span>
      </div>

      {conflict && (
        <div className="docs-no-print mb-4 border border-ctrl-warning text-ctrl-warning px-4 py-3 text-sm">
          <p>Dokument mezitím změnil někdo jiný.</p>
          <button type="button" onClick={reload} className="mt-2 font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text hover:text-ctrl-accent">
            Načíst znovu
          </button>
        </div>
      )}

      <div className="docs-no-print flex flex-wrap items-center gap-2 mb-4">
        {isOwner && (
          <button type="button" onClick={openShare} disabled={shareBusy} className={actionCls}>
            {shareBusy ? 'Ukládám…' : 'Sdílet'}
          </button>
        )}
        {isOwner && !confirmDelete && (
          <button type="button" onClick={() => setConfirmDelete(true)} className={`${actionCls} hover:text-ctrl-danger hover:border-ctrl-danger`}>
            Smazat
          </button>
        )}
        {isOwner && confirmDelete && (
          <span className="flex flex-wrap items-center gap-2 text-sm text-ctrl-text2">
            Opravdu smazat?
            <button type="button" onClick={remove} disabled={deleting} className={`${actionCls} text-ctrl-danger`}>
              {deleting ? 'Mažu…' : 'Ano, smazat'}
            </button>
            <button type="button" onClick={() => setConfirmDelete(false)} className={actionCls}>Zrušit</button>
          </span>
        )}
        <button type="button" onClick={download} className={actionCls}>Stáhnout DOCX</button>
        <button type="button" onClick={() => window.print()} className={actionCls}>PDF</button>
      </div>
      {actionError && <p className="docs-no-print mb-3 text-sm text-ctrl-danger">{actionError}</p>}

      {canWrite && !conflict && <DocToolbar editor={editor} />}

      <input
        value={title}
        onChange={onTitle}
        readOnly={!canWrite || conflict}
        placeholder="Bez názvu"
        aria-label="Název dokumentu"
        className="docs-no-print w-full bg-transparent border-0 border-b border-transparent focus:border-ctrl-border text-[2rem] leading-tight font-bold text-ctrl-text outline-none mb-6 placeholder:text-ctrl-text3"
      />
      <h1 className="docs-print-title">{title || 'Bez názvu'}</h1>
      <EditorContent editor={editor} className="docs-editor" />

      {shareOpen && (
        <ShareDialog
          id={id}
          publicToken={link.public_token}
          publicRole={link.public_role}
          onChanged={onShareChanged}
          onClose={closeShare}
        />
      )}
    </div>
  )
}
