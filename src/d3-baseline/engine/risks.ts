import type { Dataset, Lever, LeverKind } from '../domain/types.ts'
import { addDays, prevWorkingDay, toDay, weekIndex } from './calendar.ts'
import { cashAhead } from './cashAhead.ts'
import { cashNow, type CashNowResult } from './cashNow.ts'

export type RiskKind = 'min_cash' | 'concentration' | 'dso_spike' | 'fx_exposure' | 'vat_crunch' | 'payroll_coverage'
export type District = 'treasury' | 'receivables' | 'payables' | 'payroll' | 'tax' | 'reserves' | 'fx' | 'pipeline'
export type Params = Record<string, string | number>

export interface Intervention {
  id: string
  kind: LeverKind
  lever: Lever
  /** direct cost in EGP minor units (discounts, fees, interest, sales cost) */
  cost: number
  /** change in 13-week minimum closing cash */
  cashEffect: number
  /** change in 12-month ending cash */
  aheadEffect: number
  timingWeek: number
  /** 0..1 degradation in service level */
  serviceImpact: number
  headcount: boolean
  params: Params
}

export interface Risk {
  id: string
  kind: RiskKind
  severity: 'watch' | 'breach'
  probability: number
  impact: number
  score: number
  week: number | null
  district: District
  params: Params
  interventions: Intervention[]
}

export const RISK_DISTRICT: Record<RiskKind, District> = {
  min_cash: 'treasury',
  concentration: 'receivables',
  dso_spike: 'receivables',
  fx_exposure: 'fx',
  vat_crunch: 'tax',
  payroll_coverage: 'payroll',
}

const round = (n: number, step: number) => Math.ceil(n / step) * step

/** Measure an intervention by re-running the engine with the lever applied. */
export function measure(ds: Dataset, base: Lever[], baseNow: CashNowResult, baseAheadEnd: number, lever: Lever) {
  const now = cashNow(ds, [...base, lever])
  const ahead = cashAhead(ds, [...base, lever])
  return { cashEffect: now.minClosing - baseNow.minClosing, aheadEffect: ahead.endingCash - baseAheadEnd, now }
}

/** Candidate interventions targeted at the lowest week. Shared by risks + optimizer. */
export function candidateInterventions(ds: Dataset, base: Lever[], baseNow: CashNowResult): Intervention[] {
  const asOf = ds.entity.asOf
  const target = baseNow.minWeek
  const targetStart = baseNow.weeks[target].start
  const before = prevWorkingDay(addDays(targetStart, -3))
  const safeBefore = toDay(before) < toDay(asOf) ? asOf : before
  const baseAheadEnd = cashAhead(ds, base).endingCash
  const out: Intervention[] = []
  const add = (lever: Lever, cost: number, serviceImpact: number, headcount: boolean, params: Params, timingWeek = target) => {
    const m = measure(ds, base, baseNow, baseAheadEnd, lever)
    out.push({ id: lever.id, kind: lever.kind, lever, cost: Math.round(cost), cashEffect: m.cashEffect, aheadEffect: m.aheadEffect, timingWeek, serviceImpact, headcount, params })
  }

  // Receivables landing after the low point, sorted by size
  const late = baseNow.weeks
    .flatMap((w) => w.items)
    .filter((it) => it.dir === 'in' && it.cat === 'receivables' && it.ref && weekIndex(asOf, it.date) > target)
    .sort((a, b) => b.amount - a.amount)
  const clientName = (id?: string) => ds.clients.find((c) => c.id === id)?.name ?? ''
  for (const it of late.slice(0, 3)) {
    add(
      { id: `iv-early-${it.ref}`, kind: 'collect_early', invoiceIds: [it.ref!], discountPct: 2, date: safeBefore },
      it.amount * 0.02,
      0.02,
      false,
      { invoice: it.ref!, client: clientName(it.clientId), amount: it.amount, pct: 2 },
      Math.max(0, target - 1),
    )
  }
  if (late[0]) {
    const it = late[0]
    add(
      { id: `iv-fac-${it.ref}`, kind: 'factoring', invoiceIds: [it.ref!], advancePct: 80, feePct: 2.5, date: safeBefore },
      it.amount * 0.025,
      0,
      false,
      { invoice: it.ref!, client: clientName(it.clientId), amount: it.amount, pct: 80 },
      Math.max(0, target - 1),
    )
  }
  for (const h of ds.plannedHires) {
    if (toDay(h.startDate) <= toDay(baseNow.weeks[baseNow.weeks.length - 1].end)) add({ id: `iv-defer-${h.id}`, kind: 'defer_hire', hireId: h.id, months: 2 }, 0, 0.08, true, { role: h.role, months: 2, amount: h.monthlyGross })
  }
  const shortfall = Math.max(0, ds.policy.minCash - baseNow.minClosing)
  const line = round(Math.max(shortfall * 1.25, 50_000_000), 25_000_000)
  add({ id: 'iv-credit', kind: 'credit_line', amount: line, drawDate: safeBefore, ratePct: 24, termMonths: 3 }, (line * 0.24 * 3) / 12 + line * 0.005, 0, false, { amount: line, rate: 24, months: 3 })
  const dueInTarget = baseNow.weeks[target].items.filter((it) => it.dir === 'out' && it.ref?.startsWith('B-'))
  if (dueInTarget.length) {
    const total = dueInTarget.reduce((s, x) => s + x.amount, 0)
    add({ id: 'iv-deferbill', kind: 'defer_bill', billIds: dueInTarget.map((x) => x.ref!), days: 14 }, total * 0.01, 0.06, false, { count: dueInTarget.length, amount: total, days: 14 })
  }
  const pausable = ds.recurring.map((r) => ({ r, v: ds.vendors.find((v) => v.id === r.vendorId)! })).filter((x) => x.v && x.v.serviceCriticality <= 0.4)
  for (const { r, v } of pausable) add({ id: `iv-pause-${r.id}`, kind: 'pause_vendor', recurringId: r.id, months: 2 }, 0, v.serviceCriticality * 0.15, false, { vendor: v.name, months: 2 })
  add({ id: 'iv-dso', kind: 'dso_shift', days: -7, scope: 'new' }, 6_000_000, 0.04, false, { days: 7 })
  add({ id: 'iv-layoff', kind: 'reduce_headcount', count: 2, fromDate: addDays(asOf, 14) }, 0, 0.18, true, { count: 2 })
  return out
}

