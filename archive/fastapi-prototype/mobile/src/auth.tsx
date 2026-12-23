import {
  createContext,
  useRef,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

import { ApiError, api, type Account, type SessionResponse } from './api'
import { navState } from './navState'
import { onNotification, registerForPush, unregisterPush } from './push'
import { tokenStore } from './storage'

const TOKEN_KEY = 'qatra.access_token'

/** How often the under-review screen re-checks when push is unavailable. */
const POLL_MS = 15_000

type AuthState = {
  loading: boolean
  token: string | null
  account: Account | null
  signIn: (session: SessionResponse) => Promise<void>
  signOut: () => Promise<void>
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [token, setToken] = useState<string | null>(null)
  const [account, setAccount] = useState<Account | null>(null)
  const pushToken = useRef<string | null>(null)

  const clear = useCallback(async () => {
    const current = await tokenStore.get(TOKEN_KEY)
    if (current) await unregisterPush(current, pushToken.current)
    pushToken.current = null
    // The saved screen belongs to that session, not to the next one.
    await navState.clear()
    await tokenStore.remove(TOKEN_KEY)
    setToken(null)
    setAccount(null)
  }, [])

  // M-01 splash: restore the session, then send the user to the right place.
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const stored = await tokenStore.get(TOKEN_KEY)
        if (!stored) return
        if (!cancelled) setToken(stored)
        const me = await api.me(stored)
        if (!cancelled) setAccount(me)
      } catch (e) {
        // 401 means the token is dead; anything else (offline) keeps it so the
        // app can retry later rather than forcing a new sign-in.
        if (e instanceof ApiError && e.status === 401) await clear()
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [clear])

  const signIn = useCallback(async (session: SessionResponse) => {
    await tokenStore.set(TOKEN_KEY, session.access_token)
    setToken(session.access_token)
    setAccount(session.account)
  }, [])

  const refresh = useCallback(async () => {
    if (!token) return
    try {
      setAccount(await api.me(token))
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) await clear()
      else throw e
    }
  }, [token, clear])

  // Register this installation for push once there is a session.
  useEffect(() => {
    if (!token) return
    let cancelled = false
    void (async () => {
      const registered = await registerForPush(token)
      if (!cancelled) pushToken.current = registered
    })()
    return () => {
      cancelled = true
    }
  }, [token])

  // A decision push should update the screen, not just show a banner.
  useEffect(() => {
    if (!token) return
    return onNotification((data) => {
      if (data?.type === 'account_decision') void refresh()
    })
  }, [token, refresh])

  // Fallback for everything push cannot reach: Expo Go, simulators, web, a
  // refused permission, a dropped notification. Only while the account is
  // still waiting, so an active session is not polling for nothing.
  useEffect(() => {
    if (!token || !account || account.is_active) return
    if (account.review_status === 'rejected') return
    const id = setInterval(() => void refresh(), POLL_MS)
    return () => clearInterval(id)
  }, [token, account, refresh])

  const value = useMemo(
    () => ({ loading, token, account, signIn, signOut: clear, refresh }),
    [loading, token, account, signIn, clear, refresh],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
