import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { clearPasswordRecovery, isPasswordRecoveryPending, supabase } from '../supabase'
import { LoginPage } from '../pages/LoginPage'
import { ResetPasswordPage } from '../pages/ResetPasswordPage'
import { portalOrigin } from './hosts'
import { DocMark } from './DocMark'
import { DocsListPage } from './DocsListPage'
import { DocsEditorPage } from './DocsEditorPage'
import { PublicDocPage } from './PublicDocPage'
import './docs.css'

function DocsLoading() {
  return (
    <div className="gdocs-app flex flex-col items-center justify-center gap-4">
      <DocMark brand />
      <div className="text-sm text-[#5f6368]">Načítám…</div>
    </div>
  )
}

function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return parts.slice(0, 2).map(part => part[0]).join('').toUpperCase()
}

function EditorRoute({ userId, initials, userName }) {
  const { id } = useParams()
  return <DocsEditorPage key={id} userId={userId} initials={initials} userName={userName} />
}

function DocsSession({ session }) {
  const location = useLocation()
  const [query, setQuery] = useState('')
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
      <div className="gdocs-app flex items-center justify-center p-6">
        <div className="max-w-md text-center">
          <p className="mb-4">{error || 'Profil se nepodařilo načíst.'}</p>
          <a href={portalOrigin()} className="text-sm text-[#1a73e8]">Zpět do portálu</a>
        </div>
      </div>
    )
  }

  const inEditor = location.pathname.startsWith('/d/')

  return (
    <div className="docs-print-root gdocs-app">
      {!inEditor && (
        <header className="docs-no-print gdocs-topbar">
          <div className="gdocs-brand">
            <DocMark brand />
            Docs
          </div>
          <input
            className="gdocs-search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            placeholder="Hledat v dokumentech"
            aria-label="Hledat v dokumentech"
          />
          <button type="button" className="gdocs-user" onClick={logout} title="Odhlásit">
            <span className="truncate max-w-[160px]">{profile.name}</span>
            <span className="gdocs-avatar" aria-hidden>{initials(profile.name)}</span>
          </button>
        </header>
      )}
      <Routes>
        <Route path="/" element={<DocsListPage userId={session.user.id} query={query} />} />
        <Route path="/d/:id" element={<EditorRoute userId={session.user.id} initials={initials(profile.name)} userName={profile.name} />} />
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
  useEffect(() => {
    document.body.classList.add('docs-plain')
    return () => document.body.classList.remove('docs-plain')
  }, [])

  return (
    <BrowserRouter>
      <DocsGate />
    </BrowserRouter>
  )
}
