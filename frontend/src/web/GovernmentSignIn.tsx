import { useMutation } from '@tanstack/react-query'
import { useTitle } from '../lib/title'
import { useState } from 'react'
import { LanguageSwitch } from '../Start'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useSession } from '../lib/session'
import type { User } from '../lib/types'
import { Button, Field, FormError } from '../ui/kit'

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
    <main style={{ maxWidth: 400, margin: '8vh auto', padding: 'var(--s4)' }} className="stack">
      <div className="row between">
        <strong>OILFLOW AI</strong>
        <LanguageSwitch />
      </div>
      <h1>{t('Espace administration')}</h1>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          signIn.mutate()
        }}
      >
        <Field label={t('E-mail')} type="email" autoComplete="username" dir="ltr" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Field label={t('Mot de passe')} type="password" autoComplete="current-password" dir="ltr" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <FormError error={signIn.error} />
        <Button type="submit" variant="primary" busy={signIn.isPending}>
          {t('Se connecter')}
        </Button>
      </form>
    </main>
  )
}
