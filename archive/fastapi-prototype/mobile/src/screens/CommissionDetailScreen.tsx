import { useFocusEffect } from '@react-navigation/native'
import { Pencil, Trash2 } from 'lucide-react-native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import QRCode from 'react-native-qrcode-svg'

import { ApiError, api, type Commission, type QrTicket } from '../api'
import { useAuth } from '../auth'
import {
  Body,
  Button,
  Facts,
  Figure,
  Loading,
  Notice,
  Plate,
  Screen,
  Section,
} from '../components/ui'
import { confirmDestructive } from '../confirm'
import type { AppScreenProps } from '../navigation'
import { colors, radius, space, type } from '../theme'
import { StatusPill } from './CommissionsScreen'

/** Ask for a fresh code this many seconds before the current one lapses. */
const RENEW_MARGIN = 5

/**
 * G-07 — one collection request, and the code that proves it.
 *
 * The QR code is the only place in the app where a plate goes black. That is
 * deliberate: it is the one thing held up to another person's phone, it has to
 * be found instantly in a busy kitchen, and the dark plate makes the white
 * code jump off the screen.
 */
export function CommissionDetailScreen({
  navigation,
  route,
}: AppScreenProps<'CommissionDetail'>) {
  const { token } = useAuth()
  const { commissionId } = route.params

  const [commission, setCommission] = useState<Commission | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const [ticket, setTicket] = useState<QrTicket | null>(null)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const [qrProblem, setQrProblem] = useState<string | null>(null)
  const onScreen = useRef(true)

  const fetchTicket = useCallback(async () => {
    if (!token || !onScreen.current) return
    try {
      const fresh = await api.issueQr(token, commissionId)
      if (!onScreen.current) return
      setTicket(fresh)
      setSecondsLeft(fresh.expires_in)
      setQrProblem(null)
    } catch (e) {
      if (!onScreen.current) return
      setTicket(null)
      setQrProblem(e instanceof ApiError ? e.message : 'Could not get a code just now.')
    }
  }, [token, commissionId])

  const load = useCallback(async () => {
    if (!token) return
    try {
      const fresh = await api.getCommission(token, commissionId)
      if (!onScreen.current) return
      setCommission(fresh)
      setProblem(null)
      // The code belongs to this screen and this status, so it is fetched
      // here rather than in an effect that watches what we just set.
      if (fresh.status === 'onhold') await fetchTicket()
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e))
    }
  }, [token, commissionId, fetchTicket])

  useFocusEffect(
    useCallback(() => {
      onScreen.current = true
      void load()
      return () => {
        // Leaving the screen drops the code. It exists only while this
        // commission is being looked at — never on the home screen, never in
        // a list, and not left sitting in memory behind other screens.
        onScreen.current = false
        setTicket(null)
        setSecondsLeft(0)
      }
    }, [load]),
  )

  useEffect(() => {
    if (!ticket) return
    const id = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= RENEW_MARGIN) {
          void fetchTicket()
          return 0
        }
        return s - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [ticket, fetchTicket])

  async function withdraw() {
    const ok = await confirmDestructive({
      title: 'Withdraw this request?',
      message: 'Collectors will stop seeing it on their board.',
      confirmLabel: 'Withdraw',
      cancelLabel: 'Keep it',
    })
    if (!ok || !token) return
    setBusy(true)
    try {
      await api.deleteCommission(token, commissionId)
      navigation.goBack()
    } catch (e) {
      setProblem(e instanceof ApiError ? e.message : 'Could not withdraw it.')
      setBusy(false)
    }
  }

  if (!commission) {
    return (
      <Screen title="Collection" onBack={() => navigation.goBack()}>
        {problem ? <Notice tone="error">{problem}</Notice> : <Loading lines={2} />}
      </Screen>
    )
  }

  const onhold = commission.status === 'onhold'

  return (
    <Screen title={commission.location_name} onBack={() => navigation.goBack()}>
      {problem && <Notice tone="error">{problem}</Notice>}

      <Plate gap={space.md}>
        <View style={styles.head}>
          <View>
            <Text style={[type.small, styles.lede]}>Waiting to be collected</Text>
            <Figure
              value={
                Number.isInteger(commission.volume)
                  ? String(commission.volume)
                  : commission.volume.toFixed(1)
              }
              unit="litres"
            />
          </View>
        </View>
        <StatusPill status={commission.status} />
        <Body>{statusExplainer(commission)}</Body>
      </Plate>

      {onhold && (
        <View style={styles.qrPlate}>
          <Text style={[type.section, styles.qrTitle]}>Show this to the collector</Text>
          <Text style={[type.small, styles.qrBody]}>
            They scan it at the site to confirm the pickup. It changes every
            couple of minutes, so a screenshot will not work — show the screen.
          </Text>

          <View style={styles.qrBox}>
            {ticket ? (
              <QRCode
                value={ticket.token}
                size={196}
                color={colors.foreground}
                backgroundColor="#FFFFFF"
              />
            ) : qrProblem ? (
              <Text style={[type.small, styles.qrProblem]}>{qrProblem}</Text>
            ) : (
              <ActivityIndicator color={colors.foreground} />
            )}
          </View>

          {ticket && (
            <Text style={[type.small, styles.countdown]}>
              {secondsLeft > 0 ? `New code in ${secondsLeft}s` : 'Getting a new code…'}
            </Text>
          )}

          {qrProblem && (
            <Button
              label="Try again"
              tone="inverse"
              onPress={() => {
                setQrProblem(null)
                void fetchTicket()
              }}
            />
          )}
        </View>
      )}

      <Plate>
        <Facts
          items={[
            { label: 'Site', value: commission.location_name },
            { label: 'Requested', value: formatDate(commission.created_at) },
            ...(commission.location_address
              ? [{ label: 'Address', value: commission.location_address }]
              : []),
            ...(commission.collector_name
              ? [{ label: 'Collector', value: commission.collector_name }]
              : []),
            ...(commission.collector_phone
              ? [{ label: 'Their phone', value: commission.collector_phone }]
              : []),
          ]}
        />
      </Plate>

      {onhold ? (
        <Section heading="Change this request">
          <Button
            label="Edit the amount or site"
            tone="secondary"
            icon={Pencil}
            onPress={() => navigation.navigate('CommissionForm', { commissionId })}
          />
          <Button
            label="Withdraw request"
            tone="danger"
            icon={Trash2}
            busy={busy}
            onPress={() => void withdraw()}
          />
        </Section>
      ) : (
        <Notice tone="info">
          A collector has taken this on, so the amount and site are fixed now.
        </Notice>
      )}
    </Screen>
  )
}

function statusExplainer(c: Commission): string {
  switch (c.status) {
    case 'onhold':
      return 'Collectors near your site can see this and take it on.'
    case 'accepted':
      return `${c.collector_name ?? 'A collector'} is coming for it.`
    case 'cancelled':
      return 'This request was withdrawn.'
    case 'finished':
      return 'The oil was collected.'
  }
}

function formatDate(value: string): string {
  return new Date(value).toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  lede: { color: colors.inkMuted },

  qrPlate: {
    alignItems: 'center',
    gap: space.sm,
    padding: space.lg,
    borderRadius: radius.xl,
    backgroundColor: colors.foreground,
  },
  qrTitle: { color: colors.onInk, textAlign: 'center' },
  qrBody: { color: colors.onInkMuted, textAlign: 'center' },
  qrBox: {
    width: 228,
    height: 228,
    marginVertical: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: radius.md,
    padding: space.md,
  },
  qrProblem: { color: colors.urgent, textAlign: 'center' },
  countdown: { color: colors.onInkMuted },
})
