import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { api, type Counts, type Health } from '../api'
import { useSession } from '../session'

const LABELS: Record<keyof Health, string> = {
  status: 'Overall',
  database: 'Postgres primary (read-write)',
  replica: 'Postgres replica (read-only)',
  broker: 'RabbitMQ',
}

export function OverviewPage() {
  const { token } = useSession()
  const [health, setHealth] = useState<Health | null>(null)
  const [counts, setCounts] = useState<Counts>({})
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    setLoading(true)
    try {
      const [h, c] = await Promise.all([
        api.health(),
        token ? api.counts(token) : Promise.resolve({} as Counts),
      ])
      setHealth(h)
      setCounts(c)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    void refresh()
  }, [refresh])

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p className="muted">What is waiting, and whether the stack is well.</p>
        </div>
        <button className="btn ghost" onClick={() => void refresh()} disabled={loading}>
          Refresh
        </button>
      </div>

      {error && <p className="notice error">{error}</p>}

      <div className="tiles">
        <Link className="tile" to="/requests?status=reviewed">
          <span className="tile-value">{counts.reviewed ?? 0}</span>
          <span className="tile-label">Awaiting review</span>
        </Link>
        <Link className="tile" to="/requests?status=accepted">
          <span className="tile-value">{counts.accepted ?? 0}</span>
          <span className="tile-label">Enabled accounts</span>
        </Link>
        <Link className="tile" to="/requests?status=rejected">
          <span className="tile-value">{counts.rejected ?? 0}</span>
          <span className="tile-label">Disabled accounts</span>
        </Link>
      </div>

      <section className="card">
        <h2>Stack health</h2>
        {health ? (
          <dl className="facts">
            {(Object.keys(LABELS) as (keyof Health)[]).map((key) => (
              <div className="fact" key={key}>
                <dt>{LABELS[key]}</dt>
                <dd className={health[key] === 'ok' ? 'ok' : 'bad'}>{health[key]}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="muted">Checking…</p>
        )}
      </section>

      <section className="card">
        <h2>Not built yet</h2>
        <p className="muted">
          Government sign-in is email and password on the web (A-10). Until it
          exists this console is guarded by a shared admin token, and the
          supervisor screens — sites, routes, collections — are not here.
          API reference: <a href="/api/docs">/api/docs</a>.
        </p>
      </section>
    </div>
  )
}
