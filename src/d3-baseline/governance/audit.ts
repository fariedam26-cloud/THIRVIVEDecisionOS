import type { Actor, AuditEvent, Dataset, DomainEvent, DomainState } from '../domain/types.ts'
import { cashNow, summarize } from '../engine/cashNow.ts'
import { committedLevers, initialState, reduce } from './policy.ts'
import { canonicalJSON, sha256 } from './sha256.ts'

export const GENESIS = '0'.repeat(64)

export function resultHashOf(s: DomainState): string {
  return sha256(summarize(cashNow(s.dataset, committedLevers(s))))
}

export function makeEvent(prev: AuditEvent | undefined, payload: DomainEvent, actor: Actor, ts: number, resultHash: string): AuditEvent {
  const seq = (prev?.seq ?? 0) + 1
  const prevHash = prev?.hash ?? GENESIS
  const payloadHash = sha256(canonicalJSON(payload))
  const hash = sha256(prevHash + canonicalJSON({ seq, ts, actor, type: payload.type, payloadHash, resultHash }))
  return { seq, id: `ev-${seq}-${hash.slice(0, 8)}`, ts, actor, type: payload.type, payload, payloadHash, prevHash, hash, resultHash }
}

export interface ChainCheck {
  ok: boolean
  brokenAt: number | null
  reason: 'payload' | 'link' | 'hash' | null
}

export function verifyChain(events: AuditEvent[]): ChainCheck {
  let prev = GENESIS
  for (const e of events) {
    if (e.prevHash !== prev) return { ok: false, brokenAt: e.seq, reason: 'link' }
    if (sha256(canonicalJSON(e.payload)) !== e.payloadHash) return { ok: false, brokenAt: e.seq, reason: 'payload' }
    const h = sha256(prev + canonicalJSON({ seq: e.seq, ts: e.ts, actor: e.actor, type: e.type, payloadHash: e.payloadHash, resultHash: e.resultHash }))
    if (h !== e.hash) return { ok: false, brokenAt: e.seq, reason: 'hash' }
    prev = e.hash
  }
  return { ok: true, brokenAt: null, reason: null }
}

export function rebuild(seed: Dataset, events: AuditEvent[], upTo = events.length): DomainState {
  let s = initialState(seed)
  for (let i = 0; i < upTo && i < events.length; i++) s = reduce(s, events[i].payload)
  return s
}

export interface ReplayResult {
  seq: number
  recorded: string
  replayed: string
  match: boolean
  state: DomainState
}

/** Rebuild state from seed + events[0..seq], re-run the engine and compare result hashes. */
export function replay(seed: Dataset, events: AuditEvent[], seq: number): ReplayResult {
  const idx = events.findIndex((e) => e.seq === seq)
  const state = rebuild(seed, events, idx + 1)
  const replayed = resultHashOf(state)
  const recorded = events[idx]?.resultHash ?? ''
  return { seq, recorded, replayed, match: recorded === replayed, state }
}
