import { Navigation, Phone } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ApiError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { CHECKS, MISSED, SITE_TYPE, STOP_STATUS, WASTE } from '../lib/labels'
import type { Route, Stop } from '../lib/types'
import { Button, Choices, Dialog, Field, FormError, Loading, Notice, QualityNote, Status, errorField, useToast } from '../ui/kit'
import { useDay } from './day'
import { HandoverField } from './Handover'
import { Screen } from './MobileApp'
import { OfflineNote } from './Today'

function useStop(): { stop?: Stop; route?: Route | null; ready: boolean } {
  const { id } = useParams()
  const { day } = useDay()
  return { stop: day?.route?.stops.find((s) => s.id === Number(id)), route: day?.route, ready: Boolean(day) }
}

/** Saves a record, then returns to the route or shows why it was refused. */
function useRecord() {
  const { record } = useDay()
  const { t } = useI18n()
  const toast = useToast()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const save = async (args: Parameters<typeof record>, message: string, to: string | null = '/m/route') => {
    setBusy(true)
    setError(null)
    try {
      const result = await record(...args)
      navigator.vibrate?.(80)
      toast(result === 'sent' ? message : t('Gardé sur ce téléphone. Sera envoyé plus tard.'))
      if (to) navigate(to, { replace: true })
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  return { save, busy, error, setError }
}

/** C-02 */
export function StopScreen() {
  const { t, litres, clock } = useI18n()
  const { stop, route, ready } = useStop()
  const { save, busy, error, setError } = useRecord()
  const { direct } = useDay()
  const toast = useToast()
  const navigate = useNavigate()
  const [leaving, setLeaving] = useState(false)
  if (!ready) return <Screen title={t('Arrêt')} back><Loading /></Screen>
  if (!stop || !route) return <Navigate to="/m/route" replace />
  const hours = stop.site.hours[String((new Date(`${route.day}T12:00:00`).getDay() + 6) % 7)]
  const active = route.status === 'in_progress'
  const open = stop.status === 'pending' || stop.status === 'on_the_way'
  return (
    <Screen
      title={t('Arrêt {n}', { n: stop.order })}
      back
      action={
        active && open ? (
          stop.status === 'pending' ? (
            <Button
              variant="primary"
              className="big"
              busy={busy}
              onClick={() => save([`collector/stops/${stop.id}/heading`, {}, { kind: 'heading', stop: stop.id }], t('L’atelier est prévenu'), null)}
            >
              {t('Je suis en route')}
            </Button>
          ) : (
            <Link className="btn primary big" to={`/m/stop/${stop.id}/record`}>
              {t('Noter la collecte')}
            </Link>
          )
        ) : null
      }
    >
      <OfflineNote />
      <div className="stack-tight plate">
        <h2 style={{ fontSize: 'var(--t-title)' }}>{stop.site.name}</h2>
        <p>
          {t(SITE_TYPE[stop.site.type])}, {stop.site.commune}
        </p>
        <Status code={stop.status} words={STOP_STATUS} />
        {stop.missed_reason && <p>{t(MISSED[stop.missed_reason])}</p>}
      </div>
      <div className="row">
        <a className="btn secondary" href={`https://www.openstreetmap.org/directions?to=${stop.site.lat}%2C${stop.site.lng}`} target="_blank" rel="noreferrer">
          <Navigation size={20} aria-hidden />
          {t('Itinéraire')}
        </a>
        <a className="btn secondary" href={`tel:${stop.site.contact_phone}`}>
          <Phone size={20} aria-hidden />
          {t('Appeler')}
        </a>
      </div>
      {!active && open && <Notice>{t('Démarrez la tournée d’abord.')}</Notice>}
      <FormError error={error} />
      <dl className="facts plate">
        {(
          [
            [t('Liquide'), t(WASTE[route.waste_type])],
            [t('Litres demandés'), litres(stop.planned_litres)],
            [t('Arrivée prévue'), clock(stop.eta_s)],
            [t('Ouvert'), hours ? <span className="ltr">{hours.join(' – ')}</span> : t('Fermé ce jour-là')],
            [t('Position'), <span className="ltr small">{stop.site.lat}, {stop.site.lng}</span>],
            ...(stop.note ? [[t('Note'), stop.note] as const] : []),
          ] as const
        ).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {route.waste_type === 'oil' && stop.quality && (
        <section className="stack plate">
          <h2>{t('Qualité estimée')}</h2>
          <QualityNote quality={stop.quality} waste="oil" />
        </section>
      )}
      {active && open && (
        <Link className="btn secondary" to={`/m/stop/${stop.id}/miss`}>
          {t('Collecte impossible')}
        </Link>
      )}
      {route.self_made && stop.locked && stop.status === 'pending' && (
        <Button
          variant="danger"
          disabled={leaving}
          onClick={async () => {
            setLeaving(true)
            try {
              await direct(`collector/stops/${stop.id}/release`, {})
              toast(t('Demande annulée. Elle est de nouveau dans la liste.'))
              navigate('/m/route', { replace: true })
            } catch (e) {
              setError(e)
              setLeaving(false)
            }
          }}
        >
          {t('Annuler cette demande')}
        </Button>
      )}
      {stop.collection && (
        <p>
          <Link to="/m/load">{t('Voir ou corriger dans Mon chargement')}</Link>
        </p>
      )}
    </Screen>
  )
}

const answers = ['no', 'yes', 'unchecked'] as const

/** C-03 */
export function RecordScreen() {
  const { t, num, litres: L_ } = useI18n()
  const { stop, route } = useStop()
  const { day } = useDay()
  const { save, busy, error, setError } = useRecord()
  const [right, setRight] = useState<'yes' | 'no'>('yes')
  const [litres, setLitres] = useState('')
  const [emptied, setEmptied] = useState<'yes' | 'no'>('yes')
  const [left, setLeft] = useState('')
  const [checks, setChecks] = useState<Record<string, (typeof answers)[number]>>({})
  const [note, setNote] = useState('')
  const [proof, setProof] = useState('')
  const [asking, setAsking] = useState(false)
  if (!stop || !route || !day || route.status !== 'in_progress' || !['pending', 'on_the_way'].includes(stop.status)) return <Navigate to="/m/route" replace />
  const room = route.vehicle.capacity - day.loaded
  const value = Number(litres)

  const send = async (confirmed: boolean) => {
    setAsking(false)
    const body = {
      waste_type: route.waste_type,
      litres: value,
      emptied: emptied === 'yes',
      ...(emptied === 'no' && left !== '' ? { litres_left: Number(left) } : {}),
      checks: Object.fromEntries(Object.entries(checks).filter(([, v]) => v !== 'unchecked')),
      observation: note,
      ...(proof.startsWith('QATRA.') || proof.length === 6 ? { handover: proof } : {}),
      confirmed,
      ...(await position()),
    }
    save([`collector/stops/${stop.id}/collect`, body, { kind: 'collected', stop: stop.id, litres: value, waste: route.waste_type, site: stop.site.name }], t('{n} L enregistrés', { n: num(value) }))
  }
  // The same checks run on the phone, because it may be offline.
  const submit = () => {
    if (value > room) return setError(new ApiError(400, 'over_capacity', 'litres', { value: num(room) }))
    if (Math.abs(value - stop.planned_litres) > stop.planned_litres * 0.5) return setAsking(true)
    send(false)
  }
  return (
    <Screen title={t('Noter la collecte')} back>
      <h2>{stop.site.name}</h2>
      <Choices
        legend={t('Est-ce bien : {w} ?', { w: t(WASTE[route.waste_type]).toLowerCase() })}
        options={[
          ['yes', t('Oui')],
          ['no', t('Non, autre liquide')],
        ]}
        value={right}
        onChange={setRight}
      />
      {right === 'no' ? (
        <div className="stack">
          <Notice tone="bad" live>
            {t('Ne chargez pas ce liquide : il abîmerait tout le chargement.')}
          </Notice>
          <Button
            variant="primary"
            className="big"
            busy={busy}
            onClick={() =>
              save([`collector/stops/${stop.id}/miss`, { reason: 'wrong_waste' }, { kind: 'missed', stop: stop.id, site: stop.site.name, reason: 'wrong_waste' }], t('Arrêt enregistré'))
            }
          >
            {t('Enregistrer : mauvais liquide')}
          </Button>
          <FormError error={error} />
        </div>
      ) : (
        <form
          className="stack"
          style={{ gap: 'var(--s5)' }}
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <div className="litres-input">
            <Field
              label={t('Litres collectés')}
              name="litres"
              type="number"
              inputMode="decimal"
              min={0.1}
              step="any"
              required
              value={litres}
              onChange={(e) => setLitres(e.target.value)}
              error={error}
              help={t('Demandé : {a}. Place dans le camion : {b}.', { a: L_(stop.planned_litres), b: L_(room) })}
            />
          </div>
          <Choices
            legend={t('La cuve est-elle vidée ?')}
            options={[
              ['yes', t('Oui')],
              ['no', t('Non, il en reste')],
            ]}
            value={emptied}
            onChange={setEmptied}
          />
          {emptied === 'no' && (
            <Field label={t('Litres restants (facultatif)')} type="number" inputMode="decimal" min={0} step="any" value={left} onChange={(e) => setLeft(e.target.value)} name="litres_left" error={error} />
          )}
          {route.waste_type === 'oil' && (
            <section className="stack">
              <div>
                <h2>{t('Contrôles rapides')}</h2>
                <p className="muted">{t('Regardez seulement. Ne touchez pas et ne sentez pas le liquide.')}</p>
              </div>
              {Object.entries(CHECKS).map(([key, label]) => (
                <Choices
                  key={key}
                  legend={t(label)}
                  options={[
                    ['no', t('Non')],
                    ['yes', t('Oui')],
                    ['unchecked', t('Pas contrôlé')],
                  ]}
                  value={checks[key] ?? 'unchecked'}
                  onChange={(v) => setChecks((c) => ({ ...c, [key]: v }))}
                />
              ))}
            </section>
          )}
          <Field label={t('Problème visible (facultatif)')} name="observation" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} error={error} />
          <HandoverField value={proof} onChange={setProof} error={error} />
          <FormError error={error} fields={['litres', 'litres_left', 'observation', 'handover']} />
          <Button type="submit" variant="primary" className="big" busy={busy}>
            {t('Enregistrer la collecte')}
          </Button>
          <p className="small muted">{t('Votre position est enregistrée avec cette collecte, si elle est disponible.')}</p>
        </form>
      )}
      <Dialog open={asking} title={t('Vérifiez le volume')} onClose={() => setAsking(false)}>
        <p>{t('Vous notez {a}, mais l’atelier demandait {b}.', { a: L_(value), b: L_(stop.planned_litres) })}</p>
        <div className="row">
          <Button variant="primary" onClick={() => send(true)}>
            {t('Le volume est correct')}
          </Button>
          <Button onClick={() => setAsking(false)}>{t('Corriger')}</Button>
        </div>
      </Dialog>
    </Screen>
  )
}

/** Position is optional: a record is never blocked by GPS. */
function position(): Promise<{ lat?: number; lng?: number }> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve({})
    const timer = setTimeout(() => resolve({}), 3000)
    const done = (value: { lat?: number; lng?: number }) => {
      clearTimeout(timer)
      resolve(value)
    }
    navigator.geolocation.getCurrentPosition(
      (g) => done({ lat: g.coords.latitude, lng: g.coords.longitude }),
      () => done({}),
      { timeout: 2500, maximumAge: 60000 },
    )
  })
}

