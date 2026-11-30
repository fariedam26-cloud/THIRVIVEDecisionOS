// Single canonical UI state. Financial truth lives in CORE; this store only holds inputs and governed records.
import { create } from 'zustand'
import type { Settlement } from '../core/cashPath.ts'
import type { AuditEntry } from '../core/audit.ts'
import { appendAudit } from '../core/audit.ts'
import type { BoardMessage, PersonaId, TaskStatus } from '../core/board.ts'
import type { FrozenPlan, GovernedAction, Reconciliation } from '../core/governance.ts'
import type { OracleResult } from '../core/solver/oracle.ts'
import type { SolverRun } from '../core/solver/types.ts'
import type { ToolCall } from '../core/tools.ts'
import { buildTwin, defaultEligibility, defaultRecords } from '../core/twin.ts'
import type { Eligibility, SourceRecord } from '../core/types.ts'
import type { Lang } from '../i18n'

export type View = 'world' | 'mission' | 'lab' | 'hq' | 'ops' | 'evidence' | 'workspace'

export interface SolveBundle {
  strict: SolverRun
  diagnostic: SolverRun
  oracle: OracleResult
  beam: SolverRun
  snapshot: string
  eligible: string[]
}

export interface MemoryEntry {
  id: string
  text: { en: string; ar: string }
  applied: false
}

export interface AppState {
  lang: Lang
  view: View
  display: '3d' | 'table'
  mode: 'expected' | 'scenario' | 'replay'
  sheet: boolean
  day: number
  playing: boolean
  selected: string | null
  records: SourceRecord[]
  eligibility: Eligibility
  scenario: string[]
  solve: SolveBundle | null
  solving: boolean
  injectTimeout: boolean
  plan: FrozenPlan | null
  planRevision: number
  actions: GovernedAction[]
  reconciliations: Reconciliation[]
  settlements: Settlement[]
  memory: MemoryEntry[]
  audit: AuditEntry[]
  board: { status: Record<PersonaId, TaskStatus>; messages: BoardMessage[]; calls: ToolCall[]; running: boolean; ranAt: string | null }
  flags: { brief: boolean; investigated: boolean; compared: boolean; simulated: boolean }
  reducedMotion: boolean
  sound: boolean
  webgl: boolean
  perfHud: boolean
  set: (p: Partial<AppState>) => void
  log: (actor: string, type: string, payload: Record<string, unknown>) => void
  resetAll: () => void
}

const idleBoard = (): AppState['board'] => ({ status: { cfo: 'idle', guardian: 'idle', recovery: 'idle', detective: 'idle', architect: 'idle', operations: 'idle' }, messages: [], calls: [], running: false, ranAt: null })

const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function initial() {
  const records = defaultRecords()
  const twin = buildTwin(records)
  return {
    view: 'world' as View,
    display: '3d' as const,
    mode: 'expected' as const,
    sheet: false,
    day: 40,
    playing: false,
    selected: null,
    records,
    eligibility: defaultEligibility(twin),
    scenario: [] as string[],
    solve: null,
    solving: false,
    injectTimeout: false,
    plan: null,
    planRevision: 0,
    actions: [] as GovernedAction[],
    reconciliations: [] as Reconciliation[],
    settlements: [] as Settlement[],
    memory: [] as MemoryEntry[],
    audit: appendAudit([], 'system', 'workspace.loaded', { fixture: twin.fixture.id, records: records.length }, new Date().toISOString()),
    board: idleBoard(),
    flags: { brief: false, investigated: false, compared: false, simulated: false },
  }
}

export const useApp = create<AppState>((set, get) => ({
  lang: 'en',
  ...initial(),
  reducedMotion: Boolean(prefersReduced),
  sound: false,
  webgl: true,
  perfHud: false,
  set: (p) => set(p),
  log: (actor, type, payload) => set({ audit: appendAudit(get().audit, actor, type, payload, new Date().toISOString()) }),
  resetAll: () => set({ ...initial() }),
}))
