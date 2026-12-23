import { Trash2 } from 'lucide-react-native'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'

import { ApiError, api } from '../api'
import { useAuth } from '../auth'
import { DEFAULT_POINT, MapPicker, type Point } from '../components/MapPicker'
import {
  Body,
  Button,
  Field,
  Loading,
  Notice,
  Plate,
  Screen,
  Section,
} from '../components/ui'
import { confirmDestructive } from '../confirm'
import type { AppScreenProps } from '../navigation'
import { radius, space } from '../theme'

/**
 * G-05 — add or correct a site.
 *
 * The map comes first and takes real room: the pin is the part a collector
 * depends on, and a name typed above a map you have not looked at yet is the
 * wrong order to do this in.
 */
export function LocationFormScreen({ navigation, route }: AppScreenProps<'LocationForm'>) {
  const { token } = useAuth()
  const locationId = route.params?.locationId
  const editing = Boolean(locationId)

  const [name, setName] = useState('')
  const [address, setAddress] = useState('')
  const [point, setPoint] = useState<Point>(DEFAULT_POINT)
  const [placeId, setPlaceId] = useState<string | null>(null)
  const [openCollections, setOpenCollections] = useState(0)

  const [loading, setLoading] = useState(editing)
  const [saving, setSaving] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [fields, setFields] = useState<Record<string, string>>({})
  // Only overwrite the address the owner can see while they have not typed
  // their own; otherwise panning the map would wipe what they wrote.
  const [addressTouched, setAddressTouched] = useState(false)

  useEffect(() => {
    if (!token || !locationId) return
    let cancelled = false
    void (async () => {
      try {
        const all = await api.listLocations(token)
        const site = all.find((s) => s.id === locationId)
        if (cancelled || !site) return
        setName(site.name)
        setAddress(site.formatted_address ?? '')
        setAddressTouched(Boolean(site.formatted_address))
        setPlaceId(site.google_place_id)
        setPoint({ latitude: site.latitude, longitude: site.longitude })
        setOpenCollections(site.commission_count)
      } catch (e) {
        if (!cancelled) setProblem(e instanceof Error ? e.message : String(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [token, locationId])

  const onAddress = useCallback(
    (found: string | null) => {
      if (found && !addressTouched) setAddress(found)
    },
    [addressTouched],
  )

  async function save() {
    if (!token) return
    const trimmed = name.trim()
    if (trimmed.length < 2) {
      setFields({ name: 'Give the site a name you will recognise.' })
      return
    }

    setSaving(true)
    setProblem(null)
    setFields({})
    try {
      const body = {
        name: trimmed,
        formatted_address: address.trim() || null,
        google_place_id: placeId,
        latitude: point.latitude,
        longitude: point.longitude,
      }
      if (locationId) await api.updateLocation(token, locationId, body)
      else await api.createLocation(token, body)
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

  async function remove() {
    if (!token || !locationId) return
    const ok = await confirmDestructive({
      title: 'Remove this site?',
      message: `${name || 'This site'} will no longer be available for new collections.`,
      confirmLabel: 'Remove',
      cancelLabel: 'Keep it',
    })
    if (!ok) return
    setRemoving(true)
    setProblem(null)
    try {
      await api.deleteLocation(token, locationId)
      navigation.goBack()
    } catch (e) {
      setProblem(e instanceof ApiError ? e.message : 'Could not remove that site.')
    } finally {
      setRemoving(false)
    }
  }

  if (loading) {
    return (
      <Screen title="Edit site" onBack={() => navigation.goBack()}>
        <Loading lines={2} />
      </Screen>
    )
  }

  return (
    <Screen
      title={editing ? 'Edit site' : 'Add a site'}
      onBack={() => navigation.goBack()}
      action={
        <Button
          label={editing ? 'Save changes' : 'Add this site'}
          big
          busy={saving}
          onPress={() => void save()}
        />
      }
    >
      {problem && <Notice tone="error">{problem}</Notice>}
      {(fields.latitude || fields.longitude) && (
        <Notice tone="error">{fields.latitude ?? fields.longitude}</Notice>
      )}

      <Plate gap={space.sm}>
        <Body>Move the map until the pin sits on the door the oil goes out of.</Body>
        <View style={styles.map}>
          <MapPicker value={point} onChange={setPoint} onAddress={onAddress} />
        </View>
      </Plate>

      <Plate gap={space.md}>
        <Field
          label="Site name"
          value={name}
          onChangeText={(v) => {
            setName(v)
            setFields({})
          }}
          error={fields.name}
          placeholder="Restaurant El Djazair"
          autoCapitalize="words"
          maxLength={120}
        />

        <Field
          label="Address"
          hint="Taken from the map where possible. Correct it if it is wrong."
          value={address}
          onChangeText={(v) => {
            setAddress(v)
            setAddressTouched(true)
          }}
          error={fields.formatted_address}
          placeholder="12 Rue Didouche Mourad, Alger"
          maxLength={500}
        />
      </Plate>

      {editing && (
        <Section heading="Remove this site">
          {openCollections > 0 ? (
            <Notice tone="warn">
              {openCollections === 1
                ? 'One collection is still open at this site. Finish or cancel it before removing the site.'
                : `${openCollections} collections are still open at this site. Finish or cancel them before removing the site.`}
            </Notice>
          ) : (
            <Button
              label="Remove this site"
              tone="danger"
              icon={Trash2}
              busy={removing}
              onPress={() => void remove()}
            />
          )}
        </Section>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  map: {
    height: 280,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
})
