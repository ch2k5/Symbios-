import * as Location from 'expo-location'
import { useCallback, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import MapView, { PROVIDER_GOOGLE, type Region } from 'react-native-maps'

import { colors, font, radius, space, type as typeScale } from '../theme'

/**
 * Pick a point by moving the map under a fixed pin — the way Google Maps does
 * it. Dragging a marker is fiddly with a thumb over the very point you are
 * trying to see; panning keeps the target under your eye and never under your
 * finger.
 *
 * Native only: react-native-maps has no web build, so MapPicker.web.tsx stands
 * in for the browser.
 */

export type Point = { latitude: number; longitude: number }

export type MapPickerProps = {
  value: Point
  onChange: (point: Point) => void
  /** Called with a human address when the map settles, if one can be found. */
  onAddress?: (address: string | null) => void
}

// Algiers, as an opening view when we have nothing better.
export const DEFAULT_POINT: Point = { latitude: 36.7538, longitude: 3.0588 }
const SPAN = { latitudeDelta: 0.012, longitudeDelta: 0.012 }

export function MapPicker({ value, onChange, onAddress }: MapPickerProps) {
  const map = useRef<MapView>(null)
  const [locating, setLocating] = useState(false)
  const [moving, setMoving] = useState(false)

  const settled = useCallback(
    async (region: Region) => {
      setMoving(false)
      const point = {
        latitude: region.latitude,
        longitude: region.longitude,
      }
      onChange(point)

      if (!onAddress) return
      try {
        const [place] = await Location.reverseGeocodeAsync(point)
        if (!place) return onAddress(null)
        const line = [place.streetNumber, place.street, place.city, place.region]
          .filter(Boolean)
          .join(', ')
        onAddress(line || null)
      } catch {
        // Reverse geocoding is a convenience; the owner can type the address.
        onAddress(null)
      }
    },
    [onChange, onAddress],
  )

  async function goToMe() {
    setLocating(true)
    try {
      const { granted } = await Location.requestForegroundPermissionsAsync()
      if (!granted) return
      const position = await Location.getCurrentPositionAsync({})
      map.current?.animateToRegion(
        {
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          ...SPAN,
        },
        500,
      )
    } catch {
      // Keep the map where it is; the owner can still pan to the site.
    } finally {
      setLocating(false)
    }
  }

  return (
    <View style={styles.wrap}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        provider={PROVIDER_GOOGLE}
        initialRegion={{ ...value, ...SPAN }}
        onRegionChange={() => setMoving(true)}
        onRegionChangeComplete={settled}
        showsUserLocation
        showsMyLocationButton={false}
        toolbarEnabled={false}
      />

      {/* The pin sits over the map's centre and never moves. Offset by half
          its height so the point of the pin marks the spot, not its middle. */}
      <View pointerEvents="none" style={styles.pinWrap}>
        <View style={[styles.pin, moving && styles.pinLifted]} />
        <View style={styles.pinStem} />
        <View style={styles.pinShadow} />
      </View>

      <Pressable
        onPress={goToMe}
        style={styles.locate}
        accessibilityRole="button"
        accessibilityLabel="Centre on my location"
      >
        {locating ? (
          <ActivityIndicator color={colors.foreground} />
        ) : (
          <Text style={styles.locateIcon}>◎</Text>
        )}
      </Pressable>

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
  pinWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pin: {
    width: PIN,
    height: PIN,
    borderRadius: PIN / 2,
    backgroundColor: colors.foreground,
    borderWidth: 3,
    borderColor: colors.paint,
    marginBottom: 22,
  },
  pinLifted: { marginBottom: 30 },
  pinStem: {
    position: 'absolute',
    width: 2,
    height: 14,
    backgroundColor: colors.foreground,
    marginTop: 14,
  },
  pinShadow: {
    position: 'absolute',
    width: 8,
    height: 3,
    borderRadius: 4,
    backgroundColor: 'rgba(13,14,17,0.35)',
    marginTop: 28,
  },
  locate: {
    position: 'absolute',
    right: space.sm,
    bottom: space.sm,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paint,
    borderWidth: 2,
    borderColor: colors.foreground,
  },
  locateIcon: { fontSize: 22, color: colors.foreground },
  readout: {
    position: 'absolute',
    left: space.sm,
    bottom: space.sm,
    paddingHorizontal: space.sm,
    paddingVertical: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.foreground,
  },
  readoutText: {
    color: colors.onInk,
    fontFamily: font.medium,
    fontSize: typeScale.small.fontSize,
  },
})
