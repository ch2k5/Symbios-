import { useMutation } from '@tanstack/react-query'
import { useTitle } from './lib/title'
import { Building2, Truck, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import './start.css'
import { api } from './lib/api'
import { useI18n } from './lib/i18n'
import { useSession } from './lib/session'
import type { User } from './lib/types'
import { ResetDemo } from './ResetDemo'
import { FormError } from './ui/kit'

export function LanguageSwitch() {
  const { lang, setLang } = useI18n()
  return (
    <div className="row" role="group" aria-label="Langue / اللغة">
      <button type="button" className="btn quiet" lang="fr" aria-pressed={lang === 'fr'} onClick={() => setLang('fr')}>
        Français
      </button>
      <button type="button" className="btn quiet" lang="ar" aria-pressed={lang === 'ar'} onClick={() => setLang('ar')}>
        العربية
      </button>
    </div>
  )
}

export function Start() {
  const { t } = useI18n()
  const { config, enter } = useSession()
  const demo = useMutation({
    mutationFn: (role: string) => api<{ token: string; user: User }>('auth/demo', 'POST', { role }),
    onSuccess: enter,
  })
  const roles = [
    ['owner', Wrench, t('Atelier'), t('Demander une collecte et suivre son stock')],
    ['collector', Truck, t('Collecteur'), t('Suivre la tournée du jour et noter les litres')],
    ['supervisor', Building2, t('Superviseur'), t('Prévoir, planifier et suivre la collecte')],
  ] as const
  useTitle('OILFLOW AI')
  return (
    <main className="start">
      <header className="row between">
        <strong>OILFLOW AI</strong>
        <LanguageSwitch />
      </header>
      <h1>{t('Chaque litre d’huile usagée, de l’atelier au centre de réception')}</h1>
      <div className="start-doors">
        <Link className="btn primary" to="/m/sign-in">
          {t('Atelier ou collecteur')}
        </Link>
        <Link className="btn secondary" to="/sign-in">
          {t('Administration')}
        </Link>
      </div>
      {config?.demo && (
        <section className="stack">
          <h2>{t('Essayer avec un compte de démonstration')}</h2>
          <ul className="start-roles">
            {roles.map(([role, Icon, name, text]) => (
              <li key={role}>
                <button type="button" disabled={demo.isPending} onClick={() => demo.mutate(role)}>
                  <Icon size={28} aria-hidden />
                  <span>
                    <strong>{name}</strong>
                    <span className="muted">{text}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <FormError error={demo.error} />
          <ResetDemo />
        </section>
      )}
    </main>
  )
}
