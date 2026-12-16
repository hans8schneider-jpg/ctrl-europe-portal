import { useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../supabase'
import { useAppData } from '../context/AppDataContext'
import { getEffectiveLayer } from '../lib/permissions'
import { ROLE_LABELS } from '../constants/roles'
import { cn } from '../lib/utils'
import { IconBell, IconCells, IconDashboard, IconProfile, IconTasks } from './icons/NavIcons'

function firstName(profile) {
  const name = String(profile?.name || '').trim()
  return name.split(/\s+/)[0] || ''
}

function bucketNames(profile) {
  const fromMemberships = (profile?.memberships || [])
    .map(membership => membership.bucket)
    .filter(bucket => bucket && bucket !== 'all')
  if (fromMemberships.length) return [...new Set(fromMemberships)]
  if (profile?.bucket && profile.bucket !== 'all') return [profile.bucket]
  return []
}

function buildSteps(profile) {
  const name = firstName(profile)
  const buckets = bucketNames(profile)
  const layer = getEffectiveLayer(profile)
  const role = ROLE_LABELS[layer] || profile?.role || null
  const observer = layer === 'pozorovatel'
  const bucketLine = buckets.length
    ? buckets.join(', ')
    : 'Buňku ti přiřadí vedení. Jakmile ji máš, najdeš ji v Buňkách.'

  return [
    {
      id: 'welcome',
      label: 'Vítej',
      Icon: IconDashboard,
      kicker: 'První přihlášení',
      title: name ? `Ahoj, ${name}.` : 'Ahoj.',
      body: 'Tohle je členský portál CTRL Europe. Za minutu uvidíš, kde najdeš přehled, svou buňku, úkoly a zprávy. Úvod se zobrazí jen jednou.',
      notice: 'Změň si heslo z pozvánky. Není jen tvoje — na Profilu ho vyměň za vlastní. Původní heslo je to, kterým ses právě přihlásil.',
      facts: [
        role && { label: 'Role', value: role },
        buckets[0] && { label: 'Primární buňka', value: buckets[0] },
        profile?.username && { label: 'Přihlášení', value: profile.username },
      ].filter(Boolean),
    },
    {
      id: 'dashboard',
      label: 'Přehled',
      Icon: IconDashboard,
      kicker: 'Dashboard',
      title: 'Nejdřív vidíš, co se děje.',
      body: 'Úvodní stránka je přehled týmu. Na počítači je menu vlevo, na telefonu dole.',
      items: [
        { title: 'Čísla nahoře', text: 'Otevřené úkoly, splněné úkoly, tvoje úkoly a kdo byl aktivní tento týden.' },
        { title: 'Oznámení', text: 'Krátké zprávy od týmu. Novinky se objeví i ve zvonečku vpravo nahoře.' },
        { title: 'Kalendář', text: 'Schůzky a akce. Kliknutím otevřeš detail.' },
      ],
    },
    {
      id: 'cells',
      label: 'Buňky',
      Icon: IconCells,
      kicker: 'Buňky',
      title: 'Buňka je tvůj tým.',
      body: observer
        ? 'Jako pozorovatel čteš obsah buněk. Úkoly v nich neoznačuješ a do chatu buňky nepíšeš.'
        : 'V buňce jsou úkoly a chat právě toho týmu. Otevřené úkoly uvidíš jako číslo na kartě buňky.',
      items: [
        { title: 'Kde ji najdeš', text: bucketLine },
        { title: 'Uvnitř buňky', text: observer ? 'Prohlédneš si úkoly, členy a historii chatu.' : 'Přepínáš mezi chatem a úkoly. Hotový úkol označíš přímo v seznamu.' },
        { title: 'Víc týmů', text: 'Když jsi ve víc buňkách, každá má vlastní úkoly a vlastní chat.' },
      ],
    },
    {
      id: 'work',
      label: 'Práce',
      Icon: IconTasks,
      kicker: 'Chat a úkoly',
      title: 'Zprávy lidem, úkoly tobě.',
      body: 'Buňka je týmová místnost. Chat a Moje úkoly jsou o tobě.',
      items: [
        { title: 'Chat', text: 'Napíšeš člověku napřímo, nebo založíš skupinu. Na počítači je Chat v menu vlevo, na telefonu dole v liště.' },
        { title: 'Moje úkoly', text: observer ? 'Vidíš úkoly v buňkách, které smíš číst. Dokončení necháš na tom, komu jsou přiřazené.' : 'Všechno, co je přiřazené tobě, je na jednom místě. Otevřeš úkol a označíš ho jako hotový.' },
        { title: 'Nahlásit chybu', text: 'Když něco nefunguje, hlášení je na Profilu. Na počítači ho otevřeš i z nabídky u svého jména. Pracovní reporty jsou samostatná položka v menu.' },
      ],
    },
    {
      id: 'account',
      label: 'Účet',
      Icon: IconProfile,
      kicker: 'Profil',
      title: 'Změň si heslo.',
      body: 'Heslo z pozvánky zná i ten, kdo ti účet zakládal. Než začneš portál používat, vyměň ho na Profilu za vlastní.',
      items: [
        { title: 'Jak na to', text: 'Profil → Změnit heslo. Původní je to, kterým ses právě přihlásil. Nové má aspoň 6 znaků.' },
        { title: 'Stav', text: 'K dispozici, zaneprázdněn, nebo potřebuji pomoc. Ostatní to uvidí u tvého jména.' },
        { title: 'Upozornění', text: 'Zvoneček v portálu funguje hned. Push na telefon nebo počítač zapneš až po povolení v prohlížeči.' },
      ],
    },
  ]
}

function Fact({ label, value }) {
  return (
    <div className="min-w-0 border border-ctrl-border bg-ctrl-bg2/50 px-3.5 py-3">
      <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text3 mb-1">{label}</div>
      <div className="text-[13px] font-semibold text-ctrl-text truncate">{value}</div>
    </div>
  )
}

function Point({ index, title, text }) {
  return (
    <div className="flex gap-3 py-3 border-b border-ctrl-border last:border-b-0">
      <div className="font-mono text-[10px] tracking-[1px] text-ctrl-accent pt-0.5 shrink-0">0{index + 1}</div>
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-ctrl-text mb-0.5">{title}</div>
        <p className="text-[13px] text-ctrl-text2 leading-relaxed">{text}</p>
      </div>
    </div>
  )
}

export function FirstLoginOnboarding() {
  const { profile, setProfile } = useAppData()

  const finish = async () => {
    if (!profile?.id) return { error: 'Chybí profil.' }
    const completedAt = new Date().toISOString()
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ onboarding_completed_at: completedAt })
      .eq('id', profile.id)
    if (updateError) return { error: updateError }
    setProfile(prev => (prev ? { ...prev, onboarding_completed_at: completedAt } : prev))
    return { error: null }
  }

  return <OnboardingScreen profile={profile} onFinish={finish} />
}

