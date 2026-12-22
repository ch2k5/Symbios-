import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { LocateFixed } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { DAYS, SITE_STATUS, SITE_TYPE, WASTE, WEEK } from '../lib/labels'
import { useSession } from '../lib/session'
import type { Config, Hours, Site, User, Waste } from '../lib/types'
import { Button, Field, FormError, Loaded, Loading, Notice, Status, errorField, useProblem, useToast } from '../ui/kit'
import { MapView } from '../ui/Map'
import { Screen } from './MobileApp'

type Draft = {
  name: string
  type: string
  type_other: string
  commune: string
  position: [number, number] | null
  contact_phone: string
  services_per_day: string
  hours: Hours
  wastes: Partial<Record<Waste, { capacity: string; level: string }>>
}
const DRAFT = 'oilflow.registration'
const NO_PINS: never[] = []

/** G-01 Site registration (no site yet) and G-08 My site */
export function SiteForm() {
  const { t } = useI18n()
  const { user, config } = useSession()
  const known = Boolean(user?.site_id)
  const site = useQuery({ queryKey: ['owner', 'site'], queryFn: () => api<Site>('owner/site'), enabled: known, refetchInterval: false })
  const title = known ? t('Mon atelier') : t('Enregistrer votre atelier')
  if (!user || !config || (known && !site.data))
    return (
      <Screen title={title}>{known ? <Loaded query={site}>{() => <Loading />}</Loaded> : <Loading />}</Screen>
    )
  return (
    <Screen title={title}>
      <Form key={site.data?.id ?? 'new'} site={site.data} user={user} config={config} />
    </Screen>
  )
}

function firstDraft(site: Site | undefined, user: User): Draft {
  if (site)
    return {
      ...site,
      position: [site.lat, site.lng],
      services_per_day: site.services_per_day === null ? '' : String(site.services_per_day),
      wastes: Object.fromEntries(site.wastes.map((w) => [w.waste_type, { capacity: String(w.capacity), level: '' }])),
    }
  const saved = localStorage.getItem(`${DRAFT}.${user.id}`)
  if (saved) return JSON.parse(saved)
  return {
    name: '',
    type: '',
    type_other: '',
    commune: '',
    position: null,
    contact_phone: user.phone ?? '',
    services_per_day: '',
    hours: Object.fromEntries([6, 0, 1, 2, 3].map((d) => [d, ['08:00', '17:00']])),
    wastes: { oil: { capacity: '', level: '' } },
  }
}

function far(a: [number, number], b: [number, number]) {
  const x = (a[1] - b[1]) * 89
  const y = (a[0] - b[0]) * 111
  return Math.hypot(x, y) > 6
}

