import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTitle } from '../lib/title'
import { ArrowLeft, ArrowRight, Bell, ClipboardList, CloudOff, History, House, MapPinned, Settings, Truck, Wrench } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom'
import { LanguageSwitch } from '../Start'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { MISSED, ROLE } from '../lib/labels'
import { useSession } from '../lib/session'
import type { User } from '../lib/types'
import { Button, Dialog, Empty, Loaded, Notice } from '../ui/kit'
import { DayProvider, useDay } from './day'
import { LoadScreen } from './LoadScreen'
import './mobile.css'
import { History as HistoryScreen, ReceiptScreen } from './OwnerHistory'
import { PendingReview } from './CollectorSignUp'
import { HandoverScreen } from './Handover'
import { OwnerHome } from './OwnerHome'
import { RequestForm, RequestScreen } from './OwnerRequest'
import { SiteForm } from './SiteForm'
import { CorrectScreen, MissScreen, RecordScreen, StopScreen } from './StopScreens'
import { StockScreen } from './StockScreen'
import { PlanScreen } from './Plan'
import { OpenRequestsScreen } from './Requests'
import { Today } from './Today'
import { Unsent } from './Unsent'

type Note = { id: number; type: string; params: Record<string, string>; link: string; read: boolean; at: string }

export function useNotes() {
  return useQuery({ queryKey: ['notes'], queryFn: () => api<{ unread: number; items: Note[] }>('notifications') })
}

export function Screen({ title, back, action, children }: { title: string; back?: boolean; action?: ReactNode; children: ReactNode }) {
  const { t, lang } = useI18n()
  const navigate = useNavigate()
  const { user } = useSession()
  const notes = useNotes()
  const Back = lang === 'ar' ? ArrowRight : ArrowLeft
  const unread = notes.data?.unread ?? 0
  useTitle(title)
  return (
    <>
      <header className="m-top">
        {back && (
          <button type="button" className="btn" onClick={() => (history.length > 1 ? navigate(-1) : navigate('/m'))} aria-label={t('Retour')}>
            <Back size={22} aria-hidden />
          </button>
        )}
        <h1 className="title">{title}</h1>
        {user?.role === 'collector' && <UnsentLink />}
        <Link className="btn" to="/m/notifications" aria-label={unread ? t('Notifications, {n} non lues', { n: unread }) : t('Notifications')}>
          <Bell size={22} aria-hidden />
          {unread > 0 && <span className="badge num">{unread}</span>}
        </Link>
        <Link className="btn" to="/m/settings" aria-label={t('Réglages')}>
          <Settings size={22} aria-hidden />
        </Link>
      </header>
      <main className="m-main">
        {children}
        {action && <div className="m-action">{action}</div>}
      </main>
    </>
  )
}

function UnsentLink() {
  const { t } = useI18n()
  const { queue, online } = useDay()
  if (!queue.length && online) return null
  return (
    <Link className="btn" to="/m/unsent" aria-label={t('{n} saisies non envoyées', { n: queue.length })}>
      <CloudOff size={22} aria-hidden />
      {queue.length > 0 && <span className="badge num">{queue.length}</span>}
    </Link>
  )
}

