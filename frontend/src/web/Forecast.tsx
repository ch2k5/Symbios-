import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, query } from '../lib/api'
import { isoDay, useI18n } from '../lib/i18n'
import { BASIS, CONFIDENCE, METHOD, READINESS, WASTE } from '../lib/labels'
import type { SiteBrief, Stock, Waste } from '../lib/types'
import { Empty, Loaded, MiniDrum, Notice, Status, readinessOrder } from '../ui/kit'
import { CommuneBars, CommuneSelect, DayBars, DayPicker, Head, Select, Table, WasteSelect, useCanPlan, useFilters } from './parts'

type Row = Stock & { site: SiteBrief; has_request: boolean; open_that_day: boolean }
type Data = {
  day: string
  days: ({ day: string } & Record<Waste, number>)[]
  /** 80 % range of the total, summed over the workshops that have one */
  range_days: { day: string; low: number; high: number; sites_with_range: number }[]
  by_commune: { commune: string; litres: number }[]
  sites: Row[]
  accuracy: { collections: number; average_error: number | null; average_litres: number | null }
  model: {
    at: string
    chosen: 'average' | 'regression' | 'boosting' | 'bayes'
    error_average: number | null
    /** error of the gradient-boosting model (the field kept its old name) */
    error_regression: number | null
    error_bayes: number | null
    days_tested: number
  } | null
}
const SORT: Record<string, (a: Row, b: Row) => number> = {
  readiness: (a, b) => readinessOrder[a.readiness] - readinessOrder[b.readiness] || b.litres - a.litres,
  litres: (a, b) => b.litres - a.litres,
  share: (a, b) => b.share - a.share,
  name: (a, b) => a.site.name.localeCompare(b.site.name),
}

