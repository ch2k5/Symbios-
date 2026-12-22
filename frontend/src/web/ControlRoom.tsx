import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Banknote, ClipboardList, Droplet, Flag, Fuel, Inbox, Leaf, Route as RouteIcon, Sparkles, Truck as TruckIcon, Zap } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { api, query } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { TRUCK_STATE, WASTE } from '../lib/labels'
import type { Facility, Line, RouteBrief, SiteBrief, StopStatus, Waste } from '../lib/types'
import { Button, Empty, FormError, Loaded, useToast } from '../ui/kit'
import { MapView, type Path, type Pin } from '../ui/Map'
import { useCanPlan } from './parts'

type Crew = RouteBrief & {
  geometry: Line
  /** Last place known from the records. There is no GPS tracking. */
  lat: number
  lng: number
  loaded: number
  state: 'completed' | 'waiting' | 'late' | 'on_the_way' | 'at_stop' | 'ready'
  progress: number
  next: { name: string; eta_s: number } | null
  stops: { id: number; order: number; status: StopStatus; site: SiteBrief }[]
  saved_m: number
}
export type Live = {
  at: string
  trucks: Crew[]
  vehicles: number
  facilities: Facility[]
  free: { id: number; site: SiteBrief; litres: number }[]
  stops: { done: number; on_the_way: number; pending: number }
  nearly_full: number
  drums: number
  saved: { km: number; percent: number; fuel: number; da: number; co2: number; routes: number }
  saved_by_day: { day: string; percent: number }[]
  action: {
    request: number
    site: SiteBrief
    litres: number
    waste_type: Waste
    days: number
    collector: { id: number; name: string }
    km: number
    minutes: number
    room: number
    busy: boolean
  } | null
  system: { agent: boolean; forecast_at: string | null; sms: boolean; demo: boolean }
}
// Told apart by colour-blind people too, and every truck also has its name in the list.
const COLOURS = ['#3B8AE0', '#C2570C', '#6A2C91']
const colour = (i: number) => COLOURS[i] ?? '#17171A'

export function useLive(days: string, commune: string) {
  return useQuery({ queryKey: ['gov', 'live', days, commune], queryFn: () => api<Live>(`gov/live${query({ days, commune })}`), refetchInterval: 8000, placeholderData: (old) => old })
}

/** W-03, upper part: what is happening now, and what to do next. */
export function ControlRoom({ days, commune, litres, collections, open, overdue }: { days: string; commune: string; litres: number; collections: number; open: number; overdue: number }) {
  const { t, num, litres: L_, time } = useI18n()
  const live = useLive(days, commune)
  return (
    <Loaded query={live}>
      {(d) => {
        const out = d.trucks.filter((x) => !['completed', 'waiting', 'ready'].includes(x.state)).length
        return (
          <>
            <section className="kpis" aria-label={t('Chiffres clés')}>
              <Kpi icon={<Droplet />} label={t('Huile collectée')} value={L_(litres)} note={t('{n} collectes', { n: num(collections) })} strong />
              <Kpi icon={<Inbox />} label={t('Demandes ouvertes')} value={num(open)} note={overdue ? t('dont {n} en retard', { n: num(overdue) }) : t('aucune en retard')} to="/w/requests" />
              <Kpi icon={<Flag />} label={t('Cuves presque pleines')} value={num(d.nearly_full)} note={t('80 % et plus, estimé')} to="/w/forecast" />
              <Kpi icon={<TruckIcon />} label={t('Camions en tournée')} value={t('{a} sur {b}', { a: num(out), b: num(d.vehicles) })} note={t('Arrêts faits : {n}', { n: num(d.stops.done) })} />
              <Kpi icon={<RouteIcon />} label={t('Route évitée')} value={`${num(d.saved.km)} ${t('km')}`} note={t('{p} % de moins', { p: num(d.saved.percent) })} />
              <Kpi icon={<Fuel />} label={t('Diesel évité')} value={L_(d.saved.fuel)} note={t('sur {n} tournées', { n: num(d.saved.routes) })} />
            </section>
            {commune && <p className="small muted">{t('Les camions, la carte, la route et le diesel concernent toutes les communes.')}</p>}

            <div className="room">
              <LiveMap d={d} />
              <section className="rule crews">
                <div className="row between">
                  <h2>{t('Camions du jour')}</h2>
                  <span className="live small">
                    <i aria-hidden />
                    {t('Mis à jour à {h}', { h: time(d.at) })}
                  </span>
                </div>
                {d.trucks.length ? (
                  <ul>
                    {d.trucks.map((x, i) => (
                      <CrewRow key={x.id} x={x} i={i} />
                    ))}
                  </ul>
                ) : (
                  <Empty title={t('Aucun camion en tournée aujourd’hui.')} />
                )}
              </section>
            </div>

            <div className="trio">
              <section className="rule stack">
                <SavedLine days={d.saved_by_day} mean={d.saved.percent} />
              </section>
              <NextAction d={d} />
              <section className="rule stack">
                <h2>{t('Impact des tournées')}</h2>
                <ul className="impact">
                  <li>
                    <Banknote aria-hidden />
                    <strong className="num">
                      {num(d.saved.da)} {t('DA')}
                    </strong>
                    <span>{t('de diesel économisés')}</span>
                  </li>
                  <li>
                    <Leaf aria-hidden />
                    <strong className="num">
                      {num(d.saved.co2)} {t('kg')}
                    </strong>
                    <span>{t('de CO₂ évités')}</span>
                  </li>
                </ul>
                <p className="small muted">{t('Par rapport aux mêmes arrêts faits dans l’ordre d’inscription. Diesel à 31 DA le litre.')}</p>
              </section>
            </div>
          </>
        )
      }}
    </Loaded>
  )
}

