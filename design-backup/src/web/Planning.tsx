import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, query } from '../lib/api'
import { isoDay, useI18n } from '../lib/i18n'
import { ROUTE_STATUS } from '../lib/labels'
import type { Facility, RouteBrief, Waste } from '../lib/types'
import { Button, Empty, FormError, Loaded, Notice, Status, useToast } from '../ui/kit'
import { DayPicker, Head, Select, Table, WasteSelect, useCanPlan, useFilters } from './parts'

type Data = {
  day: string
  waste_type: Waste
  routes: RouteBrief[]
  collectors: { id: number; name: string; busy: boolean }[]
  vehicles: { id: number; registration: string; capacity: number; busy: boolean }[]
  depots: Facility[]
  ready: { sites: number; litres: number; confirmed_litres: number; not_visitable: number }
}
type Crew = { collector: string; vehicle: string }

/** W-08 */
export function Planning() {
  const { t, litres, num, km, hours, day: showDay } = useI18n()
  const [get, set] = useFilters()
  const canPlan = useCanPlan()
  const day = get('day') || isoDay(1)
  const waste = (get('waste') || 'oil') as Waste
  const data = useQuery({ queryKey: ['gov', 'planning', day, waste], queryFn: () => api<Data>(`gov/planning${query({ day, waste })}`) })
  return (
    <>
      <Head title={t('Tournées')}>
        <WasteSelect value={waste} onChange={(v) => set({ waste: v })} />
      </Head>
      <DayPicker value={day} onChange={(v) => set({ day: v })} />
      <Loaded query={data}>
        {(d) => (
          <>
            <section className="lead">
              <div className="main">
                <p>{t('À collecter {d}', { d: showDay(day, 'long') })}</p>
                <p className="fig">{t('Environ {n}', { n: litres(d.ready.litres) })}</p>
                <p className="muted">{t('dans {n} ateliers prêts et ouverts', { n: d.ready.sites })}</p>
              </div>
              <div>
                <p className="fig">{litres(d.ready.confirmed_litres)}</p>
                <p>{t('confirmés par une demande')}</p>
              </div>
              <div>
                <p className="fig">{num(d.ready.not_visitable)}</p>
                <p>{t('ateliers prêts mais fermés ou déjà planifiés')}</p>
              </div>
            </section>
            {day > isoDay(1) && <Notice>{t('Aperçu : plus le jour est loin, plus les volumes peuvent changer. Générez de nouveau la veille.')}</Notice>}
            {canPlan ? <Generate key={`${day}${waste}`} d={d} /> : <Notice>{t('Votre rôle permet de consulter les tournées, pas de les modifier.')}</Notice>}
            <section className="stack rule">
              <h2>{t('Tournées de ce jour')}</h2>
              {d.routes.length ? (
                <Table
                  caption={t('Tournées de ce jour')}
                  rows={d.routes}
                  id={(r) => r.id}
                  columns={[
                    { key: 'c', name: t('Collecteur'), cell: (r) => <Link to={`/w/routes/${r.id}`}>{r.collector.name}</Link> },
                    { key: 's', name: t('Statut'), cell: (r) => <Status code={r.status} words={ROUTE_STATUS} /> },
                    { key: 'v', name: t('Véhicule'), cell: (r) => <span className="ltr">{r.vehicle.registration}</span> },
                    { key: 'n', name: t('Arrêts'), number: true, cell: (r) => r.stops_total },
                    { key: 'l', name: t('Litres prévus'), number: true, cell: (r) => t('{a} sur {b}', { a: num(r.planned_litres), b: num(r.vehicle.capacity) }) },
                    { key: 'd', name: t('Distance'), number: true, cell: (r) => km(r.distance_m) },
                    { key: 't', name: t('Durée'), number: true, cell: (r) => hours(r.duration_s) },
                  ]}
                />
              ) : (
                <Empty title={t('Rien de planifié pour ce jour.')} />
              )}
            </section>
          </>
        )}
      </Loaded>
    </>
  )
}

