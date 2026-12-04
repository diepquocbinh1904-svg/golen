import { createContext, useContext } from 'react'
import type { User } from '@supabase/supabase-js'

/**
 * - loading:    restoring session
 * - signed_in:  cloud account, data syncs between devices
 * - local:      no account (cloud not configured, or user chose "use on this device")
 * - signed_out: cloud configured, needs login
 */
export type AuthStatus = 'loading' | 'signed_in' | 'local' | 'signed_out'

export interface AuthContextValue {
  status: AuthStatus
  user: User | null
  cloudAvailable: boolean
  signIn: (email: string, password: string) => Promise<string | null>
  signUp: (email: string, password: string) => Promise<string | null>
  continueLocally: () => void
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
