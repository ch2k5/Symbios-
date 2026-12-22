import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { ANSWER, REQUEST_STATUS, ROLE, WASTE } from '../lib/labels'
import type { CollectionRow, Receipt, Req, Waste } from '../lib/types'
import { Button, Empty, Field, FormError, Loaded, Notice, Status, useToast } from '../ui/kit'
import { Screen } from './MobileApp'

type Receipts = { items: CollectionRow[]; year: number; totals: Partial<Record<Waste, number>> }

/** G-05 */
export function History() {
  const { t, litres, dateTime } = useI18n()
  const receipts = useQuery({ queryKey: ['owner', 'receipts'], queryFn: () => api<Receipts>('owner/receipts') })
  const requests = useQuery({ queryKey: ['owner', 'requests'], queryFn: () => api<Req[]>('owner/requests') })
  const others = requests.data?.filter((r) => r.status !== 'collected') ?? []
  return (
    <Screen title={t('Historique')}>
      <Loaded query={receipts}>
        {(d) => (
          <>
            {Object.entries(d.totals).map(([w, n]) => (
              <div key={w} className="plate stack-tight">
                <p className="muted">{t('{w} collectée en {y}', { w: t(WASTE[w]), y: d.year })}</p>
                <p className="hero-figure" style={{ fontSize: 'var(--t-figure)' }}>
                  {litres(n)}
                </p>
              </div>
            ))}
            <section className="stack-tight">
              <h2>{t('Reçus')}</h2>
              {d.items.length ? (
                <ul className="list">
                  {d.items.map((c) => (
                    <li key={c.id}>
                      <Link className="list-link" to={`/m/receipt/${c.id}`}>
                        <span className="grow">
                          <span>{dateTime(c.event_at)}</span>
                          <Status code={c.answer} words={ANSWER} />
                        </span>
                        <strong className="num">{litres(c.litres)}</strong>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty title={t('Vos reçus apparaîtront ici après la première collecte.')} />
              )}
            </section>
          </>
        )}
      </Loaded>
      {others.length > 0 && (
        <section className="stack-tight">
          <h2>{t('Autres demandes')}</h2>
          <ul className="list">
            {others.map((r) => (
              <li key={r.id}>
                <Link className="list-link" to={`/m/request/${r.id}`}>
                  <span className="grow">
                    <span>{dateTime(r.created_at)}</span>
                    <Status code={r.status} words={REQUEST_STATUS} />
                  </span>
                  <strong className="num">{litres(r.litres)}</strong>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Screen>
  )
}

/** G-06 */
export function ReceiptScreen() {
  const { t, litres, dateTime, day, time } = useI18n()
  const { id } = useParams()
  const client = useQueryClient()
  const toast = useToast()
  const receipt = useQuery({ queryKey: ['owner', 'receipt', id], queryFn: () => api<Receipt>(`owner/receipts/${id}`) })
  const [disputing, setDisputing] = useState(false)
  const [own, setOwn] = useState('')
  const [comment, setComment] = useState('')
  const answer = useMutation({
    mutationFn: (value: 'confirmed' | 'disputed') =>
      api<Receipt>(`owner/receipts/${id}`, 'POST', { answer: value, litres: own, comment }),
    onSuccess: (r) => {
      setDisputing(false)
      client.setQueryData(['owner', 'receipt', id], r)
      client.invalidateQueries({ queryKey: ['owner'] })
      toast(r.answer === 'confirmed' ? t('Volume confirmé') : t('Contestation envoyée'))
    },
  })
  return (
    <Screen title={t('Reçu de collecte')} back>
      <Loaded query={receipt}>
        {(c) => (
          <>
            <div className="stack-tight plate">
              <p className="hero-figure">{litres(c.litres)}</p>
              <p>{t(WASTE[c.waste_type])}</p>
              <Status code={c.answer} words={ANSWER} />
            </div>
            {c.answer === 'awaiting' && !disputing && (
              <div className="stack">
                <p>{t('Ce volume est-il correct ? Réponse possible jusqu’au {d}.', { d: dateTime(c.answer_until) })}</p>
                <div className="row">
                  <Button variant="primary" busy={answer.isPending} onClick={() => answer.mutate('confirmed')}>
                    {t('Oui, confirmer')}
                  </Button>
                  <Button onClick={() => setDisputing(true)}>{t('Non, contester')}</Button>
                </div>
              </div>
            )}
            {disputing && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  answer.mutate('disputed')
                }}
              >
                <Field label={t('Votre volume')} unit={t('L')} name="litres" type="number" inputMode="numeric" min={0} step="any" required value={own} onChange={(e) => setOwn(e.target.value)} error={answer.error} />
                <Field label={t('Commentaire (facultatif)')} name="comment" maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} error={answer.error} />
                <div className="row">
                  <Button type="submit" variant="primary" busy={answer.isPending}>
                    {t('Envoyer la contestation')}
                  </Button>
                  <Button variant="quiet" onClick={() => setDisputing(false)}>
                    {t('Retour')}
                  </Button>
                </div>
              </form>
            )}
            <FormError error={answer.error} fields={['litres', 'comment']} />
            {c.answer === 'disputed' && (
              <Notice tone="warn">{t('Vous avez indiqué {n}. Le superviseur va comparer les deux volumes.', { n: litres(c.answer_litres ?? 0) })}</Notice>
            )}
            <dl className="facts plate">
              {(
                [
                  [t('Référence'), <span className="ltr">{c.reference}</span>],
                  [t('Date'), day(c.event_at)],
                  [t('Heure'), time(c.event_at)],
                  [t('Atelier'), c.site.name],
                  [t('Collecteur'), <span className="ltr">{c.collector_ref}</span>],
                  [t('Véhicule'), <span className="ltr">{c.vehicle}</span>],
                  [t('Observation'), c.observation || t('Aucune')],
                ] as const
              ).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            {c.corrections.length > 0 && (
              <section className="section">
                <h2>{t('Corrections')}</h2>
                <ul className="list">
                  {c.corrections.map((x) => (
                    <li key={x.at} style={{ paddingBlock: 'var(--s3)' }}>
                      <p>{t('De {a} à {b}', { a: litres(x.old), b: litres(x.new) })}</p>
                      <p className="small muted">
                        {x.reason}. {t(ROLE[x.by])}, {dateTime(x.at)}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </Loaded>
    </Screen>
  )
}
