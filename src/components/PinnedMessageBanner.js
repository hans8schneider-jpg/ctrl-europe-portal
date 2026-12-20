import { cn } from '../lib/utils'
import { IconPin } from './icons/NavIcons'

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
    <div className="shrink-0 border border-[rgb(var(--ctrl-accent)/0.2)] py-2.5 px-3.5 mb-2 flex items-start gap-2.5 bg-[rgb(var(--ctrl-accent)/0.08)] rounded-lg">
      <IconPin className="w-3.5 h-3.5 text-ctrl-accent shrink-0 mt-0.5" />
      <button
        type="button"
        className="min-w-0 flex-1 text-left border-0 bg-transparent p-0 cursor-pointer"
        onClick={onOpen}
      >
        <div className="text-[13px] text-ctrl-text2 line-clamp-1">
          <strong className="text-ctrl-text">{authorName}</strong>
          {text ? `: ${text}` : ''}
        </div>
      </button>
      {canUnpin && onUnpin && (
        <button
          type="button"
          className={cn(
            'shrink-0 border-0 bg-transparent text-[11px] text-ctrl-text3',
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
