import { useFocusEffect } from '@react-navigation/native'
import { Check } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { ApiError, api, type OpenCommission } from '../api'
import { useAuth } from '../auth'
import { RouteMap } from '../components/RouteMap'
import {
  Button,
  Facts,
  Figure,
  Loading,
  Notice,
  Plate,
  Screen,
} from '../components/ui'
import type { AppScreenProps } from '../navigation'
import { colors, radius, space, type } from '../theme'
import { useWhere } from '../useWhere'
import { formatDistance, formatVolume } from './AvailableWorkScreen'

/**
 * C-02 — one open collection, in full, with the one decision that matters.
 *
 * The map here shows where the job *is*. The way there is only drawn once the
 * collector has accepted — before that it would be answering a question they
 * have not asked yet, and would send every browsing collector through the
 * routing service.
 */
export default function JobDetailScreen({ route, navigation }: AppScreenProps<'JobDetail'>) {
  const { commissionId } = route.params
  const { token } = useAuth()
  const { where } = useWhere(true)

  const [job, setJob] = useState<OpenCommission | null>(null)
  const [loading, setLoading] = useState(true)
  const [accepting, setAccepting] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [gone, setGone] = useState(false)

  // The board already holds every open job, so the detail is read from the
  // same list rather than adding an endpoint that returns one of them.
  const load = useCallback(async () => {
    if (!token || !where) return
    try {
      const open = await api.available(token, where, { radius_km: 500 })
      const found = open.find((item) => item.id === commissionId) ?? null
      setJob(found)
      setGone(found === null)
    } catch (error) {
      setProblem(error instanceof ApiError ? error.message : 'Could not load this collection.')
    } finally {
      setLoading(false)
    }
  }, [token, where, commissionId])

  // Re-read on focus: coming back from elsewhere should not show a job that
  // has since been taken.
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const accept = async () => {
    if (!token || !where) return
    setAccepting(true)
    setProblem(null)
    try {
      await api.acceptCommission(token, commissionId, where)
      navigation.replace('Drive', { commissionId })
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        setGone(true)
        setProblem(error.message)
      } else {
        setProblem(
          error instanceof ApiError ? error.message : 'Could not accept this collection.',
        )
      }
    } finally {
      setAccepting(false)
    }
  }

  if (loading) {
    return (
      <Screen title="Collection" onBack={() => navigation.goBack()}>
        <Loading lines={2} />
      </Screen>
    )
  }

  if (!job) {
    return (
      <Screen title="Collection" onBack={() => navigation.goBack()}>
        <Notice tone="warn" title="This one has gone">
          {gone
            ? 'Another collector took it, or the site owner withdrew it.'
            : (problem ?? 'This collection could not be found.')}
        </Notice>
        <Button label="Back to the board" onPress={() => navigation.goBack()} />
      </Screen>
    )
  }

  return (
    <Screen
      title={job.location_name}
      onBack={() => navigation.goBack()}
      action={
        <Button
          label={gone ? 'No longer available' : 'Accept this collection'}
          icon={gone ? undefined : Check}
          big
          onPress={() => void accept()}
          busy={accepting}
          disabled={gone || !where}
        />
      }
    >
      {problem && <Notice tone={gone ? 'warn' : 'error'}>{problem}</Notice>}

      <Plate gap={space.md}>
        <View style={styles.headline}>
          <View>
            <Text style={[type.small, styles.lede]}>To collect</Text>
            <Figure value={formatVolume(job.volume).replace(' L', '')} unit="litres" />
          </View>
          <View style={styles.away}>
            <Text style={[type.small, styles.lede]}>Away</Text>
            <Text style={[type.figure, { color: colors.ink }]}>
              {formatDistance(job.distance_m)}
            </Text>
          </View>
        </View>

        <Facts
          items={[
            { label: 'Site owner', value: job.owner_name },
            ...(job.location_address
              ? [{ label: 'Address', value: job.location_address }]
              : []),
          ]}
        />
      </Plate>

      <View style={styles.map}>
        <RouteMap
          destination={{ latitude: job.latitude, longitude: job.longitude }}
          origin={where ? { latitude: where.lat, longitude: where.lng } : null}
        />
      </View>

      {!where && (
        <Notice tone="warn">
          Waiting for your location. It is needed to accept and to draw the way there.
        </Notice>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  headline: { flexDirection: 'row', alignItems: 'flex-end', gap: space.lg },
  away: { flex: 1, alignItems: 'flex-end' },
  lede: { color: colors.inkMuted },
  map: {
    height: 260,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.raised,
  },
})
