import { useTitle } from './lib/title'
import { ArrowLeft, ArrowRight, Building2, Truck, UserPlus, Wrench } from 'lucide-react'
import { Link } from 'react-router-dom'
import './start.css'
import { useI18n } from './lib/i18n'
import { useSession } from './lib/session'
import { ResetDemo } from './ResetDemo'
import { Logo } from './ui/Logo'

export function LanguageSwitch() {
  const { lang, setLang } = useI18n()
  return (
    <div className="row lang" role="group" aria-label="Langue / اللغة">
      <button type="button" className="btn quiet" lang="fr" aria-pressed={lang === 'fr'} onClick={() => setLang('fr')}>
        Français
      </button>
      <button type="button" className="btn quiet" lang="ar" aria-pressed={lang === 'ar'} onClick={() => setLang('ar')}>
        العربية
      </button>
    </div>
  )
}

/** The way back to the first page, on both sign-in pages. */
export function BackHome() {
  const { t, lang } = useI18n()
  const Arrow = lang === 'ar' ? ArrowRight : ArrowLeft
  return (
    <Link className="btn quiet back-home" to="/">
      <Arrow size={20} aria-hidden />
      {t('Retour à l’accueil')}
    </Link>
  )
}

export function Start() {
  const { t } = useI18n()
  const { config } = useSession()
  const roles = [
    ['owner', Wrench, t('Atelier'), t('Demander une collecte et suivre son stock')],
    ['collector', Truck, t('Collecteur 1'), t('Choisir des demandes, préparer un plan et noter les litres')],
    ['collector2', Truck, t('Collecteur 2'), t('Le même écran pour un collègue, qui a déjà un plan')],
    ['collector_new', UserPlus, t('Nouveau collecteur'), t('Inscrit avec la plaque de son camion, il attend la validation du superviseur')],
    ['supervisor', Building2, t('Superviseur'), t('Prévoir, planifier et suivre la collecte')],
  ] as const
  useTitle('Qatra')
  return (
    <main className="start">
      <div className="start-top">
        <header className="row between">
          <Logo />
          <LanguageSwitch />
        </header>
        <h1>{t('Chaque litre d’huile usagée, de l’atelier au centre de réception')}</h1>
      </div>
      <div className="start-body">
        <div className="start-doors plate">
          <Link className="btn primary" to="/m/sign-in">
            {t('Atelier ou collecteur')}
          </Link>
          <Link className="btn secondary" to={config?.demo ? '/demo/supervisor' : '/sign-in'}>
            {t('Administration')}
          </Link>
        </div>
        {config?.demo && (
          <section className="stack">
            <h2>{t('Essayer avec un compte de démonstration')}</h2>
            <ul className="start-roles plate">
              {roles.map(([role, Icon, name, text]) => (
                <li key={role}>
                  <Link to={`/demo/${role}`}>
                    <Icon size={28} aria-hidden />
                    <span>
                      <strong>{name}</strong>
                      <span className="muted">{text}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <p className="small muted">{t('Démonstration : données simulées')}</p>
            <ResetDemo />
          </section>
        )}
      </div>
    </main>
  )
}
