import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { useAuth } from '../auth'
import { QatraLogo } from '../components/QatraLogo'
import { Button, LinkButton, Notice, Screen } from '../components/ui'
import { formatPhoneDisplay } from '../phone'
import { colors, radius, space, type } from '../theme'

const ROLE_LABEL: Record<string, string> = {
  site_owner: 'Site owner',
  collector: 'Collector',
}

/**
 * Shown while is_active is false: the account exists but cannot be used yet.
 *
 * An ink screen, because waiting is not the app — it is the door to it, and
 * nobody should mistake this for a page they can get work done on.
 */
export function PendingReviewScreen() {
  const { account, refresh, signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)

  const onCheck = useCallback(async () => {
    setBusy(true)
    setProblem(null)
    try {
      await refresh()
      setChecked(true)
    } catch {
      setProblem('Could not check right now. Try again in a moment.')
    } finally {
      setBusy(false)
    }
  }, [refresh])

  if (!account) return null

  return (
    <Screen tone="ink" title="Under review">
      <View style={styles.head}>
        <QatraLogo size={56} color={colors.paint} />
        <Text style={[type.title, styles.headline]}>
          A supervisor is checking your details
        </Text>
        <Text style={[type.body, styles.lede]}>
          You can use Qatra as soon as the account is accepted, usually within
          one working day. Close the app if you like — this screen updates on
          its own, and we send a notification when there is an answer.
        </Text>
      </View>

      {problem && <Notice tone="error">{problem}</Notice>}
      {!problem && checked && (
        <Notice tone="info">Still under review. Nothing to do yet.</Notice>
      )}

      <View style={styles.card}>
        <Row label="Name" value={`${account.first_name} ${account.last_name}`} />
        <Row label="Phone" value={formatPhoneDisplay(account.phone_number)} />
        <Row label="Role" value={ROLE_LABEL[account.role] ?? account.role} />
        {account.licenseplate && <Row label="Licence plate" value={account.licenseplate} />}
      </View>

      <View style={styles.actions}>
        <Button label="Check again" busy={busy} onPress={() => void onCheck()} />
        <LinkButton label="Sign out" dark onPress={() => void signOut()} disabled={busy} />
      </View>

      <Text style={[type.small, styles.footnote]}>
        Longer than two working days? Call support on 0800 00 00 00.
      </Text>
    </Screen>
  )
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={[type.small, styles.rowLabel]}>{label}</Text>
      <Text style={[type.bodyStrong, styles.rowValue]}>{value}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  head: { gap: space.sm, marginTop: space.md, marginBottom: space.sm },
  headline: { color: colors.onInk },
  lede: { color: colors.onInkMuted },
  card: {
    borderRadius: radius.lg,
    backgroundColor: 'rgba(255,255,255,0.07)',
    padding: space.md,
    gap: space.sm,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  rowLabel: { color: colors.onInkMuted },
  rowValue: { color: colors.onInk, flexShrink: 1, textAlign: 'right' },
  actions: { gap: space.xs, marginTop: 'auto' },
  footnote: { color: colors.onInkMuted, textAlign: 'center' },
})
