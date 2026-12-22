import { useMutation } from '@tanstack/react-query'
import { useTitle } from '../lib/title'
import { useState } from 'react'
import { BackHome, LanguageSwitch } from '../Start'
import { ApiError, api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useSession } from '../lib/session'
import type { User } from '../lib/types'
import { Button, Field, FormError, Notice } from '../ui/kit'
import './mobile.css'
import { Logo } from '../ui/Logo'

// Accounts created by seed_demo
const DEMO = [
  ['0550 00 00 00', 'Atelier'],
  ['0660 00 00 01', 'Collecteur 1'],
  ['0660 00 00 02', 'Collecteur 2'],
] as const

/** M-02 Language, M-03 Phone number, M-04 Code */
export function PhoneSignIn() {
  const { t } = useI18n()
  const { enter, config } = useSession()
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState<{ phone: string; demo_code?: string } | null>(null)
  const send = useMutation({
    mutationFn: () => api<{ phone: string; demo_code?: string }>('auth/code', 'POST', { phone }),
    onSuccess: (r) => {
      setSent(r)
      setCode('')
      verify.reset()
    },
  })
  const verify = useMutation({
    mutationFn: (create: boolean) => api<{ token: string; user: User }>('auth/verify', 'POST', { phone: sent!.phone, code, create }),
    onSuccess: enter,
  })
  const unknown = verify.error instanceof ApiError && verify.error.code === 'no_account'
  const restart = () => {
    setSent(null)
    verify.reset()
  }
  useTitle(unknown ? t('Numéro inconnu') : sent ? t('Entrez le code') : t('Votre numéro de téléphone'))
  return (
    <div className="m">
      <div className="m-top">
        <Logo />
        <LanguageSwitch />
      </div>
      <main className="m-main">
        {sent && unknown ? (
          <section className="stack plate">
            <h1>{t('Numéro inconnu')}</h1>
            <p>
              {t('Aucun compte n’utilise ce numéro :')} <span className="ltr">{sent.phone}</span>
            </p>
            <Button variant="primary" className="big" onClick={restart}>
              {t('Changer de numéro')}
            </Button>
            <Button busy={verify.isPending} onClick={() => verify.mutate(true)}>
              {t('Créer un compte atelier')}
            </Button>
          </section>
        ) : sent ? (
          <form
            className="stack plate"
            onSubmit={(e) => {
              e.preventDefault()
              verify.mutate(false)
            }}
          >
            <h1>{t('Entrez le code')}</h1>
            <p>
              {t('Numéro :')} <span className="ltr">{sent.phone}</span>
            </p>
            {sent.demo_code && (
              <Notice tone="warn">
                <p>{t('Démonstration : aucun SMS n’est envoyé.')}</p>
                <p>
                  {t('Votre code :')} <strong className="ltr num">{sent.demo_code}</strong>
                </p>
              </Notice>
            )}
            <Field
              label={t('Code à 6 chiffres')}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              dir="ltr"
              maxLength={6}
              required
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              error={verify.error}
            />
            <FormError error={verify.error} fields={['code']} />
            <FormError error={send.error} />
            <Button type="submit" variant="primary" className="big" busy={verify.isPending} disabled={code.length < 6}>
              {t('Se connecter')}
            </Button>
            <div className="row between">
              <Button variant="quiet" onClick={restart}>
                {t('Changer de numéro')}
              </Button>
              <Button variant="quiet" busy={send.isPending} onClick={() => send.mutate()}>
                {t('Renvoyer un code')}
              </Button>
            </div>
          </form>
        ) : (
          <form
            className="stack plate"
            onSubmit={(e) => {
              e.preventDefault()
              send.mutate()
            }}
          >
            <h1>{t('Votre numéro de téléphone')}</h1>
            <Field
              label={t('Mobile')}
              name="phone"
              type="tel"
              autoComplete="tel"
              dir="ltr"
              placeholder="0550 00 00 00"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={send.error}
              help={t('Il sert à vous connecter et à vous joindre pour la collecte.')}
            />
            <FormError error={send.error} fields={['phone']} />
            <Button type="submit" variant="primary" className="big" busy={send.isPending}>
              {t('Recevoir un code')}
            </Button>
            {config?.demo && (
              <div className="stack-tight">
                <p className="small">{t('Numéros de démonstration')}</p>
                <div className="row">
                  {DEMO.map(([number, name]) => (
                    <Button key={number} onClick={() => setPhone(number)}>
                      {t(name)}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <p className="muted">
              {t('Collecteurs : votre compte est créé par votre employeur. Si votre numéro n’est pas reconnu, contactez l’administrateur.')}
            </p>
          </form>
        )}
        <BackHome />
      </main>
    </div>
  )
}
