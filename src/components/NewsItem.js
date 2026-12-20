import { useLayoutEffect, useRef, useState } from 'react'
import { cn } from '../lib/utils'
import { formatDate } from '../lib/format'
import { newsDotCls } from '../constants/styles'
import { RichText } from './RichText'
import { IconTrash } from './icons/NavIcons'

const COLLAPSED_MAX_PX = 104

export function NewsItem({ item, canDelete, onDelete, className }) {
  const bodyRef = useRef(null)
  const [expanded, setExpanded] = useState(false)
  const [overflowing, setOverflowing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState(null)

  useLayoutEffect(() => {
    const el = bodyRef.current
    if (!el) return
    const measure = () => setOverflowing(el.scrollHeight > COLLAPSED_MAX_PX + 4)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [item.body])

  const collapsed = overflowing && !expanded

  const handleDelete = async () => {
    setDeleting(true)
    setError(null)
    const ok = await onDelete(item.id)
    if (!ok) {
      setDeleting(false)
      setConfirming(false)
      setError('Oznámení se nepodařilo smazat. Zkus to znovu.')
    }
  }

  return (
    <article className={cn('group py-4 px-5 flex gap-3 bg-ctrl-panel border border-ctrl-border rounded-xl transition-colors duration-150 hover:border-ctrl-border2 max-[900px]:px-4', className)}>
      <div className={cn('w-2 h-2 mt-[7px] rounded-full shrink-0', newsDotCls(item.type))} />
      <div className="flex-1 min-w-0">
        <div className="flex items-start gap-3">
          <h3 className="flex-1 min-w-0 text-[14px] font-semibold leading-snug break-words">{item.title}</h3>
          {canDelete && !confirming && (
            <button
              type="button"
              className="w-7 h-7 -mt-1 -mr-1.5 shrink-0 rounded-full flex items-center justify-center border-0 bg-transparent text-ctrl-text3 cursor-pointer transition-colors hover:text-ctrl-danger hover:bg-[rgb(var(--ctrl-danger)/0.1)] opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
              onClick={() => {
                setError(null)
                setConfirming(true)
              }}
              aria-label={`Smazat oznámení ${item.title}`}
              title="Smazat oznámení"
            >
              <IconTrash className="w-4 h-4" />
            </button>
          )}
        </div>

        <div
          ref={bodyRef}
          className={cn(
            'mt-1 text-[13px] text-ctrl-text2 leading-relaxed overflow-hidden',
            collapsed && '[mask-image:linear-gradient(to_bottom,black_55%,transparent)]'
          )}
          style={collapsed ? { maxHeight: COLLAPSED_MAX_PX } : undefined}
        >
          <RichText text={item.body} />
        </div>

        {overflowing && (
          <button
            type="button"
            className="mt-1 p-0 border-0 bg-transparent text-[13px] font-medium text-ctrl-accent cursor-pointer hover:text-ctrl-text transition-colors"
            onClick={() => setExpanded(v => !v)}
            aria-expanded={expanded}
          >
            {expanded ? 'Zobrazit méně' : 'Zobrazit více'}
          </button>
        )}

        <div className="text-[12px] text-ctrl-text3 mt-2">
          {formatDate(item.created_at)}{item.tag ? ` · ${item.tag}` : ''}
        </div>

        {confirming && (
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <span className="text-[13px] text-ctrl-text2">Smazat oznámení pro všechny?</span>
            <button
              type="button"
              className="border border-ctrl-border bg-transparent text-ctrl-text2 text-[12px] px-2.5 py-1 cursor-pointer rounded-md hover:text-ctrl-text disabled:opacity-50"
              disabled={deleting}
              onClick={() => setConfirming(false)}
            >
              Ne
            </button>
            <button
              type="button"
              className="border-0 bg-ctrl-danger text-white text-[12px] font-semibold px-2.5 py-1 cursor-pointer rounded-md disabled:opacity-50"
              disabled={deleting}
              onClick={handleDelete}
            >
              {deleting ? 'Mažu…' : 'Smazat'}
            </button>
          </div>
        )}
        {error && <div className="mt-2 text-[12px] text-ctrl-danger" role="alert">{error}</div>}
      </div>
    </article>
  )
}
