import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { cn, getInitials, isUserOnline } from '../lib/utils'
import { bucketBarCls, bucketLeaderRingCls, bucketMemberAvCls, bucketOrganBadgeCls, SPECIAL_BUCKETS } from '../constants/buckets'
import { bucketPath } from '../lib/bucketSlug'
import { getSidebarBucketSections } from '../lib/permissions'
import { canViewerSeeTask } from '../lib/tasks'
import { Sec } from '../components/ui/Sec'
import { MemberModal } from '../components/MemberModal'
import { useAppData } from '../context/AppDataContext'

const MENU_WIDTH = 168
const MENU_GAP = 4
const VIEWPORT_PAD = 8
const HEADER_OFFSET = 58

const isBucketLeader = (member, bucket) =>
  (member.memberships ?? []).some(m => m.bucket === bucket && m.layer === 'vedouci')

const sortBucketMembers = (list, bucket) =>
  [...list].sort((a, b) => {
    const aLead = isBucketLeader(a, bucket)
    const bLead = isBucketLeader(b, bucket)
    if (aLead !== bLead) return Number(bLead) - Number(aLead)
    return a.name.localeCompare(b.name, 'cs')
  })

function computeMenuLayout(anchor) {
  const rect = anchor.getBoundingClientRect()
  const spaceBelow = window.innerHeight - rect.bottom - MENU_GAP - VIEWPORT_PAD
  const spaceAbove = rect.top - MENU_GAP - VIEWPORT_PAD - HEADER_OFFSET
  const openBelow = spaceBelow >= spaceAbove
  const maxHeight = Math.min(280, Math.max(96, openBelow ? spaceBelow : spaceAbove))

  let left = rect.right - MENU_WIDTH
  left = Math.max(VIEWPORT_PAD, Math.min(left, window.innerWidth - MENU_WIDTH - VIEWPORT_PAD))

  if (openBelow) {
    return { openBelow: true, top: rect.bottom + MENU_GAP, left, maxHeight }
  }
  return {
    openBelow: false,
    bottom: window.innerHeight - rect.top + MENU_GAP,
    left,
    maxHeight,
  }
}

