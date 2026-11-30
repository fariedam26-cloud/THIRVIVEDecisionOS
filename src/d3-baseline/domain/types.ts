// Thirvive domain model. All money is integer minor units (piastres / cents).

export type ISODate = string // YYYY-MM-DD
export type Currency = 'EGP' | 'USD'

export interface Money {
  amount: number
  currency: Currency
}

export interface Entity {
  id: string
  name: string
  nameAr: string
  city: string
  cityAr: string
  sector: string
  currency: 'EGP'
  staff: number
  asOf: ISODate
}

export interface Account {
  id: string
  name: string
  nameAr: string
  kind: 'bank' | 'cash'
  currency: Currency
  balance: number
}

export type ClientKind = 'retainer' | 'project'

export interface Client {
  id: string
  name: string
  nameAr: string
  sector: string
  kind: ClientKind
  currency: Currency
  /** Monthly retainer fee, ex-VAT, minor units of client currency */
  monthlyFee: number
  termsDays: number
  /** Historical mean days paid after due date */
  avgDaysLate: number
  /** Historical std-dev of lateness, days */
  lateStd: number
  startDate: ISODate
  endDate?: ISODate
}

export type VendorCategory = 'saas' | 'cloud' | 'rent' | 'freelance' | 'production' | 'utilities' | 'insurance' | 'equipment'

export interface Vendor {
  id: string
  name: string
  nameAr: string
  category: VendorCategory
  currency: Currency
  termsDays: number
  /** 0..1: how much pausing this vendor degrades service */
  serviceCriticality: number
}

export interface Employee {
  id: string
  name: string
  nameAr: string
  role: string
  dept: 'creative' | 'tech' | 'strategy' | 'accounts' | 'ops'
  monthlyGross: number
  startDate: ISODate
}

export interface PlannedHire {
  id: string
  role: string
  dept: Employee['dept']
  monthlyGross: number
  startDate: ISODate
}

export type InvoiceStatus = 'open' | 'paid'

export interface Invoice {
  id: string
  clientId: string
  issueDate: ISODate
  dueDate: ISODate
  /** ex-VAT amount in client currency, minor units */
  net: number
  vat: number
  currency: Currency
  status: InvoiceStatus
  paidDate?: ISODate
  /** milestone label for projects */
  memo?: string
}

export interface Bill {
  id: string
  vendorId: string
  issueDate: ISODate
  dueDate: ISODate
  net: number
  vat: number
  currency: Currency
  status: InvoiceStatus
  paidDate?: ISODate
}

export type RecurringCadence = 'monthly' | 'quarterly' | 'annual'

export interface RecurringItem {
  id: string
  vendorId: string
  labelKey: string
  amount: number
  vat: number
  currency: Currency
  cadence: RecurringCadence
  dayOfMonth: number
  /** For quarterly / annual: months (1-12) in which it is paid */
  months?: number[]
}

export interface TaxObligation {
  id: string
  kind: 'vat' | 'payroll_si'
  period: string // YYYY-MM
  dueDate: ISODate
  amount: number
}

export interface FxRate {
  date: ISODate
  usdEgp: number
}

export interface PipelineDeal {
  id: string
  name: string
  nameAr: string
  kind: ClientKind
  currency: Currency
  monthlyValue: number
  months: number
  probability: number
  expectedStart: ISODate
}

export interface HistoryWeek {
  weekStart: ISODate
  forecastClosing: number
  actualClosing: number
  p10: number
  p90: number
  inflow: number
  outflow: number
}

export interface ApprovalRule {
  maxAmount: number | null // null = no upper bound
  roles: PersonaRole[]
}

export interface Policy {
  minCash: number
  vatRate: number
  employerSiRate: number
  withholdingRate: number
  payrollDay: number
  vatDueRule: 'end_of_next_month'
  siDueDay: number
  approvalRules: ApprovalRule[]
  payrollCoverageTarget: number
  concentrationLimit: number
}

export type PersonaRole = 'ceo' | 'cfo' | 'ops'

export interface Persona {
  id: string
  name: string
  nameAr: string
  role: PersonaRole
}

export interface Dataset {
  entity: Entity
  accounts: Account[]
  clients: Client[]
  vendors: Vendor[]
  employees: Employee[]
  plannedHires: PlannedHire[]
  invoices: Invoice[]
  bills: Bill[]
  recurring: RecurringItem[]
  taxes: TaxObligation[]
  fx: FxRate[]
  /** Annualized USD/EGP volatility used by Monte Carlo */
  fxVol: number
  pipeline: PipelineDeal[]
  history: HistoryWeek[]
  policy: Policy
  personas: Persona[]
}

// ---------------------------------------------------------------------------
// Decision loop