/** C-04 */
export function MissScreen() {
  const { t } = useI18n()
  const { stop, route } = useStop()
  const { save, busy, error } = useRecord()
  const [reason, setReason] = useState<string | null>(null)
  const [comment, setComment] = useState('')
  const [missing, setMissing] = useState(false)
  if (!stop || route?.status !== 'in_progress' || !['pending', 'on_the_way'].includes(stop.status)) return <Navigate to="/m/route" replace />
  return (
    <Screen title={t('Collecte impossible')} back>
      <h2>{stop.site.name}</h2>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          if (!reason) return setMissing(true)
          save([`collector/stops/${stop.id}/miss`, { reason, comment }, { kind: 'missed', stop: stop.id, site: stop.site.name, reason }], t('Arrêt enregistré'))
        }}
      >
        <Choices
          legend={t('Que s’est-il passé ?')}
          options={Object.entries(MISSED).map(([k, v]) => [k, t(v)])}
          value={reason}
          onChange={(r) => {
            setReason(r)
            setMissing(false)
          }}
          error={missing ? t('Choisissez une raison.') : null}
        />
        <Field label={reason === 'other' ? t('Commentaire') : t('Commentaire (facultatif)')} name="comment" required={reason === 'other'} maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} error={error} />
        <FormError error={error} fields={['comment']} />
        <Button type="submit" variant="primary" className="big" busy={busy}>
          {t('Enregistrer')}
        </Button>
      </form>
    </Screen>
  )
}

