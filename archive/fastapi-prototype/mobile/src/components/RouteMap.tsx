import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import MapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps'

import { colors } from '../theme'

/**
 * The way there.
 *
 * Shows a site, optionally the collector, and the line between them once a
 * route has been fetched. With a route it frames the whole line; without one
 * it just centres the site, so the screen is useful the moment it opens
 * rather than after a round trip.
 *
 * Native only — RouteMap.web.tsx stands in for the browser.
 */

export type LatLng = { latitude: number; longitude: number }

export type RouteMapProps = {
  destination: LatLng
  origin?: LatLng | null
  /** [[latitude, longitude], ...] as the API returns it. */
  points?: [number, number][] | null
  style?: object
}

const CLOSE_SPAN = { latitudeDelta: 0.02, longitudeDelta: 0.02 }
const EDGE = { top: 60, right: 40, bottom: 60, left: 40 }

export function RouteMap({ destination, origin, points, style }: RouteMapProps) {
  const map = useRef<MapView>(null)

  const line = points?.map(([latitude, longitude]) => ({ latitude, longitude })) ?? []

  useEffect(() => {
    if (!map.current) return
    if (line.length > 1) {
      map.current.fitToCoordinates(line, { edgePadding: EDGE, animated: true })
    } else {
      map.current.animateToRegion({ ...destination, ...CLOSE_SPAN }, 300)
    }
    // Re-frame when the shape of the route changes, not on every re-render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, destination.latitude, destination.longitude])

  return (
    <View style={[styles.wrap, style]}>
      <MapView
        ref={map}
        provider={PROVIDER_GOOGLE}
        style={styles.map}
        initialRegion={{ ...destination, ...CLOSE_SPAN }}
        showsUserLocation={!!origin}
        showsMyLocationButton={false}
        toolbarEnabled={false}
      >
        {line.length > 1 && (
          <Polyline
            coordinates={line}
            strokeWidth={5}
            strokeColor={colors.foreground}
          />
        )}
        <Marker coordinate={destination} title="Collection point" pinColor="#8C1D18" />
      </MapView>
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
  map: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
})
