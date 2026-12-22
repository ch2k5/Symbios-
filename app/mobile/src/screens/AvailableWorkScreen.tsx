import { ChevronRight } from 'lucide-react-native'
import { useState } from 'react'
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import type { OpenCommission } from '../api'
import { useAuth } from '../auth'
import {
  Button,
  Chips,
  Empty,
  List,
  Loading,
  Notice,
  Row,
  Screen,
  Section,
} from '../components/ui'
import type { TabScreenProps } from '../navigation'
import { colors, radius, space, type } from '../theme'
import { useLiveBoard, type BoardFilters } from '../useLiveBoard'
import { useWhere } from '../useWhere'

/**
 * C-01 — the collector's board: open collections near them, kept live.
 *
 * Distance and volume are the two things that decide whether a job is worth
 * taking — a big load far away and a small one next door are different
 * propositions — so both are filters, and both are on every row, with the
 * volume set as the figure because that is what gets paid for.
 */

const RADII = [5, 10, 25, 50] as const
const VOLUMES: { label: string; min: number | null; max: number | null }[] = [
  { label: 'Any size', min: null, max: null },
  { label: 'Under 20 L', min: null, max: 20 },
  { label: '20–50 L', min: 20, max: 50 },
  { label: 'Over 50 L', min: 50, max: null },
]

export function formatDistance(metres: number): string {
  if (metres < 950) return `${Math.round(metres / 10) * 10} m`
  return `${(metres / 1000).toFixed(metres < 9500 ? 1 : 0)} km`
}

export function formatVolume(litres: number): string {
  return Number.isInteger(litres) ? `${litres} L` : `${litres.toFixed(1)} L`
}

export default function AvailableWorkScreen({ navigation }: TabScreenProps<'AvailableWork'>) {
  const { token } = useAuth()
  const insets = useSafeAreaInsets()
  const { where, problem: whereProblem, loading: locating, retry } = useWhere(true)

  const [km, setKm] = useState<number>(25)
  const [band, setBand] = useState(0)

  const filters: BoardFilters = {
    radius_km: km,
    min_volume: VOLUMES[band].min,
    max_volume: VOLUMES[band].max,
  }
  const { items, live, problem, refresh } = useLiveBoard(token, where, filters)

  // Without a position there is no distance, and distance is the whole screen.
  if (whereProblem) {
    return (
      <Screen title="Find work">
        <Notice tone="warn" title="Location needed">
          {whereProblem}
        </Notice>
        <Button label="Try again" onPress={retry} />
      </Screen>
    )
  }

  return (
    <View style={styles.screen}>
      <View style={{ height: insets.top, backgroundColor: colors.paint }} />
      <View style={styles.header}>
        <Text style={[type.title, styles.headerTitle]} numberOfLines={1}>
          Find work
        </Text>
        <View style={styles.liveTag}>
          <View
            style={[styles.dot, { backgroundColor: live ? colors.done : colors.inkFaint }]}
          />
          <Text style={type.tiny}>{live ? 'Live' : 'Offline'}</Text>
        </View>
      </View>

      {/* Filters stay put while the list scrolls: they are what you fiddle
          with, and chasing them up the page would be its own small misery. */}
      <View style={styles.filters}>
        <Chips
          onPaint
          label="Within"
          value={km}
          onChange={setKm}
          options={RADII.map((r) => ({ value: r, label: `${r} km` }))}
        />
        <Chips
          onPaint
          label="Volume"
          value={band}
          onChange={setBand}
          options={VOLUMES.map((v, i) => ({ value: i, label: v.label }))}
        />
      </View>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listInner}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={false} onRefresh={refresh} />}
      >
        {!live && problem ? <Notice tone="warn">{problem}</Notice> : null}

        {items.length === 0 ? (
          locating || (!live && !problem) ? (
            <Loading lines={2} />
          ) : (
            <Empty title={`Nothing open within ${km} km`}>
              This list fills itself — a collection appears the moment a site
              owner posts one. Try a wider distance or a different volume.
            </Empty>
          )
        ) : (
          <Section heading={items.length === 1 ? '1 collection' : `${items.length} collections`}>
            <List>
              {items.map((job, i) => (
                <WorkRow
                  key={job.id}
                  job={job}
                  first={i === 0}
                  onPress={() => navigation.navigate('JobDetail', { commissionId: job.id })}
                />
              ))}
            </List>
          </Section>
        )}
      </ScrollView>
    </View>
  )
}

export function WorkRow({
  job,
  first,
  onPress,
}: {
  job: OpenCommission
  first?: boolean
  onPress: () => void
}) {
  return (
    <Row
      first={first}
      title={job.location_name}
      subtitle={job.owner_name}
      onPress={onPress}
      meta={
        <View style={styles.figures}>
          <Text style={[type.bodyStrong, { color: colors.ink }]}>
            {formatVolume(job.volume)}
          </Text>
          <Text style={[type.small, { color: colors.inkMuted }]}>
            {formatDistance(job.distance_m)}
          </Text>
        </View>
      }
      trailing={<ChevronRight size={20} color={colors.inkFaint} />}
    />
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.page },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 60,
    paddingHorizontal: space.md,
    backgroundColor: colors.paint,
  },
  headerTitle: { flex: 1, color: colors.ink },
  liveTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: colors.plate,
  },
  dot: { width: 8, height: 8, borderRadius: radius.pill },

  filters: {
    gap: space.sm,
    paddingTop: space.sm,
    paddingBottom: space.md,
    paddingHorizontal: space.md,
    backgroundColor: colors.paint,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },

  list: { flex: 1 },
  listInner: { padding: space.md, gap: space.md },

  figures: { alignItems: 'flex-end' },
})
