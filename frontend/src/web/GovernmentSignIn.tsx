import { useMutation } from '@tanstack/react-query'
import { useTitle } from '../lib/title'
import { useState } from 'react'
import { BackHome, LanguageSwitch } from '../Start'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useSession } from '../lib/session'
import type { User } from '../lib/types'
import { Button, Field, FormError } from '../ui/kit'
import { Logo } from '../ui/Logo'

/** W-01 */
export function GovernmentSignIn() {
  const { t } = useI18n()
  const { enter } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const signIn = useMutation({
    mutationFn: () => api<{ token: string; user: User }>('auth/sign-in', 'POST', { email, password }),
    onSuccess: enter,
  })
  useTitle(t('Espace administration'))
  return (
    <main className="start gate">
      <div className="start-top">
        <div className="row between">
          <Logo />
          <LanguageSwitch />
        </div>
      </div>
      <div className="start-body">
        <form
          className="stack plate"
          onSubmit={(e) => {
            e.preventDefault()
            signIn.mutate()
          }}
        >
          <h1>{t('Espace administration')}</h1>
          <Field label={t('E-mail')} type="email" autoComplete="username" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Field label={t('Mot de passe')} type="password" autoComplete="current-password" dir="ltr" required value={password} onChange={(e) => setPassword(e.target.value)} />
          <FormError error={signIn.error} />
          <Button type="submit" variant="primary" busy={signIn.isPending}>
            {t('Se connecter')}
          </Button>
          <BackHome />
        </form>
      </div>
    </main>
  )
}
