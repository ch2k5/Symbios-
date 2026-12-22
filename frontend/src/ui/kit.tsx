import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Circle,
  CircleHelp,
  Clock,
  Droplets,
  Info,
  Minus,
  Truck,
  WifiOff,
  X,
} from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
} from 'react'
import { ApiError, OfflineError } from '../lib/api'
import { useI18n } from '../lib/i18n'
import * as L from '../lib/labels'
import type { Quality, Readiness, Waste } from '../lib/types'

type Variant = 'primary' | 'secondary' | 'quiet' | 'danger'

export function Button({
  variant = 'secondary',
  busy,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  const { t } = useI18n()
  return (
    <button type="button" {...rest} className={`btn ${variant} ${rest.className ?? ''}`} disabled={rest.disabled || busy}>
      {busy ? t('Un instant…') : children}
    </button>
  )
}

/** Text for an error, in words that say what to do. */
export function useProblem() {
  const { t } = useI18n()
  return useCallback(
    (error: unknown) => {
      if (error instanceof OfflineError) return t('Pas de connexion au serveur. Vos informations sont conservées : réessayez.')
      if (error instanceof ApiError)
        return t(L.PROBLEM[error.code] ?? L.PROBLEM.unknown, error.params as Record<string, string | number>)
      return t(L.PROBLEM.unknown)
    },
    [t],
  )
}
export const errorField = (error: unknown) => (error instanceof ApiError ? error.field : null)

/** An error that belongs to no field on the page. */
export function FormError({ error, fields = [] }: { error: unknown; fields?: string[] }) {
  const problem = useProblem()
  if (!error || fields.includes(errorField(error) ?? '')) return null
  return (
    <Notice tone="bad" live>
      {problem(error)}
    </Notice>
  )
}

export function Field({
  label,
  help,
  error,
  name,
  unit,
  children,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'children'> & {
  label: string
  help?: ReactNode
  error?: unknown
  unit?: string
  children?: (props: { id: string; 'aria-invalid': boolean; 'aria-describedby': string }) => ReactNode
}) {
  const id = useId()
  const problem = useProblem()
  const bad = Boolean(error) && (typeof error === 'string' || (name !== undefined && errorField(error) === name))
  const props = { id, 'aria-invalid': bad, 'aria-describedby': `${id}-note` }
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {unit && <span className="muted"> ({unit})</span>}
      </label>
      {children ? children(props) : <input {...props} {...rest} name={name} />}
      <div id={`${id}-note`} className="small">
        {bad && (
          <p className="error" role="alert">
            {typeof error === 'string' ? error : problem(error)}
          </p>
        )}
        {help && <div className="muted">{help}</div>}
      </div>
    </div>
  )
}

export function Choices<T extends string>({
  legend,
  options,
  value,
  onChange,
  multiple,
  error,
}: {
  legend: string
  options: [T, ReactNode][]
  value: T | T[] | null
  onChange: (value: T) => void
  multiple?: boolean
  error?: string | null
}) {
  const name = useId()
  return (
    <fieldset>
      <legend className="legend">{legend}</legend>
      <div className="choices">
        {options.map(([key, label]) => (
          <label className="choice" key={key}>
            <input
              type={multiple ? 'checkbox' : 'radio'}
              name={name}
              checked={Array.isArray(value) ? value.includes(key) : value === key}
              onChange={() => onChange(key)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}

export function Notice({
  tone = 'info',
  live,
  children,
}: {
  tone?: 'info' | 'warn' | 'bad' | 'good'
  live?: boolean
  children: ReactNode
}) {
  const Icon = { info: Info, warn: AlertTriangle, bad: AlertTriangle, good: CheckCircle2 }[tone]
  return (
    <div className={`notice ${tone}`} role={live ? 'alert' : undefined}>
      <Icon size={20} aria-hidden />
      <div className="stack-tight">{children}</div>
    </div>
  )
}

export function Loading() {
  const { t } = useI18n()
  return (
    <p className="loading" role="status">
      {t('Chargement…')}
    </p>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <p>{title}</p>
      {children}
    </div>
  )
}

/** Loading, error and data for one query. Data already loaded stays visible after a failed refresh. */
export function Loaded<T>({
  query,
  children,
}: {
  query: { data: T | undefined; error: unknown; refetch: () => unknown; isFetching: boolean }
  children: (data: T) => ReactNode
}) {
  const { t } = useI18n()
  const problem = useProblem()
  const failed = Boolean(query.error)
  return (
    <>
      {failed && (
        <Notice tone="bad" live>
          <p>{problem(query.error)}</p>
          <div>
            <Button onClick={() => query.refetch()} busy={query.isFetching}>
              {t('Réessayer')}
            </Button>
          </div>
        </Notice>
      )}
      {query.data !== undefined ? children(query.data) : !failed && <Loading />}
    </>
  )
}

export function Dialog({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  const { t } = useI18n()
  useEffect(() => {
    if (open && !ref.current?.open) ref.current?.showModal()
    if (!open) ref.current?.close()
  }, [open])
  return (
    <dialog ref={ref} aria-labelledby={id} onClose={onClose}>
      {open && (
        <div className="stack">
          <div className="row between" style={{ flexWrap: 'nowrap' }}>
            <h2 id={id}>{title}</h2>
            <Button variant="quiet" aria-label={t('Fermer la fenêtre')} onClick={onClose}>
              <X size={20} aria-hidden />
            </Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  )
}

const ToastContext = createContext<(message: string) => void>(() => {})
export const useToast = () => useContext(ToastContext)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  const timer = useRef(0)
  const show = useCallback((text: string) => {
    clearTimeout(timer.current)
    setMessage(text)
    timer.current = window.setTimeout(() => setMessage(''), 4000)
  }, [])
  return (
    <ToastContext value={show}>
      {children}
      <div className="toast" role="status">
        {message}
      </div>
    </ToastContext>
  )
}

/* ---- Status labels ---- */

type Tone = 'urgent' | 'active' | 'check' | 'done' | ''
const ICONS: Record<string, [typeof Check, Tone]> = {
  urgent: [AlertTriangle, 'urgent'],
  ready: [CheckCircle2, 'active'],
  soon: [Clock, 'check'],
  not_ready: [Circle, ''],
  submitted: [Clock, 'check'],
  awaiting: [Clock, 'check'],
  planned: [CheckCircle2, 'active'],
  published: [CheckCircle2, 'active'],
  in_progress: [Truck, 'active'],
  on_the_way: [Truck, 'active'],
  collected: [Check, 'done'],
  completed: [Check, 'done'],
  confirmed: [Check, 'done'],
  resolved: [Check, 'done'],
  verified: [Check, 'done'],
  disputed: [CircleHelp, 'check'],
  missed: [X, ''],
  not_collected: [X, ''],
  rejected: [X, 'urgent'],
  likely_good: [Check, 'done'],
  to_check: [CircleHelp, 'check'],
  likely_mixed: [Droplets, 'check'],
  offline: [WifiOff, 'check'],
}

export function Status({ code, words }: { code: string; words: Record<string, string> }) {
  const { t } = useI18n()
  const [Icon, tone] = ICONS[code] ?? [Minus, '']
  return (
    <span className={`status ${tone}`}>
      <Icon size={16} aria-hidden />
      {t(words[code] ?? code)}
    </span>
  )
}

export function QualityNote({ quality, waste }: { quality: Quality; waste: Waste }) {
  const { t } = useI18n()
  if (waste === 'oily_water') return <p className="muted">{t('L’eau huileuse n’est pas classée avec l’huile.')}</p>
  if (!quality) return null
  return (
    <div className="stack-tight">
      <Status code={quality.level} words={L.QUALITY} />
      <p className="small muted">
        {quality.reasons.map((r) => t(L.QUALITY_REASON[r] ?? r)).join(', ')}
        {'. '}
        {t('Estimation par règles, pas une analyse de laboratoire.')}
      </p>
    </div>
  )
}

/* ---- The gauge ---- */

const percent = (share: number) => `${Math.min(100, Math.max(0, share * 100))}%`

/** Drum with quarter marks. The dashed edge means the level is an estimate. */
export function Drum({ share, waste, width = 96, height = 132, entered }: { share: number; waste: Waste; width?: number; height?: number; entered?: boolean }) {
  return (
    <div
      aria-hidden
      className={`drum ${entered ? '' : 'estimated'} ${waste === 'oily_water' ? 'water' : ''}`}
      style={{ '--w': `${width}px`, '--h': `${height}px` } as React.CSSProperties}
    >
      <div className="fill" style={{ height: percent(share) }} />
      {[25, 50, 75].map((p) => (
        <span key={p} className={`tick ${p === 50 ? 'half' : ''}`} style={{ bottom: `${p}%` }} />
      ))}
    </div>
  )
}

export function MiniDrum({ share, waste }: { share: number; waste: Waste }) {
  return (
    <span aria-hidden className={`mini ${waste === 'oily_water' ? 'water' : ''}`}>
      <span className="fill" style={{ height: percent(share) }} />
    </span>
  )
}

/** Truck tank. The text says the same as the picture. */
export function Tank({ litres, capacity, waste, label }: { litres: number; capacity: number; waste: Waste; label: string }) {
  const { litres: L_, t } = useI18n()
  const over = litres > capacity
  return (
    <div className="stack-tight">
      <div className="row between">
        <span>{label}</span>
        <strong className="num">{t('{a} sur {b}', { a: L_(litres), b: L_(capacity) })}</strong>
      </div>
      <div aria-hidden className={`tank ${waste === 'oily_water' ? 'water' : ''} ${over ? 'over' : ''}`}>
        <div className="fill" style={{ width: percent(litres / capacity) }} />
      </div>
    </div>
  )
}

export const readinessOrder: Record<Readiness, number> = { urgent: 0, ready: 1, soon: 2, not_ready: 3 }
