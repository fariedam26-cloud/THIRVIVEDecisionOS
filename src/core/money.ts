import type { Minor } from './types.ts'

export const toMinor = (egp: number): Minor => Math.round(egp * 100)
export const toEgp = (m: Minor): number => m / 100

/** Calendar helper: D1 = start date. Pure; never uses the wall clock. */
export function dayToDate(start: string, day: number): string {
  const [y, m, d] = start.split('-').map(Number)
  const t = Date.UTC(y, m - 1, d) + (day - 1) * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}

export const weekOfDay = (day: number): number => Math.floor((day - 1) / 7) + 1
