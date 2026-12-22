import Constants from 'expo-constants'
import * as Device from 'expo-device'
import * as Notifications from 'expo-notifications'
// Named: the enum reaches the package root through `export *`, which the
// import/namespace lint rule cannot follow.
import { AndroidImportance } from 'expo-notifications'
import { Platform } from 'react-native'

import { api } from './api'

/**
 * Push registration.
 *
 * Caveat worth knowing: Expo Go cannot receive push notifications on recent
 * SDKs, and the web has no Expo push at all. Registration simply returns null
 * there and the app falls back to polling, so the review result still arrives
 * — just not instantly. To see real pushes, use a development build
 * (`npx expo run:android`) or an EAS build.
 */

// A notification that arrives while the app is open should still be seen.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export type DecisionPayload = {
  type?: string
  decision?: 'accepted' | 'rejected'
  user_id?: string
}

/**
 * The EAS project id. getExpoPushTokenAsync() rejects with
 * ERR_NOTIFICATIONS_NO_EXPERIENCE_ID when it is missing, so check first
 * rather than catching. It appears once `eas init` has been run.
 */
function projectId(): string | null {
  const extra = Constants.expoConfig?.extra as
    | { eas?: { projectId?: string } }
    | undefined
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId ?? null
}

/** True when this build can actually receive a push. */
export function pushSupported(): boolean {
  return Platform.OS !== 'web' && Device.isDevice && projectId() !== null
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Account updates',
    importance: AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#FFD600',
  })
}

/**
 * Ask for permission, get the Expo token, and hand it to the API.
 * Returns the token, or null when push is unavailable or refused.
 */
export async function registerForPush(authToken: string): Promise<string | null> {
  const project = projectId()
  if (Platform.OS === 'web' || !Device.isDevice || !project) {
    // Simulator, web, or no EAS project yet. The app polls instead.
    return null
  }

  try {
    await ensureAndroidChannel()

    const existing = await Notifications.getPermissionsAsync()
    let granted = existing.granted
    if (!granted && existing.canAskAgain) {
      granted = (await Notifications.requestPermissionsAsync()).granted
    }
    if (!granted) return null

    const { data: token } = await Notifications.getExpoPushTokenAsync({
      projectId: project,
    })
    if (!token) return null

    await api.registerPushToken(authToken, token, Platform.OS)
    return token
  } catch (e) {
    // Never let notifications break sign-in.
    console.warn('push registration failed', e)
    return null
  }
}

export async function unregisterPush(
  authToken: string,
  token: string | null,
): Promise<void> {
  if (!token) return
  try {
    await api.forgetPushToken(authToken, token)
  } catch {
    /* signing out matters more than tidying up */
  }
}

/** Fires for a notification received while the app is in the foreground. */
export function onNotification(handler: (data: DecisionPayload) => void) {
  const received = Notifications.addNotificationReceivedListener((n) =>
    handler((n.request.content.data ?? {}) as DecisionPayload),
  )
  const tapped = Notifications.addNotificationResponseReceivedListener((r) =>
    handler((r.notification.request.content.data ?? {}) as DecisionPayload),
  )
  return () => {
    received.remove()
    tapped.remove()
  }
}
