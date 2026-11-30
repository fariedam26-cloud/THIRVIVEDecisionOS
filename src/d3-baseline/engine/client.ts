import type { Dataset, Lever } from '../domain/types.ts'
import { optimize, type Constraints, type Goal, type OptimizeResult } from './optimize.ts'
import { monteCarlo, type MonteCarloResult } from './simulate.ts'

type Pending = { resolve: (v: unknown) => void; reject: (e: unknown) => void; onProgress?: (p: number) => void }

let worker: Worker | null = null
let workerFailed = false
let nextId = 1
const pending = new Map<number, Pending>()

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null
  if (worker) return worker
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (ev) => {
      const { id, result, error, progress } = ev.data
      const p = pending.get(id)
      if (!p) return
      if (progress !== undefined) return p.onProgress?.(progress)
      pending.delete(id)
      if (error) p.reject(new Error(error))
      else p.resolve(result)
    }
    worker.onerror = () => {
      workerFailed = true
      for (const p of pending.values()) p.reject(new Error('worker'))
      pending.clear()
      worker = null
    }
    return worker
  } catch {
    workerFailed = true
    return null
  }
}

/** True when work is running on the main thread (worker unavailable). */
export const isMainThreadFallback = () => workerFailed || typeof Worker === 'undefined'

function call<T>(msg: Record<string, unknown>, onProgress?: (p: number) => void, fallback?: () => T): Promise<T> {
  const w = getWorker()
  if (!w) {
    // Main-thread fallback: yield once so the progress UI can paint.
    return new Promise((resolve, reject) =>
      setTimeout(() => {
        try {
          onProgress?.(0.5)
          resolve(fallback!())
        } catch (e) {
          reject(e)
        }
      }, 30),
    )
  }
  const id = nextId++
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, onProgress })
    w.postMessage({ ...msg, id })
  }).catch((e) => {
    if (fallback) return fallback()
    throw e
  })
}

export function runMonteCarlo(ds: Dataset, levers: Lever[], runs: number, seed: number, onProgress?: (p: number) => void) {
  return call<MonteCarloResult>({ type: 'mc', ds, levers, runs, seed }, onProgress, () => monteCarlo(ds, levers, runs, seed))
}

export function runOptimize(ds: Dataset, levers: Lever[], goal: Goal, constraints: Constraints) {
  return call<OptimizeResult>({ type: 'optimize', ds, levers, goal, constraints }, undefined, () => optimize(ds, levers, goal, constraints))
}
