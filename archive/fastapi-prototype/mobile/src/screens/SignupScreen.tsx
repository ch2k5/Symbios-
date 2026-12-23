import { useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'

import { ApiError, api, type Role } from '../api'
import {
  Body,
  Button,
  ChoiceGroup,
  Field,
  LinkButton,
  Notice,
  Plate,
  Screen,
} from '../components/ui'
import type { AuthScreenProps } from '../navigation'
import { formatPhoneInput, normalizePhone, phoneError } from '../phone'
import { space } from '../theme'

// Mirrors backend/app/schemas.py. Latin and Arabic letters, spaces, ' and -.
const NAME_RE = /^[\p{L}\p{M}' \-]+$/u
const PLATE_RE = /^\d{5,6}[ -]?\d{3}[ -]?\d{2}$/

type Errors = Partial<Record<'phone' | 'role' | 'first' | 'last' | 'plate', string>>

function nameError(value: string, label: string): string | undefined {
  const v = value.trim().replace(/\s+/g, ' ')
  if (!v) return `${label} is required.`
  if (v.length < 2) return `${label} must be at least 2 characters.`
  if (v.length > 100) return `${label} is too long.`
  if (!NAME_RE.test(v)) return `${label} may only contain letters, spaces, apostrophes and hyphens.`
  return undefined
}

/** M-03 — Phone number (create an account). */
export function SignupScreen({ navigation }: AuthScreenProps<'Signup'>) {
  const [role, setRole] = useState<Role | null>(null)
  const [first, setFirst] = useState('')
  const [last, setLast] = useState('')
  const [phone, setPhone] = useState('')
  const [plate, setPlate] = useState('')

  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const lastRef = useRef<ComponentRef<typeof TextInput>>(null)
  const phoneRef = useRef<ComponentRef<typeof TextInput>>(null)
  const plateRef = useRef<ComponentRef<typeof TextInput>>(null)

  function validate(): Errors {
    const next: Errors = {}
    if (!role) next.role = 'Choose what you do.'

    const f = nameError(first, 'First name')
    if (f) next.first = f
    const l = nameError(last, 'Last name')
    if (l) next.last = l

    const p = phoneError(phone)
    if (p) next.phone = p

    if (role === 'collector') {
      const value = plate.trim().replace(/\s+/g, ' ')
      if (!value) next.plate = 'A collector must give a licence plate.'
      else if (!PLATE_RE.test(value)) {
        next.plate = 'Enter the plate as it appears on the vehicle, e.g. 01234 116 16.'
      }
    }
    return next
  }

  async function onSubmit() {
    const found = validate()
    setErrors(found)
    setFormError(null)
    if (Object.keys(found).length > 0) return

    const normalized = normalizePhone(phone)!
    setBusy(true)
    try {
      const challenge = await api.signup({
        phone_number: normalized,
        role: role!,
        first_name: first.trim().replace(/\s+/g, ' '),
        last_name: last.trim().replace(/\s+/g, ' '),
        licenseplate: role === 'collector' ? plate.trim().replace(/\s+/g, ' ') : null,
      })
      navigation.navigate('Code', {
        phoneNumber: normalized,
        purpose: 'signup',
        resendIn: challenge.resend_in,
        debugCode: challenge.debug_code,
        role: role!,
      })
    } catch (e) {
      if (e instanceof ApiError) {
        const mapped: Errors = {}
        if (e.fields.phone_number) mapped.phone = e.fields.phone_number
        if (e.fields.first_name) mapped.first = e.fields.first_name
        if (e.fields.last_name) mapped.last = e.fields.last_name
        if (e.fields.licenseplate) mapped.plate = e.fields.licenseplate
        if (e.fields.role) mapped.role = e.fields.role
        setErrors(mapped)
        if (Object.keys(mapped).length === 0) setFormError(e.message)
      } else {
        setFormError('Something went wrong. Try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      title="Create an account"
      onBack={() => navigation.goBack()}
      action={
        <View style={styles.actions}>
          <Button label="Create account" big onPress={() => void onSubmit()} busy={busy} />
          <LinkButton
            label="I already have an account"
            onPress={() => navigation.replace('Login')}
            disabled={busy}
          />
        </View>
      }
    >
      {formError ? <Notice tone="error">{formError}</Notice> : null}

      <Plate gap={space.md}>
        <Body>
          A supervisor checks every new account before it can be used. This
          usually takes one working day.
        </Body>

        <ChoiceGroup<Role>
        label="What do you do?"
        value={role}
        error={errors.role}
        onChange={(value) => {
          setRole(value)
          setErrors((e) => ({ ...e, role: undefined }))
        }}
        options={[
          {
            value: 'site_owner',
            title: 'Site owner',
            description: 'I have a garage or workshop that produces used oil.',
          },
          {
            value: 'collector',
            title: 'Collector',
            description: 'I drive a vehicle and collect oil from sites.',
          },
        ]}
      />

      <Field
        label="First name"
        value={first}
        onChangeText={(t) => {
          setFirst(t)
          setErrors((e) => ({ ...e, first: undefined }))
        }}
        error={errors.first}
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType="next"
        onSubmitEditing={() => lastRef.current?.focus()}
        editable={!busy}
      />

      <Field
        ref={lastRef}
        label="Last name"
        value={last}
        onChangeText={(t) => {
          setLast(t)
          setErrors((e) => ({ ...e, last: undefined }))
        }}
        error={errors.last}
        autoCapitalize="words"
        autoComplete="family-name"
        textContentType="familyName"
        returnKeyType="next"
        onSubmitEditing={() => phoneRef.current?.focus()}
        editable={!busy}
      />

      <Field
        ref={phoneRef}
        label="Phone number"
        value={phone}
        onChangeText={(t) => {
          setPhone(formatPhoneInput(t))
          setErrors((e) => ({ ...e, phone: undefined }))
        }}
        error={errors.phone}
        hint="07 12 34 56 78"
        keyboardType="phone-pad"
        inputMode="tel"
        autoComplete="tel"
        textContentType="telephoneNumber"
        maxLength={14}
        returnKeyType={role === 'collector' ? 'next' : 'go'}
        onSubmitEditing={() =>
          role === 'collector' ? plateRef.current?.focus() : void onSubmit()
        }
        editable={!busy}
      />

      {role === 'collector' ? (
        <Field
          ref={plateRef}
          label="Licence plate"
          value={plate}
          onChangeText={(t) => {
            setPlate(t.toUpperCase())
            setErrors((e) => ({ ...e, plate: undefined }))
          }}
          error={errors.plate}
          hint="Series, category and wilaya, e.g. 01234 116 16"
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={16}
          returnKeyType="go"
          onSubmitEditing={() => void onSubmit()}
          editable={!busy}
        />
      ) : null}
      </Plate>
    </Screen>
  )
}

const styles = StyleSheet.create({
  actions: { gap: space.xs },
})
