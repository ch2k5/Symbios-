import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { api, query } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { MIXING, QUALITY, REQUEST_REASON, REQUEST_STATUS, WASTE } from '../lib/labels'
import type { Req } from '../lib/types'
import { Empty, Loaded, Status } from '../ui/kit'
import { CommuneSelect, Head, Select, Table, WasteSelect, useCanPlan, useFilters } from './parts'

/** W-10 */
export function Requests() {
  const { t, num, day } = useI18n()
  const [get, set] = useFilters()
  const canPlan = useCanPlan()
  const params = { status: get('status'), waste: get('waste'), commune: get('commune') }
  const data = useQuery({ queryKey: ['gov', 'requests', params], queryFn: () => api<Req[]>(`gov/requests${query(params)}`), placeholderData: (old) => old })
  return (
    <>
      <Head title={t('Demandes')}>
        <Select label={t('Statut')} value={params.status} all={t('Ouvertes')} onChange={(v) => set({ status: v })} options={[['all', t('Toutes')]]} />
        <WasteSelect all value={params.waste} onChange={(v) => set({ waste: v })} />
        <CommuneSelect value={params.commune} onChange={(v) => set({ commune: v })} />
        {canPlan && (
          <Link className="btn primary" to="/w/planning">
            {t('Préparer une tournée')}
          </Link>
        )}
      </Head>
      <Loaded query={data}>
        {(rows) => {
          const late = rows.filter((r) => r.overdue).length
          return (
            <>
              <p>
                {t('{n} demandes, dont {m} en retard (plus de 7 jours).', { n: num(rows.length), m: num(late) })}
              </p>
              {rows.length ? (
                <Table
                  tall
                  caption={t('Demandes')}
                  rows={rows}
                  id={(r) => r.id}
                  columns={[
                    { key: 's', name: t('Atelier'), cell: (r) => <><Link to={`/w/sites/${r.site.id}`}>{r.site.name}</Link><br /><span className="small muted">{r.site.commune}</span></> },
                    { key: 'w', name: t('Liquide'), cell: (r) => t(WASTE[r.waste_type]) },
                    { key: 'l', name: t('Litres'), number: true, cell: (r) => <strong>{num(r.litres)}</strong> },
                    { key: 'a', name: t('Attente'), number: true, cell: (r) => <>{t('{n} j', { n: r.waiting_days })}{r.overdue && <><br /><Status code="urgent" words={{ urgent: 'En retard' }} /></>}</> },
                    { key: 't', name: t('Statut'), cell: (r) => <><Status code={r.status} words={REQUEST_STATUS} />{r.reason && <p className="small muted">{t(REQUEST_REASON[r.reason] ?? r.reason)}</p>}</> },
                    { key: 'p', name: t('Collecte prévue'), cell: (r) => (r.planned_day ? day(r.planned_day) : t('Pas encore')) },
                    { key: 'q', name: t('Qualité estimée'), cell: (r) => (r.quality ? <Status code={r.quality.level} words={QUALITY} /> : t('Non classée')) },
                    { key: 'm', name: t('Mélange déclaré'), cell: (r) => r.mixing.map((m) => t(MIXING[m])).join(', ') || t('Non précisé') },
                    { key: 'd', name: t('Envoyée le'), cell: (r) => <span className="num">{day(r.created_at)}</span> },
                  ]}
                />
              ) : (
                <Empty title={t('Aucune demande à afficher.')} />
              )}
            </>
          )
        }}
      </Loaded>
    </>
  )
}
