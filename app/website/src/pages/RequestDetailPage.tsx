import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import {
  ApiError,
  ROLE_LABEL,
  api,
  formatDate,
  formatPhone,
  type RequestDetail,
} from '../api'
import { useSession } from '../session'
import { StatusPill } from './RequestsPage'

export function RequestDetailPage() {
  const { userId = '' } = useParams()
  const { token, signOut } = useSession()
  const navigate = useNavigate()

  const [detail, setDetail] = useState<RequestDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirming, setConfirming] = useState<'enable' | 'disable' | null>(null)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      setDetail(await api.getRequest(token, userId))
      setError(null)
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) signOut()
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [token, userId, signOut])

  useEffect(() => {
    void load()
  }, [load])

  async function submit(decision: 'accepted' | 'rejected') {
    if (!token) return
    if (decision === 'rejected' && !reason.trim()) {
      setReasonError('Give a reason. The person is shown this in the app.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await api.decide(token, userId, decision, reason.trim() || undefined)
      setConfirming(null)
      setReason('')
      setReasonError(null)
      await load()
    } catch (e) {
      if (e instanceof ApiError && e.fields.reason) setReasonError(e.fields.reason)
      else setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (loading && !detail) {
    return (
      <div className="page">
        <p className="muted">Loading…</p>
      </div>
    )
  }

  if (!detail) {
    return (
      <div className="page">
        <p className="notice error">{error ?? 'Not found.'}</p>
        <Link className="btn ghost" to="/requests">
          Back to requests
        </Link>
      </div>
    )
  }

  const name = `${detail.first_name} ${detail.last_name}`

  return (
    <div className="page">
      <button className="backlink" onClick={() => navigate(-1)}>
        ‹ Back to requests
      </button>

      <div className="page-head">
        <div>
          <h1>{name}</h1>
          <p className="muted">
            {ROLE_LABEL[detail.role]} · requested {formatDate(detail.created_at)}
          </p>
        </div>
        <StatusPill status={detail.status} />
      </div>

      {error && <p className="notice error">{error}</p>}

      {detail.status === 'rejected' && detail.reason && (
        <p className="notice">
          <strong>Disabled.</strong> Reason shown to the user: {detail.reason}
        </p>
      )}

      <section className="card">
        <h2>Account</h2>
        <dl className="facts">
          <Fact label="First name" value={detail.first_name} />
          <Fact label="Last name" value={detail.last_name} />
          <Fact label="Phone number" value={formatPhone(detail.phone_number)} mono />
          <Fact label="Role" value={ROLE_LABEL[detail.role]} />
          {detail.role === 'collector' && (
            <Fact label="Licence plate" value={detail.licenseplate ?? '—'} mono />
          )}
          {detail.role === 'site_owner' && (
            <Fact
              label="Site position"
              value={
                detail.site_x != null && detail.site_y != null
                  ? `${detail.site_y.toFixed(5)}, ${detail.site_x.toFixed(5)}`
                  : 'Not set yet (added during site registration)'
              }
            />
          )}
          <Fact label="Account created" value={formatDate(detail.account_created_at)} />
          <Fact label="Account enabled" value={detail.is_active ? 'Yes' : 'No'} />
          <Fact label="Decision taken" value={formatDate(detail.decided_at)} />
          <Fact label="Identifier" value={detail.user_id} mono />
        </dl>
      </section>

      <section className="card">
        <h2>Decision</h2>
        <p className="muted">
          Enabling lets this person sign in and use the app. Disabling keeps the
          account but blocks it. Either way the phone is notified.
        </p>

        {confirming === null ? (
          <div className="actions">
            <button
              className="btn primary"
              disabled={busy || detail.is_active}
              onClick={() => setConfirming('enable')}
            >
              {detail.is_active ? 'Already enabled' : 'Enable account'}
            </button>
            <button
              className="btn danger"
              disabled={busy || detail.status === 'rejected'}
              onClick={() => setConfirming('disable')}
            >
              {detail.status === 'rejected' ? 'Already disabled' : 'Disable account'}
            </button>
          </div>
        ) : confirming === 'enable' ? (
          <div className="confirm">
            <p>
              Enable <strong>{name}</strong>? They will be able to sign in
              immediately.
            </p>
            <div className="actions">
              <button
                className="btn primary"
                disabled={busy}
                onClick={() => void submit('accepted')}
              >
                {busy ? 'Working…' : 'Yes, enable'}
              </button>
              <button
                className="btn ghost"
                disabled={busy}
                onClick={() => setConfirming(null)}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="confirm">
            <p>
              Disable <strong>{name}</strong>? They are shown the reason in the
              app, so write something they can act on.
            </p>
            <label className="field">
              <span>Reason</span>
              <textarea
                className="input"
                rows={3}
                value={reason}
                maxLength={500}
                onChange={(e) => {
                  setReason(e.target.value)
                  setReasonError(null)
                }}
                placeholder="e.g. The licence plate does not match the vehicle registration."
              />
              {reasonError && <span className="field-error">{reasonError}</span>}
            </label>
            <div className="actions">
              <button
                className="btn danger"
                disabled={busy}
                onClick={() => void submit('rejected')}
              >
                {busy ? 'Working…' : 'Yes, disable'}
              </button>
              <button
                className="btn ghost"
                disabled={busy}
                onClick={() => {
                  setConfirming(null)
                  setReasonError(null)
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}

function Fact({
  label,
  value,
  mono = false,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="fact">
      <dt>{label}</dt>
      <dd className={mono ? 'mono' : undefined}>{value}</dd>
    </div>
  )
}
