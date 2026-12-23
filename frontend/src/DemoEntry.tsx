import { useMutation } from '@tanstack/react-query'
import { Dices, Plus } from 'lucide-react'
import { useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { api } from './lib/api'
import { useI18n } from './lib/i18n'
import { useSession } from './lib/session'
import { useTitle } from './lib/title'
import type { User } from './lib/types'
import { BackHome, LanguageSwitch } from './Start'
import { Button, Field, FormError } from './ui/kit'
import { Logo } from './ui/Logo'

const TITLE: Record<string, string> = {
  collector: 'Espace collecteur',
  collector2: 'Espace collecteur',
  collector_new: 'Inscription collecteur',
  supervisor: 'Espace administration',
}
const ID: Record<string, string | undefined> = { collector: 'collecteur1', collector2: 'collecteur2', collector_new: 'nouveau-collecteur', supervisor: 'superviseur' }

/** Demo mode only. The sign-in form is for show: nothing typed is checked, sent or kept. */
export function DemoEntry() {
  const { t } = useI18n()
  const { role = '' } = useParams()
  const { enter } = useSession()
  const account = ID[role]
  const [id, setId] = useState(account ?? '')
  const [password, setPassword] = useState('demo')
  const go = useMutation({
    mutationFn: (as: string) => api<{ token: string; user: User }>('auth/demo', 'POST', { role: as }),
    onSuccess: enter,
  })
  const title = account ? t(TITLE[role]) : t('Votre atelier')
  useTitle(title)
  if (!account && role !== 'owner') return <Navigate to="/" replace />
  const ways = [
    ['owner_new', Plus, t('Créer un nouvel atelier'), t('Remplir la fiche : nom, adresse et horaires')],
    ['owner_random', Dices, t('Entrer dans un atelier existant'), t('Choisi au hasard, avec son stock et son historique')],
  ] as const
  return (
    <main className="start gate">
      <div className="start-top">
        <div className="row between">
          <Logo />
          <LanguageSwitch />
        </div>
      </div>
      <div className="start-body">
        {account ? (
          <form
            className="stack plate"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault()
              go.mutate(role)
            }}
          >
            <h1>{title}</h1>
            <Field label={t('Identifiant')} autoComplete="off" dir="ltr" required value={id} onChange={(e) => setId(e.target.value)} />
            <Field label={t('Mot de passe')} type="password" autoComplete="new-password" dir="ltr" required value={password} onChange={(e) => setPassword(e.target.value)} />
            <p className="small muted">{t('Démonstration : tous les identifiants sont acceptés.')}</p>
            <FormError error={go.error} />
            <Button type="submit" variant="primary" className="big" busy={go.isPending}>
              {t('Se connecter')}
            </Button>
          </form>
        ) : (
          <section className="stack plate">
            <h1>{title}</h1>
            <ul className="start-roles">
              {ways.map(([as, Icon, name, text]) => (
                <li key={as}>
                  <button type="button" disabled={go.isPending} onClick={() => go.mutate(as)}>
                    <Icon size={28} aria-hidden />
                    <span>
                      <strong>{name}</strong>
                      <span className="muted">{text}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <FormError error={go.error} />
          </section>
        )}
        <BackHome />
      </div>
    </main>
  )
}
