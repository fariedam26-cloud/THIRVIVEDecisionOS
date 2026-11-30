// Daily cash path (Cash Now, 13 weeks, daily underlying model). C(t) = C(t−1) + F(t) + Σ a(i,t)·x(i)
import { dayToDate, weekOfDay } from './money.ts'
import type { CashEvent, CashPath, CashState, DayRow, EconomicEvent, Intervention, Minor, WeekRow } from './types.ts'

export interface Settlement {
  id: string
  economicEventId: string
  day: number
  amountMinor: Minor
  evidenceRecordId: string
}

/** Base cash events: one per economic event, at its scheduled date. */
export function baseCashEvents(events: EconomicEvent[], settlements: Settlement[] = []): CashEvent[] {
  const out: CashEvent[] = []
  for (const e of events) {
    const settled = settlements.filter((s) => s.economicEventId === e.id).reduce((s, x) => s + x.amountMinor, 0)
    const remaining = e.amountMinor - settled
    if (remaining !== 0) out.push({ id: `CE-${e.id}`, economicEventId: e.id, day: e.scheduledDay, amountMinor: remaining, state: e.state, origin: 'base', label: e.counterparty })
  }
  for (const s of settlements) out.push({ id: `CE-${s.id}`, economicEventId: s.economicEventId, day: s.day, amountMinor: s.amountMinor, state: 'actual', origin: 'settlement', label: `Settled ${s.economicEventId}` })
  return out
}

/**
 * Complete dated effect of an intervention, including the reversal of the original entry,
 * reinsertion at the new date, later fees and repayments. Never a duplicate receipt.
 */
export function interventionEffects(iv: Intervention, events: EconomicEvent[], state: CashState, settlements: Settlement[] = []): CashEvent[] {
  const out: CashEvent[] = []
  if (iv.originalEventId) {
    const e = events.find((x) => x.id === iv.originalEventId)
    if (!e) return out
    const settled = settlements.filter((s) => s.economicEventId === e.id).reduce((s, x) => s + x.amountMinor, 0)
    const moving = e.amountMinor - settled
    if (moving !== 0) {
      out.push({ id: `${iv.id}-REV`, economicEventId: e.id, day: e.scheduledDay, amountMinor: -moving, state, origin: 'reversal', interventionId: iv.id, label: `Reverse ${e.id} @D${e.scheduledDay}` })
      out.push({ id: `${iv.id}-NEW`, economicEventId: e.id, day: iv.newDay, amountMinor: moving, state, origin: 'reinsert', interventionId: iv.id, label: `${e.id} moved to D${iv.newDay}` })
    }
    if (iv.costMinor && iv.costDay) out.push({ id: `${iv.id}-FEE`, economicEventId: null, day: iv.costDay, amountMinor: -iv.costMinor, state, origin: 'cost', interventionId: iv.id, label: `${iv.id} cost` })
  } else {
    out.push({ id: `${iv.id}-DRAW`, economicEventId: null, day: iv.newDay, amountMinor: iv.drawMinor, state, origin: 'draw', interventionId: iv.id, label: 'Facility draw (financing, not revenue)' })
    if (iv.repaymentDay) out.push({ id: `${iv.id}-REPAY`, economicEventId: null, day: iv.repaymentDay, amountMinor: -iv.repaymentMinor, state, origin: 'repayment', interventionId: iv.id, label: 'Facility repayment incl. cost' })
  }
  return out
}

export function computePath(opening: Minor, reserve: Minor, startDate: string, horizon: number, cashEvents: CashEvent[]): CashPath {
  const days: DayRow[] = []
  let bal = opening
  let low = Infinity
  let lowDay = 1
  let firstBreachDay: number | null = null
  let firstNegativeDay: number | null = null
  const byDay = new Map<number, CashEvent[]>()
  for (const ce of cashEvents) {
    if (ce.day < 1 || ce.day > horizon) continue
    const a = byDay.get(ce.day) ?? []
    a.push(ce)
    byDay.set(ce.day, a)
  }
  for (let d = 1; d <= horizon; d++) {
    const evs = byDay.get(d) ?? []
    const inflow = evs.filter((e) => e.amountMinor > 0).reduce((s, e) => s + e.amountMinor, 0)
    const outflow = evs.filter((e) => e.amountMinor < 0).reduce((s, e) => s - e.amountMinor, 0)
    const openingD = bal
    // All events in a day net at end of day (fixture ordering rule).
    bal = bal + inflow - outflow
    if (bal < low) {
      low = bal
      lowDay = d
    }
    if (firstBreachDay === null && bal < reserve) firstBreachDay = d
    if (firstNegativeDay === null && bal < 0) firstNegativeDay = d
    days.push({ day: d, date: dayToDate(startDate, d), week: weekOfDay(d), opening: openingD, inflow, outflow, closing: bal, eventIds: evs.map((e) => e.id) })
  }
  const weeks: WeekRow[] = []
  for (let w = 1; w <= Math.ceil(horizon / 7); w++) {
    const ds = days.filter((r) => r.week === w)
    weeks.push({
      week: w,
      startDay: ds[0].day,
      endDay: ds[ds.length - 1].day,
      opening: ds[0].opening,
      inflow: ds.reduce((s, r) => s + r.inflow, 0),
      outflow: ds.reduce((s, r) => s + r.outflow, 0),
      closing: ds[ds.length - 1].closing,
      minClosing: Math.min(...ds.map((r) => r.closing)),
    })
  }
  return {
    opening,
    reserve,
    days,
    weeks,
    low,
    lowDay,
    firstBreachDay,
    firstNegativeDay,
    negativeShortfall: Math.max(0, -low),
    reserveGap: Math.max(0, reserve - low),
    ending: bal,
    events: cashEvents,
  }
}

/** Invariant: each economic event's cash representations net to its amount exactly once. */
export function doubleCountViolations(events: EconomicEvent[], cashEvents: CashEvent[]): string[] {
  const bad: string[] = []
  for (const e of events) {
    const net = cashEvents.filter((c) => c.economicEventId === e.id).reduce((s, c) => s + c.amountMinor, 0)
    if (net !== e.amountMinor) bad.push(`${e.id}: net ${net} ≠ ${e.amountMinor}`)
  }
  return bad
}
