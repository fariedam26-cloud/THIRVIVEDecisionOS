// Plans, actions, approvals, simulated execution and independent outcome reconciliation (B07, G07).
import { canonicalJSON, sha256 } from '../d3-baseline/governance/sha256.ts'
import type { Settlement } from './cashPath.ts'
import { dayToDate } from './money.ts'
import type { Eligibility, Minor, SourceRecord } from './types.ts'
import type { PlanEval, Twin } from './twin.ts'

export function snapshotHash(t: Twin, el: Eligibility): string {
  return sha256(
    canonicalJSON({
      fixture: t.fixture.id,
      events: t.ingest.economicEvents.map((e) => [e.id, e.amountMinor, e.scheduledDay]),
      policy: [t.policy.policyVersion, t.policy.reserveMinor],
      eligibility: el,
    }),
  )
}

export interface FrozenPlan {
  id: string
  revision: number
  ids: string[]
  snapshotHash: string
  policyVersion: string
  solverRunIds: string[]
  baseline: { low: Minor; gap: Minor }
  expected: { low: Minor; gap: Minor; cost: Minor; ending: Minor; lowDay: number }
  unmetGap: Minor
  status: 'PARTIAL_TARGET_UNMET' | 'TARGET_MET'
  frozenAt: string
}

export function freezePlan(t: Twin, el: Eligibility, p: PlanEval, baseline: PlanEval, runIds: string[], revision: number, at: string): FrozenPlan {
  return {
    id: `PLAN-${p.key}`,
    revision,
    ids: p.ids,
    snapshotHash: snapshotHash(t, el),
    policyVersion: t.policy.policyVersion,
    solverRunIds: runIds,
    baseline: { low: baseline.path.low, gap: baseline.path.reserveGap },
    expected: { low: p.path.low, gap: p.path.reserveGap, cost: p.costMinor, ending: p.path.ending, lowDay: p.path.lowDay },
    unmetGap: p.path.reserveGap,
    status: p.targetMet ? 'TARGET_MET' : 'PARTIAL_TARGET_UNMET',
    frozenAt: at,
  }
}

export type ActionStatus = 'draft' | 'ready' | 'approved' | 'executing' | 'executed' | 'failed' | 'unknown'
export type OutcomeStatus = 'pending' | 'verified' | 'partial' | 'failed'

export interface ActionPayload {
  recipient: string
  channel: string
  subject: string
  body: string
  amountMinor: Minor
  date: string
}

export interface Approval {
  by: string
  role: string
  payloadHash: string
  planRevision: number
  snapshotHash: string
  at: string
}

export interface GovernedAction {
  id: string
  interventionId: string
  tool: 'draft_reminder' | 'request_supplier_change' | 'internal_task' | 'request_facility'
  payload: ActionPayload
  payloadHash: string
  disclosure: string
  permission: string
  reason: string
  impact: string
  prerequisites: string
  planRevision: number
  snapshotHash: string
  status: ActionStatus
  approval: Approval | null
  outcome: OutcomeStatus
  demoOnly: true
  log: string[]
}

export const hashPayload = (p: ActionPayload) => sha256(canonicalJSON(p))

const egp = (m: Minor) => `EGP ${(m / 100).toLocaleString('en-US')}`

