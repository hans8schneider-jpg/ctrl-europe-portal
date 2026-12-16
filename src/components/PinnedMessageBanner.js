import { cn } from '../lib/utils'

/** Připnutá zpráva nahoře v chatu. */
export function PinnedMessageBanner({
  authorName,
  text,
  onOpen,
  onUnpin,
  canUnpin = true,
}) {
  if (!authorName && !text) return null
  return (
    <div className="shrink-0 border border-[rgba(42,107,255,0.2)] py-2.5 px-3.5 mb-2 flex items-start gap-2.5 bg-[rgba(42,107,255,0.08)]">
      <div className="text-ctrl-accent text-xs shrink-0 mt-px">📌</div>
      <button
        type="button"
        className="min-w-0 flex-1 text-left border-0 bg-transparent p-0 cursor-pointer"
        onClick={onOpen}
      >
        <div className="text-xs text-ctrl-text2">
          <strong className="text-ctrl-text">{authorName}</strong>
          {text ? `: ${text}` : ''}
        </div>
      </button>
      {canUnpin && onUnpin && (
        <button
          type="button"
          className={cn(
            'shrink-0 border-0 bg-transparent text-[10px] font-mono text-ctrl-text3',
            'hover:text-ctrl-accent cursor-pointer px-1',
          )}
          onClick={onUnpin}
        >
          Odepnout
        </button>
      )}
    </div>
  )
}
