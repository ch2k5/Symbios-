const BASE = import.meta.env.VITE_API_URL ?? '/api'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText}`)
  }
  return (await res.json()) as T
}

export type Item = {
  id: number
  name: string
  description: string | null
  created_at: string
}

export type TaskRef = { task_id: string }

export type TaskStatus = {
  task_id: string
  state: string
  result: unknown | null
}

export const api = {
  health: () =>
    request<{ status: string; database: string; replica: string; broker: string }>(
      '/health',
    ),
  listItems: () => request<Item[]>('/items'),
  createItem: (body: { name: string; description?: string }) =>
    request<Item>('/items', { method: 'POST', body: JSON.stringify(body) }),
  enqueueReport: (itemId: number) =>
    request<TaskRef>(`/items/${itemId}/report`, { method: 'POST' }),
  taskStatus: (taskId: string) => request<TaskStatus>(`/tasks/${taskId}`),
}
