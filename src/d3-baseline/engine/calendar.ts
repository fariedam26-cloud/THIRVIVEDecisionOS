import type { ISODate } from '../domain/types.ts'

// Pure UTC day arithmetic. Egyptian work week: Sun–Thu; Fri/Sat weekend.

const MS_DAY = 86_400_000

// Pure memo caches: date math is the hot path for Monte Carlo.
const dayCache = new Map<string, number>()
const isoCache = new Map<number, ISODate>()

export function toDay(iso: ISODate): number {
  let v = dayCache.get(iso)
  if (v === undefined) {
    const y = +iso.slice(0, 4)
    const m = +iso.slice(5, 7)
    const d = +iso.slice(8, 10)
    v = Math.floor(Date.UTC(y, m - 1, d) / MS_DAY)
    if (dayCache.size < 20000) dayCache.set(iso, v)
  }
  return v
}

export function fromDay(day: number): ISODate {
  const hit = isoCache.get(day)
  if (hit) return hit
  const iso = fromDayRaw(day)
  if (isoCache.size < 20000) isoCache.set(day, iso)
  return iso
}

function fromDayRaw(day: number): ISODate {
  const dt = new Date(day * MS_DAY)
  const y = dt.getUTCFullYear()
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0')
  const d = String(dt.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(iso: ISODate, n: number): ISODate {
  return fromDay(toDay(iso) + Math.round(n))
}

export function diffDays(a: ISODate, b: ISODate): number {
  return toDay(a) - toDay(b)
}

/** 0 = Sunday … 6 = Saturday */
export function dow(iso: ISODate): number {
  return (toDay(iso) + 4) % 7 // 1970-01-01 was a Thursday
}

export function isWeekend(iso: ISODate): boolean {
  const d = dow(iso)
  return d === 5 || d === 6
}

export function prevWorkingDay(iso: ISODate): ISODate {
  let d = iso
  while (isWeekend(d)) d = addDays(d, -1)
  return d
}

export function nextWorkingDay(iso: ISODate): ISODate {
  let d = iso
  while (isWeekend(d)) d = addDays(d, 1)
  return d
}

export function ymd(iso: ISODate): [number, number, number] {
  const [y, m, d] = iso.split('-').map(Number)
  return [y, m, d]
}

export function makeDate(y: number, m: number, d: number): ISODate {
  // normalizes month overflow
  const dt = new Date(Date.UTC(y, m - 1, 1))
  const last = new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 0)).getUTCDate()
  return fromDay(Math.floor(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), Math.min(d, last)) / MS_DAY))
}

export function addMonths(iso: ISODate, n: number): ISODate {
  const [y, m, d] = ymd(iso)
  return makeDate(y, m + n, d)
}

export function monthKey(iso: ISODate): string {
  return iso.slice(0, 7)
}

export function endOfMonth(iso: ISODate): ISODate {
  const [y, m] = ymd(iso)
  return makeDate(y, m, 31)
}

export function startOfMonth(iso: ISODate): ISODate {
  return iso.slice(0, 8) + '01'
}

export function monthIndex(from: ISODate, iso: ISODate): number {
  const [y1, m1] = ymd(from)
  const [y2, m2] = ymd(iso)
  return (y2 - y1) * 12 + (m2 - m1)
}

/** Week bucket index (0-based) relative to asOf (a Sunday). */
export function weekIndex(asOf: ISODate, iso: ISODate): number {
  return Math.floor(diffDays(iso, asOf) / 7)
}

export interface WeekBucket {
  index: number
  start: ISODate
  end: ISODate
}

export function weekBuckets(asOf: ISODate, count = 13): WeekBucket[] {
  return Array.from({ length: count }, (_, i) => ({
    index: i,
    start: addDays(asOf, i * 7),
    end: addDays(asOf, i * 7 + 6),
  }))
}

export function monthStarts(asOf: ISODate, count = 12): ISODate[] {
  const first = startOfMonth(asOf)
  return Array.from({ length: count }, (_, i) => addMonths(first, i))
}

/** Every date in [from, to] that falls on `day` of month (clamped), for months matching filter. */
export function monthlyDates(from: ISODate, to: ISODate, day: number, months?: number[]): ISODate[] {
  const out: ISODate[] = []
  let cursor = makeDate(ymd(from)[0], ymd(from)[1], day)
  const end = toDay(to)
  let guard = 0
  while (toDay(cursor) <= end && guard++ < 400) {
    const m = ymd(cursor)[1]
    if (toDay(cursor) >= toDay(from) && (!months || months.includes(m))) out.push(cursor)
    const [y, mm] = ymd(cursor)
    cursor = makeDate(y, mm + 1, day)
  }
  return out
}
