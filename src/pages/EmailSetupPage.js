import { useState } from 'react'
import { supabase } from '../supabase'
import { useAppData } from '../context/AppDataContext'
import { verifyAccountEmail } from '../lib/verifyAccountEmail'

const inputCls = 'w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[13px] px-4 text-sm font-sans outline-none transition-all duration-[250ms] mb-5 block focus:border-ctrl-accent focus:shadow-[0_0_0_3px_rgb(var(--ctrl-accent)/0.1)] rounded-lg'

export function EmailSetupPage() {
  const { profile, setProfile } = useAppData()
  const [email, setEmail] = useState(profile?.contact_email || '')
  const [code, setCode] = useState('')
  const [step, setStep] = useState('email')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)

  const sendCode = async () => {
    const nextEmail = email.trim().toLowerCase()
    if (!nextEmail) return setError('Vyplň e-mail')
    setLoading(true)
    setError('')
    const result = await verifyAccountEmail({ action: 'send', email: nextEmail })
    setLoading(false)
    if (!result?.ok) {
      setError((result?.message || 'Kód se nepodařilo odeslat'))
      return
    }
    setEmail(nextEmail)
    setStep('code')
    setCode('')
  }

  const confirmCode = async () => {
    const nextCode = code.replace(/\s/g, '')
    if (!/^\d{6}$/.test(nextCode)) return setError('Zadej šestimístný kód')
    setLoading(true)
    setError('')
    const result = await verifyAccountEmail({ action: 'confirm', email: email.trim().toLowerCase(), code: nextCode })
    setLoading(false)
    if (!result?.ok) {
      setError((result?.message || 'Kód nesedí'))
      return
    }
    setProfile(prev => prev ? {
      ...prev,
      contact_email: email.trim().toLowerCase(),
      email_verified_at: new Date().toISOString(),
    } : prev)
  }

  const handleLogout = async () => {
    setLoggingOut(true)
    await supabase.auth.signOut()
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-ctrl-bg [background:radial-gradient(ellipse_100%_80%_at_50%_-10%,rgb(var(--ctrl-accent)/0.14)_0%,transparent_70%),rgb(var(--ctrl-bg))]">
      <div className="w-full max-w-[440px] bg-ctrl-panel border border-ctrl-border py-12 px-10 relative overflow-hidden animate-fade-in rounded-xl">
        <img src="/ctrl_logo_bez_pozadi.png" alt="CTRL" className="h-8 w-auto mb-5" />
        <h1 className="text-[20px] font-semibold tracking-tight mb-1">Aktivace účtu</h1>
        <div className="text-[15px] font-semibold mb-2">{profile?.name}</div>
        {profile?.username && (
          <div className="text-[11px] text-ctrl-accent mb-4">{profile.username}</div>
        )}
        <p className="text-[13px] text-ctrl-text2 leading-relaxed mb-8">
          Jsi přihlášený. Účet v portálu se otevře, až přidáš e-mail a potvrdíš ho kódem, který na něj pošleme.
        </p>

        {step === 'email' ? (
          <>
            <div className="text-[11px] text-ctrl-text2 mb-2">E-mail</div>
            <input
              className={inputCls}
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && sendCode()}
              placeholder="tvuj@email.cz"
              autoComplete="email"
              disabled={loading}
            />
            <button
              className="w-full bg-ctrl-accent text-white border-0 py-[15px] text-[13px] font-bold cursor-pointer font-sans transition-all duration-200 hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg"
              onClick={sendCode}
              disabled={loading}
            >
              {loading ? 'Posílám...' : 'Poslat ověřovací kód'}
            </button>
          </>
        ) : (
          <>
            <p className="text-[11px] text-ctrl-text2 mb-5 leading-relaxed">
              Kód je na cestě na <span className="text-ctrl-text">{email}</span>. Platí 15 minut.
            </p>
            <div className="text-[11px] text-ctrl-text2 mb-2">Kód</div>
            <input
              className={inputCls}
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={e => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              onKeyDown={e => e.key === 'Enter' && confirmCode()}
              placeholder="000000"
              disabled={loading}
            />
            <button
              className="w-full bg-ctrl-accent text-white border-0 py-[15px] text-[13px] font-bold cursor-pointer font-sans transition-all duration-200 hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg"
              onClick={confirmCode}
              disabled={loading}
            >
              {loading ? 'Ověřuji...' : 'Ověřit a otevřít účet'}
            </button>
            <button
              type="button"
              className="w-full mt-3 bg-transparent text-ctrl-text2 border border-ctrl-border py-[12px] text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 hover:border-ctrl-text2 hover:text-ctrl-text disabled:opacity-50 rounded-lg"
              onClick={() => { setStep('email'); setError(''); setCode('') }}
              disabled={loading}
            >
              Změnit e-mail
            </button>
          </>
        )}

        {error && <div className="text-ctrl-danger text-[11px] mt-2.5">{error}</div>}

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut || loading}
          className="mt-8 text-[11px] text-ctrl-text3 bg-transparent border-0 cursor-pointer hover:text-ctrl-text disabled:opacity-50"
        >
          {loggingOut ? 'Odhlašuji...' : 'Odhlásit se'}
        </button>
      </div>
    </div>
  )
}
