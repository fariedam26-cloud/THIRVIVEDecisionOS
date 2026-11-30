// Heuristic benchmark ported from D3 engine/optimize.ts (beam width 8, depth 4).
// It never claims infeasibility or optimality: status is FEASIBLE (target met) or UNKNOWN.
import { evaluatePlan, lexCompare, type PlanEval, type Twin } from '../twin.ts'
import type { SolverRun } from './types.ts'

const BEAM = 8
const MAX_DEPTH = 4

export function beamSearch(t: Twin, eligible: string[]): SolverRun & { explored: number; best: PlanEval } {
  const t0 = performance.now()
  let beam: PlanEval[] = [evaluatePlan(t, [])]
  const seen = new Set(['none'])
  const all: PlanEval[] = [...beam]
  for (let depth = 1; depth <= MAX_DEPTH; depth++) {
    const next: PlanEval[] = []
    for (const p of beam)
      for (const id of eligible) {
        if (p.ids.includes(id)) continue
        const ids = [...p.ids, id].sort()
        const key = ids.join('+')
        if (seen.has(key)) continue
        seen.add(key)
        next.push(evaluatePlan(t, ids))
      }
    next.sort(lexCompare)
    beam = next.slice(0, BEAM)
    all.push(...beam)
    if (!beam.length) break
  }
  const best = [...all].sort(lexCompare)[0]
  return {
    runId: `BEAM-${eligible.join('')}`,
    engine: 'Beam search benchmark (D3 width 8, depth 4)',
    mode: 'heuristic',
    status: best.targetMet ? 'FEASIBLE' : 'UNKNOWN',
    targetMet: best.targetMet ? true : null,
    partial: !best.targetMet,
    selected: best.ids,
    stages: [{ name: 'beam', status: best.targetMet ? 'FEASIBLE' : 'UNKNOWN', rawStatus: `${seen.size - 1} plans explored`, objective: null }],
    elapsedMs: performance.now() - t0,
    eligible,
    excluded: [],
    proof: 'Heuristic. Not a proof of optimality or infeasibility.',
    explored: seen.size - 1,
    best,
  }
}
