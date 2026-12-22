import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Clock, Lock, Route as RouteIcon, Users } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ApiError, api, query } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { FOCUS, QUALITY, WASTE, WHY } from '../lib/labels'
import type { Quality, SiteBrief, Waste } from '../lib/types'
import { Button, Choices, Empty, Loaded, Notice, Status, Tank, useProblem, useToast } from '../ui/kit'
import { useDay } from './day'
import { Screen } from './MobileApp'
import { OfflineNote } from './Today'

export type OpenRequest = {
  id: number
  site: SiteBrief
  litres: number
  note: string
  metres: number
  waiting_days: number
  overdue: boolean
  quality: Quality
  /** Next in another collector's plan: nobody else can take it for now. */
  held: boolean
  /** In another collector's plan, but still free to take. */
  in_plan: boolean
  /** Why it is at this place in the list, most important first. */
  reasons?: string[]
}
export type OpenRequests = {
  waste_type: Waste
  /** The truck is in use, so the liquid can no longer be chosen. */
  fixed: boolean
  /** The priority raised by the learned agent, when it is in service. */
  focus: string | null
  requests: OpenRequest[]
  vehicle: { registration: string; capacity: number; fuel_per_100km: number }
  room: number
}

export function useOpenRequests(waste: Waste) {
  return useQuery({
    queryKey: ['open-requests', waste],
    queryFn: () => api<OpenRequests>(`collector/requests${query({ waste })}`),
    refetchInterval: 4000, // other collectors take requests from the same list
    placeholderData: (old) => old,
  })
}

/** C-10: what workshops ask for. First come, first served. */
export function OpenRequestsScreen() {
  const { t, num, km, litres } = useI18n()
  const { day, direct } = useDay()
  const client = useQueryClient()
  const toast = useToast()
  const navigate = useNavigate()
  const problem = useProblem()
  const [waste, setWaste] = useState<Waste>('oil')
  const [taking, setTaking] = useState<number | null>(null)
  const [refused, setRefused] = useState<unknown>(null)
  const list = useOpenRequests(waste)

  // The days are written just below, so "waiting" is not said twice.
  const whyText = (r: OpenRequest) =>
    (r.reasons ?? [])
      .filter((x) => x !== 'waiting')
      .slice(0, 2)
      .map((x, i) => (i ? t(WHY[x] ?? x).toLowerCase() : t(WHY[x] ?? x)))
      .join(', ')

  const take = async (r: OpenRequest) => {
    setTaking(r.id)
    setRefused(null)
    try {
      await direct(`collector/requests/${r.id}/take`, {})
      toast(t('Demande prise : {s}', { s: r.site.name }))
      navigate('/m/route')
    } catch (e) {
      setRefused(e)
      if (e instanceof ApiError) window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally {
      setTaking(null)
      client.invalidateQueries({ queryKey: ['open-requests'] })
    }
  }

  return (
    <Screen title={t('Demandes à collecter')}>
      <OfflineNote />
      <MyWork />
      {Boolean(refused) && (
        <Notice tone="warn" live>
          {problem(refused)}
        </Notice>
      )}
      <Loaded query={list}>
        {(d) => (
          <section className="stack" aria-label={t('Demandes à collecter')}>
            {!d.fixed && !day?.route?.stops.some((s) => s.status === 'pending') && (
              <div className="switch">
                <Choices<Waste>
                  legend={t('Quel liquide ?')}
                  options={[
                    ['oil', t(WASTE.oil)],
                    ['oily_water', t(WASTE.oily_water)],
                  ]}
                  value={waste}
                  onChange={setWaste}
                />
              </div>
            )}
            <div>
              <h2>{d.requests.length === 1 ? t('1 demande') : t('{n} demandes, classées pour vous', { n: num(d.requests.length) })}</h2>
              <p className="muted">{t('Il vous reste {n} de place. Une demande plus grande ne peut pas être prise.', { n: litres(d.room) })}</p>
            </div>
            {d.focus && <p className="small muted">{t('En ce moment, l’IA favorise : {f}.', { f: t(FOCUS[d.focus] ?? d.focus) })}</p>}
            <Tank litres={d.vehicle.capacity - d.room} capacity={d.vehicle.capacity} waste={d.waste_type} label={t('Déjà pris')} />
            {d.requests.length ? (
              <ul className="offers">
                {d.requests.map((r, i) => (
                  <li key={r.id} className={r.held ? 'is-held' : ''}>
                    <div className="what">
                      <strong>
                        {!r.held && <span className="rank num">{i + 1}</span>}
                        {r.site.name}
                      </strong>
                      <p className="muted small">
                        {r.site.commune}, {t('à {d}', { d: km(r.metres) })}
                      </p>
                      {!r.held && whyText(r) && <p className="why small">{whyText(r)}</p>}
                      {(r.overdue || r.waiting_days > 0) && (
                        <span className={`status ${r.overdue ? 'urgent' : ''}`}>
                          <Clock size={16} aria-hidden />
                          {t('Attend depuis {n} j', { n: r.waiting_days })}
                        </span>
                      )}
                      {r.quality?.level === 'likely_mixed' && <Status code="likely_mixed" words={QUALITY} />}
                      {r.in_plan && !r.held && (
                        <span className="status">
                          <Users size={16} aria-hidden />
                          {t('Dans le plan d’un collègue, encore disponible')}
                        </span>
                      )}
                      {r.note && <p className="small">{r.note}</p>}
                    </div>
                    <div className="get">
                      <strong className="fig-small num">{litres(r.litres)}</strong>
                      {!r.held && (
                        <Button variant="primary" busy={taking === r.id} disabled={taking !== null || r.litres > d.room} onClick={() => take(r)} aria-label={t('Prendre {s}', { s: r.site.name })}>
                          {r.litres > d.room ? t('Pas de place') : t('Prendre')}
                        </Button>
                      )}
                    </div>
                    {r.held && (
                      <p className="held small">
                        <Lock size={16} aria-hidden />
                        {t('Réservée par un autre collecteur. Attendez qu’il la prenne ou l’annule.')}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <Empty title={t('Aucune demande pour le moment. La liste se met à jour toute seule.')} />
            )}
          </section>
        )}
      </Loaded>
    </Screen>
  )
}

/** The way to the plan, and to the work already chosen. */
function MyWork() {
  const { t, num, litres, lang } = useI18n()
  const { day } = useDay()
  const waiting = day?.route && day.route.status !== 'completed' ? day.route.stops.filter((s) => s.status === 'pending' || s.status === 'on_the_way') : []
  const total = litres(waiting.reduce((n, s) => n + s.planned_litres, 0))
  const Go = lang === 'ar' ? ChevronLeft : ChevronRight
  return (
    <section className="plate stack">
      {waiting.length > 0 ? (
        <Link className="list-link" to="/m/route" style={{ padding: 0 }}>
          <span className="grow">
            <span className="muted">{t('Ma tournée')}</span>
            <strong className="fig-small">
              {waiting.length === 1 ? t('1 demande, {l}', { l: total }) : t('{n} demandes, {l}', { n: num(waiting.length), l: total })}
            </strong>
          </span>
          <Go size={22} aria-hidden />
        </Link>
      ) : (
        <div>
          <h2>{t('Plusieurs demandes en un seul trajet')}</h2>
          <p className="muted">{t('Dites combien vous pouvez en faire. Le plan les range dans le meilleur ordre.')}</p>
        </div>
      )}
      <Link className={`btn ${waiting.length ? 'secondary' : 'primary'} big`} to="/m/plan">
        <RouteIcon size={20} aria-hidden />
        {t('Préparer un plan')}
      </Link>
    </section>
  )
}
