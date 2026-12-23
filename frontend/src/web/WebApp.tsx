import { CalendarClock, ClipboardList, Droplet, IdCard, LayoutDashboard, LogOut, Map as MapIcon, Truck, Warehouse } from 'lucide-react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { LanguageSwitch } from '../Start'
import { useI18n } from '../lib/i18n'
import { ROLE } from '../lib/labels'
import { useSession } from '../lib/session'
import type { User } from '../lib/types'
import { Collections } from './Collections'
import { Collectors } from './Collectors'
import { CollectionPage } from './CollectionPage'
import { Forecast } from './Forecast'
import { MapPage } from './MapPage'
import { Overview } from './Overview'
import { Planning } from './Planning'
import { Requests } from './Requests'
import { RoutePage } from './RoutePage'
import { SitePage } from './SitePage'
import { Sites } from './Sites'
import './web.css'
import { Logo } from '../ui/Logo'

export default function WebApp({ user }: { user: User }) {
  const { t } = useI18n()
  const { leave } = useSession()
  const items = [
    ['/w', LayoutDashboard, t('Vue d’ensemble')],
    ['/w/map', MapIcon, t('Carte')],
    ['/w/forecast', CalendarClock, t('Prévision')],
    ['/w/planning', Truck, t('Tournées')],
    ['/w/requests', ClipboardList, t('Demandes')],
    ['/w/collections', Droplet, t('Collectes')],
    ['/w/sites', Warehouse, t('Ateliers')],
    ['/w/collectors', IdCard, t('Collecteurs')],
  ] as const
  return (
    <div className="w">
      <div className="w-side">
        <p className="w-brand">
          <Logo />
        </p>
        <nav aria-label={t('Navigation principale')}>
          {items.map(([to, Icon, text]) => (
            <NavLink key={to} to={to} end={to === '/w'}>
              <Icon size={20} aria-hidden />
              {text}
            </NavLink>
          ))}
        </nav>
        <div className="w-user">
          <div>
            <p>{user.name}</p>
            <p className="small">{t(ROLE[user.role])}</p>
          </div>
          <LanguageSwitch />
          <button type="button" className="btn" onClick={() => leave()}>
            <LogOut size={18} aria-hidden />
            {t('Se déconnecter')}
          </button>
        </div>
      </div>
      <main className="w-main">
        <Routes>
          <Route index element={<Overview />} />
          <Route path="map" element={<MapPage />} />
          <Route path="forecast" element={<Forecast />} />
          <Route path="planning" element={<Planning />} />
          <Route path="routes/:id" element={<RoutePage />} />
          <Route path="requests" element={<Requests />} />
          <Route path="collections" element={<Collections />} />
          <Route path="collections/:id" element={<CollectionPage />} />
          <Route path="sites" element={<Sites />} />
          <Route path="sites/:id" element={<SitePage />} />
          <Route path="collectors" element={<Collectors />} />
          <Route path="*" element={<Navigate to="/w" replace />} />
        </Routes>
      </main>
    </div>
  )
}
