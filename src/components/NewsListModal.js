import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../lib/utils'
import { formatDate } from '../lib/format'
import { newsDotCls } from '../constants/styles'
import { TextWithLinks } from './TextWithLinks'

function fold(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function NewsListModal({ news, canEditNews, onDelete, onClose }) {
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const phone = window.matchMedia('(max-width: 900px)').matches
    if (!phone) inputRef.current?.focus()
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const filtered = useMemo(() => {
    const needle = fold(query.trim())
    if (!needle) return news
    return news.filter(item => fold(item.title).includes(needle))
  }, [news, query])

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 sm:p-6 bg-[rgba(0,0,0,0.75)] backdrop-blur-sm max-[900px]:bottom-[70px]"
      onClick={onClose}
    >
      <div
        className="bg-ctrl-panel border border-ctrl-border rounded-lg w-full max-w-[560px] max-h-[85vh] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.6)] flex flex-col"
        onClick={event => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="news-list-title"
      >
        <div className="relative px-6 pt-6 pb-4 border-b border-ctrl-border">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded bg-transparent border border-ctrl-border text-ctrl-text2 text-lg leading-none cursor-pointer transition-colors hover:border-ctrl-text2 hover:text-ctrl-text"
            aria-label="Zavřít"
          >
            ×
          </button>
          <h2 id="news-list-title" className="font-sans text-xl font-bold text-ctrl-text pr-10">
            Oznámení
          </h2>
          <p className="mt-1 font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text3">
            {news.length} celkem
          </p>
          <input
            ref={inputRef}
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Hledat podle názvu..."
            className="mt-4 w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)]"
          />
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 px-4 py-4">
          {filtered.length === 0 && (
            <p className="text-ctrl-text2 text-xs px-2 py-3">
              {query.trim() ? 'Žádné oznámení s tímto názvem.' : 'Žádná oznámení.'}
            </p>
          )}
          {filtered.map(item => (
            <div key={item.id} className="py-4 px-4 flex gap-3 border border-ctrl-border mb-2.5">
              <div className={cn('w-[7px] h-[7px] mt-[5px] shrink-0', newsDotCls(item.type))} />
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-bold mb-0.5 leading-snug">{item.title}</div>
                <TextWithLinks text={item.body} className="text-xs text-ctrl-text2 leading-relaxed" />
                <div className="font-mono text-[9px] text-ctrl-text3 mt-1.5 tracking-wide">
                  {formatDate(item.created_at)} · {item.tag}
                </div>
              </div>
              {canEditNews && (
                <button
                  type="button"
                  className="text-[11px] text-ctrl-text3 cursor-pointer bg-transparent border-0 py-0.5 px-1.5 transition-colors duration-200 shrink-0 hover:text-ctrl-danger"
                  onClick={() => onDelete(item.id)}
                  aria-label={`Smazat oznámení ${item.title}`}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>,
    document.body
  )
}