export function BucketsPage() {
  const navigate = useNavigate()
  const { profile, tasks, members, bucketCatalogVersion } = useAppData()
  const { team, organs, others } = useMemo(
    () => getSidebarBucketSections(profile),
    [profile, bucketCatalogVersion],
  )
  const [query, setQuery] = useState('')
  const normalize = v => v.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const q = normalize(query.trim())
  const allSections = [
    { key: 'team', label: 'Týmové buňky', buckets: team },
    { key: 'organs', label: 'Orgány', buckets: organs },
    { key: 'others', label: 'Ostatní', buckets: others },
  ].filter(s => s.buckets.length > 0)
  const bucketSections = allSections
    .map(s => ({ ...s, buckets: q ? s.buckets.filter(b => normalize(b).includes(q)) : s.buckets }))
    .filter(s => s.buckets.length > 0)
  const [selectedMember, setSelectedMember] = useState(null)
  const [openMenuBucket, setOpenMenuBucket] = useState(null)
  const [menuLayout, setMenuLayout] = useState(null)
  const menuAnchorRef = useRef(null)
  const onSelectBucket = (b) => navigate(bucketPath(b))

  const closeMenu = () => {
    setOpenMenuBucket(null)
    setMenuLayout(null)
    menuAnchorRef.current = null
  }

  const openMenu = (bucket, anchor) => {
    menuAnchorRef.current = anchor
    setOpenMenuBucket(bucket)
    setMenuLayout(computeMenuLayout(anchor))
  }

  const toggleMenu = (bucket, e) => {
    e.stopPropagation()
    if (openMenuBucket === bucket) {
      closeMenu()
      return
    }
    openMenu(bucket, e.currentTarget)
  }

  useEffect(() => {
    if (!openMenuBucket) return
    const onKey = (e) => { if (e.key === 'Escape') closeMenu() }
    const onClose = () => closeMenu()
    const updateLayout = () => {
      if (menuAnchorRef.current) setMenuLayout(computeMenuLayout(menuAnchorRef.current))
    }
    document.addEventListener('click', onClose)
    document.addEventListener('keydown', onKey)
    window.addEventListener('resize', updateLayout)
    window.addEventListener('scroll', updateLayout, true)
    return () => {
      document.removeEventListener('click', onClose)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', updateLayout)
      window.removeEventListener('scroll', updateLayout, true)
    }
  }, [openMenuBucket])

  const copyBucketLink = async (bucket) => {
    const url = `${window.location.origin}${bucketPath(bucket)}`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      /* clipboard unavailable */
    }
    closeMenu()
  }

  const openMenuBucketMembers = openMenuBucket
    ? sortBucketMembers(
        members.filter(m => (m.memberships ?? []).some(mm => mm.bucket === openMenuBucket)),
        openMenuBucket
      )
    : []

  return (
    <div className="animate-fade-in">
      <Sec>Buňky projektu</Sec>
      <div className="relative mb-5 max-w-[420px] max-[640px]:max-w-none">
        <svg
          className="absolute left-3 top-1/2 -translate-y-1/2 text-ctrl-text3 pointer-events-none"
          width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') setQuery('')
            if (e.key === 'Enter' && bucketSections.length > 0 && bucketSections[0].buckets.length === 1 && q) {
              onSelectBucket(bucketSections[0].buckets[0])
            }
          }}
          placeholder="Hledat buňku podle názvu…"
          aria-label="Hledat buňku"
          className="w-full bg-ctrl-panel border border-ctrl-border text-ctrl-text py-2.5 pl-9 pr-9 text-[13px] font-sans outline-none transition-all duration-200 placeholder:text-ctrl-text3 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] [&::-webkit-search-cancel-button]:hidden rounded-lg"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Smazat hledání"
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-7 h-7 flex items-center justify-center text-ctrl-text3 hover:text-ctrl-text cursor-pointer"
          >
            ✕
          </button>
        )}
      </div>
      {q && bucketSections.length === 0 && (
        <div className="py-10 px-6 text-center border border-dashed border-ctrl-border rounded-xl">
          <p className="text-[13px] text-ctrl-text2">Žádná buňka neodpovídá „{query.trim()}“.</p>
        </div>
      )}
      {bucketSections.map(section => (
        <div key={section.key} className="mb-6 last:mb-5">
          {allSections.length > 1 && (
            <div className="text-[11px] text-ctrl-text3 mb-3">
              {section.label}
            </div>
          )}
          <div className="grid grid-cols-3 gap-3 max-[1100px]:grid-cols-2 max-[640px]:grid-cols-1 max-[640px]:gap-2.5">
        {section.buckets.map(bucket => {
          const bucketTasks = tasks.filter(
            t =>
              (t.bucket_target === bucket || t.bucket_target === 'all') &&
              !t.done &&
              canViewerSeeTask(t, profile)
          )
          const bucketMembers = members.filter(m => (m.memberships ?? []).some(mm => mm.bucket === bucket))
          const isSpecial = SPECIAL_BUCKETS.includes(bucket)
          const leaders = bucketMembers.filter(m => isBucketLeader(m, bucket))
          const previewMembers = sortBucketMembers(bucketMembers, bucket).slice(0, 5)
          const onlineCount = bucketMembers.filter(m => isUserOnline(m.last_seen)).length
          const menuOpen = openMenuBucket === bucket

          return (
            <div
              key={bucket}
              className="group p-5 cursor-pointer bg-ctrl-panel border border-ctrl-border relative overflow-visible transition-colors duration-150 hover:border-ctrl-border2 hover:bg-ctrl-panel2/60 max-[900px]:p-4 rounded-xl"
              onClick={() => onSelectBucket(bucket)}
            >
              <div className="absolute top-3 right-3" onClick={e => e.stopPropagation()}>
                <button
                  type="button"
                  className={cn(
                    'rounded-full w-7 h-7 flex items-center justify-center text-[16px] leading-none cursor-pointer transition-all duration-200',
                    menuOpen
                      ? 'text-ctrl-text bg-[rgb(var(--ctrl-accent)/0.12)]'
                      : 'text-ctrl-text3 hover:text-ctrl-text2 hover:bg-[rgba(255,255,255,0.04)]'
                  )}
                  aria-label="Akce buňky"
                  aria-expanded={menuOpen}
                  aria-haspopup="menu"
                  onClick={e => toggleMenu(bucket, e)}
                >
                  ⋮
                </button>
              </div>

              <div className="pr-8">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={cn('w-2 h-2 rounded-full shrink-0', bucketBarCls(bucket))} />
                  <div className="text-[16px] font-semibold leading-tight break-words [overflow-wrap:anywhere]">{bucket}</div>
                  {isSpecial && (
                    <span className={cn('text-[11px] py-0.5 px-1.5 shrink-0', bucketOrganBadgeCls(bucket))}>
                      Orgán
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[12px] text-ctrl-text2 truncate">
                  {leaders.length > 0 ? (
                    <>
                      <span className="text-ctrl-text3">Vedoucí: </span>
                      {leaders.map(l => l.name).join(', ')}
                    </>
                  ) : (
                    <span className="text-ctrl-text3">Bez vedoucího</span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-6 mt-5">
                <div>
                  <div className={cn('text-[24px] font-semibold leading-none tracking-tight tabular-nums', bucketTasks.length > 0 ? 'text-ctrl-text' : 'text-ctrl-text3')}>
                    {bucketTasks.length}
                  </div>
                  <div className="text-[12px] text-ctrl-text2 mt-1.5">Otevřené úkoly</div>
                </div>
                <div>
                  <div className="text-[24px] font-semibold leading-none tracking-tight tabular-nums text-ctrl-text">
                    {bucketMembers.length}
                  </div>
                  <div className="text-[12px] text-ctrl-text2 mt-1.5">
                    {bucketMembers.length === 1 ? 'Člen' : bucketMembers.length >= 2 && bucketMembers.length <= 4 ? 'Členové' : 'Členů'}
                    {onlineCount > 0 && (
                      <span className="ml-1.5 text-ctrl-success">· {onlineCount} online</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between mt-4 min-h-[28px]">
                <div className="flex items-center gap-1.5">
                  {previewMembers.map(m => (
                    <span
                      key={m.id}
                      title={m.name}
                      className={cn(
                        'rounded-full w-7 h-7 shrink-0 box-border flex items-center justify-center text-[11px] font-bold',
                        bucketMemberAvCls(bucket)
                      )}
                    >
                      {getInitials(m.name)}
                    </span>
                  ))}
                  {bucketMembers.length > previewMembers.length && (
                    <span className="ml-1 text-[11px] text-ctrl-text3 tabular-nums">
                      +{bucketMembers.length - previewMembers.length}
                    </span>
                  )}
                </div>
                <span className="flex items-center gap-1.5 text-[12px] font-semibold text-ctrl-text3 transition-colors duration-200 group-hover:text-ctrl-accent">
                  Otevřít
                  <span className="transition-transform duration-200 group-hover:translate-x-0.5">→</span>
                </span>
              </div>
            </div>
          )
        })}
          </div>
        </div>
      ))}

      {openMenuBucket && menuLayout && createPortal(
        <div
          className="fixed z-[200] bg-ctrl-panel2 border border-ctrl-border shadow-[0_8px_24px_rgba(0,0,0,0.5)] overflow-y-auto overscroll-contain py-1 rounded-lg"
          style={{
            left: menuLayout.left,
            width: MENU_WIDTH,
            maxHeight: menuLayout.maxHeight,
            ...(menuLayout.openBelow
              ? { top: menuLayout.top }
              : { bottom: menuLayout.bottom }),
          }}
          role="menu"
          onClick={e => e.stopPropagation()}
        >
          <div className="px-1.5 pb-1">
            <button
              type="button"
              role="menuitem"
              className="w-full flex items-center gap-2 text-left py-2 px-2.5 text-[11px] font-semibold text-ctrl-text hover:bg-[rgb(var(--ctrl-accent)/0.12)] transition-colors duration-200"
              onClick={() => { closeMenu(); onSelectBucket(openMenuBucket) }}
            >
              <span className="w-5 shrink-0 text-center text-[11px] text-ctrl-accent">→</span>
              <span>Otevřít buňku</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="w-full flex items-center gap-2 text-left py-2 px-2.5 text-[11px] text-ctrl-text2 hover:text-ctrl-text hover:bg-[rgba(255,255,255,0.04)] transition-colors duration-200"
              onClick={() => copyBucketLink(openMenuBucket)}
            >
              <span className="w-5 shrink-0 text-center text-[11px] text-ctrl-text3">⎘</span>
              <span>Kopírovat odkaz</span>
            </button>
          </div>

          {openMenuBucketMembers.length > 0 && (
            <div className="border-t border-ctrl-border mt-0.5">
              <div className="px-3 py-2 bg-[rgba(0,0,0,0.25)] border-b border-ctrl-border/60">
                <span className="text-[10px] text-ctrl-text3">Členové</span>
                <span className="ml-1.5 text-[11px] text-ctrl-accent tabular-nums">{openMenuBucketMembers.length}</span>
              </div>
              <div className="py-1 px-1">
                {openMenuBucketMembers.map(m => {
                  const leader = isBucketLeader(m, openMenuBucket)
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="menuitem"
                      className="w-full flex items-center gap-2.5 text-left py-1.5 px-2.5 text-[11px] text-ctrl-text2 rounded-sm hover:text-ctrl-text hover:bg-[rgb(var(--ctrl-accent)/0.08)] transition-colors duration-200 min-w-0"
                      onClick={() => { closeMenu(); setSelectedMember(m) }}
                    >
                      <span
                        className={cn(
                          'rounded-full w-8 h-8 shrink-0 box-border flex items-center justify-center text-[11px] font-bold',
                          bucketMemberAvCls(openMenuBucket),
                          leader && cn('!border-[3px] border-solid', bucketLeaderRingCls(openMenuBucket))
                        )}
                      >
                        {getInitials(m.name)}
                      </span>
                      <span className="truncate min-w-0">
                        {m.name}
                        {leader ? (
                          <span className="block text-[10px] text-ctrl-text3 mt-0.5">
                            Vedoucí
                          </span>
                        ) : (
                          <span className="block text-[10px] text-ctrl-text3 mt-0.5">
                            Člen
                          </span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>,
        document.body
      )}

      {selectedMember && <MemberModal member={selectedMember} tasks={tasks} onClose={() => setSelectedMember(null)} />}
    </div>
  )
}
