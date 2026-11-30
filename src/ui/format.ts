import type { Lang } from '../i18n'

const nf = (lang: Lang) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', { maximumFractionDigits: 0 })

/** Exact EGP from minor units. */
export function egp(minor: number, lang: Lang = 'en'): string {
  const v = nf(lang).format(Math.abs(minor / 100))
  const sign = minor < 0 ? '−' : ''
  return lang === 'ar' ? `${sign}${v} ج.م` : `${sign}EGP ${v}`
}

export function egpSigned(minor: number, lang: Lang = 'en'): string {
  return (minor > 0 ? '+' : '') + egp(minor, lang)
}

/** Compact thousands, e.g. −35K. Exact value is always available via egp(). */
export function k(minor: number): string {
  const v = minor / 100
  const s = v < 0 ? '−' : ''
  const a = Math.abs(v)
  return a >= 1000 ? `${s}${(a / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}K` : `${s}${a.toLocaleString('en-US')}`
}

export function shortDate(iso: string, lang: Lang = 'en'): string {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z'))
}
