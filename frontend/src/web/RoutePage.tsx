import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ApiError, api, query } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { LEFT_OUT, MISSED, ROUTE_STATUS, STOP_STATUS, WARNING, WASTE } from '../lib/labels'
import type { Reason, Route, Stop } from '../lib/types'
import { Button, Choices, Dialog, Empty, Loaded, Notice, Status, Tank, useProblem, useToast } from '../ui/kit'
import { MapView, type Path, type Pin } from '../ui/Map'
import { Head, Select, useCanPlan } from './parts'

type Change = { sites?: number[]; collector?: number; vehicle?: number }

function useReason() {
  const { t, num } = useI18n()
  return (r: Reason) =>
    ({
      overdue: t('demande en attente depuis {n} jours', { n: r.days ?? 0 }),
      requested: t('collecte demandée'),
      forecast_only: t('estimation seule, sans demande'),
      level: t('cuve à {n} %', { n: num(Math.min(100, r.percent ?? 0)) }),
    })[r.code] ?? r.code
}

/** W-09: the key screen of the demonstration */
export function RoutePage() {
  const { id } = useParams()
  const { t, day: showDay } = useI18n()
  const canPlan = useCanPlan()
  const client = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const problem = useProblem()
  const key = ['gov', 'route', id]
  const data = useQuery({ queryKey: key, queryFn: () => api<Route>(`gov/routes/${id}`) })
  const [asking, setAsking] = useState<'publish' | 'cancel' | null>(null)
  const version = data.data?.version
  const failed = (e: unknown) => {
    setAsking(null)
    if (e instanceof ApiError && e.code === 'newer_version') client.invalidateQueries({ queryKey: key })
  }
  const done = (r: Route) => {
    client.setQueryData(key, r)
    client.invalidateQueries({ queryKey: ['gov'], refetchType: 'none' })
  }
  const edit = useMutation({ mutationFn: (c: Change) => api<Route>(`gov/routes/${id}`, 'PATCH', { version, ...c }), onSuccess: done, onError: failed })
  const publish = useMutation({
    mutationFn: () => api<Route>(`gov/routes/${id}/publish`, 'POST', { version }),
    onError: failed,
    onSuccess: (r) => {
      setAsking(null)
      done(r)
      toast(t('Tournée publiée'))
    },
  })
  const cancel = useMutation({
    mutationFn: () => api<void>(`gov/routes/${id}`, 'DELETE', { version }),
    onError: failed,
    onSuccess: () => {
      const r = data.data!
      toast(r.status === 'draft' ? t('Brouillon supprimé') : t('Tournée annulée'))
      navigate(`/w/planning${query({ day: r.day, waste: r.waste_type })}`, { replace: true })
      client.removeQueries({ queryKey: key })
      client.invalidateQueries({ queryKey: ['gov'] })
    },
  })
  const error = edit.error ?? publish.error ?? cancel.error
  return (
    <Loaded query={data}>
      {(r) => {
        const draft = r.status === 'draft' && canPlan
        const over = r.planned_litres > r.vehicle.capacity
        return (
          <>
            <Head title={t('Tournée du {d}', { d: showDay(r.day, 'long') })}>
              <Status code={r.status} words={ROUTE_STATUS} />
              {canPlan && (r.status === 'draft' || r.status === 'published') && (
                <Button variant="danger" onClick={() => setAsking('cancel')}>
                  {r.status === 'draft' ? t('Supprimer le brouillon') : t('Annuler la tournée')}
                </Button>
              )}
              {draft && (
                <Button variant="primary" disabled={!r.stops.length || over || edit.isPending} onClick={() => setAsking('publish')}>
                  {t('Publier la tournée')}
                </Button>
              )}
            </Head>
            {Boolean(error) && (
              <Notice tone="bad" live>
                {problem(error)}
              </Notice>
            )}
            {over && draft && <Notice tone="bad">{t('Le volume prévu dépasse la capacité du camion. Retirez un arrêt ou changez de véhicule avant de publier.')}</Notice>}
            {r.self_made && r.status === 'in_progress' && <Notice>{t('Le collecteur a choisi ces demandes. Elles peuvent encore changer.')}</Notice>}
            {r.status === 'published' && canPlan && <Notice>{t('Tournée publiée. Pour la modifier, annulez-la puis générez-en une nouvelle : le collecteur et les ateliers seront prévenus.')}</Notice>}
            <Comparison r={r} />
            <Body r={r} draft={draft} busy={edit.isPending} change={(c) => edit.mutate(c)} />
            <Dialog open={asking === 'publish'} title={t('Publier cette tournée ?')} onClose={() => setAsking(null)}>
              <p>{t('{c} et les {n} ateliers seront prévenus. La date de collecte s’affichera chez eux.', { c: r.collector.name, n: r.stops.length })}</p>
              <div className="row">
                <Button variant="primary" busy={publish.isPending} onClick={() => publish.mutate()}>
                  {t('Publier la tournée')}
                </Button>
                <Button onClick={() => setAsking(null)}>{t('Revenir au brouillon')}</Button>
              </div>
            </Dialog>
            <Dialog open={asking === 'cancel'} title={r.status === 'draft' ? t('Supprimer ce brouillon ?') : t('Annuler cette tournée ?')} onClose={() => setAsking(null)}>
              <p>{r.status === 'draft' ? t('Personne n’a été prévenu. Les demandes restent en attente.') : t('Le collecteur et les ateliers seront prévenus. Les demandes repassent en attente.')}</p>
              <div className="row">
                <Button variant="danger" busy={cancel.isPending} onClick={() => cancel.mutate()}>
                  {r.status === 'draft' ? t('Supprimer le brouillon') : t('Annuler la tournée')}
                </Button>
                <Button onClick={() => setAsking(null)}>{t('Garder')}</Button>
              </div>
            </Dialog>
          </>
        )
      }}
    </Loaded>
  )
}

