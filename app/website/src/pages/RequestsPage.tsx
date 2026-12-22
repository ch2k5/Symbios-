import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import {
  ApiError,
  ROLE_LABEL,
  STATUS_LABEL,
  api,
  formatDate,
  formatPhone,
  type Counts,
  type ListParams,
  type RequestRow,
  type ReviewStatus,
  type Role,
} from '../api'
import { useSession } from '../session'

const PAGE_SIZES = [10, 25, 50, 100]

const STATUS_TABS: { value: ReviewStatus | ''; label: string; countKey: string }[] = [
  { value: 'reviewed', label: 'Awaiting review', countKey: 'reviewed' },
  { value: 'accepted', label: 'Enabled', countKey: 'accepted' },
  { value: 'rejected', label: 'Disabled', countKey: 'rejected' },
  { value: '', label: 'All', countKey: 'all' },
]

export function RequestsPage() {
  const { token, signOut } = useSession()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  // The URL is the source of truth, so a filtered view can be shared or
  // returned to with the back button after opening a row.
  const status = (params.get('status') ?? 'reviewed') as ReviewStatus | ''
  const role = (params.get('role') ?? '') as Role | ''
  const q = params.get('q') ?? ''
  const sort = (params.get('sort') ?? 'created_at') as ListParams['sort']
  const order = (params.get('order') ?? 'desc') as 'asc' | 'desc'
  const limit = Number(params.get('limit') ?? 25)
  const offset = Number(params.get('offset') ?? 0)

  const [rows, setRows] = useState<RequestRow[]>([])
  const [total, setTotal] = useState(0)
  const [counts, setCounts] = useState<Counts>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState(q)

  const update = useCallback(
    (next: Record<string, string | number | undefined>, resetPage = true) => {
      const merged = new URLSearchParams(params)
      for (const [key, value] of Object.entries(next)) {
        if (value === undefined || value === '') merged.delete(key)
        else merged.set(key, String(value))
      }
      if (resetPage && !('offset' in next)) merged.delete('offset')
      setParams(merged, { replace: true })
    },
    [params, setParams],
  )

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const [page, c] = await Promise.all([
        api.listRequests(token, { status, role, q, sort, order, limit, offset }),
        api.counts(token),
      ])
      setRows(page.items)
      setTotal(page.total)
      setCounts(c)
      setError(null)
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) signOut()
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [token, status, role, q, sort, order, limit, offset, signOut])

  useEffect(() => {
    void load()
  }, [load])

  // Debounce the search box so typing does not fire a request per keystroke.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const t = setTimeout(() => update({ q: search }), 300)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  const page = Math.floor(offset / limit) + 1
  const pages = Math.max(1, Math.ceil(total / limit))
  const showing = useMemo(
    () =>
      total === 0
        ? 'No results'
        : `${offset + 1}\u2013${Math.min(offset + limit, total)} of ${total}`,
    [offset, limit, total],
  )

  function toggleSort(field: NonNullable<ListParams['sort']>) {
    if (sort === field) update({ order: order === 'asc' ? 'desc' : 'asc' })
    else update({ sort: field, order: 'desc' })
  }

  function sortMark(field: string) {
    if (sort !== field) return null
    return <span aria-hidden="true"> {order === 'asc' ? '\u2191' : '\u2193'}</span>
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Account requests</h1>
          <p className="muted">
            New site owners and collectors wait here until someone enables them.
          </p>
        </div>
        <button className="btn ghost" onClick={() => void load()} disabled={loading}>
          Refresh
        </button>
      </div>

      <nav className="subtabs" aria-label="Filter by status">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.label}
            className={`subtab${status === tab.value ? ' active' : ''}`}
            aria-current={status === tab.value ? 'page' : undefined}
            onClick={() => update({ status: tab.value })}
          >
            {tab.label}
            <span className="badge">{counts[tab.countKey] ?? 0}</span>
          </button>
        ))}
      </nav>

      <div className="toolbar">
        <input
          className="input grow"
          type="search"
          placeholder="Search name or phone number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search name or phone number"
        />
        <select
          className="input"
          value={role}
          onChange={(e) => update({ role: e.target.value })}
          aria-label="Filter by role"
        >
          <option value="">All roles</option>
          <option value="site_owner">Site owners</option>
          <option value="collector">Collectors</option>
        </select>
        <select
          className="input"
          value={limit}
          onChange={(e) => update({ limit: e.target.value })}
          aria-label="Rows per page"
        >
          {PAGE_SIZES.map((n) => (
            <option key={n} value={n}>
              {n} per page
            </option>
          ))}
        </select>
      </div>

      {error && <p className="notice error">{error}</p>}

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>
                <button className="th-btn" onClick={() => toggleSort('name')}>
                  Name{sortMark('name')}
                </button>
              </th>
              <th>Phone</th>
              <th>Role</th>
              <th>
                <button className="th-btn" onClick={() => toggleSort('status')}>
                  Status{sortMark('status')}
                </button>
              </th>
              <th>
                <button className="th-btn" onClick={() => toggleSort('created_at')}>
                  Requested{sortMark('created_at')}
                </button>
              </th>
              <th aria-label="Open" />
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty">
                  Loading…
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} className="empty">
                  Nothing here. {q || role ? 'Try widening the filters.' : ''}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.user_id}
                  className="row"
                  tabIndex={0}
                  role="link"
                  onClick={() => navigate(`/requests/${row.user_id}`)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      navigate(`/requests/${row.user_id}`)
                    }
                  }}
                >
                  <td className="strong">
                    {row.first_name} {row.last_name}
                  </td>
                  <td className="mono">{formatPhone(row.phone_number)}</td>
                  <td>{ROLE_LABEL[row.role]}</td>
                  <td>
                    <StatusPill status={row.status} />
                  </td>
                  <td className="muted">{formatDate(row.created_at)}</td>
                  <td className="chev" aria-hidden="true">
                    ›
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <span className="muted">{showing}</span>
        <div className="pager-controls">
          <button
            className="btn ghost"
            onClick={() => update({ offset: 0 }, false)}
            disabled={offset === 0}
          >
            First
          </button>
          <button
            className="btn ghost"
            onClick={() => update({ offset: Math.max(0, offset - limit) }, false)}
            disabled={offset === 0}
          >
            Previous
          </button>
          <span className="muted">
            Page {page} of {pages}
          </span>
          <button
            className="btn ghost"
            onClick={() => update({ offset: offset + limit }, false)}
            disabled={offset + limit >= total}
          >
            Next
          </button>
          <button
            className="btn ghost"
            onClick={() => update({ offset: (pages - 1) * limit }, false)}
            disabled={offset + limit >= total}
          >
            Last
          </button>
        </div>
      </div>
    </div>
  )
}

export function StatusPill({ status }: { status: ReviewStatus }) {
  // Colour is never the only signal (DP-6): each pill carries a mark too.
  const mark = { reviewed: '•', accepted: '✓', rejected: '×' }[status]
  return (
    <span className={`pill ${status}`}>
      <span aria-hidden="true">{mark}</span> {STATUS_LABEL[status]}
    </span>
  )
}
