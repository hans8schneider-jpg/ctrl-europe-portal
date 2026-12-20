import { cn } from '../lib/utils'

export const priorityCls = {
  low: cn('text-[11px] py-0.5 px-2 shrink-0', 'bg-ctrl-panel2 text-ctrl-text3'),
  normal: cn('text-[11px] py-0.5 px-2 shrink-0', 'bg-ctrl-panel2 text-ctrl-text2'),
  high: cn('text-[11px] py-0.5 px-2 shrink-0', 'bg-[rgb(var(--ctrl-warning)/0.12)] text-ctrl-warning'),
  urgent: cn('text-[11px] py-0.5 px-2 shrink-0', 'bg-[rgb(var(--ctrl-danger)/0.12)] text-ctrl-danger'),
}

export const tagCls = {
  podcast: cn('text-[11px] py-0.5 px-2 shrink-0', 'bg-ctrl-violet/[0.12] text-ctrl-violet'),
  research: cn('text-[11px] py-0.5 px-2 shrink-0', 'bg-[rgb(var(--ctrl-success)/0.1)] text-ctrl-success'),
  social: cn('text-[11px] py-0.5 px-2 shrink-0', 'bg-[rgb(var(--ctrl-warning)/0.1)] text-ctrl-warning'),
  event: cn('text-[11px] py-0.5 px-2 shrink-0', 'bg-[rgb(var(--ctrl-danger)/0.1)] text-ctrl-danger'),
  other: cn('text-[11px] py-0.5 px-2 shrink-0', 'bg-ctrl-panel2 text-ctrl-text2'),
}

export const eventTypeCls = {
  event: cn('text-[11px] py-0.5 px-[7px] shrink-0', 'bg-[rgb(var(--ctrl-accent)/0.12)] text-ctrl-accent'),
  deadline: cn('text-[11px] py-0.5 px-[7px] shrink-0', 'bg-ctrl-orange/[0.12] text-ctrl-orange'),
  meeting: cn('text-[11px] py-0.5 px-[7px] shrink-0', 'bg-[rgb(var(--ctrl-success)/0.1)] text-ctrl-success'),
}

export const lastSeenCls = (kind) => ({
  good: 'text-ctrl-success',
  ok: 'text-ctrl-warning',
  bad: 'text-ctrl-danger',
  never: 'text-ctrl-text3',
}[kind] || 'text-ctrl-text3')

export const newsDotCls = (type) => ({
  warn: 'bg-ctrl-warning',
  ok: 'bg-ctrl-success',
  accent: 'bg-ctrl-accent',
}[type] || 'bg-ctrl-accent')

export const STATUS_OPT_CLS = {
  active: 'text-ctrl-success border-ctrl-success',
  away: 'text-ctrl-warning border-ctrl-warning',
  needs_help: 'text-ctrl-danger border-ctrl-danger',
}

export const STATUS_BADGE_CLS = {
  active: 'bg-ctrl-success',
  away: 'bg-ctrl-warning',
  needs_help: 'bg-ctrl-danger animate-pulse',
}
