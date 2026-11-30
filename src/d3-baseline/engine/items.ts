import type { Currency, Dataset, ISODate, Lever, VendorCategory } from '../domain/types.ts'
import { addDays, addMonths, endOfMonth, makeDate, monthKey, monthlyDates, nextWorkingDay, prevWorkingDay, toDay, ymd } from './calendar.ts'
import { makeFxPath, toEgp, type FxPath } from './fx.ts'
import { resolveLevers, type LeverContext } from './levers.ts'

export type InCat = 'receivables' | 'retainers' | 'pipeline' | 'financing'
export type OutCat = 'payroll' | 'vat' | 'social' | 'vendors' | 'rent' | 'saas' | 'capex' | 'financing' | 'fees'

export const IN_CATS: InCat[] = ['receivables', 'retainers', 'pipeline', 'financing']
export const OUT_CATS: OutCat[] = ['payroll', 'vat', 'social', 'vendors', 'rent', 'saas', 'capex', 'financing', 'fees']

export interface CashItem {
  id: string
  date: ISODate
  dir: 'in' | 'out'
  cat: InCat | OutCat
  /** EGP minor units, always positive */
  amount: number
  currency: Currency
  /** original-currency amount */
  orig: number
  ref?: string
  clientId?: string
  vendorId?: string
  labelKey: string
}

/** Optional stochastic hooks for Monte Carlo. Absent = deterministic expectation. */
export interface Sampler {
  lateness(clientId: string, mean: number, std: number): number
  pipelineWin(dealId: string, p: number): boolean
  fx?: (date: ISODate, base: number) => number
}

export interface BuildResult {
  opening: number
  items: CashItem[]
  assumptions: string[]
  ctx: LeverContext
}

const outCatFor = (c: VendorCategory): OutCat => (c === 'rent' ? 'rent' : c === 'saas' || c === 'cloud' ? 'saas' : 'vendors')

