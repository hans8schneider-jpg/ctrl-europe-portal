import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import LinkExtension from '@tiptap/extension-link'
import Placeholder from '@tiptap/extension-placeholder'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import Highlight from '@tiptap/extension-highlight'
import { Color } from '@tiptap/extension-color'
import TextStyle from '@tiptap/extension-text-style'
import Subscript from '@tiptap/extension-subscript'
import Superscript from '@tiptap/extension-superscript'
import { supabase } from '../supabase'
import { EMPTY_DOC, headingOutline } from './docModel'
import { useAutosave } from './autosave'
import { exportDocx } from './exportDocx'
import { ShareDialog } from './ShareDialog'
import { DocMark } from './DocMark'
import { Pagination } from './pagination'

export const docsEditorExtensions = [
  StarterKit,
  Underline,
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  Subscript,
  Superscript,
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Pagination,
  LinkExtension.configure({ openOnClick: false, autolink: true }),
  Placeholder.configure({ placeholder: '' }),
]

function Icon({ d }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden>
      <path d={d} />
    </svg>
  )
}

const ICONS = {
  undo: 'M12.5 8c-2.65 0-5.05.99-6.9 2.6L2 7v9h9l-3.62-3.62c1.39-1.16 3.16-1.88 5.12-1.88 3.54 0 6.55 2.31 7.6 5.5l2.37-.78C21.08 11.03 17.15 8 12.5 8z',
  redo: 'M18.4 10.6C16.55 8.99 14.15 8 11.5 8c-4.65 0-8.58 3.03-9.96 7.22L3.9 16c1.05-3.19 4.05-5.5 7.6-5.5 1.95 0 3.73.72 5.12 1.88L13 16h9V7l-3.6 3.6z',
  print: 'M19 8H5c-1.66 0-3 1.34-3 3v6h4v4h12v-4h4v-6c0-1.66-1.34-3-3-3zm-3 11H8v-5h8v5zm3-7c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm-1-9H6v4h12V3z',
  bullets: 'M4 10.5c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm0-6c-.83 0-1.5.67-1.5 1.5S3.17 7.5 4 7.5 5.5 6.83 5.5 6 4.83 4.5 4 4.5zm0 12c-.83 0-1.5.68-1.5 1.5s.68 1.5 1.5 1.5 1.5-.68 1.5-1.5-.67-1.5-1.5-1.5zM7 19h14v-2H7v2zm0-6h14v-2H7v2zm0-8v2h14V5H7z',
  numbers: 'M2 17h2v.5H3v1h1v.5H2v1h3v-4H2v1zm1-9h1V4H2v1h1v3zm-1 3h1.8L2 13.1v.9h3v-1H3.2L5 10.9V10H2v1zm5-6v2h14V5H7zm0 14h14v-2H7v2zm0-6h14v-2H7v2z',
  link: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
  strike: 'M10 19h4v-3h-4v3zM5 4v3h5v3h4V7h5V4H5zM3 14h18v-2H3v2z',
  alignLeft: 'M15 15H3v2h12v-2zm0-8H3v2h12V7zM3 13h18v-2H3v2zm0 8h18v-2H3v2zM3 3v2h18V3H3z',
  alignCenter: 'M7 15v2h10v-2H7zm-4 6h18v-2H3v2zm0-8h18v-2H3v2zm4-6v2h10V7H7zM3 3v2h18V3H3z',
  alignRight: 'M3 21h18v-2H3v2zm6-4h12v-2H9v2zm-6-4h18v-2H3v2zm6-4h12V7H9v2zM3 3v2h18V3H3z',
  alignJustify: 'M3 21h18v-2H3v2zm0-4h18v-2H3v2zm0-4h18v-2H3v2zm0-4h18V7H3v2zm0-6v2h18V3H3z',
  quote: 'M6 17h3l2-4V7H5v6h3zm8 0h3l2-4V7h-6v6h3z',
  code: 'M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z',
  rule: 'M4 11h16v2H4z',
  textColor: 'M5.49 17h2.42l1.27-3.58h5.65L16.09 17h2.42L13.25 3h-2.5L5.49 17zm4.42-5.61l2.03-5.79h.12l2.03 5.79H9.91z',
  highlight: 'M6 14l3 3v5h6v-5l3-3V9H6v5zm5-12h2v3h-2V2zM3.5 5.88l1.41-1.41 2.12 2.12L5.62 8 3.5 5.88zm13.46.71l2.12-2.12 1.41 1.41L18.38 8l-1.42-1.41z',
  clear: 'M3.27 5L2 6.27l6.97 6.97L6.5 19h3l1.57-3.66L16.73 21 18 19.73 3.55 5.27 3.27 5zM6 5v.18L8.82 8h2.4l-.72 1.68 2.1 2.1L14.21 8H20V5H6z',
}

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
      className="gdocs-tool"
    >
      {children}
    </button>
  )
}

