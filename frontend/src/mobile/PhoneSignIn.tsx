import { useMutation } from '@tanstack/react-query'
import { useTitle } from '../lib/title'
import { useState } from 'react'
import { LanguageSwitch } from '../Start'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useSession } from '../lib/session'
import type { User } from '../lib/types'
import { Button, Field, FormError, Notice } from '../ui/kit'
import './mobile.css'

/** M-02 Language, M-03 Phone number, M-04 Code */
export function PhoneSignIn() {
  const { t } = useI18n()
  const { enter } = useSession()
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
    mutationFn: () => api<{ token: string; user: User }>('auth/verify', 'POST', { phone: sent!.phone, code }),
    onSuccess: enter,
  })
  useTitle(sent ? t('Entrez le code') : t('Votre numéro de téléphone'))
  return (
    <div className="m">
      <div className="m-top">
        <span className="title">OILFLOW AI</span>
      </div>
      <main className="m-main">
        <LanguageSwitch />
        {sent ? (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault()
              verify.mutate()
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
              <Button variant="quiet" onClick={() => setSent(null)}>
                {t('Changer de numéro')}
              </Button>
              <Button variant="quiet" busy={send.isPending} onClick={() => send.mutate()}>
                {t('Renvoyer un code')}
              </Button>
            </div>
          </form>
        ) : (
          <form
            className="stack"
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
            <p className="muted">
              {t('Collecteurs : votre compte est créé par votre employeur. Si votre numéro n’est pas reconnu, contactez l’administrateur.')}
            </p>
          </form>
        )}
      </main>
    </div>
  )
}
