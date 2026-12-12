import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { cn, getInitials, isUserOnline } from '../lib/utils'
import { bucketAvCls, bucketDotCls } from '../constants/buckets'
import { ROLE_LABELS, roleBadgeCls } from '../constants/roles'
import { getStatusMeta } from '../constants/status'
import { getEffectiveLayer } from '../lib/permissions'
import { StatusBadge } from './StatusBadge'

function teamsOf(member) {
  const names = (member.memberships ?? []).map(m => m.bucket).filter(Boolean)
  if (names.length) return names
  return member.bucket && member.bucket !== 'all' ? [member.bucket] : []
}

export function ChatPersonCard({ member, onClose, onMessage }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!member) return null

  const online = isUserOnline(member.last_seen)
  const status = member.status || 'active'
  const statusMeta = getStatusMeta(online ? status : 'active')
  const layer = getEffectiveLayer(member)
  const teams = teamsOf(member)
  const avatarBucket = teams[0] || member.bucket

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-[rgba(0,0,0,0.72)] backdrop-blur-sm max-[900px]:bottom-[70px]"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="chat-person-name"
        className="bg-ctrl-panel border border-ctrl-border rounded-2xl w-full max-w-[380px] shadow-[0_24px_80px_rgba(0,0,0,0.55)]"
        onClick={event => event.stopPropagation()}
      >
        <div className="relative px-6 pt-6 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 flex items-center justify-center rounded-full bg-transparent border border-ctrl-border text-ctrl-text2 text-lg leading-none cursor-pointer transition-colors hover:border-ctrl-text2 hover:text-ctrl-text"
            aria-label="Zavřít"
          >
            ×
          </button>
          <div className="flex items-center gap-4 pr-8">
            <div className="relative shrink-0">
              <div className={cn(
                'w-16 h-16 rounded-full flex items-center justify-center text-[18px] font-bold font-mono',
                bucketAvCls(avatarBucket),
              )}>
                {getInitials(member.name)}
              </div>
              <StatusBadge
                status={status}
                isOnline={online}
                size="lg"
                className="absolute bottom-0 right-0"
              />
            </div>
            <div className="min-w-0">
              <h2 id="chat-person-name" className="text-[18px] font-bold leading-tight truncate">
                {member.name}
              </h2>
              {layer && (
                <span className={cn(
                  'inline-block mt-2 font-mono text-[9px] py-1 px-2 tracking-[1.5px] uppercase',
                  roleBadgeCls(layer),
                )}>
                  {ROLE_LABELS[layer] || layer}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="px-6 pb-6 flex flex-col gap-4">
          {member.role && (
            <div>
              <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text3 mb-1">Co dělá</div>
              <p className="text-[14px] leading-relaxed text-ctrl-text">{member.role}</p>
            </div>
          )}

          {teams.length > 0 && (
            <div>
              <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text3 mb-2">Buňky</div>
              <div className="flex flex-wrap gap-1.5">
                {teams.map(team => (
                  <span
                    key={team}
                    className="inline-flex items-center gap-1.5 bg-ctrl-bg2 border border-ctrl-border rounded-full py-1 px-2.5 text-[12px] text-ctrl-text2"
                  >
                    <span className={cn('w-1.5 h-1.5 rounded-full', bucketDotCls(team))} />
                    {team}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-[13px]">
            <StatusBadge status={status} isOnline={online} size="sm" />
            <span className={online ? statusMeta.textCls : 'text-ctrl-text3'}>
              {online ? statusMeta.label : 'Teď není na portálu'}
            </span>
          </div>

          {onMessage && (
            <button
              type="button"
              className="border-0 py-2.5 text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-mono rounded-xl bg-ctrl-accent text-white hover:bg-ctrl-accent2"
              onClick={onMessage}
            >
              Napsat
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}
