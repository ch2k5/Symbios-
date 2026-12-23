import Constants from 'expo-constants'
import { Platform } from 'react-native'

const API_PORT = 8000

/**
 * Where the backend lives, in order of preference:
 *
 *  1. EXPO_PUBLIC_API_URL  - always wins; the only option for a real server.
 *  2. The machine running Metro. In development Expo tells the app which host
 *     served the bundle, and that is the same machine running docker compose.
 *     This is what makes a physical phone work with no configuration: it gets
 *     the laptop's LAN address, not "localhost" (the phone itself) and not
 *     10.0.2.2 (which only means anything inside an Android emulator).
 *  3. A platform guess, for the simulators, where Metro's host is unhelpful.
 */
function metroHost(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ??
    // Older/Expo Go shapes of the same value.
    (Constants.expoGoConfig as { debuggerHost?: string } | undefined)
      ?.debuggerHost ??
    (Constants.manifest2 as { extra?: { expoGo?: { debuggerHost?: string } } }
      | undefined)?.extra?.expoGo?.debuggerHost

  if (!hostUri) return null

  // "192.168.1.10:8081" or "[::1]:8081" -> host part only.
  const host = hostUri.startsWith('[')
    ? hostUri.slice(0, hostUri.indexOf(']') + 1)
    : hostUri.split(':')[0]

  if (!host || host === 'localhost' || host === '127.0.0.1') return null
  return host
}

/**
 * On the web the page itself tells us where it came from, and that is the one
 * address we know the device can reach: open the Metro link on a phone and the
 * page is served from the computer's LAN address, so the API is at that same
 * host. Metro's hostUri is not available on web, and falling back to
 * `localhost` there is wrong — on a phone, localhost is the phone.
 */
function webHost(): string | null {
  if (Platform.OS !== 'web') return null

  const host = globalThis.location?.hostname
  if (!host || host === 'localhost' || host === '127.0.0.1') return null

  // A bare IPv6 address has to go back inside brackets to form a URL.
  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host
}

function resolveBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_URL
  if (fromEnv) return fromEnv.replace(/\/+$/, '')

  const host = webHost() ?? metroHost()
  if (host) return `http://${host}:${API_PORT}`

  // Simulators only: the Android emulator reaches the host through 10.0.2.2,
  // the iOS simulator shares the Mac's localhost.
  return Platform.OS === 'android'
    ? `http://10.0.2.2:${API_PORT}`
    : `http://localhost:${API_PORT}`
}

export const BASE_URL = resolveBaseUrl()

export type Role = 'site_owner' | 'collector'
export type ReviewStatus = 'reviewed' | 'accepted' | 'rejected'

export type Account = {
  id: string
  role: Role
  phone_number: string
  first_name: string
  last_name: string
  is_active: boolean
  created_at: string
  review_status: ReviewStatus | null
  review_reason: string | null
  site_x: number | null
  site_y: number | null
  licenseplate: string | null
}

export type CodeChallenge = {
  phone_number: string
  purpose: 'signup' | 'login'
  expires_in: number
  resend_in: number
  debug_code: string | null
}

export type SessionResponse = {
  access_token: string
  token_type: 'bearer'
  expires_in: number
  account: Account
}

export type SignupPayload = {
  phone_number: string
  role: Role
  first_name: string
  last_name: string
  licenseplate?: string | null
  site_x?: number | null
  site_y?: number | null
}

/** An error the UI can show: a message, plus per-field messages when given. */
export type SiteLocation = {
  id: string
  name: string
  formatted_address: string | null
  google_place_id: string | null
  latitude: number
  longitude: number
  created_at: string
  commission_count: number
}

export type LocationInput = {
  name: string
  formatted_address?: string | null
  google_place_id?: string | null
  latitude: number
  longitude: number
}

export type CommissionStatus = 'onhold' | 'accepted' | 'cancelled' | 'finished'

export type Commission = {
  id: string
  status: CommissionStatus
  volume: number
  location_id: string
  location_name: string
  location_address: string | null
  latitude: number
  longitude: number
  collector_id: string | null
  collector_name: string | null
  collector_phone: string | null
  created_at: string
  updated_at: string
}

export type OpenCommission = {
  id: string
  volume: number
  created_at: string
  location_id: string
  location_name: string
  location_address: string | null
  latitude: number
  longitude: number
  owner_name: string
  /** Straight-line metres from where the collector was when this was read. */
  distance_m: number
}

export type DrivingRoute = {
  /** "road" when a routing service answered, "estimate" for a straight line. */
  source: 'road' | 'estimate'
  distance_m: number
  duration_s: number
  /** [[latitude, longitude], ...] */
  points: [number, number][]
  destination_latitude: number
  destination_longitude: number
}

export type QrTicket = {
  token: string
  expires_at: string
  expires_in: number
  commission_id: string
}

export class ApiError extends Error {
  status: number
  fields: Record<string, string>

  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.fields = fields
  }
}

