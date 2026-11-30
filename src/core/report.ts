// Solver result report (same builder for the in-app JSON export and the Node CLI).
import { alternatives } from './alternatives.ts'
import type { OracleResult } from './solver/oracle.ts'
import type { SolverRun } from './solver/types.ts'
import { verifyPlan } from './solver/verify.ts'
import { monteCarloPlan, runStress } from './stress.ts'
import { evaluatePlan, type Twin } from './twin.ts'
import type { Eligibility } from './types.ts'

const E = (m: number) => m / 100

export function solverReport(t: Twin, el: Eligibility, strict: SolverRun, diagnostic: SolverRun, orc: OracleResult, beam: SolverRun) {
  const best = evaluatePlan(t, diagnostic.selected)
  const withF = el.F === 'eligible' ? null : evaluatePlan(t, [...orc.best.ids, 'F'].sort(), { state: 'scenario' })
  const strip = (r: SolverRun) => ({ ...r, model: r.model ? `${r.model.split('\n').length} LP lines (see model field in app export)` : undefined, elapsedMs: Math.round(r.elapsedMs * 100) / 100 })
  return {
    fixture: t.fixture.id,
    synthetic: true,
    currency: 'EGP',
    policy: { version: t.policy.policyVersion, reserve: E(t.policy.reserveMinor), horizonDays: t.policy.horizonDays, objectiveOrder: t.policy.objectiveOrder },
    eligibility: el,
    strict: strip(strict),
    diagnostic: strip(diagnostic),
    oracleAgreement: { strict: orc.strict.status === strict.status, diagnosticSelection: orc.best.ids.join('+') === diagnostic.selected.join('+') },
    beamBenchmark: strip(beam),
    selectedPlan: {
      ids: best.ids,
      status: best.targetMet ? 'TARGET_MET' : 'PARTIAL_TARGET_UNMET',
      low: E(best.path.low),
      lowDay: best.path.lowDay,
      firstBreachDay: best.path.firstBreachDay,
      reserveGap: E(best.path.reserveGap),
      cost: E(best.costMinor),
      ending: E(best.path.ending),
      datedEffects: best.effects.map((e) => ({ id: e.id, day: e.day, date: best.path.days[e.day - 1]?.date, amount: E(e.amountMinor), origin: e.origin })),
      independentVerification: verifyPlan(t.fixture, best, { targetMet: diagnostic.targetMet }),
    },
    allSubsets: orc.all.map((p) => ({ plan: p.key, low: E(p.path.low), firstBreachDay: p.path.firstBreachDay, negativeShortfall: E(p.path.negativeShortfall), reserveGap: E(p.path.reserveGap), cost: E(p.costMinor), ending: E(p.path.ending), reserveFeasible: p.targetMet })),
    alternatives: alternatives(orc.all, withF).map((a) => ({ id: a.id, plan: a.plan.key, low: E(a.plan.path.low), gap: E(a.plan.path.reserveGap), cost: E(a.plan.costMinor), scenarioOnly: a.scenarioOnly, rationale: a.rationale })),
    stress: runStress(t, best.ids).map((s) => ({ id: s.id, title: s.title, assumption: s.assumption, applicable: s.applicable, low: E(s.low), gap: E(s.gap) })),
    monteCarlo: (() => {
      const m = monteCarloPlan(t, best.ids)
      return { ...m, p10: E(m.p10), p50: E(m.p50), p90: E(m.p90), note: 'Illustrative, uncalibrated distributions; not a probability of real outcomes.' }
    })(),
    limitations: [
      'Exact enumeration oracle is valid for this small discrete fixture only.',
      'HiGHS OPTIMAL/INFEASIBLE apply to the modeled objective, interventions, dates and tolerances only.',
      'All events in a day net at end of day; intraday liquidity not modeled.',
      'Synthetic data; no real cash, bank, or counterparty confirmation.',
    ],
  }
}
