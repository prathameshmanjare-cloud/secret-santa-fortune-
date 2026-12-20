import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { authApi } from '@/services'
import { onAuthChange, refreshSession, setAccessToken } from '@/services/api'
import type { TokenResponse, User } from '@/types'

interface AuthState {
  user: User | null
  loading: boolean
  signIn: (res: TokenResponse) => void
  signOut: () => Promise<void>
  setUser: (u: User) => void
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const qc = useQueryClient()

  const signIn = useCallback((res: TokenResponse) => { setAccessToken(res.access_token); setUser(res.user) }, [])

  useEffect(() => {
    onAuthChange((res) => { if (res) setUser(res.user); else { setUser(null); qc.clear() } })
    // Restore the session from the httpOnly refresh cookie (no tokens in localStorage).
    refreshSession().then((res) => { if (res) setUser(res.user) }).finally(() => setLoading(false))
  }, [qc])

  const signOut = useCallback(async () => {
    try { await authApi.logout() } catch { /* cookie may already be gone */ }
    setAccessToken(null); setUser(null); qc.clear()
  }, [qc])

  const value = useMemo(() => ({ user, loading, signIn, signOut, setUser }), [user, loading, signIn, signOut])
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth outside AuthProvider')
  return c
}
