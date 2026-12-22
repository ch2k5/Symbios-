import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useI18n } from '../lib/i18n'
import { ROUTE_STATUS, STOP_STATUS, WASTE } from '../lib/labels'
import type { Route, Stop } from '../lib/types'
import { Button, Choices, Empty, FormError, Loading, Notice, Status, Tank } from '../ui/kit'
import { MapView, type Path, type Pin } from '../ui/Map'
import { useDay } from './day'
import { Screen } from './MobileApp'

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

/** C-01 */
export function Today() {
  const { t, day: showDay, litres, num, km } = useI18n()
  const { day, error, record } = useDay()
  const [view, setView] = useState<'list' | 'map'>('list')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<unknown>(null)
  const route = day?.route
  const next = route?.stops.find((s) => s.status === 'on_the_way') ?? route?.stops.find((s) => s.status === 'pending')

  const start = async () => {
    setBusy(true)
    setProblem(null)
    try {
      await record(`collector/routes/${route!.id}/start`, {}, { kind: 'start', route: route!.id })
    } catch (e) {
      setProblem(e)
    } finally {
      setBusy(false)
    }
  }
  const action =
    route?.status === 'published' ? (
      <Button variant="primary" className="big" busy={busy} onClick={start}>
        {t('Démarrer la tournée')}
      </Button>
    ) : route?.status === 'in_progress' && next ? (
      <Link className="btn primary big" to={`/m/stop/${next.id}`}>
        {t('Ouvrir l’arrêt {n}', { n: next.order })}
      </Link>
    ) : route?.status === 'in_progress' && day!.loaded > 0 ? (
      <Link className="btn primary big" to="/m/load">
        {t('Livrer {n}', { n: litres(day!.loaded) })}
      </Link>
    ) : null

  return (
    <Screen title={t('Tournée du jour')} action={action}>
      <span className="steel" hidden />
      <OfflineNote />
      <FormError error={problem} />
      {!day ? (
        error ? (
          <FormError error={error} />
        ) : (
          <Loading />
        )
      ) : !route ? (
        <Empty title={t('Pas de tournée aujourd’hui.')}>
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
            next && <NextStop stop={next} />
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
            {view === 'map' ? <RouteMap route={route} /> : <StopList route={route} next={next?.id} />}
          </section>
        </>
      )}
    </Screen>
  )
}

function NextStop({ stop }: { stop: Stop }) {
  const { t, num, clock } = useI18n()
  return (
    <section className="next-stop" aria-label={t('Prochain arrêt')}>
      <p className="muted">{t('Prochain arrêt, vers {h}', { h: clock(stop.eta_s) })}</p>
      <div>
        <p className="name">{stop.site.name}</p>
        <p>{stop.site.commune}</p>
      </div>
      <div className="amount">
        <span className="hero-figure">
          {num(stop.planned_litres)} <small>{t('L')}</small>
        </span>
        <span className="muted">{t('prévus')}</span>
      </div>
      {!stop.confirmed && <Unconfirmed />}
    </section>
  )
}

export function Unconfirmed() {
  const { t } = useI18n()
  return <Notice tone="warn">{t('Non confirmé : volume estimé, l’atelier n’a pas fait de demande.')}</Notice>
}

function StopList({ route, next }: { route: Route; next?: number }) {
  const { t, litres, clock } = useI18n()
  return (
    <ol className="list">
      {route.stops.map((s) => (
        <li key={s.id}>
          <Link className={`list-link ${['collected', 'missed'].includes(s.status) ? 'is-done' : s.id === next ? 'is-next' : ''}`} to={`/m/stop/${s.id}`}>
            <span className="order num">{s.order}</span>
            <span className="grow">
              <strong>{s.site.name}</strong>
              <span className="small">
                {s.site.commune}, {clock(s.eta_s)}
                {!s.confirmed && `, ${t('non confirmé')}`}
              </span>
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