export type Lever =
  | { id: string; kind: 'price_change'; pct: number }
  | { id: string; kind: 'new_client'; monthlyFee: number; currency: Currency; startDate: ISODate; daysLate: number }
  | { id: string; kind: 'churn'; clientId: string; fromDate: ISODate }
  | { id: string; kind: 'hire'; count: number; monthlyGross: number; startDate: ISODate }
  | { id: string; kind: 'defer_hire'; hireId: string; months: number }
  | { id: string; kind: 'salary_increase'; pct: number; fromDate: ISODate }
  | { id: string; kind: 'dso_shift'; days: number; scope?: 'all' | 'new' }
  | { id: string; kind: 'dpo_shift'; days: number }
  | { id: string; kind: 'fx_shock'; pct: number }
  | { id: string; kind: 'capex'; amount: number; date: ISODate }
  | { id: string; kind: 'credit_line'; amount: number; drawDate: ISODate; ratePct: number; termMonths: number }
  | { id: string; kind: 'collect_early'; invoiceIds: string[]; discountPct: number; date: ISODate }
  | { id: string; kind: 'factoring'; invoiceIds: string[]; advancePct: number; feePct: number; date: ISODate }
  | { id: string; kind: 'pause_vendor'; recurringId: string; months: number }
  | { id: string; kind: 'fx_hedge'; coverPct: number; rate: number }
  | { id: string; kind: 'defer_bill'; billIds: string[]; days: number }
  | { id: string; kind: 'reduce_headcount'; count: number; fromDate: ISODate }

export type LeverKind = Lever['kind']

export interface Scenario {
  id: string
  name: string
  levers: Lever[]
  createdAt: number
  seed: number
}

export type DecisionStatus = 'proposed' | 'decided' | 'in_action' | 'verified' | 'rejected'

export interface DecisionOption {
  id: string
  labelKey: string
  levers: Lever[]
  expectedMinCashDelta: number
  cost: number
}

export interface Decision {
  id: string
  title: string
  rationale: string
  owner: string
  riskId?: string
  options: DecisionOption[]
  chosenOptionId: string | null
  status: DecisionStatus
  createdAt: number
  expectedMinCashDelta: number
}

export type ActionStatus = 'draft' | 'pending_approval' | 'approved' | 'dry_run_ok' | 'executed' | 'verified' | 'failed' | 'rolled_back'

export type ConnectorKind = 'bank' | 'erp' | 'payments'

export interface Approval {
  personaId: string
  role: PersonaRole
  at: number
}

export interface Action {
  id: string
  decisionId: string
  lever: Lever
  connector: ConnectorKind
  amount: number
  expectedCash: number
  expectedDate: ISODate
  createdBy: string
  approvals: Approval[]
  requiredRoles: PersonaRole[]
  status: ActionStatus
  dryRun?: { ok: boolean; preview: string[] }
  execution?: { ref: string; at: number; attempts: number; error?: string }
  createdAt: number
}

export interface Outcome {
  id: string
  actionId: string
  expectedCash: number
  actualCash: number
  expectedDate: ISODate
  actualDate: ISODate
  timingVarianceDays: number
  attribution: { amount: number; timing: number; external: number }
  verifiedAt: number
}

export interface Lesson {
  id: string
  outcomeId: string
  key: string
  params: Record<string, string | number>
  at: number
}

// ---------------------------------------------------------------------------
// Governance

export type Actor = { type: 'user'; id: string } | { type: 'agent'; id: string } | { type: 'system'; id: string }

export interface AuditEvent<T extends DomainEvent = DomainEvent> {
  seq: number
  id: string
  ts: number
  actor: Actor
  type: T['type']
  payload: T
  payloadHash: string
  prevHash: string
  hash: string
  /** hash of engine summary after applying this event */
  resultHash: string
}

export type DomainEvent =
  | { type: 'scenario.saved'; scenario: Scenario }
  | { type: 'scenario.deleted'; id: string }
  | { type: 'decision.created'; decision: Decision }
  | { type: 'decision.chosen'; id: string; optionId: string }
  | { type: 'decision.rejected'; id: string }
  | { type: 'action.created'; action: Action }
  | { type: 'action.submitted'; id: string }
  | { type: 'action.approved'; id: string; approval: Approval }
  | { type: 'action.dry_run'; id: string; ok: boolean; preview: string[] }
  | { type: 'action.executed'; id: string; ref: string; at: number }
  | { type: 'action.failed'; id: string; error: string; at: number }
  | { type: 'action.rolled_back'; id: string }
  | { type: 'action.retry'; id: string }
  | { type: 'outcome.verified'; outcome: Outcome; lesson: Lesson }
  | { type: 'policy.updated'; minCash: number }
  | { type: 'client.updated'; id: string; avgDaysLate: number }
  | { type: 'data.imported'; invoices: Invoice[] }

export interface DomainState {
  dataset: Dataset
  scenarios: Scenario[]
  decisions: Decision[]
  actions: Action[]
  outcomes: Outcome[]
  lessons: Lesson[]
}
