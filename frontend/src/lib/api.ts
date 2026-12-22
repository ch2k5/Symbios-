export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly field: string | null
  readonly params: Record<string, unknown>
  constructor(status: number, code: string, field: string | null = null, params: Record<string, unknown> = {}) {
    super(code)
    this.status = status
    this.code = code
    this.field = field
    this.params = params
  }
}
/** The server could not be reached. The data is still with the user. */
export class OfflineError extends Error {}

const TOKEN = 'oilflow.token'
let token = localStorage.getItem(TOKEN)
let onSignedOut = () => {}

export const getToken = () => token
export function setToken(value: string | null) {
  token = value
  if (value) localStorage.setItem(TOKEN, value)
  else localStorage.removeItem(TOKEN)
}
export function whenSignedOut(fn: () => void) {
  onSignedOut = fn
}

async function send(path: string, method: string, body?: unknown): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`/api/${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Token ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new OfflineError()
  }
  const type = response.headers.get('Content-Type') ?? ''
  if (!response.ok && !type.includes('json')) {
    // Not an answer from our server: a proxy says that the server cannot be reached.
    const proxy = [502, 503, 504].includes(response.status) || (response.status === 500 && !type.includes('html'))
    if (proxy) throw new OfflineError()
    throw new ApiError(response.status, 'unknown')
  }
  if (!response.ok) {
    const data = await response.json()
    if (response.status === 401 && token) onSignedOut()
    throw new ApiError(response.status, data.code ?? 'unknown', data.field, data.params)
  }
  return response
}

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await send(path, method, body)
  return response.status === 204 ? (undefined as T) : response.json()
}

export async function download(path: string, name: string) {
  const blob = await (await send(path, 'GET')).blob()
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}

export function query(params: Record<string, string | number | undefined>) {
  const used = Object.entries(params).filter(([, v]) => v !== undefined && v !== '')
  return used.length ? `?${new URLSearchParams(used.map(([k, v]) => [k, String(v)]))}` : ''
}
