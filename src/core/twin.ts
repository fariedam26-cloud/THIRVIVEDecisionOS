// The one canonical executable Financial Digital Twin. All KPIs, labels, charts and 3D read from here.
import { baseCashEvents, computePath, interventionEffects, type Settlement } from './cashPath.ts'
import { FIXTURE, interventionsOf, policyOf } from './fixture.ts'
import { crmDuplicateOfA, fixtureRecords, ingest, type IngestResult } from './ingest.ts'
import { toMinor } from './money.ts'
import type { CashEvent, CashPath, CashState, Eligibility, Fixture, Intervention, Minor, Policy, SourceRecord } from './types.ts'

export interface Twin {
  fixture: Fixture
  policy: Policy
  opening: Minor
  ingest: IngestResult
  interventions: Intervention[]
}

export function defaultRecords(f: Fixture = FIXTURE): SourceRecord[] {
  return [...fixtureRecords(f), crmDuplicateOfA(f)]
}

export function buildTwin(records: SourceRecord[] = defaultRecords(), f: Fixture = FIXTURE): Twin {
  return { fixture: f, policy: policyOf(f), opening: toMinor(f.opening_cash_egp), ingest: ingest(f, records), interventions: interventionsOf(f) }
}

export function defaultEligibility(t: Twin): Eligibility {
  return Object.fromEntries(t.interventions.map((i) => [i.id, i.enabledDefault ? 'eligible' : 'disabled']))
}

export interface PlanEval {
  ids: string[]
  key: string
  path: CashPath
  costMinor: Minor
  effects: CashEvent[]
  targetMet: boolean
}

export const planKey = (ids: string[]) => (ids.length ? [...ids].sort().join('+') : 'none')

export function evaluatePlan(t: Twin, ids: string[], opts: { state?: CashState; settlements?: Settlement[] } = {}): PlanEval {
  const sorted = [...ids].sort()
  const settlements = opts.settlements ?? []
  const ivs = sorted.map((id) => t.interventions.find((i) => i.id === id)!).filter(Boolean)
  const effects = ivs.flatMap((iv) => interventionEffects(iv, t.ingest.economicEvents, opts.state ?? 'conditional', settlements))
  const events = [...baseCashEvents(t.ingest.economicEvents, settlements), ...effects]
  const path = computePath(t.opening, t.policy.reserveMinor, t.fixture.start_date, t.policy.horizonDays, events)
  const costMinor = ivs.reduce((s, i) => s + i.costMinor, 0)
  return { ids: sorted, key: planKey(sorted), path, costMinor, effects, targetMet: path.low >= t.policy.reserveMinor }
}

/** Lexicographic objective tuple: (max negative cash, max reserve gap, cost, action count, stable id). */
export function lexKey(p: PlanEval): [number, number, number, number, string] {
  return [p.path.negativeShortfall, p.path.reserveGap, p.costMinor, p.ids.length, p.ids.join('')]
}

export function lexCompare(a: PlanEval, b: PlanEval): number {
  const ka = lexKey(a)
  const kb = lexKey(b)
  for (let i = 0; i < 4; i++) if (ka[i] !== kb[i]) return (ka[i] as number) - (kb[i] as number)
  return ka[4] < kb[4] ? -1 : ka[4] > kb[4] ? 1 : 0
}

export function eligibleIds(t: Twin, el: Eligibility): string[] {
  return t.interventions.filter((i) => el[i.id] === 'eligible').map((i) => i.id)
}
