import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type Item, type TaskStatus } from './api'
import './App.css'

export default function App() {
  const [items, setItems] = useState<Item[]>([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [task, setTask] = useState<TaskStatus | null>(null)
  const pollRef = useRef<number | null>(null)

  const refresh = useCallback(async () => {
    try {
      setItems(await api.listItems())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => () => {
    if (pollRef.current) window.clearInterval(pollRef.current)
  }, [])

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return
    try {
      await api.createItem({ name: name.trim(), description: description.trim() || undefined })
      setName('')
      setDescription('')
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function onReport(itemId: number) {
    try {
      const { task_id } = await api.enqueueReport(itemId)
      setTask({ task_id, state: 'PENDING', result: null })
      if (pollRef.current) window.clearInterval(pollRef.current)
      pollRef.current = window.setInterval(async () => {
        const status = await api.taskStatus(task_id)
        setTask(status)
        if (status.state === 'SUCCESS' || status.state === 'FAILURE') {
          if (pollRef.current) window.clearInterval(pollRef.current)
          pollRef.current = null
        }
      }, 1000)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <main className="app">
      <header>
        <h1>Symbios</h1>
        <p className="subtitle">React + nginx &rarr; FastAPI &rarr; Celery / RabbitMQ / Postgres</p>
      </header>

      {error && <div className="error">API error: {error}</div>}

      <section className="card">
        <h2>New item</h2>
        <form onSubmit={onCreate}>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name"
            required
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description (optional)"
          />
          <button type="submit">Create</button>
        </form>
      </section>

      <section className="card">
        <h2>Items</h2>
        {loading ? (
          <p>Loading&hellip;</p>
        ) : items.length === 0 ? (
          <p>No items yet.</p>
        ) : (
          <ul className="items">
            {items.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.name}</strong>
                  {item.description && <span className="desc"> — {item.description}</span>}
                </div>
                <button onClick={() => onReport(item.id)}>Queue report</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {task && (
        <section className="card">
          <h2>Background task</h2>
          <p>
            <code>{task.task_id}</code> — <strong>{task.state}</strong>
          </p>
          {task.result != null && <pre>{JSON.stringify(task.result, null, 2)}</pre>}
        </section>
      )}
    </main>
  )
}
