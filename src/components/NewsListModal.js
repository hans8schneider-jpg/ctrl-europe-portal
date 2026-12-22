import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { NewsItem } from './NewsItem'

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
      className="fixed inset-0 z-[350] flex items-center justify-center p-4 sm:p-6 bg-[rgba(0,0,0,0.75)] backdrop-blur-sm max-[900px]:p-0 max-[900px]:bg-ctrl-panel"
      onClick={onClose}
    >
      <div
        className="bg-ctrl-panel border border-ctrl-border rounded-lg w-full max-w-[640px] max-h-[85vh] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.6)] flex flex-col max-[900px]:h-full max-[900px]:max-h-none max-[900px]:max-w-none max-[900px]:rounded-none max-[900px]:border-0 max-[900px]:shadow-none"
        onClick={event => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="news-list-title"
      >
        <div className="relative px-6 pt-6 pb-4 border-b border-ctrl-border max-[900px]:px-4 max-[900px]:pt-[max(1rem,env(safe-area-inset-top))]">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded bg-transparent border border-ctrl-border text-ctrl-text2 text-lg leading-none cursor-pointer transition-colors hover:border-ctrl-text2 hover:text-ctrl-text max-[900px]:top-[max(0.75rem,env(safe-area-inset-top))] max-[900px]:right-3 max-[900px]:w-9 max-[900px]:h-9"
            aria-label="Zavřít"
          >
            ×
          </button>
          <h2 id="news-list-title" className="font-sans text-xl font-bold text-ctrl-text pr-10">
            Oznámení
          </h2>
          <p className="mt-1 text-[11px] text-ctrl-text3">
            {news.length} celkem
          </p>
          <input
            ref={inputRef}
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Hledat podle názvu..."
            className="mt-4 w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg"
          />
        </div>

        <div className="flex-1 overflow-y-auto min-h-0 px-4 py-4 max-[900px]:pb-[max(1rem,env(safe-area-inset-bottom))]">
          {filtered.length === 0 && (
            <p className="text-ctrl-text2 text-xs px-2 py-3">
              {query.trim() ? 'Žádné oznámení s tímto názvem.' : 'Žádná oznámení.'}
            </p>
          )}
          <div className="flex flex-col gap-2.5">
            {filtered.map(item => (
              <NewsItem key={item.id} item={item} canDelete={canEditNews} onDelete={onDelete} />
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  )
}
