// N07 autonomous counterfactuals: genuinely distinct alternatives via objective bounds — no fabricated "best".
import type { PlanEval } from './twin.ts'
import { lexCompare } from './twin.ts'

export interface Alternative {
  id: 'baseline' | 'primary' | 'lower_cost' | 'funding'
  title: string
  plan: PlanEval
  rationale: string
  scenarioOnly: boolean
}

export function alternatives(all: PlanEval[], withF: PlanEval | null): Alternative[] {
  const sorted = [...all].sort(lexCompare)
  const primary = sorted[0]
  const baseline = all.find((p) => p.ids.length === 0)!
  const out: Alternative[] = [
    { id: 'baseline', title: 'Baseline (no action)', plan: baseline, rationale: 'Frozen expected path. Reference for attribution.', scenarioOnly: false },
    { id: 'primary', title: 'Primary diagnostic plan', plan: primary, rationale: 'Lexicographic optimum: least negative cash, then least reserve gap, then cost, then action count.', scenarioOnly: false },
  ]
  // Objective bound: cost strictly below primary AND cash never negative; then smallest gap.
  const cheaper = all
    .filter((p) => p.key !== primary.key && p.costMinor < primary.costMinor && p.path.negativeShortfall === 0)
    .sort((a, b) => a.path.reserveGap - b.path.reserveGap || a.costMinor - b.costMinor)[0]
  if (cheaper)
    out.push({ id: 'lower_cost', title: 'Lower-cost alternative', plan: cheaper, rationale: `Bound: cost < primary and cash ≥ 0. Saves EGP ${((primary.costMinor - cheaper.costMinor) / 100).toLocaleString('en-US')} but widens the reserve gap.`, scenarioOnly: false })
  if (withF) out.push({ id: 'funding', title: 'Funding scenario (F enabled)', plan: withF, rationale: 'Separately labeled scenario: requires a verified facility and permitted debt; repayment 16,000 on D75.', scenarioOnly: true })
  return out
}
