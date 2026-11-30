import type { Currency, Dataset, ISODate, Lever, PlannedHire } from '../domain/types.ts'
import { addMonths } from './calendar.ts'

/** Levers resolved into a flat context the item builder can consume. */
export interface LeverContext {
  priceFactor: number
  dsoShift: number
  /** applies only to invoices issued after asOf (new payment terms) */
  dsoShiftNew: number
  dpoShift: number
  fxShockPct: number
  salaryIncrease: { pct: number; fromDate: ISODate } | null
  churn: Map<string, ISODate>
  hires: PlannedHire[]
  newClients: { id: string; monthlyFee: number; currency: Currency; startDate: ISODate; daysLate: number }[]
  capex: { id: string; amount: number; date: ISODate }[]
  creditLines: { id: string; amount: number; drawDate: ISODate; ratePct: number; termMonths: number }[]
  collectEarly: Map<string, { discountPct: number; date: ISODate }>
  factoring: Map<string, { advancePct: number; feePct: number; date: ISODate }>
  paused: Map<string, number>
  fxHedge: { coverPct: number; rate: number } | null
  deferBills: Map<string, number>
  headcountCut: { count: number; fromDate: ISODate } | null
}

export const LEVER_LIMITS = {
  price_change: [-30, 40],
  salary_increase: [0, 40],
  dso_shift: [-45, 60],
  dpo_shift: [-30, 45],
  fx_shock: [-30, 80],
  defer_months: [0, 12],
  hire_count: [0, 10],
} as const

export function clamp(v: number, [lo, hi]: readonly [number, number]): number {
  return Math.min(hi, Math.max(lo, v))
}

/** Returns lever ids whose parameters exceed safe bounds (they are clamped). */
export function leverWarnings(levers: Lever[]): string[] {
  const out: string[] = []
  for (const l of levers) {
    const check = (v: number, lim: readonly [number, number]) => {
      if (v < lim[0] || v > lim[1]) out.push(l.id)
    }
    if (l.kind === 'price_change') check(l.pct, LEVER_LIMITS.price_change)
    if (l.kind === 'salary_increase') check(l.pct, LEVER_LIMITS.salary_increase)
    if (l.kind === 'dso_shift') check(l.days, LEVER_LIMITS.dso_shift)
    if (l.kind === 'dpo_shift') check(l.days, LEVER_LIMITS.dpo_shift)
    if (l.kind === 'fx_shock') check(l.pct, LEVER_LIMITS.fx_shock)
  }
  return out
}

export function resolveLevers(ds: Dataset, levers: Lever[]): LeverContext {
  const ctx: LeverContext = {
    priceFactor: 1,
    dsoShift: 0,
    dsoShiftNew: 0,
    dpoShift: 0,
    fxShockPct: 0,
    salaryIncrease: null,
    churn: new Map(),
    hires: ds.plannedHires.map((h) => ({ ...h })),
    newClients: [],
    capex: [],
    creditLines: [],
    collectEarly: new Map(),
    factoring: new Map(),
    paused: new Map(),
    fxHedge: null,
    deferBills: new Map(),
    headcountCut: null,
  }
  for (const l of levers) {
    switch (l.kind) {
      case 'price_change':
        ctx.priceFactor *= 1 + clamp(l.pct, LEVER_LIMITS.price_change) / 100
        break
      case 'new_client':
        ctx.newClients.push({ id: l.id, monthlyFee: l.monthlyFee, currency: l.currency, startDate: l.startDate, daysLate: l.daysLate })
        break
      case 'churn':
        ctx.churn.set(l.clientId, l.fromDate)
        break
      case 'hire':
        for (let i = 0; i < clamp(l.count, LEVER_LIMITS.hire_count); i++) ctx.hires.push({ id: `${l.id}-${i}`, role: 'new_hire', dept: 'creative', monthlyGross: l.monthlyGross, startDate: l.startDate })
        break
      case 'defer_hire': {
        const h = ctx.hires.find((x) => x.id === l.hireId)
        if (h) h.startDate = addMonths(h.startDate, clamp(l.months, LEVER_LIMITS.defer_months))
        break
      }
      case 'salary_increase':
        ctx.salaryIncrease = { pct: clamp(l.pct, LEVER_LIMITS.salary_increase), fromDate: l.fromDate }
        break
      case 'dso_shift':
        if (l.scope === 'new') ctx.dsoShiftNew += clamp(l.days, LEVER_LIMITS.dso_shift)
        else ctx.dsoShift += clamp(l.days, LEVER_LIMITS.dso_shift)
        break
      case 'dpo_shift':
        ctx.dpoShift += clamp(l.days, LEVER_LIMITS.dpo_shift)
        break
      case 'fx_shock':
        ctx.fxShockPct += clamp(l.pct, LEVER_LIMITS.fx_shock)
        break
      case 'capex':
        ctx.capex.push({ id: l.id, amount: l.amount, date: l.date })
        break
      case 'credit_line':
        ctx.creditLines.push({ id: l.id, amount: l.amount, drawDate: l.drawDate, ratePct: l.ratePct, termMonths: l.termMonths })
        break
      case 'collect_early':
        for (const id of l.invoiceIds) ctx.collectEarly.set(id, { discountPct: l.discountPct, date: l.date })
        break
      case 'factoring':
        for (const id of l.invoiceIds) ctx.factoring.set(id, { advancePct: l.advancePct, feePct: l.feePct, date: l.date })
        break
      case 'pause_vendor':
        ctx.paused.set(l.recurringId, l.months)
        break
      case 'fx_hedge':
        ctx.fxHedge = { coverPct: l.coverPct, rate: l.rate }
        break
      case 'defer_bill':
        for (const id of l.billIds) ctx.deferBills.set(id, l.days)
        break
      case 'reduce_headcount':
        ctx.headcountCut = { count: clamp(l.count, LEVER_LIMITS.hire_count), fromDate: l.fromDate }
        break
    }
  }
  return ctx
}
