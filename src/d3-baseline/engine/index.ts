import type { Dataset, Lever } from '../domain/types.ts'
import { cashAhead, type CashAheadResult } from './cashAhead.ts'
import { cashNow, type CashNowResult } from './cashNow.ts'
import { detectRisks, type Risk } from './risks.ts'

export interface EngineBundle {
  now: CashNowResult
  ahead: CashAheadResult
  risks: Risk[]
}

export function computeBundle(ds: Dataset, levers: Lever[]): EngineBundle {
  const now = cashNow(ds, levers)
  return { now, ahead: cashAhead(ds, levers), risks: detectRisks(ds, levers, now) }
}

export * from './calendar.ts'
export type { CashItem, InCat, OutCat } from './items.ts'
export { IN_CATS, OUT_CATS } from './items.ts'
export type { CashNowResult, CashWeek } from './cashNow.ts'
export type { CashAheadResult, MonthRow } from './cashAhead.ts'
export type { Risk, Intervention, RiskKind, District } from './risks.ts'
export type { MonteCarloResult, Band } from './simulate.ts'
export type { OptimizeResult, Plan, Goal, Constraints } from './optimize.ts'
export { cashNow } from './cashNow.ts'
export { cashAhead } from './cashAhead.ts'
export { runScenario } from './simulate.ts'
export { drivers } from './drivers.ts'
export { learn, verifyAction } from './verify.ts'
