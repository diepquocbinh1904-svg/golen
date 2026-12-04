import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../integrations/supabase'
import { requestPersistentStorage } from '../data/localDb'
import { LOCAL_USER_ID, setCurrentUserId } from '../data/repository'
import { adoptLocalData, clearLocalData, startSyncEngine, syncNow } from '../data/sync'

/**
 * - loading:    restoring session
 * - signed_in:  cloud account, data syncs between devices
 * - local:      no account (cloud not configured, or user chose "use on this device")
 * - signed_out: cloud configured, needs login
 */
export type AuthStatus = 'loading' | 'signed_in' | 'local' | 'signed_out'

interface AuthContextValue {
  status: AuthStatus
  user: User | null
  cloudAvailable: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (email: string, password: string) => Promise<string | null>
  continueLocally: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const LOCAL_CHOICE_KEY = 'gt.useLocalOnly'

function authErrorVi(message: string): string {
  if (/Invalid login credentials/i.test(message)) return 'Email hoặc mật khẩu không đúng.'
  if (/Email not confirmed/i.test(message)) return 'Email chưa được xác nhận. Kiểm tra hộp thư của bạn.'
  if (/already registered/i.test(message)) return 'Email này đã có tài khoản. Hãy đăng nhập.'
  if (/Password should be/i.test(message)) return 'Mật khẩu cần ít nhất 8 ký tự.'
  if (/fetch|network/i.test(message)) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'
  return message
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<User | null>(null)

  const applyUser = useCallback(async (u: User | null) => {
    if (u) {
      await adoptLocalData(u.id)
      setCurrentUserId(u.id)
      localStorage.removeItem(LOCAL_CHOICE_KEY)
      setUser(u)
      setStatus('signed_in')
      void syncNow()
    } else {
      setCurrentUserId(LOCAL_USER_ID)
      setUser(null)
      setStatus(!supabase || localStorage.getItem(LOCAL_CHOICE_KEY) ? 'local' : 'signed_out')
    }
  }, [])

  useEffect(() => {
    void requestPersistentStorage()
    startSyncEngine()
    if (!supabase) {
      void applyUser(null)
      return
    }
    // getSession reads the stored session — works offline
    void supabase.auth.getSession().then(({ data }) => applyUser(data.session?.user ?? null))
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void applyUser(session?.user ?? null)
    })
    return () => sub.subscription.unsubscribe()
  }, [applyUser])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      cloudAvailable: supabase !== null,
      async signIn(email, password) {
        if (!supabase) return 'Chưa cấu hình Supabase.'
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        return error ? authErrorVi(error.message) : null
      },
      async signUp(email, password) {
        if (!supabase) return 'Chưa cấu hình Supabase.'
        const { data, error } = await supabase.auth.signUp({ email, password })
        if (error) return authErrorVi(error.message)
        if (!data.session) return 'CHECK_EMAIL'
        return null
      },
      continueLocally() {
        localStorage.setItem(LOCAL_CHOICE_KEY, '1')
        setStatus('local')
      },
      async signOut() {
        if (supabase) await supabase.auth.signOut()
        await clearLocalData()
        localStorage.removeItem(LOCAL_CHOICE_KEY)
        await applyUser(null)
      },
    }),
    [status, user, applyUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
