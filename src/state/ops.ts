// Governed operations. Each composes CORE functions and appends to the hash-chained audit log.
import { runBoard } from '../core/board.ts'
import { approveAction, bankReceipt, draftActions, executeAction, freezePlan, hashPayload, reconcile, snapshotHash, type ActionPayload } from '../core/governance.ts'
import { ambiguousRecordForA, fixtureRecords } from '../core/ingest.ts'
import { beamSearch } from '../core/solver/beam.ts'
import { solveMilp } from '../core/solver/milp.ts'
import { oracle } from '../core/solver/oracle.ts'
import { buildTwin, eligibleIds, evaluatePlan } from '../core/twin.ts'
import type { EligibilityStatus } from '../core/types.ts'
import { cue } from '../ui/sound'
import { getHighs } from './highs'
import { useApp } from './store'

const S = () => useApp.getState()
const twinNow = () => buildTwin(S().records)

export async function runSolve() {
  const st = S()
  st.set({ solving: true })
  cue('simulate')
  const twin = twinNow()
  const el = eligibleIds(twin, st.eligibility)
  const excluded = twin.interventions.filter((i) => !el.includes(i.id)).map((i) => ({ id: i.id, reason: st.eligibility[i.id] }))
  try {
    const highs = await getHighs()
    const opts = st.injectTimeout ? { injectStatus: 'Time limit reached' } : {}
    const strict = solveMilp(highs, twin, el, 'strict', excluded, opts)
    const diagnostic = solveMilp(highs, twin, el, 'diagnostic', excluded, opts)
    const orc = oracle(twin, el, excluded)
    const beam = beamSearch(twin, el)
    S().set({ solve: { strict, diagnostic, oracle: orc, beam, snapshot: snapshotHash(twin, st.eligibility), eligible: el }, solving: false })
    S().log('Strategy Architect (solver service)', 'optimization.run', { strict: strict.status, diagnostic: diagnostic.status, selected: diagnostic.selected.join('+'), eligible: el.join(','), injected: Boolean(st.injectTimeout) })
  } catch (e) {
    S().set({ solving: false })
    S().log('system', 'optimization.error', { error: String(e) })
  }
}

export function setEligibility(id: string, status: EligibilityStatus) {
  const st = S()
  const eligibility = { ...st.eligibility, [id]: status }
  const scenario = status === 'eligible' ? st.scenario : st.scenario.filter((x) => x !== id)
  st.set({ eligibility, scenario })
  st.log('owner', 'eligibility.changed', { id, status })
}

export function toggleScenario(id: string) {
  const st = S()
  if (st.eligibility[id] !== 'eligible') return
  const scenario = st.scenario.includes(id) ? st.scenario.filter((x) => x !== id) : [...st.scenario, id].sort()
  st.set({ scenario, mode: scenario.length ? 'scenario' : st.mode, flags: { ...st.flags, simulated: st.flags.simulated || scenario.length > 0 } })
  cue('simulate')
}

export function freezeSelected(ids: string[]) {
  const st = S()
  const twin = twinNow()
  const p = evaluatePlan(twin, ids)
  const base = evaluatePlan(twin, [])
  const revision = st.planRevision + 1
  const runIds = st.solve ? [st.solve.strict.runId, st.solve.diagnostic.runId] : []
  const plan = freezePlan(twin, st.eligibility, p, base, runIds, revision, new Date().toISOString())
  st.set({ plan, planRevision: revision, actions: draftActions(twin, plan) })
  st.log('owner', 'plan.selected', { id: plan.id, revision, status: plan.status, unmetGapEgp: plan.unmetGap / 100, snapshot: plan.snapshotHash.slice(0, 12) })
  cue('save')
}

export function editPayload(actionId: string, patch: Partial<ActionPayload>) {
  const st = S()
  st.set({ actions: st.actions.map((a) => (a.id === actionId ? { ...a, payload: { ...a.payload, ...patch }, payloadHash: hashPayload({ ...a.payload, ...patch }), log: [...a.log, `payload edited (${Object.keys(patch).join(', ')})`] } : a)) })
  st.log('owner', 'action.payload_edited', { actionId, fields: Object.keys(patch).join(',') })
}

