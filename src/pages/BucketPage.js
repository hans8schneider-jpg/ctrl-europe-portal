import { useMemo, useState } from 'react'
import { useLocation, useNavigate, useParams, Navigate, useSearchParams } from 'react-router-dom'
import { cn, getInitials, isUserOnline } from '../lib/utils'
import { bucketBarCls, bucketMemberAvCls } from '../constants/buckets'
import { IconArrowLeft } from '../components/icons/NavIcons'
import { slugToBucket } from '../lib/bucketSlug'
import { DEVELOPERS_BUCKET, getBrowsableBuckets } from '../lib/permissions'
import { BucketMemberStrip, BucketMembersPanel } from '../components/BucketMemberStrip'
import { MemberModal } from '../components/MemberModal'
import { canViewerSeeTask } from '../lib/tasks'
import { Tasks } from '../components/Tasks'
import { Chat } from '../components/Chat'
import { useAppData } from '../context/AppDataContext'

export function BucketPage() {
  const { slug } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { profile, tasks, setTasks, members, bucketCatalogVersion } = useAppData()
  const browsable = useMemo(
    () => getBrowsableBuckets(profile),
    [profile, bucketCatalogVersion],
  )
  const bucket = slugToBucket(slug, browsable)
  const highlightTaskId = searchParams.get('task')
  const view = searchParams.get('tab') === 'chat' ? 'chat' : 'tasks'
  const [selectedMember, setSelectedMember] = useState(null)

  const setView = (next, options) => {
    if (next === view) return
    const params = new URLSearchParams(searchParams)
    if (next === 'chat') params.set('tab', 'chat')
    else params.delete('tab')
    setSearchParams(params, options)
  }

  const clearTaskParam = () => {
    if (!searchParams.has('task')) return
    const next = new URLSearchParams(searchParams)
    next.delete('task')
    setSearchParams(next, { replace: true })
  }

  if (!bucket) return <Navigate to="/bunky" replace />

  const bucketMembers = members.filter(m => {
    if (bucket === DEVELOPERS_BUCKET) {
      return m.layer === 'developer' || (m.memberships ?? []).some(mm => mm.bucket === bucket)
    }
    return (m.memberships ?? []).some(mm => mm.bucket === bucket)
  })
  const onlineCount = bucketMembers.filter(m => isUserOnline(m.last_seen)).length

  const openTaskCount = tasks.filter(
    t =>
      (t.bucket_target === bucket || t.bucket_target === 'all') &&
      !t.done &&
      canViewerSeeTask(t, profile)
  ).length

  const tabCls = active =>
    cn(
      'flex items-center gap-2 py-2.5 px-3 min-[480px]:px-5 text-[13px] font-medium cursor-pointer text-ctrl-text2 border-b-2 border-transparent -mb-px transition-all duration-200 hover:text-ctrl-text',
      active && 'text-ctrl-text border-b-ctrl-accent'
    )

  return (
    <div className={cn('animate-fade-in', view === 'chat' && 'max-[900px]:flex max-[900px]:flex-1 max-[900px]:flex-col max-[900px]:min-h-0 max-[900px]:overflow-hidden')}>
      {view === 'chat' && (
        <div className="hidden max-[900px]:flex shrink-0 h-[60px] pl-1 pr-3 gap-2 items-center border-b border-ctrl-border bg-ctrl-panel">
          <button
            type="button"
            aria-label="Zpět na úkoly buňky"
            className="flex w-11 h-11 shrink-0 items-center justify-center rounded-full border-0 bg-transparent text-ctrl-text cursor-pointer transition-colors active:bg-ctrl-overlay/[0.08]"
            onClick={() => {
              if (location.state?.fromTasks) navigate(-1)
              else setView('tasks', { replace: true })
            }}
          >
            <IconArrowLeft className="w-6 h-6" />
          </button>
          <span className={cn('w-[34px] h-[34px] shrink-0 flex items-center justify-center rounded-full text-[11px] font-semibold', bucketMemberAvCls(bucket))}>
            {getInitials(bucket)}
          </span>
          <span className="min-w-0">
            <span className="block text-[17px] font-semibold text-ctrl-text truncate">{bucket}</span>
            <span className="block text-[11px] text-ctrl-text2 truncate">
              {bucketMembers.length} členů · <span className={onlineCount > 0 ? 'text-ctrl-success' : undefined}>{onlineCount} online</span>
            </span>
          </span>
        </div>
      )}

      {/* Hlavička buňky: název + souhrn */}
      <div className={cn('mb-5 max-[900px]:shrink-0 flex items-stretch gap-3.5 min-w-0', view === 'chat' && 'max-[900px]:hidden')}>
        <div className={cn('w-1 shrink-0 min-h-9', bucketBarCls(bucket))} />
        <div className="flex-1 min-w-0 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1
              className="text-xl min-[901px]:text-[22px] font-sans font-semibold tracking-tight normal-case leading-snug break-words [overflow-wrap:anywhere]"
              title={bucket}
            >
              {bucket}
            </h1>
            <div className="mt-1 text-[13px] text-ctrl-text2 flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span>{openTaskCount} otevřených úkolů</span>
              <span className="text-ctrl-text3/40">·</span>
              <span>{bucketMembers.length} členů</span>
              <span className="text-ctrl-text3/40">·</span>
              <span className={onlineCount > 0 ? 'text-ctrl-success' : 'text-ctrl-text3'}>
                {onlineCount} online
              </span>
            </div>
          </div>
          {bucketMembers.length > 0 && (
            <BucketMemberStrip
              variant="mobile"
              members={bucketMembers}
              bucket={bucket}
              onMemberClick={setSelectedMember}
            />
          )}
        </div>
      </div>
      {selectedMember && <MemberModal member={selectedMember} tasks={tasks} onClose={() => setSelectedMember(null)} />}

      {/* Jediné záložky stránky */}
      <div className={cn('flex gap-0 mb-5 border-b border-ctrl-border shrink-0', view === 'chat' && 'max-[900px]:hidden')}>
        <div className={tabCls(view === 'tasks')} onClick={() => setView('tasks')}>
          Úkoly
          <span className="tabular-nums text-[11px] text-ctrl-text3">{openTaskCount}</span>
        </div>
        <div className={tabCls(view === 'chat')} onClick={() => setView('chat', { state: { fromTasks: true } })}>Chat</div>
      </div>

      {view === 'tasks' && (
        <div className="grid grid-cols-1 min-[901px]:grid-cols-[minmax(0,1fr)_280px] gap-6 items-start">
          <Tasks
            profile={profile}
            tasks={tasks}
            setTasks={setTasks}
            activeBucket={bucket}
            highlightTaskId={highlightTaskId}
            onHighlightTaskConsumed={clearTaskParam}
          />
          <aside className="hidden min-[901px]:block sticky top-[78px]">
            <BucketMembersPanel
              members={bucketMembers}
              bucket={bucket}
              onMemberClick={setSelectedMember}
            />
          </aside>
        </div>
      )}
      {view === 'chat' && <Chat profile={profile} activeBucket={bucket} />}
    </div>
  )
}
