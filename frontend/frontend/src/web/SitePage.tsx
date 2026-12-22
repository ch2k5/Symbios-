import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Phone } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { ANSWER, BASIS, CONFIDENCE, DAYS, METHOD, QUALITY, READINESS, REQUEST_STATUS, SITE_STATUS, SITE_TYPE, WASTE, WEEK } from '../lib/labels'
import type { CollectionRow, Readiness, Req, Site, Stock } from '../lib/types'
import { Button, Dialog, Drum, Empty, Field, FormError, Loaded, Notice, Status, useToast } from '../ui/kit'
import { MapView, type Pin } from '../ui/Map'
import { MARK } from './MapPage'
import { DayBars, Facts, Head, Table, useCanPlan } from './parts'

type Detail = Site & {
  stocks: (Stock & { days: { day: string; litres: number; readiness: Readiness; low: number | null; high: number | null }[] })[]
  requests: Req[]
  collections: CollectionRow[]
}
type Decision = 'verified' | 'rejected' | 'closed'

/** W-12 */
export function SitePage() {
  const { t, litres, num, day, dateTime } = useI18n()
  const { id } = useParams()
  const canPlan = useCanPlan()
  const client = useQueryClient()
  const toast = useToast()
  const data = useQuery({ queryKey: ['gov', 'site', id], queryFn: () => api<Detail>(`gov/sites/${id}`) })
  const [asking, setAsking] = useState<Decision | null>(null)
  const [reason, setReason] = useState('')
  const decide = useMutation({
    mutationFn: (status: Decision) => api<Detail>(`gov/sites/${id}`, 'PATCH', { status, reason: status === 'verified' ? '' : reason }),
    onSuccess: (r) => {
      client.setQueryData(['gov', 'site', id], r)
      client.invalidateQueries({ queryKey: ['gov', 'sites'] })
      setAsking(null)
      toast(t('Statut mis à jour : {s}', { s: t(SITE_STATUS[r.status]).toLowerCase() }))
    },
  })
  const ask = (d: Decision) => {
    decide.reset()
    setReason('')
    setAsking(d)
  }
  const s = data.data
  const pins = useMemo<Pin[]>(
    () => (s ? [{ id: String(s.id), at: [s.lat, s.lng], kind: s.stocks[0]?.readiness ?? '', text: MARK[s.stocks[0]?.readiness] ?? '', label: s.name }] : []),
    [s],
  )
  return (
    <Loaded query={data}>
      {(s) => (
        <>
          <Head title={s.name}>
            <Status code={s.status} words={SITE_STATUS} />
            {canPlan && s.status !== 'verified' && (
              <Button variant="primary" busy={decide.isPending && !asking} onClick={() => decide.mutate('verified')}>
                {s.status === 'awaiting' ? t('Vérifier l’atelier') : t('Rétablir l’atelier')}
              </Button>
            )}
            {canPlan && s.status === 'awaiting' && (
              <Button variant="danger" onClick={() => ask('rejected')}>
                {t('Refuser')}
              </Button>
            )}
            {canPlan && s.status === 'verified' && <Button onClick={() => ask('closed')}>{t('Marquer comme fermé')}</Button>}
          </Head>
          {!asking && <FormError error={decide.error} />}
          {s.status_reason && <Notice tone="warn">{t('Raison : {r}', { r: s.status_reason })}</Notice>}
          <div className="cols">
            <div className="stack">
              {s.stocks.map((k) => (
                <section key={k.waste_type} className="stack rule">
                  <h2>{t(WASTE[k.waste_type])}</h2>
                  <div className="row" style={{ gap: 'var(--s5)', alignItems: 'end' }}>
                    <Drum share={k.share} waste={k.waste_type} width={72} height={96} />
                    <div>
                      <p className="fig" style={{ fontSize: 'var(--t-figure)' }}>
                        {t('Environ {n}', { n: litres(k.litres) })}
                      </p>
                      <p>{t('{p} % de {c} de capacité', { p: num(Math.min(100, k.share * 100)), c: litres(k.capacity) })}</p>
                      {k.low != null && k.high != null && <p className="small">{t('Fourchette probable : entre {a} et {b}', { a: num(k.low), b: litres(k.high) })}</p>}
                      {k.overflow_risk && <p className="small">{t('Risque de débordement')}</p>}
                      <Status code={k.readiness} words={READINESS} />
                    </div>
                  </div>
                  <p className="small">
                    {t(CONFIDENCE[k.confidence])}. {t(METHOD[k.method] ?? k.method)}.{' '}
                    {k.basis && BASIS[k.basis.from] ? t(BASIS[k.basis.from], { n: k.basis.pickups_used, r: litres(k.basis.rate) }) : t('{n} collectes passées', { n: k.collections })}.{' '}
                    {k.last_data && t('Dernière information : {d}', { d: dateTime(k.last_data) })}
                  </p>
                  <DayBars title={t('Stock estimé par jour, en litres')} days={k.days} waste={k.waste_type} expected />
                </section>
              ))}
            </div>
            <section className="stack rule">
              <h2>{t('Fiche')}</h2>
              <Facts
                rows={[
                  [t('Activité'), s.type === 'other' ? s.type_other : t(SITE_TYPE[s.type])],
                  [t('Commune'), s.commune],
                  [t('Téléphone'), <a className="ltr" href={`tel:${s.contact_phone}`}><Phone size={14} aria-hidden /> {s.contact_phone}</a>],
                  [t('Vidanges par jour'), s.services_per_day === null ? t('Non précisé') : num(s.services_per_day, 1)],
                  [t('Inscrit le'), day(s.created_at)],
                  [t('Horaires'), WEEK.map((d) => <p key={d}>{t(DAYS[d])} : {s.hours[d] ? <span className="ltr num">{s.hours[d].join(' – ')}</span> : t('Fermé')}</p>)],
                ]}
              />
              <div style={{ height: 300 }}>
                <MapView pins={pins} label={t('Position de {s}', { s: s.name })} />
              </div>
            </section>
          </div>
          <section className="stack rule">
            <h2>{t('Demandes')}</h2>
            {s.requests.length ? (
              <Table
                caption={t('Demandes')}
                rows={s.requests}
                id={(r) => r.id}
                columns={[
                  { key: 'd', name: t('Envoyée le'), cell: (r) => day(r.created_at) },
                  { key: 'w', name: t('Liquide'), cell: (r) => t(WASTE[r.waste_type]) },
                  { key: 'l', name: t('Litres'), number: true, cell: (r) => num(r.litres) },
                  { key: 's', name: t('Statut'), cell: (r) => <Status code={r.status} words={REQUEST_STATUS} /> },
                ]}
              />
            ) : (
              <Empty title={t('Aucune demande.')} />
            )}
          </section>
          <section className="stack rule">
            <h2>{t('Dernières collectes')}</h2>
            {s.collections.length ? (
              <Table
                caption={t('Dernières collectes')}
                rows={s.collections}
                id={(c) => c.id}
                columns={[
                  { key: 'r', name: t('Référence'), cell: (c) => <Link className="ltr" to={`/w/collections/${c.id}`}>{c.reference}</Link> },
                  { key: 'd', name: t('Date et heure'), cell: (c) => dateTime(c.event_at) },
                  { key: 'w', name: t('Liquide'), cell: (c) => t(WASTE[c.waste_type]) },
                  { key: 'l', name: t('Litres'), number: true, cell: (c) => num(c.litres, 1) },
                  { key: 'q', name: t('Qualité estimée'), cell: (c) => (c.quality ? <Status code={c.quality.level} words={QUALITY} /> : t('Non classée')) },
                  { key: 'a', name: t('Atelier : réponse'), cell: (c) => <Status code={c.answer} words={ANSWER} /> },
                ]}
              />
            ) : (
              <Empty title={t('Aucune collecte pour le moment. L’estimation utilise des valeurs typiques.')} />
            )}
          </section>
          <Dialog open={asking !== null} title={asking === 'closed' ? t('Marquer cet atelier comme fermé ?') : t('Refuser cet atelier ?')} onClose={() => setAsking(null)}>
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault()
                decide.mutate(asking!)
              }}
            >
              <p>{t('Le responsable verra la raison. L’atelier ne pourra plus demander de collecte.')}</p>
              <Field label={t('Raison')} name="reason" required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} error={decide.error} />
              <FormError error={decide.error} fields={['reason']} />
              <Button type="submit" variant="danger" busy={decide.isPending}>
                {asking === 'closed' ? t('Marquer comme fermé') : t('Refuser l’atelier')}
              </Button>
            </form>
          </Dialog>
        </>
      )}
    </Loaded>
  )
}