function Comparison({ r }: { r: Route }) {
  const { t, num, km, hours, litres } = useI18n()
  const base = r.baseline.distance_m
  const saved = base - r.distance_m
  const top = Math.max(base, r.distance_m, 1)
  const compared = r.stops.length > 1 && base > 0
  return (
    <section className="compare" aria-label={t('Comparaison')}>
      <div className="cols">
        <div className="stack">
          {compared && saved > 0 ? (
            <div>
              <p className="hero">{t('{n} km de moins', { n: num(saved / 1000, 1) })}</p>
              <p>{t('soit {p} % de route en moins pour les mêmes arrêts et les mêmes litres', { p: num((saved / base) * 100) })}</p>
            </div>
          ) : (
            <div>
              <p className="hero">{km(r.distance_m)}</p>
              {compared && <p>{t('Pas de gain par rapport à la tournée de référence.')}</p>}
            </div>
          )}
          {compared && (
            <div className="distances">
              <div>
                <div className="row between">
                  <span>{r.self_made ? t('Cette tournée (choisie par le collecteur)') : r.manual ? t('Cette tournée (composée à la main)') : t('Cette tournée')}</span>
                  <strong className="num">{km(r.distance_m)}</strong>
                </div>
                <div className="d" style={{ width: `${(r.distance_m / top) * 100}%` }} />
              </div>
              <div>
                <div className="row between">
                  <span>{t('Référence : ordre d’inscription des ateliers')}</span>
                  <strong className="num">{km(base)}</strong>
                </div>
                <div className="d baseline" style={{ width: `${(base / top) * 100}%` }} />
              </div>
            </div>
          )}
          <p className="small muted">
            {r.distance_source === 'road' ? t('Distances par la route.') : t('Distances estimées à vol d’oiseau (+30 %).')}{' '}
            {compared && t('La référence est une règle simple, pas la pratique actuelle, qui n’est pas mesurée.')}
          </p>
        </div>
        <div className="stack">
          <Tank litres={r.planned_litres} capacity={r.vehicle.capacity} waste={r.waste_type} label={t('Chargement prévu')} />
          <dl className="facts">
            {(
              [
                [t('Liquide'), t(WASTE[r.waste_type])],
                [t('Durée estimée'), hours(r.duration_s)],
                [t('Départ'), r.self_made ? r.depot.name : t('{p}, à 08:00', { p: r.depot.name })],
                [t('Livraison'), r.delivery.name],
                ...(compared && saved > 0
                  ? [[t('Carburant évité'), t('environ {n} (hypothèse : {f} L pour 100 km)', { n: litresOne(num, (saved / 100000) * r.vehicle.fuel_per_100km, t('L')), f: r.vehicle.fuel_per_100km })]]
                  : []),
                ...(['in_progress', 'completed'].includes(r.status) ? [[t('Déjà collecté'), litres(r.collected_litres)]] : []),
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  )
}
const litresOne = (num: (n: number, d?: number) => string, n: number, unit: string) => `${num(n, 1)} ${unit}`

function Body({ r, draft, busy, change }: { r: Route; draft: boolean; busy: boolean; change: (c: Change) => void }) {
  const { t, litres } = useI18n()
  const reason = useReason()
  const [show, setShow] = useState<('optimised' | 'baseline')[]>(['optimised'])
  const pins = useMemo<Pin[]>(
    () => [
      ...r.left_out.map((s) => ({ id: `o${s.site}`, at: [s.lat, s.lng] as [number, number], kind: 'out', label: `${s.name} (${t(LEFT_OUT[s.reason])})`, to: `/w/sites/${s.site}` })),
      { id: 'depot', at: [r.depot.lat, r.depot.lng], kind: 'place', text: 'D', label: r.depot.name },
      { id: 'delivery', at: [r.delivery.lat, r.delivery.lng], kind: 'place', text: 'R', label: r.delivery.name },
      ...r.stops.map((s) => ({ id: `s${s.site.id}`, at: [s.site.lat, s.site.lng] as [number, number], kind: s.status === 'collected' ? 'done' : '', text: String(s.order), label: s.site.name, to: `/w/sites/${s.site.id}` })),
    ],
    [r, t],
  )
  const paths = useMemo<Path[]>(
    () => [
      ...(show.includes('baseline') ? [{ id: 'b', line: r.baseline.geometry ?? [], kind: 'baseline' as const }] : []),
      ...(show.includes('optimised') ? [{ id: 'o', line: r.geometry, kind: 'optimised' as const }] : []),
    ],
    [r, show],
  )
  const planning = useQuery({
    queryKey: ['gov', 'planning', r.day, r.waste_type],
    queryFn: () =>
      api<{ collectors: { id: number; name: string; busy: boolean }[]; vehicles: { id: number; registration: string; capacity: number; busy: boolean }[] }>(
        `gov/planning${query({ day: r.day, waste: r.waste_type })}`,
      ),
    enabled: draft,
  })
  const ids = r.stops.map((s) => s.site.id)
  const move = (i: number, by: number) => {
    const next = [...ids]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    change({ sites: next })
  }
  return (
    <div className="split even">
      <div className="stack">
        <Choices
          legend={t('Tracés')}
          multiple
          options={[
            ['optimised', <><span className="line-key" aria-hidden />{t('Cette tournée')}</>],
            ['baseline', <><span className="line-key baseline" aria-hidden />{t('Référence')}</>],
          ]}
          value={show}
          onChange={(k) => setShow((now) => (now.includes(k) ? now.filter((x) => x !== k) : [...now, k]))}
        />
        <div style={{ height: 520 }}>
          <MapView pins={pins} paths={paths} label={t('Carte de la tournée. La liste donne les mêmes arrêts.')} />
        </div>
        <ul className="key">
          <li><span className="pin" aria-hidden>1</span>{t('Arrêt')}</li>
          <li><span className="pin out" aria-hidden />{t('Atelier laissé de côté')}</li>
          <li><span className="pin place" aria-hidden>D</span>{t('Dépôt')}</li>
          <li><span className="pin place" aria-hidden>R</span>{t('Centre de réception')}</li>
        </ul>
      </div>
      <div className="stack plate" aria-busy={busy}>
        {draft && planning.data ? (
          <div className="crew" style={{ gridTemplateColumns: '1fr 1fr' }}>
            <Select label={t('Collecteur')} value={String(r.collector.id)} onChange={(v) => change({ collector: Number(v) })} options={planning.data.collectors.filter((c) => !c.busy || c.id === r.collector.id).map((c) => [String(c.id), c.name])} />
            <Select label={t('Véhicule')} value={String(r.vehicle.id)} onChange={(v) => change({ vehicle: Number(v) })} options={planning.data.vehicles.filter((v) => !v.busy || v.id === r.vehicle.id).map((v) => [String(v.id), `${v.registration} (${litres(v.capacity)})`])} />
          </div>
        ) : (
          <p>
            {r.collector.name}, <span className="ltr">{r.vehicle.registration}</span>
          </p>
        )}
        <section>
          <div className="row between">
            <h2>{t('Arrêts dans l’ordre')}</h2>
            <span role="status" className="muted">
              {busy ? t('Nouveau calcul…') : draft ? t('Brouillon enregistré') : ''}
            </span>
          </div>
          {r.stops.length ? (
            <ol>
              {r.stops.map((s, i) => (
                <StopRow key={s.id} s={s} reasons={s.reasons.map(reason).join(', ')}>
                  {draft && (
                    <div className="moves">
                      <Button variant="quiet" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={t('Monter {s}', { s: s.site.name })}>
                        <ArrowUp size={18} aria-hidden />
                      </Button>
                      <Button variant="quiet" disabled={busy || i === r.stops.length - 1} onClick={() => move(i, 1)} aria-label={t('Descendre {s}', { s: s.site.name })}>
                        <ArrowDown size={18} aria-hidden />
                      </Button>
                      <Button variant="quiet" disabled={busy} onClick={() => change({ sites: ids.filter((x) => x !== s.site.id) })} aria-label={t('Retirer {s}', { s: s.site.name })}>
                        <X size={18} aria-hidden />
                      </Button>
                    </div>
                  )}
                </StopRow>
              ))}
            </ol>
          ) : (
            <Empty title={t('Aucun arrêt. Ajoutez des ateliers depuis la liste ci-dessous.')} />
          )}
        </section>
        {draft && Boolean(r.addable?.length) && (
          <details open={!r.stops.length}>
            <summary>{t('Ajouter un atelier ({n} possibles)', { n: r.addable!.length })}</summary>
            <ul>
              {r.addable!.map((s) => (
                <li key={s.id} className="item">
                  <div className="grow">
                    <Link to={`/w/sites/${s.id}`}>{s.name}</Link>
                    <p className="small">
                      {s.commune}, {litres(s.litres)}, {s.reasons.map(reason).join(', ')}
                    </p>
                  </div>
                  <Button disabled={busy} onClick={() => change({ sites: [...ids, s.id] })} aria-label={t('Ajouter {s}', { s: s.name })}>
                    {t('Ajouter')}
                  </Button>
                </li>
              ))}
            </ul>
          </details>
        )}
        {r.left_out.length > 0 && (
          <details>
            <summary>{t('Laissés de côté : {n} ateliers, avec la raison', { n: r.left_out.length })}</summary>
            <ul>
              {r.left_out.map((s) => (
                <li key={s.site} className="item">
                  <div className="grow">
                    <Link to={`/w/sites/${s.site}`}>{s.name}</Link>
                    <p className="small">{t(LEFT_OUT[s.reason] ?? s.reason)}</p>
                  </div>
                  <span className="num">{litres(s.litres)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </div>
  )
}

function StopRow({ s, reasons, children }: { s: Stop; reasons: string; children: React.ReactNode }) {
  const { t, litres, clock } = useI18n()
  return (
    <li className="item">
      <span className="order num">{s.order}</span>
      <div className="grow">
        <div className="row between">
          <Link to={`/w/sites/${s.site.id}`}>{s.site.name}</Link>
          <strong className="num">{litres(s.collection?.litres ?? s.planned_litres)}</strong>
        </div>
        <p className="small">
          {clock(s.eta_s)}, {s.site.commune}. {t('Raison : {r}', { r: reasons })}
        </p>
        {s.status !== 'pending' && <Status code={s.status} words={STOP_STATUS} />}
        {s.missed_reason && <span className="small"> {t(MISSED[s.missed_reason])}</span>}
        {s.collection && (
          <Link className="small" to={`/w/collections/${s.collection.id}`}>
            {t('Voir la collecte')}
          </Link>
        )}
        {s.warnings.map((w) => (
          <p key={w} className="error small">
            {t(WARNING[w] ?? w)}
          </p>
        ))}
      </div>
      {children}
    </li>
  )
}
