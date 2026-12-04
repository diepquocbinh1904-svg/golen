import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell'
import { AppBackground } from '../components/layout/AppBackground'
import { ToastProvider } from '../components/ui/Toast'
import { DashboardPage } from '../pages/DashboardPage'
import { LoginPage } from '../pages/LoginPage'
import { ProgressPage } from '../pages/ProgressPage'
import { SettingsPage } from '../pages/SettingsPage'
import { AiCoachPage, CalendarPage, NutritionPage, WorkoutPage } from '../pages/modules'
import { AuthProvider, useAuth } from './auth'

function Gate() {
  const { status } = useAuth()
  if (status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center">
        <AppBackground />
        <img src="/favicon.svg" alt="Đang tải" className="size-14 animate-pulse rounded-2xl" />
      </div>
    )
  }
  if (status === 'signed_out') return <LoginPage />
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="workout" element={<WorkoutPage />} />
        <Route path="nutrition" element={<NutritionPage />} />
        <Route path="progress" element={<ProgressPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="ai" element={<AiCoachPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Gate />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  )
}
