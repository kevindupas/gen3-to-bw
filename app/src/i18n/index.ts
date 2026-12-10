import { useSyncExternalStore } from 'react'
import de from './de'
import en, { type Dict } from './en'
import es from './es'
import fr from './fr'
import it from './it'
import ja from './ja'
import { LANGS, localeOf, type Lang } from './lang'

export type { Dict } from './en'
export { LANG_NAMES, LANGS, type Lang } from './lang'

/** One dictionary per language. `en` is the source of truth: a key missing elsewhere fails `tsc`. */
const DICTS: Record<Lang, Dict> = { en, fr, es, de, it, ja }

const KEY = 'gen3-to-bw.lang'

const isLang = (v: string | null): v is Lang => LANGS.includes(v as Lang)

/** Saved choice, otherwise the first system language the app knows, otherwise English. */
function initialLang(): Lang {
  const saved = localStorage.getItem(KEY)
  if (isLang(saved)) return saved
  return navigator.languages.map((l) => l.slice(0, 2).toLowerCase()).find(isLang) ?? 'en'
}

let current = initialLang()
document.documentElement.lang = current
const listeners = new Set<() => void>()

export const getLang = () => current

/** Texts in the current language, outside components (toasts shown after a long task, for example). */
export const getT = () => DICTS[current]

export function setLang(lang: Lang) {
  localStorage.setItem(KEY, lang)
  if (lang === current) return
  current = lang
  document.documentElement.lang = lang
  listeners.forEach((f) => f())
}

function subscribe(f: () => void) {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}

export const useLang = () => useSyncExternalStore(subscribe, getLang)

/** Texts in the current language. The component is rendered again when the language changes. */
export const useT = () => DICTS[useLang()]

/** Name of a game from its code (R, FRLG, B2…). */
export const gameName = (t: Dict, code: string) =>
  code in t.games ? t.games[code as keyof Dict['games']].name : code || t.common.unknownGame

/** A game's names in every language, to recognise the ones returned by the CLI. */
export const gameNames = (code: keyof Dict['games']) => LANGS.map((l) => DICTS[l].games[code].name)

export const formatNumber = (n: number) => n.toLocaleString(localeOf(current))

export const formatTime = (d: Date) =>
  d.toLocaleTimeString(localeOf(current), { hour: '2-digit', minute: '2-digit' })

export const formatDateTime = (d: Date) =>
  d.toLocaleString(localeOf(current), {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
