import { MapPin } from 'lucide-react-native'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { ApiError, api, type SiteLocation } from '../api'
import { useAuth } from '../auth'
import {
  Body,
  Button,
  ChoiceGroup,
  Chips,
  Field,
  Loading,
  Notice,
  Plate,
  Screen,
} from '../components/ui'
import type { AppScreenProps } from '../navigation'
import { colors, space, type } from '../theme'

/** The amounts people actually ask for, so most requests are two taps. */
const COMMON = [10, 20, 40, 60, 100]

/**
 * G-06 — ask for a collection.
 *
 * The volume is the whole point of the request, so it is entered as a large
 * figure rather than a line of body text, with the usual drum sizes offered as
 * taps underneath. Judging litres by eye is hard; picking "20" is not.
 */
export function CommissionFormScreen({ navigation, route }: AppScreenProps<'CommissionForm'>) {
  const { token } = useAuth()
  const commissionId = route.params?.commissionId
  const editing = Boolean(commissionId)

  const [sites, setSites] = useState<SiteLocation[]>([])
  const [locationId, setLocationId] = useState<string | null>(null)
  const [volume, setVolume] = useState('')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})

  useEffect(() => {
    if (!token) return
    let cancelled = false
    void (async () => {
      try {
        const list = await api.listLocations(token)
        if (cancelled) return
        setSites(list)

        if (commissionId) {
          const c = await api.getCommission(token, commissionId)
          if (cancelled) return
          setLocationId(c.location_id)
          setVolume(String(c.volume))
        } else if (list.length === 1) {
          // One site means there is nothing to choose.
          setLocationId(list[0].id)
        }
      } catch (e) {
        if (!cancelled) setProblem(e instanceof Error ? e.message : String(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token, commissionId])

  async function save() {
    if (!token) return

    const next: Record<string, string> = {}
    if (!locationId) next.location_id = 'Choose the site to collect from.'

    const litres = Number(volume.replace(',', '.'))
    if (!volume.trim()) next.volume = 'How much oil is waiting?'
    else if (!Number.isFinite(litres) || litres <= 0)
      next.volume = 'Enter a number of litres greater than zero.'
    else if (litres > 100000) next.volume = 'That is more than we can handle.'

    if (Object.keys(next).length) {
      setFields(next)
      return
    }

    setSaving(true)
    setProblem(null)
    setFields({})
    try {
      if (commissionId) {
        await api.updateCommission(token, commissionId, {
          location_id: locationId!,
          volume: litres,
        })
      } else {
        await api.createCommission(token, locationId!, litres)
      }
      navigation.goBack()
    } catch (e) {
      if (e instanceof ApiError) {
        setFields(e.fields)
        if (Object.keys(e.fields).length === 0) setProblem(e.message)
      } else {
        setProblem(e instanceof Error ? e.message : String(e))
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Screen title="Request a collection" onBack={() => navigation.goBack()}>
        <Loading lines={2} />
      </Screen>
    )
  }

  if (sites.length === 0) {
    return (
      <Screen title="Request a collection" onBack={() => navigation.goBack()}>
        <Notice tone="warn" title="Add a site first">
          A collector has to know where to drive. Add the place the oil is
          collected from, then come back here.
        </Notice>
        <Button
          label="Add a site"
          icon={MapPin}
          onPress={() => navigation.navigate('LocationForm', {})}
        />
      </Screen>
    )
  }

  return (
    <Screen
      title={editing ? 'Edit collection' : 'Request a collection'}
      onBack={() => navigation.goBack()}
      action={
        <Button
          label={editing ? 'Save changes' : 'Request collection'}
          big
          busy={saving}
          onPress={() => void save()}
        />
      }
    >
      {problem && <Notice tone="error">{problem}</Notice>}

      <Plate gap={space.md}>
        <Field
          label="How much oil is waiting?"
          big
          value={volume}
          onChangeText={(v) => {
            setVolume(v)
            setFields({})
          }}
          error={fields.volume}
          keyboardType="decimal-pad"
          placeholder="40"
          maxLength={8}
        />
        <Chips
          label="Or pick a usual amount"
          value={volume}
          onChange={(v) => {
            setVolume(v)
            setFields({})
          }}
          options={COMMON.map((n) => ({ value: String(n), label: `${n} L` }))}
        />
        <View style={styles.unit}>
          <Text style={[type.small, { color: colors.inkMuted }]}>
            In litres, as near as you can judge. A collector decides whether the
            trip is worth it from this number.
          </Text>
        </View>
      </Plate>

      {sites.length === 1 ? (
        <Plate gap={space.xs}>
          <Text style={[type.label, { color: colors.inkMuted }]}>Collected from</Text>
          <Text style={[type.bodyStrong, { color: colors.ink }]}>{sites[0].name}</Text>
          {sites[0].formatted_address && <Body>{sites[0].formatted_address}</Body>}
        </Plate>
      ) : (
        <Plate>
          <ChoiceGroup
            label="Collected from"
            value={locationId}
            onChange={(v) => {
              setLocationId(v)
              setFields({})
            }}
            error={fields.location_id}
            options={sites.map((s) => ({
              value: s.id,
              title: s.name,
              description:
                s.formatted_address ??
                `${s.latitude.toFixed(4)}, ${s.longitude.toFixed(4)}`,
            }))}
          />
        </Plate>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  unit: { gap: space.xs },
})
