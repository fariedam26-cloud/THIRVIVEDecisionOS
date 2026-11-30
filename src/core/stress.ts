// N08 stress testing. Deterministic stress cases + seeded Monte Carlo of a FIXED plan.
import { mulberry32, percentile } from '../d3-baseline/engine/prng.ts'
import { baseCashEvents, computePath, interventionEffects } from './cashPath.ts'
import type { CashEvent } from './types.ts'
import type { Twin } from './twin.ts'

export interface StressCase {
  id: string
  title: string
  assumption: string
  applies: (ids: string[]) => boolean
  transform: (events: CashEvent[], ids: string[]) => CashEvent[]
}

const k = 100

export const STRESS_CASES: StressCase[] = [
  {
    id: 'S1',
    title: 'Customer A pays 20K of 25K early',
    assumption: 'Accelerated receipt is partial (20,000 on D40); 5,000 remains expected on original D49.',
    applies: (ids) => ids.includes('A'),
    transform: (ev) => ev.flatMap((e) => (e.id === 'A-NEW' ? [{ ...e, amountMinor: 20000 * k }, { ...e, id: 'A-REM', day: 49, amountMinor: 5000 * k, label: 'AR-A-49 remainder @D49' }] : [e])),
  },
  {
    id: 'S2',
    title: 'Customer A acceleration fails',
    assumption: 'Customer A pays on the original date D49; no acceleration fee is charged.',
    applies: (ids) => ids.includes('A'),
    transform: (ev) => ev.filter((e) => e.interventionId !== 'A'),
  },
  {
    id: 'S3',
    title: 'Other receipts slip 7 days',
    assumption: 'OTHER-IN-47 (80,000) arrives on D54 instead of D47.',
    applies: () => true,
    transform: (ev) => ev.map((e) => (e.economicEventId === 'OTHER-IN-47' && e.origin === 'base' ? { ...e, day: 54 } : e)),
  },
  {
    id: 'S4',
    title: 'Operating outflows +10% from W2',
    assumption: 'BASE-14…BASE-35 each 10% higher (mandatory, still paid in full).',
    applies: () => true,
    transform: (ev) => ev.map((e) => (e.origin === 'base' && /^BASE-(14|21|28|35)$/.test(e.economicEventId ?? '') ? { ...e, amountMinor: Math.round(e.amountMinor * 1.1) } : e)),
  },
]

export function planEvents(t: Twin, ids: string[]): CashEvent[] {
  const ivs = ids.map((id) => t.interventions.find((i) => i.id === id)!)
  return [...baseCashEvents(t.ingest.economicEvents), ...ivs.flatMap((iv) => interventionEffects(iv, t.ingest.economicEvents, 'scenario'))]
}

export function runStress(t: Twin, ids: string[]) {
  const base = planEvents(t, ids)
  return STRESS_CASES.map((s) => {
    const applicable = s.applies(ids)
    const path = computePath(t.opening, t.policy.reserveMinor, t.fixture.start_date, t.policy.horizonDays, applicable ? s.transform(base, ids) : base)
    return { ...s, applicable, low: path.low, lowDay: path.lowDay, gap: path.reserveGap, negative: path.negativeShortfall }
  })
}

export interface MonteCarloOut {
  runs: number
  seed: number
  p10: number
  p50: number
  p90: number
  pNegative: number
  pBelowReserve: number
  assumptions: string[]
}

/** Seeded, illustrative distributions — NOT calibrated to data; reported as stress evidence only. */
export function monteCarloPlan(t: Twin, ids: string[], runs = 1000, seed = 42): MonteCarloOut {
  const rng = mulberry32(seed)
  const base = planEvents(t, ids)
  const lows: number[] = []
  for (let r = 0; r < runs; r++) {
    const aOk = rng() < 0.7
    const aShare = 0.6 + rng() * 0.4
    const bOk = rng() < 0.85
    const slip = Math.floor(rng() * 11)
    const ev = base.flatMap((e): CashEvent[] => {
      if (e.interventionId === 'A' && !aOk) return []
      if (e.id === 'A-NEW') {
        const paid = Math.round((e.amountMinor * aShare) / 100) * 100
        return [{ ...e, amountMinor: paid }, { ...e, id: 'A-REM', day: 49, amountMinor: e.amountMinor - paid }]
      }
      if (e.interventionId === 'B' && !bOk) return []
      if (e.economicEventId === 'OTHER-IN-47' && e.origin === 'base') return [{ ...e, day: Math.min(91, e.day + slip) }]
      return [e]
    })
    lows.push(computePath(t.opening, t.policy.reserveMinor, t.fixture.start_date, t.policy.horizonDays, ev).low)
  }
  lows.sort((a, b) => a - b)
  return {
    runs,
    seed,
    p10: percentile(lows, 0.1),
    p50: percentile(lows, 0.5),
    p90: percentile(lows, 0.9),
    pNegative: lows.filter((x) => x < 0).length / runs,
    pBelowReserve: lows.filter((x) => x < t.policy.reserveMinor).length / runs,
    assumptions: ['A acceleration succeeds with p=0.70 (illustrative)', 'If A succeeds, 60–100% paid early; remainder on D49', 'B supplier agreement holds with p=0.85 (illustrative)', 'OTHER-IN-47 slips 0–10 days uniformly', 'Mandatory obligations fixed in every run'],
  }
}
