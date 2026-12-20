import { useEffect, useState } from 'react'
import { supabase } from '../supabase'
import { isValidUsername, loginEmailForUsername, normalizeUsername } from '../lib/authLogin'

export function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
    const query = new URLSearchParams(window.location.search)
    const code = hash.get('error_code') || query.get('error_code') || ''
    const description = hash.get('error_description') || query.get('error_description') || ''
    if (code === 'otp_expired' || /expired/i.test(description)) {
      setError('Odkaz na změnu hesla vypršel. Požádej o nový.')
    } else if (hash.get('error') || query.get('error')) {
      setError('Odkaz na změnu hesla neplatí. Požádej o nový.')
    }
  }, [])

  const handleLogin = async () => {
    const name = normalizeUsername(username)
    if (!name || !password) return setError('Vyplň uživatelské jméno a heslo')
    if (name.includes('@')) return setError('Přihlas se uživatelským jménem, ne e-mailem')
    if (!isValidUsername(name)) return setError('Uživatelské jméno nemá správný tvar')
    setLoading(true); setError('')
    const { error: err } = await supabase.auth.signInWithPassword({
      email: loginEmailForUsername(name),
      password,
    })
    if (err) setError((err.message.includes('Invalid') ? 'Chybné uživatelské jméno nebo heslo' : err.message))
    setLoading(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-ctrl-bg [background:radial-gradient(ellipse_80%_50%_at_50%_-10%,rgb(var(--ctrl-accent)/0.14)_0%,transparent_70%),rgb(var(--ctrl-bg))]">
      <div className="w-full max-w-[380px] animate-fade-in">
        <div className="flex flex-col items-center text-center mb-7">
          <img src="/ctrl_logo_bez_pozadi.png" alt="CTRL" className="h-10 w-auto mb-5" />
          <h1 className="text-[22px] font-semibold tracking-tight">Přihlášení do portálu</h1>
          <p className="text-[13px] text-ctrl-text3 mt-1">Členský portál CTRL Europe</p>
        </div>
        <div className="bg-ctrl-panel border border-ctrl-border rounded-2xl p-7 shadow-pop max-[480px]:p-5">
        <label className="block text-[13px] font-medium text-ctrl-text2 mb-1.5">Uživatelské jméno</label>
        <input className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-3 px-3.5 text-sm font-sans outline-none transition-all duration-150 mb-4 block focus:border-ctrl-accent focus:shadow-[0_0_0_3px_rgb(var(--ctrl-accent)/0.15)] rounded-lg" type="text" value={username} onChange={e => setUsername(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleLogin()} placeholder="jmeno.prijmeni" autoComplete="username" spellCheck={false} />
        <label className="block text-[13px] font-medium text-ctrl-text2 mb-1.5">Heslo</label>
        <div className="relative mb-5">
          <input className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-3 pl-3.5 pr-12 text-sm font-sans outline-none transition-all duration-150 block focus:border-ctrl-accent focus:shadow-[0_0_0_3px_rgb(var(--ctrl-accent)/0.15)] rounded-lg" type={passwordVisible ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleLogin()} placeholder="••••••••" autoComplete="current-password" />
          <button
            type="button"
            onClick={() => setPasswordVisible(v => !v)}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-ctrl-text2 transition-colors hover:text-ctrl-text"
            aria-label={passwordVisible ? 'Skrýt heslo' : 'Zobrazit heslo'}
            disabled={loading}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" className="w-[18px] h-[18px]" aria-hidden>
              {passwordVisible ? (
                <>
                  <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                  <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                  <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                  <line x1="2" y1="2" x2="22" y2="22" />
                </>
              ) : (
                <>
                  <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                  <circle cx="12" cy="12" r="3" />
                </>
              )}
            </svg>
          </button>
        </div>
        <button className="w-full bg-ctrl-accent text-white border-0 py-3 text-[14px] font-semibold cursor-pointer font-sans transition-colors duration-150 hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg" onClick={handleLogin} disabled={loading}>
          {loading ? 'Přihlašuji...' : 'Přihlásit se'}
        </button>
        {error && <div className="text-ctrl-danger text-[13px] mt-3" role="alert">{error}</div>}
        </div>
        <p className="text-center text-[12px] text-ctrl-text3 mt-5">
          Zapomenuté heslo? Požádej administrátora o odkaz na nové.
        </p>
      </div>
    </div>
  )
}
