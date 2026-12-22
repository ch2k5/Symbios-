import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { useI18n } from '../lib/i18n'
import { WASTE } from '../lib/labels'
import type { Stock, Waste } from '../lib/types'
import { Button, Choices, Drum, Field, FormError, Loaded, Notice, useToast } from '../ui/kit'
import { Screen } from './MobileApp'
import { useHome } from './OwnerHome'

type Entry = { id: number; waste_type: Waste; kind: 'activity' | 'level' | 'collection'; litres: number; services: number | null; at: string }
type Data = { stocks: Stock[]; entries: Entry[] }
type Mode = 'services' | 'added' | 'level'

/** G-07 */
export function StockScreen() {
  const { t, litres, num, dateTime } = useI18n()
  const client = useQueryClient()
  const toast = useToast()
  const [search] = useSearchParams()
  const [waste, setWaste] = useState<Waste | null>(search.get('waste') as Waste | null)
  const [mode, setMode] = useState<Mode>(search.get('waste') === 'oily_water' ? 'added' : 'services')
  const [value, setValue] = useState('')
  const stock = useQuery({ queryKey: ['owner', 'stock'], queryFn: () => api<Data>('owner/stock') })
  const home = useHome()
  const done = (d: Data, message: string) => {
    client.setQueryData(['owner', 'stock'], d)
    client.invalidateQueries({ queryKey: ['owner', 'home'] })
    toast(message)
  }
  const save = useMutation({
    mutationFn: (w: Waste) =>
      api<Data>('owner/stock', 'POST', {
        waste_type: w,
        kind: mode === 'level' ? 'level' : 'activity',
        [mode === 'services' ? 'services' : 'litres']: value,
      }),
    onSuccess: (d) => {
      setValue('')
      done(d, t('Stock mis à jour'))
    },
  })
  const undo = useMutation({ mutationFn: () => api<Data>('owner/stock', 'DELETE'), onSuccess: (d) => done(d, t('Dernière saisie annulée')) })
  const entryText = (e: Entry) =>
    e.kind === 'activity'
      ? e.services
        ? t('{n} vidanges, {l} ajoutés', { n: num(e.services), l: litres(e.litres) })
        : t('{l} ajoutés', { l: litres(e.litres) })
      : e.kind === 'level'
        ? t('Niveau corrigé : {l}', { l: litres(e.litres) })
        : t('Collecte, reste {l}', { l: litres(e.litres) })
  return (
    <Screen title={t('Mettre à jour le stock')} back>
      <Loaded query={stock}>
        {({ stocks, entries }) => {
          const s = stocks.find((x) => x.waste_type === waste) ?? stocks[0]
          const open = home.data?.stocks.find((x) => x.waste_type === s.waste_type)?.request
          return (
            <>
              {stocks.length > 1 && (
                <Choices
                  legend={t('Quel liquide ?')}
                  options={stocks.map((x) => [x.waste_type, t(WASTE[x.waste_type])])}
                  value={s.waste_type}
                  onChange={(w) => {
                    setWaste(w)
                    if (w === 'oily_water' && mode === 'services') setMode('added')
                  }}
                />
              )}
              <div className="stock">
                <Drum share={s.share} waste={s.waste_type} width={64} height={84} />
                <div>
                  <p className="hero-figure" style={{ fontSize: 'var(--t-figure)' }}>
                    {litres(s.litres)}
                  </p>
                  <p>{t('Estimation sur {c} de capacité', { c: litres(s.capacity) })}</p>
                </div>
              </div>
              {s.share >= 0.6 && home.data && !open && (
                <Notice tone="warn">
                  <Link to={`/m/request/new?waste=${s.waste_type}`}>{t('Votre stock monte : demander une collecte')}</Link>
                </Notice>
              )}
              <form
                className="stack section"
                onSubmit={(e) => {
                  e.preventDefault()
                  save.mutate(s.waste_type)
                }}
              >
                <Choices<Mode>
                  legend={t('Que voulez-vous noter ?')}
                  options={[
                    ...(s.waste_type === 'oil' ? ([['services', t('Vidanges faites')]] as [Mode, string][]) : []),
                    ['added', t('Litres ajoutés')],
                    ['level', t('Niveau actuel')],
                  ]}
                  value={mode}
                  onChange={(m) => {
                    setMode(m)
                    save.reset()
                  }}
                />
                <Field
                  label={mode === 'services' ? t('Nombre de vidanges') : mode === 'added' ? t('Litres ajoutés') : t('Litres dans la cuve maintenant')}
                  name={mode === 'services' ? 'services' : 'litres'}
                  type="number"
                  inputMode="numeric"
                  min={mode === 'level' ? 0 : 1}
                  step={mode === 'services' ? 1 : 'any'}
                  required
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  error={save.error}
                />
                <FormError error={save.error} fields={['services', 'litres']} />
                <Button type="submit" variant="primary" className="big" busy={save.isPending}>
                  {t('Enregistrer le stock')}
                </Button>
              </form>
              <section className="section">
                <div className="row between">
                  <h2>{t('Dernières saisies')}</h2>
                  {entries[0] && entries[0].kind !== 'collection' && entries.length > 1 && (
                    <Button variant="quiet" busy={undo.isPending} onClick={() => undo.mutate()}>
                      {t('Annuler la dernière')}
                    </Button>
                  )}
                </div>
                <FormError error={undo.error} />
                <ul className="list">
                  {entries.map((e) => (
                    <li key={e.id} style={{ paddingBlock: 'var(--s3)' }}>
                      <p>{entryText(e)}</p>
                      <p className="small muted">
                        {stocks.length > 1 && `${t(WASTE[e.waste_type])}, `}
                        {dateTime(e.at)}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )
        }}
      </Loaded>
    </Screen>
  )
}
