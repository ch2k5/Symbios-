import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, getToken, setToken, whenSignedOut } from './api'
import { useI18n } from './i18n'
import type { Config, User } from './types'

const USER = 'oilflow.user'
type Session = {
  user: User | null
  config: Config | null
  enter: (result: { token: string; user: User }) => void
  update: (changes: Partial<User>) => void
  leave: () => Promise<void>
}
const Context = createContext<Session | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const { lang } = useI18n()
  const [config, setConfig] = useState<Config | null>(null)
  // The last user is kept so that a collector can reopen the app without a connection.
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem(USER)
    return saved && getToken() ? JSON.parse(saved) : null
  })

  const store = useCallback((next: User | null) => {
    if (next) localStorage.setItem(USER, JSON.stringify(next))
    else localStorage.removeItem(USER)
    setUser(next)
  }, [])

  const forget = useCallback(() => {
    setToken(null)
    store(null)
    client.clear()
  }, [client, store])

  useEffect(() => {
    whenSignedOut(forget)
    let stop = false
    const load = () =>
      api<Config>('config')
        .then((c) => !stop && setConfig(c))
        .catch(() => !stop && setTimeout(load, 4000))
    load()
    return () => {
      stop = true
    }
  }, [forget])

  // The server keeps the language for messages sent later.
  useEffect(() => {
    if (user && user.language !== lang)
      api<User>('me', 'PATCH', { language: lang })
        .then(store)
        .catch(() => {})
  }, [lang, user, store])

  const value = useMemo<Session>(
    () => ({
      user,
      config,
      enter: (result) => {
        client.clear()
        setToken(result.token)
        store(result.user)
      },
      update: (changes) => user && store({ ...user, ...changes }),
      leave: async () => {
        await api('auth/sign-out', 'POST').catch(() => {})
        forget()
      },
    }),
    [user, config, client, store, forget],
  )
  return <Context value={value}>{children}</Context>
}

export function useSession() {
  const value = useContext(Context)
  if (!value) throw new Error('SessionProvider is missing')
  return value
}
