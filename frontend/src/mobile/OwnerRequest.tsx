import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ApiError, api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { CATEGORIES, MIXING, REQUEST_REASON, REQUEST_STATUS, WASTE } from '../lib/labels'
import type { Req, Waste } from '../lib/types'
import { Button, Choices, Dialog, Field, FormError, Loaded, Notice, Status, useToast } from '../ui/kit'
import { Screen } from './MobileApp'
import { useHome, type Home } from './OwnerHome'

type Category = (typeof CATEGORIES)[number]

const useRequest = (id?: string) =>
  useQuery({ queryKey: ['owner', 'request', id], queryFn: () => api<Req>(`owner/requests/${id}`), enabled: Boolean(id) })

/** G-03: new or edit request */
export function RequestForm() {
  const { t } = useI18n()
  const { id } = useParams()
  const home = useHome()
  const existing = useRequest(id)
  const [search] = useSearchParams()
  const title = id ? t('Modifier la demande') : t('Demander une collecte')
  if (!home.data || (id && !existing.data))
    return (
      <Screen title={title} back>
        <Loaded query={home}>{() => (id ? <Loaded query={existing}>{() => null}</Loaded> : null)}</Loaded>
      </Screen>
    )
  return (
    <Screen title={title} back>
      <Form home={home.data} existing={existing.data} wanted={search.get('waste') as Waste | null} />
    </Screen>
  )
}

function Form({ home, existing, wanted }: { home: Home; existing?: Req; wanted: Waste | null }) {
  const { t, num } = useI18n()
  const navigate = useNavigate()
  const client = useQueryClient()
  const toast = useToast()
  const start = home.stocks.find((s) => s.waste_type === (existing?.waste_type ?? wanted)) ?? home.stocks[0]
  const [waste, setWaste] = useState(start.waste_type)
  const [litres, setLitres] = useState(String(existing?.litres ?? (Math.round(start.litres) || '')))
  const said = existing?.mixing[0]
  // Older requests can name the liquid: it belongs to "another liquid".
  const [category, setCategory] = useState<Category | null>(said ? (CATEGORIES.find((c) => c === said) ?? 'other') : null)
  const [missing, setMissing] = useState(false)
  const [note, setNote] = useState(existing?.note ?? '')
  const save = useMutation({
    mutationFn: (confirmed: boolean) =>
      api<Req>(existing ? `owner/requests/${existing.id}` : 'owner/requests', existing ? 'PATCH' : 'POST', {
        waste_type: waste,
        litres,
        mixing: waste === 'oil' && category ? [category] : [],
        note,
        confirmed,
      }),
    onSuccess: (r) => {
      client.invalidateQueries({ queryKey: ['owner'] })
      toast(existing ? t('Demande modifiée') : t('Demande envoyée'))
      navigate(`/m/request/${r.id}`, { replace: true })
    },
  })
  const open = home.stocks.find((s) => s.waste_type === waste)?.request
  if (!existing && open && !save.isPending && !save.isSuccess) return <Navigate to={`/m/request/${open.id}`} replace />

  const above = save.error instanceof ApiError && save.error.code === 'confirm_above_capacity' ? save.error : null
  return (
    <form
      className="stack"
      style={{ gap: 'var(--s5)' }}
      onSubmit={(e) => {
        e.preventDefault()
        if (waste === 'oil' && !category) setMissing(true)
        else save.mutate(false)
      }}
    >
      {home.stocks.length > 1 && !existing && (
        <Choices
          legend={t('Quel liquide ?')}
          options={home.stocks.map((s) => [
            s.waste_type,
            s.waste_type === 'oil' ? t('Huile usagée') : t('Eau sale avec de l’huile'),
          ])}
          value={waste}
          onChange={(w) => {
            setWaste(w)
            setLitres(String(Math.round(home.stocks.find((s) => s.waste_type === w)!.litres) || ''))
          }}
        />
      )}
      <div className="litres-input">
        <Field
          label={t('Combien de litres ?')}
          name="litres"
          type="number"
          inputMode="numeric"
          min={1}
          step="any"
          required
          value={litres}
          onChange={(e) => setLitres(e.target.value)}
          error={above ? null : save.error}
          help={existing ? undefined : t('Rempli d’après votre stock noté. Corrigez-le si besoin.')}
        />
      </div>
      {waste === 'oil' && (
        <div className="stack-tight">
          <Choices
            legend={t('Qualité de l’huile')}
            options={CATEGORIES.map((c) => [c, t(MIXING[c])])}
            value={category}
            onChange={(c) => {
              setCategory(c)
              setMissing(false)
            }}
            error={missing ? t('Choisissez une catégorie.') : null}
          />
          <p className="small muted">{t('Le collecteur vérifie sur place.')}</p>
        </div>
      )}
      <Field label={t('Note pour le collecteur (facultatif)')} error={save.error} name="note">
        {(p) => (
          <textarea {...p} rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Exemple : entrée par la cour')} />
        )}
      </Field>
      <FormError error={above ? null : save.error} fields={['litres', 'note']} />
      <Button type="submit" variant="primary" className="big" busy={save.isPending}>
        {existing ? t('Enregistrer la demande') : t('Envoyer la demande')}
      </Button>
      <Dialog open={Boolean(above)} title={t('Vérifiez le volume')} onClose={() => save.reset()}>
        <p>{t('Vous demandez {a} L, plus que votre cuve habituelle de {b} L.', { a: num(Number(litres)), b: num(Number(above?.params.value)) })}</p>
        <div className="row">
          <Button variant="primary" onClick={() => save.mutate(true)}>
            {t('Le volume est correct')}
          </Button>
          <Button onClick={() => save.reset()}>{t('Corriger')}</Button>
        </div>
      </Dialog>
    </form>
  )
}

