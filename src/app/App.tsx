import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from '../components/layout/AppShell'
import { AppBackground } from '../components/layout/AppBackground'
import { ToastProvider } from '../components/ui/Toast'
import { DashboardPage } from '../pages/DashboardPage'
import { LoginPage } from '../pages/LoginPage'
import { AuthProvider } from './auth'
import { useAuth } from './authContext'

// Dashboard + login load up front (first screen); the rest are split into their own chunks.
const ProgressPage = lazy(() => import('../pages/ProgressPage').then((m) => ({ default: m.ProgressPage })))
const SettingsPage = lazy(() => import('../pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))
const WorkoutPage = lazy(() => import('../pages/WorkoutPage').then((m) => ({ default: m.WorkoutPage })))
const NutritionPage = lazy(() => import('../pages/NutritionPage').then((m) => ({ default: m.NutritionPage })))
const CalendarPage = lazy(() => import('../pages/CalendarPage').then((m) => ({ default: m.CalendarPage })))
const AiCoachPage = lazy(() => import('../pages/AiCoachPage').then((m) => ({ default: m.AiCoachPage })))

function PageFallback() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Đang tải">
      <div className="surface h-32 animate-pulse rounded-3xl" />
      <div className="surface h-48 animate-pulse rounded-3xl" />
    </div>
  )
}

const page = (el: ReactNode) => <Suspense fallback={<PageFallback />}>{el}</Suspense>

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
        <Route path="workout" element={page(<WorkoutPage />)} />
        <Route path="nutrition" element={page(<NutritionPage />)} />
        <Route path="progress" element={page(<ProgressPage />)} />
        <Route path="calendar" element={page(<CalendarPage />)} />
        <Route path="ai" element={page(<AiCoachPage />)} />
        <Route path="settings" element={page(<SettingsPage />)} />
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
