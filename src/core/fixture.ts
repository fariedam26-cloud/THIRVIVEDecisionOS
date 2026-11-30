// Loads TV-PYC-91-v1 directly from the unmodified shared test file.
import raw from '../../reference/Financial_Tests/protect_your_cash_fixture.json' with { type: 'json' }
import { toMinor } from './money.ts'
import type { Fixture, Intervention, InterventionKind, Policy } from './types.ts'

export const FIXTURE = raw as unknown as Fixture

const KIND: Record<string, InterventionKind> = { A: 'recover', B: 'protect', C: 'adjust', F: 'fund' }

export function interventionsOf(f: Fixture): Intervention[] {
  return f.interventions.map((i) => ({
    id: i.id,
    name: i.name,
    kind: KIND[i.id] ?? 'adjust',
    originalEventId: i.original_event_id,
    oldDay: i.old_day ?? null,
    newDay: i.new_day,
    costMinor: toMinor(i.cost_egp),
    // Financing cost is embedded in the repayment (16,000 − 15,000), not paid separately.
    costDay: i.original_event_id === null ? null : (i.cost_day ?? null),
    requires: i.requires,
    drawMinor: toMinor(i.draw_egp ?? 0),
    repaymentDay: i.repayment_day ?? null,
    repaymentMinor: toMinor(i.repayment_egp ?? 0),
    enabledDefault: i.original_event_id === null ? Boolean(i.enabled_default) : f.default_eligible.includes(i.id),
    conflictsWith: [],
    dependsOn: [],
  }))
}

/** Confirmed Business Profile policy for the synthetic workspace. */
export function policyOf(f: Fixture): Policy {
  return {
    policyVersion: 'POL-1',
    validFrom: f.start_date,
    reserveMinor: toMinor(f.minimum_reserve_egp),
    horizonDays: f.days,
    objectiveOrder: f.objective_order,
    source: 'Fixture TV-PYC-91-v1 minimum_reserve_egp (synthetic confirmed policy)',
  }
}

/** Mandatory kinds are fixed hard constraints: never moved, removed or relaxed. */
export const MANDATORY_KINDS = new Set(['mandatory_operating', 'payroll', 'tax'])
