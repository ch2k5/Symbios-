import { useQueryClient } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useI18n } from '../lib/i18n'
import { ROUTE_STATUS, STOP_STATUS, WASTE } from '../lib/labels'
import type { Route, Stop } from '../lib/types'
import { Button, Choices, Dialog, Empty, FormError, Loading, Notice, Status, Tank, useToast } from '../ui/kit'
import { MapView, type Path, type Pin } from '../ui/Map'
import { useDay } from './day'
import { NOTE, Screen, useNotes } from './MobileApp'

export function OfflineNote() {
  const { t, dateTime } = useI18n()
  const { online, lastSync } = useDay()
  if (online) return null
  return (
    <Notice tone="warn">
      {t('Hors connexion. Continuez : tout est gardé sur ce téléphone et partira plus tard.')}
      {lastSync && <span className="small">{t('Dernière mise à jour : {d}', { d: dateTime(lastSync) })}</span>}
    </Notice>
  )
}

/** C-01: the requests this collector has taken, one by one or as a plan */
export function Today() {
  const { t, day: showDay, litres, num, km } = useI18n()
  const { day, error, record, direct } = useDay()
  const client = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const notes = useNotes()
  const [asking, setAsking] = useState(false)
  const [view, setView] = useState<'list' | 'map'>('list')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<unknown>(null)
  const route = day?.route
  const next = route?.stops.find((s) => s.status === 'on_the_way') ?? route?.stops.find((s) => s.status === 'pending')

  // Another collector took one, or the workshop withdrew it: say why the list changed.
  const changes = notes.data?.items.filter((n) => !n.read && ['plan_changed', 'request_withdrawn', 'request_too_big'].includes(n.type)) ?? []
  const open = route?.self_made && route.status === 'in_progress' ? route.stops.filter((s) => s.status === 'pending' && !s.locked) : []

  const run = async (work: () => Promise<unknown>, message?: string) => {
    setBusy(true)
    setProblem(null)
    try {
      await work()
      if (message) toast(message)
      client.invalidateQueries({ queryKey: ['open-requests'] })
    } catch (e) {
      setProblem(e)
    } finally {
      setBusy(false)
      setAsking(false)
    }
  }
  const start = () => run(() => record(`collector/routes/${route!.id}/start`, {}, { kind: 'start', route: route!.id }))
  const leave = () => run(() => record(`collector/stops/${next!.id}/heading`, {}, { kind: 'heading', stop: next!.id }), t('L’atelier est prévenu'))
  const giveBack = () => run(() => direct(`collector/stops/${next!.id}/release`, {}), t('Demande annulée. Elle est de nouveau dans la liste.'))
  const cancelPlan = () =>
    run(async () => {
      await direct('collector/plan/cancel', {})
      navigate('/m')
    }, t('Plan annulé. Les demandes sont de nouveau dans la liste.'))
  const action =
    route?.status === 'published' ? (
      <Button variant="primary" className="big" busy={busy} onClick={start}>
        {t('Démarrer la tournée')}
      </Button>
    ) : route?.status === 'in_progress' && next ? (
      next.status === 'on_the_way' ? (
        <Link className="btn primary big" to={`/m/stop/${next.id}/record`}>
          {t('Noter la collecte')}
        </Link>
      ) : (
        <Button variant="primary" className="big" busy={busy} onClick={leave}>
          {t('Je suis en route')}
        </Button>
      )
    ) : route?.status === 'in_progress' && day!.loaded > 0 ? (
      <Link className="btn primary big" to="/m/load">
        {t('Livrer {n}', { n: litres(day!.loaded) })}
      </Link>
    ) : null

  return (
    <Screen title={t('Ma tournée')} action={action}>
      <OfflineNote />
      <FormError error={problem} />
      {!day ? (
        error ? (
          <FormError error={error} />
        ) : (
          <Loading />
        )
      ) : !route ? (
        <Empty title={t('Vous n’avez pas encore pris de demande.')}>
          <Link className="btn primary" to="/m">
            {t('Voir les demandes')}
          </Link>
          {day.next && (
            <Notice>
              {t('Prochaine tournée : {d}, {n} arrêts, {l} prévus.', {
                d: showDay(day.next.day, 'long'),
                n: day.next.stops_total,
                l: litres(day.next.planned_litres),
              })}
            </Notice>
          )}
        </Empty>
      ) : (
        <>
          {route.status === 'completed' ? (
            <Notice tone="good">
              {t('Tournée terminée : {a} arrêts collectés, {b} non collectés.', { a: route.stops_collected, b: route.stops_missed })}
            </Notice>
          ) : (
            next && (
              <NextStop key={next.id} stop={next}>
                {next.status === 'pending' && route.self_made && (
                  <>
                    {!next.locked && <Notice>{t('C’est votre prochain arrêt : les autres doivent attendre. Partez, ou annulez le plan.')}</Notice>}
                    <Button variant="danger" disabled={busy} onClick={next.locked ? giveBack : () => setAsking(true)}>
                      {next.locked ? t('Annuler cette demande') : t('Annuler le plan')}
                    </Button>
                  </>
                )}
              </NextStop>
            )
          )}
          {next && changes.length > 0 && (
            <Notice tone="warn" live>
              {changes.slice(0, 3).map((n) => (
                <p key={n.id}>
                  {t(NOTE[n.type], n.params)}
                </p>
              ))}
            </Notice>
          )}
          <Tank litres={day.loaded} capacity={route.vehicle.capacity} waste={route.waste_type} label={t('Dans le camion')} />
          <dl className="facts">
            <div>
              <dt>{t('Tournée')}</dt>
              <dd>
                <Status code={route.status} words={ROUTE_STATUS} />
              </dd>
            </div>
            <div>
              <dt>{t('Liquide')}</dt>
              <dd>{t(WASTE[route.waste_type])}</dd>
            </div>
            <div>
              <dt>{t('Prévu')}</dt>
              <dd className="num">
                {litres(route.planned_litres)}, {km(route.distance_m)}
              </dd>
            </div>
            <div>
              <dt>{t('Véhicule')}</dt>
              <dd className="ltr">{route.vehicle.registration}</dd>
            </div>
          </dl>
          <section className="stack">
            <div className="row between">
              <h2>
                {t('Arrêts : {a} sur {b} faits', { a: num(route.stops_collected + route.stops_missed), b: num(route.stops_total) })}
              </h2>
              <div className="switch">
                <Choices<'list' | 'map'>
                  legend={t('Affichage')}
                  options={[
                    ['list', t('Liste')],
                    ['map', t('Carte')],
                  ]}
                  value={view}
                  onChange={setView}
                />
              </div>
            </div>
            {view === 'map' ? <RouteMap route={route} /> : <StopList route={route} next={next?.id} />}
            {open.length > 0 && (next?.locked ?? true) && (
              <Button variant="danger" disabled={busy} onClick={() => setAsking(true)}>
                {t('Annuler le plan')}
              </Button>
            )}
          </section>
          <Dialog open={asking} title={t('Annuler le plan ?')} onClose={() => setAsking(false)}>
            <p>{t('Les demandes du plan retournent dans la liste. Celles que vous avez prises une par une restent à vous.')}</p>
            <div className="row">
              <Button variant="danger" busy={busy} onClick={cancelPlan}>
                {t('Annuler le plan')}
              </Button>
              <Button onClick={() => setAsking(false)}>{t('Garder le plan')}</Button>
            </div>
          </Dialog>
        </>
      )}
    </Screen>
  )
}

