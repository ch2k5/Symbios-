import { useState } from 'react'
import { ApiError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { Button, Dialog, Empty, Notice, useProblem } from '../ui/kit'
import { useDay } from './day'
import { Screen } from './MobileApp'
import type { Entry } from './outbox'

/** C-09 */
export function Unsent() {
  const { t, dateTime, litres } = useI18n()
  const { queue, sync, online, lastSync, discard } = useDay()
  const problem = useProblem()
  const [busy, setBusy] = useState(false)
  const [removing, setRemoving] = useState<Entry | null>(null)
  const text = ({ effect: e }: Entry) => {
    if (e.kind === 'collected') return t('{s} : {n} collectés', { s: e.site, n: litres(e.litres) })
    if (e.kind === 'missed') return t('{s} : collecte impossible', { s: e.site })
    if (e.kind === 'delivered') return t('Livraison de {n}', { n: litres(e.litres) })
    return e.kind === 'start' ? t('Départ de la tournée') : t('En route vers un arrêt')
  }
  return (
    <Screen title={t('Saisies non envoyées')} back>
      {!online && <Notice tone="warn">{t('Hors connexion. L’envoi reprendra tout seul.')}</Notice>}
      {lastSync && <p className="muted">{t('Dernier envoi réussi : {d}', { d: dateTime(lastSync) })}</p>}
      {queue.length ? (
        <>
          <ul className="list">
            {queue.map((e) => (
              <li key={e.id} style={{ paddingBlock: 'var(--s3)' }} className="stack-tight">
                <strong>{text(e)}</strong>
                <span className="small muted">{dateTime(e.at)}</span>
                {e.problem && (
                  <Notice tone="bad">
                    <p>{problem(new ApiError(400, e.problem.code, null, e.problem.params))}</p>
                    <p>{t('Notez cette information et prévenez le superviseur avant de la retirer.')}</p>
                    <div>
                      <Button variant="danger" onClick={() => setRemoving(e)}>
                        {t('Retirer de la liste')}
                      </Button>
                    </div>
                  </Notice>
                )}
              </li>
            ))}
          </ul>
          <Button
            variant="primary"
            className="big"
            busy={busy}
            onClick={async () => {
              setBusy(true)
              await sync()
              setBusy(false)
            }}
          >
            {t('Envoyer maintenant')}
          </Button>
        </>
      ) : (
        <Empty title={t('Tout est envoyé.')} />
      )}
      <Dialog open={Boolean(removing)} title={t('Retirer cette saisie ?')} onClose={() => setRemoving(null)}>
        <p>{removing && text(removing)}</p>
        <p>{t('Elle sera supprimée de ce téléphone et ne sera jamais envoyée.')}</p>
        <div className="row">
          <Button
            variant="danger"
            onClick={() => {
              discard(removing!.id)
              setRemoving(null)
            }}
          >
            {t('Retirer')}
          </Button>
          <Button onClick={() => setRemoving(null)}>{t('Garder')}</Button>
        </div>
      </Dialog>
    </Screen>
  )
}
