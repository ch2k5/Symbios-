import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'

const KEY = 'qatra.admin_token'

/**
 * The console's access, such as it is.
 *
 * Government sign-in is email + password on the web (A-10) and is not built.
 * Until it is, the API is guarded by a shared admin token, which this keeps in
 * sessionStorage — so it is gone when the tab closes and is never baked into
 * the bundle. Replace this whole file when real sign-in arrives.
 */
type SessionState = {
  token: string | null
  signIn: (token: string) => void
  signOut: () => void
}

const SessionContext = createContext<SessionState | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(KEY)
    } catch {
      return null
    }
  })

  const signIn = useCallback((value: string) => {
    try {
      sessionStorage.setItem(KEY, value)
    } catch {
      /* private mode */
    }
    setToken(value)
  }, [])

  const signOut = useCallback(() => {
    try {
      sessionStorage.removeItem(KEY)
    } catch {
      /* private mode */
    }
    setToken(null)
  }, [])

  const value = useMemo(() => ({ token, signIn, signOut }), [token, signIn, signOut])

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionState {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>')
  return ctx
}

/** Token present, so calls can assume it. */
export function useToken(): string {
  const { token } = useSession()
  if (!token) throw new Error('No admin token')
  return token
}
