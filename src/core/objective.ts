// N01 state detection + N02 adaptive objective. Classified by measurable pressure, not a model guess.
import type { CashPath, Eligibility, Policy } from './types.ts'
import type { IngestResult } from './ingest.ts'

export type BusinessState = 'negative_projected_cash' | 'below_buffer' | 'stable' | 'missing_evidence'

export interface Detection {
  state: BusinessState
  trigger: string
  detectedAt: string
  policyVersion: string
  metrics: { low: number; lowDay: number; firstBreachDay: number | null; firstNegativeDay: number | null; reserve: number; reserveGap: number; negativeShortfall: number }
  objectiveId: 'protect_cash' | 'close_reserve_gap' | 'improve_collection' | 'confirm_evidence'
  constraints: string[]
  successCondition: string
  eligibleActions: string[]
  unresolvedEvidence: string[]
}

export function detectState(path: CashPath, policy: Policy, el: Eligibility, ing: IngestResult, asOf: string): Detection {
  const metrics = {
    low: path.low,
    lowDay: path.lowDay,
    firstBreachDay: path.firstBreachDay,
    firstNegativeDay: path.firstNegativeDay,
    reserve: policy.reserveMinor,
    reserveGap: path.reserveGap,
    negativeShortfall: path.negativeShortfall,
  }
  const unresolved = ing.reviewQueue.map((r) => `${r.id} (${r.counterparty}, needs identity review)`)
  const base = {
    detectedAt: `${asOf}T08:00:00+02:00`,
    policyVersion: policy.policyVersion,
    metrics,
    eligibleActions: Object.entries(el)
      .filter(([, s]) => s === 'eligible')
      .map(([id]) => id),
    unresolvedEvidence: unresolved,
    constraints: [
      'Payroll, tax and operating obligations are fixed (never moved)',
      `Reserve C(t) ≥ EGP ${(policy.reserveMinor / 100).toLocaleString('en-US')} on all 91 days (strict target)`,
      'Only eligible interventions; financing only if verified and enabled',
    ],
  }
  if (path.negativeShortfall > 0)
    return { ...base, state: 'negative_projected_cash', trigger: `Projected cash negative on D${path.firstNegativeDay}`, objectiveId: 'protect_cash', successCondition: 'Cash ≥ 0 and ≥ reserve on every day of the 13-week horizon, at minimum cost' }
  if (path.reserveGap > 0)
    return { ...base, state: 'below_buffer', trigger: `Cash below reserve on D${path.firstBreachDay}`, objectiveId: 'close_reserve_gap', successCondition: 'Close the reserve gap with the lowest disruption and cost' }
  if (unresolved.length) return { ...base, state: 'missing_evidence', trigger: 'Material records awaiting identity review', objectiveId: 'confirm_evidence', successCondition: 'Resolve ambiguous records before recommending' }
  return { ...base, state: 'stable', trigger: 'No breach in horizon', objectiveId: 'improve_collection', successCondition: 'Maintain buffer; improve working capital' }
}
