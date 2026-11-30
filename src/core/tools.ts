// Governed deterministic tools shared by all AI personas (B07). Strict schemas, scope checks, citations.
// There is intentionally no execute/write tool: agents can read, simulate and draft only.
import { alternatives } from './alternatives.ts'
import { detectState } from './objective.ts'
import { solveMilp, type HighsLike } from './solver/milp.ts'
import { oracle } from './solver/oracle.ts'
import { verifyPlan } from './solver/verify.ts'
import { runStress } from './stress.ts'
import { eligibleIds, evaluatePlan, type Twin } from './twin.ts'
import type { Eligibility } from './types.ts'

export type Scope = 'read' | 'simulate' | 'draft'

export interface ToolCtx {
  twin: Twin
  eligibility: Eligibility
  highs: HighsLike | null
}

type Schema = Record<string, 'string' | 'number' | 'string[]'>

export interface ToolDef {
  name: string
  scope: Scope
  input: Schema
  run: (ctx: ToolCtx, input: Record<string, unknown>) => { output: Record<string, unknown>; citations: string[] }
}

const E = (m: number) => m / 100

export const TOOLS: ToolDef[] = [
  {
    name: 'get_cash_now',
    scope: 'read',
    input: {},
    run: ({ twin }) => {
      const p = evaluatePlan(twin, []).path
      return { output: { opening: E(p.opening), weeks: p.weeks.map((w) => ({ w: w.week, closing: E(w.closing), min: E(w.minClosing) })), ending: E(p.ending) }, citations: ['TV-PYC-91-v1'] }
    },
  },
  {
    name: 'get_cash_pressure',
    scope: 'read',
    input: {},
    run: ({ twin, eligibility }) => {
      const p = evaluatePlan(twin, []).path
      const d = detectState(p, twin.policy, eligibility, twin.ingest, twin.fixture.start_date)
      return { output: { state: d.state, low: E(p.low), lowDay: p.lowDay, firstBreachDay: p.firstBreachDay, reserve: E(twin.policy.reserveMinor), gap: E(p.reserveGap), objective: d.objectiveId }, citations: p.days[p.lowDay - 1].eventIds }
    },
  },
  {
    name: 'explain_cash_period',
    scope: 'read',
    input: { day: 'number' },
    run: ({ twin }, i) => {
      const p = evaluatePlan(twin, []).path
      const row = p.days[(i.day as number) - 1]
      const evs = p.events.filter((e) => e.day === row.day)
      return { output: { day: row.day, date: row.date, opening: E(row.opening), inflow: E(row.inflow), outflow: E(row.outflow), closing: E(row.closing), drivers: evs.map((e) => ({ id: e.economicEventId, amount: E(e.amountMinor) })), note: 'Accounting attribution, not causal proof. Same-day events net at end of day.' }, citations: evs.map((e) => e.economicEventId ?? e.id) }
    },
  },
  {
    name: 'list_cash_events',
    scope: 'read',
    input: {},
    run: ({ twin }) => ({ output: { events: twin.ingest.economicEvents.map((e) => ({ id: e.id, day: e.scheduledDay, amount: E(e.amountMinor), kind: e.kind, mandatory: e.mandatory })) }, citations: twin.ingest.economicEvents.map((e) => e.id) }),
  },
  {
    name: 'get_evidence',
    scope: 'read',
    input: { eventIds: 'string[]' },
    run: ({ twin }, i) => {
      const ids = i.eventIds as string[]
      const ev = twin.ingest.economicEvents.filter((e) => ids.includes(e.id))
      return { output: { evidence: ev.map((e) => ({ id: e.id, evidence: e.evidence, sources: e.sourceRecordIds, state: e.state })) }, citations: ev.flatMap((e) => e.sourceRecordIds) }
    },
  },
  {
    name: 'get_data_health',
    scope: 'read',
    input: {},
    run: ({ twin }) => {
      const merged = twin.ingest.decisions.filter((d) => d.outcome === 'merged' && !d.rule.startsWith('R0'))
      return { output: { records: twin.ingest.records.length, economicEvents: twin.ingest.economicEvents.length, merged: merged.length, review: twin.ingest.reviewQueue.length, stale: twin.ingest.records.filter((r) => r.freshness === 'stale').length, synthetic: true }, citations: merged.map((m) => m.sourceRecordId) }
    },
  },
  {
    name: 'list_recoverable_items',
    scope: 'read',
    input: {},
    run: ({ twin, eligibility }) => ({ output: { items: twin.interventions.map((i) => ({ id: i.id, name: i.name, kind: i.kind, eligibility: eligibility[i.id], requires: i.requires, event: i.originalEventId })) }, citations: twin.interventions.map((i) => i.originalEventId ?? i.id) }),
  },
  {
    name: 'preview_recovery_impact',
    scope: 'simulate',
    input: { ids: 'string[]' },
    run: ({ twin }, i) => {
      const p = evaluatePlan(twin, i.ids as string[])
      return { output: { plan: p.key, low: E(p.path.low), gap: E(p.path.reserveGap), cost: E(p.costMinor), ending: E(p.path.ending), state: 'conditional — no actual mutation' }, citations: p.effects.map((e) => e.id) }
    },
  },
  {
    name: 'create_scenario',
    scope: 'simulate',
    input: { ids: 'string[]' },
    run: ({ twin }, i) => {
      const p = evaluatePlan(twin, i.ids as string[], { state: 'scenario' })
      return { output: { scenarioId: `SCN-${p.key}`, baseVersion: twin.fixture.id, low: E(p.path.low), isolated: true }, citations: p.effects.map((e) => e.id) }
    },
  },
  {
    name: 'compare_scenarios',
    scope: 'simulate',
    input: {},
    run: ({ twin, eligibility }) => {
      const o = oracle(twin, eligibleIds(twin, eligibility))
      const alts = alternatives(o.all, null)
      return { output: { table: o.all.map((p) => ({ plan: p.key, low: E(p.path.low), gap: E(p.path.reserveGap), cost: E(p.costMinor) })), alternatives: alts.map((a) => ({ id: a.id, plan: a.plan.key })) }, citations: o.all.map((p) => p.key) }
    },
  },
  {
    name: 'optimize_plan',
    scope: 'simulate',
    input: {},
    run: ({ twin, eligibility, highs }) => {
      const el = eligibleIds(twin, eligibility)
      const ex = twin.interventions.filter((i) => !el.includes(i.id)).map((i) => ({ id: i.id, reason: eligibility[i.id] }))
      if (!highs) return { output: { strict: 'UNKNOWN', diagnostic: 'UNKNOWN', selected: [], note: 'Solver not loaded' }, citations: [] }
      const s = solveMilp(highs, twin, el, 'strict', ex)
      const d = solveMilp(highs, twin, el, 'diagnostic', ex)
      const best = evaluatePlan(twin, d.selected)
      const v = verifyPlan(twin.fixture, best, { targetMet: d.targetMet })
      return { output: { strict: s.status, diagnostic: d.status, selected: d.selected, targetMet: d.targetMet, partial: d.partial, low: E(best.path.low), gap: E(best.path.reserveGap), cost: E(best.costMinor), verified: v.ok, ms: Math.round(s.elapsedMs + d.elapsedMs) }, citations: [s.runId, d.runId] }
    },
  },
  {
    name: 'stress_plan',
    scope: 'simulate',
    input: { ids: 'string[]' },
    run: ({ twin }, i) => {
      const r = runStress(twin, i.ids as string[])
      return { output: { cases: r.map((c) => ({ id: c.id, title: c.title, applicable: c.applicable, low: E(c.low), gap: E(c.gap) })) }, citations: r.map((c) => c.id) }
    },
  },
  {
    name: 'draft_reminder',
    scope: 'draft',
    input: { invoice: 'string' },
    run: (_c, i) => ({ output: { draft: `Reminder draft for ${i.invoice}`, sent: false, note: 'Draft only. Requires owner approval; never sent in demo.' }, citations: [i.invoice as string] }),
  },
  {
    name: 'prepare_invoice',
    scope: 'draft',
    input: { customer: 'string' },
    run: (_c, i) => ({ output: { draft: `Invoice draft for ${i.customer}`, issued: false }, citations: [] }),
  },
  {
    name: 'request_supplier_change',
    scope: 'draft',
    input: { bill: 'string', newDay: 'number' },
    run: (_c, i) => ({ output: { draft: `Supplier change request ${i.bill} → D${i.newDay}`, submitted: false, requires: 'valid supplier agreement' }, citations: [i.bill as string] }),
  },
]

