import type { Currency, FxRate, ISODate } from '../domain/types.ts'
import { toDay } from './calendar.ts'

export interface FxPath {
  rate(date: ISODate): number
  raw(date: ISODate): number
  /** dates where the rate had to be carried forward */
  assumptions: Set<ISODate>
}

/** Carry-forward FX lookup with optional multiplicative shock / override. */
export function makeFxPath(rates: FxRate[], shockPct = 0, override?: (date: ISODate, base: number) => number): FxPath {
  const sorted = [...rates].sort((a, b) => toDay(a.date) - toDay(b.date))
  const assumptions = new Set<ISODate>()
  const days = sorted.map((r) => toDay(r.date))
  const memo = new Map<ISODate, number>()
  return {
    assumptions,
    rate(date) {
      const hit = memo.get(date)
      if (hit !== undefined) return hit
      const v = this.raw(date)
      memo.set(date, v)
      return v
    },
    raw(date: ISODate) {
      const d = toDay(date)
      let base = sorted[0]?.usdEgp ?? 50
      let exact = false
      for (let i = 0; i < sorted.length; i++) {
        if (days[i] <= d) {
          base = sorted[i].usdEgp
          exact = days[i] === d
        } else break
      }
      if (!exact && sorted.length && d > days[days.length - 1]) assumptions.add(date)
      const shocked = base * (1 + shockPct / 100)
      return override ? override(date, shocked) : shocked
    },
  }
}

export function toEgp(amount: number, currency: Currency, date: ISODate, fx: FxPath): number {
  return currency === 'EGP' ? amount : Math.round(amount * fx.rate(date))
}