/** G-04: follow one request */
export function RequestScreen() {
  const { t, day, dateTime, litres } = useI18n()
  const { id } = useParams()
  const request = useRequest(id)
  const client = useQueryClient()
  const toast = useToast()
  const [asking, setAsking] = useState(false)
  const cancel = useMutation({
    mutationFn: () => api<Req>(`owner/requests/${id}`, 'DELETE'),
    onSuccess: (r) => {
      setAsking(false)
      client.setQueryData(['owner', 'request', id], r)
      client.invalidateQueries({ queryKey: ['owner', 'home'] })
      toast(t('Demande annulée'))
    },
  })
  return (
    <Screen title={t('Ma demande')} back>
      <Loaded query={request}>
        {(r) => (
          <>
            <div className="stack-tight plate">
              <Status code={r.status} words={REQUEST_STATUS} />
              <p className="hero-figure" style={{ fontSize: 'var(--t-figure)' }}>
                {litres(r.litres)}
              </p>
              <p>{t(WASTE[r.waste_type])}</p>
            </div>
            {r.planned_day && r.status === 'planned' && <Notice tone="good">{t('Le collecteur passera {d}.', { d: day(r.planned_day, 'long') })}</Notice>}
            {r.status === 'submitted' && !r.reason && <Notice>{t('Votre demande est reçue. Vous serez prévenu dès qu’un collecteur la prendra.')}</Notice>}
            {r.status === 'submitted' && r.reason && (
              <Notice tone="warn">
                {t('Collecte non effectuée : {reason}. Votre demande garde sa place dans la liste d’attente.', {
                  reason: t(REQUEST_REASON[r.reason] ?? r.reason).toLowerCase(),
                })}
              </Notice>
            )}
            {r.status === 'on_the_way' && <Notice>{t('Le collecteur est en route : la demande ne peut plus être modifiée.')}</Notice>}
            {['planned', 'on_the_way'].includes(r.status) && (
              <Link className="btn primary big" to="/m/handover">
                {t('Montrer le code de remise au collecteur')}
              </Link>
            )}
            {r.status === 'not_collected' && <Notice tone="warn">{t('Demande fermée : {reason}.', { reason: t(REQUEST_REASON[r.reason] ?? r.reason).toLowerCase() })}</Notice>}
            {r.collection_id && r.status === 'collected' && (
              <Link className="btn primary big" to={`/m/receipt/${r.collection_id}`}>
                {t('Voir le reçu')}
              </Link>
            )}
            {(r.mixing.length > 0 || r.note) && (
              <dl className="facts plate">
                {r.mixing.length > 0 && (
                  <div>
                    <dt>{t('Qualité de l’huile')}</dt>
                    <dd>{r.mixing.map((m) => t(MIXING[m])).join(', ')}</dd>
                  </div>
                )}
                {r.note && (
                  <div>
                    <dt>{t('Note')}</dt>
                    <dd>{r.note}</dd>
                  </div>
                )}
              </dl>
            )}
            <section className="stack plate">
              <h2>{t('Suivi')}</h2>
              <ol className="steps">
                {r.history.map((h) => (
                  <li key={h.at + h.status}>
                    <strong>{t(REQUEST_STATUS[h.status])}</strong>
                    {h.reason && ` (${t(REQUEST_REASON[h.reason] ?? h.reason).toLowerCase()})`}
                    <p className="small muted">{dateTime(h.at)}</p>
                  </li>
                ))}
              </ol>
            </section>
            {['submitted', 'planned'].includes(r.status) && (
              <div className="row">
                <Link className="btn secondary" to={`/m/request/${r.id}/edit`}>
                  {t('Modifier')}
                </Link>
                <Button variant="danger" onClick={() => setAsking(true)}>
                  {t('Annuler la demande')}
                </Button>
              </div>
            )}
            <Dialog open={asking} title={t('Annuler cette demande ?')} onClose={() => setAsking(false)}>
              <p>{r.status === 'planned' ? t('La collecte est déjà planifiée. Le superviseur sera prévenu.') : t('Vous pourrez en envoyer une autre plus tard.')}</p>
              <FormError error={cancel.error} />
              <div className="row">
                <Button variant="danger" busy={cancel.isPending} onClick={() => cancel.mutate()}>
                  {t('Annuler la demande')}
                </Button>
                <Button onClick={() => setAsking(false)}>{t('Garder la demande')}</Button>
              </div>
            </Dialog>
          </>
        )}
      </Loaded>
    </Screen>
  )
}

