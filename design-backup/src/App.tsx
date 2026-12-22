import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useI18n } from './lib/i18n'
import { useSession } from './lib/session'
import { MobileApp } from './mobile/MobileApp'
import { PhoneSignIn } from './mobile/PhoneSignIn'
import { ResetDemo } from './ResetDemo'
import { Start } from './Start'
import { Loading } from './ui/kit'
import { GovernmentSignIn } from './web/GovernmentSignIn'

// Phones never download the dashboard.
const WebApp = lazy(() => import('./web/WebApp'))

export const homeFor = (role: string) => (role === 'owner' || role === 'collector' ? '/m' : '/w')

export function App() {
  const { user, config } = useSession()
  const { t } = useI18n()
  const { pathname } = useLocation()

  // A new page starts at the top, and screen readers hear its title.
  useEffect(() => {
    window.scrollTo(0, 0)
    const heading = document.querySelector<HTMLElement>('h1')
    if (heading) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }, [pathname])

  const mobile = user && homeFor(user.role) === '/m'
  return (
    <>
      {config?.demo && (
        <div className="simulated">
          <span>{t('Démonstration : données simulées')}</span>
          <ResetDemo inBar />
        </div>
      )}
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={user ? <Navigate to={homeFor(user.role)} replace /> : <Start />} />
          <Route path="/m/sign-in" element={user ? <Navigate to="/" replace /> : <PhoneSignIn />} />
          <Route path="/sign-in" element={user ? <Navigate to="/" replace /> : <GovernmentSignIn />} />
          <Route path="/m/*" element={mobile ? <MobileApp user={user} /> : <Navigate to={user ? '/' : '/m/sign-in'} replace />} />
          <Route path="/w/*" element={user && !mobile ? <WebApp user={user} /> : <Navigate to={user ? '/' : '/sign-in'} replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </>
  )
}