export function buildCashItems(ds: Dataset, levers: Lever[], horizonDays = 91, sampler?: Sampler): BuildResult {
  const asOf = ds.entity.asOf
  const horizonEnd = addDays(asOf, horizonDays - 1)
  const ctx = resolveLevers(ds, levers)
  const p = ds.policy
  const hedge = ctx.fxHedge
  const fx: FxPath = makeFxPath(ds.fx, ctx.fxShockPct, (date, base) => {
    const sampled = sampler?.fx ? sampler.fx(date, base) : base
    return hedge ? (hedge.coverPct / 100) * hedge.rate + (1 - hedge.coverPct / 100) * sampled : sampled
  })
  const items: CashItem[] = []
  const inHorizon = (d: ISODate) => toDay(d) >= toDay(asOf) && toDay(d) <= toDay(horizonEnd)
  const push = (it: CashItem) => {
    if (it.amount > 0 && inHorizon(it.date)) items.push(it)
  }
  // VAT ledger by month (EGP minor): output VAT minus input VAT
  const vatByMonth = new Map<string, number>()
  const addVat = (date: ISODate, v: number) => vatByMonth.set(monthKey(date), (vatByMonth.get(monthKey(date)) ?? 0) + v)

  const clientById = new Map(ds.clients.map((c) => [c.id, c]))
  const monthStartDay = toDay(makeDate(ymd(asOf)[0], ymd(asOf)[1], 1))
  const vendorById = new Map(ds.vendors.map((v) => [v.id, v]))
  const late = (clientId: string, mean: number, std: number) => (sampler ? sampler.lateness(clientId, mean, std) : mean)
  const expectedIn = (due: ISODate, lateDays: number, isNew = false) => {
    let d = addDays(due, lateDays + ctx.dsoShift + (isNew ? ctx.dsoShiftNew : 0))
    if (toDay(d) < toDay(asOf)) d = addDays(asOf, 3) // overdue: assume collection this week
    return nextWorkingDay(d)
  }

  // --- Receivables: open + scheduled invoices --------------------------------
  for (const inv of ds.invoices) {
    const client = clientById.get(inv.clientId)
    if (!client) continue
    if (toDay(inv.issueDate) >= monthStartDay) addVat(inv.issueDate, toEgp(inv.vat, inv.currency, inv.issueDate, fx))
    if (inv.status !== 'open') continue
    const gross = inv.net + inv.vat
    const base = expectedIn(inv.dueDate, late(client.id, client.avgDaysLate, client.lateStd), toDay(inv.issueDate) > toDay(asOf))
    const early = ctx.collectEarly.get(inv.id)
    const fac = ctx.factoring.get(inv.id)
    const common = { currency: inv.currency, ref: inv.id, clientId: client.id }
    if (early && toDay(early.date) < toDay(base)) {
      const amt = Math.round(gross * (1 - early.discountPct / 100))
      const d = nextWorkingDay(early.date)
      push({ ...common, id: `ar-${inv.id}`, date: d, dir: 'in', cat: 'receivables', amount: toEgp(amt, inv.currency, d, fx), orig: amt, labelKey: 'item.invoice_early' })
    } else if (fac && toDay(fac.date) < toDay(base)) {
      const d = nextWorkingDay(fac.date)
      const adv = Math.round(gross * (fac.advancePct / 100) - gross * (fac.feePct / 100))
      const rest = Math.round(gross * (1 - fac.advancePct / 100))
      push({ ...common, id: `fac-${inv.id}`, date: d, dir: 'in', cat: 'financing', amount: toEgp(adv, inv.currency, d, fx), orig: adv, labelKey: 'item.factoring_advance' })
      push({ ...common, id: `ar-${inv.id}`, date: base, dir: 'in', cat: 'receivables', amount: toEgp(rest, inv.currency, base, fx), orig: rest, labelKey: 'item.factoring_rest' })
    } else {
      push({ ...common, id: `ar-${inv.id}`, date: base, dir: 'in', cat: 'receivables', amount: toEgp(gross, inv.currency, base, fx), orig: gross, labelKey: 'item.invoice' })
    }
  }

  // --- Retainers: future monthly invoices on the 1st -------------------------
  const firstFuture = addMonths(makeDate(ymd(asOf)[0], ymd(asOf)[1], 1), 1)
  const retainerFrom = firstFuture
  const retainerTo = addDays(horizonEnd, 0)
  const genRetainer = (id: string, clientId: string, fee: number, currency: Currency, termsDays: number, mean: number, std: number, start: ISODate, end: ISODate | undefined, labelKey: string) => {
    for (const issue of monthlyDates(retainerFrom, retainerTo, 1)) {
      if (toDay(issue) < toDay(start)) continue
      if (end && toDay(issue) > toDay(end)) continue
      const churnFrom = ctx.churn.get(clientId)
      if (churnFrom && toDay(issue) >= toDay(churnFrom)) continue
      const net = Math.round(fee * ctx.priceFactor)
      const vat = currency === 'EGP' ? Math.round(net * p.vatRate) : 0
      addVat(issue, toEgp(vat, currency, issue, fx))
      const d = expectedIn(addDays(issue, termsDays), late(clientId, mean, std), true)
      push({ id: `rt-${id}-${issue}`, date: d, dir: 'in', cat: 'retainers', amount: toEgp(net + vat, currency, d, fx), orig: net + vat, currency, clientId, labelKey })
    }
  }
  for (const c of ds.clients) {
    if (c.kind !== 'retainer') continue
    genRetainer(c.id, c.id, c.monthlyFee, c.currency, c.termsDays, c.avgDaysLate, c.lateStd, c.startDate, c.endDate, 'item.retainer')
  }
  for (const nc of ctx.newClients) {
    genRetainer(nc.id, nc.id, nc.monthlyFee, nc.currency, 30, nc.daysLate, 5, nc.startDate, undefined, 'item.new_client')
  }

  // --- Pipeline ---------------------------------------------------------------
  for (const deal of ds.pipeline) {
    const won = sampler ? sampler.pipelineWin(deal.id, deal.probability) : true
    if (!won) continue
    const weight = sampler ? 1 : deal.probability
    for (let i = 0; i < deal.months; i++) {
      const issue = addMonths(deal.expectedStart, i)
      const net = Math.round(deal.monthlyValue * weight * ctx.priceFactor)
      const vat = deal.currency === 'EGP' ? Math.round(net * p.vatRate) : 0
      addVat(issue, toEgp(vat, deal.currency, issue, fx))
      const d = expectedIn(addDays(issue, 30), late(deal.id, 12, 8), true)
      push({ id: `pl-${deal.id}-${i}`, date: d, dir: 'in', cat: 'pipeline', amount: toEgp(net + vat, deal.currency, d, fx), orig: net + vat, currency: deal.currency, ref: deal.id, labelKey: 'item.pipeline' })
    }
  }

  // --- Payroll + social insurance / withholding ------------------------------
  // Headcount reduction: lowest-paid roles leave; two months' severance on the exit date.
  const cutGross = ctx.headcountCut
    ? [...ds.employees]
        .sort((x, y) => x.monthlyGross - y.monthlyGross)
        .slice(0, ctx.headcountCut.count)
        .reduce((s, e) => s + e.monthlyGross, 0)
    : 0
  const cutFrom = ctx.headcountCut?.fromDate ?? asOf
  if (cutGross) {
    const d = prevWorkingDay(cutFrom)
    push({ id: 'sev-cut', date: d, dir: 'out', cat: 'payroll', amount: cutGross * 2, orig: cutGross * 2, currency: 'EGP', labelKey: 'item.severance' })
  }
  const payrollMonths = monthlyDates(makeDate(ymd(asOf)[0], ymd(asOf)[1], 1), addMonths(horizonEnd, 1), p.payrollDay)
  for (const raw of payrollMonths) {
    const payDate = prevWorkingDay(raw)
    if (toDay(payDate) < toDay(asOf)) continue
    let gross = 0
    for (const e of ds.employees) if (toDay(e.startDate) <= toDay(payDate)) gross += e.monthlyGross
    for (const h of ctx.hires) if (toDay(h.startDate) <= toDay(payDate)) gross += h.monthlyGross
    if (cutGross && toDay(payDate) >= toDay(cutFrom)) gross -= cutGross
    if (ctx.salaryIncrease && toDay(payDate) >= toDay(ctx.salaryIncrease.fromDate)) gross = Math.round(gross * (1 + ctx.salaryIncrease.pct / 100))
    const net = Math.round(gross * (1 - p.withholdingRate))
    push({ id: `pay-${monthKey(payDate)}`, date: payDate, dir: 'out', cat: 'payroll', amount: net, orig: net, currency: 'EGP', labelKey: 'item.payroll' })
    const siDate = prevWorkingDay(makeDate(ymd(payDate)[0], ymd(payDate)[1] + 1, p.siDueDay))
    const si = Math.round(gross * p.withholdingRate + gross * p.employerSiRate)
    push({ id: `si-${monthKey(payDate)}`, date: siDate, dir: 'out', cat: 'social', amount: si, orig: si, currency: 'EGP', labelKey: 'item.social' })
  }

  // --- Bills (AP) --------------------------------------------------------------
  for (const b of ds.bills) {
    const v = vendorById.get(b.vendorId)
    if (!v) continue
    if (toDay(b.issueDate) >= monthStartDay) addVat(b.issueDate, -toEgp(b.vat, b.currency, b.issueDate, fx))
    if (b.status !== 'open') continue
    let d = addDays(b.dueDate, ctx.dpoShift + (ctx.deferBills.get(b.id) ?? 0))
    if (toDay(d) < toDay(asOf)) d = addDays(asOf, 2)
    d = prevWorkingDay(d)
    if (toDay(d) < toDay(asOf)) d = nextWorkingDay(asOf)
    const gross = b.net + b.vat
    push({ id: `ap-${b.id}`, date: d, dir: 'out', cat: outCatFor(v.category), amount: toEgp(gross, b.currency, d, fx), orig: gross, currency: b.currency, ref: b.id, vendorId: v.id, labelKey: 'item.bill' })
  }

  // --- Recurring -------------------------------------------------------------
  for (const r of ds.recurring) {
    const v = vendorById.get(r.vendorId)
    if (!v) continue
    const months = r.cadence === 'monthly' ? undefined : r.months
    const pausedMonths = ctx.paused.get(r.id) ?? 0
    const pauseUntil = addMonths(asOf, pausedMonths)
    for (const raw of monthlyDates(asOf, addDays(horizonEnd, 31), r.dayOfMonth, months)) {
      const d = prevWorkingDay(raw)
      if (pausedMonths > 0 && toDay(d) < toDay(pauseUntil)) continue
      addVat(d, -toEgp(r.vat, r.currency, d, fx))
      const gross = r.amount + r.vat
      push({
        id: `rc-${r.id}-${monthKey(d)}`,
        date: toDay(d) < toDay(asOf) ? asOf : d,
        dir: 'out',
        cat: outCatFor(v.category),
        amount: toEgp(gross, r.currency, d, fx),
        orig: gross,
        currency: r.currency,
        ref: r.id,
        vendorId: v.id,
        labelKey: r.labelKey,
      })
    }
  }

  // --- Tax obligations (explicit, closed periods) ------------------------------
  const explicitVatPeriods = new Set<string>()
  for (const t of ds.taxes) {
    if (t.kind === 'vat') explicitVatPeriods.add(t.period)
    push({ id: `tax-${t.id}`, date: prevWorkingDay(t.dueDate), dir: 'out', cat: t.kind === 'vat' ? 'vat' : 'social', amount: t.amount, orig: t.amount, currency: 'EGP', ref: t.id, labelKey: t.kind === 'vat' ? 'item.vat' : 'item.social' })
  }
  // --- VAT for open periods, due end of following month ------------------------
  for (const [period, net] of vatByMonth) {
    if (explicitVatPeriods.has(period) || net <= 0) continue
    const due = prevWorkingDay(endOfMonth(addMonths(`${period}-01`, 1)))
    push({ id: `vat-${period}`, date: due, dir: 'out', cat: 'vat', amount: Math.round(net), orig: Math.round(net), currency: 'EGP', labelKey: 'item.vat' })
  }

  // --- Capex + financing --------------------------------------------------------
  for (const c of ctx.capex) {
    const d = prevWorkingDay(c.date)
    push({ id: `cx-${c.id}`, date: d, dir: 'out', cat: 'capex', amount: c.amount, orig: c.amount, currency: 'EGP', labelKey: 'item.capex' })
  }
  for (const cl of ctx.creditLines) {
    const d = nextWorkingDay(cl.drawDate)
    push({ id: `cl-${cl.id}`, date: d, dir: 'in', cat: 'financing', amount: cl.amount, orig: cl.amount, currency: 'EGP', labelKey: 'item.credit_draw' })
    const interest = Math.round((cl.amount * cl.ratePct) / 100 / 12)
    for (let i = 1; i <= cl.termMonths; i++) {
      const id = prevWorkingDay(addMonths(d, i))
      push({ id: `cli-${cl.id}-${i}`, date: id, dir: 'out', cat: 'fees', amount: interest, orig: interest, currency: 'EGP', labelKey: 'item.interest' })
    }
    const rd = prevWorkingDay(addMonths(d, cl.termMonths))
    push({ id: `clr-${cl.id}`, date: rd, dir: 'out', cat: 'financing', amount: cl.amount, orig: cl.amount, currency: 'EGP', labelKey: 'item.credit_repay' })
  }

  const opening = ds.accounts.reduce((s, a) => s + toEgp(a.balance, a.currency, asOf, fx), 0)
  items.sort((a, b) => toDay(a.date) - toDay(b.date) || a.id.localeCompare(b.id))
  return { opening, items, assumptions: [...fx.assumptions].sort(), ctx }
}
