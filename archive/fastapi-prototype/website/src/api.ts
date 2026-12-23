const BASE = import.meta.env.VITE_API_URL ?? '/api'

export type Role = 'site_owner' | 'collector'
export type ReviewStatus = 'reviewed' | 'accepted' | 'rejected'

export type Health = {
  status: string
  database: string
  replica: string
  broker: string
}

export type RequestRow = {
  user_id: string
  role: Role
  status: ReviewStatus
  reason: string | null
  created_at: string
  decided_at: string | null
  phone_number: string
  first_name: string
  last_name: string
  is_active: boolean
}

export type RequestDetail = RequestRow & {
  account_created_at: string
  licenseplate: string | null
  site_x: number | null
  site_y: number | null
}

export type Page<T> = {
  items: T[]
  total: number
  limit: number
  offset: number
}

export type Counts = Record<string, number>

export type ListParams = {
  status?: ReviewStatus | ''
  role?: Role | ''
  q?: string
  sort?: 'created_at' | 'name' | 'status'
  order?: 'asc' | 'desc'
  limit?: number
  offset?: number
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
  init: RequestInit & { token?: string | null } = {},
): Promise<T> {
  const { token, headers, ...rest } = init

  let res: Response
  try {
    res = await fetch(`${BASE}${path}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'X-Admin-Token': token } : {}),
        ...headers,
      },
    })
  } catch {
    throw new ApiError(0, 'Cannot reach the API.')
  }

  if (res.status === 204) return undefined as T

  const text = await res.text()
  let body: unknown = null
  try {
    body = text ? JSON.parse(text) : null
  } catch {
    body = null
  }

  if (!res.ok) {
    const payload = body as { detail?: string; fields?: Record<string, string> } | null
    throw new ApiError(
      res.status,
      typeof payload?.detail === 'string'
        ? payload.detail
        : `Request failed (${res.status}).`,
      payload?.fields ?? {},
    )
  }

  return body as T
}

function query(params: ListParams): string {
  const search = new URLSearchParams()
  if (params.status) search.set('status', params.status)
  if (params.role) search.set('role', params.role)
  if (params.q?.trim()) search.set('q', params.q.trim())
  if (params.sort) search.set('sort', params.sort)
  if (params.order) search.set('order', params.order)
  search.set('limit', String(params.limit ?? 25))
  search.set('offset', String(params.offset ?? 0))
  return search.toString()
}

export const api = {
  health: () => request<Health>('/health'),

  listRequests: (token: string, params: ListParams) =>
    request<Page<RequestRow>>(`/admin/requests?${query(params)}`, { token }),

  counts: (token: string) => request<Counts>('/admin/requests/counts', { token }),

  getRequest: (token: string, userId: string) =>
    request<RequestDetail>(`/admin/requests/${userId}`, { token }),

  decide: (
    token: string,
    userId: string,
    status: 'accepted' | 'rejected',
    reason?: string,
  ) =>
    request<unknown>(`/admin/requests/${userId}/decision`, {
      token,
      method: 'POST',
      body: JSON.stringify({ status, reason: reason ?? null }),
    }),
}

/** `0712345678` -> `07 12 34 56 78`. */
export function formatPhone(value: string): string {
  const d = value.replace(/\D/g, '')
  if (d.length !== 10) return value
  return `${d.slice(0, 2)} ${d.slice(2, 4)} ${d.slice(4, 6)} ${d.slice(6, 8)} ${d.slice(8, 10)}`
}

export function formatDate(value: string | null): string {
  if (!value) return '—'
  const d = new Date(value)
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export const ROLE_LABEL: Record<Role, string> = {
  site_owner: 'Site owner',
  collector: 'Collector',
}

export const STATUS_LABEL: Record<ReviewStatus, string> = {
  reviewed: 'Awaiting review',
  accepted: 'Enabled',
  rejected: 'Disabled',
}