function ColorTool({ title, icon, bar, value, onPick }) {
  return (
    <label className="gdocs-tool gdocs-color-tool" title={title} onMouseDown={event => event.preventDefault()}>
      <Icon d={icon} />
      <span className="gdocs-color-bar" style={{ background: bar }} />
      <input
        type="color"
        aria-label={title}
        value={value}
        onChange={event => onPick(event.target.value)}
      />
    </label>
  )
}

function blockStyle(editor) {
  if (editor.isActive('heading', { level: 1 })) return 'h1'
  if (editor.isActive('heading', { level: 2 })) return 'h2'
  if (editor.isActive('heading', { level: 3 })) return 'h3'
  return 'p'
}

function applyBlockStyle(editor, value) {
  const chain = editor.chain().focus()
  if (value === 'p') chain.setParagraph().run()
  else chain.setHeading({ level: Number(value.slice(1)) }).run()
}

function askLink(editor) {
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

export function DocToolbar({ editor }) {
  if (!editor) return null
  return (
    <div className="docs-no-print gdocs-toolbar">
      <ToolButton title="Zpět" disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()}><Icon d={ICONS.undo} /></ToolButton>
      <ToolButton title="Vpřed" disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()}><Icon d={ICONS.redo} /></ToolButton>
      <ToolButton title="Tisk" onClick={() => window.print()}><Icon d={ICONS.print} /></ToolButton>
      <span className="gdocs-tool-sep" />
      <select
        className="gdocs-style-select"
        aria-label="Styl odstavce"
        value={blockStyle(editor)}
        onChange={event => applyBlockStyle(editor, event.target.value)}
      >
        <option value="p">Normální text</option>
        <option value="h1">Nadpis 1</option>
        <option value="h2">Nadpis 2</option>
        <option value="h3">Nadpis 3</option>
      </select>
      <span className="gdocs-tool-sep" />
      <ToolButton title="Tučné" active={editor.isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()}><b>B</b></ToolButton>
      <ToolButton title="Kurzíva" active={editor.isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()}><i>I</i></ToolButton>
      <ToolButton title="Podtržení" active={editor.isActive('underline')} onClick={() => editor.chain().focus().toggleUnderline().run()}><u>U</u></ToolButton>
      <ToolButton title="Přeškrtnutí" active={editor.isActive('strike')} onClick={() => editor.chain().focus().toggleStrike().run()}><Icon d={ICONS.strike} /></ToolButton>
      <ColorTool
        title="Barva textu"
        icon={ICONS.textColor}
        bar={editor.getAttributes('textStyle').color || '#202124'}
        value={editor.getAttributes('textStyle').color || '#202124'}
        onPick={color => editor.chain().focus().setColor(color).run()}
      />
      <ColorTool
        title="Zvýraznění textu"
        icon={ICONS.highlight}
        bar={editor.getAttributes('highlight').color || '#fff475'}
        value={editor.getAttributes('highlight').color || '#fff475'}
        onPick={color => editor.chain().focus().setHighlight({ color }).run()}
      />
      <ToolButton title="Horní index" active={editor.isActive('superscript')} onClick={() => editor.chain().focus().toggleSuperscript().run()}><span className="gdocs-script">x²</span></ToolButton>
      <ToolButton title="Dolní index" active={editor.isActive('subscript')} onClick={() => editor.chain().focus().toggleSubscript().run()}><span className="gdocs-script">x₂</span></ToolButton>
      <span className="gdocs-tool-sep" />
      <ToolButton title="Odkaz" active={editor.isActive('link')} onClick={() => askLink(editor)}><Icon d={ICONS.link} /></ToolButton>
      <span className="gdocs-tool-sep" />
      <ToolButton title="Zarovnat vlevo" active={editor.isActive({ textAlign: 'left' })} onClick={() => editor.chain().focus().setTextAlign('left').run()}><Icon d={ICONS.alignLeft} /></ToolButton>
      <ToolButton title="Na střed" active={editor.isActive({ textAlign: 'center' })} onClick={() => editor.chain().focus().setTextAlign('center').run()}><Icon d={ICONS.alignCenter} /></ToolButton>
      <ToolButton title="Zarovnat vpravo" active={editor.isActive({ textAlign: 'right' })} onClick={() => editor.chain().focus().setTextAlign('right').run()}><Icon d={ICONS.alignRight} /></ToolButton>
      <ToolButton title="Do bloku" active={editor.isActive({ textAlign: 'justify' })} onClick={() => editor.chain().focus().setTextAlign('justify').run()}><Icon d={ICONS.alignJustify} /></ToolButton>
      <span className="gdocs-tool-sep" />
      <ToolButton title="Odrážky" active={editor.isActive('bulletList')} onClick={() => editor.chain().focus().toggleBulletList().run()}><Icon d={ICONS.bullets} /></ToolButton>
      <ToolButton title="Číslovaný seznam" active={editor.isActive('orderedList')} onClick={() => editor.chain().focus().toggleOrderedList().run()}><Icon d={ICONS.numbers} /></ToolButton>
      <ToolButton title="Citace" active={editor.isActive('blockquote')} onClick={() => editor.chain().focus().toggleBlockquote().run()}><Icon d={ICONS.quote} /></ToolButton>
      <ToolButton title="Blok kódu" active={editor.isActive('codeBlock')} onClick={() => editor.chain().focus().toggleCodeBlock().run()}><Icon d={ICONS.code} /></ToolButton>
      <ToolButton title="Vodorovná čára" onClick={() => editor.chain().focus().setHorizontalRule().run()}><Icon d={ICONS.rule} /></ToolButton>
      <span className="gdocs-tool-sep" />
      <ToolButton title="Vymazat formátování" onClick={() => editor.chain().focus().clearNodes().unsetAllMarks().unsetTextAlign().run()}><Icon d={ICONS.clear} /></ToolButton>
    </div>
  )
}