function Kpi({ icon, label, value, note, to, strong }: { icon: ReactNode; label: string; value: string; note: string; to?: string; strong?: boolean }) {
  const body = (
    <>
      <span className="ico" aria-hidden>
        {icon}
      </span>
      <span>
        <span className="small">{label}</span>
        <strong className="num">{value}</strong>
        <span className="small muted">{note}</span>
      </span>
    </>
  )
  return to ? (
    <Link className="kpi" to={to}>
      {body}
    </Link>
  ) : (
    <div className={`kpi ${strong ? 'strong' : ''}`}>{body}</div>
  )
}

function LiveMap({ d }: { d: Live }) {
  const { t, num, litres } = useI18n()
  // Drawn again only when something moved, not at every refresh.
  const key = JSON.stringify([d.trucks.map((x) => [x.id, x.version, x.state, x.geometry.length]), d.free.map((f) => f.id)])
  const [pins, paths] = useMemo<[Pin[], Path[]]>(() => {
    const at = (s: { lat: number; lng: number }): [number, number] => [s.lat, s.lng]
    return [
      [
        ...d.facilities.map((f) => ({ id: `f${f.id}`, at: at(f), kind: 'place', text: f.is_depot ? 'D' : 'R', label: f.name })),
        ...d.free.map((f) => ({ id: `r${f.id}`, at: at(f.site), kind: 'free', label: `${f.site.name}, ${litres(f.litres)}`, to: `/w/sites/${f.site.id}` })),
        ...d.trucks.flatMap((x, i) =>
          x.stops.map((s) => ({
            id: `s${s.id}`,
            at: at(s.site),
            kind: s.status === 'collected' || s.status === 'missed' ? 'step past' : 'step',
            text: String(s.order),
            colour: colour(i),
            label: `${s.site.name}, ${x.collector.name}`,
            to: `/w/sites/${s.site.id}`,
          })),
        ),
        ...d.trucks.map((x, i) => ({ id: `t${x.id}`, at: at(x), kind: 'truck', colour: colour(i), label: `${x.collector.name}, ${t(TRUCK_STATE[x.state])}`, to: `/w/routes/${x.id}` })),
      ],
      d.trucks.map((x, i) => ({ id: String(x.id), line: x.geometry, kind: 'other', colour: colour(i) })),
    ]
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, t, litres])
  const rows: [string, string, number][] = [
    ['done', t('Faits'), d.stops.done],
    ['going', t('En route'), d.stops.on_the_way],
    ['todo', t('À faire'), d.stops.pending],
    ['free', t('Demandes libres'), d.free.length],
  ]
  return (
    <div className="stage">
      <MapView pins={pins} paths={paths} label={t('Carte en direct. Les camions sont aussi dans la liste.')} />
      <div className="over">
        <strong>{t('Arrêts du jour')}</strong>
        <ul>
          {rows.map(([kind, name, n]) => (
            <li key={kind}>
              <i className={kind} aria-hidden />
              {name}
              <strong className="num">{num(n)}</strong>
            </li>
          ))}
        </ul>
      </div>
      <p className="where small">{t('Camion : dernier lieu noté, sans suivi GPS')}</p>
    </div>
  )
}

function CrewRow({ x, i }: { x: Crew; i: number }) {
  const { t, num, clock, litres } = useI18n()
  return (
    <li className="crew-row">
      <span className="badge-truck" style={{ background: colour(i) }} aria-hidden>
        <TruckIcon size={22} />
      </span>
      <div className="grow">
        <div className="row between">
          <Link to={`/w/routes/${x.id}`}>{x.collector.name}</Link>
          <span className={`state ${x.state}`}>{t(TRUCK_STATE[x.state])}</span>
        </div>
        <p className="small muted">
          <span className="ltr">{x.vehicle.registration}</span>, {t(WASTE[x.waste_type]).toLowerCase()}
        </p>
        <div className="progress" role="img" aria-label={t('{a} sur {b}', { a: num(x.stops_collected + x.stops_missed), b: num(x.stops_total) })}>
          <div style={{ width: `${x.progress * 100}%`, background: colour(i) }} />
        </div>
        <div className="row between small">
          <span>{x.next ? t('Prochain : {s}, {h}', { s: x.next.name, h: clock(x.next.eta_s) }) : t('Aucun arrêt restant')}</span>
          <span className="num">{t('{a} sur {b}', { a: num(x.stops_collected + x.stops_missed), b: num(x.stops_total) })}</span>
        </div>
        <p className="small muted">{t('À bord : {n}', { n: `${litres(x.loaded)} / ${litres(x.vehicle.capacity)}` })}</p>
      </div>
    </li>
  )
}