function OnboardingScreen({ profile, onFinish }) {
  const steps = useMemo(() => buildSteps(profile), [profile])
  const [step, setStep] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const nextRef = useRef(null)
  const current = steps[Math.min(step, steps.length - 1)]
  const last = step >= steps.length - 1

  useEffect(() => {
    nextRef.current?.focus()
  }, [step])

  const finish = async () => {
    if (saving) return
    setSaving(true)
    setError('')
    const result = await onFinish()
    setSaving(false)
    if (result?.error) setError('// Úvod se nepodařilo uložit. Zkus to znovu.')
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    await supabase.auth.signOut()
  }

  return (
    <div className="min-h-screen flex flex-col items-center px-4 py-6 sm:px-6 sm:py-10 bg-ctrl-bg [background:radial-gradient(ellipse_100%_80%_at_50%_-10%,rgba(42,107,255,0.15)_0%,transparent_60%),#050508]">
      <div
        className="my-auto w-full max-w-[920px] bg-ctrl-panel border border-ctrl-border relative overflow-hidden animate-fade-in grid grid-cols-1 min-[860px]:grid-cols-[248px_1fr]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="onboarding-title"
      >
        <div className="absolute top-0 left-0 right-0 h-0.5 animate-glow bg-gradient-to-r from-transparent via-ctrl-accent to-transparent z-10" aria-hidden />

        <aside className="border-b border-ctrl-border min-[860px]:border-b-0 min-[860px]:border-r min-[860px]:min-h-[560px] px-5 py-6 sm:px-6 flex flex-col">
          <div className="font-mono text-[28px] font-bold tracking-[-1px] leading-none mb-1">
            [<span className="text-ctrl-accent">CTRL</span>]
          </div>
          <div className="font-mono text-[10px] tracking-[3px] text-ctrl-text2 uppercase mb-6">Members Portal</div>

          <ol className="hidden min-[860px]:flex flex-col gap-1">
            {steps.map((item, index) => {
              const active = index === step
              const done = index < step
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setStep(index)}
                    className={cn(
                      'w-full flex items-center gap-3 px-2.5 py-2.5 text-left border border-transparent transition-colors duration-200',
                      active && 'bg-[rgba(42,107,255,0.1)] border-ctrl-border text-ctrl-text',
                      !active && 'text-ctrl-text2 hover:text-ctrl-text hover:bg-[rgba(42,107,255,0.05)]',
                    )}
                    aria-current={active ? 'step' : undefined}
                  >
                    <span className={cn(
                      'w-6 h-6 shrink-0 flex items-center justify-center font-mono text-[10px] border',
                      active && 'border-ctrl-accent text-ctrl-accent',
                      done && 'border-ctrl-success/40 text-ctrl-success',
                      !active && !done && 'border-ctrl-border text-ctrl-text3',
                    )}>
                      {done ? '✓' : String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[12px] font-semibold tracking-wide uppercase">{item.label}</span>
                  </button>
                </li>
              )
            })}
          </ol>

          <div className="min-[860px]:hidden flex items-center gap-2" aria-hidden>
            {steps.map((item, index) => (
              <span
                key={item.id}
                className={cn(
                  'h-1 flex-1',
                  index <= step ? 'bg-ctrl-accent' : 'bg-ctrl-border',
                )}
              />
            ))}
          </div>
          <div className="min-[860px]:hidden mt-3 font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2">
            {String(step + 1).padStart(2, '0')} / {String(steps.length).padStart(2, '0')} · {current.label}
          </div>

          <button
            type="button"
            onClick={handleLogout}
            disabled={loggingOut || saving}
            className="hidden min-[860px]:inline-flex mt-auto self-start font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text3 bg-transparent border-0 cursor-pointer hover:text-ctrl-text disabled:opacity-50"
          >
            {loggingOut ? 'ODHLAŠUJI...' : 'ODHLÁSIT SE'}
          </button>
        </aside>

        <section className="px-5 py-7 sm:px-9 sm:py-9 flex flex-col min-h-[460px]">
          <div key={current.id} className="animate-fade-in flex-1">
            <div className="flex items-center gap-2.5 mb-4">
              <span className="w-8 h-8 flex items-center justify-center border border-ctrl-border text-ctrl-accent bg-[rgba(42,107,255,0.08)]">
                <current.Icon className="w-4 h-4" />
              </span>
              <div className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-accent">{current.kicker}</div>
            </div>
            <h1 id="onboarding-title" className="text-[26px] sm:text-[30px] font-extrabold tracking-[-0.5px] leading-tight mb-3">
              {current.title}
            </h1>
            <p className="text-[14px] text-ctrl-text2 leading-relaxed mb-6 max-w-[520px]">{current.body}</p>

            {current.facts?.length > 0 && (
              <div className="grid gap-2 sm:grid-cols-3 mb-2">
                {current.facts.map(fact => (
                  <Fact key={fact.label} label={fact.label} value={fact.value} />
                ))}
              </div>
            )}

            {current.notice && (
              <div className="mt-5 flex items-start gap-3 border border-ctrl-warning/40 bg-[rgba(255,184,0,0.08)] px-3.5 py-3.5">
                <span className="font-mono text-[10px] tracking-[1.5px] text-ctrl-warning shrink-0 pt-0.5">HESLO</span>
                <p className="text-[13px] text-ctrl-text leading-relaxed">{current.notice}</p>
              </div>
            )}

            {current.items && (
              <div>
                {current.items.map((item, index) => (
                  <Point key={item.title} index={index} title={item.title} text={item.text} />
                ))}
              </div>
            )}

            {current.id === 'account' && (
              <div className="mt-5 flex items-start gap-3 border border-ctrl-warning/30 bg-[rgba(255,184,0,0.06)] px-3.5 py-3">
                <IconBell className="w-4 h-4 text-ctrl-warning mt-0.5" />
                <p className="text-[12px] text-ctrl-text2 leading-relaxed">
                  Push na iPhonu jde zapnout až z portálu přidaného na plochu. Návod je na profilu u oznámení.
                </p>
              </div>
            )}
          </div>

          {error && <div className="text-ctrl-danger text-[11px] mt-4 font-mono">{error}</div>}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {step > 0 && (
              <button
                type="button"
                onClick={() => { setError(''); setStep(index => index - 1) }}
                disabled={saving}
                className="bg-transparent text-ctrl-text2 border border-ctrl-border py-[13px] px-5 text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 hover:border-ctrl-text2 hover:text-ctrl-text disabled:opacity-50"
              >
                ZPĚT
              </button>
            )}
            <button
              ref={nextRef}
              type="button"
              onClick={() => {
                setError('')
                if (last) finish()
                else setStep(index => index + 1)
              }}
              disabled={saving}
              className="bg-ctrl-accent text-white border-0 py-[13px] px-6 text-[12px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'UKLÁDÁM...' : last ? 'VSTOUPIT DO PORTÁLU' : 'POKRAČOVAT'}
            </button>
            {!last && (
              <button
                type="button"
                onClick={finish}
                disabled={saving}
                className="ml-auto font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text3 bg-transparent border-0 cursor-pointer hover:text-ctrl-text disabled:opacity-50"
              >
                PŘESKOČIT
              </button>
            )}
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut || saving}
              className="min-[860px]:hidden basis-full text-left mt-1 font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text3 bg-transparent border-0 cursor-pointer hover:text-ctrl-text disabled:opacity-50"
            >
              {loggingOut ? 'ODHLAŠUJI...' : 'ODHLÁSIT SE'}
            </button>
          </div>
        </section>
      </div>
    </div>
  )
}
