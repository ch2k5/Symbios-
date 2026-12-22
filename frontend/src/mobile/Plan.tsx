import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { SKIPPED } from '../lib/labels'
import type { Facility, Line, Waste } from '../lib/types'
import { Button, Choices, Field, FormError, Loaded, Notice, useToast } from '../ui/kit'
import { MapView, type Path, type Pin } from '../ui/Map'
import { useDay } from './day'
import { Screen } from './MobileApp'
import { useOpenRequests, type OpenRequest } from './Requests'

type Proposal = {
  stops: (OpenRequest & { eta_s: number; mine: boolean })[]
  new: number
  skipped: { site: string; reason: string }[]
  /** False in the evening: opening hours are then ignored. */
  hours_checked: boolean
  distance_m: number
  duration_s: number
  litres: number
  fuel: number
  available: number
  room: number
  asked: number
  geometry: Line
  start: { lat: number; lng: number }
  delivery: Facility
}
const COUNTS = ['3', '5', '8', '12']

/** C-11: say what is possible today, look at the proposal, then take it or not. */
export function PlanScreen() {
  const { t, num, km } = useI18n()
  const { day, direct } = useDay()
  const client = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const [waste, setWaste] = useState<Waste>(day?.route && day.route.status !== 'completed' ? day.route.waste_type : 'oil')
  const [count, setCount] = useState('5')
  const [fuel, setFuel] = useState('')
  const [most, setMost] = useState('')
  const open = useOpenRequests(waste)
  const propose = useMutation({
    mutationFn: () => api<Proposal>('collector/plan', 'POST', { count: Number(count), fuel, litres: most, waste_type: waste }),
    onSuccess: () => window.scrollTo(0, 0),
  })
  const accept = useMutation({
    mutationFn: (ids: number[]) => direct('collector/plan/accept', { requests: ids }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['open-requests'] })
      toast(t('Plan accepté'))
      navigate('/m/route', { replace: true })
    },
  })
  const p = propose.data
  if (p && p.new)
    return (
      <Screen
        title={t('Plan proposé')}
        back
        action={
          <Button variant="primary" className="big" busy={accept.isPending} onClick={() => accept.mutate(p.stops.filter((s) => !s.mine).map((s) => s.id))}>
            {t('Prendre ce plan')}
          </Button>
        }
      >
        <Result p={p} />
        <Notice>{t('Un plan se fait en entier. Vous pourrez l’annuler, mais pas en retirer une seule demande.')}</Notice>
        <FormError error={accept.error} />
        <Button onClick={() => propose.reset()}>{t('Changer mes choix')}</Button>
      </Screen>
    )
  return (
    <Screen title={t('Préparer un plan')} back>
      <Loaded query={open}>
        {(d) => (
          <form
            className="stack"
            style={{ gap: 'var(--s5)' }}
            onSubmit={(e) => {
              e.preventDefault()
              propose.mutate()
            }}
          >
            {p && !p.new && (
              <Notice tone="warn" live>
                {p.available ? t('Aucune demande ne tient dans ces limites. Augmentez les litres ou le carburant, ou videz le camion.') : t('Aucune demande libre pour le moment.')}
              </Notice>
            )}
            {!d.fixed && (
              <div className="switch">
                <Choices<Waste>
                  legend={t('Quel liquide ?')}
                  options={[
                    ['oil', t('Huile usagée')],
                    ['oily_water', t('Eau huileuse')],
                  ]}
                  value={waste}
                  onChange={setWaste}
                />
              </div>
            )}
            <Choices legend={t('Combien de demandes au maximum ?')} options={COUNTS.map((c) => [c, num(Number(c))])} value={count} onChange={setCount} />
            <Field
              label={t('Carburant dans le réservoir (facultatif)')}
              unit={t('L')}
              name="fuel"
              type="number"
              inputMode="decimal"
              min={1}
              step="any"
              value={fuel}
              onChange={(e) => setFuel(e.target.value)}
              error={propose.error}
              help={
                Number(fuel) > 0
                  ? t('Environ {k} possibles avec le {v}.', { k: km((Number(fuel) / d.vehicle.fuel_per_100km) * 100000), v: d.vehicle.registration })
                  : t('Le plan ne dépassera pas cette autonomie.')
              }
            />
            <Field
              label={t('Litres que vous pouvez prendre (facultatif)')}
              unit={t('L')}
              name="litres"
              type="number"
              inputMode="numeric"
              min={1}
              max={Math.round(d.room)}
              step="any"
              value={most}
              onChange={(e) => setMost(e.target.value)}
              error={propose.error}
              help={t('Au maximum {n} L : c’est la place libre dans le camion {v}.', { v: d.vehicle.registration, n: num(d.room) })}
            />
            <FormError error={propose.error} fields={['fuel', 'litres']} />
            <Button type="submit" variant="primary" className="big" busy={propose.isPending}>
              {t('Calculer le plan')}
            </Button>
          </form>
        )}
      </Loaded>
    </Screen>
  )
}

