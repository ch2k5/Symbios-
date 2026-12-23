import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, QrCode } from 'lucide-react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { REQUEST_STATUS, WASTE } from '../lib/labels'
import type { Req, Site, Stock } from '../lib/types'
import { Drum, Loaded, Notice, Status } from '../ui/kit'
import { Screen } from './MobileApp'

export type OwnerStock = Stock & { request?: Req | null; visit_day: string | null }
export type Home = { site: Site; stocks: OwnerStock[]; to_answer: number[] }
export const useHome = () => useQuery({ queryKey: ['owner', 'home'], queryFn: () => api<Home>('owner/home') })

/** G-02: how much oil do I have, and is someone coming? */
export function OwnerHome() {
  const { t } = useI18n()
  const home = useHome()
  const first = home.data?.stocks.filter((s) => !s.request).sort((a, b) => b.share - a.share)[0]
  const blocked = home.data && ['rejected', 'closed'].includes(home.data.site.status)
  return (
    <Screen
      title={home.data?.site.name ?? t('Mon atelier')}
      action={
        first &&
        !blocked && (
          <Link className="btn primary big" to={`/m/request/new?waste=${first.waste_type}`}>
            {t('Demander une collecte')}
          </Link>
        )
      }
    >
      <Loaded query={home}>
        {({ site, stocks, to_answer }) => (
          <>
            {site.status === 'rejected' && (
              <Notice tone="bad">
                <p>{t('Votre atelier n’a pas été accepté : {reason}', { reason: site.status_reason })}</p>
                <Link to="/m/site">{t('Corriger les informations')}</Link>
              </Notice>
            )}
            {site.status === 'closed' && (
              <Notice tone="warn">{t('Votre atelier est marqué comme fermé : {reason}', { reason: site.status_reason })}</Notice>
            )}
            {site.status === 'awaiting' && (
              <Notice>{t('Votre atelier est en cours de vérification. Vous pouvez déjà demander une collecte.')}</Notice>
            )}
            {to_answer.length > 0 && (
              <Notice tone="warn">
                <p>{t('Le volume de votre dernière collecte est-il correct ?')}</p>
                <Link to={`/m/receipt/${to_answer[0]}`}>{t('Vérifier le reçu')}</Link>
              </Notice>
            )}
            {stocks.map((s) => (
              <StockBlock key={s.waste_type} stock={s} named={stocks.length > 1} />
            ))}
          </>
        )}
      </Loaded>
    </Screen>
  )
}

function StockBlock({ stock: s, named }: { stock: OwnerStock; named: boolean }) {
  const { t, num, day, dateTime, lang } = useI18n()
  const Go = lang === 'ar' ? ChevronLeft : ChevronRight
  return (
    <section className="stack plate" aria-label={t(WASTE[s.waste_type])}>
      {named && <h2>{t(WASTE[s.waste_type])}</h2>}
      <div className="stock">
        <Drum entered share={s.share} waste={s.waste_type} />
        <div className="stack-tight">
          <p className="hero-figure">
            {num(s.litres)} <small>{t('L')}</small>
          </p>
          <p>
            {t('D’après vos saisies')}
          </p>
          {s.last_data && <p className="small muted">{t('Dernière information : {d}', { d: dateTime(s.last_data) })}</p>}
        </div>
      </div>
      {s.share >= 0.9 && !s.request && !s.visit_day && (
        <Notice tone="warn">{t('Votre cuve est presque pleine. Demandez une collecte dès maintenant.')}</Notice>
      )}
      <ul className="list">
        {s.request ? (
          <li>
            <Link className="list-link" to={`/m/request/${s.request.id}`}>
              <span className="grow">
                <strong>
                  {s.request.planned_day
                    ? t('Collecte prévue {d}', { d: day(s.request.planned_day, 'long') })
                    : t('Demande de {n} L', { n: num(s.request.litres) })}
                </strong>
                <Status code={s.request.status} words={REQUEST_STATUS} />
                <span className="small muted">{t('Depuis le {d}', { d: dateTime(s.request.changed_at) })}</span>
              </span>
              <Go size={20} aria-hidden />
            </Link>
          </li>
        ) : (
          <li className="list-link">
            <span className="grow">
              <strong>{s.visit_day ? t('Collecte prévue {d}', { d: day(s.visit_day, 'long') }) : t('Aucune collecte prévue')}</strong>
            </span>
          </li>
        )}
        {(s.request?.status === 'planned' || s.request?.status === 'on_the_way' || s.visit_day) && (
          <li>
            <Link className="list-link" to="/m/handover">
              <QrCode size={20} aria-hidden />
              <span className="grow">{t('Montrer le code de remise au collecteur')}</span>
              <Go size={20} aria-hidden />
            </Link>
          </li>
        )}
        <li>
          <Link className="list-link" to={`/m/stock?waste=${s.waste_type}`}>
            <span className="grow">{t('Mettre à jour le stock')}</span>
            <Go size={20} aria-hidden />
          </Link>
        </li>
      </ul>
    </section>
  )
}
