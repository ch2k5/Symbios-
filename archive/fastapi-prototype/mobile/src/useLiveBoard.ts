/**
 * The collector's live board.
 *
 * Holds one WebSocket to the backend and keeps it open while the screen is.
 * The server sends whole snapshots, so there is no local merging to get wrong:
 * whatever arrives *is* the list.
 *
 * A collector is on a phone, in a van, moving between cells. The connection
 * will drop. It reconnects with a widening delay, and says plainly whether it
 * is live — a stale list shown as if it were live is how someone drives to a
 * job that is already taken.
 */

import { useCallback, useEffect, useRef, useState } from 'react'

import { BASE_URL, type OpenCommission } from './api'

export type BoardFilters = {
  radius_km: number
  min_volume: number | null
  max_volume: number | null
}

export type Where = { lat: number; lng: number }

export type BoardState = {
  items: OpenCommission[]
  /** True once a snapshot has arrived on the current connection. */
  live: boolean
  /** Set when we have given up for the moment and are waiting to retry. */
  problem: string | null
}

const FIRST_RETRY_MS = 1000
const MAX_RETRY_MS = 15000

function socketUrl(token: string): string {
  // Same host and scheme as the API, in websocket form. A browser cannot set
  // headers on the handshake, so the token travels as a query parameter.
  const base = BASE_URL.replace(/^http/, 'ws')
  return `${base}/ws/collector/available?token=${encodeURIComponent(token)}`
}

export function useLiveBoard(
  token: string | null,
  where: Where | null,
  filters: BoardFilters,
): BoardState & { refresh: () => void } {
  const [items, setItems] = useState<OpenCommission[]>([])
  const [live, setLive] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  const socket = useRef<WebSocket | null>(null)
  const retryAt = useRef(FIRST_RETRY_MS)
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const closedByUs = useRef(false)

  // The latest filters, readable from inside the socket callbacks without
  // making them a dependency — changing a filter must not drop the socket.
  const latest = useRef({ where, filters })
  useEffect(() => {
    latest.current = { where, filters }
  }, [where, filters])

  const send = useCallback(() => {
    const ws = socket.current
    const { where: at, filters: f } = latest.current
    if (!ws || ws.readyState !== WebSocket.OPEN || !at) return
    ws.send(
      JSON.stringify({
        lat: at.lat,
        lng: at.lng,
        radius_km: f.radius_km,
        min_volume: f.min_volume,
        max_volume: f.max_volume,
      }),
    )
  }, [])

  // Push new filters down the open socket; the server answers with a snapshot.
  useEffect(() => {
    send()
  }, [send, where, filters])

  useEffect(() => {
    if (!token) return
    closedByUs.current = false

    const connect = () => {
      if (closedByUs.current) return

      let ws: WebSocket
      try {
        ws = new WebSocket(socketUrl(token))
      } catch {
        scheduleRetry()
        return
      }
      socket.current = ws

      ws.onopen = () => {
        retryAt.current = FIRST_RETRY_MS
        setProblem(null)
        send() // the server sends nothing until it knows where we are
      }

      ws.onmessage = (event) => {
        let message: { type?: string; items?: OpenCommission[] }
        try {
          message = JSON.parse(String(event.data))
        } catch {
          return
        }
        if (message.type === 'snapshot' && Array.isArray(message.items)) {
          setItems(message.items)
          setLive(true)
        }
        // "ping" needs no answer; it only proves the line is still there.
      }

      ws.onerror = () => {
        // onclose always follows, and carries the retry.
      }

      ws.onclose = () => {
        socket.current = null
        setLive(false)
        if (!closedByUs.current) scheduleRetry()
      }
    }

    const scheduleRetry = () => {
      if (closedByUs.current) return
      const wait = retryAt.current
      setProblem(`Reconnecting in ${Math.round(wait / 1000)}s…`)
      retryTimer.current = setTimeout(() => {
        retryAt.current = Math.min(wait * 2, MAX_RETRY_MS)
        connect()
      }, wait)
    }

    connect()

    return () => {
      closedByUs.current = true
      if (retryTimer.current) clearTimeout(retryTimer.current)
      socket.current?.close()
      socket.current = null
    }
  }, [token, send])

  /** Drop the line and take a fresh one — what a pull-to-refresh should do. */
  const refresh = useCallback(() => {
    const ws = socket.current
    if (ws && ws.readyState === WebSocket.OPEN) {
      send()
    } else {
      ws?.close()
    }
  }, [send])

  return { items, live, problem, refresh }
}
