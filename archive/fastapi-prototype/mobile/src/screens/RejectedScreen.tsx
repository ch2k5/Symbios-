import { Linking, StyleSheet, Text, View } from 'react-native'

import { Phone } from 'lucide-react-native'

import { useAuth } from '../auth'
import { Button, Notice, Screen } from '../components/ui'
import { colors, space, type } from '../theme'

/** Shown when the review ended in a rejection (requests.status = rejected). */
export function RejectedScreen() {
  const { account, signOut } = useAuth()

  return (
    <Screen tone="ink" title="Not accepted">
      <View style={styles.head}>
        <Text style={[type.title, styles.headline]}>This account was not accepted</Text>
        <Text style={[type.body, styles.lede]}>
          A supervisor reviewed your details and did not accept the account.
          Support can tell you what to correct before applying again.
        </Text>
      </View>

      {account?.review_reason && (
        <Notice tone="warn" title="Reason given">
          {account.review_reason}
        </Notice>
      )}

      <View style={styles.actions}>
        <Button
          label="Call support"
          icon={Phone}
          onPress={() => void Linking.openURL('tel:0800000000')}
        />
        <Button label="Sign out" tone="secondary" onPress={() => void signOut()} />
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  head: { gap: space.sm, marginTop: space.md },
  headline: { color: colors.onInk },
  lede: { color: colors.onInkMuted },
  actions: { gap: space.sm, marginTop: 'auto' },
})
