import type { Dataset, ISODate, Lever } from '../domain/types.ts'
import { addMonths, monthIndex, monthStarts, toDay } from './calendar.ts'
import { makeFxPath } from './fx.ts'
import { resolveLevers } from './levers.ts'

export interface MonthRow {
  index: number
  month: ISODate
  revenue: { retainers: number; projects: number; pipeline: number }
  totalRevenue: number
  costs: { payroll: number; opex: number; usdCosts: number }
  totalCosts: number
  ebitda: number
  /** P&L -> cash bridge */
  arChange: number
  apChange: number
  financing: number
  capex: number
  netCash: number
  opening: number
  closing: number
}

export interface CashAheadResult {
  months: MonthRow[]
  dso: number
  dpo: number
  /** months until cash runs out; null = beyond the 12-month horizon */
  runwayMonths: number | null
  avgBurn: number
  endingCash: number
  annualRevenue: number
  annualEbitda: number
}

/**
 * Indirect, driver-based 12-month forecast (ex-VAT). Revenue from the retainer
 * book, project schedule and weighted pipeline; costs from the headcount plan
 * and opex. Working capital: AR = revenue × DSO/30, AP = vendor cost × DPO/30.
 */
export function cashAhead(ds: Dataset, levers: Lever[] = [], openingCash?: number): CashAheadResult {
  const ctx = resolveLevers(ds, levers)
  const asOf = ds.entity.asOf
  const starts = monthStarts(asOf, 12)
  const fx = makeFxPath(ds.fx, ctx.fxShockPct)
  const rate = (d: ISODate) => {
    const m = fx.rate(d)
    return ctx.fxHedge ? (ctx.fxHedge.coverPct / 100) * ctx.fxHedge.rate + (1 - ctx.fxHedge.coverPct / 100) * m : m
  }
  const conv = (amt: number, cur: 'EGP' | 'USD', d: ISODate) => (cur === 'EGP' ? amt : amt * rate(d))
  const p = ds.policy
  const clientById = new Map(ds.clients.map((c) => [c.id, c]))

  let feeSum = 0
  let dsoW = 0
  for (const c of ds.clients) {
    const w = c.monthlyFee || 1
    feeSum += w
    dsoW += w * (c.termsDays + c.avgDaysLate)
  }
  const dsoBase = dsoW / Math.max(1, feeSum)
  const dso = Math.max(0, dsoBase + ctx.dsoShift + ctx.dsoShiftNew * 0.8)
  const dpoBase = ds.vendors.reduce((s, v) => s + v.termsDays, 0) / Math.max(1, ds.vendors.length)
  const dpo = Math.max(0, dpoBase + ctx.dpoShift)

  // Scheduled project book in the first quarter sets the run-rate for later months.
  const projectFor = (m: ISODate) => {
    const mEnd = addMonths(m, 1)
    let s = 0
    for (const inv of ds.invoices) {
      if (clientById.get(inv.clientId)?.kind !== 'project') continue
      if (toDay(inv.issueDate) >= toDay(m) && toDay(inv.issueDate) < toDay(mEnd)) s += conv(inv.net, inv.currency, inv.issueDate)
    }
    return s
  }
  const q1Projects = (projectFor(starts[0]) + projectFor(starts[1]) + projectFor(starts[2])) / 3

  const cutGross = ctx.headcountCut
    ? [...ds.employees]
        .sort((x, y) => x.monthlyGross - y.monthlyGross)
        .slice(0, ctx.headcountCut.count)
        .reduce((s, e) => s + e.monthlyGross, 0)
    : 0
  const opening = openingCash ?? ds.accounts.reduce((s, a) => s + conv(a.balance, a.currency, asOf), 0)
  const rows: MonthRow[] = []
  let running = opening
  let prevAR = 0
  let prevAP = 0

  for (let i = 0; i < 12; i++) {
    const m = starts[i]
    const mEnd = addMonths(m, 1)
    const mo = Number(m.slice(5, 7))
    const within = (d: ISODate) => toDay(d) >= toDay(m) && toDay(d) < toDay(mEnd)
    const pf = i === 0 ? 1 : ctx.priceFactor

    let retainers = 0
    for (const c of ds.clients) {
      if (c.kind !== 'retainer') continue
      if (toDay(c.startDate) > toDay(m)) continue
      if (c.endDate && toDay(c.endDate) < toDay(m)) continue
      const churn = ctx.churn.get(c.id)
      if (churn && toDay(m) >= toDay(churn)) continue
      retainers += conv(c.monthlyFee * pf, c.currency, m)
    }
    for (const nc of ctx.newClients) if (toDay(nc.startDate) <= toDay(m)) retainers += conv(nc.monthlyFee * pf, nc.currency, m)
    const scheduled = projectFor(m)
    const projects = i < 3 ? scheduled : Math.max(scheduled, q1Projects * 0.85)
    let pipeline = 0
    for (const d of ds.pipeline) {
      const k = monthIndex(d.expectedStart, m)
      if (k >= 0 && k < d.months) pipeline += conv(d.monthlyValue * d.probability * pf, d.currency, m)
    }
    const totalRevenue = retainers + projects + pipeline

    let gross = 0
    for (const e of ds.employees) if (toDay(e.startDate) < toDay(mEnd)) gross += e.monthlyGross
    for (const h of ctx.hires) if (toDay(h.startDate) < toDay(mEnd)) gross += h.monthlyGross
    if (cutGross && toDay(m) >= toDay(ctx.headcountCut!.fromDate)) gross -= cutGross
    if (ctx.salaryIncrease && toDay(m) >= toDay(ctx.salaryIncrease.fromDate)) gross *= 1 + ctx.salaryIncrease.pct / 100
    const payroll = gross * (1 + p.employerSiRate)
    let opex = 0
    let usdCosts = 0
    let prepaidTiming = 0 // accrual minus cash paid for quarterly / annual items
    for (const r of ds.recurring) {
      const paused = ctx.paused.get(r.id) ?? 0
      if (paused > 0 && i < paused) continue
      const per = r.cadence === 'monthly' ? 1 : r.cadence === 'quarterly' ? 3 : 12
      const accrual = r.amount / per
      const paid = r.cadence === 'monthly' || r.months?.includes(mo) ? r.amount : 0
      const conv1 = (x: number) => conv(x, r.currency, m)
      if (r.currency === 'USD') usdCosts += conv1(accrual)
      else opex += accrual
      prepaidTiming += conv1(accrual) - conv1(paid)
    }
    opex += projects * 0.24 // freelance + production pass-through
    const totalCosts = payroll + opex + usdCosts
    const ebitda = totalRevenue - totalCosts

    const vendorCost = opex + usdCosts
    const ar = (totalRevenue * dso) / 30
    const ap = (vendorCost * dpo) / 30
    if (i === 0) {
      prevAR = (totalRevenue * dsoBase) / 30
      prevAP = (vendorCost * dpoBase) / 30
    }
    const arChange = -(ar - prevAR)
    const apChange = ap - prevAP + prepaidTiming
    prevAR = ar
    prevAP = ap

    let financing = 0
    let capex = 0
    for (const cl of ctx.creditLines) {
      const k = monthIndex(cl.drawDate, m)
      if (k === 0) financing += cl.amount
      if (k > 0 && k <= cl.termMonths) financing -= (cl.amount * cl.ratePct) / 100 / 12
      if (k === cl.termMonths) financing -= cl.amount
    }
    for (const c of ctx.capex) if (within(c.date)) capex += c.amount
    if (cutGross && within(ctx.headcountCut!.fromDate)) financing -= cutGross * 2 // severance
    for (const [id, ce] of ctx.collectEarly) {
      const inv = ds.invoices.find((x) => x.id === id)
      if (inv && within(ce.date)) financing -= conv(inv.net * (ce.discountPct / 100), inv.currency, m)
    }
    for (const [id, f] of ctx.factoring) {
      const inv = ds.invoices.find((x) => x.id === id)
      if (inv && within(f.date)) financing -= conv(inv.net * (f.feePct / 100), inv.currency, m)
    }

    const netCash = ebitda + arChange + apChange + financing - capex
    const row: MonthRow = {
      index: i,
      month: m,
      revenue: { retainers: Math.round(retainers), projects: Math.round(projects), pipeline: Math.round(pipeline) },
      totalRevenue: Math.round(totalRevenue),
      costs: { payroll: Math.round(payroll), opex: Math.round(opex), usdCosts: Math.round(usdCosts) },
      totalCosts: Math.round(totalCosts),
      ebitda: Math.round(ebitda),
      arChange: Math.round(arChange),
      apChange: Math.round(apChange),
      financing: Math.round(financing),
      capex: Math.round(capex),
      netCash: Math.round(netCash),
      opening: Math.round(running),
      closing: Math.round(running + netCash),
    }
    running = row.closing
    rows.push(row)
  }

  const burn = rows.filter((r) => r.netCash < 0)
  const avgBurn = burn.length ? -burn.reduce((s, r) => s + r.netCash, 0) / burn.length : 0
  let runwayMonths: number | null = null
  const firstNeg = rows.findIndex((r) => r.closing < 0)
  if (firstNeg >= 0) {
    const r = rows[firstNeg]
    runwayMonths = firstNeg + Math.max(0, Math.min(1, r.opening / Math.max(1, r.opening - r.closing)))
  } else {
    const drop = (rows[0].opening - rows[11].closing) / 12
    if (drop > 0) runwayMonths = rows[0].opening / drop
  }
  return {
    months: rows,
    dso: Math.round(dso),
    dpo: Math.round(dpo),
    runwayMonths: runwayMonths === null ? null : Math.round(runwayMonths * 10) / 10,
    avgBurn: Math.round(avgBurn),
    endingCash: rows[11].closing,
    annualRevenue: rows.reduce((s, r) => s + r.totalRevenue, 0),
    annualEbitda: rows.reduce((s, r) => s + r.ebitda, 0),
  }
}
