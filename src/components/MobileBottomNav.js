import { useLocation, useNavigate } from 'react-router-dom'
import { cn } from '../lib/utils'
import { getMyAssignedOpenTasks } from '../lib/tasks'
import { useAppData } from '../context/AppDataContext'
import { IconCells, IconChat, IconDashboard, IconProfile, IconTasks } from './icons/NavIcons'

export function MobileBottomNav({ activeBucketSlug }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { profile, tasks, chatUnreadTotal } = useAppData()
  const myTasksCount = getMyAssignedOpenTasks(tasks, profile).length

  const path = location.pathname
  const isBucketRoute = Boolean(activeBucketSlug)

  const navItems = [
    { path: '/', label: 'Nástěnka', Icon: IconDashboard, end: true },
    { path: '/moje-ukoly', label: 'Úkoly', Icon: IconTasks, badge: myTasksCount },
    { path: '/chat', label: 'Chat', Icon: IconChat, badge: chatUnreadTotal, badgeClass: 'bg-ctrl-danger' },
    { path: '/bunky', label: 'Buňky', Icon: IconCells },
    { path: '/profil', label: 'Profil', Icon: IconProfile },
  ]

  const isNavActive = (itemPath, end) => {
    if (isBucketRoute) return itemPath === '/bunky'
    if (end) return path === itemPath
    return path.startsWith(itemPath)
  }

  return (
    <div className="hidden shrink-0 w-full h-[62px] bg-ctrl-panel border-t border-ctrl-border z-[300] px-1 items-center justify-around pb-[env(safe-area-inset-bottom)] max-[900px]:flex">
      {navItems.map(n => (
        <div
          key={n.path}
          className={cn(
            'relative flex flex-col items-center justify-center gap-0.5 py-2 px-0.5 cursor-pointer flex-1 min-w-0 text-ctrl-text2 transition-all duration-150 rounded-lg active:scale-90',
            isNavActive(n.path, n.end) && 'text-ctrl-accent bg-[rgba(42,107,255,0.1)]',
            n.path === '/moje-ukoly' && isNavActive(n.path, n.end) && 'text-ctrl-warning bg-[rgba(255,184,0,0.1)]'
          )}
          onClick={() => navigate(n.path)}
        >
          <n.Icon className="w-5 h-5" />
          {n.badge > 0 && (
            <span className={cn('absolute top-1 right-1/4 min-w-[14px] h-[14px] px-0.5 flex items-center justify-center rounded-full text-white text-[8px] font-mono tabular-nums', n.badgeClass || 'bg-ctrl-warning')}>
              {n.badge > 9 ? '9+' : n.badge}
            </span>
          )}
          <span className="font-mono text-[8px] tracking-wide uppercase whitespace-nowrap">{n.label}</span>
        </div>
      ))}
    </div>
  )
}