export function MobileApp({ user }: { user: User }) {
  const { t } = useI18n()
  if (user.role === 'collector' && (user.review === 'awaiting' || user.review === 'rejected')) return <PendingReview user={user} />
  if (user.role === 'collector')
    return (
      <DayProvider user={user}>
        <div className="m">
          <Routes>
            <Route index element={<OpenRequestsScreen />} />
            <Route path="plan" element={<PlanScreen />} />
            <Route path="route" element={<Today />} />
            <Route path="stop/:id" element={<StopScreen />} />
            <Route path="stop/:id/record" element={<RecordScreen />} />
            <Route path="stop/:id/miss" element={<MissScreen />} />
            <Route path="correct/:id" element={<CorrectScreen />} />
            <Route path="load" element={<LoadScreen />} />
            <Route path="unsent" element={<Unsent />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="settings" element={<SettingsScreen />} />
            <Route path="*" element={<Navigate to="/m" replace />} />
          </Routes>
          <nav className="m-tabs" aria-label={t('Navigation principale')}>
            <Tab to="/m" icon={ClipboardList} text={t('Demandes')} />
            <Tab to="/m/route" icon={MapPinned} text={t('Ma tournée')} />
            <Tab to="/m/load" icon={Truck} text={t('Mon chargement')} />
          </nav>
        </div>
      </DayProvider>
    )
  if (!user.site_id)
    return (
      <div className="m">
        <Routes>
          <Route path="settings" element={<SettingsScreen />} />
          <Route path="*" element={<SiteForm />} />
        </Routes>
      </div>
    )
  return (
    <div className="m">
      <Routes>
        <Route index element={<OwnerHome />} />
        <Route path="request/new" element={<RequestForm />} />
        <Route path="request/:id" element={<RequestScreen />} />
        <Route path="request/:id/edit" element={<RequestForm />} />
        <Route path="stock" element={<StockScreen />} />
        <Route path="history" element={<HistoryScreen />} />
        <Route path="receipt/:id" element={<ReceiptScreen />} />
        <Route path="handover" element={<HandoverScreen />} />
        <Route path="site" element={<SiteForm />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="*" element={<Navigate to="/m" replace />} />
      </Routes>
      <nav className="m-tabs" aria-label={t('Navigation principale')}>
        <Tab to="/m" icon={House} text={t('Accueil')} />
        <Tab to="/m/history" icon={History} text={t('Historique')} />
        <Tab to="/m/site" icon={Wrench} text={t('Mon atelier')} />
      </nav>
    </div>
  )
}

function Tab({ to, icon: Icon, text }: { to: string; icon: typeof House; text: string }) {
  return (
    <NavLink to={to} end>
      <Icon size={22} aria-hidden />
      {text}
    </NavLink>
  )
}

export const NOTE: Record<string, string> = {
  assigned: 'Le superviseur vous confie la demande de {site}.',
  request_too_big: '{site} demande maintenant plus que la place dans votre camion. Sa demande retourne dans la liste.',
  plan_changed: '{site} a été prise par un autre collecteur. Votre plan est recalculé.',
  request_withdrawn: '{site} a annulé sa demande. Votre plan est recalculé.',
  planned: 'Collecte prévue le {day}.',
  on_the_way: 'Le collecteur est en route.',
  collected: '{litres} L collectés. Votre reçu est prêt.',
  not_collected: 'Collecte non effectuée : {reason}.',
  corrected: 'Le volume de votre reçu a été corrigé : {litres} L.',
  visit_cancelled: 'La collecte prévue le {day} est annulée. Votre demande reste en attente.',
  route_published: 'Nouvelle tournée le {day} : {stops} arrêts.',
  route_cancelled: 'La tournée du {day} est annulée.',
  site_verified: 'Votre atelier est vérifié.',
  site_rejected: 'Votre atelier n’a pas été accepté : {reason}',
  site_closed: 'Votre atelier est marqué comme fermé : {reason}',
  collector_accepted: 'Votre compte collecteur est accepté. Vous pouvez prendre des demandes.',
  collector_rejected: 'Votre demande de collecteur est refusée : {reason}',
}

/** M-05 */
function Notifications() {
  const { t, day, dateTime } = useI18n()
  const notes = useNotes()
  const client = useQueryClient()
  // Shown as unread this time, then marked as read.
  const [fresh, setFresh] = useState<Set<number>>(new Set())
  const unread = notes.data?.items.filter((n) => !n.read).map((n) => n.id).join() ?? ''
  useEffect(() => {
    if (!unread) return
    setFresh((old) => new Set([...old, ...unread.split(',').map(Number)]))
    api('notifications', 'POST')
      .then(() => client.invalidateQueries({ queryKey: ['notes'] }))
      .catch(() => {})
  }, [unread, client])
  const text = (n: Note) =>
    t(NOTE[n.type] ?? n.type, {
      ...n.params,
      ...(n.params.day ? { day: day(n.params.day, 'long') } : {}),
      ...(MISSED[n.params.reason] ? { reason: t(MISSED[n.params.reason]).toLowerCase() } : {}),
    })
  return (
    <Screen title={t('Notifications')} back>
      <Loaded query={notes}>
        {(d) =>
          d.items.length ? (
            <ul className="list">
              {d.items.map((n) => (
                <li key={n.id}>
                  <Link className="list-link" to={n.link || '/m'}>
                    <span className="grow">
                      <span style={{ fontWeight: fresh.has(n.id) ? 700 : 400 }}>{text(n)}</span>
                      <span className="small muted">
                        {dateTime(n.at)}
                        {fresh.has(n.id) && `, ${t('nouveau')}`}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Empty title={t('Aucune notification pour le moment.')} />
          )
        }
      </Loaded>
    </Screen>
  )
}

/** M-06 */
function SettingsScreen() {
  const { t } = useI18n()
  const { user, leave } = useSession()
  const [asking, setAsking] = useState(false)
  const waiting = Number(localStorage.getItem(`oilflow.count.${user?.id}`) ?? 0)
  return (
    <Screen title={t('Réglages')} back>
      <dl className="facts plate">
        <div>
          <dt>{t('Nom')}</dt>
          <dd>{user?.name || t('Non renseigné')}</dd>
        </div>
        <div>
          <dt>{t('Téléphone')}</dt>
          <dd className="ltr">{user?.phone}</dd>
        </div>
        <div>
          <dt>{t('Rôle')}</dt>
          <dd>{t(ROLE[user?.role ?? 'owner'])}</dd>
        </div>
      </dl>
      <section className="section">
        <h2>{t('Langue')}</h2>
        <LanguageSwitch />
      </section>
      <section className="section">
        <h2>{t('Vos données')}</h2>
        <p>
          {user?.role === 'collector'
            ? t('Votre position est enregistrée seulement quand vous notez une collecte. Elle n’est jamais suivie en continu.')
            : t('Le collecteur voit votre adresse, vos horaires et votre téléphone pour préparer la collecte. L’administration voit vos volumes.')}
        </p>
      </section>
      <Button onClick={() => (waiting ? setAsking(true) : leave())}>{t('Se déconnecter')}</Button>
      <Dialog open={asking} title={t('Des saisies ne sont pas envoyées')} onClose={() => setAsking(false)}>
        <Notice tone="warn">
          {t('{n} saisie(s) restent sur ce téléphone. Elles partiront quand vous vous reconnecterez ici avec le même numéro.', { n: waiting })}
        </Notice>
        <div className="row">
          <Button variant="primary" onClick={() => setAsking(false)}>
            {t('Rester connecté')}
          </Button>
          <Button variant="danger" onClick={() => leave()}>
            {t('Se déconnecter quand même')}
          </Button>
        </div>
      </Dialog>
    </Screen>
  )
}
