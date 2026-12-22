/**
 * Where the collector is.
 *
 * The board is built around distance, so a position is not optional: without
 * one there is nothing sensible to show, and the screen says so rather than
 * quietly listing everything or pretending the collector is in the city
 * centre.
 */

import * as Location from 'expo-location'
import { useCallback, useEffect, useRef, useState } from 'react'

import type { Where } from './useLiveBoard'

export type WhereState = {
  where: Where | null
  /** Null while fine, otherwise something to show the collector. */
  problem: string | null
  loading: boolean
  retry: () => void
}

//: Re-reading the position constantly drains a phone; the board only needs to
//: know roughly where the van is, and the distance column is a guide, not a
//: navigation aid.
const WATCH = {
  accuracy: Location.Accuracy.Balanced,
  timeInterval: 15000,
  distanceInterval: 50,
}

export function useWhere(active: boolean): WhereState {
  const [where, setWhere] = useState<Where | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const subscription = useRef<Location.LocationSubscription | null>(null)

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  useEffect(() => {
    if (!active) return
    let cancelled = false

    const start = async () => {
      setLoading(true)
      try {
        const { status } = await Location.requestForegroundPermissionsAsync()
        if (cancelled) return

        if (status !== 'granted') {
          setProblem(
            'Qatra needs your location to show collections near you and to ' +
              'draw the way there. Allow it in Settings, then try again.',
          )
          setLoading(false)
          return
        }

        const first = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        })
        if (cancelled) return

        setWhere({ lat: first.coords.latitude, lng: first.coords.longitude })
        setProblem(null)
        setLoading(false)

        subscription.current = await Location.watchPositionAsync(WATCH, (next) => {
          setWhere({ lat: next.coords.latitude, lng: next.coords.longitude })
        })
      } catch {
        if (cancelled) return
        setProblem('Could not read your location. Check that location is on.')
        setLoading(false)
      }
    }

    start()

    return () => {
      cancelled = true
      subscription.current?.remove()
      subscription.current = null
    }
  }, [active, attempt])

  return { where, problem, loading, retry }
}
