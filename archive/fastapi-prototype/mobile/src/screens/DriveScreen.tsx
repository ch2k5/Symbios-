import { useFocusEffect } from '@react-navigation/native'
import { Navigation as NavIcon } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { Linking, Platform, StyleSheet, Text, View } from 'react-native'

import { ApiError, api, type DrivingRoute, type OpenCommission } from '../api'
import { useAuth } from '../auth'
import { RouteMap } from '../components/RouteMap'
import {
  Button,
  Facts,
  Loading,
  Notice,
  Plate,
  Screen,
} from '../components/ui'
import type { AppScreenProps } from '../navigation'
import { colors, radius, space, type } from '../theme'
import { useWhere } from '../useWhere'
import { formatVolume } from './AvailableWorkScreen'

/**
 * C-03 — the drive to an accepted collection.
 *
 * The map is the screen: it takes the top half, because the shape of the
 * journey is what a collector looks at before setting off. Qatra is not a
 * turn-by-turn navigator and does not pretend to be — "Start navigation"
 * hands over to the phone's own maps, which has the voice and the traffic.
 */

function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  return `${hours} h ${minutes % 60} min`
}

function formatKm(metres: number): string {
  return `${(metres / 1000).toFixed(1)} km`
}

export default function DriveScreen({ route, navigation }: AppScreenProps<'Drive'>) {
  const { commissionId } = route.params
  const { token } = useAuth()
  const { where } = useWhere(true)

  const [job, setJob] = useState<OpenCommission | null>(null)
  const [path, setPath] = useState<DrivingRoute | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    if (!token || !where) return
    try {
      const mine = await api.myCollections(token, where)
      const found = mine.find((item) => item.id === commissionId) ?? null
      setJob(found)

      if (found) {
        const drawn = await api.routeTo(token, commissionId, where)
        setPath(drawn)
      }
      setProblem(null)
    } catch (error) {
      setProblem(
        error instanceof ApiError ? error.message : 'Could not work out the way there.',
      )
    } finally {
      setLoading(false)
    }
  }, [token, where, commissionId])

  // `load` closes over `where`, which changes as the van moves; re-running on
  // focus rather than on every tick keeps the line still while driving and
  // costs one request per visit instead of one per GPS fix.
  const ready = where !== null
  useFocusEffect(
    useCallback(() => {
      void load()
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ready, token, commissionId]),
  )

  const openInMaps = () => {
    if (!job) return
    const destination = `${job.latitude},${job.longitude}`
    const url = Platform.select({
      ios: `maps://?daddr=${destination}&dirflg=d`,
      android: `google.navigation:q=${destination}`,
      default: `https://www.google.com/maps/dir/?api=1&destination=${destination}`,
    })
    Linking.openURL(url as string).catch(() =>
      setProblem('No maps app could be opened on this phone.'),
    )
  }

  const back = () => navigation.navigate('Tabs')

  if (loading) {
    return (
      <Screen title="On your way" onBack={back}>
        <Loading lines={2} />
      </Screen>
    )
  }

  if (!job) {
    return (
      <Screen title="On your way" onBack={back}>
        <Notice tone="warn">{problem ?? 'This collection is not on your list.'}</Notice>
        <Button label="Back to my route" onPress={back} />
      </Screen>
    )
  }

  return (
    <Screen
      title={job.location_name}
      onBack={back}
      action={
        <Button
          label="Start navigation"
          icon={NavIcon}
          big
          onPress={openInMaps}
        />
      }
    >
      <View style={styles.map}>
        <RouteMap
          destination={{ latitude: job.latitude, longitude: job.longitude }}
          origin={where ? { latitude: where.lat, longitude: where.lng } : null}
          points={path?.points ?? null}
        />
      </View>

      <Plate gap={space.md}>
        {path && (
          <Facts
            items={[
              { label: 'Distance', value: formatKm(path.distance_m) },
              { label: 'Driving time', value: formatDuration(path.duration_s) },
              { label: 'To collect', value: formatVolume(job.volume) },
              ...(job.location_address
                ? [{ label: 'Address', value: job.location_address }]
                : []),
            ]}
          />
        )}
        {!path && (
          <Text style={[type.small, { color: colors.inkMuted }]}>
            Working out the way there…
          </Text>
        )}
      </Plate>

      {path?.source === 'estimate' && (
        <Notice tone="warn" title="Straight-line estimate">
          The routing service could not be reached, so this line ignores the
          roads. The real drive will be longer.
        </Notice>
      )}

      {problem && <Notice tone="error">{problem}</Notice>}
    </Screen>
  )
}

const styles = StyleSheet.create({
  map: {
    height: 300,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.raised,
  },
})
