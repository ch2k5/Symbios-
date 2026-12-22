import { useState } from 'react'
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'

import { ApiError, api } from './api'
import { QatraLogo } from './components/QatraLogo'
import { OverviewPage } from './pages/OverviewPage'
import { RequestDetailPage } from './pages/RequestDetailPage'
import { RequestsPage } from './pages/RequestsPage'
import { useSession } from './session'
import './App.css'

const TABS = [
  { to: '/overview', label: 'Overview' },
  { to: '/requests', label: 'Account requests' },
]

export default function App() {
  const { token } = useSession()
  if (!token) return <TokenGate />

  return (
    <div className="shell">
      <header className="topbar">
        <div className="brand">
          <QatraLogo size={28} />
          <span className="brand-name">Qatra</span>
          <span className="brand-sub">Console</span>
        </div>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) => `tab${isActive ? ' active' : ''}`}
            >
              {tab.label}
            </NavLink>
          ))}
        </nav>
        <SignOut />
      </header>

      <main className="main">
        <Routes>
          <Route path="/" element={<Navigate to="/overview" replace />} />
          <Route path="/overview" element={<OverviewPage />} />
          <Route path="/requests" element={<RequestsPage />} />
          <Route path="/requests/:userId" element={<RequestDetailPage />} />
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Routes>
      </main>
    </div>
  )
}

function SignOut() {
  const { signOut } = useSession()
  return (
    <button className="btn ghost small" onClick={signOut}>
      Sign out
    </button>
  )
}

/**
 * Not a login screen — it asks for the shared admin token, and says so.
 * Replace with real government sign-in (A-10) when that exists.
 */
function TokenGate() {
  const { signIn } = useSession()
  const [value, setValue] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const candidate = value.trim()
    if (!candidate) {
      setError('Enter the admin token.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      // Verify before storing, so a wrong token fails here and not on every page.
      await api.counts(candidate)
      signIn(candidate)
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 403
          ? 'That token was refused.'
          : err instanceof Error
            ? err.message
            : 'Could not check the token.',
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="gate">
      <form className="gate-card" onSubmit={submit}>
        <QatraLogo size={56} />
        <h1>Qatra Console</h1>
        <p className="muted">
          Government sign-in is not built yet. Enter the shared admin token —
          it is <code>ADMIN_TOKEN</code> in the backend environment.
        </p>
        <label className="field">
          <span>Admin token</span>
          <input
            className="input"
            type="password"
            autoFocus
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              setError(null)
            }}
            placeholder="dev-admin-token"
          />
          {error && <span className="field-error">{error}</span>}
        </label>
        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? 'Checking…' : 'Continue'}
        </button>
      </form>
    </div>
  )
}
