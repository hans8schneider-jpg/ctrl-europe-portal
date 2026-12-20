import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '../lib/utils'
import { IconReply } from './icons/NavIcons'

const LONG_PRESS_MS = 420
const MOVE_TOLERANCE = 8
const SWIPE_MAX = 84
const SWIPE_TRIGGER = 56

function isPhone() {
  return window.matchMedia('(max-width: 900px)').matches
}

function vibrate() {
  try {
    navigator.vibrate?.(12)
  } catch {}
}

/**
 * Řádek zprávy s gesty pro telefon: podržení otevře akce, potažení doprava odpoví.
 * Element s atributem `data-message-bubble` uvnitř slouží jako kotva pro menu.
 */
export function SwipeableMessage({ id, className, disabled, onLongPress, onSwipeReply, children }) {
  const rowRef = useRef(null)
  const iconRef = useRef(null)
  const gesture = useRef(null)
  const suppressClick = useRef(false)

  useEffect(() => () => clearTimeout(gesture.current?.timer), [])

  const setOffset = (dx, animate) => {
    const row = rowRef.current
    const icon = iconRef.current
    if (!row || !icon) return
    row.style.transition = animate ? 'transform 180ms ease-out' : 'none'
    row.style.transform = dx ? `translateX(${dx}px)` : ''
    const progress = Math.min(dx / SWIPE_TRIGGER, 1)
    icon.style.transition = animate ? 'opacity 180ms ease-out, transform 180ms ease-out' : 'none'
    icon.style.opacity = String(progress)
    icon.style.transform = `translateY(-50%) scale(${0.6 + progress * 0.4})`
  }

  const onTouchStart = (e) => {
    if (disabled || !isPhone() || e.touches.length !== 1) return
    const touch = e.touches[0]
    const state = {
      x: touch.clientX,
      y: touch.clientY,
      mode: null,
      fired: false,
      armed: false,
      dx: 0,
      timer: null,
    }
    state.timer = setTimeout(() => {
      if (state.mode) return
      state.fired = true
      const anchor = rowRef.current?.querySelector('[data-message-bubble]') || rowRef.current
      if (!anchor) return
      vibrate()
      onLongPress?.(anchor.getBoundingClientRect())
    }, LONG_PRESS_MS)
    gesture.current = state
  }

  const onTouchMove = (e) => {
    const state = gesture.current
    if (!state || state.fired) return
    const touch = e.touches[0]
    const dx = touch.clientX - state.x
    const dy = touch.clientY - state.y
    if (!state.mode) {
      if (Math.abs(dx) < MOVE_TOLERANCE && Math.abs(dy) < MOVE_TOLERANCE) return
      clearTimeout(state.timer)
      state.mode = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.2 && onSwipeReply ? 'swipe' : 'scroll'
    }
    if (state.mode !== 'swipe') return
    const offset = Math.max(0, Math.min(dx, SWIPE_MAX))
    state.dx = offset
    if (offset >= SWIPE_TRIGGER && !state.armed) {
      state.armed = true
      vibrate()
    } else if (offset < SWIPE_TRIGGER) {
      state.armed = false
    }
    setOffset(offset, false)
  }

  const onTouchEnd = (e) => {
    const state = gesture.current
    gesture.current = null
    if (!state) return
    clearTimeout(state.timer)
    if (state.fired) {
      e.preventDefault()
      suppressClick.current = true
      setTimeout(() => { suppressClick.current = false }, 400)
      return
    }
    if (state.mode === 'swipe') {
      setOffset(0, true)
      if (state.dx >= SWIPE_TRIGGER) onSwipeReply?.()
    }
  }

  return (
    <div id={id} className="relative">
      <span
        ref={iconRef}
        className="pointer-events-none absolute left-1 top-1/2 w-8 h-8 flex items-center justify-center rounded-full bg-ctrl-panel2 text-ctrl-text2 opacity-0 min-[901px]:hidden"
        style={{ transform: 'translateY(-50%) scale(0.6)' }}
        aria-hidden
      >
        <IconReply className="w-4 h-4" />
      </span>
      <div
        ref={rowRef}
        className={cn(className, 'max-[900px]:select-none max-[900px]:[-webkit-touch-callout:none]')}
        style={{ touchAction: 'pan-y' }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onContextMenu={e => {
          if (!disabled && isPhone()) e.preventDefault()
        }}
        onClickCapture={e => {
          if (!suppressClick.current) return
          e.preventDefault()
          e.stopPropagation()
        }}
      >
        {children}
      </div>
    </div>
  )
}

/**
 * Celoobrazovkové menu jako v Signalu: zpráva nad ztmaveným pozadím,
 * nad ní lišta reakcí a pod ní seznam akcí.
 */
export function MessageActionSheet({ anchorRect, mine, preview, reactions, activeReactions = [], onReact, actions, onClose }) {
  const columnRef = useRef(null)
  const reactionsRef = useRef(null)
  const previewRef = useRef(null)
  const openedAt = useRef(Date.now())
  const [top, setTop] = useState(null)
  const [clipped, setClipped] = useState(false)

  useLayoutEffect(() => {
    const column = columnRef.current
    if (!column) return
    const preview = previewRef.current
    setClipped(Boolean(preview && preview.scrollHeight > preview.clientHeight + 1))
    const reactionsOffset = reactionsRef.current ? reactionsRef.current.offsetHeight + 8 : 0
    const margin = 16
    const maxTop = window.innerHeight - column.offsetHeight - margin
    const desired = anchorRect.top - reactionsOffset
    setTop(Math.max(margin, Math.min(desired, maxTop)))
  }, [anchorRect])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const closeFromBackdrop = () => {
    if (Date.now() - openedAt.current < 350) return
    onClose()
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[400] bg-black/60 backdrop-blur-[2px] animate-fade-in select-none"
      onClick={closeFromBackdrop}
      onContextMenu={e => e.preventDefault()}
    >
      <div
        ref={columnRef}
        className={cn('absolute left-3 right-3 flex flex-col gap-2', mine ? 'items-end' : 'items-start')}
        style={{ top: top ?? anchorRect.top, visibility: top == null ? 'hidden' : 'visible' }}
      >
        {reactions?.length > 0 && (
          <div
            ref={reactionsRef}
            className="flex items-center gap-0.5 p-1.5 bg-ctrl-panel2 border border-ctrl-border rounded-full shadow-pop"
            role="listbox"
            aria-label="Vybrat reakci"
            onClick={e => e.stopPropagation()}
          >
            {reactions.map(emoji => {
              const active = activeReactions.includes(emoji)
              return (
                <button
                  key={emoji}
                  type="button"
                  aria-label={`Reakce ${emoji}`}
                  aria-pressed={active}
                  className={cn(
                    'w-11 h-11 rounded-full border-0 text-[26px] leading-none cursor-pointer flex items-center justify-center transition-transform active:scale-90',
                    active ? 'bg-[rgb(var(--ctrl-accent)/0.25)]' : 'bg-transparent',
                  )}
                  onClick={() => {
                    onReact(emoji)
                    onClose()
                  }}
                >
                  {emoji}
                </button>
              )
            })}
          </div>
        )}

        <div
          ref={previewRef}
          className={cn(
            'max-w-[85%] max-h-[38vh] overflow-hidden pointer-events-none',
            clipped && '[mask-image:linear-gradient(to_bottom,black_75%,transparent)]',
          )}
          style={{ width: anchorRect.width }}
        >
          {preview}
        </div>

        <div
          className="min-w-[220px] py-1.5 bg-ctrl-panel2 border border-ctrl-border rounded-2xl shadow-pop overflow-hidden"
          role="menu"
          onClick={e => e.stopPropagation()}
        >
          {actions.map(action => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              disabled={action.disabled}
              title={action.title}
              className={cn(
                'w-full flex items-center gap-4 h-12 px-4 border-0 bg-transparent text-left text-[15px] cursor-pointer transition-colors active:bg-ctrl-overlay/[0.08] disabled:opacity-40 disabled:cursor-not-allowed',
                action.danger ? 'text-ctrl-danger' : 'text-ctrl-text',
              )}
              onClick={() => {
                onClose()
                action.onClick()
              }}
            >
              <action.Icon className="w-5 h-5 shrink-0" />
              {action.label}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}
