import type { Action, Dataset, HistoryWeek, Lesson, Outcome } from '../domain/types.ts'
import { addDays } from './calendar.ts'
import { hashSeed, mulberry32, normal } from './prng.ts'

/**
 * Posts the "actual" result of an executed action. Deterministic per action id,
 * so replaying the audit chain reproduces the same outcome.
 */
export function verifyAction(action: Action, verifiedAt: number): { outcome: Outcome; lesson: Lesson } {
  const rng = mulberry32(hashSeed(action.id, 7))
  const factor = 0.84 + rng() * 0.22 // realized 84%–106% of expected
  const timing = Math.round(normal(rng) * 2.5)
  const actualCash = Math.round(action.expectedCash * factor)
  const variance = actualCash - action.expectedCash
  const absVar = Math.abs(variance) || 1
  // attribution of variance: amount (counterparty paid less/more), timing, external (FX, fees)
  const timingShare = Math.min(0.6, Math.abs(timing) / 10)
  const external = action.lever.kind === 'fx_hedge' || action.lever.kind === 'factoring' ? 0.3 : 0.1
  const amountShare = Math.max(0, 1 - timingShare - external)
  const outcome: Outcome = {
    id: `out-${action.id}`,
    actionId: action.id,
    expectedCash: action.expectedCash,
    actualCash,
    expectedDate: action.expectedDate,
    actualDate: addDays(action.expectedDate, timing),
    timingVarianceDays: timing,
    attribution: {
      amount: Math.round(amountShare * 100),
      timing: Math.round(timingShare * 100),
      external: Math.round(external * 100),
    },
    verifiedAt,
  }
  const ratio = actualCash / Math.max(1, action.expectedCash)
  const key = ratio >= 0.98 ? 'lesson.on_target' : ratio >= 0.9 ? 'lesson.slight_short' : 'lesson.short'
  const lesson: Lesson = {
    id: `les-${action.id}`,
    outcomeId: outcome.id,
    key,
    params: { kind: action.lever.kind, pct: Math.round(ratio * 100), days: timing, variance: absVar * Math.sign(variance) },
    at: verifiedAt,
  }
  return { outcome, lesson }
}

export interface LearningResult {
  mape: number
  bias: number
  coverage: number
  trend: { weekStart: string; error: number; forecast: number; actual: number; p10: number; p90: number }[]
  decisionHitRate: number | null
  avgRealization: number | null
  avgTimingDays: number | null
  calibration: { bucket: string; expected: number; observed: number }[]
}

export function learn(ds: Dataset, outcomes: Outcome[]): LearningResult {
  const h: HistoryWeek[] = ds.history
  const errs = h.map((w) => (w.forecastClosing - w.actualClosing) / Math.max(1, Math.abs(w.actualClosing)))
  const mape = errs.reduce((s, e) => s + Math.abs(e), 0) / Math.max(1, errs.length)
  const bias = errs.reduce((s, e) => s + e, 0) / Math.max(1, errs.length)
  const covered = h.filter((w) => w.actualClosing >= w.p10 && w.actualClosing <= w.p90).length
  const coverage = covered / Math.max(1, h.length)
  const trend = h.map((w, i) => ({ weekStart: w.weekStart, error: errs[i], forecast: w.forecastClosing, actual: w.actualClosing, p10: w.p10, p90: w.p90 }))
  let decisionHitRate: number | null = null
  let avgRealization: number | null = null
  let avgTimingDays: number | null = null
  if (outcomes.length) {
    const ratios = outcomes.map((o) => o.actualCash / Math.max(1, o.expectedCash))
    decisionHitRate = ratios.filter((r) => r >= 0.9).length / ratios.length
    avgRealization = ratios.reduce((s, r) => s + r, 0) / ratios.length
    avgTimingDays = outcomes.reduce((s, o) => s + o.timingVarianceDays, 0) / outcomes.length
  }
  // Calibration: share of actuals below each forecast quantile, early vs late half
  const half = Math.floor(h.length / 2)
  const below = (rows: HistoryWeek[], pick: (w: HistoryWeek) => number) => rows.filter((w) => w.actualClosing < pick(w)).length / Math.max(1, rows.length)
  const calibration = [
    { bucket: 'p10', expected: 0.1, observed: below(h, (w) => w.p10) },
    { bucket: 'p50', expected: 0.5, observed: below(h, (w) => w.forecastClosing) },
    { bucket: 'p90', expected: 0.9, observed: below(h, (w) => w.p90) },
    { bucket: 'p50_recent', expected: 0.5, observed: below(h.slice(half), (w) => w.forecastClosing) },
  ]
  return { mape, bias, coverage, trend, decisionHitRate, avgRealization, avgTimingDays, calibration }
}
