import { useFocusEffect } from '@react-navigation/native'
import { ChevronRight, MapPin, Plus } from 'lucide-react-native'
import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { ApiError, api, type SiteLocation } from '../api'
import { useAuth } from '../auth'
import {
  Button,
  Empty,
  List,
  Loading,
  Notice,
  Row,
  Screen,
} from '../components/ui'
import type { TabScreenProps } from '../navigation'
import { colors, radius, type } from '../theme'

/**
 * G-04 — the places a collector drives to.
 *
 * Removing one is destructive and used rarely, so it is not a button sitting
 * on every row where a thumb can catch it: you open the site and remove it
 * from there. The row shows whether a collection is in progress, because that
 * is the one thing that stops a site being removed.
 */
export function LocationsScreen({ navigation }: TabScreenProps<'Locations'>) {
  const { token } = useAuth()
  const [sites, setSites] = useState<SiteLocation[] | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!token) return
    try {
      setSites(await api.listLocations(token))
      setProblem(null)
    } catch (e) {
      setProblem(e instanceof ApiError ? e.message : 'Could not load your sites.')
    }
  }, [token])

  // Reload on every return, so a site added or edited shows at once.
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  return (
    <Screen
      title="Your sites"
      action={
        <Button
          label="Add a site"
          icon={Plus}
          big
          onPress={() => navigation.navigate('LocationForm', {})}
        />
      }
    >
      {problem && <Notice tone="error">{problem}</Notice>}

      {sites === null ? (
        <Loading lines={2} />
      ) : sites.length === 0 ? (
        <Empty title="No sites yet">
          A site is a place a collector drives to. Add your first one to start
          requesting collections.
        </Empty>
      ) : (
        <List>
          {sites.map((site, i) => (
            <Row
              key={site.id}
              first={i === 0}
              leading={
                <View style={styles.marker}>
                  <MapPin size={18} color={colors.ink} />
                </View>
              }
              title={site.name}
              subtitle={
                site.formatted_address ??
                `${site.latitude.toFixed(4)}, ${site.longitude.toFixed(4)}`
              }
              meta={
                site.commission_count > 0 ? (
                  <Text style={[type.small, { color: colors.wait }]}>
                    {site.commission_count} open
                  </Text>
                ) : undefined
              }
              trailing={<ChevronRight size={20} color={colors.inkFaint} />}
              onPress={() => navigation.navigate('LocationForm', { locationId: site.id })}
            />
          ))}
        </List>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  marker: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.paintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
