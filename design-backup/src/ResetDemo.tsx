import { useMutation } from '@tanstack/react-query'
import { RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { api } from './lib/api'
import { useI18n } from './lib/i18n'
import { Button, Dialog, FormError } from './ui/kit'

/** Demo mode only: puts the simulated data back to its first state. */
export function ResetDemo({ inBar = false }: { inBar?: boolean }) {
  const { t } = useI18n()
  const [asking, setAsking] = useState(false)
  const reset = useMutation({
    mutationFn: () => api('auth/demo-reset', 'POST'),
    onSuccess: () => {
      // Everything kept on this device belongs to the old data, except the language.
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('oilflow.') && key !== 'oilflow.language') localStorage.removeItem(key)
      }
      location.assign('/')
    },
  })
  const label = t('Réinitialiser la démo')
  return (
    <>
      {inBar ? (
        <button type="button" aria-label={label} onClick={() => setAsking(true)}>
          {t('Réinitialiser')}
        </button>
      ) : (
        <div>
          <Button onClick={() => setAsking(true)}>
            <RotateCcw size={18} aria-hidden /> {label}
          </Button>
        </div>
      )}
      <Dialog open={asking} title={t('Réinitialiser la démo ?')} onClose={() => setAsking(false)}>
        <p>{t('Tout ce qui a été saisi est supprimé, y compris les ateliers ajoutés. Une nouvelle tournée est prête pour aujourd’hui.')}</p>
        <FormError error={reset.error} />
        <div className="row">
          <Button variant="danger" busy={reset.isPending || reset.isSuccess} onClick={() => reset.mutate()}>
            {label}
          </Button>
          <Button disabled={reset.isPending} onClick={() => setAsking(false)}>
            {t('Garder les données')}
          </Button>
        </div>
      </Dialog>
    </>
  )
}
