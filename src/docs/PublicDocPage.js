import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { EditorContent, useEditor } from '@tiptap/react'
import { supabase } from '../supabase'
import { EMPTY_DOC } from './docModel'
import { useAutosave } from './autosave'
import { exportDocx } from './exportDocx'
import { DocToolbar, docsEditorExtensions } from './DocsEditorPage'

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
    <div className="docs-print-root gdocs-app">
      <header className="docs-no-print gdocs-editor-bar">
        <span className="text-sm text-[#5f6368] px-2">Sdílený dokument</span>
        {doc?.public_role === 'edit' ? (
          <input
            value={title}
            onChange={onTitle}
            readOnly={conflict}
            placeholder="Bez názvu"
            aria-label="Název dokumentu"
            className="gdocs-title-input"
          />
        ) : (
          <span className="gdocs-title-input">{title || 'Bez názvu'}</span>
        )}
        {doc?.public_role === 'edit' && (
          <span className={`gdocs-status ${status === 'error' ? 'text-[#d93025]' : ''}`}>{statusText}</span>
        )}
        <button type="button" className="gdocs-quiet" onClick={download}>DOCX</button>
        <button type="button" className="gdocs-quiet" onClick={() => window.print()}>PDF</button>
      </header>

      {loading && <p className="px-8 py-16 text-sm text-[#5f6368]">Načítám…</p>}
      {loadError && (
        <div className="px-8 py-16">
          <p className="mb-4">{loadError}</p>
          <button type="button" onClick={reload} className="text-sm text-[#1a73e8]">Načíst znovu</button>
        </div>
      )}
      {invalid && <p className="px-8 py-16">Odkaz neplatí.</p>}

      {doc && !loading && (
        <>
          {conflict && (
            <div className="docs-no-print gdocs-banner">
              <p>Dokument mezitím změnil někdo jiný.</p>
              <button type="button" onClick={reload}>Načíst znovu</button>
            </div>
          )}
          {actionError && <p className="docs-no-print px-4 py-2 text-sm text-[#d93025]">{actionError}</p>}
          {doc.public_role === 'edit' && !conflict && <DocToolbar editor={editor} />}
          <div className="gdocs-paper-wrap">
            <div className="gdocs-paper">
              <h1 className="docs-print-title">{title || 'Bez názvu'}</h1>
              <EditorContent editor={editor} className="docs-editor" />
            </div>
          </div>
        </>
      )}
    </div>
  )
}
