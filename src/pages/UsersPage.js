import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../supabase'
import { cn, getInitials } from '../lib/utils'
import { formatDate } from '../lib/format'
import { bucketMemberAvCls } from '../constants/buckets'
import { Sec } from '../components/ui/Sec'
import { useAppData } from '../context/AppDataContext'
import { loadPasswordResetReadiness, sendPasswordReset } from '../lib/passwordReset'

const REPORT_TYPE_LABELS = { bug: 'Chyba', idea: 'Nápad' }
const REPORT_TYPE_CLS = {
  bug: 'bg-ctrl-danger/20 text-ctrl-danger border-ctrl-danger/40',
  idea: 'bg-ctrl-warning/15 text-ctrl-warning border-ctrl-warning/40',
}

const tabCls = (active) => cn(
  'py-2.5 px-5 font-mono text-[10px] tracking-[2px] uppercase cursor-pointer text-ctrl-text2 border-b-2 border-transparent -mb-px transition-all duration-200 hover:text-ctrl-text shrink-0 max-[900px]:py-2 max-[900px]:px-3 max-[900px]:text-[9px] max-[900px]:tracking-[1px] whitespace-nowrap',
  active && 'text-ctrl-accent border-b-ctrl-accent',
)

export function UsersPage() {
  const { members } = useAppData()
  const [activeTab, setActiveTab] = useState('users')
  const [query, setQuery] = useState('')
  const [readyIds, setReadyIds] = useState(null)
  const [readinessError, setReadinessError] = useState(null)
  const [confirmId, setConfirmId] = useState(null)
  const [sendingId, setSendingId] = useState(null)
  const [notice, setNotice] = useState(null)
  const [reports, setReports] = useState([])
  const [reportsLoading, setReportsLoading] = useState(false)
  const [reportsError, setReportsError] = useState(null)

  useEffect(() => {
    let cancelled = false
    loadPasswordResetReadiness().then(({ readyIds: ids, message }) => {
      if (cancelled) return
      setReadyIds(ids)
      setReadinessError(message)
    })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (activeTab !== 'reports') return
    setReportsLoading(true)
    supabase
      .from('member_reports')
      .select('*')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        setReports(error ? [] : data || [])
        setReportsError(error ? 'Reporty se nepodařilo načíst.' : null)
        setReportsLoading(false)
      })

    const channel = supabase
      .channel('users-reports-live')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'member_reports' },
        (payload) => {
          const row = payload.new
          if (!row?.id) return
          setReports((prev) => {
            if (prev.some((r) => String(r.id) === String(row.id))) return prev
            return [row, ...prev]
          })
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [activeTab])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return members.filter((m) => {
      if (!q) return true
      const buckets = (m.memberships ?? []).map((mm) => mm.bucket).join(' ')
      return `${m.name} ${m.role || ''} ${m.username || ''} ${buckets}`.toLowerCase().includes(q)
    })
  }, [members, query])

  const sendReset = async (member) => {
    setSendingId(member.id)
    setNotice(null)
    const result = await sendPasswordReset(member.id)
    setSendingId(null)
    setConfirmId(null)
    setNotice({
      id: member.id,
      ok: result.sent,
      text: result.sent
        ? `Odkaz na nové heslo odešel uživateli ${member.name}.`
        : result.message,
    })
  }

  return (
    <div className="animate-fade-in">
      <div className="mb-5 max-[900px]:mb-4">
        <Sec className="!mb-2">UŽIVATELÉ</Sec>
        <p className="text-[13px] text-ctrl-text2 leading-relaxed max-w-[640px]">
          Když někdo zapomene heslo, pošli mu odkaz na ověřený e-mail. Heslo v mailu není — nastaví si ho sám. Tady jsou i reporty od členů.
        </p>
      </div>

      <div className="flex gap-0 mb-5 border-b border-ctrl-border max-[900px]:overflow-x-auto max-[900px]:-mx-4 max-[900px]:px-4">
        <div className={tabCls(activeTab === 'users')} onClick={() => setActiveTab('users')}>
          Uživatelé ({members.length})
        </div>
        <div className={tabCls(activeTab === 'reports')} onClick={() => setActiveTab('reports')}>
          Reporty
        </div>
      </div>

      {activeTab === 'users' && (
        <div>
          <input
            type="search"
            className="w-full max-w-[420px] bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)] mb-3 max-[900px]:max-w-none"
            placeholder="Hledat podle jména, role nebo buňky..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {readinessError && (
            <p className="font-mono text-[11px] text-ctrl-danger mb-3">{readinessError}</p>
          )}
          {filtered.length === 0 && (
            <p className="text-[13px] text-ctrl-text2 py-6 text-center">Žádný uživatel neodpovídá hledání.</p>
          )}
          {filtered.map((m) => {
            const ready = readyIds?.has(String(m.id))
            const buckets = (m.memberships ?? []).map((mm) => mm.bucket)
            const confirming = confirmId === m.id
            return (
              <div
                key={m.id}
                className="py-3 px-4 bg-ctrl-panel border border-ctrl-border mb-2 max-[900px]:px-3.5"
              >
                <div className="flex items-center gap-3 max-[900px]:flex-col max-[900px]:items-stretch">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className={cn('w-[34px] h-[34px] flex items-center justify-center text-xs font-bold font-mono shrink-0', bucketMemberAvCls(m.bucket))}>
                      {getInitials(m.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold truncate">{m.name}</div>
                      <div className="font-mono text-[10px] text-ctrl-text2 mt-0.5 truncate">
                        {m.role || 'Bez role'}
                        {m.username ? ` · ${m.username}` : ''}
                        {buckets.length ? ` · ${buckets.join(' + ')}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="shrink-0 max-[900px]:pt-2.5 max-[900px]:border-t max-[900px]:border-ctrl-border">
                    {readyIds === null && !readinessError ? (
                      <span className="font-mono text-[10px] text-ctrl-text3">Kontroluji e-mail...</span>
                    ) : readinessError ? (
                      <span className="font-mono text-[10px] text-ctrl-text3">E-mail nejde teď zkontrolovat</span>
                    ) : ready ? (
                      <button
                        type="button"
                        className="border-0 py-2 px-3 text-[10px] font-bold tracking-[1px] uppercase cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed max-[900px]:w-full"
                        onClick={() => {
                          setNotice(null)
                          setConfirmId(confirming ? null : m.id)
                        }}
                        disabled={sendingId === m.id}
                      >
                        Poslat změnu hesla
                      </button>
                    ) : (
                      <span className="font-mono text-[10px] text-ctrl-text3 uppercase tracking-wide">Bez ověřeného e-mailu</span>
                    )}
                  </div>
                </div>
                {confirming && (
                  <div className="mt-3 pt-3 border-t border-ctrl-border">
                    <p className="text-[13px] text-ctrl-text2 leading-relaxed mb-3">
                      {m.name} dostane e-mail s odkazem, kde si nastaví nové heslo. Heslo v mailu nebude.
                    </p>
                    <div className="flex gap-2 max-[900px]:flex-col">
                      <button
                        type="button"
                        className="border-0 py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans bg-ctrl-accent text-white hover:bg-ctrl-accent2 disabled:opacity-50"
                        onClick={() => sendReset(m)}
                        disabled={sendingId === m.id}
                      >
                        {sendingId === m.id ? 'Odesílám...' : 'Odeslat e-mail'}
                      </button>
                      <button
                        type="button"
                        className="border border-ctrl-border py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans bg-transparent text-ctrl-text2 hover:text-ctrl-text"
                        onClick={() => setConfirmId(null)}
                        disabled={sendingId === m.id}
                      >
                        Zrušit
                      </button>
                    </div>
                  </div>
                )}
                {notice?.id === m.id && (
                  <p className={cn('font-mono text-[11px] mt-2.5', notice.ok ? 'text-ctrl-success' : 'text-ctrl-danger')}>
                    {notice.ok ? '✓ ' : '// '}{notice.text}
                  </p>
                )}
              </div>
            )
          })}
        </div>
      )}

      {activeTab === 'reports' && (
        <div>
          {reportsError && (
            <p className="font-mono text-[11px] text-ctrl-danger mb-3">{reportsError}</p>
          )}
          {reportsLoading && (
            <p className="font-mono text-[11px] text-ctrl-text2 tracking-wide">Načítám reporty...</p>
          )}
          {!reportsLoading && !reportsError && reports.length === 0 && (
            <p className="text-[13px] text-ctrl-text2">Zatím žádné reporty od členů.</p>
          )}
          {!reportsLoading && reports.map((r) => {
            const author = members.find((m) => m.id === r.author_id)
            return (
              <div
                key={r.id}
                className="py-4 px-4 bg-ctrl-panel border border-ctrl-border mb-2 max-[900px]:py-3.5 max-[900px]:px-3.5"
              >
                <div className="flex items-start gap-3 flex-wrap mb-2">
                  <span className={cn('font-mono text-[9px] py-0.5 px-2 tracking-wide uppercase border shrink-0', REPORT_TYPE_CLS[r.type] || 'border-ctrl-border text-ctrl-text2')}>
                    {REPORT_TYPE_LABELS[r.type] || r.type}
                  </span>
                  {r.title && (
                    <span className="text-[13px] font-bold flex-1 min-w-0">{r.title}</span>
                  )}
                  <span className="font-mono text-[10px] text-ctrl-text2 ml-auto shrink-0">
                    {formatDate(r.created_at)}
                  </span>
                </div>
                <p className="text-[13px] text-ctrl-text2 leading-relaxed whitespace-pre-wrap mb-2">{r.message}</p>
                <div className="font-mono text-[10px] text-ctrl-text3 tracking-wide">
                  {author ? author.name : 'Neznámý člen'}
                  {author?.bucket ? ` · ${author.bucket}` : ''}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
