import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api, query } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { REVIEW } from '../lib/labels'
import { Button, Dialog, Empty, Field, FormError, Loaded, Status, useToast } from '../ui/kit'
import { Head, Select, Table, useFilters } from './parts'

type Row = {
  id: number
  name: string
  phone: string | null
  licence_plate: string | null
  review: 'awaiting' | 'accepted' | 'rejected' | 'staff'
  review_reason: string
  applied_at: string | null
  collections: number
}
type Decision = { row: Row; decision: 'accepted' | 'rejected' }

/** W-13: collectors who signed up with their own truck wait here for a decision. */
export function Collectors() {
  const { t, num, dateTime } = useI18n()
  const [get, set] = useFilters()
  const review = get('review')
  const [open, setOpen] = useState<Decision | null>(null)
  const data = useQuery({
    queryKey: ['gov', 'collectors', review],
    queryFn: () => api<Row[]>(`gov/collectors${query({ review })}`),
    placeholderData: (old) => old,
  })
  const waiting = data.data?.filter((r) => r.review === 'awaiting').length ?? 0
  return (
    <>
      <Head title={t('Collecteurs')}>
        <Select
          label={t('Statut')}
          all={t('Tous')}
          value={review}
          onChange={(v) => set({ review: v })}
          options={Object.entries(REVIEW).map(([k, v]): [string, string] => [k, t(v)])}
        />
      </Head>
      <Loaded query={data}>
        {(rows) =>
          rows.length ? (
            <>
              <p>{waiting ? t('{n} demandes à examiner', { n: num(waiting) }) : t('{n} collecteurs', { n: num(rows.length) })}</p>
              <Table
                tall
                caption={t('Collecteurs')}
                rows={rows}
                id={(r) => r.id}
                columns={[
                  { key: 'n', name: t('Collecteur'), cell: (r) => <><strong>{r.name}</strong><br /><span className="small muted ltr">{r.phone}</span></> },
                  { key: 'p', name: t('Immatriculation'), cell: (r) => <span className="ltr num">{r.licence_plate ?? '—'}</span> },
                  { key: 's', name: t('Statut'), cell: (r) => <><Status code={r.review} words={REVIEW} />{r.review === 'rejected' && r.review_reason && <p className="small muted">{r.review_reason}</p>}</> },
                  { key: 'd', name: t('Demande envoyée'), cell: (r) => (r.applied_at ? dateTime(r.applied_at) : '—') },
                  { key: 'c', name: t('Collectes'), number: true, cell: (r) => num(r.collections) },
                  {
                    key: 'a',
                    name: t('Décision'),
                    cell: (r) =>
                      r.review === 'staff' ? (
                        <span className="small muted">{t('Compte de l’employeur')}</span>
                      ) : (
                        <div className="row">
                          {r.review !== 'accepted' && (
                            <Button variant="primary" onClick={() => setOpen({ row: r, decision: 'accepted' })}>
                              {t('Accepter')}
                            </Button>
                          )}
                          {r.review !== 'rejected' && <Button onClick={() => setOpen({ row: r, decision: 'rejected' })}>{t('Refuser')}</Button>}
                        </div>
                      ),
                  },
                ]}
              />
            </>
          ) : (
            <Empty title={t('Aucun collecteur ne correspond à ce filtre.')} />
          )
        }
      </Loaded>
      {open && <DecisionDialog key={`${open.row.id}-${open.decision}`} {...open} onClose={() => setOpen(null)} />}
    </>
  )
}

function DecisionDialog({ row, decision, onClose }: Decision & { onClose: () => void }) {
  const { t } = useI18n()
  const toast = useToast()
  const client = useQueryClient()
  const [reason, setReason] = useState('')
  const [capacity, setCapacity] = useState('1000')
  const send = useMutation({
    mutationFn: () => api(`gov/collectors/${row.id}`, 'POST', decision === 'accepted' ? { decision, capacity: Number(capacity) } : { decision, reason }),
    onSuccess: () => {
      client.invalidateQueries({ queryKey: ['gov', 'collectors'] })
      toast(decision === 'accepted' ? t('{n} peut collecter', { n: row.name }) : t('Demande refusée'))
      onClose()
    },
  })
  return (
    <Dialog open title={decision === 'accepted' ? t('Accepter {n}', { n: row.name }) : t('Refuser {n}', { n: row.name })} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          send.mutate()
        }}
      >
        {decision === 'accepted' ? (
          <Field
            label={t('Capacité du camion')}
            unit={t('L')}
            name="capacity"
            type="number"
            min={100}
            max={20000}
            step={50}
            required
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            error={send.error}
            help={t('Le camion {p} rejoint la flotte avec cette capacité.', { p: row.licence_plate ?? '' })}
          />
        ) : (
          <Field
            label={t('Raison, lue par le collecteur')}
            name="reason"
            required
            maxLength={300}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            error={send.error}
          />
        )}
        <FormError error={send.error} fields={['capacity', 'reason']} />
        <div className="row">
          <Button type="submit" variant="primary" busy={send.isPending}>
            {decision === 'accepted' ? t('Accepter') : t('Refuser')}
          </Button>
          <Button onClick={onClose}>{t('Annuler')}</Button>
        </div>
      </form>
    </Dialog>
  )
}
