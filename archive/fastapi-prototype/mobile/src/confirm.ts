import { Alert, Platform } from 'react-native'

/**
 * Ask before something destructive.
 *
 * `Alert.alert` is a no-op on react-native-web, so a confirmation written
 * only with it would silently do nothing in a browser — the button would
 * appear dead. This resolves to the platform's own dialog instead.
 */
export function confirmDestructive(options: {
  title: string
  message: string
  confirmLabel: string
  cancelLabel?: string
}): Promise<boolean> {
  const { title, message, confirmLabel, cancelLabel = 'Cancel' } = options

  if (Platform.OS === 'web') {
    return Promise.resolve(
      typeof globalThis.confirm === 'function'
        ? globalThis.confirm(`${title}\n\n${message}`)
        : false,
    )
  }

  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: cancelLabel, style: 'cancel', onPress: () => resolve(false) },
      {
        text: confirmLabel,
        style: 'destructive',
        onPress: () => resolve(true),
      },
    ])
  })
}
