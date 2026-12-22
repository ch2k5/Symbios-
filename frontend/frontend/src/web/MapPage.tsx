import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, query } from '../lib/api'
import { isoDay, useI18n } from '../lib/i18n'
import { READINESS, ROUTE_STATUS, WASTE } from '../lib/labels'
import type { Facility, Line, Readiness, RouteBrief, SiteBrief, Stock, Waste } from '../lib/types'
import { Choices, Empty, Loaded, MiniDrum, Status, readinessOrder } from '../ui/kit'
import { MapView, type Path, type Pin } from '../ui/Map'
import { CommuneSelect, DayPicker, Head, WasteSelect, useFilters } from './parts'

type Data = {
  day: string
  sites: (Stock & { site: SiteBrief })[]
  facilities: Facility[]
  routes: (RouteBrief & { geometry: Line })[]
  collections: { id: number; reference: string; litres: number; waste_type: Waste; event_at: string; site: SiteBrief }[]
}
type Layer = 'sites' | 'routes' | 'collections'
export const MARK: Record<Readiness, string> = { urgent: '!', ready: '', soon: '', not_ready: '' }

/** W-04 */
export function MapPage() {
  const { t, day: showDay } = useI18n()
  const [get, set] = useFilters()
  const [layers, setLayers] = useState<Layer[]>(['sites', 'routes'])
  const day = get('day') || isoDay()
  const waste = get('waste') || 'oil'
  const commune = get('commune')
  const data = useQuery({ queryKey: ['gov', 'map', day], queryFn: () => api<Data>(`gov/map${query({ day })}`), placeholderData: (old) => old })
  return (
    <>
      <Head title={t('Carte')}>
        <WasteSelect value={waste} onChange={(v) => set({ waste: v })} />
        <CommuneSelect value={commune} onChange={(v) => set({ commune: v })} />
      </Head>
      <div className="row" style={{ gap: 'var(--s6)', alignItems: 'end' }}>
        <DayPicker value={day} onChange={(v) => set({ day: v })} />
        <Choices<Layer>
          legend={t('Afficher')}
          multiple
          options={[
            ['sites', t('Ateliers')],
            ['routes', t('Tournées publiées')],
            ['collections', t('Collectes, 7 jours')],
          ]}
          value={layers}
          onChange={(l) => setLayers((now) => (now.includes(l) ? now.filter((x) => x !== l) : [...now, l]))}
        />
      </div>
      <Loaded query={data}>{(d) => <Body d={d} layers={layers} waste={waste as Waste} commune={commune} title={t('Carte du {d}', { d: showDay(day, 'long') })} />}</Loaded>
    </>
  )
}

function Body({ d, layers, waste, commune, title }: { d: Data; layers: Layer[]; waste: Waste; commune: string; title: string }) {
  const { t, litres, dateTime } = useI18n()
  const shown = useMemo(() => {
    const here = <T extends { site: SiteBrief; waste_type: Waste }>(rows: T[]) => rows.filter((r) => r.waste_type === waste && (!commune || r.site.commune === commune))
    return {
      sites: layers.includes('sites') ? here(d.sites).sort((a, b) => readinessOrder[a.readiness] - readinessOrder[b.readiness] || b.litres - a.litres) : [],
      collections: layers.includes('collections') ? here(d.collections) : [],
      routes: layers.includes('routes') ? d.routes.filter((r) => r.waste_type === waste) : [],
    }
  }, [d, layers, waste, commune])
  const pins = useMemo<Pin[]>(
    () => [
      ...d.facilities.map((f) => ({ id: `f${f.id}`, at: [f.lat, f.lng] as [number, number], kind: 'place', text: f.is_depot ? 'D' : 'R', label: f.name })),
      ...shown.collections.map((c) => ({
        id: `c${c.id}`,
        at: [c.site.lat + 0.0006, c.site.lng + 0.0008] as [number, number], // beside the site, not under it
        kind: 'collection',
        label: `${c.reference}, ${litres(c.litres)}`,
        to: `/w/collections/${c.id}`,
      })),
      ...shown.sites.map((s) => ({
        id: `s${s.site.id}`,
        at: [s.site.lat, s.site.lng] as [number, number],
        kind: s.readiness,
        text: MARK[s.readiness],
        label: `${s.site.name}, ${litres(s.litres)}, ${t(READINESS[s.readiness])}`,
        to: `/w/sites/${s.site.id}`,
      })),
    ],
    [d.facilities, shown, litres, t],
  )
  const paths = useMemo<Path[]>(() => shown.routes.map((r) => ({ id: String(r.id), line: r.geometry, kind: 'optimised' })), [shown.routes])
  return (
    <div className="split">
      <div className="stack">
        <div className="pane">
          <MapView pins={pins} paths={paths} label={`${title}. ${t('La liste à côté donne les mêmes éléments.')}`} />
        </div>
        <ul className="key">
          {(['urgent', 'ready', 'soon', 'not_ready'] as Readiness[]).map((r) => (
            <li key={r}>
              <span className={`pin ${r}`} aria-hidden>
                {MARK[r]}
              </span>
              {t(READINESS[r])}
            </li>
          ))}
          <li>
            <span className="pin place" aria-hidden>
              D
            </span>
            {t('Dépôt')}
          </li>
          <li>
            <span className="pin place" aria-hidden>
              R
            </span>
            {t('Centre de réception')}
          </li>
          {layers.includes('collections') && (
            <li>
              <span className="pin collection" aria-hidden />
              {t('Collecte')}
            </li>
          )}
          {layers.includes('routes') && (
            <li>
              <span className="line-key" aria-hidden />
              {t('Tournée')}
            </li>
          )}
        </ul>
      </div>
      <div className="scroll stack plate" tabIndex={0} role="region" aria-label={t('Liste')}>
        {layers.includes('routes') && (
          <section>
            <h2>{t('Tournées publiées')}</h2>
            {shown.routes.length ? (
              <ul>
                {shown.routes.map((r) => (
                  <li key={r.id} className="item">
                    <div className="grow">
                      <Link to={`/w/routes/${r.id}`}>{r.collector.name}</Link>
                      <p className="small">
                        {t('{n} arrêts', { n: r.stops_total })}, {litres(r.planned_litres)}
                      </p>
                    </div>
                    <Status code={r.status} words={ROUTE_STATUS} />
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title={t('Aucune tournée publiée ce jour-là.')} />
            )}
          </section>
        )}
        {layers.includes('sites') && (
          <section>
            <h2>
              {t('Ateliers')} ({shown.sites.length})
            </h2>
            <ul>
              {shown.sites.map((s) => (
                <li key={s.site.id} className="item">
                  <MiniDrum share={s.share} waste={s.waste_type} />
                  <div className="grow">
                    <Link to={`/w/sites/${s.site.id}`}>{s.site.name}</Link>
                    <p className="small">
                      {s.site.commune}, {t('environ {n}', { n: litres(s.litres) })}
                    </p>
                  </div>
                  <Status code={s.readiness} words={READINESS} />
                </li>
              ))}
            </ul>
          </section>
        )}
        {layers.includes('collections') && (
          <section>
            <h2>
              {t('Collectes')} ({shown.collections.length})
            </h2>
            <ul>
              {shown.collections.map((c) => (
                <li key={c.id} className="item">
                  <div className="grow">
                    <Link to={`/w/collections/${c.id}`}>{c.site.name}</Link>
                    <p className="small">{dateTime(c.event_at)}</p>
                  </div>
                  <strong className="num">{litres(c.litres)}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="small muted">{t('Affichage : {w}', { w: t(WASTE[waste]) })}</p>
      </div>
    </div>
  )
}
