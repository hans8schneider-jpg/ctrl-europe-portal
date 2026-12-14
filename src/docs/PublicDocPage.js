import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { EditorContent, useEditor } from '@tiptap/react'
import { supabase } from '../supabase'
import { EMPTY_DOC } from './docModel'
import { useAutosave } from './autosave'
import { exportDocx } from './exportDocx'
import { DocToolbar, docsEditorExtensions } from './DocsEditorPage'

const actionCls = 'border border-ctrl-border px-3 py-1.5 font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text2 hover:text-ctrl-text hover:border-ctrl-accent disabled:opacity-50'

export function PublicDocPage() {
  const { token } = useParams()
  const [doc, setDoc] = useState(null)
  const [title, setTitle] = useState('')
  const [loading, setLoading] = useState(true)
  const [invalid, setInvalid] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [status, setStatus] = useState('')
  const [conflict, setConflict] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const [actionError, setActionError] = useState('')
  const hydratingRef = useRef(false)
  const onDocChangeRef = useRef(() => {})

  const canWrite = doc?.public_role === 'edit' && !conflict

  const autosave = useAutosave({
    enabled: canWrite,
    onStatus: setStatus,
    onConflict: () => setConflict(true),
    save: async ({ title: nextTitle, content, expected }) => {
      const { data, error } = await supabase.rpc('save_document_by_token', {
        token,
        next_content: content,
        next_title: nextTitle,
        expected_updated_at: expected,
      })
      if (error) throw error
      const updatedAt = data && typeof data === 'object' ? data.updated_at : null
      if (!updatedAt) return null
      return { updatedAt }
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
      setInvalid(false)
      setLoadError('')
      setConflict(false)
      const { data, error } = await supabase.rpc('open_document_by_token', { token })
      if (cancelled) return
      if (error) {
        setLoadError('Dokument se nepodařilo otevřít.')
        setLoading(false)
        return
      }
      if (!data || !data.id) {
        setInvalid(true)
        setDoc(null)
        setLoading(false)
        return
      }
      const content = data.content || EMPTY_DOC
      const writable = data.public_role === 'edit'
      autosaveRef.current.hydrate({
        title: data.title || '',
        content,
        updatedAt: data.updated_at,
      })
      setTitle(data.title || '')
      setDoc(data)
      setStatus(writable ? 'saved' : '')
      setLoading(false)
    }
    load()
    return () => { cancelled = true }
  }, [token, reloadKey])

  useEffect(() => {
    if (!editor || editor.isDestroyed || !doc) return
    hydratingRef.current = true
    editor.commands.setContent(doc.content || EMPTY_DOC, false)
    hydratingRef.current = false
  }, [editor, doc])

  useEffect(() => {
    if (!editor || editor.isDestroyed || !doc) return
    editor.setEditable(doc.public_role === 'edit')
  }, [editor, doc])

  function onTitle(event) {
    const value = event.target.value
    setTitle(value)
    if (doc?.public_role !== 'edit' || conflict) return
    autosave.markTitle(value)
  }

  function reload() {
    autosave.discardLocal()
    setConflict(false)
    setStatus('')
    setReloadKey(key => key + 1)
  }

  async function download() {
    setActionError('')
    try {
      await exportDocx(title, editor ? editor.getJSON() : autosave.contentRef.current)
    } catch {
      setActionError('DOCX se nepodařilo vytvořit.')
    }
  }

  return (
    <div className="docs-print-root min-h-screen bg-ctrl-bg text-ctrl-text">
      <header className="docs-no-print h-[54px] bg-ctrl-panel border-b border-ctrl-border flex items-center gap-3 px-4 sm:px-6">
        <span className="font-mono text-[10px] tracking-[3px] uppercase text-ctrl-text2">Sdílený dokument</span>
        {doc?.public_role === 'edit' && (
          <span className={`ml-auto font-mono text-[10px] tracking-[2px] uppercase ${status === 'error' ? 'text-ctrl-danger' : 'text-ctrl-text3'}`}>
            {conflict ? '' : status === 'saving' ? 'Ukládám…' : status === 'saved' ? 'Uloženo' : status === 'error' ? 'Uložení se nepovedlo.' : ''}
          </span>
        )}
      </header>

      <main className="max-w-[760px] mx-auto px-5 py-8">
        {loading && <p className="font-mono text-[11px] tracking-[2px] uppercase text-ctrl-text2">Načítám…</p>}
        {loadError && (
          <div>
            <p className="text-ctrl-text2 mb-4">{loadError}</p>
            <button type="button" onClick={reload} className={actionCls}>Načíst znovu</button>
          </div>
        )}
        {invalid && <p>Odkaz neplatí.</p>}

        {doc && !loading && (
          <>
            {conflict && (
              <div className="docs-no-print mb-4 border border-ctrl-warning text-ctrl-warning px-4 py-3 text-sm">
                <p>Dokument mezitím změnil někdo jiný.</p>
                <button type="button" onClick={reload} className="mt-2 font-mono text-[10px] tracking-[1px] uppercase text-ctrl-text hover:text-ctrl-accent">
                  Načíst znovu
                </button>
              </div>
            )}
            <div className="docs-no-print flex flex-wrap gap-2 mb-4">
              <button type="button" onClick={download} className={actionCls}>Stáhnout DOCX</button>
              <button type="button" onClick={() => window.print()} className={actionCls}>PDF</button>
            </div>
            {actionError && <p className="docs-no-print mb-3 text-sm text-ctrl-danger">{actionError}</p>}
            {doc.public_role === 'edit' && !conflict && <DocToolbar editor={editor} />}
            {doc.public_role === 'edit' ? (
              <input
                value={title}
                onChange={onTitle}
                readOnly={conflict}
                placeholder="Bez názvu"
                aria-label="Název dokumentu"
                className="docs-no-print w-full bg-transparent border-0 border-b border-transparent focus:border-ctrl-border text-[2rem] leading-tight font-bold text-ctrl-text outline-none mb-6 placeholder:text-ctrl-text3"
              />
            ) : (
              <h1 className="docs-no-print text-[2rem] leading-tight font-bold mb-6">{title || 'Bez názvu'}</h1>
            )}
            <h1 className="docs-print-title">{title || 'Bez názvu'}</h1>
            <EditorContent editor={editor} className="docs-editor" />
          </>
        )}
      </main>
    </div>
  )
}
