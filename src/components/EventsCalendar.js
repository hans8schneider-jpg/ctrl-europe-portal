import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../lib/utils'
import {
  formatMonthYear,
  getMonthGrid,
  groupEventsByDate,
  isSameDay,
  toDateKey,
  WEEKDAY_LABELS,
} from '../lib/calendar'
import { getEventTypeLabel } from '../lib/calendarExport'
import { IconChevronLeft, IconChevronRight } from './icons/NavIcons'

const EVENT_TYPE_STYLE = {
  event: {
    chip: 'bg-ctrl-accent/15 text-ctrl-accent hover:bg-ctrl-accent/25',
    dot: 'bg-ctrl-accent',
  },
  deadline: {
    chip: 'bg-ctrl-orange/15 text-ctrl-orange hover:bg-ctrl-orange/25',
    dot: 'bg-ctrl-orange',
  },
  meeting: {
    chip: 'bg-ctrl-success/15 text-ctrl-success hover:bg-ctrl-success/25',
    dot: 'bg-ctrl-success',
  },
}

const LEGEND_TYPES = ['event', 'meeting', 'deadline']
const MONTH_GENITIVE = [
  'ledna', 'února', 'března', 'dubna', 'května', 'června',
  'července', 'srpna', 'září', 'října', 'listopadu', 'prosince',
]
const WEEKDAY_FULL = ['neděle', 'pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota']
const MAX_VISIBLE_EVENTS = 2

const typeStyle = type => EVENT_TYPE_STYLE[type] || EVENT_TYPE_STYLE.event

const NAV_BTN_CLS =
  'h-8 w-8 flex items-center justify-center text-ctrl-text2 bg-transparent border-0 cursor-pointer transition-colors hover:bg-ctrl-overlay/[0.06] hover:text-ctrl-text rounded-md'

function formatDayTitle(key) {
  const [year, month, day] = key.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  const weekday = WEEKDAY_FULL[date.getDay()]
  return `${weekday[0].toUpperCase()}${weekday.slice(1)} ${day}. ${MONTH_GENITIVE[month - 1]}`
}

