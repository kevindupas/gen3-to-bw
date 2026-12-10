export const LANGS = ['en', 'fr', 'es', 'de', 'it', 'ja'] as const
export type Lang = (typeof LANGS)[number]

/** Each language under its own name. */
export const LANG_NAMES: Record<Lang, string> = {
  en: 'English',
  fr: 'Français',
  es: 'Español',
  de: 'Deutsch',
  it: 'Italiano',
  ja: '日本語',
}

/** Regional variant from the system when there is one (en-GB, fr-CH…), for dates and numbers. */
export const localeOf = (lang: Lang) =>
  navigator.languages.find((l) => l.toLowerCase().startsWith(`${lang}-`)) ?? lang

/** Number formatter for the texts of one language. */
export const numbers = (lang: Lang) => {
  const format = new Intl.NumberFormat(localeOf(lang))
  return (n: number) => format.format(n)
}
