import { useEffect, useRef, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { colors, font, radius, space, type as typeScale } from '../theme'
import type { MapPickerProps, Point } from './MapPicker'

export type { MapPickerProps, Point }
export const DEFAULT_POINT: Point = { latitude: 36.7538, longitude: 3.0588 }

/**
 * The browser stand-in for MapPicker.
 *
 * react-native-maps is Android and iOS only — it has no web build at all — so
 * Metro picks this file up for web. It behaves the same way: the map pans
 * under a fixed centre pin and reports the centre. It draws an OpenStreetMap
 * through Leaflet, loaded from a CDN on first use, which keeps the phone
 * bundle free of a map library it will never run.
 *
 * This exists so the sign-up and site flows can be exercised in a browser
 * during development. The phone uses the real MapPicker.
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

export function MapPicker({ value, onChange, onAddress }: MapPickerProps) {
  const host = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<any>(null)
  const [failed, setFailed] = useState(false)
  // Held in a ref so the map is built once, yet always calls back into the
  // newest props. Written in an effect, never during render.
  const latest = useRef({ onChange, onAddress })
  useEffect(() => {
    latest.current = { onChange, onAddress }
  }, [onChange, onAddress])

  useEffect(() => {
    let cancelled = false
    let observer: ResizeObserver | null = null

    loadLeaflet()
      .then((L) => {
        if (cancelled || !host.current || mapRef.current) return

        const map = L.map(host.current, {
          center: [value.latitude, value.longitude],
          zoom: 15,
          zoomControl: true,
          attributionControl: true,
        })
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '© OpenStreetMap',
        }).addTo(map)

        map.on('moveend', () => {
          const c = map.getCenter()
          latest.current.onChange({ latitude: c.lat, longitude: c.lng })
          // No reverse geocoding on web: that would mean a third-party
          // lookup service. The owner types the address here.
          latest.current.onAddress?.(null)
        })

        mapRef.current = map

        // The plate around the map settles after it is created, and Leaflet
        // only paints tiles for the size it believes it has.
        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(() => mapRef.current?.invalidateSize?.())
          observer.observe(host.current)
        }
      })
      .catch(() => !cancelled && setFailed(true))

    return () => {
      cancelled = true
      observer?.disconnect()
      observer = null
      mapRef.current?.remove?.()
      mapRef.current = null
    }
    // Mount once; the map keeps its own position from then on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (failed) {
    return (
      <View style={[styles.wrap, styles.failed]}>
        <Text style={styles.failedText}>
          The map could not be loaded in this browser. Use the phone app to pick
          a site, or enter the coordinates by hand.
        </Text>
      </View>
    )
  }

  return (
    <View style={styles.wrap}>
      {/* react-native-web renders this View as a div; Leaflet needs a real
          DOM node with a size, which the absolute fill gives it. */}
      <View
        // @ts-expect-error -- ref to the underlying div, web only
        ref={host}
        style={StyleSheet.absoluteFill}
      />
      <View pointerEvents="none" style={styles.pinWrap}>
        <View style={styles.pin} />
      </View>
      <View pointerEvents="none" style={styles.readout}>
        <Text style={styles.readoutText}>
          {value.latitude.toFixed(5)}, {value.longitude.toFixed(5)}
        </Text>
      </View>
    </View>
  )
}

const PIN = 18

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    minHeight: 200,
    overflow: 'hidden',
    backgroundColor: colors.raised,
  },
  failed: { alignItems: 'center', justifyContent: 'center', padding: space.md },
  failedText: {
    ...typeScale.small,
    color: colors.inkMuted,
    textAlign: 'center',
  },
  pinWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 500,
  },
  pin: {
    width: PIN,
    height: PIN,
    borderRadius: PIN / 2,
    backgroundColor: colors.foreground,
    borderWidth: 3,
    borderColor: colors.paint,
  },
  readout: {
    position: 'absolute',
    left: space.sm,
    bottom: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.foreground,
    zIndex: 500,
  },
  readoutText: {
    color: colors.onInk,
    fontFamily: font.medium,
    fontSize: typeScale.small.fontSize,
  },
})
