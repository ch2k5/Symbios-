import { useFocusEffect } from '@react-navigation/native'
import { ChevronRight, Search } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { api, type OpenCommission } from '../api'
import { useAuth } from '../auth'
import {
  Button,
  Empty,
  Figure,
  List,
  Loading,
  Notice,
  Plate,
  Row,
  Screen,
  Section,
} from '../components/ui'
import type { TabScreenProps } from '../navigation'
import { colors, space, type } from '../theme'
import { useWhere } from '../useWhere'
import { formatDistance, formatVolume } from './AvailableWorkScreen'

/**
 * C-04 — what this collector has taken on.
 *
 * The board is about finding work; this is the work already found. It keeps
 * the total in litres at the top because a collector plans by how much the
 * truck can still hold, then lists each site with how far away it is.
 */
export function MyRouteScreen({ navigation }: TabScreenProps<'MyRoute'>) {
  const { token } = useAuth()
  const { where, problem: wherefore } = useWhere(true)
  const [jobs, setJobs] = useState<OpenCommission[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!token || !where) return
    try {
      setJobs(await api.myCollections(token, where))
      setProblem(null)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not load your collections.')
    }
  }, [token, where])

  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const total = (jobs ?? []).reduce((sum, j) => sum + j.volume, 0)
  // Two requests at the same address are two stops but one site.
  const sites = new Set((jobs ?? []).map((j) => j.location_id)).size

  const distanceTo = (job: OpenCommission) => {
    if (!where) return undefined
    // Straight-line metres, the same rough guide the board shows.
    const R = 6371000
    const toRad = (d: number) => (d * Math.PI) / 180
    const dLat = toRad(job.latitude - where.lat)
    const dLng = toRad(job.longitude - where.lng)
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(where.lat)) * Math.cos(toRad(job.latitude)) * Math.sin(dLng / 2) ** 2
    return 2 * R * Math.asin(Math.sqrt(a))
  }

  return (
    <Screen title="My route">
      {wherefore && <Notice tone="warn">{wherefore}</Notice>}
      {problem && <Notice tone="error">{problem}</Notice>}

      {jobs === null ? (
        <Loading lines={2} />
      ) : jobs.length === 0 ? (
        <Empty title="No collections taken yet">
          <View style={styles.emptyBody}>
            <Text style={[type.small, styles.centred]}>
              Jobs you accept show up here with the way to drive to each one.
            </Text>
            <Button
              label="Find work"
              icon={Search}
              onPress={() => navigation.navigate('AvailableWork')}
            />
          </View>
        </Empty>
      ) : (
        <>
          <Plate gap={space.sm}>
            <Text style={[type.small, styles.lede]}>To collect</Text>
            <Figure value={formatVolume(total).replace(' L', '')} unit="litres" />
            <Text style={[type.small, styles.lede]}>
              {jobs.length === 1
                ? 'One stop'
                : `${jobs.length} stops at ${
                    sites === 1 ? 'one site' : `${sites} sites`
                  }`}
            </Text>
          </Plate>

          <Section heading="Stops">
            <List>
              {jobs.map((job, i) => {
                const metres = distanceTo(job)
                return (
                  <Row
                    key={job.id}
                    first={i === 0}
                    title={job.location_name}
                    subtitle={
                      metres === undefined
                        ? (job.location_address ?? undefined)
                        : `${formatDistance(metres)} away`
                    }
                    meta={formatVolume(job.volume)}
                    trailing={<ChevronRight size={20} color={colors.inkFaint} />}
                    onPress={() => navigation.navigate('Drive', { commissionId: job.id })}
                  />
                )
              })}
            </List>
          </Section>
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  lede: { color: colors.inkMuted },
  emptyBody: { gap: space.md, alignSelf: 'stretch' },
  centred: { textAlign: 'center', color: colors.inkMuted },
})
