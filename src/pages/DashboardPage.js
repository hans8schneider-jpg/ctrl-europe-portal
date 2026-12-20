import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../supabase'
import { Sec } from '../components/ui/Sec'
import { EventModal } from '../components/EventModal'
import { NewsListModal } from '../components/NewsListModal'
import { EventsCalendar } from '../components/EventsCalendar'
import { IconActivity, IconCheckCircle, IconProfile, IconTasks } from '../components/icons/NavIcons'
import { NewsItem } from '../components/NewsItem'
import { canManageNews, isAdmin } from '../lib/permissions'
import { canViewerSeeTask } from '../lib/tasks'
import { getMyAssignedOpenTasks } from '../lib/tasks'
import { useAppData } from '../context/AppDataContext'
import { cycleStartDate, currentReportCycleKey, formatCycleDateCs } from '../lib/workReports'

const NEWS_PREVIEW_COUNT = 3

export function DashboardPage() {
  const navigate = useNavigate()
  const { profile, tasks, news, setNews, events, setEvents, members, loadNotifications } = useAppData()
  const [reportMissing, setReportMissing] = useState(null)
  const cycleLabel = formatCycleDateCs(currentReportCycleKey())
  const myOpenTasks = useMemo(
    () => getMyAssignedOpenTasks(tasks, profile),
    [tasks, profile]
  )
  const [showAddNews, setShowAddNews] = useState(false)
  const [showAddEvent, setShowAddEvent] = useState(false)
  const [newNews, setNewNews] = useState({ title: '', body: '', tag: 'INFO', type: 'accent' })
  const [newEvent, setNewEvent] = useState({ title: '', description: '', date: '', time: '', type: 'event' })
  const [selectedEvent, setSelectedEvent] = useState(null)
  const [addingNews, setAddingNews] = useState(false)
  const [newsListOpen, setNewsListOpen] = useState(false)
  const addingNewsRef = useRef(false)
  const canEditNews = canManageNews(profile.layer)
  const admin = isAdmin(profile.layer)

  useEffect(() => {
    if (!profile?.id) return
    let cancelled = false
    ;(async () => {
      const { data } = await supabase
        .from('work_reports')
        .select('created_at')
        .eq('author_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(1)
      if (cancelled) return
      const last = data?.[0]?.created_at
      const cycleStart = cycleStartDate()
      setReportMissing(!last || new Date(last) < cycleStart)
    })()
    return () => {
      cancelled = true
    }
  }, [profile?.id])

  const isCellScoped = ['vedouci', 'clen'].includes(profile.layer)
  const profileBuckets = (profile.memberships ?? []).map(m => m.bucket)
  const taskInProfileBuckets = (t) => profileBuckets.includes(t.bucket_target)
  const memberInProfileBuckets = (m) =>
    (m.memberships ?? []).some(mm => profileBuckets.includes(mm.bucket))

  const relevantTasks = (isCellScoped ? tasks.filter(taskInProfileBuckets) : tasks).filter(t =>
    canViewerSeeTask(t, profile)
  )
  const deleteNews = async (id) => {
    const { data, error } = await supabase.from('news').delete().eq('id', id).select('id')
    if (error || !data?.length) return false
    setNews(prev => prev.filter(n => n.id !== id))
    return true
  }

  const addNews = async () => {
    if (addingNewsRef.current || !newNews.title || !newNews.body) return
    addingNewsRef.current = true
    setAddingNews(true)
    try {
      const { data } = await supabase.from('news').insert([{ ...newNews, created_by: profile.id }]).select()
      if (data) {
        setNews(prev => [data[0], ...prev])
        setNewNews({ title: '', body: '', tag: 'INFO', type: 'accent' })
        setShowAddNews(false)
        await loadNotifications(profile.id, profile)
      }
    } finally {
      addingNewsRef.current = false
      setAddingNews(false)
    }
  }

  const addEvent = async () => {
    if (!newEvent.title || !newEvent.date) return
    const { data } = await supabase.from('events').insert([{ ...newEvent, created_by: profile.id }]).select()
    if (data) {
      setEvents(prev => [...prev, data[0]].sort((a, b) => String(b.date).localeCompare(String(a.date))))
      setNewEvent({ title: '', description: '', date: '', time: '', type: 'event' })
      setShowAddEvent(false)
      await loadNotifications(profile.id, profile)
    }
  }

  const totalDone = relevantTasks.filter(t => t.done).length
  const totalOpen = relevantTasks.filter(t => !t.done).length
  const activeMembers = (isCellScoped ? members.filter(memberInProfileBuckets) : members).filter(m => {
    if (!m.last_seen) return false
    return new Date() - new Date(m.last_seen) < 86400000 * 7
  }).length

  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <h2 className="text-[22px] font-semibold tracking-tight">
          Vítej zpět, {profile.name.split(' ')[0]}
        </h2>
        <div className="text-[13px] text-ctrl-text3 mt-0.5">Přehled toho, co se v CTRL děje.</div>
      </div>

      {reportMissing && (
        <button
          type="button"
          onClick={() => navigate('/reporty')}
          className="w-full text-left mb-6 p-4 bg-[rgb(var(--ctrl-warning)/0.07)] border border-[rgb(var(--ctrl-warning)/0.3)] transition-colors hover:bg-[rgb(var(--ctrl-warning)/0.11)] rounded-xl"
        >
          <div className="text-[12px] font-medium text-ctrl-warning mb-1">
            Pracovní report chybí
          </div>
          <div className="text-[14px] font-semibold mb-1">
            Ještě jsi neposlal/a report za cyklus od {cycleLabel}
          </div>
          <div className="text-[12px] text-ctrl-text2">
            Otevři pracovní reporty a odešli ho. Tady uvidíš i to, komu dalšímu chybí.
          </div>
        </button>
      )}

      <div className="grid grid-cols-4 gap-3 mb-6 max-[900px]:grid-cols-2 max-[900px]:gap-2">
        {[
          { value: totalOpen, label: 'Otevřené úkoly', icon: <IconTasks className="w-[18px] h-[18px]" />, tone: 'bg-ctrl-accent/15 text-ctrl-accent' },
          { value: totalDone, label: 'Splněné úkoly', icon: <IconCheckCircle className="w-[18px] h-[18px]" />, tone: 'bg-ctrl-success/15 text-ctrl-success' },
          { value: myOpenTasks.length, label: 'Moje úkoly', icon: <IconProfile className="w-[18px] h-[18px]" />, tone: 'bg-ctrl-violet/15 text-ctrl-violet' },
          { value: activeMembers, label: 'Aktivní tento týden', icon: <IconActivity className="w-[18px] h-[18px]" />, tone: 'bg-ctrl-orange/15 text-ctrl-orange' },
        ].map(stat => (
          <div key={stat.label} className="p-5 bg-ctrl-panel border border-ctrl-border rounded-xl shadow-card flex items-start justify-between gap-3 max-[900px]:p-3.5">
            <div className="min-w-0">
              <div className="text-[28px] font-semibold leading-none tracking-tight text-ctrl-text max-[900px]:text-[24px] tabular-nums">{stat.value}</div>
              <div className="text-[13px] text-ctrl-text2 mt-2">{stat.label}</div>
            </div>
            <span className={`w-9 h-9 shrink-0 rounded-lg flex items-center justify-center max-[900px]:w-8 max-[900px]:h-8 ${stat.tone}`}>
              {stat.icon}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] gap-5 max-[900px]:grid-cols-1 max-[900px]:gap-8">
        <section className="min-w-0">
          <div className="flex justify-between items-center gap-3 mb-3.5 max-[900px]:mb-4">
            <Sec className="!mb-0">Oznámení</Sec>
            {canEditNews && (
              <button className="border-0 py-2 px-4 text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 text-[11px] py-1.5 px-3 shrink-0 rounded-lg" onClick={() => setShowAddNews(v => !v)}>+ Přidat</button>
            )}
          </div>

          {showAddNews && (
            <div className="bg-ctrl-panel border border-ctrl-accent p-4 mb-3.5 animate-fade-in rounded-xl">
              <div className="flex gap-2.5 mb-2.5 flex-wrap">
                <input className="flex-1 min-w-[140px] bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" placeholder="Nadpis..." value={newNews.title} onChange={e => setNewNews(p => ({ ...p, title: e.target.value }))} />
                <input className="flex-1 min-w-[140px] max-w-[100px] bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" placeholder="Tag..." value={newNews.tag} onChange={e => setNewNews(p => ({ ...p, tag: e.target.value }))} />
                <select className="bg-ctrl-bg2 border border-ctrl-border text-ctrl-text2 py-[9px] px-3 text-xs font-sans outline-none cursor-pointer transition-colors duration-200 focus:border-ctrl-accent rounded-lg" value={newNews.type} onChange={e => setNewNews(p => ({ ...p, type: e.target.value }))}>
                  <option value="accent">Modrá</option>
                  <option value="warn">Žlutá</option>
                  <option value="ok">Zelená</option>
                </select>
              </div>
              <div className="flex gap-2.5 mb-2.5 flex-wrap">
                <textarea className="flex-1 min-w-[140px] min-h-[96px] resize-y bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans leading-relaxed outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" placeholder="Text oznámení… (odrážky, **tučně**, odkaz: [text](https://…))" value={newNews.body} onChange={e => setNewNews(p => ({ ...p, body: e.target.value }))} />
              </div>
              <div className="flex gap-2">
                <button className="border-0 py-2 px-4 text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0 rounded-lg" onClick={addNews} disabled={addingNews}>{addingNews ? 'Přidávám...' : 'Přidat'}</button>
                <button className="border-0 py-2 px-4 text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 bg-transparent border border-ctrl-border text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text rounded-lg" onClick={() => setShowAddNews(false)}>Zrušit</button>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5">
            {news.slice(0, NEWS_PREVIEW_COUNT).map(n => (
              <NewsItem key={n.id} item={n} canDelete={canEditNews} onDelete={deleteNews} />
            ))}
          </div>
          {news.length === 0 && <div className="text-ctrl-text2 text-xs py-2">Žádná oznámení.</div>}
          {news.length > NEWS_PREVIEW_COUNT && (
            <button
              type="button"
              onClick={() => setNewsListOpen(true)}
              className="mt-3 text-[13px] font-medium text-ctrl-accent bg-transparent border-0 cursor-pointer p-0 hover:text-ctrl-text transition-colors duration-200"
            >
              {`Všechna oznámení (${news.length})`}
            </button>
          )}
        </section>

        <section className="min-w-0">
          <div className="flex justify-between items-center gap-3 mb-3.5 max-[900px]:mb-4">
            <Sec className="!mb-0">Kalendář akcí</Sec>
            {admin && <button className="border-0 py-2 px-4 text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 text-[11px] py-1.5 px-3 shrink-0 rounded-lg" onClick={() => setShowAddEvent(v => !v)}>+ Přidat</button>}
          </div>

          {showAddEvent && (
            <div className="bg-ctrl-panel border border-ctrl-accent p-4 mb-3.5 animate-fade-in rounded-xl">
              <div className="flex gap-2.5 mb-2.5 flex-wrap">
                <input className="flex-1 min-w-[140px] bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" placeholder="Název akce..." value={newEvent.title} onChange={e => setNewEvent(p => ({ ...p, title: e.target.value }))} />
                <select className="bg-ctrl-bg2 border border-ctrl-border text-ctrl-text2 py-[9px] px-3 text-xs font-sans outline-none cursor-pointer transition-colors duration-200 focus:border-ctrl-accent rounded-lg" value={newEvent.type} onChange={e => setNewEvent(p => ({ ...p, type: e.target.value }))}>
                  <option value="event">Akce</option>
                  <option value="deadline">Deadline</option>
                  <option value="meeting">Schůzka</option>
                </select>
              </div>
              <div className="flex gap-2.5 mb-2.5 flex-wrap">
                <input className="flex-1 min-w-[140px] bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" type="date" value={newEvent.date} onChange={e => setNewEvent(p => ({ ...p, date: e.target.value }))} />
                <input className="flex-1 min-w-[140px] max-w-[120px] bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" type="time" value={newEvent.time} onChange={e => setNewEvent(p => ({ ...p, time: e.target.value }))} />
              </div>
              <div className="flex gap-2.5 mb-2.5 flex-wrap">
                <input className="flex-1 min-w-[140px] bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" placeholder="Popis..." value={newEvent.description} onChange={e => setNewEvent(p => ({ ...p, description: e.target.value }))} />
              </div>
              <div className="flex gap-2">
                <button className="border-0 py-2 px-4 text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 rounded-lg" onClick={addEvent}>Přidat</button>
                <button className="border-0 py-2 px-4 text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 bg-transparent border border-ctrl-border text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text rounded-lg" onClick={() => setShowAddEvent(false)}>Zrušit</button>
              </div>
            </div>
          )}

          <EventsCalendar events={events} onSelectEvent={setSelectedEvent} />
        </section>
      </div>

      {selectedEvent && (
        <EventModal event={selectedEvent} onClose={() => setSelectedEvent(null)} />
      )}
      {newsListOpen && (
        <NewsListModal
          news={news}
          canEditNews={canEditNews}
          onDelete={deleteNews}
          onClose={() => setNewsListOpen(false)}
        />
      )}
    </div>
  )
}
