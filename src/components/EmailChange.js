import { useEffect, useRef, useState } from 'react'
import { Sec } from './ui/Sec'
import { normalizeContactEmail, verifyAccountEmail } from '../lib/verifyAccountEmail'

const inputCls = 'w-full bg-ctrl-bg2 border border-ctrl-border text-ctrl-text py-[9px] px-3 text-[13px] font-sans outline-none transition-all duration-200 focus:border-ctrl-accent focus:shadow-[0_0_0_2px_rgba(42,107,255,0.1)]'
const toggleCls = 'border-0 py-1.5 px-3 text-[10px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 bg-transparent border border-ctrl-border text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text'
const primaryCls = 'border-0 py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 bg-ctrl-accent text-white hover:bg-ctrl-accent2 hover:-translate-y-px disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:translate-y-0'
const secondaryCls = 'py-[9px] px-[18px] text-[11px] font-bold tracking-[2px] uppercase cursor-pointer font-sans transition-all duration-200 bg-transparent border border-ctrl-border text-ctrl-text2 hover:border-ctrl-text2 hover:text-ctrl-text disabled:opacity-50 disabled:cursor-not-allowed'

export function EmailChange({ email, open, onOpenChange, onChanged }) {
  const [step, setStep] = useState('email')
  const [draft, setDraft] = useState('')
  const [pendingEmail, setPendingEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [loading, setLoading] = useState(false)
  const wasOpen = useRef(open)
  const emailInputRef = useRef(null)
  const codeInputRef = useRef(null)

  useEffect(() => {
    if (open && !wasOpen.current) {
      setMsg('')
      setError('')
      setStep('email')
      setDraft('')
      setCode('')
      setPendingEmail('')
    }
    if (!open) {
      setError('')
      setStep('email')
      setDraft('')
      setCode('')
      setPendingEmail('')
    }
    wasOpen.current = open
  }, [open])

  useEffect(() => {
    if (!open) return
    const node = step === 'code' ? codeInputRef.current : emailInputRef.current
    node?.focus()
  }, [open, step])

  const close = () => onOpenChange(false)

  const sendCode = async () => {
    const nextEmail = normalizeContactEmail(draft)
    if (!nextEmail) {
      setError('Zadej platný e-mail')
      return
    }
    if (email && nextEmail === email.trim().toLowerCase()) {
      setError('Tohle je už tvůj současný e-mail')
      return
    }
    setLoading(true)
    setError('')
    const result = await verifyAccountEmail({ action: 'send', email: nextEmail })
    setLoading(false)
    if (!result?.ok) {
      setError(result?.message || 'Kód se nepodařilo odeslat')
      return
    }
    setPendingEmail(nextEmail)
    setStep('code')
    setCode('')
  }

  const confirmCode = async () => {
    const nextCode = code.replace(/\s/g, '')
    if (!/^\d{6}$/.test(nextCode)) {
      setError('Zadej šestimístný kód')
      return
    }
    setLoading(true)
    setError('')
    const result = await verifyAccountEmail({ action: 'confirm', email: pendingEmail, code: nextCode })
    setLoading(false)
    if (!result?.ok) {
      setError(result?.message || 'Kód nesedí')
      return
    }
    onChanged({
      contact_email: pendingEmail,
      email_verified_at: result.email_verified_at || new Date().toISOString(),
    })
    setMsg('E-mail byl změněn.')
    onOpenChange(false)
  }

  return (
    <div id="zmenit-email" className="bg-ctrl-panel border border-ctrl-border p-5">
      <div className="flex justify-between items-center gap-3">
        <Sec className="!mb-0">ZMĚNIT E-MAIL</Sec>
        <button
          type="button"
          className={toggleCls}
          onClick={() => (open ? close() : onOpenChange(true))}
        >
          {open ? 'ZRUŠIT' : 'ZMĚNIT'}
        </button>
      </div>
      <p className="text-xs text-ctrl-text2 mt-2 leading-relaxed break-all">
        {email
          ? <>Současný e-mail je <span className="text-ctrl-text">{email}</span>. Novou adresu potvrdíš kódem, který na ni pošleme.</>
          : 'E-mail u účtu ještě není. Novou adresu potvrdíš kódem, který na ni pošleme.'}
      </p>
      {msg && <div className="text-ctrl-success font-mono text-[11px] mt-2.5">✓ {msg}</div>}
      {open && step === 'email' && (
        <div className="mt-3.5 animate-fade-in">
          <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-1.5">Nový e-mail</div>
          <input
            ref={emailInputRef}
            className={`${inputCls} mb-3.5`}
            type="email"
            value={draft}
            onChange={e => setDraft(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && sendCode()}
            placeholder="novy@email.cz"
            autoComplete="email"
            disabled={loading}
          />
          {error && <div className="text-ctrl-danger font-mono text-[11px] mb-2.5">// {error}</div>}
          <button type="button" className={primaryCls} onClick={sendCode} disabled={loading}>
            {loading ? 'POSÍLÁM...' : 'POSLAT KÓD'}
          </button>
        </div>
      )}
      {open && step === 'code' && (
        <div className="mt-3.5 animate-fade-in">
          <p className="text-xs text-ctrl-text2 mb-3 leading-relaxed break-all">
            Kód je na cestě na <span className="text-ctrl-text">{pendingEmail}</span>. Platí 15 minut.
          </p>
          <div className="font-mono text-[9px] tracking-[2px] uppercase text-ctrl-text2 mb-1.5">Kód</div>
          <input
            ref={codeInputRef}
            className={`${inputCls} mb-3.5 tracking-[4px]`}
            inputMode="numeric"
            autoComplete="one-time-code"
            value={code}
            onChange={e => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
            onKeyDown={e => e.key === 'Enter' && confirmCode()}
            placeholder="000000"
            disabled={loading}
          />
          {error && <div className="text-ctrl-danger font-mono text-[11px] mb-2.5">// {error}</div>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryCls} onClick={confirmCode} disabled={loading}>
              {loading ? 'OVĚŘUJI...' : 'OVĚŘIT E-MAIL'}
            </button>
            <button
              type="button"
              className={secondaryCls}
              onClick={() => { setStep('email'); setError(''); setCode('') }}
              disabled={loading}
            >
              JINÝ E-MAIL
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