export interface ToolCall {
  id: string
  tool: string
  persona: string
  input: Record<string, unknown>
  output: Record<string, unknown> | null
  citations: string[]
  status: 'completed' | 'denied' | 'error'
  ms: number
  error?: string
}

let callSeq = 0

export function callTool(ctx: ToolCtx, persona: string, allowed: Scope[], name: string, input: Record<string, unknown>): ToolCall {
  const id = `TC-${++callSeq}`
  const t0 = performance.now()
  const def = TOOLS.find((t) => t.name === name)
  const fail = (status: ToolCall['status'], error: string): ToolCall => ({ id, tool: name, persona, input, output: null, citations: [], status, ms: performance.now() - t0, error })
  if (!def) return fail('error', 'Unknown tool')
  if (!allowed.includes(def.scope)) return fail('denied', `Scope '${def.scope}' not authorized for ${persona}`)
  for (const [k, ty] of Object.entries(def.input)) {
    const v = input[k]
    const ok = ty === 'string[]' ? Array.isArray(v) && v.every((x) => typeof x === 'string') : typeof v === ty
    if (!ok) return fail('error', `Schema: '${k}' must be ${ty}`)
  }
  for (const k of Object.keys(input)) if (!(k in def.input)) return fail('error', `Schema: unexpected field '${k}'`)
  try {
    const r = def.run(ctx, input)
    return { id, tool: name, persona, input, output: r.output, citations: r.citations, status: 'completed', ms: performance.now() - t0 }
  } catch (e) {
    return fail('error', String(e))
  }
}
