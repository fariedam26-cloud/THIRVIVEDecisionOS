// Exact enumeration oracle: evaluates every subset of eligible interventions. Valid for small fixtures only.
import { evaluatePlan, lexCompare, type PlanEval, type Twin } from '../twin.ts'
import type { SolverRun } from './types.ts'

export function subsets(ids: string[]): string[][] {
  const out: string[][] = []
  for (let n = 0; n <= ids.length; n++) {
    const rec = (start: number, acc: string[]) => {
      if (acc.length === n) return void out.push([...acc])
      for (let i = start; i < ids.length; i++) rec(i + 1, [...acc, ids[i]])
    }
    rec(0, [])
  }
  return out
}

export interface OracleResult {
  all: PlanEval[]
  strict: SolverRun
  diagnostic: SolverRun
  best: PlanEval
  strictBest: PlanEval | null
}

export function oracle(t: Twin, eligible: string[], excluded: { id: string; reason: string }[] = []): OracleResult {
  const t0 = performance.now()
  const all = subsets([...eligible].sort()).map((s) => evaluatePlan(t, s))
  const sorted = [...all].sort(lexCompare)
  const best = sorted[0]
  const feasible = all.filter((p) => p.targetMet).sort((a, b) => a.costMinor - b.costMinor || a.ids.length - b.ids.length || (a.key < b.key ? -1 : 1))
  const strictBest = feasible[0] ?? null
  const elapsedMs = performance.now() - t0
  const n = all.length
  const strict: SolverRun = {
    runId: `ORACLE-S-${eligible.join('')}`,
    engine: 'Exact enumeration oracle',
    mode: 'strict',
    status: strictBest ? 'OPTIMAL' : 'INFEASIBLE',
    targetMet: Boolean(strictBest),
    partial: false,
    selected: strictBest?.ids ?? [],
    stages: [{ name: 'reserve feasibility', status: strictBest ? 'OPTIMAL' : 'INFEASIBLE', rawStatus: `${feasible.length}/${n} subsets meet reserve`, objective: strictBest ? strictBest.costMinor / 100 : null }],
    elapsedMs,
    eligible,
    excluded,
    proof: `Exhaustive: all ${n} subsets of {${eligible.join(',') || '∅'}} evaluated on 91 dated days. Proof holds only for this discrete model.`,
  }
  const diagnostic: SolverRun = {
    runId: `ORACLE-D-${eligible.join('')}`,
    engine: 'Exact enumeration oracle',
    mode: 'diagnostic',
    status: 'OPTIMAL',
    targetMet: best.targetMet,
    partial: !best.targetMet,
    selected: best.ids,
    stages: [
      { name: 'min max negative cash', status: 'OPTIMAL', rawStatus: 'enumerated', objective: best.path.negativeShortfall / 100 },
      { name: 'min max reserve gap', status: 'OPTIMAL', rawStatus: 'enumerated', objective: best.path.reserveGap / 100 },
      { name: 'min economic cost', status: 'OPTIMAL', rawStatus: 'enumerated', objective: best.costMinor / 100 },
      { name: 'min action count', status: 'OPTIMAL', rawStatus: 'enumerated', objective: best.ids.length },
    ],
    elapsedMs,
    eligible,
    excluded,
    proof: `Exhaustive lexicographic comparison of ${n} subsets.`,
  }
  return { all, strict, diagnostic, best, strictBest }
}