function NextAction({ d }: { d: Live }) {
  const { t, num, litres } = useI18n()
  const canPlan = useCanPlan()
  const client = useQueryClient()
  const toast = useToast()
  const a = d.action
  const assign = useMutation({
    mutationFn: () => api('gov/assign', 'POST', { request: a!.request, collector: a!.collector.id }),
    onSuccess: () => toast(t('Demande confiée à {c}', { c: a!.collector.name })),
    onSettled: () => client.invalidateQueries({ queryKey: ['gov'] }),
  })
  return (
    <section className="next-action stack">
      <h2>
        <Zap size={20} aria-hidden />
        {t('Prochaine action conseillée')}
      </h2>
      {a ? (
        <>
          <p className="what">
            {t('Confier {s} à {c}', { s: a.site.name, c: a.collector.name })}
          </p>
          <p>
            {t('{l} à collecter, demande de {n} j. Le camion est à {k} km et a {r} de place.', { l: litres(a.litres), n: num(a.days), k: num(a.km, 1), r: litres(a.room) })}
          </p>
          <FormError error={assign.error} />
          {canPlan && (
            <Button className="ink" busy={assign.isPending} onClick={() => assign.mutate()}>
              {t('Confier la demande')}
            </Button>
          )}
        </>
      ) : (
        <p>{t('Rien à faire : toutes les demandes qui tiennent dans un camion sont prises.')}</p>
      )}
      <p className="small ai">
        <Sparkles size={16} aria-hidden />
        {d.system.agent ? t('IA de priorisation active, entraînée en simulation') : t('Optimiseur actif, sans IA')}
      </p>
    </section>
  )
}

/** Share of the road avoided each day. The table says the same as the line. */
function SavedLine({ days, mean }: { days: { day: string; percent: number }[]; mean: number }) {
  const { t, num, day } = useI18n()
  const title = t('Route évitée par jour, en %')
  if (days.length < 2) return <Empty title={t('Pas encore assez de tournées pour une courbe.')} />
  const W = 320
  const H = 150
  const x = (i: number) => (i / (days.length - 1)) * W
  const y = (v: number) => H - (v / 100) * H
  const line = days.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(d.percent).toFixed(1)}`).join('')
  return (
    <figure>
      <figcaption className="row between">
        <h2 className="chart-title">{title}</h2>
        <strong className="fig">{t('{p} % en moyenne', { p: num(mean) })}</strong>
      </figcaption>
      <div className="curve" role="img" aria-label={t('{t}. Les valeurs sont dans le tableau en dessous.', { t: title })}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden>
          {[0, 50, 100].map((v) => (
            <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} className="gridline" />
          ))}
          <path d={`${line}L${W} ${H}L0 ${H}Z`} className="area" />
          <path d={line} className="stroke" />
        </svg>
        {days.map((d, i) => (
          <span key={d.day} className="spot" style={{ insetInlineStart: `${(x(i) / W) * 100}%`, bottom: `${d.percent}%` }}>
            <span className="tip num">
              {day(d.day)} : {num(d.percent)} %
            </span>
          </span>
        ))}
      </div>
      <div className="ticks" aria-hidden>
        <span>{day(days[0].day, 'short')}</span>
        <span>{day(days[days.length - 1].day, 'short')}</span>
      </div>
      <details>
        <summary>{t('Voir le tableau')}</summary>
        <ul className="mini-table">
          {days.map((d) => (
            <li key={d.day} className="row between small">
              <span>{day(d.day)}</span>
              <span className="num">{num(d.percent)} %</span>
            </li>
          ))}
        </ul>
      </details>
    </figure>
  )
}

export function SystemState({ days, commune }: { days: string; commune: string }) {
  const { t, dateTime } = useI18n()
  const live = useLive(days, commune)
  if (!live.data) return null
  const s = live.data.system
  const rows: [string, boolean, string][] = [
    [t('Optimiseur de tournées'), true, t('Actif')],
    [t('IA de priorisation'), s.agent, s.agent ? t('Active') : t('Désactivée')],
    [t('Prévisions'), Boolean(s.forecast_at), s.forecast_at ? t('Calculées le {d}', { d: dateTime(s.forecast_at) }) : t('Pas encore calculées')],
    [t('Envoi de SMS'), s.sms, t('Pas encore raccordé')],
  ]
  return (
    <section className="rule stack">
      <h2>
        <ClipboardList size={20} aria-hidden /> {t('État du système')}
      </h2>
      <ul className="system">
        {rows.map(([name, on, text]) => (
          <li key={name}>
            <i className={on ? 'on' : ''} aria-hidden />
            <span className="grow">{name}</span>
            <span className={on ? '' : 'muted'}>{text}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
