import type { ReactNode } from 'react'
import { useTitle } from '../lib/title'
import { useSearchParams } from 'react-router-dom'
import { isoDay, useI18n } from '../lib/i18n'
import { WASTE } from '../lib/labels'
import { useSession } from '../lib/session'
import type { Waste } from '../lib/types'
import { Choices, Field } from '../ui/kit'

export const useCanPlan = () => ['supervisor', 'administrator'].includes(useSession().user?.role ?? '')

/** Filters live in the address, so Back and shared links keep them. */
export function useFilters() {
  const [params, setParams] = useSearchParams()
  const set = (changes: Record<string, string>) =>
    setParams(
      (old) => {
        const next = new URLSearchParams(old)
        if (!('page' in changes)) next.delete('page')
        for (const [k, v] of Object.entries(changes)) {
          if (v) next.set(k, v)
          else next.delete(k)
        }
        return next
      },
      { replace: true },
    )
  return [(key: string) => params.get(key) ?? '', set, () => setParams({}, { replace: true })] as const
}

export function Select({
  label,
  value,
  onChange,
  options,
  all,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: [string, string][]
  all?: string
}) {
  return (
    <Field label={label}>
      {(p) => (
        <select {...p} value={value} onChange={(e) => onChange(e.target.value)}>
          {all !== undefined && <option value="">{all}</option>}
          {options.map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      )}
    </Field>
  )
}

export function CommuneSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useI18n()
  const { config } = useSession()
  return <Select label={t('Commune')} value={value} onChange={onChange} all={t('Toutes')} options={Object.keys(config?.communes ?? {}).map((c) => [c, c])} />
}

export function WasteSelect({ value, onChange, all }: { value: string; onChange: (v: string) => void; all?: boolean }) {
  const { t } = useI18n()
  return <Select label={t('Liquide')} value={value} onChange={onChange} all={all ? t('Tous') : undefined} options={Object.entries(WASTE).map(([k, v]) => [k, t(v)])} />
}

export function DayPicker({ value, onChange, from = 0 }: { value: string; onChange: (v: string) => void; from?: number }) {
  const { t, day } = useI18n()
  const days = Array.from({ length: 8 - from }, (_, i) => isoDay(i + from))
  return (
    <Choices
      legend={t('Jour')}
      options={days.map((d, i) => [d, i + from === 0 ? t('Aujourd’hui') : i + from === 1 ? t('Demain') : day(d, 'weekday')])}
      value={value}
      onChange={onChange}
    />
  )
}

export function Head({ title, children }: { title: string; children?: ReactNode }) {
  useTitle(title)
  return (
    <div className="head">
      <h1>{title}</h1>
      {children && <div className="filters">{children}</div>}
    </div>
  )
}

export type Column<T> = { key: string; name: string; cell: (row: T) => ReactNode; number?: boolean }
export function Table<T>({ caption, columns, rows, id, tall }: { caption: string; columns: Column<T>[]; rows: T[]; id: (row: T) => string | number; tall?: boolean }) {
  return (
    <div className={`table-wrap ${tall ? 'tall' : ''}`} tabIndex={0} role="region" aria-label={caption}>
      <table>
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={c.number ? 'n' : ''}>
                {c.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={id(r)}>
              {columns.map((c) => (
                <td key={c.key} className={c.number ? 'n' : ''}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function niceTop(max: number) {
  if (max <= 0) return 1
  const unit = 10 ** Math.floor(Math.log10(max))
  return [1, 2, 4, 5, 10].map((m) => m * unit).find((v) => v >= max)!
}

/** One series per chart: the two waste types are never stacked or added (BR-22). */
export function DayBars({
  title,
  days,
  waste,
  expected,
  current,
}: {
  title: string
  days: { day: string; litres: number; low?: number | null; high?: number | null }[]
  waste: Waste
  expected?: boolean
  current?: string
}) {
  const { t, day, litres, num } = useI18n()
  const top = niceTop(Math.max(...days.map((d) => Math.max(d.litres, d.high ?? 0))))
  const ranged = days.some((d) => d.low != null && d.high != null)
  const few = days.length <= 8
  return (
    <figure>
      <figcaption>
        <h2 className="chart-title">{title}</h2>
      </figcaption>
      <div className="bars" role="img" aria-label={t('{t}. Les valeurs sont dans le tableau en dessous.', { t: title })}>
        {[1, 0.5].map((p) => (
          <div key={p} className="grid" style={{ bottom: `${p * 100}%` }}>
            <span className="num">{num(top * p)}</span>
          </div>
        ))}
        {days.map((d) => (
          <div key={d.day} className="col">
            <span className="tip num">
              {day(d.day)} : {litres(d.litres)}
              {d.low != null && d.high != null && <> ({t('entre {a} et {b}', { a: num(d.low), b: litres(d.high) })})</>}
            </span>
            {d.litres > 0 && (
              <div
                className={`bar ${waste === 'oily_water' ? 'water' : ''} ${expected ? 'expected' : ''} ${d.day === current ? 'current' : ''}`}
                style={{ height: `${(d.litres / top) * 100}%` }}
              />
            )}
            {d.low != null && d.high != null && d.high > d.low && (
              <span className="range" aria-hidden style={{ bottom: `${(d.low / top) * 100}%`, height: `${((d.high - d.low) / top) * 100}%` }} />
            )}
          </div>
        ))}
      </div>
      {ranged && <p className="small muted">{t('Le trait vertical montre la fourchette probable (8 chances sur 10).')}</p>}
      <div className={`ticks ${few ? 'even' : ''}`} aria-hidden>
        {(few ? days : [days[0], days[Math.floor(days.length / 2)], days[days.length - 1]]).map((d) => (
          <span key={d.day}>{day(d.day, few ? 'weekday' : 'short')}</span>
        ))}
      </div>
      <details>
        <summary>{t('Voir le tableau')}</summary>
        <Table
          tall
          caption={title}
          rows={days}
          id={(d) => d.day}
          columns={[
            { key: 'd', name: t('Jour'), cell: (d) => day(d.day) },
            { key: 'l', name: t('Litres'), number: true, cell: (d) => num(d.litres) },
            ...(ranged
              ? [{ key: 'r', name: t('Fourchette'), number: true, cell: (d: (typeof days)[number]) => (d.low != null && d.high != null ? `${num(d.low)} – ${num(d.high)}` : '—') }]
              : []),
          ]}
        />
      </details>
    </figure>
  )
}

export function CommuneBars({ rows }: { rows: { commune: string; litres: number }[] }) {
  const { litres } = useI18n()
  const top = Math.max(1, ...rows.map((r) => r.litres))
  return (
    <ul className="hbars">
      {rows.map((r) => (
        <li key={r.commune}>
          <span>{r.commune}</span>
          <div className="track" aria-hidden>
            <div style={{ width: `${(r.litres / top) * 100}%` }} />
          </div>
          <span className="n">{litres(r.litres)}</span>
        </li>
      ))}
    </ul>
  )
}

export function Facts({ rows }: { rows: ([string, ReactNode] | false | null)[] }) {
  return (
    <dl className="facts">
      {rows.map(
        (r) =>
          r && (
            <div key={r[0]}>
              <dt>{r[0]}</dt>
              <dd>{r[1]}</dd>
            </div>
          ),
      )}
    </dl>
  )
}
