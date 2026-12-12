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
      setError('// Odkaz na změnu hesla vypršel. Požádej o nový.')
    } else if (hash.get('error') || query.get('error')) {
      setError('// Odkaz na změnu hesla neplatí. Požádej o nový.')
    }
  }, [])

  const handleLogin = async () => {
    const name = normalizeUsername(username)
    if (!name || !password) return setError('// Vyplň uživatelské jméno a heslo')
    if (name.includes('@')) return setError('// Přihlas se uživatelským jménem, ne e-mailem')
    if (!isValidUsername(name)) return setError('// Uživatelské jméno nemá správný tvar')
    setLoading(true); setError('')
    const { error: err } = await supabase.auth.signInWithPassword({
      email: loginEmailForUsername(name),
      password,
    })
    if (err) setError('// ' + (err.message.includes('Invalid') ? 'Chybné uživatelské jméno nebo heslo' : err.message))
    setLoading(false)
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-ctrl-bg [background:radial-gradient(ellipse_100%_80%_at_50%_-10%,rgba(42,107,255,0.15)_0%,transparent_60%),#050508]">
      <div className="w-full max-w-[400px] bg-ctrl-panel border border-ctrl-border py-12 px-10 relative overflow-hidden animate-fade-in">
        <div className="absolute top-0 left-0 right-0 h-0.5 animate-glow bg-gradient-to-r from-transparent via-ctrl-accent to-transparent" aria-hidden />
        <div className="absolute bottom-5 right-5 font-mono text-[10px] text-ctrl-text3 tracking-[2px] opacity-50 pointer-events-none" aria-hidden>[CTRL]</div>
        <div className="font-mono text-[44px] font-bold tracking-[-2px] mb-1">[<span className="text-ctrl-accent [text-shadow:0_0_20px_rgba(42,107,255,0.5)]">CTRL</span>]</div>
        <div className="font-mono text-[10px] tracking-[3px] text-ctrl-text2 uppercase mb-10">Members Portal · CEE Youth Platform</div>
        <div className="font-mono text-[10px] text-ctrl-text2 mb-8 tracking-wide italic">
          "Take control before someone else does."
        </div>
        <div className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 mb-2">Uživatelské jméno</div>
        <input className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[13px] px-4 text-sm font-sans outline-none transition-all duration-[250ms] mb-5 block focus:border-ctrl-accent focus:shadow-[0_0_0_3px_rgba(42,107,255,0.1)]" type="text" value={username} onChange={e => setUsername(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleLogin()} placeholder="jmeno.prijmeni" autoComplete="username" spellCheck={false} />
        <div className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 mb-2">Heslo</div>
        <div className="relative mb-5">
          <input className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[13px] pl-4 pr-12 text-sm font-sans outline-none transition-all duration-[250ms] block focus:border-ctrl-accent focus:shadow-[0_0_0_3px_rgba(42,107,255,0.1)]" type={passwordVisible ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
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
        <button className="w-full bg-ctrl-accent text-white border-0 py-[15px] text-[13px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 mt-1 hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed" onClick={handleLogin} disabled={loading}>
          {loading ? 'PŘIHLAŠUJI...' : 'PŘIHLÁSIT SE →'}
        </button>
        {error && <div className="text-ctrl-danger text-[11px] mt-2.5 font-mono">{error}</div>}
      </div>
    </div>
  )
}
