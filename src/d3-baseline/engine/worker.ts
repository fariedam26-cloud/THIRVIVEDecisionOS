import type { Dataset, Lever } from '../domain/types.ts'
import { optimize, type Constraints, type Goal } from './optimize.ts'
import { monteCarlo } from './simulate.ts'

export type WorkerRequest = { id: number; type: 'mc'; ds: Dataset; levers: Lever[]; runs: number; seed: number } | { id: number; type: 'optimize'; ds: Dataset; levers: Lever[]; goal: Goal; constraints: Constraints }

// Typed as a minimal worker scope to avoid DOM/WebWorker lib conflicts.
const scope = self as unknown as { postMessage(m: unknown): void; onmessage: ((ev: MessageEvent<WorkerRequest>) => void) | null }

scope.onmessage = (ev) => {
  const req = ev.data
  try {
    if (req.type === 'mc') {
      const result = monteCarlo(req.ds, req.levers, req.runs, req.seed, (done) => scope.postMessage({ id: req.id, progress: done / req.runs }))
      scope.postMessage({ id: req.id, result })
    } else {
      scope.postMessage({ id: req.id, result: optimize(req.ds, req.levers, req.goal, req.constraints) })
    }
  } catch (e) {
    scope.postMessage({ id: req.id, error: String(e) })
  }
}
