import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { ar } from './ar'

export type Language = 'fr' | 'ar'
type Params = Record<string, string | number>
type I18n = {
  lang: Language
  setLang: (l: Language) => void
  /** French text is the key. Arabic comes from ar.ts. */
  t: (text: string, params?: Params) => string
  num: (n: number, digits?: number) => string
  litres: (n: number) => string
  km: (metres: number) => string
  hours: (seconds: number) => string
  clock: (secondsAfterMidnight: number) => string
  day: (iso: string, style?: 'short' | 'long' | 'weekday') => string
  time: (iso: string) => string
  dateTime: (iso: string) => string
}

const KEY = 'oilflow.language'
const Context = createContext<I18n | null>(null)

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, change] = useState<Language>(() => (localStorage.getItem(KEY) === 'ar' ? 'ar' : 'fr'))
  const setLang = useCallback((l: Language) => {
    localStorage.setItem(KEY, l)
    change(l)
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])
  const value = useMemo(() => build(lang, setLang), [lang, setLang])
  return <Context value={value}>{children}</Context>
}

export function useI18n() {
  const value = useContext(Context)
  if (!value) throw new Error('LanguageProvider is missing')
  return value
}

function build(lang: Language, setLang: (l: Language) => void): I18n {
  // Western digits in both languages (08, section 6).
  const locale = lang === 'ar' ? 'ar-DZ-u-nu-latn' : 'fr-FR'
  const zone = { timeZone: 'Africa/Algiers' }
  const t = (text: string, params?: Params) => {
    let out = lang === 'ar' ? (ar[text] ?? text) : text
    for (const [k, v] of Object.entries(params ?? {})) out = out.replaceAll(`{${k}}`, String(v))
    // French keeps these signs on the same line as the word before them.
    return lang === 'fr' ? out.replace(/ (?=[:;?!%»])|(?<=«) /g, '\u00a0') : out
  }
  const num = (n: number, digits = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: digits }).format(n)
  // Plain dates are read at noon so that no time zone can move them to another day.
  const asDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00+01:00` : iso)
  const format = (iso: string, o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...zone, ...o }).format(asDate(iso))
  const time = (iso: string) => format(iso, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const day: I18n['day'] = (iso, style = 'short') =>
    format(
      iso,
      style === 'long'
        ? { weekday: 'long', day: 'numeric', month: 'long' }
        : style === 'weekday'
          ? { weekday: 'short', day: 'numeric' }
          : { day: 'numeric', month: 'short', year: 'numeric' },
    )
  return {
    lang,
    setLang,
    t,
    num,
    day,
    time,
    litres: (n) => `${num(n)} ${t('L')}`,
    km: (m) => `${num(m / 1000, 1)} ${t('km')}`,
    hours: (s) => {
      const minutes = Math.round(s / 60)
      return t('{h} h {m} min', { h: Math.floor(minutes / 60), m: String(minutes % 60).padStart(2, '0') })
    },
    clock: (s) => {
      const minutes = Math.round(s / 60)
      return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
    },
    dateTime: (iso) => `${day(iso)}${lang === 'ar' ? '،' : ','} ${time(iso)}`,
  }
}

/** Today in Algiers, moved by some days, as YYYY-MM-DD. */
export function isoDay(offset = 0) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(Date.now() + offset * 86400000)
}
