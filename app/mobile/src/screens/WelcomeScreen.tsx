import { StyleSheet, Text, View } from 'react-native'

import { BASE_URL } from '../api'
import { QatraLogo } from '../components/QatraLogo'
import { Button, Screen } from '../components/ui'
import type { AuthScreenProps } from '../navigation'
import { colors, space, type } from '../theme'

/**
 * M-01 — the way in.
 *
 * The only full sheet of yellow in the app. Everywhere else the paint is
 * rationed, which is what makes this screen feel like arriving somewhere.
 */
export function WelcomeScreen({ navigation }: AuthScreenProps<'Welcome'>) {
  return (
    <Screen tone="brand" scroll={false}>
      <View style={styles.brand}>
        <QatraLogo size={128} />
        <Text style={[type.hero, styles.name]}>Qatra</Text>
        <Text style={[type.body, styles.tagline]}>
          Used cooking oil, collected and accounted for.
        </Text>
      </View>

      <View style={styles.actions}>
        <Button
          label="Sign in"
          tone="inverse"
          big
          onPress={() => navigation.navigate('Login')}
        />
        <Button
          label="Create an account"
          tone="secondary"
          onPress={() => navigation.navigate('Signup')}
        />
        {__DEV__ && <Text style={styles.devUrl}>API: {BASE_URL}</Text>}
      </View>
    </Screen>
  )
}

const styles = StyleSheet.create({
  brand: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm },
  name: { color: colors.ink },
  tagline: { color: colors.ink, textAlign: 'center', opacity: 0.75 },
  actions: { gap: space.sm, paddingBottom: space.sm },
  devUrl: {
    ...type.tiny,
    color: colors.ink,
    opacity: 0.5,
    textAlign: 'center',
    marginTop: space.xs,
  },
})
