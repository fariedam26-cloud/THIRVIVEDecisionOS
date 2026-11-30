// Independent evaluator. Recomputes the dated path directly from the raw fixture JSON
// (no reuse of CORE path code) and checks every hard constraint before display or approval.
import type { Fixture } from '../types.ts'
import type { PlanEval } from '../twin.ts'

export interface VerifyCheck {
  name: string
  ok: boolean
  detail: string
}

const MANDATORY = ['mandatory_operating', 'payroll', 'tax']

export function independentPath(f: Fixture, ids: string[]) {
  const deltas = new Array(f.days + 1).fill(0)
  for (const e of f.events) deltas[e.day] += e.amount_egp
  let cost = 0
  for (const a of f.interventions.filter((x) => ids.includes(x.id))) {
    if (a.original_event_id === null) {
      deltas[a.new_day] += a.draw_egp ?? 0
      deltas[a.repayment_day ?? 0] -= a.repayment_egp ?? 0
    } else {
      const e = f.events.find((x) => x.id === a.original_event_id)!
      deltas[e.day] -= e.amount_egp
      deltas[a.new_day] += e.amount_egp
      deltas[a.cost_day ?? 0] -= a.cost_egp
    }
    cost += a.cost_egp
  }
  let bal = f.opening_cash_egp
  const path: number[] = []
  for (let d = 1; d <= f.days; d++) path.push((bal += deltas[d]))
  const low = Math.min(...path)
  return { path, low, gap: Math.max(0, f.minimum_reserve_egp - low), cost, ending: bal }
}

export function verifyPlan(f: Fixture, plan: PlanEval, claim?: { targetMet?: boolean | null }): { ok: boolean; checks: VerifyCheck[] } {
  const ind = independentPath(f, plan.ids)
  const checks: VerifyCheck[] = []
  const daysMatch = plan.path.days.every((d, i) => d.closing === Math.round(ind.path[i] * 100))
  checks.push({ name: 'All 91 dated closings recomputed', ok: daysMatch, detail: daysMatch ? '91/91 days match' : 'mismatch' })
  checks.push({ name: 'Low point', ok: plan.path.low === ind.low * 100, detail: `EGP ${ind.low.toLocaleString('en-US')}` })
  checks.push({ name: 'Reserve gap', ok: plan.path.reserveGap === ind.gap * 100, detail: `EGP ${ind.gap.toLocaleString('en-US')}` })
  checks.push({ name: 'Economic cost', ok: plan.costMinor === ind.cost * 100, detail: `EGP ${ind.cost.toLocaleString('en-US')}` })
  checks.push({ name: 'Ending cash (fees + repayments included)', ok: plan.path.ending === ind.ending * 100, detail: `EGP ${ind.ending.toLocaleString('en-US')}` })
  const movedMandatory = f.interventions.filter((a) => plan.ids.includes(a.id) && a.original_event_id && MANDATORY.includes(f.events.find((e) => e.id === a.original_event_id)!.kind))
  checks.push({ name: 'Mandatory obligations fixed (payroll, tax, operating)', ok: movedMandatory.length === 0, detail: movedMandatory.length ? movedMandatory.map((a) => a.id).join(',') : 'none moved' })
  const met = ind.low >= f.minimum_reserve_egp
  if (claim && claim.targetMet !== undefined && claim.targetMet !== null) checks.push({ name: 'Target claim honest', ok: claim.targetMet === met, detail: met ? 'reserve met' : 'reserve NOT met' })
  return { ok: checks.every((c) => c.ok), checks }
}
