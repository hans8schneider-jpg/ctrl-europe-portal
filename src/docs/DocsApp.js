import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { clearPasswordRecovery, isPasswordRecoveryPending, supabase } from '../supabase'
import { LoginPage } from '../pages/LoginPage'
import { ResetPasswordPage } from '../pages/ResetPasswordPage'
import { portalOrigin } from './hosts'
import { DocsListPage } from './DocsListPage'
import { DocsEditorPage } from './DocsEditorPage'
import { PublicDocPage } from './PublicDocPage'
import './docs.css'

function DocsLoading() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-ctrl-bg gap-4">
      <img src="/ctrl_logo_bez_pozadi.png" alt="CTRL" className="h-20 w-auto" />
      <div className="font-mono text-[11px] tracking-[3px] text-ctrl-text2 uppercase animate-pulse-slow">Načítám...</div>
    </div>
  )
}

function EditorRoute({ userId }) {
  const { id } = useParams()
  return <DocsEditorPage key={id} userId={userId} />
}

function DocsSession({ session }) {
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    Promise.all([
      supabase.from('profiles').select('onboarding_completed_at, name').eq('id', session.user.id).maybeSingle(),
      supabase.from('account_emails').select('email_verified_at').eq('user_id', session.user.id).maybeSingle(),
    ]).then(([profileResult, emailResult]) => {
      if (cancelled) return
      const data = profileResult.data
      if (profileResult.error || !data) {
        setError('Profil se nepodařilo načíst.')
        setLoading(false)
        return
      }
      const emailVerifiedAt = emailResult.error ? null : emailResult.data?.email_verified_at ?? null
      if (!emailVerifiedAt || !data.onboarding_completed_at) {
        window.location.assign(portalOrigin())
        return
      }
      setProfile({ ...data, email_verified_at: emailVerifiedAt })
      setLoading(false)
    })
    return () => { cancelled = true }
  }, [session.user.id])

  async function logout() {
    await supabase.auth.signOut()
  }

  if (loading) return <DocsLoading />

  if (error || !profile) {
    return (
      <div className="min-h-screen bg-ctrl-bg text-ctrl-text flex items-center justify-center p-6">
        <div className="max-w-md text-center">
          <p className="mb-4">{error || 'Profil se nepodařilo načíst.'}</p>
          <a href={portalOrigin()} className="font-mono text-[10px] tracking-[2px] uppercase text-ctrl-accent">Zpět do portálu</a>
        </div>
      </div>
    )
  }

  return (
    <div className="docs-print-root min-h-screen bg-ctrl-bg text-ctrl-text">
      <header className="docs-no-print sticky top-0 z-20 h-[54px] bg-ctrl-panel border-b border-ctrl-border flex items-center gap-3 px-4 sm:px-6">
        <a
          href={portalOrigin()}
          className="flex items-center gap-2 shrink-0 text-ctrl-text2 hover:text-ctrl-text"
          title="Zpět do portálu"
          aria-label="Zpět do portálu"
        >
          <img src="/ctrl_logo_bez_pozadi.png" alt="" className="h-8 w-auto" />
          <span className="font-mono text-[10px] tracking-[2px] uppercase">Portál</span>
        </a>
        <span className="font-mono text-[10px] tracking-[3px] uppercase text-ctrl-text2">Dokumenty</span>
        <span className="ml-auto truncate text-sm max-w-[40vw]">{profile.name}</span>
        <button
          type="button"
          onClick={logout}
          className="shrink-0 font-mono text-[10px] tracking-[2px] uppercase text-ctrl-text2 hover:text-ctrl-danger"
        >
          Odhlásit
        </button>
      </header>
      <Routes>
        <Route path="/" element={<DocsListPage userId={session.user.id} />} />
        <Route path="/d/:id" element={<EditorRoute userId={session.user.id} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </div>
  )
}

function DocsGate() {
  const location = useLocation()
  const navigate = useNavigate()
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [recovery, setRecovery] = useState(() => isPasswordRecoveryPending())

  useEffect(() => {
    let cancelled = false
    supabase.auth.getSession().then(({ data: { session: next } }) => {
      if (cancelled) return
      setSession(next)
      setAuthLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(next)
      setAuthLoading(false)
    })
    return () => {
      cancelled = true
      subscription.unsubscribe()
    }
  }, [])

  const onReset = location.pathname === '/obnovit-heslo'
  if (onReset || recovery) {
    return (
      <ResetPasswordPage
        onDone={() => {
          clearPasswordRecovery()
          setRecovery(false)
          navigate('/', { replace: true })
        }}
      />
    )
  }

  if (/^\/s\/[^/]+$/.test(location.pathname)) {
    return (
      <Routes>
        <Route path="/s/:token" element={<PublicDocPage />} />
      </Routes>
    )
  }

  if (authLoading) return <DocsLoading />
  if (!session) return <LoginPage />
  return <DocsSession session={session} />
}

export function DocsApp() {
  return (
    <BrowserRouter>
      <DocsGate />
    </BrowserRouter>
  )
}
