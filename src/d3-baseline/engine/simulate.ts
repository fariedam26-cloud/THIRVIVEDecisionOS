import type { Dataset, ISODate, Lever } from '../domain/types.ts'
import { weekIndex } from './calendar.ts'
import { cashAhead, type CashAheadResult } from './cashAhead.ts'
import { cashNow, type CashNowResult } from './cashNow.ts'
import type { Sampler } from './items.ts'
import { leverWarnings } from './levers.ts'
import { mulberry32, normal, percentile } from './prng.ts'

export interface ScenarioResult {
  now: CashNowResult
  ahead: CashAheadResult
  warnings: string[]
}

export function runScenario(ds: Dataset, levers: Lever[]): ScenarioResult {
  return { now: cashNow(ds, levers), ahead: cashAhead(ds, levers), warnings: leverWarnings(levers) }
}

export interface Band {
  week: number
  p10: number
  p50: number
  p90: number
  breachProb: number
}

export interface MonteCarloResult {
  runs: number
  seed: number
  bands: Band[]
  breachProb: number
  minP10: number
  minP50: number
  minP90: number
  /** histogram of minimum closing cash */
  histogram: { from: number; to: number; count: number }[]
}

export function makeSampler(ds: Dataset, seed: number): Sampler {
  const rng = mulberry32(seed)
  // Weekly lognormal FX path (drift already in the forward curve)
  const sigma = ds.fxVol / Math.sqrt(52)
  const mult: number[] = []
  let acc = 0
  for (let i = 0; i < 60; i++) {
    acc += sigma * normal(rng) - (sigma * sigma) / 2
    mult.push(Math.exp(acc))
  }
  const asOf = ds.entity.asOf
  return {
    lateness: (_id, mean, std) => Math.max(-5, Math.round(mean + std * normal(rng))),
    pipelineWin: (_id, p) => rng() < p,
    fx: (date: ISODate, base: number) => base * (mult[Math.max(0, Math.min(59, weekIndex(asOf, date)))] ?? 1),
  }
}

export function monteCarlo(ds: Dataset, levers: Lever[], runs = 1000, seed = 42, onProgress?: (done: number) => void): MonteCarloResult {
  const weeks = 13
  const closings: number[][] = Array.from({ length: weeks }, () => [])
  const mins: number[] = []
  let breaches = 0
  const breachByWeek = new Array(weeks).fill(0)
  for (let r = 0; r < runs; r++) {
    const res = cashNow(ds, levers, makeSampler(ds, (seed * 7919 + r * 104729) >>> 0), weeks)
    res.weeks.forEach((w, i) => {
      closings[i].push(w.closing)
      if (w.breach) breachByWeek[i]++
    })
    mins.push(res.minClosing)
    if (res.breachWeeks.length) breaches++
    if (onProgress && r % 50 === 49) onProgress(r + 1)
  }
  const bands = closings.map((arr, i) => {
    const s = [...arr].sort((a, b) => a - b)
    return { week: i, p10: percentile(s, 0.1), p50: percentile(s, 0.5), p90: percentile(s, 0.9), breachProb: breachByWeek[i] / runs }
  })
  const sm = [...mins].sort((a, b) => a - b)
  const lo = sm[0]
  const hi = sm[sm.length - 1]
  const bins = 16
  const width = Math.max(1, (hi - lo) / bins)
  const histogram = Array.from({ length: bins }, (_, i) => ({ from: lo + i * width, to: lo + (i + 1) * width, count: 0 }))
  for (const m of sm) histogram[Math.min(bins - 1, Math.floor((m - lo) / width))].count++
  return {
    runs,
    seed,
    bands,
    breachProb: breaches / runs,
    minP10: percentile(sm, 0.1),
    minP50: percentile(sm, 0.5),
    minP90: percentile(sm, 0.9),
    histogram,
  }
}
