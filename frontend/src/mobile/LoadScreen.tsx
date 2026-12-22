import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { WASTE } from '../lib/labels'
import { Button, Choices, Empty, Field, FormError, Loading, Tank, useToast } from '../ui/kit'
import { useDay } from './day'
import { Screen } from './MobileApp'
import { OfflineNote } from './Today'

/** C-05 */
export function LoadScreen() {
  const { t, litres, time, num } = useI18n()
  const { day, record } = useDay()
  const toast = useToast()
  const [place, setPlace] = useState('')
  const [amount, setAmount] = useState('')
  const [part, setPart] = useState<'all' | 'part'>('all')
  const [comment, setComment] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  if (!day)
    return (
      <Screen title={t('Mon chargement')}>
        <Loading />
      </Screen>
    )
  const waste = day.load[0]?.waste_type ?? 'oil'
  const places = day.facilities.filter((f) => f.waste_types.includes(waste))
  const chosen = place || (places.length === 1 ? String(places[0].id) : '')
  const total = day.loaded
  const value = Number(amount)
  const differs = part === 'all' && amount !== '' && Math.abs(total - value) > Math.max(10, total * 0.05)

  const submit = async () => {
    setError(null)
    if (part === 'part' && value >= total) return setError(new ApiError(400, 'partial_too_much', 'litres', { value: num(total) }))
    if (differs && !comment.trim()) return setError(new ApiError(400, 'difference_comment', 'comment', { value: num(total - value) }))
    setBusy(true)
    try {
      const result = await record(
        'collector/drop-off',
        { facility: Number(chosen), litres: value, partial: part === 'part', comment },
        { kind: 'delivered', litres: value, partial: part === 'part' },
      )
      toast(result === 'sent' ? t('Livraison de {n} L enregistrée', { n: num(value) }) : t('Gardé sur ce téléphone. Sera envoyé plus tard.'))
      setAmount('')
      setComment('')
      setPart('all')
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Screen title={t('Mon chargement')}>
      <OfflineNote />
      {day.route && (
        <div className="plate">
          <Tank litres={total} capacity={day.route.vehicle.capacity} waste={waste} label={total ? t(WASTE[waste]) : t('Camion vide')} />
        </div>
      )}
      {!day.load.length ? (
        <Empty title={t('Rien à bord pour le moment.')} />
      ) : (
        <>
          <section className="stack-tight">
            <h2>{t('Collectes à bord')}</h2>
            <ul className="list">
              {day.load.map((c) => (
                <li key={c.id} className="list-link">
                  <span className="grow">
                    <strong>{c.site}</strong>
                    <span className="small muted">{time(c.event_at)}</span>
                  </span>
                  <strong className="num">{litres(c.litres)}</strong>
                  {c.id > 0 && c.litres === c.recorded && (
                    <Link className="btn quiet" to={`/m/correct/${c.id}`} aria-label={t('Corriger {s}', { s: c.site })}>
                      {t('Corriger')}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <form
            className="stack section"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <h2>{t('Enregistrer une livraison')}</h2>
            <Field label={t('Centre de réception')} name="facility" error={error}>
              {(p) => (
                <select {...p} required value={chosen} onChange={(e) => setPlace(e.target.value)}>
                  <option value="">{t('Choisir')}</option>
                  {places.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              )}
            </Field>
            <Choices
              legend={t('Quantité')}
              options={[
                ['all', t('Tout le chargement')],
                ['part', t('Une partie')],
              ]}
              value={part}
              onChange={setPart}
            />
            <div className="litres-input">
              <Field label={t('Litres livrés')} name="litres" type="number" inputMode="decimal" min={0.1} step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} error={error} help={t('À bord : {n}', { n: litres(total) })} />
            </div>
            {(differs || comment) && (
              <Field
                label={t('Pourquoi cet écart de {n} ?', { n: litres(Math.abs(total - value)) })}
                name="comment"
                maxLength={300}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                error={error}
                help={t('Le superviseur verra cet écart à vérifier.')}
              />
            )}
            <FormError error={error} fields={['facility', 'litres', 'comment']} />
            <Button type="submit" variant="primary" className="big" busy={busy}>
              {t('Enregistrer la livraison')}
            </Button>
          </form>
        </>
      )}
    </Screen>
  )
}
