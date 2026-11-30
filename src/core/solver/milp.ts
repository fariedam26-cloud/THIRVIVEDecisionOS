// Formal MILP model solved with HiGHS (WebAssembly). Lexicographic stages per spec B03.
// Variables: x_i ∈ {0,1}; n ≥ 0 (max negative cash); g ≥ 0 (max reserve gap).
// C(t) = B(t) + Σ_i e_i(t)·x_i where e_i(t) is the cumulative dated effect (reversal + reinsertion + fees/repayment).
import { baseCashEvents, interventionEffects } from '../cashPath.ts'
import type { Twin } from '../twin.ts'
import type { SolverRun, SolverStatus, StageResult } from './types.ts'

export interface HighsLike {
  solve(lp: string, opts?: Record<string, unknown>): { Status: string; ObjectiveValue: number; Columns: Record<string, { Primal: number }> }
}

export function mapStatus(raw: string): SolverStatus {
  switch (raw) {
    case 'Optimal':
      return 'OPTIMAL'
    case 'Infeasible':
      return 'INFEASIBLE'
    case 'Time limit reached':
      return 'TIME_LIMIT'
    case 'Iteration limit reached':
    case 'Unknown':
    case 'Primal infeasible or unbounded':
    case 'Bound on objective reached':
    case 'Target for objective reached':
    case 'Not Set':
      return 'UNKNOWN'
    default:
      return 'ERROR'
  }
}

interface ModelData {
  ids: string[]
  B: number[] // baseline cumulative closing (EGP) for t=1..T
  E: Record<string, number[]> // cumulative effect per intervention (EGP)
  cost: Record<string, number>
  R: number
}

export function modelData(t: Twin, ids: string[]): ModelData {
  const T = t.policy.horizonDays
  const deltas = new Array(T + 1).fill(0)
  for (const ce of baseCashEvents(t.ingest.economicEvents)) deltas[ce.day] += ce.amountMinor
  const B: number[] = []
  let bal = t.opening
  for (let d = 1; d <= T; d++) B.push((bal += deltas[d]) / 100)
  const E: Record<string, number[]> = {}
  const cost: Record<string, number> = {}
  for (const id of ids) {
    const iv = t.interventions.find((i) => i.id === id)!
    const dd = new Array(T + 1).fill(0)
    for (const ce of interventionEffects(iv, t.ingest.economicEvents, 'conditional')) dd[ce.day] += ce.amountMinor
    let c = 0
    E[id] = []
    for (let d = 1; d <= T; d++) E[id].push((c += dd[d]) / 100)
    cost[id] = iv.costMinor / 100
  }
  return { ids, B, E, cost, R: t.policy.reserveMinor / 100 }
}

const term = (coef: number, v: string) => (coef === 0 ? '' : `${coef > 0 ? ' +' : ' -'} ${Math.abs(coef)} ${v}`)

function buildLP(m: ModelData, mode: 'strict' | 'diagnostic', objective: string, fixes: string[], excluded: string[], conflicts: [string, string][], deps: [string, string][]): string {
  const rows: string[] = []
  const allIds = [...m.ids, ...excluded]
  m.B.forEach((b, k) => {
    const lhs = m.ids.map((id) => term(m.E[id][k], `x_${id}`)).join('')
    if (mode === 'strict') {
      if (lhs) rows.push(` res_${k + 1}:${lhs} >= ${m.R - b}`)
      else rows.push(` res_${k + 1}: 0 x_dummy >= ${m.R - b}`)
    } else {
      rows.push(` neg_${k + 1}: n${lhs} >= ${-b}`)
      rows.push(` gap_${k + 1}: g${lhs} >= ${m.R - b}`)
    }
  })
  for (const id of excluded) rows.push(` elig_${id}: x_${id} <= 0`)
  for (const [a, b] of conflicts) rows.push(` conf_${a}_${b}: x_${a} + x_${b} <= 1`)
  for (const [a, b] of deps) rows.push(` dep_${a}_${b}: x_${a} - x_${b} <= 0`)
  rows.push(...fixes)
  const bounds = mode === 'diagnostic' ? ['Bounds', ' n >= 0', ' g >= 0'] : ['Bounds', ' x_dummy = 0']
  const bins = ['Binary', ' ' + (allIds.map((id) => `x_${id}`).join(' ') || 'x_dummy')]
  return ['Minimize', ` obj: ${objective}`, 'Subject To', ...rows, ...bounds, ...bins, 'End'].join('\n')
}

export interface MilpOptions {
  timeLimitSec?: number
  injectStatus?: string
  conflicts?: [string, string][]
  deps?: [string, string][]
}

