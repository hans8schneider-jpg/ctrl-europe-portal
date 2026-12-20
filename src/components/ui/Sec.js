import { cn } from '../../lib/utils'

export function Sec({ children, className = '' }) {
  return (
    <div className={cn('text-[13px] font-semibold text-ctrl-text mb-3 flex items-center gap-2.5', className)}>
      <span className="shrink-0">{children}</span>
    </div>
  )
}