/** W-07 */
export function Forecast() {
  const { t, litres, num, day: showDay, dateTime } = useI18n()
  const [get, set] = useFilters()
  const [sort, setSort] = useState('readiness')
  const canPlan = useCanPlan()
  const day = get('day') || isoDay(1)
  const waste = (get('waste') || 'oil') as Waste
  const commune = get('commune')
  const data = useQuery({
    queryKey: ['gov', 'forecast', day, waste, commune],
    queryFn: () => api<Data>(`gov/forecast${query({ day, waste, commune })}`),
    placeholderData: (old) => old,
  })
  return (
    <>
      <Head title={t('Prévision')}>
        <WasteSelect value={waste} onChange={(v) => set({ waste: v })} />
        <CommuneSelect value={commune} onChange={(v) => set({ commune: v })} />
      </Head>
      <DayPicker value={day} onChange={(v) => set({ day: v })} />
      <Loaded query={data}>
        {(d) => {
          const total = d.sites.reduce((n, s) => n + s.litres, 0)
          const ready = d.sites.filter((s) => s.readiness === 'ready' || s.readiness === 'urgent')
          const m = d.model
          const lo = d.sites.reduce((n, s) => n + (s.low ?? s.litres), 0)
          const hi = d.sites.reduce((n, s) => n + (s.high ?? s.litres), 0)
          const risky = d.sites.filter((s) => s.overflow_risk).length
          const range = new Map((d.range_days ?? []).map((r) => [r.day, r]))
          return (
            <>
              <section className="lead">
                <div className="main">
                  <p>{t('{w} attendue dans les ateliers, {d}', { w: t(WASTE[waste]), d: showDay(d.day, 'long') })}</p>
                  <p className="fig">{t('Environ {n}', { n: litres(total) })}</p>
                  {hi > lo && <p className="small">{t('Fourchette probable : entre {a} et {b}', { a: num(lo), b: litres(hi) })}</p>}
                  {risky > 0 && <p className="small">{t('{n} ateliers risquent de déborder ce jour-là', { n: risky })}</p>}
                </div>
                <div>
                  <p className="fig">{litres(ready.reduce((n, s) => n + s.litres, 0))}</p>
                  <p>{t('dans {n} ateliers prêts à collecter', { n: ready.length })}</p>
                </div>
                {canPlan && (
                  <Link className="btn primary" to={`/w/planning${query({ day, waste })}`}>
                    {t('Planifier ce jour')}
                  </Link>
                )}
              </section>
              <div className="cols">
                <section className="rule">
                  <DayBars title={t('Stock total estimé par jour, en litres')} days={d.days.map((x) => ({ day: x.day, litres: x[waste], low: range.get(x.day)?.low, high: range.get(x.day)?.high }))} waste={waste} expected current={d.day} />
                </section>
                <section className="stack rule">
                  <h2>{t('Par commune')}</h2>
                  <CommuneBars rows={d.by_commune} />
                </section>
              </div>
              <section className="stack rule">
                <div className="head">
                  <h2>{t('Par atelier')}</h2>
                  <Select
                    label={t('Trier par')}
                    value={sort}
                    onChange={setSort}
                    options={[
                      ['readiness', t('Urgence')],
                      ['litres', t('Litres')],
                      ['share', t('Remplissage')],
                      ['name', t('Nom')],
                    ]}
                  />
                </div>
                {d.sites.length ? (
                  <Table
                    tall
                    caption={t('Par atelier')}
                    rows={[...d.sites].sort(SORT[sort])}
                    id={(s) => s.site.id}
                    columns={[
                      { key: 's', name: t('Atelier'), cell: (s) => <><Link to={`/w/sites/${s.site.id}`}>{s.site.name}</Link><br /><span className="small muted">{s.site.commune}</span></> },
                      { key: 'r', name: t('État'), cell: (s) => <Status code={s.readiness} words={READINESS} /> },
                      { key: 'l', name: t('Litres attendus'), number: true, cell: (s) => <strong>{num(s.litres)}</strong> },
                      {
                        key: 'f',
                        name: t('Fourchette'),
                        number: true,
                        cell: (s) =>
                          s.low != null && s.high != null ? (
                            <>
                              {num(s.low)} – {num(s.high)}
                              {s.overflow_risk && <><br /><span className="small">{t('Risque de débordement')}</span></>}
                            </>
                          ) : (
                            '—'
                          ),
                      },
                      { key: 'p', name: t('Remplissage'), number: true, cell: (s) => <>{num(Math.min(100, s.share * 100))} % <MiniDrum share={s.share} waste={s.waste_type} /></> },
                      { key: 'c', name: t('Fiabilité'), cell: (s) => <>{t(CONFIDENCE[s.confidence])}<br /><span className="small muted">{s.basis && BASIS[s.basis.from] ? t(BASIS[s.basis.from], { n: s.basis.pickups_used, r: litres(s.basis.rate) }) : t('{n} collectes passées', { n: s.collections })}</span></> },
                      { key: 'q', name: t('Demande'), cell: (s) => (s.has_request ? t('Oui') : t('Non')) },
                      { key: 'o', name: t('Ouvert ce jour'), cell: (s) => (s.open_that_day ? t('Oui') : t('Non')) },
                      { key: 'd', name: t('Dernière information'), cell: (s) => (s.last_data ? showDay(s.last_data) : t('Aucune')) },
                    ]}
                  />
                ) : (
                  <Empty title={t('Aucun atelier pour ce liquide dans cette zone.')} />
                )}
              </section>
              <section className="stack rule" style={{ maxWidth: '75ch' }}>
                <h2>{t('Peut-on se fier à cette prévision ?')}</h2>
                <p>
                  {d.accuracy.average_error === null
                    ? t('Pas encore assez de collectes pour comparer la prévision au réel.')
                    : t('Sur les {n} dernières collectes comparables (30 jours), l’écart moyen est de {e} pour {l} collectés en moyenne.', {
                        n: d.accuracy.collections,
                        e: litres(d.accuracy.average_error),
                        l: litres(d.accuracy.average_litres ?? 0),
                      })}
                </p>
                {m && (
                  <p>
                    {t('Méthode utilisée : {m}. Calculée le {d}.', { m: t(METHOD[m.chosen]).toLowerCase(), d: dateTime(m.at) })}{' '}
                    {m.error_average !== null &&
                      t('Erreur sur {n} jours de test, en litres par atelier et par jour : moyenne {a}, boosting {b}, bayésien {c}. La méthode la plus juste est retenue.', {
                        n: m.days_tested,
                        a: num(m.error_average, 2),
                        b: m.error_regression === null ? '—' : num(m.error_regression, 2),
                        c: m.error_bayes === null ? '—' : num(m.error_bayes, 2),
                      })}
                  </p>
                )}
                <p>
                  {t('Le modèle bayésien part d’une valeur typique pour chaque type d’atelier, puis apprend le vrai rythme de chaque atelier à chaque collecte. La fourchette dit où le stock a 8 chances sur 10 de se trouver. La fiabilité est haute après au moins 6 collectes avec une information récente, moyenne après 3 collectes ou un niveau signalé dans la semaine, faible sinon.')}
                </p>
                <p className="small muted">{t('Ateliers : positions, noms et types réels issus d’OpenStreetMap (© contributeurs OpenStreetMap, ODbL). Les volumes sont simulés.')}</p>
                <Notice>{t('Ces mesures viennent de données simulées. Elles ne prouvent rien sur la précision en conditions réelles.')}</Notice>
              </section>
            </>
          )
        }}
      </Loaded>
    </>
  )
}
