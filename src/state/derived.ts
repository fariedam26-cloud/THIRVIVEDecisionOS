// Memoized views over the one canonical twin. Every KPI, label, chart and 3D object reads from here.
import { useMemo } from 'react'
import { snapshotHash } from '../core/governance.ts'
import { detectState } from '../core/objective.ts'
import { buildTwin, eligibleIds, evaluatePlan } from '../core/twin.ts'
import { useApp } from './store'

export function useTwin() {
  const records = useApp((s) => s.records)
  return useMemo(() => buildTwin(records), [records])
}

export function useBaseline() {
  const twin = useTwin()
  return useMemo(() => evaluatePlan(twin, [], { state: 'expected' }), [twin])
}

export function useScenarioEval() {
  const twin = useTwin()
  const scenario = useApp((s) => s.scenario)
  return useMemo(() => (scenario.length ? evaluatePlan(twin, scenario, { state: 'scenario' }) : null), [twin, scenario])
}

export function usePlanEval() {
  const twin = useTwin()
  const plan = useApp((s) => s.plan)
  return useMemo(() => (plan ? evaluatePlan(twin, plan.ids, { state: 'conditional' }) : null), [twin, plan])
}

export function useSnapshot() {
  const twin = useTwin()
  const el = useApp((s) => s.eligibility)
  return useMemo(() => snapshotHash(twin, el), [twin, el])
}

export function useDetection() {
  const twin = useTwin()
  const base = useBaseline()
  const el = useApp((s) => s.eligibility)
  return useMemo(() => detectState(base.path, twin.policy, el, twin.ingest, twin.fixture.start_date), [base, twin, el])
}

export function useEligibleIds() {
  const twin = useTwin()
  const el = useApp((s) => s.eligibility)
  return useMemo(() => eligibleIds(twin, el), [twin, el])
}

/** Status band for a closing balance vs reserve. Colour is always paired with text. */
export function statusOf(closing: number, reserve: number): 'safe' | 'watch' | 'pressure' | 'critical' {
  if (closing < 0) return 'critical'
  if (closing < reserve) return 'pressure'
  if (closing < reserve * 2) return 'watch'
  return 'safe'
}

export const STATUS_COLOR = { safe: '#35CDA2', watch: '#E8B75A', pressure: '#F08B46', critical: '#EF6969' } as const

/**
 * The path the world shows. expected = actual settlements + expected events (no conditional moves);
 * scenario = private branch over the same snapshot; replay = frozen original snapshot (no actuals).
 */
export function useActiveWorld() {
  const twin = useTwin()
  const mode = useApp((s) => s.mode)
  const scenario = useApp((s) => s.scenario)
  const settlements = useApp((s) => s.settlements)
  return useMemo(() => {
    const frozen = evaluatePlan(twin, [], { state: 'expected' })
    const live = settlements.length ? evaluatePlan(twin, [], { state: 'expected', settlements }) : frozen
    if (mode === 'replay') return { mode, path: frozen.path, ghost: null, eval: frozen, live }
    if (mode === 'scenario' && scenario.length) {
      const sc = evaluatePlan(twin, scenario, { state: 'scenario' })
      return { mode, path: sc.path, ghost: frozen.path, eval: sc, live }
    }
    return { mode, path: live.path, ghost: null, eval: live, live }
  }, [twin, mode, scenario, settlements])
}
