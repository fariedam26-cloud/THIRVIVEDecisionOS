// Loads the HiGHS WebAssembly solver lazily (on first solve) in the browser.
import wasmUrl from 'highs/runtime?url'
import type { HighsLike } from '../core/solver/milp.ts'

let promise: Promise<HighsLike> | null = null

export function getHighs(): Promise<HighsLike> {
  promise ??= import('highs').then((m) => m.default({ locateFile: () => wasmUrl }) as unknown as Promise<HighsLike>)
  return promise
}
