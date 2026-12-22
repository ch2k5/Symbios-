import type { Day, StopStatus, Waste } from '../lib/types'

/** One record waiting on the phone. Its id makes sending it twice harmless (NFR-08). */
export type Entry = {
  id: string
  path: string
  body: Record<string, unknown>
  at: string
  /** What the record changes on screen before the server answers. */
  effect:
    | { kind: 'start'; route: number }
    | { kind: 'heading'; stop: number }
    | { kind: 'collected'; stop: number; litres: number; waste: Waste; site: string }
    | { kind: 'missed'; stop: number; site: string; reason: string }
    | { kind: 'delivered'; litres: number; partial: boolean }
  /** Set when the server refused the record. */
  problem?: { code: string; params: Record<string, unknown> }
}

export const queueKey = (user: number) => `oilflow.outbox.${user}`
export const dayKey = (user: number) => `oilflow.day.${user}`
export const countKey = (user: number) => `oilflow.count.${user}`

export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '') as T
  } catch {
    return fallback
  }
}

/** Shows waiting records on top of the last data received. */
export function apply(day: Day, queue: Entry[]): Day {
  return queue.filter((e) => !e.problem).reduce(applyOne, day)
}

function mark(day: Day, stop: number, status: StopStatus, extra = {}): Day {
  if (!day.route) return day
  const stops = day.route.stops.map((s) => (s.id === stop ? { ...s, status, ...extra } : s))
  return {
    ...day,
    route: {
      ...day.route,
      stops,
      stops_collected: stops.filter((s) => s.status === 'collected').length,
      stops_missed: stops.filter((s) => s.status === 'missed').length,
    },
  }
}

function applyOne(day: Day, entry: Entry): Day {
  const e = entry.effect
  switch (e.kind) {
    case 'start':
      return day.route?.id === e.route ? { ...day, route: { ...day.route, status: 'in_progress' } } : day
    case 'heading':
      return mark(day, e.stop, 'on_the_way')
    case 'missed':
      return mark(day, e.stop, 'missed', { missed_reason: e.reason })
    case 'collected': {
      const next = mark(day, e.stop, 'collected')
      const item = {
        id: -e.stop, // no server record yet, so it cannot be corrected yet
        reference: '',
        site: e.site,
        litres: e.litres,
        recorded: e.litres,
        waste_type: e.waste,
        event_at: entry.at,
        route_id: day.route?.id ?? 0,
      }
      return { ...next, load: [...day.load, item], loaded: day.loaded + e.litres }
    }
    case 'delivered': {
      const share = e.partial ? 1 - e.litres / day.loaded : 0
      return {
        ...day,
        loaded: day.loaded * share,
        load: share ? day.load.map((x) => ({ ...x, litres: x.litres * share })) : [],
      }
    }
  }
}
