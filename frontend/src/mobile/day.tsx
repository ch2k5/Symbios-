import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError, OfflineError, api } from '../lib/api'
import type { Day, User } from '../lib/types'
import { apply, countKey, dayKey, queueKey, read, type Entry } from './outbox'

type Context = {
  day: Day | null
  queue: Entry[]
  online: boolean
  error: unknown
  lastSync: string | null
  /** Resolves to "sent" or "saved". Throws when the server refuses the record. */
  record: (path: string, body: Record<string, unknown>, effect: Entry['effect']) => Promise<'sent' | 'saved'>
  /** For actions that need the server at once, such as a correction. */
  direct: (path: string, body: Record<string, unknown>) => Promise<void>
  sync: () => Promise<void>
  discard: (id: string) => void
}
const DayContext = createContext<Context | null>(null)
export function useDay() {
  const value = useContext(DayContext)
  if (!value) throw new Error('DayProvider is missing')
  return value
}

/** The collector's route and records. Works from the phone's memory when offline (FR-TSK-07). */
export function DayProvider({ user, children }: { user: User; children: ReactNode }) {
  const [saved, setSaved] = useState(() => read<{ day: Day; at: string } | null>(dayKey(user.id), null))
  const [queue, setQueue] = useState<Entry[]>(() => read(queueKey(user.id), []))
  const [online, setOnline] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const queueRef = useRef(queue)
  const running = useRef<Promise<void> | null>(null)

  const storeQueue = useCallback(
    (next: Entry[]) => {
      // Storage comes first: if it fails, the caller learns that nothing was saved.
      localStorage.setItem(queueKey(user.id), JSON.stringify(next))
      localStorage.setItem(countKey(user.id), String(next.length))
      queueRef.current = next
      setQueue(next)
    },
    [user.id],
  )
  const storeDay = useCallback(
    (day: Day) => {
      const next = { day, at: new Date().toISOString() }
      setSaved(next)
      setOnline(true)
      setError(null)
      localStorage.setItem(dayKey(user.id), JSON.stringify(next))
    },
    [user.id],
  )

  const sync = useCallback(() => {
    running.current ??= (async () => {
      try {
        for (;;) {
          const entry = queueRef.current.find((e) => !e.problem)
          if (!entry) break
          try {
            const day = await api<Day>(entry.path, 'POST', entry.body)
            storeQueue(queueRef.current.filter((e) => e.id !== entry.id))
            storeDay(day)
          } catch (e) {
            // The record itself was refused only for these answers. Otherwise it waits and is sent again.
            if (!(e instanceof ApiError) || e.status === 401 || e.status === 429 || e.status >= 500) throw e
            storeQueue(
              queueRef.current.map((x) => (x.id === entry.id ? { ...x, problem: { code: e.code, params: e.params } } : x)),
            )
          }
        }
        storeDay(await api<Day>('collector/today'))
      } catch (e) {
        if (e instanceof OfflineError) setOnline(false)
        setError(e)
      } finally {
        running.current = null
      }
    })()
    return running.current
  }, [storeDay, storeQueue])

  useEffect(() => {
    sync()
    const timer = setInterval(sync, 15000)
    const offline = () => setOnline(false)
    window.addEventListener('online', sync)
    window.addEventListener('offline', offline)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', offline)
    }
  }, [sync])

  const direct = useCallback(
    async (path: string, body: Record<string, unknown>) => storeDay(await api<Day>(path, 'POST', body)),
    [storeDay],
  )

  const record = useCallback<Context['record']>(
    async (path, body, effect) => {
      const id = crypto.randomUUID()
      const at = new Date().toISOString()
      const entry: Entry = { id, path, body: { ...body, client_id: id, event_at: at }, at, effect }
      await running.current
      if (!queueRef.current.some((e) => !e.problem)) {
        try {
          storeDay(await api<Day>(path, 'POST', entry.body))
          return 'sent'
        } catch (e) {
          if (!(e instanceof OfflineError)) throw e
          setOnline(false)
        }
      }
      // Records are sent in the order they were made (09, section 10).
      storeQueue([...queueRef.current, entry])
      return 'saved'
    },
    [storeDay, storeQueue],
  )

  const discard = useCallback((id: string) => storeQueue(queueRef.current.filter((e) => e.id !== id)), [storeQueue])

  const value = useMemo<Context>(
    () => ({
      day: saved ? apply(saved.day, queue) : null,
      queue,
      online,
      error,
      lastSync: saved?.at ?? null,
      record,
      direct,
      sync,
      discard,
    }),
    [saved, queue, online, error, record, direct, sync, discard],
  )
  return <DayContext value={value}>{children}</DayContext>
}
