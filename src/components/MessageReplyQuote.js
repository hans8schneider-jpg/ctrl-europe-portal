import { cn } from '../lib/utils'
import { hasReplyQuote } from '../lib/messageReply'

/** Citace odpovědi uvnitř bubliny (Instagram-style). */
export function MessageReplyQuote({ message, mine = false, onClick }) {
  if (!hasReplyQuote(message)) return null
  return (
    <button
      type="button"
      className={cn(
        'mb-1.5 w-full text-left border-0 rounded-lg px-2.5 py-1.5 cursor-pointer transition-colors',
        mine
          ? 'bg-white/15 hover:bg-white/20'
          : 'bg-ctrl-bg2 hover:bg-ctrl-panel border border-ctrl-border/60',
      )}
      onClick={onClick}
    >
      <div className={cn(
        'text-[11px] font-semibold truncate',
        mine ? 'text-white' : 'text-ctrl-accent',
      )}>
        {message.reply_to_author_name || 'Zpráva'}
      </div>
      <div className={cn(
        'text-[12px] leading-snug line-clamp-2',
        mine ? 'text-white/75' : 'text-ctrl-text2',
      )}>
        {message.reply_to_snippet || ''}
      </div>
    </button>
  )
}

/** Banner nad composerem při skládání odpovědi. */
export function ReplyComposerBanner({ reply, onCancel }) {
  if (!reply) return null
  return (
    <div className="mb-2 flex items-start gap-2 rounded-lg border border-ctrl-border bg-ctrl-panel px-3 py-2">
      <div className="min-w-0 flex-1">
        <div className="text-[10px] font-mono uppercase tracking-wide text-ctrl-accent">
          Odpověď na {reply.reply_to_author_name}
        </div>
        <div className="text-[12px] text-ctrl-text2 truncate mt-0.5">
          {reply.reply_to_snippet}
        </div>
      </div>
      <button
        type="button"
        aria-label="Zrušit odpověď"
        className="shrink-0 border-0 bg-transparent text-ctrl-text3 hover:text-ctrl-text text-[14px] leading-none cursor-pointer px-1"
        onClick={onCancel}
      >
        ×
      </button>
    </div>
  )
}