function Result({ p }: { p: Proposal }) {
  const { t, num, km, hours, litres, clock } = useI18n()
  const pins: Pin[] = [
    { id: 'start', at: [p.start.lat, p.start.lng], kind: 'place', text: 'D', label: t('Départ') },
    { id: 'delivery', at: [p.delivery.lat, p.delivery.lng], kind: 'place', text: 'R', label: p.delivery.name },
    ...p.stops.map((s, i) => ({ id: String(s.id), at: [s.site.lat, s.site.lng] as [number, number], kind: '', text: String(i + 1), label: s.site.name })),
  ]
  const paths: Path[] = [{ id: 'plan', line: p.geometry, kind: 'optimised' }]
  return (
    <>
      <section className="plate stack">
        <p className="hero-figure">
          {num(p.stops.length)} <small>{t('demandes')}</small>
        </p>
        <dl className="facts">
          {(
            [
              [t('À charger'), litres(p.litres)],
              [t('Distance'), km(p.distance_m)],
              [t('Durée'), hours(p.duration_s)],
              [t('Carburant'), t('environ {n}', { n: `${num(p.fuel, 1)} ${t('L')}` })],
            ] as const
          ).map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
      {p.new < p.asked && (
        <Notice>
          {p.new === p.available ? t('Toutes les demandes libres sont dans ce plan.') : t('Une demande de plus dépasserait la place ou le carburant disponible.')}
        </Notice>
      )}
      {!p.hours_checked && <Notice tone="warn">{t('La journée est finie : les horaires d’ouverture ne sont pas pris en compte.')}</Notice>}
      <div style={{ height: 280 }}>
        <MapView pins={pins} paths={paths} label={t('Carte du plan. La liste donne les mêmes demandes.')} />
      </div>
      <section className="stack">
        <h2>{t('Dans cet ordre')}</h2>
        <ol className="road">
            {p.stops.map((s, i) => (
              <li key={s.id}>
                <div className={`list-link ${i === 0 ? 'is-next' : ''}`}>
                  <span className="order num">{i + 1}</span>
                  <span className="grow">
                    <strong>{s.site.name}</strong>
                    <span className="small">
                      {s.site.commune}, {clock(s.eta_s)}, {km(s.metres)}
                    </span>
                    {s.mine && <span className="small">{t('Déjà prise par vous')}</span>}
                  </span>
                  <strong className="num">{litres(s.litres)}</strong>
                </div>
              </li>
            ))}
        </ol>
        <p className="small muted">{t('Calculé pour recueillir le plus d’huile utile avec le moins de route. Rien n’est réservé avant d’accepter.')}</p>
      </section>
      {p.skipped.length > 0 && (
        <section className="plate stack-tight">
          <h2>{t('Pourquoi pas les autres ?')}</h2>
          <ul className="stack-tight">
            {p.skipped.slice(0, 5).map((s) => (
              <li key={s.site}>
                <strong>{s.site}</strong> <span className="muted">{t(SKIPPED[s.reason] ?? s.reason)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