/** C-03 in correction mode (US-C-13). Needs a connection. */
export function CorrectScreen() {
  const { t, litres } = useI18n()
  const { id } = useParams()
  const { day, direct } = useDay()
  const navigate = useNavigate()
  const toast = useToast()
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const item = day?.load.find((c) => c.id === Number(id))
  if (!item) return <Navigate to="/m/load" replace />
  return (
    <Screen title={t('Corriger un volume')} back>
      <div>
        <h2>{item.site}</h2>
        <p>{t('Volume noté : {n}', { n: litres(item.recorded) })}</p>
      </div>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          setBusy(true)
          setError(null)
          try {
            await direct(`collector/collections/${item.id}/correct`, { litres: value, reason })
            toast(t('Volume corrigé'))
            navigate('/m/load', { replace: true })
          } catch (x) {
            setError(x)
          } finally {
            setBusy(false)
          }
        }}
      >
        <Field label={t('Bon volume')} unit={t('L')} name="litres" type="number" inputMode="decimal" min={0.1} step="any" required value={value} onChange={(e) => setValue(e.target.value)} error={error} />
        <Field label={t('Raison')} name="reason" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={error} />
        <p className="muted">{t('L’ancienne valeur reste visible et l’atelier est prévenu.')}</p>
        <FormError error={error} fields={[errorField(error) === 'litres' ? 'litres' : 'reason']} />
        <Button type="submit" variant="primary" className="big" busy={busy}>
          {t('Enregistrer la correction')}
        </Button>
      </form>
    </Screen>
  )
}
