// Append-only, hash-chained audit log (reuses D3 SHA-256 and canonical JSON).
import { canonicalJSON, sha256 } from '../d3-baseline/governance/sha256.ts'

export interface AuditEntry {
  seq: number
  at: string
  actor: string
  type: string
  payload: Record<string, unknown>
  prevHash: string
  hash: string
}

export function appendAudit(log: AuditEntry[], actor: string, type: string, payload: Record<string, unknown>, at: string): AuditEntry[] {
  const prevHash = log.at(-1)?.hash ?? '0'.repeat(64)
  const seq = log.length + 1
  const hash = sha256(canonicalJSON({ seq, at, actor, type, payload, prevHash }))
  return [...log, { seq, at, actor, type, payload, prevHash, hash }]
}

export function verifyAudit(log: AuditEntry[]): boolean {
  return log.every((e, i) => e.prevHash === (i === 0 ? '0'.repeat(64) : log[i - 1].hash) && e.hash === sha256(canonicalJSON({ seq: e.seq, at: e.at, actor: e.actor, type: e.type, payload: e.payload, prevHash: e.prevHash })))
}
