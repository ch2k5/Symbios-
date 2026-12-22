import { StyleSheet, View } from 'react-native'
import { useState } from 'react'

import { ApiError, api } from '../api'
import {
  Body,
  Button,
  Field,
  LinkButton,
  Notice,
  Plate,
  Screen,
} from '../components/ui'
import type { AuthScreenProps } from '../navigation'
import { formatPhoneInput, normalizePhone, phoneError } from '../phone'
import { space } from '../theme'

/** M-03 — Phone number (sign in). */
export function LoginScreen({ navigation }: AuthScreenProps<'Login'>) {
  const [phone, setPhone] = useState('')
  const [touched, setTouched] = useState(false)
  const [fieldProblem, setFieldProblem] = useState<string | null>(null)
  const [formProblem, setFormProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const shown = fieldProblem ?? (touched ? phoneError(phone) : null)

  async function onContinue() {
    const problem = phoneError(phone)
    setTouched(true)
    setFieldProblem(problem)
    setFormProblem(null)
    if (problem) return

    const normalized = normalizePhone(phone)!
    setBusy(true)
    try {
      const challenge = await api.login(normalized)
      navigation.navigate('Code', {
        phoneNumber: normalized,
        purpose: 'login',
        resendIn: challenge.resend_in,
        debugCode: challenge.debug_code,
      })
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.fields.phone_number) setFieldProblem(e.fields.phone_number)
        else setFormProblem(e.message)
      } else {
        setFormProblem('Could not reach Qatra. Check your connection and try again.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      title="Sign in"
      onBack={() => navigation.goBack()}
      action={
        <View style={styles.actions}>
          <Button label="Send me a code" big onPress={() => void onContinue()} busy={busy} />
          <LinkButton
            label="I do not have an account"
            onPress={() => navigation.replace('Signup')}
            disabled={busy}
          />
        </View>
      }
    >
      {formProblem && <Notice tone="error">{formProblem}</Notice>}

      <Plate gap={space.md}>
        <Body>
          We text you a six-digit code to confirm it is you. Your number
          identifies your account and is used for nothing else.
        </Body>

        <Field
          label="Phone number"
          value={phone}
          onChangeText={(text) => {
            setPhone(formatPhoneInput(text))
            setFieldProblem(null)
            setFormProblem(null)
          }}
          onBlur={() => setTouched(true)}
          error={shown}
          hint="07 12 34 56 78"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          autoComplete="tel"
          inputMode="tel"
          maxLength={14}
          returnKeyType="go"
          onSubmitEditing={() => void onContinue()}
          editable={!busy}
        />
      </Plate>
    </Screen>
  )
}

const styles = StyleSheet.create({
  actions: { gap: space.xs },
})
