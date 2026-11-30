// Source → raw immutable record → normalize → identity resolution → economic event (spec B02, module 27).
import { sha256, canonicalJSON } from '../d3-baseline/governance/sha256.ts'
import { MANDATORY_KINDS } from './fixture.ts'
import { dayToDate, toMinor } from './money.ts'
import type { EconomicEvent, Fixture, MatchDecision, SourceRecord } from './types.ts'

/** Presentation descriptors for fixture events (labels only; amounts/dates come from the fixture). */
export const COUNTERPARTY: Record<string, string> = {
  'BASE-07': 'Weekly operating costs',
  'BASE-14': 'Weekly operating costs',
  'BASE-21': 'Weekly operating costs',
  'BASE-28': 'Weekly operating costs',
  'BASE-35': 'Weekly operating costs',
  'PAYROLL-40': 'Staff payroll',
  'TAX-40': 'Tax authority',
  'SUP-40': 'Supplier B',
  'SPEND-40': 'Discretionary spend',
  'OTHER-IN-47': 'Other customers',
  'AR-A-49': 'Customer A',
}
export const REFERENCE: Record<string, string> = { 'AR-A-49': 'INV-A-1049', 'SUP-40': 'BILL-B-0340', 'OTHER-IN-47': 'INV-OTH-0047' }

function record(partial: Omit<SourceRecord, 'rawHash'>): SourceRecord {
  return { ...partial, rawHash: sha256(canonicalJSON(partial.payload)) }
}

export function fixtureRecords(f: Fixture): SourceRecord[] {
  return f.events.map((e) =>
    record({
      id: `SRC-LEDGER-${e.id}`,
      system: 'fixture_ledger',
      receivedAt: `${f.start_date}T08:00:00+02:00`,
      eventDate: e.date,
      amountMinor: toMinor(e.amount_egp),
      counterparty: COUNTERPARTY[e.id] ?? e.id,
      reference: REFERENCE[e.id] ?? e.id,
      provenance: `${f.id} ${e.evidence}`,
      freshness: 'fresh',
      accessScope: 'finance',
      payload: { ...e },
    }),
  )
}

/** A second representation of Customer A's invoice from the CRM — same economic fact. */
export function crmDuplicateOfA(f: Fixture): SourceRecord {
  const e = f.events.find((x) => x.id === 'AR-A-49')!
  return record({
    id: 'SRC-CRM-DEAL-7781',
    system: 'crm',
    receivedAt: `${f.start_date}T09:15:00+02:00`,
    eventDate: e.date,
    amountMinor: toMinor(e.amount_egp),
    counterparty: 'Customer A',
    reference: 'INV-A-1049',
    provenance: 'Synthetic CRM deal record (duplicate representation)',
    freshness: 'fresh',
    accessScope: 'owner',
    payload: { deal: 'DEAL-7781', invoice: 'INV-A-1049', amount: e.amount_egp, expected: e.date },
  })
}

/** An ambiguous record: same counterparty and amount, no invoice reference, different date. */
export function ambiguousRecordForA(f: Fixture): SourceRecord {
  return record({
    id: 'SRC-EMAIL-PO-55',
    system: 'invoice_register',
    receivedAt: `${f.start_date}T10:30:00+02:00`,
    eventDate: dayToDate(f.start_date, 52),
    amountMinor: toMinor(25000),
    counterparty: 'Customer A',
    reference: null,
    provenance: 'Synthetic e-mailed purchase order (unreferenced)',
    freshness: 'fresh',
    accessScope: 'owner',
    payload: { po: 'PO-55', amount: 25000, note: 'possibly same as INV-A-1049' },
  })
}

export interface IngestResult {
  records: SourceRecord[]
  economicEvents: EconomicEvent[]
  decisions: MatchDecision[]
  reviewQueue: SourceRecord[]
}

/**
 * Identity resolution. Rules (in order):
 *  0. ledger record with an explicit economic_event_id → that identity (recurring instances stay distinct)
 *  1. same reference → merge (exact match)
 *  2. same counterparty + amount + date → merge
 *  3. same counterparty + amount, different/absent reference or date → REVIEW (never summed)
 *  4. otherwise → new economic event (only fixture-ledger records create forecast events)
 */
export function ingest(f: Fixture, records: SourceRecord[]): IngestResult {
  const events: EconomicEvent[] = []
  const decisions: MatchDecision[] = []
  const reviewQueue: SourceRecord[] = []
  const day = (date: string) => Math.round((Date.parse(date) - Date.parse(f.start_date)) / 86_400_000) + 1
  for (const r of records) {
    if (r.system === 'fixture_ledger') {
      const eid = (r.payload as { economic_event_id: string }).economic_event_id
      const existing = events.find((e) => e.id === eid)
      if (existing) {
        if (!existing.sourceRecordIds.includes(r.id)) existing.sourceRecordIds.push(r.id)
        decisions.push({ sourceRecordId: r.id, outcome: 'merged', economicEventId: eid, rule: 'R0 same economic_event_id' })
        continue
      }
    }
    const byRef = r.reference ? events.find((e) => REFERENCE[e.id] === r.reference || e.id === r.reference) : undefined
    if (r.system !== 'fixture_ledger' && byRef && byRef.amountMinor === r.amountMinor) {
      if (!byRef.sourceRecordIds.includes(r.id)) byRef.sourceRecordIds.push(r.id)
      decisions.push({ sourceRecordId: r.id, outcome: 'merged', economicEventId: byRef.id, rule: 'R1 reference + amount' })
      continue
    }
    const exact = r.system === 'fixture_ledger' ? undefined : events.find((e) => e.counterparty === r.counterparty && e.amountMinor === r.amountMinor && e.scheduledDate === r.eventDate)
    if (exact) {
      exact.sourceRecordIds.push(r.id)
      decisions.push({ sourceRecordId: r.id, outcome: 'merged', economicEventId: exact.id, rule: 'R2 counterparty + amount + date' })
      continue
    }
    const fuzzy = r.system === 'fixture_ledger' ? undefined : events.find((e) => e.counterparty === r.counterparty && e.amountMinor === r.amountMinor)
    if (fuzzy) {
      reviewQueue.push(r)
      decisions.push({ sourceRecordId: r.id, outcome: 'review', economicEventId: fuzzy.id, rule: 'R3 ambiguous: counterparty + amount only' })
      continue
    }
    if (r.system !== 'fixture_ledger') {
      reviewQueue.push(r)
      decisions.push({ sourceRecordId: r.id, outcome: 'review', economicEventId: null, rule: 'R4 unmatched non-ledger record' })
      continue
    }
    const p = r.payload as { economic_event_id: string; kind: EconomicEvent['kind']; evidence: string }
    events.push({
      id: p.economic_event_id,
      kind: p.kind,
      counterparty: r.counterparty,
      amountMinor: r.amountMinor,
      currency: 'EGP',
      scheduledDay: day(r.eventDate),
      scheduledDate: r.eventDate,
      state: 'expected',
      evidence: p.evidence,
      sourceRecordIds: [r.id],
      matchVersion: 1,
      mandatory: MANDATORY_KINDS.has(p.kind),
    })
    decisions.push({ sourceRecordId: r.id, outcome: 'new', economicEventId: p.economic_event_id, rule: 'ledger record → new economic event' })
  }
  return { records, economicEvents: events, decisions, reviewQueue }
}
