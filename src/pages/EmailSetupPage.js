import { useState } from 'react'
import { supabase } from '../supabase'
import { useAppData } from '../context/AppDataContext'
import { verifyAccountEmail } from '../lib/verifyAccountEmail'

const inputCls = 'w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[13px] px-4 text-sm font-sans outline-none transition-all duration-[250ms] mb-5 block focus:border-ctrl-accent focus:shadow-[0_0_0_3px_rgba(42,107,255,0.1)]'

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
    if (!nextEmail) return setError('// Vyplň e-mail')
    setLoading(true)
    setError('')
    const result = await verifyAccountEmail({ action: 'send', email: nextEmail })
    setLoading(false)
    if (!result?.ok) {
      setError('// ' + (result?.message || 'Kód se nepodařilo odeslat'))
      return
    }
    setEmail(nextEmail)
    setStep('code')
    setCode('')
  }

  const confirmCode = async () => {
    const nextCode = code.replace(/\s/g, '')
    if (!/^\d{6}$/.test(nextCode)) return setError('// Zadej šestimístný kód')
    setLoading(true)
    setError('')
    const result = await verifyAccountEmail({ action: 'confirm', email: email.trim().toLowerCase(), code: nextCode })
    setLoading(false)
    if (!result?.ok) {
      setError('// ' + (result?.message || 'Kód nesedí'))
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
    <div className="min-h-screen flex items-center justify-center p-5 bg-ctrl-bg [background:radial-gradient(ellipse_100%_80%_at_50%_-10%,rgba(42,107,255,0.15)_0%,transparent_60%),#050508]">
      <div className="w-full max-w-[440px] bg-ctrl-panel border border-ctrl-border py-12 px-10 relative overflow-hidden animate-fade-in">
        <div className="absolute top-0 left-0 right-0 h-0.5 animate-glow bg-gradient-to-r from-transparent via-ctrl-accent to-transparent" aria-hidden />
        <div className="font-mono text-[44px] font-bold tracking-[-2px] mb-1">[<span className="text-ctrl-accent [text-shadow:0_0_20px_rgba(42,107,255,0.5)]">CTRL</span>]</div>
        <div className="font-mono text-[10px] tracking-[3px] text-ctrl-text2 uppercase mb-6">Aktivace účtu</div>
        <div className="text-[15px] font-semibold mb-2">{profile?.name}</div>
        {profile?.username && (
          <div className="font-mono text-[11px] text-ctrl-accent tracking-[1px] mb-4">{profile.username}</div>
        )}
        <p className="text-[13px] text-ctrl-text2 leading-relaxed mb-8">
          Jsi přihlášený. Účet v portálu se otevře, až přidáš e-mail a potvrdíš ho kódem, který na něj pošleme.
        </p>

        {step === 'email' ? (
          <>
            <div className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 mb-2">E-mail</div>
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
              className="w-full bg-ctrl-accent text-white border-0 py-[15px] text-[13px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={sendCode}
              disabled={loading}
            >
              {loading ? 'POSÍLÁM...' : 'POSLAT OVĚŘOVACÍ KÓD'}
            </button>
          </>
        ) : (
          <>
            <p className="font-mono text-[11px] text-ctrl-text2 mb-5 leading-relaxed">
              Kód je na cestě na <span className="text-ctrl-text">{email}</span>. Platí 15 minut.
            </p>
            <div className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 mb-2">Kód</div>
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
              className="w-full bg-ctrl-accent text-white border-0 py-[15px] text-[13px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed"
              onClick={confirmCode}
              disabled={loading}
            >
              {loading ? 'OVĚŘUJI...' : 'OVĚŘIT A OTEVŘÍT ÚČET'}
            </button>
            <button
              type="button"
              className="w-full mt-3 bg-transparent text-ctrl-text2 border border-ctrl-border py-[12px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 hover:border-ctrl-text2 hover:text-ctrl-text disabled:opacity-50"
              onClick={() => { setStep('email'); setError(''); setCode('') }}
              disabled={loading}
            >
              ZMĚNIT E-MAIL
            </button>
          </>
        )}

        {error && <div className="text-ctrl-danger text-[11px] mt-2.5 font-mono">{error}</div>}

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut || loading}
          className="mt-8 font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text3 bg-transparent border-0 cursor-pointer hover:text-ctrl-text disabled:opacity-50"
        >
          {loggingOut ? 'ODHLAŠUJI...' : 'ODHLÁSIT SE'}
        </button>
      </div>
    </div>
  )
}