function DayEventsPopup({ dateKey, events, onClose, onSelectEvent }) {
  useEffect(() => {
    const onKey = event => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-[rgba(0,0,0,0.55)] backdrop-blur-sm max-[900px]:bottom-[var(--mobile-nav-h,70px)]"
      onClick={onClose}
    >
      <div
        className="bg-ctrl-panel border border-ctrl-border rounded-2xl w-full max-w-[420px] shadow-pop overflow-hidden"
        onClick={event => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="day-events-title"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-ctrl-border">
          <div>
            <h2 id="day-events-title" className="text-[16px] font-semibold text-ctrl-text">
              {formatDayTitle(dateKey)}
            </h2>
            <p className="text-[12px] text-ctrl-text3 mt-0.5">
              {events.length === 1 ? '1 akce' : events.length < 5 ? `${events.length} akce` : `${events.length} akcí`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-transparent border-0 text-ctrl-text2 text-lg leading-none cursor-pointer hover:bg-ctrl-overlay/[0.06] hover:text-ctrl-text"
            aria-label="Zavřít"
          >
            ×
          </button>
        </div>
        <ul className="p-2">
          {events.map(event => (
            <li key={event.id}>
              <button
                type="button"
                onClick={() => onSelectEvent(event)}
                className="w-full flex items-center gap-3 p-2.5 text-left bg-transparent border-0 cursor-pointer rounded-xl transition-colors hover:bg-ctrl-overlay/[0.04]"
              >
                <span className={cn('w-1 self-stretch rounded-full shrink-0', typeStyle(event.type).dot)} />
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-medium text-ctrl-text">{event.title}</span>
                  <span className="block text-[12px] text-ctrl-text3 mt-0.5">
                    {getEventTypeLabel(event.type)}
                    {event.time ? ` · ${event.time.slice(0, 5)}` : ''}
                  </span>
                </span>
                <IconChevronRight className="w-4 h-4 text-ctrl-text3 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body
  )
}

export function EventsCalendar({ events, onSelectEvent, className }) {
  const today = useMemo(() => new Date(), [])
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [dayPopupKey, setDayPopupKey] = useState(null)

  const eventsByDate = useMemo(() => groupEventsByDate(events), [events])
  const monthDays = useMemo(() => getMonthGrid(viewYear, viewMonth), [viewYear, viewMonth])
  const isCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth()
  const popupEvents = dayPopupKey ? eventsByDate[dayPopupKey] || [] : []

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear(viewYear - 1)
      setViewMonth(11)
    } else setViewMonth(viewMonth - 1)
  }

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear(viewYear + 1)
      setViewMonth(0)
    } else setViewMonth(viewMonth + 1)
  }

  const openDay = (dateKey, dayEvents) => {
    if (dayEvents.length === 1) onSelectEvent(dayEvents[0])
    else if (dayEvents.length > 1) setDayPopupKey(dateKey)
  }

  const [monthName, yearLabel] = formatMonthYear(viewYear, viewMonth).split(' ')

  return (
    <div className={cn('bg-ctrl-panel border border-ctrl-border rounded-2xl shadow-card overflow-hidden', className)}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-3 max-[900px]:px-3">
        <div className="text-[17px] font-semibold tracking-tight text-ctrl-text">
          {monthName} <span className="text-ctrl-text3 font-normal">{yearLabel}</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={goPrevMonth} className={NAV_BTN_CLS} aria-label="Předchozí měsíc">
            <IconChevronLeft />
          </button>
          <button
            type="button"
            onClick={() => {
              setViewYear(today.getFullYear())
              setViewMonth(today.getMonth())
            }}
            disabled={isCurrentMonth}
            className="h-8 px-2.5 text-[12px] font-medium text-ctrl-text2 bg-transparent border-0 cursor-pointer transition-colors hover:bg-ctrl-overlay/[0.06] hover:text-ctrl-text rounded-md disabled:opacity-40 disabled:cursor-default disabled:hover:bg-transparent"
          >
            Dnes
          </button>
          <button type="button" onClick={goNextMonth} className={NAV_BTN_CLS} aria-label="Další měsíc">
            <IconChevronRight />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-t border-ctrl-border">
        {WEEKDAY_LABELS.map((label, index) => (
          <div
            key={label}
            className={cn(
              'py-2 text-center text-[11px] font-medium',
              index >= 5 ? 'text-ctrl-text3/80' : 'text-ctrl-text3'
            )}
          >
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-px bg-ctrl-border border-t border-ctrl-border">
        {monthDays.map(({ date, inMonth }) => {
          const dateKey = toDateKey(date)
          const dayEvents = eventsByDate[dateKey] || []
          const isToday = isSameDay(date, today)
          const hiddenCount = Math.max(0, dayEvents.length - MAX_VISIBLE_EVENTS)

          return (
            <div
              key={dateKey}
              className={cn(
                'min-h-[92px] p-1.5 flex flex-col gap-1 max-[900px]:min-h-[78px] max-[900px]:p-1',
                isToday ? 'bg-ctrl-accent/[0.08]' : !inMonth ? 'bg-ctrl-bg3' : 'bg-ctrl-panel'
              )}
            >
              <button
                type="button"
                onClick={() => openDay(dateKey, dayEvents)}
                disabled={dayEvents.length === 0}
                className={cn(
                  'self-start text-[12px] leading-none w-6 h-6 flex items-center justify-center rounded-full tabular-nums border-0 bg-transparent',
                  dayEvents.length > 0 ? 'cursor-pointer' : 'cursor-default',
                  isToday && 'bg-ctrl-accent text-white font-semibold',
                  !isToday && !inMonth && 'text-ctrl-text3/50',
                  !isToday && inMonth && 'text-ctrl-text'
                )}
              >
                {date.getDate()}
              </button>

              <div className={cn('flex flex-col gap-0.5 min-w-0', !inMonth && 'opacity-60')}>
                {dayEvents.slice(0, MAX_VISIBLE_EVENTS).map(event => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() => onSelectEvent(event)}
                    title={[event.time?.slice(0, 5), event.title].filter(Boolean).join(' · ')}
                    className={cn(
                      'w-full text-left border-0 rounded-md px-1 py-0.5 text-[10px] font-medium leading-tight cursor-pointer transition-colors line-clamp-2',
                      typeStyle(event.type).chip
                    )}
                  >
                    {event.title}
                  </button>
                ))}
                {hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setDayPopupKey(dateKey)}
                    className="text-left border-0 bg-transparent px-1 text-[10px] text-ctrl-text3 cursor-pointer hover:text-ctrl-text"
                  >
                    +{hiddenCount} další
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 px-4 py-2.5 border-t border-ctrl-border max-[900px]:px-3">
        {LEGEND_TYPES.map(type => (
          <span key={type} className="inline-flex items-center gap-1.5 text-[11px] text-ctrl-text2">
            <span className={cn('w-1.5 h-1.5 rounded-full', typeStyle(type).dot)} />
            {getEventTypeLabel(type)}
          </span>
        ))}
      </div>

      {dayPopupKey && popupEvents.length > 1 && (
        <DayEventsPopup
          dateKey={dayPopupKey}
          events={popupEvents}
          onClose={() => setDayPopupKey(null)}
          onSelectEvent={event => {
            setDayPopupKey(null)
            onSelectEvent(event)
          }}
        />
      )}
    </div>
  )
}
