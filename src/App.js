import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { clearPasswordRecovery, isPasswordRecoveryPending, supabase } from './supabase'
import { AppDataProvider, useAppData } from './context/AppDataContext'
import { AppLayout } from './components/layout/AppLayout'
import { LoginPage } from './pages/LoginPage'
import { MaintenancePage } from './pages/MaintenancePage'
import { DashboardPage } from './pages/DashboardPage'
import { BucketsPage } from './pages/BucketsPage'
import { BucketPage } from './pages/BucketPage'
import { ProfilePage } from './pages/ProfilePage'
import { MyTasksPage } from './pages/MyTasksPage'
import { AdminPage } from './pages/AdminPage'
import { NewsletterSendPage } from './pages/NewsletterSendPage'
import { EmailSetupPage } from './pages/EmailSetupPage'
import { PeoplePage } from './pages/PeoplePage'
import { FirstLoginOnboarding } from './components/FirstLoginOnboarding'
import { canAccessAdminPanel } from './lib/permissions'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { PublicDocumentPage } from './pages/PublicDocumentPage'
import { WorkReportsPage } from './pages/WorkReportsPage'
import { isDocsHost } from './docs/hosts'
import { DocsApp } from './docs/DocsApp'

const MAINTENANCE_MODE = false

function LoadingScreen() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-ctrl-bg gap-4">
      <img src="/ctrl_logo_bez_pozadi.png" alt="CTRL" className="h-20 w-auto" />
      <div className="text-[11px] text-ctrl-text2 animate-pulse-slow">Načítám portál...</div>
    </div>
  )
}

function AdminRoute() {
  const { profile, loading } = useAppData()
  if (loading) return <LoadingScreen />
  if (!canAccessAdminPanel(profile)) return <Navigate to="/" replace />
  return <AdminPage />
}

function NewsletterRoute() {
  const { admin, loading } = useAppData()
  if (loading) return <LoadingScreen />
  if (!admin) return <Navigate to="/" replace />
  return <NewsletterSendPage />
}

function AuthenticatedApp() {
  const { profile, loading } = useAppData()

  if (loading) return <LoadingScreen />
  if (!profile) return <LoginPage />
  if (!profile.email_verified_at) return <EmailSetupPage />
  if (!profile.onboarding_completed_at) return <FirstLoginOnboarding />

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="bunky" element={<BucketsPage />} />
        <Route path="chat" element={<PeoplePage />} />
        <Route path="chat/skupina/:groupId" element={<PeoplePage />} />
        <Route path="chat/:userId" element={<PeoplePage />} />
        <Route path="lide" element={<Navigate to="/chat" replace />} />
        <Route path="lide/*" element={<LegacyChatRedirect />} />
        <Route path="moje-ukoly" element={<MyTasksPage />} />
        <Route path="bunka/:slug" element={<BucketPage />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="reporty" element={<WorkReportsPage />} />
        <Route path="admin" element={<AdminRoute />} />
        <Route path="uzivatele" element={<Navigate to="/admin" replace />} />
        <Route path="newsletter" element={<NewsletterRoute />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

function PortalApp() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [recovery, setRecovery] = useState(() => isPasswordRecoveryPending())

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s)
      setAuthLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      setSession(s)
      setAuthLoading(false)
    })
    return () => subscription.unsubscribe()
  }, [])

  return (
    <BrowserRouter>
      <PortalGate
        session={session}
        authLoading={authLoading}
        recovery={recovery}
        onRecoveryDone={() => {
          clearPasswordRecovery()
          setRecovery(false)
        }}
      />
    </BrowserRouter>
  )
}

function LegacyChatRedirect() {
  const { pathname, search, hash } = useLocation()
  const next = `/chat${pathname.slice('/lide'.length)}`
  return <Navigate to={`${next}${search}${hash}`} replace />
}

function PortalGate({ session, authLoading, recovery, onRecoveryDone }) {
  const navigate = useNavigate()
  const pathname = window.location.pathname
  const onReset = pathname === '/obnovit-heslo'
  const onPublicDoc = pathname.startsWith('/dokument/')

  if (onPublicDoc) {
    return (
      <Routes>
        <Route path="/dokument/:token" element={<PublicDocumentPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    )
  }

  if (onReset || recovery) {
    return (
      <ResetPasswordPage
        onDone={() => {
          onRecoveryDone()
          navigate('/', { replace: true })
        }}
      />
    )
  }
  if (authLoading) return <LoadingScreen />
  if (!session) return <LoginPage />
  return (
    <AppDataProvider session={session}>
      <AuthenticatedApp />
    </AppDataProvider>
  )
}

export default function App() {
  if (MAINTENANCE_MODE) return <MaintenancePage />
  if (isDocsHost()) return <DocsApp />
  return <PortalApp />
}