function accessRole(doc, userId) {
  const rows = Array.isArray(doc?.document_access) ? doc.document_access : []
  return rows.find(row => row.user_id === userId)?.role || null
}

export function DocsEditorPage({ userId, initials = '', userName = '' }) {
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
  const [outline, setOutline] = useState([])
  const [menuOpen, setMenuOpen] = useState(null)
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
    setOutline(headingOutline(json))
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
      setOutline(headingOutline(content))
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
    return <p className="px-8 py-16 text-sm text-[#5f6368]">Načítám…</p>
  }

  if (loadError) {
    return (
      <div className="px-8 py-16">
        <p className="mb-4 text-[#202124]">{loadError}</p>
        <button type="button" onClick={reload} className="text-sm text-[#1a73e8]">Načíst znovu</button>
      </div>
    )
  }

  if (missing || !doc) {
    return (
      <div className="px-8 py-16">
        <p className="mb-4 text-[#202124]">K tomuto dokumentu nemáš přístup.</p>
        <Link to="/" className="text-sm text-[#1a73e8]">Zpět na seznam</Link>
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
    <div>
      <header className="docs-no-print gdocs-editor-bar">
        <Link to="/" className="gdocs-brand gdocs-editor-logo" aria-label="Zpět na dokumenty" title="Dokumenty">
          <DocMark brand />
        </Link>
        <div className="gdocs-editor-main">
          <div className="gdocs-title-row">
            <input
              value={title}
              onChange={onTitle}
              readOnly={!canWrite || conflict}
              placeholder="Bez názvu"
              aria-label="Název dokumentu"
              className="gdocs-title-input"
              style={{ width: `${Math.min(40, Math.max(10, title.length + 3))}ch` }}
            />
            <span className={`gdocs-status ${status === 'error' ? 'text-[#d93025]' : ''}`}>{statusText}</span>
          </div>
          <nav className="gdocs-menubar" aria-label="Nabídky dokumentu">
            {menuOpen && <div className="gdocs-menu-backdrop" onClick={() => setMenuOpen(null)} />}
            <div className="gdocs-menu">
              <button type="button" className="gdocs-menubar-btn" aria-expanded={menuOpen === 'file'} onClick={() => setMenuOpen(menuOpen === 'file' ? null : 'file')}>Soubor</button>
              {menuOpen === 'file' && (
                <div className="gdocs-menu-panel gdocs-menu-left">
                  <button type="button" onClick={() => { setMenuOpen(null); download() }}>Stáhnout DOCX</button>
                  <button type="button" onClick={() => { setMenuOpen(null); window.print() }}>Stáhnout PDF</button>
                  {isOwner && !confirmDelete && (
                    <button type="button" onClick={() => { setMenuOpen(null); setConfirmDelete(true) }}>Smazat</button>
                  )}
                </div>
              )}
            </div>
            {canWrite && editor && (
              <div className="gdocs-menu">
                <button type="button" className="gdocs-menubar-btn" aria-expanded={menuOpen === 'edit'} onClick={() => setMenuOpen(menuOpen === 'edit' ? null : 'edit')}>Upravit</button>
                {menuOpen === 'edit' && (
                  <div className="gdocs-menu-panel gdocs-menu-left">
                    <button type="button" disabled={!editor.can().undo()} onClick={() => { setMenuOpen(null); editor.chain().focus().undo().run() }}>Zpět</button>
                    <button type="button" disabled={!editor.can().redo()} onClick={() => { setMenuOpen(null); editor.chain().focus().redo().run() }}>Vpřed</button>
                    <button type="button" onClick={() => { setMenuOpen(null); editor.chain().focus().selectAll().run() }}>Vybrat vše</button>
                  </div>
                )}
              </div>
            )}
            {canWrite && editor && (
              <div className="gdocs-menu">
                <button type="button" className="gdocs-menubar-btn" aria-expanded={menuOpen === 'format'} onClick={() => setMenuOpen(menuOpen === 'format' ? null : 'format')}>Formát</button>
                {menuOpen === 'format' && (
                  <div className="gdocs-menu-panel gdocs-menu-left">
                    <button type="button" onClick={() => { setMenuOpen(null); editor.chain().focus().toggleBold().run() }}>Tučné</button>
                    <button type="button" onClick={() => { setMenuOpen(null); editor.chain().focus().toggleItalic().run() }}>Kurzíva</button>
                    <button type="button" onClick={() => { setMenuOpen(null); editor.chain().focus().toggleUnderline().run() }}>Podtržení</button>
                    <button type="button" onClick={() => { setMenuOpen(null); editor.chain().focus().toggleStrike().run() }}>Přeškrtnutí</button>
                    <button type="button" onClick={() => { setMenuOpen(null); editor.chain().focus().clearNodes().unsetAllMarks().run() }}>Vymazat formátování</button>
                  </div>
                )}
              </div>
            )}
          </nav>
        </div>
        {isOwner && (
          <button type="button" className="gdocs-share" onClick={openShare} disabled={shareBusy}>
            {shareBusy ? 'Ukládám…' : 'Sdílet'}
          </button>
        )}
        {initials && <span className="gdocs-avatar" title={userName} aria-hidden>{initials}</span>}
      </header>

      {conflict && (
        <div className="docs-no-print gdocs-banner">
          <p>Dokument mezitím změnil někdo jiný.</p>
          <button type="button" onClick={reload}>Načíst znovu</button>
        </div>
      )}

      {isOwner && confirmDelete && (
        <div className="docs-no-print gdocs-banner">
          <p>Opravdu smazat tento dokument?</p>
          <button type="button" onClick={remove} disabled={deleting}>{deleting ? 'Mažu…' : 'Ano, smazat'}</button>
          <button type="button" onClick={() => setConfirmDelete(false)}>Zrušit</button>
        </div>
      )}
      {actionError && <p className="docs-no-print px-4 py-2 text-sm text-[#d93025]">{actionError}</p>}

      {canWrite && !conflict && <DocToolbar editor={editor} />}

      <div className="gdocs-stage">
        <aside className="docs-no-print gdocs-tabs">
          <h2>Karty dokumentu</h2>
          <div className="gdocs-tab">
            <DocMark compact />
            Karta 1
          </div>
          <div className="gdocs-outline">
            {outline.length === 0 ? (
              <p>Zde se objeví nadpisy, které přidáte do dokumentu.</p>
            ) : outline.map((item, index) => (
              <div key={`${item.text}-${index}`} style={{ paddingLeft: (item.level - 1) * 12 }}>
                {item.text}
              </div>
            ))}
          </div>
        </aside>
        <div className="gdocs-paper-wrap">
          <div className="gdocs-paper">
            <h1 className="docs-print-title">{title || 'Bez názvu'}</h1>
            <EditorContent editor={editor} className="docs-editor" />
          </div>
        </div>
      </div>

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