function Form({ site, user, config }: { site?: Site; user: User; config: Config }) {
  const { t } = useI18n()
  const { update } = useSession()
  const client = useQueryClient()
  const toast = useToast()
  const problem = useProblem()
  const [d, setD] = useState<Draft>(() => firstDraft(site, user))
  const [located, setLocated] = useState<'' | 'asking' | 'refused'>('')
  const set = (changes: Partial<Draft>) => setD((old) => ({ ...old, ...changes }))

  // Leaving part-way keeps what was entered.
  useEffect(() => {
    if (!site) localStorage.setItem(`${DRAFT}.${user.id}`, JSON.stringify(d))
  }, [d, site, user.id])

  const save = useMutation({
    mutationFn: () =>
      api<Site>('owner/site', site ? 'PATCH' : 'POST', {
        ...d,
        lat: d.position?.[0],
        lng: d.position?.[1],
        wastes: Object.entries(d.wastes).map(([waste_type, w]) => ({
          waste_type,
          capacity: w.capacity,
          ...(w.level === '' ? {} : { level: w.level }),
        })),
      }),
    onSuccess: (s) => {
      client.invalidateQueries({ queryKey: ['owner'] })
      toast(site ? t('Atelier mis à jour') : t('Atelier enregistré'))
      if (!site) {
        localStorage.removeItem(`${DRAFT}.${user.id}`)
        update({ site_id: s.id })
        window.scrollTo(0, 0)
      }
    },
  })
  const field = errorField(save.error)
  const communeAt = config.communes[d.commune]
  return (
    <form
      className="stack"
      style={{ gap: 'var(--s5)' }}
      onSubmit={(e) => {
        e.preventDefault()
        save.mutate()
      }}
    >
      {site && (
        <div className="stack-tight">
          <Status code={site.status} words={SITE_STATUS} />
          {site.status_reason && <p>{site.status_reason}</p>}
        </div>
      )}
      <Field label={t('Nom de l’atelier')} name="name" required minLength={2} maxLength={80} value={d.name} onChange={(e) => set({ name: e.target.value })} error={save.error} />
      <Field label={t('Activité')} name="type" error={save.error}>
        {(p) => (
          <select {...p} required value={d.type} onChange={(e) => set({ type: e.target.value })}>
            <option value="">{t('Choisir')}</option>
            {Object.entries(SITE_TYPE).map(([k, v]) => (
              <option key={k} value={k}>
                {t(v)}
              </option>
            ))}
          </select>
        )}
      </Field>
      {d.type === 'other' && (
        <Field label={t('Précisez l’activité')} name="type_other" required maxLength={80} value={d.type_other} onChange={(e) => set({ type_other: e.target.value })} error={save.error} />
      )}
      <Field label={t('Commune')} name="commune" error={save.error}>
        {(p) => (
          <select {...p} required value={d.commune} onChange={(e) => set({ commune: e.target.value, position: d.position ?? config.communes[e.target.value] ?? null })}>
            <option value="">{t('Choisir')}</option>
            {Object.keys(config.communes).map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        )}
      </Field>
      <section className="stack-tight" aria-labelledby="where">
        <h2 id="where">{t('Emplacement')}</h2>
        <p className="muted">{t('Touchez la carte ou déplacez le repère jusqu’à votre entrée.')}</p>
        <div style={{ height: 280 }}>
          <MapView
            label={t('Carte pour placer votre atelier')}
            pins={NO_PINS}
            picked={d.position}
            onPick={(lat, lng) => set({ position: [Number(lat.toFixed(5)), Number(lng.toFixed(5))] })}
          />
        </div>
        <Button
          busy={located === 'asking'}
          onClick={() => {
            setLocated('asking')
            navigator.geolocation.getCurrentPosition(
              (g) => {
                setLocated('')
                set({ position: [Number(g.coords.latitude.toFixed(5)), Number(g.coords.longitude.toFixed(5))] })
              },
              () => setLocated('refused'),
              { timeout: 10000 },
            )
          }}
        >
          <LocateFixed size={18} aria-hidden />
          {t('Utiliser ma position')}
        </Button>
        {located === 'refused' && <Notice>{t('Position indisponible. Placez le repère à la main sur la carte.')}</Notice>}
        {(field === 'position' || field === 'lat') && (
          <p className="error" role="alert">
            {field === 'lat' ? t('Placez le repère sur la carte.') : problem(save.error)}
          </p>
        )}
        {d.position && communeAt && far(d.position, communeAt) && <Notice tone="warn">{t('Ce point semble loin de la commune choisie. Vérifiez-le.')}</Notice>}
      </section>
      <section className="stack" aria-labelledby="liquids">
        <h2 id="liquids">{t('Vos liquides')}</h2>
        {(['oil', 'oily_water'] as Waste[]).map((w) => {
          const row = d.wastes[w]
          const change = (value?: { capacity: string; level: string }) => {
            const next = { ...d.wastes }
            if (value) next[w] = value
            else delete next[w]
            set({ wastes: next })
          }
          return (
            <div key={w} className="stack-tight">
              <label className="choice">
                <input type="checkbox" checked={Boolean(row)} onChange={() => change(row ? undefined : { capacity: '', level: site ? '0' : '' })} />
                <span>{w === 'oil' ? t(WASTE.oil) : t('Eau sale avec de l’huile (lavage)')}</span>
              </label>
              {row && (
                <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'start' }}>
                  <Field label={t('Capacité')} unit={t('L')} type="number" inputMode="numeric" min={1} required value={row.capacity} onChange={(e) => change({ ...row, capacity: e.target.value })} />
                  {!site && (
                    <Field label={t('Niveau actuel')} unit={t('L')} type="number" inputMode="numeric" min={0} max={row.capacity || undefined} required value={row.level} onChange={(e) => change({ ...row, level: e.target.value })} />
                  )}
                </div>
              )}
            </div>
          )
        })}
        {(field === 'wastes' || field === 'capacity' || field === 'level') && (
          <p className="error" role="alert">
            {problem(save.error)}
          </p>
        )}
      </section>
      {d.wastes.oil && (
        <Field
          label={t('Vidanges par jour, environ (facultatif)')}
          name="services_per_day"
          type="number"
          inputMode="decimal"
          min={0}
          step="any"
          value={d.services_per_day}
          onChange={(e) => set({ services_per_day: e.target.value })}
          error={save.error}
          help={t('Aide à estimer votre stock tant qu’il n’y a pas d’historique.')}
        />
      )}
      <fieldset className="stack-tight">
        <legend className="legend">{t('Jours et heures d’ouverture')}</legend>
        {WEEK.map((day) => {
          const pair = d.hours[day]
          const name = t(DAYS[day])
          const change = (value?: [string, string]) => {
            const next = { ...d.hours }
            if (value) next[day] = value
            else delete next[day]
            set({ hours: next })
          }
          return (
            <div className="hours-row" key={day}>
              <label>
                <input type="checkbox" checked={Boolean(pair)} onChange={() => change(pair ? undefined : ['08:00', '17:00'])} />
                {name}
              </label>
              {pair ? (
                <>
                  <input type="time" required aria-label={t('{d}, ouverture', { d: name })} value={pair[0]} onChange={(e) => change([e.target.value, pair[1]])} />
                  <input type="time" required aria-label={t('{d}, fermeture', { d: name })} value={pair[1]} onChange={(e) => change([pair[0], e.target.value])} />
                </>
              ) : (
                <span className="muted">{t('Fermé')}</span>
              )}
            </div>
          )
        })}
        {field === 'hours' && (
          <p className="error" role="alert">
            {problem(save.error)}
          </p>
        )}
      </fieldset>
      <Field label={t('Téléphone de contact')} name="phone" type="tel" dir="ltr" required value={d.contact_phone} onChange={(e) => set({ contact_phone: e.target.value })} error={save.error} />
      <FormError error={save.error} fields={['name', 'type', 'type_other', 'commune', 'position', 'lat', 'lng', 'wastes', 'capacity', 'level', 'services_per_day', 'hours', 'phone']} />
      <Button type="submit" variant="primary" className="big" busy={save.isPending}>
        {site ? t('Enregistrer les changements') : t('Enregistrer mon atelier')}
      </Button>
    </form>
  )
}