export interface RiskOptions {
  levers?: Lever[]
}

export function detectRisks(ds: Dataset, levers: Lever[] = [], now = cashNow(ds, levers)): Risk[] {
  const risks: Risk[] = []
  const p = ds.policy
  const ahead = cashAhead(ds, levers)
  let cands: Intervention[] | null = null
  const getCands = () => (cands ??= candidateInterventions(ds, levers, now))
  const pick = (kinds: LeverKind[], n = 4) =>
    getCands()
      .filter((c) => kinds.includes(c.kind))
      .sort((a, b) => b.cashEffect - b.cost - (a.cashEffect - a.cost))
      .slice(0, n)

  // 1. Minimum cash buffer
  const lowWeek = now.weeks[now.minWeek]
  const headroom = now.minClosing - p.minCash
  if (headroom < 0 || headroom < p.minCash * 0.15) {
    const breach = headroom < 0
    const shortfall = Math.max(0, -headroom)
    const probability = breach ? Math.min(0.95, 0.6 + shortfall / p.minCash) : 0.35
    const impact = breach ? shortfall : p.minCash * 0.15 - headroom
    risks.push({
      id: 'risk-min-cash',
      kind: 'min_cash',
      severity: breach ? 'breach' : 'watch',
      probability,
      impact,
      score: probability * impact,
      week: now.minWeek,
      district: 'treasury',
      params: { week: now.minWeek + 1, shortfall, closing: now.minClosing, min: p.minCash, start: lowWeek.start },
      interventions: pick(['collect_early', 'defer_hire', 'credit_line', 'factoring', 'defer_bill']),
    })
  }

  // 2. Client concentration over contracted 12-month revenue (retainer book + scheduled projects)
  const contracted = new Map<string, number>()
  const fx0 = ds.fx[0]?.usdEgp ?? 48
  for (const c of ds.clients) if (c.kind === 'retainer') contracted.set(c.id, (c.currency === 'USD' ? c.monthlyFee * fx0 : c.monthlyFee) * 12)
  for (const inv of ds.invoices) {
    const c = ds.clients.find((x) => x.id === inv.clientId)
    if (c?.kind === 'project' && toDay(inv.issueDate) >= toDay(addDays(ds.entity.asOf, -90))) contracted.set(c.id, (contracted.get(c.id) ?? 0) + inv.net * 2)
  }
  const total = [...contracted.values()].reduce((s, v) => s + v, 0)
  const top = [...contracted].sort((a, b) => b[1] - a[1])[0]
  if (top && total > 0 && top[1] / total > p.concentrationLimit) {
    const share = top[1] / total
    const client = ds.clients.find((c) => c.id === top[0])!
    const impact = ds.clients.find((c) => c.id === top[0])!.monthlyFee * 3
    const probability = 0.18
    const churnNow = cashNow(ds, [...levers, { id: 'probe-churn', kind: 'churn', clientId: client.id, fromDate: addDays(ds.entity.asOf, 18) }])
    const winLever: Lever = { id: 'iv-newclient', kind: 'new_client', monthlyFee: Math.round(client.monthlyFee * 0.35), currency: 'EGP', startDate: addDays(ds.entity.asOf, 49), daysLate: 12 }
    const m = measure(ds, levers, now, ahead.endingCash, winLever)
    risks.push({
      id: 'risk-concentration',
      kind: 'concentration',
      severity: share > 0.35 ? 'breach' : 'watch',
      probability,
      impact,
      score: probability * impact,
      week: null,
      district: 'receivables',
      params: { client: client.name, clientAr: client.nameAr, share: Math.round(share * 1000) / 10, limit: p.concentrationLimit * 100, churnMin: churnNow.minClosing },
      interventions: [
        {
          id: winLever.id,
          kind: 'new_client',
          lever: winLever,
          cost: 6_000_000,
          cashEffect: m.cashEffect,
          aheadEffect: m.aheadEffect,
          timingWeek: 7,
          serviceImpact: 0,
          headcount: false,
          params: { amount: winLever.kind === 'new_client' ? winLever.monthlyFee : 0 },
        },
        ...pick(['dso_shift'], 1),
      ],
    })
  }

  // 3. DSO above terms
  const overdue = ds.invoices.filter((inv) => inv.status === 'open' && toDay(inv.dueDate) < toDay(ds.entity.asOf))
  const overdueAmt = overdue.reduce((s, x) => s + (x.currency === 'USD' ? (x.net + x.vat) * 48 : x.net + x.vat), 0)
  if (ahead.dso > 50 || overdue.length >= 3) {
    const probability = 0.55
    const impact = Math.round(overdueAmt * 0.25)
    risks.push({
      id: 'risk-dso',
      kind: 'dso_spike',
      severity: ahead.dso > 60 ? 'breach' : 'watch',
      probability,
      impact,
      score: probability * impact,
      week: null,
      district: 'receivables',
      params: { dso: ahead.dso, target: 45, overdue: overdue.length, amount: overdueAmt },
      interventions: pick(['dso_shift', 'collect_early', 'factoring'], 3),
    })
  }

  // 4. FX exposure: USD costs vs USD revenue over the horizon
  let usdIn = 0
  let usdOut = 0
  for (const w of now.weeks)
    for (const it of w.items)
      if (it.currency === 'USD') {
        if (it.dir === 'in') usdIn += it.orig
        else usdOut += it.orig
      }
  {
    const shock = cashNow(ds, [...levers, { id: 'probe-fx', kind: 'fx_shock', pct: -10 }])
    const impact = Math.max(0, now.endingCash - shock.endingCash)
    const probability = 0.3
    const hedge: Lever = { id: 'iv-hedge', kind: 'fx_hedge', coverPct: 50, rate: ds.fx[0]?.usdEgp ?? 48 }
    const m = measure(ds, levers, now, ahead.endingCash, hedge)
    risks.push({
      id: 'risk-fx',
      kind: 'fx_exposure',
      severity: 'watch',
      probability,
      impact,
      score: probability * impact,
      week: null,
      district: 'fx',
      params: { usdIn: usdIn, usdOut: usdOut, net: usdIn - usdOut, impact },
      interventions: [{ id: hedge.id, kind: 'fx_hedge', lever: hedge, cost: Math.round(usdIn * 48 * 0.5 * 0.012), cashEffect: m.cashEffect, aheadEffect: m.aheadEffect, timingWeek: 0, serviceImpact: 0, headcount: false, params: { pct: 50 } }],
    })
  }

  // 5. VAT crunch: VAT due in a week that also carries payroll
  const crunch = now.weeks.find((w) => w.outflows.vat > 0 && w.outflows.payroll > 0)
  if (crunch) {
    const share = (crunch.outflows.vat + crunch.outflows.payroll) / Math.max(1, crunch.opening)
    const probability = 0.9
    const impact = crunch.outflows.vat
    risks.push({
      id: 'risk-vat',
      kind: 'vat_crunch',
      severity: crunch.breach ? 'breach' : 'watch',
      probability,
      impact,
      score: probability * impact * 0.6,
      week: crunch.index,
      district: 'tax',
      params: { week: crunch.index + 1, vat: crunch.outflows.vat, payroll: crunch.outflows.payroll, share: Math.round(share * 100) },
      interventions: pick(['collect_early', 'factoring', 'credit_line'], 3),
    })
  }

  // 6. Payroll coverage: cash available for payroll vs payroll
  let worst: { week: number; ratio: number; payroll: number } | null = null
  for (const w of now.weeks) {
    if (!w.outflows.payroll) continue
    const avail = w.opening + w.totalIn - (w.totalOut - w.outflows.payroll)
    const ratio = avail / w.outflows.payroll
    if (!worst || ratio < worst.ratio) worst = { week: w.index, ratio, payroll: w.outflows.payroll }
  }
  if (worst && worst.ratio < p.payrollCoverageTarget) {
    const probability = 0.7
    const impact = Math.round((p.payrollCoverageTarget - worst.ratio) * worst.payroll)
    risks.push({
      id: 'risk-payroll',
      kind: 'payroll_coverage',
      severity: worst.ratio < 1.1 ? 'breach' : 'watch',
      probability,
      impact,
      score: probability * impact,
      week: worst.week,
      district: 'payroll',
      params: { week: worst.week + 1, ratio: Math.round(worst.ratio * 100) / 100, target: p.payrollCoverageTarget },
      interventions: pick(['defer_hire', 'collect_early', 'credit_line'], 3),
    })
  }

  return risks.sort((a, b) => b.score - a.score)
}
