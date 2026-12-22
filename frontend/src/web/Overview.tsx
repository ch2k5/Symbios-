import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, query } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { MISSED, READINESS, ROUTE_STATUS, WASTE } from '../lib/labels'
import type { RouteBrief, SiteBrief, Stock, Waste } from '../lib/types'
import { Empty, Loaded, MiniDrum, Status } from '../ui/kit'
import { CommuneBars, CommuneSelect, DayBars, Head, Select, Table, useFilters } from './parts'

type Alert = {
  id: number
  type: string
  params: Record<string, string | number>
  at: string
  route_id: number | null
  collection_id: number | null
  site: { id: number; name: string } | null
}
type PerWaste = Record<Waste, number>
type Data = {
  since: string
  until: string
  totals: Record<Waste, { litres: number; count: number }>
  by_day: ({ day: string } & PerWaste)[]
  by_commune: ({ commune: string } & PerWaste)[]
  open_requests: number
  overdue_requests: number
  needing_collection: number
  urgent: (Stock & { site: SiteBrief })[]
  forecast: ({ day: string } & PerWaste)[]
  routes: RouteBrief[]
  alerts: Alert[]
  alerts_open: number
}

const ALERT: Record<string, string> = {
  difference: 'Écart entre collecté ({collected} L) et livré ({delivered} L)',
  dispute: 'Volume contesté : {recorded} L noté, {owner} L selon l’atelier',
  missed: 'Collecte non effectuée : {reason}',
  likely_mixed: 'Huile probablement mélangée',
  second_result: 'Deux résultats reçus pour le même arrêt. Le premier est gardé.',
  request_cancelled: 'Demande annulée alors qu’elle était planifiée',
  request_changed: 'Demande planifiée modifiée : {litres} L',
  position_changed: 'Position de l’atelier modifiée',
}

