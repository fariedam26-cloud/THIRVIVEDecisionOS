import type { Dataset, Lever } from '../domain/types.ts'
import { cashAhead } from './cashAhead.ts'
import { cashNow } from './cashNow.ts'
import { candidateInterventions, type Intervention } from './risks.ts'

export type Goal = 'max_min_cash' | 'max_runway'

export interface Constraints {
  noLayoffs: boolean
  maxCost: number
  minServiceLevel: number
}

export interface Plan {
  id: string
  interventions: Intervention[]
  levers: Lever[]
  minClosing: number
  minWeek: number
  deltaMin: number
  endingCash: number
  deltaAhead: number
  cost: number
  serviceLevel: number
  breachFree: boolean
  score: number
}

export interface TraceStep {
  depth: number
  considered: number
  rejected: { cost: number; service: number; layoffs: number }
  kept: { ids: string[]; score: number }[]
}

export interface OptimizeResult {
  goal: Goal
  baseline: { minClosing: number; endingCash: number }
  plans: Plan[]
  trace: TraceStep[]
  feasible: boolean
  binding: keyof Constraints | null
  candidates: Intervention[]
}

const BEAM = 8
const MAX_DEPTH = 4

function conflicts(a: Intervention, b: Intervention): boolean {
  if (a.kind !== b.kind) {
    // collecting early and factoring the same invoice is exclusive
    const inv = (x: Intervention) => (x.lever.kind === 'collect_early' || x.lever.kind === 'factoring' ? x.lever.invoiceIds : [])
    return inv(a).some((id) => inv(b).includes(id))
  }
  if (a.kind === 'credit_line' || a.kind === 'dso_shift' || a.kind === 'reduce_headcount' || a.kind === 'defer_bill') return true
  return a.id === b.id
}

function search(ds: Dataset, base: Lever[], goal: Goal, c: Constraints, candidates: Intervention[]) {
  const minCash = ds.policy.minCash
  const evalPlan = (ivs: Intervention[]): Plan => {
    const levers = [...base, ...ivs.map((i) => i.lever)]
    const now = cashNow(ds, levers)
    const ahead = cashAhead(ds, levers)
    const cost = ivs.reduce((s, i) => s + i.cost, 0)
    const serviceLevel = Math.max(0, 1 - ivs.reduce((s, i) => s + i.serviceImpact, 0))
    const objective = goal === 'max_min_cash' ? Math.min(now.minClosing, minCash * 1.35) : ahead.endingCash
    // New debt carries refinancing risk beyond its interest cost.
    const debtPenalty = ivs.reduce((s, i) => s + (i.lever.kind === 'credit_line' ? i.lever.amount * 0.15 : 0), 0)
    const breachPenalty = now.minClosing < minCash ? (minCash - now.minClosing) * 2 : 0
    return {
      id:
        ivs
          .map((i) => i.id)
          .sort()
          .join('+') || 'baseline',
      interventions: ivs,
      levers: ivs.map((i) => i.lever),
      minClosing: now.minClosing,
      minWeek: now.minWeek,
      deltaMin: 0,
      endingCash: ahead.endingCash,
      deltaAhead: 0,
      cost,
      serviceLevel,
      breachFree: now.breachWeeks.length === 0,
      score: objective - cost - debtPenalty - breachPenalty - (1 - serviceLevel) * minCash * 0.5 - ivs.length * minCash * 0.01,
    }
  }
  const baseline = evalPlan([])
  let beam: Plan[] = [baseline]
  const seen = new Set<string>(['baseline'])
  const all: Plan[] = []
  const trace: TraceStep[] = []
  for (let depth = 1; depth <= MAX_DEPTH; depth++) {
    const next: Plan[] = []
    const rejected = { cost: 0, service: 0, layoffs: 0 }
    let considered = 0
    for (const plan of beam) {
      for (const cand of candidates) {
        if (plan.interventions.some((x) => conflicts(x, cand))) continue
        const ivs = [...plan.interventions, cand]
        const id = ivs
          .map((i) => i.id)
          .sort()
          .join('+')
        if (seen.has(id)) continue
        seen.add(id)
        considered++
        if (c.noLayoffs && cand.headcount && cand.kind === 'reduce_headcount') {
          rejected.layoffs++
          continue
        }
        const cost = ivs.reduce((s, i) => s + i.cost, 0)
        if (cost > c.maxCost) {
          rejected.cost++
          continue
        }
        const svc = 1 - ivs.reduce((s, i) => s + i.serviceImpact, 0)
        if (svc < c.minServiceLevel) {
          rejected.service++
          continue
        }
        next.push(evalPlan(ivs))
      }
    }
    next.sort((a, b) => b.score - a.score)
    beam = next.slice(0, BEAM)
    all.push(...beam)
    trace.push({ depth, considered, rejected, kept: beam.map((p) => ({ ids: p.interventions.map((i) => i.id), score: Math.round(p.score) })) })
    if (!beam.length) break
  }
  const uniq = new Map<string, Plan>()
  for (const p of all.sort((a, b) => b.score - a.score)) if (!uniq.has(p.id)) uniq.set(p.id, p)
  const plans = [...uniq.values()].slice(0, 3).map((p) => ({ ...p, deltaMin: p.minClosing - baseline.minClosing, deltaAhead: p.endingCash - baseline.endingCash }))
  return { baseline, plans, trace }
}

export function optimize(ds: Dataset, base: Lever[], goal: Goal, constraints: Constraints): OptimizeResult {
  const now = cashNow(ds, base)
  const candidates = candidateInterventions(ds, base, now)
  const res = search(ds, base, goal, constraints, candidates)
  const feasible = res.plans.some((p) => p.breachFree) || now.breachWeeks.length === 0
  let binding: keyof Constraints | null = null
  if (!feasible) {
    const relax: [keyof Constraints, Constraints][] = [
      ['maxCost', { ...constraints, maxCost: Number.MAX_SAFE_INTEGER }],
      ['minServiceLevel', { ...constraints, minServiceLevel: 0 }],
      ['noLayoffs', { ...constraints, noLayoffs: false }],
    ]
    for (const [k, cc] of relax) {
      if (search(ds, base, goal, cc, candidates).plans.some((p) => p.breachFree)) {
        binding = k
        break
      }
    }
  }
  return {
    goal,
    baseline: { minClosing: res.baseline.minClosing, endingCash: res.baseline.endingCash },
    plans: res.plans,
    trace: res.trace,
    feasible,
    binding,
    candidates,
  }
}
