import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs'
import type { CompositeScreenProps } from '@react-navigation/native'
import type { NativeStackScreenProps } from '@react-navigation/native-stack'

import type { CodeChallenge, Role } from './api'

/** Screens shown while signed out (M-01 → M-03 → M-04). */
export type AuthStackParamList = {
  Welcome: undefined
  Login: undefined
  Signup: undefined
  Code: {
    phoneNumber: string
    purpose: CodeChallenge['purpose']
    resendIn: number
    debugCode?: string | null
    /** Only for the message on M-04 after a sign-up. */
    role?: Role
  }
}

/**
 * The places you can always get back to, in one tap, from anywhere.
 *
 * A site owner and a collector do different jobs, so each sees their own set:
 * the navigator mounts only the tabs for the signed-in role. Every tab keeps
 * its own scroll position, filters and part-filled forms while you are in
 * another one.
 */
export type TabParamList = {
  // Site owner
  Home: undefined
  Commissions: undefined
  Locations: undefined
  // Collector
  AvailableWork: undefined
  MyRoute: undefined
  // Both
  Account: undefined
}

/**
 * Screens pushed over the tabs. These are the ones that want the whole screen:
 * a form, a map you drive by, a QR code held up to a collector.
 */
export type AppStackParamList = {
  PendingReview: undefined
  Rejected: undefined
  Tabs: undefined

  LocationForm: { locationId?: string }
  CommissionForm: { commissionId?: string }
  CommissionDetail: { commissionId: string }

  JobDetail: { commissionId: string }
  Drive: { commissionId: string }
}

export type AuthScreenProps<T extends keyof AuthStackParamList> =
  NativeStackScreenProps<AuthStackParamList, T>

export type AppScreenProps<T extends keyof AppStackParamList> =
  NativeStackScreenProps<AppStackParamList, T>

/** A tab screen can also push onto the stack above it. */
export type TabScreenProps<T extends keyof TabParamList> = CompositeScreenProps<
  BottomTabScreenProps<TabParamList, T>,
  NativeStackScreenProps<AppStackParamList>
>
