import * as SecureStore from 'expo-secure-store'
import { Platform } from 'react-native'

/**
 * Token storage.
 *
 * Native: the keychain / keystore, via expo-secure-store.
 * Web: localStorage, because SecureStore has no web implementation. Expo Web
 * is only used to preview screens during development, never to ship.
 */
export const tokenStore = {
  async get(key: string): Promise<string | null> {
    if (Platform.OS === 'web') {
      try {
        return globalThis.localStorage?.getItem(key) ?? null
      } catch {
        return null
      }
    }
    return SecureStore.getItemAsync(key)
  },

  async set(key: string, value: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        globalThis.localStorage?.setItem(key, value)
      } catch {
        /* private mode */
      }
      return
    }
    await SecureStore.setItemAsync(key, value)
  },

  async remove(key: string): Promise<void> {
    if (Platform.OS === 'web') {
      try {
        globalThis.localStorage?.removeItem(key)
      } catch {
        /* private mode */
      }
      return
    }
    await SecureStore.deleteItemAsync(key)
  },
}