function Generate({ d }: { d: Data }) {
  const { t, litres } = useI18n()
  const client = useQueryClient()
  const navigate = useNavigate()
  const toast = useToast()
  const people = d.collectors.filter((c) => !c.busy)
  const trucks = d.vehicles.filter((v) => !v.busy)
  const [crews, setCrews] = useState<Crew[]>(() => (people[0] && trucks[0] ? [{ collector: String(people[0].id), vehicle: String(trucks[0].id) }] : []))
  const [depot, setDepot] = useState(String(d.depots[0]?.id ?? ''))
  const make = useMutation({
    mutationFn: (manual: boolean) =>
      api<{ routes: number[] }>('gov/routes', 'POST', {
        day: d.day,
        waste_type: d.waste_type,
        depot: Number(depot),
        crews: crews.map((c) => ({ collector: Number(c.collector), vehicle: Number(c.vehicle) })),
        manual,
      }),
    onSuccess: ({ routes }, manual) => {
      client.invalidateQueries({ queryKey: ['gov'] })
      if (manual || routes.length === 1) navigate(`/w/routes/${routes[0]}`)
      else toast(t('{n} tournées générées', { n: routes.length }))
    },
  })
  if (!people.length || !trucks.length)
    return <Notice tone="warn">{t('Tous les collecteurs ou tous les véhicules ont déjà une tournée ce jour-là.')}</Notice>
  const free = <T extends { id: number }>(all: T[], key: keyof Crew, own: string) => all.filter((x) => String(x.id) === own || !crews.some((c) => c[key] === String(x.id)))
  const add = () => {
    const c = free(people, 'collector', '')[0]
    const v = free(trucks, 'vehicle', '')[0]
    setCrews([...crews, { collector: String(c.id), vehicle: String(v.id) }])
  }
  const drafts = d.routes.some((r) => r.status === 'draft')
  return (
    <section className="stack rule">
      <h2>{t('Équipes du jour')}</h2>
      <div className="stack" style={{ maxWidth: 720 }}>
        {crews.map((crew, i) => {
          const change = (c: Partial<Crew>) => setCrews(crews.map((x, j) => (j === i ? { ...x, ...c } : x)))
          return (
            <div className="crew" key={i}>
              <Select label={t('Collecteur {n}', { n: i + 1 })} value={crew.collector} onChange={(v) => change({ collector: v })} options={free(people, 'collector', crew.collector).map((c) => [String(c.id), c.name])} />
              <Select label={t('Véhicule {n}', { n: i + 1 })} value={crew.vehicle} onChange={(v) => change({ vehicle: v })} options={free(trucks, 'vehicle', crew.vehicle).map((v) => [String(v.id), `${v.registration} (${litres(v.capacity)})`])} />
              <Button aria-label={t('Retirer l’équipe {n}', { n: i + 1 })} disabled={crews.length === 1} onClick={() => setCrews(crews.filter((_, j) => j !== i))}>
                <Trash2 size={18} aria-hidden />
              </Button>
            </div>
          )
        })}
        <div>
          <Button variant="quiet" disabled={crews.length >= Math.min(people.length, trucks.length)} onClick={add}>
            <Plus size={18} aria-hidden />
            {t('Ajouter une équipe')}
          </Button>
        </div>
        {d.depots.length > 1 && <Select label={t('Départ')} value={depot} onChange={setDepot} options={d.depots.map((f) => [String(f.id), f.name])} />}
        {drafts && <Notice tone="warn">{t('Générer de nouveau remplace les brouillons de ce jour. Les tournées publiées ne changent pas.')}</Notice>}
        <FormError error={make.error} />
        <div className="row">
          <Button variant="primary" busy={make.isPending} disabled={!d.ready.sites} onClick={() => make.mutate(false)}>
            {crews.length > 1 ? t('Générer les tournées') : t('Générer la tournée')}
          </Button>
          <Button disabled={make.isPending || crews.length > 1} onClick={() => make.mutate(true)}>
            {t('Composer à la main')}
          </Button>
          {make.isPending && <span role="status">{t('Calcul en cours, quelques secondes.')}</span>}
        </div>
      </div>
    </section>
  )
}
