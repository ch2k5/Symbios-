import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, query } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { READINESS, SITE_STATUS, SITE_TYPE, WASTE } from '../lib/labels'
import type { Site, SiteBrief, Stock } from '../lib/types'
import { Button, Empty, Field, Loaded, MiniDrum, Status } from '../ui/kit'
import { CommuneSelect, Head, Select, Table, useFilters } from './parts'

type Row = SiteBrief & { status: Site['status']; last_collection: string | null; last_data: string | null; stocks: Stock[]; inactive: boolean }

/** W-11 */
export function Sites() {
  const { t, num, day, litres } = useI18n()
  const [get, set, clear] = useFilters()
  const params = { q: get('q'), commune: get('commune'), status: get('status') }
  const data = useQuery({ queryKey: ['gov', 'sites', params], queryFn: () => api<Row[]>(`gov/sites${query(params)}`), placeholderData: (old) => old })
  return (
    <>
      <Head title={t('Ateliers')}>
        <Field label={t('Nom')} type="search" value={params.q} onChange={(e) => set({ q: e.target.value })} />
        <CommuneSelect value={params.commune} onChange={(v) => set({ commune: v })} />
        <Select label={t('Statut')} all={t('Tous')} value={params.status} onChange={(v) => set({ status: v })} options={[...Object.entries(SITE_STATUS).map(([k, v]): [string, string] => [k, t(v)]), ['inactive', t('Sans activité depuis 30 jours')]]} />
      </Head>
      <Loaded query={data}>
        {(rows) =>
          rows.length ? (
            <>
              <p>{t('{n} ateliers', { n: num(rows.length) })}</p>
              <Table
                tall
                caption={t('Ateliers')}
                rows={rows}
                id={(s) => s.id}
                columns={[
                  { key: 'n', name: t('Atelier'), cell: (s) => <Link to={`/w/sites/${s.id}`}>{s.name}</Link> },
                  { key: 't', name: t('Activité'), cell: (s) => t(SITE_TYPE[s.type]) },
                  { key: 'c', name: t('Commune'), cell: (s) => s.commune },
                  { key: 's', name: t('Statut'), cell: (s) => <><Status code={s.status} words={SITE_STATUS} />{s.inactive && <p className="small muted">{t('Sans activité')}</p>}</> },
                  { key: 'k', name: t('Stock estimé'), cell: (s) => s.stocks.map((k) => <p key={k.waste_type}><MiniDrum share={k.share} waste={k.waste_type} /> {litres(k.litres)} <span className="small muted">{t(WASTE[k.waste_type])}</span></p>) },
                  { key: 'r', name: t('État'), cell: (s) => s.stocks.map((k) => <p key={k.waste_type}><Status code={k.readiness} words={READINESS} /></p>) },
                  { key: 'l', name: t('Dernière collecte'), cell: (s) => (s.last_collection ? day(s.last_collection) : t('Aucune')) },
                ]}
              />
            </>
          ) : (
            <Empty title={t('Aucun atelier ne correspond à ces filtres.')}>
              <Button onClick={clear}>{t('Effacer les filtres')}</Button>
            </Empty>
          )
        }
      </Loaded>
    </>
  )
}
