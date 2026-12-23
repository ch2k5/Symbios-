import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { colors, font, space, type as typeScale } from '../theme'
import type { LatLng, RouteMapProps } from './RouteMap'

export type { LatLng, RouteMapProps }

/**
 * The browser stand-in for RouteMap, as MapPicker.web.tsx is for MapPicker.
 *
 * Same Leaflet and OpenStreetMap as the picker, drawing the route as a
 * polyline with a marker at each end. For development in a browser; the phone
 * uses the real RouteMap.
 */

const LEAFLET_CSS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
const LEAFLET_JS = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'

declare global {
  var L: any
}

function loadLeaflet(): Promise<any> {
  if (globalThis.L) return Promise.resolve(globalThis.L)

  return new Promise((resolve, reject) => {
    if (!document.querySelector(`link[href="${LEAFLET_CSS}"]`)) {
      const css = document.createElement('link')
      css.rel = 'stylesheet'
      css.href = LEAFLET_CSS
      document.head.appendChild(css)
    }

    const existing = document.querySelector(
      `script[src="${LEAFLET_JS}"]`,
    ) as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve(globalThis.L))
      existing.addEventListener('error', reject)
      return
    }

    const script = document.createElement('script')
    script.src = LEAFLET_JS
    script.onload = () => resolve(globalThis.L)
    script.onerror = reject
    document.head.appendChild(script)
  })
}

export function RouteMap({ destination, origin, points, style }: RouteMapProps) {
  const host = useRef<HTMLDivElement | null>(null)
  const map = useRef<any>(null)
  const line = useRef<any>(null)
  const [failed, setFailed] = useState(false)

  // Keep the newest values readable from the effects without re-running them.
  const latest = useRef({ destination, origin, points })
  useEffect(() => {
    latest.current = { destination, origin, points }
  })

  const draw = useCallback((L: any) => {
    const { points: route, origin: from } = latest.current
    if (!map.current || !route || route.length < 2) return

    line.current?.remove()
    line.current = L.polyline(route, {
      color: colors.foreground,
      weight: 5,
      opacity: 0.9,
    }).addTo(map.current)

    if (from) {
      L.circleMarker([from.latitude, from.longitude], {
        radius: 7,
        color: '#FFFFFF',
        fillColor: colors.foreground,
        fillOpacity: 1,
        weight: 3,
      })
        .addTo(map.current)
        .bindTooltip('You')
    }

    map.current.fitBounds(line.current.getBounds(), { padding: [30, 30] })
  }, [])

  useEffect(() => {
    let cancelled = false
    let observer: ResizeObserver | null = null

    loadLeaflet()
      .then((L) => {
        if (cancelled) return
        const element = host.current
        if (!element || map.current) return

        const { destination: to } = latest.current
        map.current = L.map(element, { zoomControl: true }).setView(
          [to.latitude, to.longitude],
          13,
        )
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© OpenStreetMap',
        }).addTo(map.current)

        L.circleMarker([to.latitude, to.longitude], {
          radius: 9,
          color: colors.foreground,
          fillColor: '#8C1D18',
          fillOpacity: 1,
          weight: 3,
        })
          .addTo(map.current)
          .bindTooltip('Collection point')

        draw(L)

        // The screen around the map settles after it is created — a plate
        // laying out, the keyboard closing — and Leaflet only paints tiles
        // for the size it believes it has. Without this it renders a small
        // patch of map in the corner of a bigger grey box.
        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(() => map.current?.invalidateSize())
          observer.observe(element)
        }
      })
      .catch(() => !cancelled && setFailed(true))

    return () => {
      cancelled = true
      observer?.disconnect()
      observer = null
      map.current?.remove()
      map.current = null
    }
    // `draw` is stable, so this still sets the map up exactly once.
  }, [draw])

  // Redraw when a route arrives after the map is already up.
  useEffect(() => {
    if (globalThis.L && map.current) draw(globalThis.L)
  }, [points, draw])

  if (failed) {
    return (
      <View style={[styles.wrap, styles.fallback, style]}>
        <Text style={styles.fallbackText}>
          The map could not be loaded in this browser. The collection point is
          at {destination.latitude.toFixed(5)}, {destination.longitude.toFixed(5)}.
        </Text>
      </View>
    )
  }

  return (
    <View style={[styles.wrap, style]}>
      {/* react-native-web renders this as a div; Leaflet needs a real DOM
          node with a size, which the absolute fill gives it. */}
      <View
        // @ts-expect-error -- ref to the underlying div, web only
        ref={host}
        style={StyleSheet.absoluteFill}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  // The screen that places the map decides its size and shape; a border of
  // its own here would sit inside the caller's rounded corner and show.
  wrap: {
    flex: 1,
    minHeight: 180,
    overflow: 'hidden',
    backgroundColor: colors.raised,
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: space.md,
    backgroundColor: colors.plate,
  },
  fallbackText: {
    ...typeScale.small,
    fontFamily: font.regular,
    color: colors.ink,
    textAlign: 'center',
  },
})