function NextStop({ stop, children }: { stop: Stop; children?: ReactNode }) {
  const { t, num, clock } = useI18n()
  return (
    <section className="next-stop" aria-label={t('Prochain arrêt')}>
      <p className="muted">{t('Prochain arrêt, vers {h}', { h: clock(stop.eta_s) })}</p>
      <div>
        <p className="name">
          <Link to={`/m/stop/${stop.id}`}>{stop.site.name}</Link>
        </p>
        <p>{stop.site.commune}</p>
      </div>
      <div className="amount">
        <span className="hero-figure">
          {num(stop.planned_litres)} <small>{t('L')}</small>
        </span>
        <span className="muted">{t('demandés')}</span>
      </div>
      {children}
    </section>
  )
}

function StopList({ route, next }: { route: Route; next?: number }) {
  const { t, litres, clock } = useI18n()
  return (
    <ol className="road">
      {route.stops.map((s) => (
        <li key={s.id}>
          <Link className={`list-link ${['collected', 'missed'].includes(s.status) ? 'is-done' : s.id === next ? 'is-next' : s.status === 'pending' ? 'is-pending' : ''}`} to={`/m/stop/${s.id}`}>
            <span className="order num">{s.order}</span>
            <span className="grow">
              <strong>{s.site.name}</strong>
              <span className="small">
                {s.site.commune}, {clock(s.eta_s)}
              </span>
              {route.self_made && s.status === 'pending' && !s.locked && s.id !== next && <span className="small">{t('Un autre collecteur peut encore la prendre')}</span>}
              <Status code={s.status} words={STOP_STATUS} />
            </span>
            <strong className="num">{litres(s.collection?.litres ?? s.planned_litres)}</strong>
          </Link>
        </li>
      ))}
    </ol>
  )
}

function RouteMap({ route }: { route: Route }) {
  const { t } = useI18n()
  const pins: Pin[] = [
    { id: 'depot', at: [route.depot.lat, route.depot.lng], kind: 'place', text: 'D', label: route.depot.name },
    { id: 'delivery', at: [route.delivery.lat, route.delivery.lng], kind: 'place', text: 'R', label: route.delivery.name },
    ...route.stops.map((s) => ({
      id: String(s.id),
      at: [s.site.lat, s.site.lng] as [number, number],
      kind: s.status === 'collected' ? 'done' : '',
      text: String(s.order),
      label: s.site.name,
      to: `/m/stop/${s.id}`,
    })),
  ]
  const paths: Path[] = [{ id: 'route', line: route.geometry, kind: 'optimised' }]
  return (
    <div style={{ height: 380 }}>
      <MapView pins={pins} paths={paths} label={t('Carte de la tournée. La liste donne les mêmes arrêts.')} />
    </div>
  )
}
