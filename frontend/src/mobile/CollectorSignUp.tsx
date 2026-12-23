import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { useSession } from '../lib/session'
import { useTitle } from '../lib/title'
import type { User } from '../lib/types'
import { LanguageSwitch } from '../Start'
import { Button, Field, FormError, Notice } from '../ui/kit'
import { Logo } from '../ui/Logo'

export type Application = { first_name: string; last_name: string; licence_plate: string }

/** M-04b: a collector with their own truck applies. Sent with the sign-in code, so nothing exists until it is valid. */
export function CollectorApplication({
  busy,
  error,
  onSend,
  onBack,
}: {
  busy: boolean
  error: unknown
  onSend: (form: Application) => void
  onBack: () => void
}) {
  const { t } = useI18n()
  const [form, setForm] = useState<Application>({ first_name: '', last_name: '', licence_plate: '' })
  const set = (k: keyof Application) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))
  return (
    <form
      className="stack plate"
      onSubmit={(e) => {
        e.preventDefault()
        onSend(form)
      }}
    >
      <h1>{t('Devenir collecteur')}</h1>
      <p>{t('Vous collectez avec votre propre camion. Un superviseur vérifie votre demande avant votre première collecte.')}</p>
      <Field label={t('Prénom')} name="first_name" autoComplete="given-name" required maxLength={40} value={form.first_name} onChange={set('first_name')} error={error} />
      <Field label={t('Nom')} name="last_name" autoComplete="family-name" required maxLength={40} value={form.last_name} onChange={set('last_name')} error={error} />
      <Field
        label={t('Immatriculation du camion')}
        name="licence_plate"
        dir="ltr"
        inputMode="numeric"
        placeholder="01234 116 16"
        required
        value={form.licence_plate}
        onChange={set('licence_plate')}
        error={error}
        help={t('Numéro de série, catégorie et année, wilaya. Exemple : 01234 116 16.')}
      />
      <FormError error={error} fields={['first_name', 'last_name', 'licence_plate']} />
      <Button type="submit" variant="primary" className="big" busy={busy}>
        {t('Envoyer ma demande')}
      </Button>
      <Button variant="quiet" onClick={onBack}>
        {t('Retour')}
      </Button>
    </form>
  )
}

/** M-04c: signed in, waiting for the supervisor. Checks every 15 seconds, so acceptance opens the app by itself. */
export function PendingReview({ user }: { user: User }) {
  const { t, dateTime } = useI18n()
  const { update, leave } = useSession()
  const me = useQuery({ queryKey: ['me'], queryFn: () => api<User>('me'), refetchInterval: 15000 })
  useEffect(() => {
    if (me.data && (me.data.review !== user.review || me.data.review_reason !== user.review_reason))
      update({ review: me.data.review, review_reason: me.data.review_reason })
  }, [me.data, user.review, user.review_reason, update])
  const refused = user.review === 'rejected'
  useTitle(refused ? t('Demande refusée') : t('Demande en cours de vérification'))
  return (
    <div className="m">
      <div className="m-top">
        <Logo />
        <LanguageSwitch />
      </div>
      <main className="m-main">
        <section className="stack plate">
          <h1>{refused ? t('Demande refusée') : t('Demande en cours de vérification')}</h1>
          {refused ? (
            <Notice tone="bad">
              <p>{t('Un superviseur a refusé votre demande : {reason}', { reason: user.review_reason ?? '' })}</p>
            </Notice>
          ) : (
            <Notice>
              <p>{t('Un superviseur vérifie votre camion. Vous verrez les demandes de collecte dès qu’il aura accepté.')}</p>
            </Notice>
          )}
          <dl className="facts">
            <div>
              <dt>{t('Nom')}</dt>
              <dd>{user.name}</dd>
            </div>
            <div>
              <dt>{t('Immatriculation du camion')}</dt>
              <dd className="ltr num">{user.licence_plate}</dd>
            </div>
            {me.dataUpdatedAt > 0 && (
              <div>
                <dt>{t('Dernière vérification')}</dt>
                <dd>{dateTime(new Date(me.dataUpdatedAt).toISOString())}</dd>
              </div>
            )}
          </dl>
          {refused && <p className="muted">{t('Pour une nouvelle demande, contactez le superviseur de votre commune.')}</p>}
          <Button onClick={() => leave()}>{t('Se déconnecter')}</Button>
        </section>
      </main>
    </div>
  )
}