export function approve(actionId: string) {
  const st = S()
  if (!st.plan) return
  st.set({ actions: st.actions.map((a) => (a.id === actionId ? approveAction(a, st.plan!, 'Owner (synthetic persona)', 'owner', new Date().toISOString()) : a)) })
  st.log('owner', 'action.approved', { actionId, planRevision: st.plan.revision })
  cue('approve')
}

export function execute(actionId: string): string | null {
  const st = S()
  const twin = twinNow()
  const snap = snapshotHash(twin, st.eligibility)
  let err: string | null = null
  st.set({
    actions: st.actions.map((a) => {
      if (a.id !== actionId) return a
      const r = executeAction(a, st.plan, snap)
      err = r.error
      return r.action
    }),
  })
  st.log('owner', err ? 'action.execution_refused' : 'action.executed_simulated', { actionId, reason: err ?? 'demo outbox only' })
  return err
}

export function recordReceipt(amountEgp: number, day: number, reference: string): string | null {
  const st = S()
  const twin = twinNow()
  const actionA = st.actions.find((a) => a.interventionId === 'A')
  const rec = reconcile(twin, bankReceipt(twin, amountEgp, day, reference), actionA?.id ?? 'no-action')
  if ('error' in rec) {
    st.log('Synthetic bank feed', 'outcome.unmatched', { reference, amountEgp, error: rec.error })
    return rec.error
  }
  if (st.settlements.some((s) => s.id === rec.settlement.id)) return 'Duplicate bank callback ignored (idempotent).'
  if (st.settlements.some((s) => s.economicEventId === rec.settlement.economicEventId)) return 'A settlement for this invoice is already recorded; further receipts go to review.'
  const pct = Math.round((rec.verifiedMinor / rec.expectedMinor) * 100)
  st.set({
    reconciliations: [...st.reconciliations, rec],
    settlements: [...st.settlements, rec.settlement],
    actions: st.actions.map((a) => (a.interventionId === 'A' ? { ...a, outcome: rec.status } : a)),
    memory: [
      ...st.memory,
      {
        id: `MEM-${st.memory.length + 1}`,
        applied: false,
        text: {
          en: `Customer A acceleration: planned EGP ${(rec.expectedMinor / 100).toLocaleString('en-US')}, verified EGP ${(rec.verifiedMinor / 100).toLocaleString('en-US')} (${pct}%). One observation — recorded for future calibration, not applied to estimates automatically.`,
          ar: `تعجيل العميل A: مخطط ${(rec.expectedMinor / 100).toLocaleString('en-US')} جنيه، موثّق ${(rec.verifiedMinor / 100).toLocaleString('en-US')} جنيه (${pct}%). ملاحظة واحدة — تُسجَّل للمعايرة لاحقًا ولا تُطبّق تلقائيًا على التقديرات.`,
        },
      },
    ],
  })
  st.log('Synthetic bank feed', 'outcome.reconciled', { reference, verifiedEgp: rec.verifiedMinor / 100, remainingEgp: rec.remainingMinor / 100, status: rec.status })
  cue('verified')
  return null
}

export async function convene() {
  const st = S()
  if (st.board.running) return
  const twin = twinNow()
  const highs = await getHighs()
  S().set({ board: { status: { cfo: 'idle', guardian: 'idle', recovery: 'idle', detective: 'idle', architect: 'idle', operations: 'idle' }, messages: [], calls: [], running: true, ranAt: null } })
  const calls = await runBoard(
    { twin, eligibility: st.eligibility, highs },
    (e) => {
      const b = S().board
      S().set({ board: { ...b, status: { ...b.status, [e.persona]: e.status }, messages: e.message ? [...b.messages, e.message] : b.messages, calls: e.call ? [...b.calls, e.call] : b.calls } })
    },
    S().reducedMotion ? 0 : 260,
  )
  S().set({ board: { ...S().board, running: false, ranAt: new Date().toISOString() } })
  S().log('AI Board orchestrator', 'board.completed', { calls: calls.length, completed: calls.filter((c) => c.status === 'completed').length })
}

export function injectDuplicates() {
  const st = S()
  const f = twinNow().fixture
  const dup = fixtureRecords(f).find((r) => r.id.endsWith('AR-A-49'))!
  st.set({ records: [...st.records, { ...dup }, ambiguousRecordForA(f)] })
  st.log('owner', 'test.duplicates_injected', { records: 2 })
}
