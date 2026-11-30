import type { Dataset, ISODate, Lever } from '../domain/types.ts'
import { weekBuckets, weekIndex } from './calendar.ts'
import { buildCashItems, IN_CATS, OUT_CATS, type CashItem, type InCat, type OutCat, type Sampler } from './items.ts'

export interface CashWeek {
  index: number
  start: ISODate
  end: ISODate
  opening: number
  inflows: Record<InCat, number>
  outflows: Record<OutCat, number>
  totalIn: number
  totalOut: number
  closing: number
  breach: boolean
  items: CashItem[]
}

export interface CashNowResult {
  asOf: ISODate
  opening: number
  minCash: number
  weeks: CashWeek[]
  minClosing: number
  minWeek: number
  breachWeeks: number[]
  endingCash: number
  totalIn: number
  totalOut: number
  assumptions: string[]
}

const zeroIn = (): Record<InCat, number> => Object.fromEntries(IN_CATS.map((c) => [c, 0])) as Record<InCat, number>
const zeroOut = (): Record<OutCat, number> => Object.fromEntries(OUT_CATS.map((c) => [c, 0])) as Record<OutCat, number>

export function cashNow(ds: Dataset, levers: Lever[] = [], sampler?: Sampler, weeksCount = 13): CashNowResult {
  const asOf = ds.entity.asOf
  const built = buildCashItems(ds, levers, weeksCount * 7, sampler)
  const buckets = weekBuckets(asOf, weeksCount)
  const weeks: CashWeek[] = buckets.map((b) => ({
    ...b,
    opening: 0,
    inflows: zeroIn(),
    outflows: zeroOut(),
    totalIn: 0,
    totalOut: 0,
    closing: 0,
    breach: false,
    items: [],
  }))
  for (const it of built.items) {
    const w = weeks[weekIndex(asOf, it.date)]
    if (!w) continue
    w.items.push(it)
    if (it.dir === 'in') {
      w.inflows[it.cat as InCat] += it.amount
      w.totalIn += it.amount
    } else {
      w.outflows[it.cat as OutCat] += it.amount
      w.totalOut += it.amount
    }
  }
  let running = built.opening
  const minCash = ds.policy.minCash
  let minClosing = Infinity
  let minWeek = 0
  const breachWeeks: number[] = []
  for (const w of weeks) {
    w.opening = running
    w.closing = running + w.totalIn - w.totalOut
    w.breach = w.closing < minCash
    if (w.breach) breachWeeks.push(w.index)
    if (w.closing < minClosing) {
      minClosing = w.closing
      minWeek = w.index
    }
    running = w.closing
  }
  return {
    asOf,
    opening: built.opening,
    minCash,
    weeks,
    minClosing,
    minWeek,
    breachWeeks,
    endingCash: running,
    totalIn: weeks.reduce((s, w) => s + w.totalIn, 0),
    totalOut: weeks.reduce((s, w) => s + w.totalOut, 0),
    assumptions: built.assumptions,
  }
}

/** Compact, order-stable summary used for audit result hashes and replay. */
export function summarize(r: CashNowResult): string {
  return JSON.stringify({ o: r.opening, c: r.weeks.map((w) => w.closing), m: r.minCash })
}
