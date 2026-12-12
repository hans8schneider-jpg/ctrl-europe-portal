import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { supabase } from './supabase'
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

const MAINTENANCE_MODE = false

function LoadingScreen() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen bg-ctrl-bg gap-4">
      <img src="/ctrl_logo_bez_pozadi.png" alt="CTRL" className="h-20 w-auto" />
      <div className="font-mono text-[11px] tracking-[3px] text-ctrl-text2 uppercase animate-pulse-slow">Načítám portál...</div>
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
        <Route path="lide" element={<PeoplePage />} />
        <Route path="lide/skupina/:groupId" element={<PeoplePage />} />
        <Route path="lide/:userId" element={<PeoplePage />} />
        <Route path="moje-ukoly" element={<MyTasksPage />} />
        <Route path="bunka/:slug" element={<BucketPage />} />
        <Route path="profil" element={<ProfilePage />} />
        <Route path="admin" element={<AdminRoute />} />
        <Route path="newsletter" element={<NewsletterRoute />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

function PortalApp() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s)
      setAuthLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s)
      setAuthLoading(false)
    })
    return () => subscription.unsubscribe()
  }, [])

  if (authLoading) return <LoadingScreen />
  if (!session) return <LoginPage />

  return (
    <BrowserRouter>
      <AppDataProvider session={session}>
        <AuthenticatedApp />
      </AppDataProvider>
    </BrowserRouter>
  )
}

export default function App() {
  if (MAINTENANCE_MODE) return <MaintenancePage />
  return <PortalApp />
}
