import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { ANSWER, CHECKS, MIXING, QUALITY, QUALITY_REASON, ROLE, WASTE } from '../lib/labels'
import type { Quality, Receipt } from '../lib/types'
import { Button, Dialog, Field, FormError, Loaded, Notice, QualityNote, Status, useToast } from '../ui/kit'
import { Facts, Head, useCanPlan } from './parts'

type Detail = Receipt & {
  route_id: number
  forecast_litres: number | null
  planned_litres: number
  requested_litres: number | null
  mixing: string[]
  checks: Record<string, string>
  litres_left: number | null
  received_at: string
  lat: number | null
  lng: number | null
  quality_history: { level: NonNullable<Quality>['level']; reasons: string[]; at: string }[]
  drop_offs: { facility: string; at: string; litres: number; partial: boolean; comment: string }[]
}

/** W-06 */
export function CollectionPage() {
  const { t, litres, dateTime } = useI18n()
  const { id } = useParams()
  const client = useQueryClient()
  const toast = useToast()
  const canPlan = useCanPlan()
  const data = useQuery({ queryKey: ['gov', 'collection', id], queryFn: () => api<Detail>(`gov/collections/${id}`) })
  const [open, setOpen] = useState(false)
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const save = useMutation({
    mutationFn: () => api<Detail>(`gov/collections/${id}`, 'PATCH', { litres: value, reason }),
    onSuccess: (r) => {
      client.setQueryData(['gov', 'collection', id], r)
      client.invalidateQueries({ queryKey: ['gov'] })
      setOpen(false)
      toast(t('Volume corrigé'))
    },
  })
  const none = t('Inconnu')
  return (
    <Loaded query={data}>
      {(c) => {
        const late = Date.parse(c.received_at) - Date.parse(c.event_at) > 15 * 60000
        const steps: [string, number | null, boolean][] = [
          [t('Prévu par l’estimation'), c.forecast_litres, true],
          [t('Demandé par l’atelier'), c.requested_litres, true],
          [t('Collecté'), c.litres, false],
          [t('Livré (part de cette collecte)'), c.delivered_litres, false],
        ]
        const top = Math.max(...steps.map((s) => s[1] ?? 0), 1)
        return (
          <>
            <Head title={`${t('Collecte')} \u2066${c.reference}\u2069`}>
              {canPlan && (
                <Button
                  onClick={() => {
                    setValue('')
                    setReason('')
                    save.reset()
                    setOpen(true)
                  }}
                >
                  {t('Corriger le volume')}
                </Button>
              )}
            </Head>
            {c.answer === 'disputed' && (
              <Notice tone="warn">
                {t('L’atelier indique {n}.', { n: litres(c.answer_litres ?? 0) })} {c.answer_comment && `« ${c.answer_comment} »`}
              </Notice>
            )}
            <div className="cols">
              <section className="stack rule">
                <h2>{t('De l’estimation à la livraison')}</h2>
                <ul className="hbars">
                  {steps.map(([name, n, soft]) => (
                    <li key={name}>
                      <span>{name}</span>
                      <div className="track" aria-hidden>
                        {n !== null && <div style={{ width: `${(n / top) * 100}%`, ...(soft ? { background: 'var(--petrol-wash)', border: '2px dashed var(--petrol)' } : {}) }} />}
                      </div>
                      <span className="n">{n === null ? t('Aucun') : litres(n)}</span>
                    </li>
                  ))}
                </ul>
                <h2>{t('Qualité estimée')}</h2>
                <QualityNote quality={c.quality} waste={c.waste_type} />
                {c.quality_history.length > 1 && (
                  <details>
                    <summary>{t('Historique de l’estimation')}</summary>
                    <ul>
                      {c.quality_history.map((q) => (
                        <li key={q.at} className="item">
                          <Status code={q.level} words={QUALITY} />
                          <span className="small">{q.reasons.map((r) => t(QUALITY_REASON[r] ?? r)).join(', ')}</span>
                          <span className="small muted">{dateTime(q.at)}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                <h2>{t('Corrections')}</h2>
                {c.corrections.length ? (
                  <ul>
                    {c.corrections.map((x) => (
                      <li key={x.at} className="item">
                        <div className="grow">
                          <p>{t('De {a} à {b}', { a: litres(x.old), b: litres(x.new) })}</p>
                          <p className="small muted">
                            {x.reason}. {t(ROLE[x.by])}, {dateTime(x.at)}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">{t('Aucune correction.')}</p>
                )}
              </section>
              <section className="stack rule">
                <h2>{t('Détails')}</h2>
                <Facts
                  rows={[
                    [t('Liquide'), t(WASTE[c.waste_type])],
                    [t('Date et heure'), dateTime(c.event_at)],
                    late && [t('Reçu par le serveur'), t('{d} (envoyé plus tard)', { d: dateTime(c.received_at) })],
                    [t('Atelier'), <Link to={`/w/sites/${c.site.id}`}>{c.site.name}</Link>],
                    [t('Commune'), c.site.commune],
                    [t('Collecteur'), c.collector?.name],
                    [t('Véhicule'), <span className="ltr">{c.vehicle}</span>],
                    [t('Tournée'), <Link to={`/w/routes/${c.route_id}`}>{t('Ouvrir la tournée')}</Link>],
                    [t('Position notée'), c.lat === null ? t('Non disponible') : <span className="ltr">{c.lat.toFixed(5)}, {c.lng?.toFixed(5)}</span>],
                    [t('Cuve vidée'), c.emptied ? t('Oui') : c.litres_left === null ? t('Non') : t('Non, reste {n}', { n: litres(c.litres_left) })],
                    ...Object.entries(CHECKS).map(([k, v]): [string, string] | false => c.waste_type === 'oil' && [t(v), c.checks[k] === 'yes' ? t('Oui') : c.checks[k] === 'no' ? t('Non') : t('Pas contrôlé')]),
                    [t('Mélange déclaré'), c.mixing.length ? c.mixing.map((m) => t(MIXING[m])).join(', ') : none],
                    [t('Observation'), c.observation || t('Aucune')],
                    [t('Réponse de l’atelier'), <Status code={c.answer} words={ANSWER} />],
                    [
                      t('Livraison'),
                      c.drop_offs.length
                        ? c.drop_offs.map((d) => (
                            <p key={d.at}>
                              {d.facility}, {dateTime(d.at)}
                              {d.comment && ` (${d.comment})`}
                            </p>
                          ))
                        : t('Pas encore livrée'),
                    ],
                  ]}
                />
              </section>
            </div>
            <Dialog open={open} title={t('Corriger le volume')} onClose={() => setOpen(false)}>
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  save.mutate()
                }}
              >
                <p>{t('Volume actuel : {n}. L’ancienne valeur reste dans l’historique et l’atelier est prévenu.', { n: litres(c.litres) })}</p>
                <Field label={t('Bon volume')} unit={t('L')} name="litres" type="number" min={0.1} step="any" required value={value} onChange={(e) => setValue(e.target.value)} error={save.error} />
                <Field label={t('Raison')} name="reason" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={save.error} />
                <FormError error={save.error} fields={['litres', 'reason']} />
                <Button type="submit" variant="primary" busy={save.isPending}>
                  {t('Enregistrer la correction')}
                </Button>
              </form>
            </Dialog>
          </>
        )
      }}
    </Loaded>
  )
}
