import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, download, query } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { ANSWER, QUALITY, WASTE } from '../lib/labels'
import type { CollectionRow, Waste } from '../lib/types'
import { Button, Empty, Field, FormError, Loaded, Status, useToast } from '../ui/kit'
import { CommuneSelect, Head, Select, Table, WasteSelect, useFilters } from './parts'

type Data = {
  totals: Record<Waste, { litres: number; count: number }>
  count: number
  page: number
  size: number
  items: CollectionRow[]
  collectors: { id: number; name: string }[]
}

/** W-05: what, when, where and by whom */
export function Collections() {
  const { t, litres, num, dateTime } = useI18n()
  const [get, set, clear] = useFilters()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const params = Object.fromEntries(['q', 'waste', 'commune', 'collector', 'from', 'to', 'page'].map((k) => [k, get(k)]))
  const data = useQuery({
    queryKey: ['gov', 'collections', params],
    queryFn: () => api<Data>(`gov/collections${query(params)}`),
    placeholderData: (old) => old,
  })
  const filtered = Object.entries(params).some(([k, v]) => k !== 'page' && v)
  return (
    <>
      <Head title={t('Collectes')}>
        <Button
          busy={busy}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              await download(`gov/collections.csv${query({ ...params, page: '' })}`, 'collectes.csv')
              toast(t('Fichier téléchargé'))
            } catch (e) {
              setError(e)
            } finally {
              setBusy(false)
            }
          }}
        >
          <Download size={18} aria-hidden />
          {t('Exporter en CSV')}
        </Button>
      </Head>
      <FormError error={error} />
      <div className="filters">
        <Field label={t('Référence ou atelier')} type="search" value={get('q')} onChange={(e) => set({ q: e.target.value })} />
        <WasteSelect all value={get('waste')} onChange={(v) => set({ waste: v })} />
        <CommuneSelect value={get('commune')} onChange={(v) => set({ commune: v })} />
        <Select label={t('Collecteur')} all={t('Tous')} value={get('collector')} onChange={(v) => set({ collector: v })} options={(data.data?.collectors ?? []).map((c) => [String(c.id), c.name])} />
        <Field label={t('Du')} type="date" value={get('from')} max={get('to') || undefined} onChange={(e) => set({ from: e.target.value })} />
        <Field label={t('Au')} type="date" value={get('to')} min={get('from') || undefined} onChange={(e) => set({ to: e.target.value })} />
        {filtered && (
          <Button variant="quiet" onClick={clear}>
            {t('Effacer les filtres')}
          </Button>
        )}
      </div>
      <Loaded query={data}>
        {(d) => (
          <>
            <div className="lead">
              {(Object.keys(WASTE) as Waste[]).map((w) => (
                <div key={w}>
                  <p className="fig">{litres(d.totals[w].litres)}</p>
                  <p>
                    {t(WASTE[w])}, {t('{n} collectes', { n: num(d.totals[w].count) })}
                  </p>
                </div>
              ))}
            </div>
            {d.items.length ? (
              <Table
                caption={t('Collectes')}
                rows={d.items}
                id={(c) => c.id}
                columns={[
                  { key: 'r', name: t('Référence et date'), cell: (c) => <><Link className="ltr" to={`/w/collections/${c.id}`}>{c.reference}</Link><br /><span className="small muted nowrap">{dateTime(c.event_at)}</span></> },
                  { key: 's', name: t('Atelier'), cell: (c) => <>{c.site.name}<br /><span className="small muted">{c.site.commune}</span></> },
                  { key: 'c', name: t('Collecteur'), cell: (c) => <>{c.collector?.name}<br /><span className="small muted ltr">{c.vehicle}</span></> },
                  { key: 'w', name: t('Liquide'), cell: (c) => t(WASTE[c.waste_type]) },
                  { key: 'l', name: t('Litres'), number: true, cell: (c) => <strong>{num(c.litres, 1)}</strong> },
                  { key: 'v', name: t('Livré'), number: true, cell: (c) => (c.delivered_litres === null ? t('Pas encore') : num(c.delivered_litres, 1)) },
                  { key: 'q', name: t('Qualité estimée'), cell: (c) => (c.quality ? <Status code={c.quality.level} words={QUALITY} /> : t('Non classée')) },
                  { key: 'a', name: t('Atelier : réponse'), cell: (c) => <Status code={c.answer} words={ANSWER} /> },
                ]}
              />
            ) : (
              <Empty title={filtered ? t('Aucune collecte ne correspond à ces filtres.') : t('Aucune collecte enregistrée.')}>
                {filtered && <Button onClick={clear}>{t('Effacer les filtres')}</Button>}
              </Empty>
            )}
            {d.count > d.size && (
              <nav className="row" aria-label={t('Pages')}>
                <Button disabled={d.page <= 1} onClick={() => set({ page: String(d.page - 1) })}>
                  {t('Page précédente')}
                </Button>
                <span className="num">{t('Page {a} sur {b}', { a: d.page, b: Math.ceil(d.count / d.size) })}</span>
                <Button disabled={d.page * d.size >= d.count} onClick={() => set({ page: String(d.page + 1) })}>
                  {t('Page suivante')}
                </Button>
              </nav>
            )}
          </>
        )}
      </Loaded>
    </>
  )
}