export function draftActions(t: Twin, plan: FrozenPlan): GovernedAction[] {
  const d = (day: number) => dayToDate(t.fixture.start_date, day)
  const mk = (interventionId: string, tool: GovernedAction['tool'], payload: ActionPayload, extra: Pick<GovernedAction, 'disclosure' | 'permission' | 'reason' | 'impact' | 'prerequisites'>): GovernedAction => ({
    id: `ACT-${interventionId}-r${plan.revision}`,
    interventionId,
    tool,
    payload,
    payloadHash: hashPayload(payload),
    ...extra,
    planRevision: plan.revision,
    snapshotHash: plan.snapshotHash,
    status: 'ready',
    approval: null,
    outcome: 'pending',
    demoOnly: true,
    log: ['draft created from frozen plan', 'ready for review'],
  })
  const out: GovernedAction[] = []
  if (plan.ids.includes('A'))
    out.push(
      mk(
        'A',
        'draft_reminder',
        {
          recipient: 'Customer A · Accounts Payable <ap@customer-a.example>',
          channel: 'E-mail draft (demo outbox — never sent)',
          subject: 'INV-A-1049 — request to settle on 12 Feb 2027',
          body: `Dear Customer A team, we kindly request settlement of invoice INV-A-1049 (${egp(2_500_000)}) on ${d(40)} instead of ${d(49)}. We will absorb the ${egp(50_000)} early-settlement handling cost. Thank you.`,
          amountMinor: 2_500_000,
          date: d(40),
        },
        {
          disclosure: 'Invoice reference, amount and requested date only. No cash position, reserve or forecast disclosed.',
          permission: 'Owner or Finance lead may approve customer communication',
          reason: 'Moves AR-A-49 from D49 to D40 (+25,000 on the pressure day)',
          impact: '+25,000 at D40; −500 fee at D65; original D49 receipt reversed',
          prerequisites: 'Customer A confirms accelerated timing (requires: confirmed accelerated timing)',
        },
      ),
    )
  if (plan.ids.includes('B'))
    out.push(
      mk(
        'B',
        'request_supplier_change',
        {
          recipient: 'Supplier B · Credit Control <credit@supplier-b.example>',
          channel: 'Supplier portal request draft (demo — never submitted)',
          subject: 'BILL-B-0340 — payment date change request',
          body: `We request to move payment of BILL-B-0340 (${egp(1_800_000)}) from ${d(40)} to ${d(55)}, with a deferral fee of ${egp(60_000)} payable ${d(65)}, subject to your written agreement.`,
          amountMinor: 1_800_000,
          date: d(55),
        },
        {
          disclosure: 'Bill reference, amount, proposed dates and fee. No internal cash data.',
          permission: 'Finance lead approval required for supplier terms',
          reason: 'Supplier payment is not a mandatory statutory obligation; deferral only with valid agreement',
          impact: '+18,000 at D40; −18,000 at D55; −600 fee at D65',
          prerequisites: 'Valid signed supplier agreement before the date changes in the forecast',
        },
      ),
    )
  if (plan.ids.includes('C'))
    out.push(
      mk(
        'C',
        'internal_task',
        {
          recipient: 'Operations lead (internal task)',
          channel: 'Internal task (demo)',
          subject: 'Defer discretionary spend SPEND-40',
          body: `Postpone discretionary purchase SPEND-40 (${egp(1_200_000)}) from ${d(40)} to ${d(60)}. No contract penalty; owner approval required.`,
          amountMinor: 1_200_000,
          date: d(60),
        },
        {
          disclosure: 'Internal only.',
          permission: 'Owner approval for discretionary budget changes',
          reason: 'Eligible discretionary spend; no service obligation affected',
          impact: '+12,000 at D40; −12,000 at D60; no fee',
          prerequisites: 'Eligible discretionary spend and approval',
        },
      ),
    )
  if (plan.ids.includes('F'))
    out.push(
      mk(
        'F',
        'request_facility',
        {
          recipient: 'Bank relationship manager (synthetic)',
          channel: 'Facility request draft (demo — scenario only)',
          subject: 'Short-term facility draw request',
          body: `Draw ${egp(1_500_000)} on ${d(40)}; repay ${egp(1_600_000)} on ${d(75)}. Financing, not revenue.`,
          amountMinor: 1_500_000,
          date: d(40),
        },
        {
          disclosure: 'Facility amount and dates.',
          permission: 'Owner + Finance lead (debt policy)',
          reason: 'Closes remaining reserve gap in the funding scenario',
          impact: '+15,000 at D40; −16,000 at D75',
          prerequisites: 'Verified facility and permitted debt',
        },
      ),
    )
  return out
}

export type ApprovalCheck = { valid: boolean; reasons: string[] }

