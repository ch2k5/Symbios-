import { useFocusEffect } from '@react-navigation/native'
import { ChevronRight, Plus } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { api, type Commission, type CommissionStatus } from '../api'
import { useAuth } from '../auth'
import {
  Button,
  Empty,
  List,
  Loading,
  Notice,
  Row,
  Screen,
  Section,
  StatusTag,
} from '../components/ui'
import type { TabScreenProps } from '../navigation'
import { colors, type } from '../theme'

/** Said the way an owner would say it, not the way the column is spelled. */
export const STATUS_LABEL: Record<CommissionStatus, string> = {
  onhold: 'Waiting for a collector',
  accepted: 'Collector on the way',
  cancelled: 'Cancelled',
  finished: 'Collected',
}

const STATUS_TONE: Record<CommissionStatus, 'wait' | 'active' | 'neutral' | 'done'> = {
  onhold: 'wait',
  accepted: 'active',
  cancelled: 'neutral',
  finished: 'done',
}

export function StatusPill({ status }: { status: CommissionStatus }) {
  return <StatusTag label={STATUS_LABEL[status]} tone={STATUS_TONE[status]} />
}

const litres = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/**
 * G-03 — every collection this owner has asked for.
 *
 * Split into what is still happening and what is over: an owner checking on
 * today's oil should not have to read past three months of finished pickups.
 */
export function CommissionsScreen({ navigation }: TabScreenProps<'Commissions'>) {
  const { token } = useAuth()
  const [items, setItems] = useState<Commission[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!token) return
    try {
      setItems(await api.listCommissions(token))
      setProblem(null)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Could not load your collections.')
    }
  }, [token])

  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  const open = (items ?? []).filter((c) => c.status === 'onhold' || c.status === 'accepted')
  const closed = (items ?? []).filter((c) => c.status === 'finished' || c.status === 'cancelled')

  const row = (c: Commission, i: number) => (
    <Row
      key={c.id}
      first={i === 0}
      title={c.location_name}
      subtitle={<StatusPill status={c.status} />}
      meta={
        <View style={styles.figures}>
          <Text style={[type.bodyStrong, { color: colors.ink }]}>{litres(c.volume)} L</Text>
          {c.collector_name && (
            <Text style={[type.small, { color: colors.inkMuted }]} numberOfLines={1}>
              {c.collector_name}
            </Text>
          )}
        </View>
      }
      trailing={<ChevronRight size={20} color={colors.inkFaint} />}
      onPress={() => navigation.navigate('CommissionDetail', { commissionId: c.id })}
    />
  )

  return (
    <Screen
      title="Collections"
      action={
        <Button
          label="Request a collection"
          icon={Plus}
          big
          onPress={() => navigation.navigate('CommissionForm', {})}
        />
      }
    >
      {problem && <Notice tone="error">{problem}</Notice>}

      {items === null ? (
        <Loading lines={2} />
      ) : items.length === 0 ? (
        <Empty title="No collections yet">
          Ask for a collection and it appears here, with the collector&apos;s name
          once one takes it on.
        </Empty>
      ) : (
        <>
          {open.length > 0 && (
            <Section heading="Happening now">
              <List>{open.map(row)}</List>
            </Section>
          )}
          {closed.length > 0 && (
            <Section heading="Finished">
              <List>{closed.map(row)}</List>
            </Section>
          )}
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  figures: { alignItems: 'flex-end', maxWidth: 120 },
})