/** W-03 */
export function Overview() {
  const { t, num, litres, day, dateTime } = useI18n()
  const [get, set] = useFilters()
  const days = get('days') || '30'
  const commune = get('commune')
  const data = useQuery({
    queryKey: ['gov', 'overview', days, commune],
    queryFn: () => api<Data>(`gov/overview${query({ days, commune })}`),
    placeholderData: (old) => old,
  })
  const alertText = (a: Alert) =>
    t(ALERT[a.type] ?? a.type, { ...a.params, ...(a.params.reason ? { reason: t(MISSED[a.params.reason] ?? String(a.params.reason)).toLowerCase() } : {}) })
  const alertLink = (a: Alert) =>
    a.collection_id ? `/w/collections/${a.collection_id}` : a.route_id ? `/w/routes/${a.route_id}` : a.site ? `/w/sites/${a.site.id}` : '/w'
  return (
    <>
      <Head title={t('Vue d’ensemble')}>
        <Select
          label={t('Période')}
          value={days}
          onChange={(v) => set({ days: v })}
          options={[
            ['7', t('7 derniers jours')],
            ['30', t('30 derniers jours')],
            ['90', t('90 derniers jours')],
          ]}
        />
        <CommuneSelect value={commune} onChange={(v) => set({ commune: v })} />
      </Head>
      <Loaded query={data}>
        {(d) => {
          const per = (w: Waste, rows: ({ day: string } & PerWaste)[]) => rows.map((r) => ({ day: r.day, litres: r[w] }))
          return (
            <>
              <section className="lead" aria-label={t('Chiffres clés')}>
                <div className="main">
                  <p>{t('Huile usagée collectée depuis le {d}', { d: day(d.since) })}</p>
                  <p className="fig">{litres(d.totals.oil.litres)}</p>
                  <p className="muted">{t('{n} collectes', { n: num(d.totals.oil.count) })}</p>
                </div>
                <div>
                  <p className="fig">{litres(d.totals.oily_water.litres)}</p>
                  <p>{t('d’eau huileuse, comptée à part')}</p>
                </div>
                <div>
                  <p className="fig">
                    <Link to="/w/forecast">{num(d.needing_collection)}</Link>
                  </p>
                  <p>{t('ateliers prêts à collecter')}</p>
                </div>
                <div>
                  <p className="fig">
                    <Link to="/w/requests">{num(d.open_requests)}</Link>
                  </p>
                  <p>{t('demandes ouvertes, dont {n} en retard', { n: num(d.overdue_requests) })}</p>
                </div>
              </section>

              <div className="cols">
                <section className="stack rule">
                  {d.totals.oil.count ? (
                    <DayBars title={t('Huile collectée par jour, en litres')} days={per('oil', d.by_day)} waste="oil" />
                  ) : (
                    <Empty title={t('Aucune collecte d’huile sur cette période.')} />
                  )}
                  {d.totals.oily_water.count > 0 && (
                    <DayBars title={t('Eau huileuse collectée par jour, en litres')} days={per('oily_water', d.by_day)} waste="oily_water" />
                  )}
                </section>
                <section className="stack rule">
                  <DayBars title={t('Huile attendue dans les ateliers, 7 prochains jours')} days={per('oil', d.forecast)} waste="oil" expected />
                  <p className="small muted">{t('Stock total estimé chaque jour si aucune collecte n’a lieu. Les jours ne s’additionnent pas.')}</p>
                  <Link to="/w/forecast">{t('Voir la prévision par atelier')}</Link>
                </section>
              </div>

              <div className="cols">
                <section className="stack rule">
                  <h2>{t('Tournées d’aujourd’hui')}</h2>
                  {d.routes.length ? (
                    <Table
                      caption={t('Tournées d’aujourd’hui')}
                      rows={d.routes}
                      id={(r) => r.id}
                      columns={[
                        { key: 'c', name: t('Collecteur'), cell: (r) => <Link to={`/w/routes/${r.id}`}>{r.collector.name}</Link> },
                        { key: 's', name: t('Statut'), cell: (r) => <Status code={r.status} words={ROUTE_STATUS} /> },
                        { key: 'p', name: t('Arrêts faits'), number: true, cell: (r) => t('{a} sur {b}', { a: r.stops_collected + r.stops_missed, b: r.stops_total }) },
                        { key: 'l', name: t('Collecté'), number: true, cell: (r) => litres(r.confirmed_litres) },
                      ]}
                    />
                  ) : (
                    <Empty title={t('Aucune tournée publiée pour aujourd’hui.')}>
                      <Link className="btn secondary" to="/w/planning">
                        {t('Préparer une tournée')}
                      </Link>
                    </Empty>
                  )}
                </section>
                <section className="stack rule">
                  <h2>{t('À vérifier')}</h2>
                  {d.alerts.length ? (
                    <ul>
                      {d.alerts.map((a) => (
                        <li key={a.id} className="item">
                          <div className="grow">
                            <Link to={alertLink(a)}>{alertText(a)}</Link>
                            <p className="small muted">
                              {a.site && `${a.site.name}, `}
                              {dateTime(a.at)}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Empty title={t('Rien à vérifier.')} />
                  )}
                  {d.alerts_open > d.alerts.length && <p className="small muted">{t('{n} éléments ouverts au total. Les plus récents sont affichés.', { n: d.alerts_open })}</p>}
                </section>
              </div>

              <div className="cols">
                <section className="stack rule">
                  <h2>{t('Ateliers urgents')}</h2>
                  {d.urgent.length ? (
                    <Table
                      tall
                      caption={t('Ateliers urgents')}
                      rows={d.urgent}
                      id={(u) => `${u.site.id}${u.waste_type}`}
                      columns={[
                        { key: 's', name: t('Atelier'), cell: (u) => <Link to={`/w/sites/${u.site.id}`}>{u.site.name}</Link> },
                        { key: 'c', name: t('Commune'), cell: (u) => u.site.commune },
                        { key: 'w', name: t('Liquide'), cell: (u) => t(WASTE[u.waste_type]) },
                        { key: 'r', name: t('État'), cell: (u) => <Status code={u.readiness} words={READINESS} /> },
                        {
                          key: 'l',
                          name: t('Stock estimé'),
                          number: true,
                          cell: (u) => (
                            <>
                              {litres(u.litres)} <MiniDrum share={u.share} waste={u.waste_type} />
                            </>
                          ),
                        },
                      ]}
                    />
                  ) : (
                    <Empty title={t('Aucun atelier urgent.')} />
                  )}
                </section>
                <section className="stack rule">
                  <h2>{t('Huile collectée par commune')}</h2>
                  {d.by_commune.length ? <CommuneBars rows={d.by_commune.map((c) => ({ commune: c.commune, litres: c.oil }))} /> : <Empty title={t('Aucune collecte sur cette période.')} />}
                </section>
              </div>
            </>
          )
        }}
      </Loaded>
    </>
  )
}
