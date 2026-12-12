import { useState } from 'react'
import { supabase, clearPasswordRecovery, isPasswordRecoveryPending } from '../supabase'
import { notifyPasswordChanged } from '../lib/notifyPasswordChanged'

function resetToken() {
  return new URLSearchParams(window.location.search).get('token')
}

export function ResetPasswordPage({ onDone }) {
  const token = resetToken()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleSave = async () => {
    setError('')
    if (!password || !confirm) return setError('// Vyplň nové heslo i jeho potvrzení')
    if (password.length < 6) return setError('// Nové heslo musí mít alespoň 6 znaků')
    if (password !== confirm) return setError('// Hesla se neshodují')
    setLoading(true)
    if (token) {
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        token_hash: token,
        type: 'recovery',
      })
      if (verifyErr) {
        setLoading(false)
        setError('// Odkaz neplatí nebo už vypršel. Požádej o nový.')
        return
      }
      window.history.replaceState({}, '', '/obnovit-heslo')
    } else {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) {
        setLoading(false)
        setError('// Odkaz neplatí. Požádej o nový.')
        return
      }
    }
    const { error: updateErr } = await supabase.auth.updateUser({ password })
    if (updateErr) {
      setLoading(false)
      setError('// ' + (updateErr.message || 'Heslo se nepodařilo nastavit'))
      return
    }
    await notifyPasswordChanged()
    clearPasswordRecovery()
    setLoading(false)
    onDone()
  }

  const skip = () => {
    clearPasswordRecovery()
    onDone()
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-5 bg-ctrl-bg [background:radial-gradient(ellipse_100%_80%_at_50%_-10%,rgba(42,107,255,0.15)_0%,transparent_60%),#050508]">
      <div className="w-full max-w-[400px] bg-ctrl-panel border border-ctrl-border py-12 px-10 relative overflow-hidden animate-fade-in">
        <div className="absolute top-0 left-0 right-0 h-0.5 animate-glow bg-gradient-to-r from-transparent via-ctrl-accent to-transparent" aria-hidden />
        <div className="font-mono text-[10px] tracking-[3px] text-ctrl-text2 uppercase mb-3">CTRL portál</div>
        <div className="text-[22px] font-bold tracking-tight mb-2">Nové heslo</div>
        <p className="text-[13px] text-ctrl-text2 leading-relaxed mb-8">
          Nastav si heslo, kterým se budeš přihlašovat. Odkaz z e-mailu už podruhé neplatí.
        </p>
        <div className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 mb-2">Nové heslo</div>
        <div className="relative mb-5">
          <input
            className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[13px] pl-4 pr-12 text-sm font-sans outline-none transition-all duration-[250ms] block focus:border-ctrl-accent focus:shadow-[0_0_0_3px_rgba(42,107,255,0.1)]"
            type={passwordVisible ? 'text' : 'password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="alespoň 6 znaků"
            autoComplete="new-password"
          />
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
        <div className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 mb-2">Potvrdit heslo</div>
        <input
          className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[13px] px-4 text-sm font-sans outline-none transition-all duration-[250ms] mb-5 block focus:border-ctrl-accent focus:shadow-[0_0_0_3px_rgba(42,107,255,0.1)]"
          type={passwordVisible ? 'text' : 'password'}
          value={confirm}
          onChange={e => setConfirm(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          placeholder="zopakuj nové heslo"
          autoComplete="new-password"
        />
        <button
          className="w-full bg-ctrl-accent text-white border-0 py-[15px] text-[13px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 mt-1 hover:bg-ctrl-accent2 disabled:opacity-50 disabled:cursor-not-allowed"
          onClick={handleSave}
          disabled={loading}
        >
          {loading ? 'UKLÁDÁM...' : 'ULOŽIT HESLO'}
        </button>
        {error && <div className="text-ctrl-danger text-[11px] mt-2.5 font-mono">{error}</div>}
        {!token && isPasswordRecoveryPending() && (
          <button
            type="button"
            className="w-full mt-4 bg-transparent border-0 text-ctrl-text3 font-mono text-[10px] tracking-[1px] uppercase cursor-pointer hover:text-ctrl-text2"
            onClick={skip}
            disabled={loading}
          >
            Pokračovat bez změny
          </button>
        )}
      </div>
    </div>
  )
}
