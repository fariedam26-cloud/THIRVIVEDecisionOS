export type SolverStatus = 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE' | 'UNKNOWN' | 'TIME_LIMIT' | 'ERROR'

export interface StageResult {
  name: string
  status: SolverStatus
  rawStatus: string
  objective: number | null
}

export interface SolverRun {
  runId: string
  engine: string
  mode: 'strict' | 'diagnostic' | 'heuristic'
  status: SolverStatus
  targetMet: boolean | null
  partial: boolean
  selected: string[]
  stages: StageResult[]
  elapsedMs: number
  eligible: string[]
  excluded: { id: string; reason: string }[]
  proof: string
  model?: string
  injected?: boolean
}