async function request<T>(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<T> {
  const { token, headers, ...rest } = init

  let res: Response
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    })
  } catch {
    // fetch() reports a blocked CORS request exactly like an unreachable host,
    // so on web say both out loud rather than guessing wrong.
    if (!__DEV__) {
      throw new ApiError(0, 'No connection. Check your network and try again.')
    }
    // Order these by how often each is actually the cause. A dropped
    // connection says nothing about why, so do not assert one.
    const where =
      Platform.OS === 'web'
        ? `Could not reach the API at ${BASE_URL}. Most often the backend is ` +
          `restarting or stopped — try "docker compose ps" and retry. If it is ` +
          `up, the browser may have blocked the request: a backend log line ` +
          `"OPTIONS ... 400" would mean this page's origin is not allowed.`
        : `Could not reach the API at ${BASE_URL}. Check the backend is ` +
          `running, and that this device can reach that address — on a real ` +
          `phone it must be your computer's LAN address, not localhost. ` +
          `EXPO_PUBLIC_API_URL overrides it.`
    throw new ApiError(0, where)
  }

  if (res.status === 204) return undefined as T

  const text = await res.text()
  let body: any = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = null
  }

  if (!res.ok) {
    const detail =
      typeof body?.detail === 'string'
        ? body.detail
        : `Something went wrong (${res.status}).`
    throw new ApiError(res.status, detail, body?.fields ?? {})
  }

  return body as T
}

/**
 * Query string from the parts that are actually set. An empty or absent
 * filter must be left out, not sent blank: the API validates enums and
 * numbers, and a blank value is a 422 rather than "no filter".
 */
function query(params: Record<string, string | number | null | undefined>): string {
  const parts: string[] = []
  for (const [key, value] of Object.entries(params)) {
    if (value === null || value === undefined || value === '') continue
    parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
  }
  return parts.join('&')
}

export const api = {
  health: () =>
    request<{ status: string; database: string; replica: string; broker: string }>(
      '/health',
    ),

  signup: (payload: SignupPayload) =>
    request<CodeChallenge>('/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (phone_number: string) =>
    request<CodeChallenge>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ phone_number }),
    }),

  resend: (phone_number: string) =>
    request<CodeChallenge>('/auth/resend', {
      method: 'POST',
      body: JSON.stringify({ phone_number }),
    }),

  verify: (phone_number: string, code: string) =>
    request<SessionResponse>('/auth/verify', {
      method: 'POST',
      body: JSON.stringify({ phone_number, code }),
    }),

  me: (token: string) => request<Account>('/auth/me', { token }),

  // ------------------------------------------------------------ locations

  listLocations: (token: string) =>
    request<SiteLocation[]>('/locations', { token }),

  createLocation: (token: string, body: LocationInput) =>
    request<SiteLocation>('/locations', {
      token,
      method: 'POST',
      body: JSON.stringify(body),
    }),

  updateLocation: (token: string, id: string, body: LocationInput) =>
    request<SiteLocation>(`/locations/${id}`, {
      token,
      method: 'PUT',
      body: JSON.stringify(body),
    }),

  deleteLocation: (token: string, id: string) =>
    request<void>(`/locations/${id}`, { token, method: 'DELETE' }),

  // ---------------------------------------------------------- commissions

  listCommissions: (token: string) =>
    request<Commission[]>('/commissions', { token }),

  getCommission: (token: string, id: string) =>
    request<Commission>(`/commissions/${id}`, { token }),

  createCommission: (token: string, locationId: string, volume: number) =>
    request<Commission>('/commissions', {
      token,
      method: 'POST',
      body: JSON.stringify({ location_id: locationId, volume }),
    }),

  updateCommission: (
    token: string,
    id: string,
    body: { location_id?: string; volume?: number },
  ) =>
    request<Commission>(`/commissions/${id}`, {
      token,
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  deleteCommission: (token: string, id: string) =>
    request<void>(`/commissions/${id}`, { token, method: 'DELETE' }),

  // ------------------------------------------------------------- collector

  available: (
    token: string,
    where: { lat: number; lng: number },
    filters: { radius_km: number; min_volume?: number | null; max_volume?: number | null },
  ) =>
    request<OpenCommission[]>(
      `/collector/available?${query({
        lat: where.lat,
        lng: where.lng,
        radius_km: filters.radius_km,
        min_volume: filters.min_volume,
        max_volume: filters.max_volume,
      })}`,
      { token },
    ),

  acceptCommission: (token: string, id: string, where: { lat: number; lng: number }) =>
    request<OpenCommission>(
      `/collector/commissions/${id}/accept?${query({ lat: where.lat, lng: where.lng })}`,
      { method: 'POST', token },
    ),

  routeTo: (token: string, id: string, where: { lat: number; lng: number }) =>
    request<DrivingRoute>(
      `/collector/commissions/${id}/route?${query({ lat: where.lat, lng: where.lng })}`,
      { token },
    ),

  myCollections: (token: string, where: { lat: number; lng: number }) =>
    request<OpenCommission[]>(
      `/collector/mine?${query({ lat: where.lat, lng: where.lng })}`,
      { token },
    ),

  issueQr: (token: string, id: string) =>
    request<QrTicket>(`/commissions/${id}/qr`, { token, method: 'POST' }),

  registerPushToken: (authToken: string, token: string, platform: string) =>
    request<void>('/auth/push-token', {
      token: authToken,
      method: 'PUT',
      body: JSON.stringify({ token, platform }),
    }),

  forgetPushToken: (authToken: string, token: string) =>
    request<void>('/auth/push-token', {
      token: authToken,
      method: 'DELETE',
      body: JSON.stringify({ token }),
    }),
}
