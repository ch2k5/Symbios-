import { useFocusEffect } from '@react-navigation/native'
import { ChevronRight, MapPin, Plus } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { api, type Commission, type SiteLocation } from '../api'
import { useAuth } from '../auth'
import {
  Bar,
  Body,
  Button,
  Empty,
  Facts,
  Figure,
  List,
  Loading,
  Notice,
  Plate,
  Row,
  Screen,
  Section,
  StatusTag,
} from '../components/ui'
import type { TabScreenProps } from '../navigation'
import { colors, space, type } from '../theme'

const litres = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/**
 * G-02 — the one question a site owner has: is anyone coming for my oil?
 *
 * The answer is the first thing on the screen, as a figure you can read across
 * a kitchen, and the bar under it splits what has been picked up by a
 * collector from what is still sitting there waiting.
 */
export function HomeScreen({ navigation }: TabScreenProps<'Home'>) {
  const { token, account } = useAuth()
  const [commissions, setCommissions] = useState<Commission[] | null>(null)
  const [sites, setSites] = useState<SiteLocation[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!token) return
    try {
      const [c, s] = await Promise.all([
        api.listCommissions(token),
        api.listLocations(token),
      ])
      setCommissions(c)
      setSites(s)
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

  const live = (commissions ?? []).filter(
    (c) => c.status === 'onhold' || c.status === 'accepted',
  )
  const waiting = live.filter((c) => c.status === 'onhold')
  const accepted = live.filter((c) => c.status === 'accepted')
  const total = live.reduce((sum, c) => sum + c.volume, 0)
  const onTheirWay = accepted.reduce((sum, c) => sum + c.volume, 0)
  const noSites = sites !== null && sites.length === 0

  return (
    <Screen
      title={`Hello, ${account?.first_name ?? ''}`}
      action={
        !noSites && (
          <Button
            label="Request a collection"
            icon={Plus}
            big
            onPress={() => navigation.navigate('CommissionForm', {})}
          />
        )
      }
    >
      {problem && <Notice tone="error">{problem}</Notice>}

      {commissions === null || sites === null ? (
        <Loading lines={2} />
      ) : noSites ? (
        <Empty title="Add your first site">
          <View style={styles.emptyBody}>
            <Body style={styles.centred}>
              A site is a place a collector drives to — your restaurant, a
              kitchen, a workshop. You need one before you can ask for a
              collection.
            </Body>
            <Button
              label="Add a site"
              icon={MapPin}
              onPress={() => navigation.navigate('LocationForm', {})}
            />
          </View>
        </Empty>
      ) : (
        <>
          <Plate gap={space.md}>
            <View>
              <Text style={[type.small, styles.lede]}>Waiting to be collected</Text>
              <Figure value={litres(total)} unit="litres" />
            </View>

            {total > 0 && (
              <View style={styles.progress}>
                <Bar share={total === 0 ? 0 : onTheirWay / total} />
                <Text style={[type.small, styles.progressText]}>
                  {accepted.length === 0
                    ? 'No collector has taken one of these yet.'
                    : `${litres(onTheirWay)} L picked up by a collector, ${litres(
                        total - onTheirWay,
                      )} L still waiting.`}
                </Text>
              </View>
            )}

            <Facts
              items={[
                { label: 'Open requests', value: String(waiting.length) },
                { label: 'Your sites', value: String(sites.length) },
              ]}
            />
          </Plate>

          {live.length === 0 ? (
            <Empty title="Nothing out for collection">
              Ask for a collection when a drum is full enough to be worth a
              collector&apos;s trip.
            </Empty>
          ) : (
            <Section
              heading="Out for collection"
              right={
                <Button
                  label="See all"
                  tone="quiet"
                  onPress={() => navigation.navigate('Commissions')}
                />
              }
            >
              <List>
                {live.slice(0, 4).map((c, i) => (
                  <Row
                    key={c.id}
                    first={i === 0}
                    title={c.location_name}
                    subtitle={
                      <StatusTag
                        label={c.status === 'accepted' ? 'Collector on the way' : 'Waiting'}
                        tone={c.status === 'accepted' ? 'active' : 'wait'}
                      />
                    }
                    meta={`${litres(c.volume)} L`}
                    trailing={<ChevronRight size={20} color={colors.inkFaint} />}
                    onPress={() =>
                      navigation.navigate('CommissionDetail', { commissionId: c.id })
                    }
                  />
                ))}
              </List>
            </Section>
          )}
        </>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  lede: { color: colors.inkMuted },
  progress: { gap: space.sm },
  progressText: { color: colors.inkMuted },
  emptyBody: { gap: space.md, alignSelf: 'stretch' },
  centred: { textAlign: 'center' },
})
