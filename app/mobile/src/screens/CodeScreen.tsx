import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'

import { ApiError, api } from '../api'
import { useAuth } from '../auth'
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
import { formatPhoneDisplay } from '../phone'
import { space, type } from '../theme'

/** M-04 — Code. */
export function CodeScreen({ route, navigation }: AuthScreenProps<'Code'>) {
  const { phoneNumber, purpose, resendIn, debugCode } = route.params
  const { signIn } = useAuth()

  const [code, setCode] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(resendIn)
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null)

  // "Time before resend" (M-04).
  useEffect(() => {
    if (secondsLeft <= 0) return
    const t = setInterval(() => setSecondsLeft((s) => (s > 0 ? s - 1 : 0)), 1000)
    return () => clearInterval(t)
  }, [secondsLeft])

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 350)
    return () => clearTimeout(t)
  }, [])

  async function submit(value: string) {
    if (value.length < 4) {
      setProblem('Enter the code you received.')
      return
    }
    setBusy(true)
    setProblem(null)
    setInfo(null)
    try {
      const session = await api.verify(phoneNumber, value)
      // AuthProvider now has a session, so the navigator swaps to the app
      // stack: the tabs when active, the under-review screen when not.
      await signIn(session)
    } catch (e) {
      setCode('')
      if (e instanceof ApiError) setProblem(e.fields.code ?? e.message)
      else setProblem('Could not check that code. Try again.')
      inputRef.current?.focus()
    } finally {
      setBusy(false)
    }
  }

  async function onResend() {
    setBusy(true)
    setProblem(null)
    try {
      const challenge = await api.resend(phoneNumber)
      setSecondsLeft(challenge.resend_in)
      setCode('')
      setInfo(
        challenge.debug_code
          ? `New code sent. Development code: ${challenge.debug_code}`
          : 'A new code is on its way.',
      )
    } catch (e) {
      setProblem(e instanceof ApiError ? e.message : 'Could not send a new code.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Screen
      title="Enter the code"
      onBack={() => navigation.goBack()}
      action={
        <View style={styles.actions}>
          <Button label="Confirm" big onPress={() => void submit(code)} busy={busy} />
          <LinkButton
            label={secondsLeft > 0 ? `Send a new code in ${secondsLeft}s` : 'Send a new code'}
            onPress={() => void onResend()}
            disabled={busy || secondsLeft > 0}
          />
        </View>
      }
    >
      {problem && <Notice tone="error">{problem}</Notice>}
      {!problem && info && <Notice tone="good">{info}</Notice>}
      {!problem && !info && debugCode && (
        <Notice tone="warn" title="Development build">
          No SMS gateway is connected yet, so the code is shown here: {debugCode}
        </Notice>
      )}

      <Plate gap={space.md}>
        <Body>
          We sent a six-digit code to {formatPhoneDisplay(phoneNumber)}. It
          expires in five minutes.
        </Body>

        <Field
          ref={inputRef}
          label="Code"
          value={code}
          onChangeText={(t) => {
            const digitsOnly = t.replace(/\D/g, '').slice(0, 6)
            setCode(digitsOnly)
            setProblem(null)
            if (digitsOnly.length === 6) void submit(digitsOnly)
          }}
          keyboardType="number-pad"
          inputMode="numeric"
          autoComplete="sms-otp"
          textContentType="oneTimeCode"
          maxLength={6}
          style={[type.code, styles.codeInput]}
          editable={!busy}
        />

        <LinkButton
          label="Use a different number"
          onPress={() => navigation.goBack()}
          disabled={busy}
        />
      </Plate>

      {purpose === 'signup' && (
        <Notice tone="info">
          After this, a supervisor reviews your account before you can use it.
        </Notice>
      )}
    </Screen>
  )
}

const styles = StyleSheet.create({
  codeInput: { textAlign: 'center', minHeight: 76 },
  actions: { gap: space.xs },
})