export function checkApproval(a: GovernedAction, plan: FrozenPlan | null, currentSnapshot: string): ApprovalCheck {
  const reasons: string[] = []
  if (!a.approval) reasons.push('Not approved')
  else {
    if (a.approval.payloadHash !== hashPayload(a.payload)) reasons.push('Payload changed after approval')
    if (!plan || a.approval.planRevision !== plan.revision) reasons.push('Plan revision changed')
    if (a.approval.snapshotHash !== currentSnapshot) reasons.push('Data/eligibility snapshot changed (stale plan)')
  }
  return { valid: reasons.length === 0, reasons }
}

export interface Reconciliation {
  settlement: Settlement
  record: SourceRecord
  expectedMinor: Minor
  verifiedMinor: Minor
  remainingMinor: Minor
  status: OutcomeStatus
  attribution: string
}

/** Independent outcome: only a bank-feed record matched to the economic event counts as cash. */
export function reconcile(t: Twin, record: SourceRecord, actionId: string): Reconciliation | { error: string } {
  if (record.system !== 'bank_feed') return { error: 'Only bank-feed (or reconciled accounting) evidence can verify cash.' }
  const ev = t.ingest.economicEvents.find((e) => e.id === 'AR-A-49')!
  if (record.reference !== 'INV-A-1049' || record.counterparty !== 'Customer A') return { error: 'No unambiguous match to INV-A-1049 — sent to review.' }
  const day = Math.round((Date.parse(record.eventDate) - Date.parse(t.fixture.start_date)) / 86_400_000) + 1
  const verified = Math.min(record.amountMinor, ev.amountMinor)
  const remaining = ev.amountMinor - verified
  return {
    settlement: { id: `SET-${record.id}`, economicEventId: ev.id, day, amountMinor: verified, evidenceRecordId: record.id },
    record,
    expectedMinor: ev.amountMinor,
    verifiedMinor: verified,
    remainingMinor: remaining,
    status: remaining === 0 ? 'verified' : verified > 0 ? 'partial' : 'failed',
    attribution: `${actionId}: receipt on D${day}${day < ev.scheduledDay ? ` is ${ev.scheduledDay - day} days before the frozen baseline date D${ev.scheduledDay}` : ' is not earlier than baseline'}. Acceleration effect is attributed with caveat: the customer may have paid early regardless; the receipt itself was already expected (no double count).`,
  }
}

/** Simulated execution: revalidates approval; never writes externally and never changes actual cash. */
export function executeAction(a: GovernedAction, plan: FrozenPlan | null, currentSnapshot: string): { action: GovernedAction; error: string | null } {
  const c = checkApproval(a, plan, currentSnapshot)
  if (!c.valid) return { action: { ...a, log: [...a.log, `execution refused: ${c.reasons.join('; ')}`] }, error: c.reasons.join('; ') }
  return { action: { ...a, status: 'executed', log: [...a.log, 'executing (revalidated permission, target, revision)', 'executed — simulated demo outbox; no external write; executed ≠ achieved'] }, error: null }
}

export function approveAction(a: GovernedAction, plan: FrozenPlan, by: string, role: string, at: string): GovernedAction {
  return { ...a, status: 'approved', approval: { by, role, payloadHash: hashPayload(a.payload), planRevision: plan.revision, snapshotHash: plan.snapshotHash, at }, log: [...a.log, `approved by ${by} (${role}) for payload ${hashPayload(a.payload).slice(0, 10)}…`] }
}

export function bankReceipt(t: Twin, amountEgp: number, day: number, reference = 'INV-A-1049', counterparty = 'Customer A'): SourceRecord {
  const payload = { bank: 'Synthetic Bank Feed', amount: amountEgp, valueDate: dayToDate(t.fixture.start_date, day), reference, counterparty }
  return {
    id: `SRC-BANK-${reference}-D${day}-${amountEgp}`,
    system: 'bank_feed',
    rawHash: sha256(canonicalJSON(payload)),
    receivedAt: `${dayToDate(t.fixture.start_date, day)}T16:00:00+02:00`,
    eventDate: dayToDate(t.fixture.start_date, day),
    amountMinor: Math.round(amountEgp * 100),
    counterparty,
    reference,
    provenance: 'Independent synthetic bank-feed record entered by judge (not real cash)',
    freshness: 'fresh',
    accessScope: 'finance',
    payload,
  }
}
