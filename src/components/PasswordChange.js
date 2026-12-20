import { useState } from 'react'
import { supabase } from '../supabase'
import { notifyPasswordChanged } from '../lib/notifyPasswordChanged'
import { Sec } from './ui/Sec'

export function PasswordChange({
  className = 'bg-ctrl-panel border border-ctrl-border p-5 rounded-xl',
  description,
}) {
  const [open, setOpen] = useState(false)
  const [oldPass, setOldPass] = useState('')
  const [newPass, setNewPass] = useState('')
  const [confirm, setConfirm] = useState('')
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleChange = async () => {
    setMsg(''); setError('')
    if (!oldPass || !newPass || !confirm) return setError('Vyplň všechna pole')
    if (newPass.length < 6) return setError('Nové heslo musí mít alespoň 6 znaků')
    if (newPass !== confirm) return setError('Hesla se neshodují')
    setLoading(true)
    const { data: { session } } = await supabase.auth.getSession()
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: session.user.email, password: oldPass
    })
    if (signInErr) { setError('Původní heslo je nesprávné'); setLoading(false); return }
    const { error: updateErr } = await supabase.auth.updateUser({ password: newPass })
    if (updateErr) setError('Chyba: ' + updateErr.message)
    else {
      const notice = await notifyPasswordChanged()
      setMsg(notice.sent
        ? 'Heslo bylo změněno. Poslali jsme ti o tom e-mail.'
        : 'Heslo bylo změněno. Upozornění na e-mail se nepodařilo odeslat.')
      setOldPass(''); setNewPass(''); setConfirm(''); setOpen(false)
    }
    setLoading(false)
  }

  return (
    <div className={className}>
      <div className="flex justify-between items-center gap-3">
        <Sec className="!mb-0">Změnit heslo</Sec>
        <button className="shrink-0 py-1.5 px-3 text-xs font-semibold cursor-pointer font-sans transition-all duration-200 bg-transparent border border-ctrl-border text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text rounded-lg" onClick={() => { setOpen(v => !v); setMsg(''); setError('') }}>
          {open ? 'Zrušit' : 'Změnit'}
        </button>
      </div>
      {description && !open && (
        <p className="text-xs text-ctrl-text2 mt-2 leading-relaxed">{description}</p>
      )}
      {msg && <div className="text-ctrl-success text-[11px] mt-2.5">✓ {msg}</div>}
      {open && (
        <div className="mt-3.5 animate-fade-in">
          <div className="mb-2.5">
            <div className="text-[11px] text-ctrl-text2 mb-1.5">Původní heslo</div>
            <input className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" type="password" placeholder="Původní heslo..." value={oldPass} onChange={e => setOldPass(e.target.value)} />
          </div>
          <div className="mb-2.5">
            <div className="text-[11px] text-ctrl-text2 mb-1.5">Nové heslo</div>
            <input className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" type="password" placeholder="Nové heslo (min. 6 znaků)..." value={newPass} onChange={e => setNewPass(e.target.value)} />
          </div>
          <div className="mb-3.5">
            <div className="text-[11px] text-ctrl-text2 mb-1.5">Potvrdit nové heslo</div>
            <input className="w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgb(var(--ctrl-accent)/0.1)] rounded-lg" type="password" placeholder="Zopakuj nové heslo..." value={confirm} onChange={e => setConfirm(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleChange()} />
          </div>
          {error && <div className="text-ctrl-danger text-[11px] mb-2.5">{error}</div>}
          <button className="border-0 py-2 px-4 text-[13px] font-semibold cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 rounded-lg" onClick={handleChange} disabled={loading}>
            {loading ? 'Měním...' : 'Uložit nové heslo'}
          </button>
        </div>
      )}
    </div>
  )
}
