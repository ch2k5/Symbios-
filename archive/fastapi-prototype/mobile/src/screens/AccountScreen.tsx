import { useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { useAuth } from '../auth'
import { QatraLogo } from '../components/QatraLogo'
import {
  Body,
  Button,
  Facts,
  Plate,
  Screen,
  Section,
  StatusTag,
} from '../components/ui'
import { confirmDestructive } from '../confirm'
import type { TabScreenProps } from '../navigation'
import { formatPhoneDisplay } from '../phone'
import { colors, space, type } from '../theme'

/**
 * Who you are signed in as, and the way out.
 *
 * Signing out used to sit at the bottom of the dashboard, next to the things
 * people actually came to do. It belongs here, where nobody reaches it by
 * accident, and it asks first because the next sign-in needs a code by SMS.
 */
export function AccountScreen(_props: TabScreenProps<'Account'>) {
  const { account, signOut } = useAuth()
  const [busy, setBusy] = useState(false)
  if (!account) return null

  const collector = account.role === 'collector'

  const leave = async () => {
    const yes = await confirmDestructive({
      title: 'Sign out?',
      message: 'You will need a code by SMS to sign back in on this phone.',
      confirmLabel: 'Sign out',
    })
    if (!yes) return
    setBusy(true)
    await signOut()
  }

  return (
    <Screen title="Account">
      <Plate gap={space.md}>
        <View style={styles.head}>
          <QatraLogo size={40} />
          <View style={styles.name}>
            <Text style={[type.title, { color: colors.ink }]} numberOfLines={2}>
              {account.first_name} {account.last_name}
            </Text>
            <StatusTag
              label={collector ? 'Collector' : 'Site owner'}
              tone="active"
            />
          </View>
        </View>

        <Facts
          items={[
            { label: 'Phone', value: formatPhoneDisplay(account.phone_number) },
            ...(collector && account.licenseplate
              ? [{ label: 'Vehicle', value: account.licenseplate }]
              : []),
          ]}
        />
      </Plate>

      <Section heading="Your data">
        <Plate gap={space.sm}>
          <Body>
            {collector
              ? 'Your location is used to show collections near you and to draw the way there. It is read while this screen is open, never in the background.'
              : 'A collector sees a site’s address and the volume you asked them to pick up. Nothing else about you is shared with them.'}
          </Body>
        </Plate>
      </Section>

      <Button label="Sign out" tone="danger" busy={busy} onPress={() => void leave()} />
    </Screen>
  )
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  name: { flex: 1, gap: 6, alignItems: 'flex-start' },
})
