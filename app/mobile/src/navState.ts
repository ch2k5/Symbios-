import { tokenStore } from './storage'

const KEY = 'qatra.nav_state'

/**
 * Where you were, kept across a reload.
 *
 * On the web a refresh tears the whole app down, which used to drop you back
 * at the first screen and lose whatever you had half-filled. React Navigation
 * will restore itself from a saved state, so we hand it back the last one.
 *
 * Expo Go and a dev reload do the same thing on a phone, so this is saved
 * there too. It is only ever navigation — which screen, which tab, which id —
 * never anything typed into a field, and it is thrown away on sign-out so the
 * next person to use the phone does not land inside someone else's account.
 */

/** Big enough for a tab plus a pushed screen; past that, something is wrong. */
const LIMIT = 8_000

export const navState = {
  async load(): Promise<object | undefined> {
    try {
      const raw = await tokenStore.get(KEY)
      if (!raw) return undefined
      const parsed: unknown = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? (parsed as object) : undefined
    } catch {
      // A state we cannot read is worse than none: start clean.
      return undefined
    }
  },

  async save(state: object | undefined): Promise<void> {
    try {
      if (!state) return
      const raw = JSON.stringify(state)
      if (raw.length > LIMIT) return
      await tokenStore.set(KEY, raw)
    } catch {
      /* storage full or unavailable; losing the position is survivable */
    }
  },

  async clear(): Promise<void> {
    try {
      await tokenStore.remove(KEY)
    } catch {
      /* nothing to do */
    }
  },
}
