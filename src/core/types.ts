// Canonical Financial Digital Twin types (THIRVIVE CORE).
// Money is stored as integer minor units (piastres, 1 EGP = 100) everywhere inside CORE.

export type Minor = number
export type Day = number // 1..91, D1 = fixture start_date

/** Visible data states. Actual ≠ expected ≠ conditional ≠ scenario (spec A08). */
export type CashState = 'actual' | 'expected' | 'conditional' | 'scenario'

export type EventKind = 'mandatory_operating' | 'payroll' | 'tax' | 'payable' | 'discretionary' | 'receipt' | 'receivable'

export interface FixtureEvent {
  id: string
  day: number
  date: string
  amount_egp: number
  kind: EventKind
  evidence: string
  economic_event_id: string
}

export interface FixtureIntervention {
  id: string
  name: string
  original_event_id: string | null
  old_day?: number
  new_day: number
  cost_egp: number
  cost_day?: number
  requires: string
  draw_egp?: number
  repayment_day?: number
  repayment_egp?: number
  enabled_default?: boolean
}

export interface Fixture {
  id: string
  synthetic: boolean
  source_note: string
  currency: string
  opening_cash_egp: number
  minimum_reserve_egp: number
  start_date: string
  end_date: string
  days: number
  events: FixtureEvent[]
  interventions: FixtureIntervention[]
  default_eligible: string[]
  ordering: string
  objective_order: string[]
  scenario_isolation: boolean
}

/** Immutable raw record as received from a source system. */
export interface SourceRecord {
  id: string
  system: 'fixture_ledger' | 'crm' | 'invoice_register' | 'bank_feed' | 'supplier_portal'
  rawHash: string
  receivedAt: string
  eventDate: string
  amountMinor: Minor
  counterparty: string
  reference: string | null
  provenance: string
  freshness: 'fresh' | 'stale'
  accessScope: 'owner' | 'finance'
  payload: Record<string, unknown>
}

export type MatchOutcome = 'new' | 'merged' | 'review'

export interface MatchDecision {
  sourceRecordId: string
  outcome: MatchOutcome
  economicEventId: string | null
  rule: string
}

/** One real-world economic fact. Many source records may represent it; it is counted once. */
export interface EconomicEvent {
  id: string
  kind: EventKind
  counterparty: string
  amountMinor: Minor
  currency: 'EGP'
  scheduledDay: Day
  scheduledDate: string
  state: CashState
  evidence: string
  sourceRecordIds: string[]
  matchVersion: number
  /** Mandatory obligations can never be moved or removed by the solver. */
  mandatory: boolean
}

export type CashEventOrigin = 'base' | 'reversal' | 'reinsert' | 'cost' | 'draw' | 'repayment' | 'settlement'

/** Signed dated cash movement derived from an economic event or intervention. */
export interface CashEvent {
  id: string
  economicEventId: string | null
  day: Day
  amountMinor: Minor
  state: CashState
  origin: CashEventOrigin
  interventionId?: string
  label: string
}

export type InterventionKind = 'recover' | 'protect' | 'adjust' | 'fund'

export interface Intervention {
  id: string
  name: string
  kind: InterventionKind
  originalEventId: string | null
  oldDay: Day | null
  newDay: Day
  costMinor: Minor
  costDay: Day | null
  requires: string
  drawMinor: Minor
  repaymentDay: Day | null
  repaymentMinor: Minor
  enabledDefault: boolean
  conflictsWith: string[]
  dependsOn: string[]
}

export type EligibilityStatus = 'eligible' | 'unavailable' | 'disabled'
export type Eligibility = Record<string, EligibilityStatus>

export interface Policy {
  policyVersion: string
  validFrom: string
  reserveMinor: Minor
  horizonDays: number
  objectiveOrder: string[]
  source: string
}

export interface DayRow {
  day: Day
  date: string
  week: number
  opening: Minor
  inflow: Minor
  outflow: Minor
  closing: Minor
  eventIds: string[]
}

export interface WeekRow {
  week: number
  startDay: Day
  endDay: Day
  opening: Minor
  inflow: Minor
  outflow: Minor
  closing: Minor
  minClosing: Minor
}

export interface CashPath {
  opening: Minor
  reserve: Minor
  days: DayRow[]
  weeks: WeekRow[]
  low: Minor
  lowDay: Day
  firstBreachDay: Day | null
  firstNegativeDay: Day | null
  negativeShortfall: Minor
  reserveGap: Minor
  ending: Minor
  events: CashEvent[]
}