function lexStages(highs: HighsLike, m: ModelData, mode: 'strict' | 'diagnostic', excluded: string[], o: MilpOptions) {
  const ids = m.ids
  const xs = (f: (id: string) => number) => ids.map((id) => term(f(id), `x_${id}`)).join('').replace(/^ \+ /, '') || '0 x_dummy'
  const costExpr = xs((id) => m.cost[id])
  const countExpr = xs(() => 1)
  // Stable-id tie-break: prefer the lexicographically smallest sorted id set among equal-size ties.
  const tieExpr = xs((id) => -Math.pow(2, ids.length - 1 - ids.indexOf(id)))
  const stages: [string, string][] =
    mode === 'strict'
      ? [['min economic cost (reserve met)', costExpr], ['min action count', countExpr], ['stable id tie-break', tieExpr]]
      : [['min max negative cash n', 'n'], ['min max reserve gap g', 'g'], ['min economic cost', costExpr], ['min action count', countExpr], ['stable id tie-break', tieExpr]]
  const fixes: string[] = []
  const results: StageResult[] = []
  let last: ReturnType<HighsLike['solve']> | null = null
  let lp = ''
  for (const [name, obj] of stages) {
    lp = buildLP(m, mode, obj, fixes, excluded, o.conflicts ?? [], o.deps ?? [])
    let res: ReturnType<HighsLike['solve']>
    if (o.injectStatus) res = { Status: o.injectStatus, ObjectiveValue: NaN, Columns: {} }
    else res = highs.solve(lp, { output_flag: false, mip_rel_gap: 0, mip_abs_gap: 0, time_limit: o.timeLimitSec ?? 10 })
    const status = mapStatus(res.Status)
    results.push({ name, status, rawStatus: res.Status, objective: status === 'OPTIMAL' ? res.ObjectiveValue : null })
    if (status !== 'OPTIMAL') return { results, last: null, lp, status }
    last = res
    fixes.push(` fix_${fixes.length + 1}: ${obj === 'n' || obj === 'g' ? obj : obj} <= ${res.ObjectiveValue + 1e-6}`)
  }
  return { results, last, lp, status: 'OPTIMAL' as SolverStatus }
}

export function solveMilp(highs: HighsLike, t: Twin, eligible: string[], mode: 'strict' | 'diagnostic', excludedWithReason: { id: string; reason: string }[] = [], o: MilpOptions = {}): SolverRun {
  const t0 = performance.now()
  const ids = [...eligible].sort()
  const m = modelData(t, ids)
  const excluded = excludedWithReason.map((e) => e.id)
  let out: ReturnType<typeof lexStages>
  try {
    out = lexStages(highs, m, mode, excluded, o)
  } catch (e) {
    return {
      runId: `HIGHS-${mode[0].toUpperCase()}-${ids.join('')}`,
      engine: 'HiGHS MILP (WebAssembly)',
      mode,
      status: 'ERROR',
      targetMet: null,
      partial: false,
      selected: [],
      stages: [{ name: 'solve', status: 'ERROR', rawStatus: String(e), objective: null }],
      elapsedMs: performance.now() - t0,
      eligible: ids,
      excluded: excludedWithReason,
      proof: 'Solver error: no claim.',
    }
  }
  const selected = out.last ? ids.filter((id) => (out.last!.Columns[`x_${id}`]?.Primal ?? 0) > 0.5) : []
  const status = out.status
  let targetMet: boolean | null = null
  if (mode === 'strict') targetMet = status === 'OPTIMAL' ? true : status === 'INFEASIBLE' ? false : null
  else if (status === 'OPTIMAL') targetMet = (out.results[1]?.objective ?? 1) <= 1e-6
  const proof =
    status === 'OPTIMAL'
      ? `HiGHS reported Optimal for every lexicographic stage with mip_rel_gap = 0 (within solver tolerances) for this modeled objective and constraint set only.`
      : status === 'INFEASIBLE'
        ? `HiGHS proved the reserve constraints C(t) ≥ R for all ${m.B.length} days infeasible over {${ids.join(',') || '∅'}}. Scope: modeled interventions and dates only.`
        : `Inconclusive (${out.results.at(-1)?.rawStatus}). No optimality or infeasibility claim.`
  return {
    runId: `HIGHS-${mode[0].toUpperCase()}-${ids.join('') || '0'}`,
    engine: 'HiGHS MILP (WebAssembly)',
    mode,
    status,
    targetMet,
    partial: mode === 'diagnostic' && status === 'OPTIMAL' && targetMet === false,
    selected,
    stages: out.results,
    elapsedMs: performance.now() - t0,
    eligible: ids,
    excluded: excludedWithReason,
    proof,
    model: out.lp,
    injected: Boolean(o.injectStatus),
  }
}
