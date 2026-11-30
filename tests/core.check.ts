// THIRVIVE CORE checks: fixture parity with expected_results.csv + mission tests T01–T11.
// Run: pnpm test  (or node --experimental-strip-types tests/core.check.ts)
import fs from 'node:fs'
import loadHighs from 'highs'
import { doubleCountViolations } from '../src/core/cashPath.ts'
import { ambiguousRecordForA, fixtureRecords } from '../src/core/ingest.ts'
import { approveAction, bankReceipt, checkApproval, draftActions, executeAction, freezePlan, reconcile, snapshotHash } from '../src/core/governance.ts'
import { detectState } from '../src/core/objective.ts'
import { beamSearch } from '../src/core/solver/beam.ts'
import { solveMilp } from '../src/core/solver/milp.ts'
import { oracle } from '../src/core/solver/oracle.ts'
import { independentPath, verifyPlan } from '../src/core/solver/verify.ts'
import { runStress } from '../src/core/stress.ts'
import { runBoard } from '../src/core/board.ts'
import { buildTwin, defaultEligibility, defaultRecords, evaluatePlan } from '../src/core/twin.ts'
import { alternatives } from '../src/core/alternatives.ts'
import { appendAudit, verifyAudit } from '../src/core/audit.ts'

let failed = 0
let passed = 0
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`)
  ok ? passed++ : failed++
}
const K = (m: number) => m / 100

const t = buildTwin()
const highs = await loadHighs()
const el = defaultEligibility(t)

// ---- Fixture parity: all 9 rows of expected_results.csv
const csv = fs.readFileSync(new URL('../reference/Financial_Tests/expected_results.csv', import.meta.url), 'utf8').replace(/^\uFEFF/, '').trim().split(/\r?\n/)
const head = csv[0].split(',')
for (const line of csv.slice(1)) {
  const r = Object.fromEntries(line.split(',').map((v, i) => [head[i], v]))
  const ids = r.selected === 'none' ? [] : r.selected.split('+')
  const p = evaluatePlan(t, ids)
  const ok =
    K(p.path.low) === +r.minimum_egp &&
    p.path.lowDay === +r.first_low_day &&
    (r.first_breach_day === '' ? p.path.firstBreachDay === null : p.path.firstBreachDay === +r.first_breach_day) &&
    K(p.path.negativeShortfall) === +r.negative_shortfall_egp &&
    K(p.path.reserveGap) === +r.reserve_gap_egp &&
    K(p.costMinor) === +r.economic_cost_egp &&
    K(p.path.ending) === +r.ending_egp &&
    String(p.targetMet ? 'True' : 'False') === r.reserve_feasible
  check(`fixture row ${r.selected}`, ok, `low ${K(p.path.low)} gap ${K(p.path.reserveGap)} cost ${K(p.costMinor)} end ${K(p.path.ending)}`)
  check(`independent verifier agrees ${r.selected}`, verifyPlan(t.fixture, p).ok)
  check(`no double count ${r.selected}`, doubleCountViolations(t.ingest.economicEvents, p.path.events).length === 0)
}

// ---- T01 baseline
const base = evaluatePlan(t, [])
check('T01 opening 240000, first breach D40 (W6), min −35000, gap 65000', K(base.path.opening) === 240000 && base.path.firstBreachDay === 40 && base.path.days[39].week === 6 && K(base.path.low) === -35000 && K(base.path.reserveGap) === 65000)
check('T01 cash ≥ reserve on D1–D39', base.path.days.slice(0, 39).every((d) => d.closing >= t.policy.reserveMinor))
const det = detectState(base.path, t.policy, el, t.ingest, t.fixture.start_date)
check('N01/N02 automatic objective = protect_cash (negative projected cash)', det.state === 'negative_projected_cash' && det.objectiveId === 'protect_cash')

// ---- T02 compare A+B, original unchanged
const before = JSON.stringify(evaluatePlan(t, []).path.days.map((d) => d.closing))
const ab = evaluatePlan(t, ['A', 'B'], { state: 'scenario' })
check('T02 A+B min 8000 gap 22000 cost 1100', K(ab.path.low) === 8000 && K(ab.path.reserveGap) === 22000 && K(ab.costMinor) === 1100)
check('T02 original path unchanged after scenario', JSON.stringify(evaluatePlan(t, []).path.days.map((d) => d.closing)) === before)

// ---- T03 optimize original
const s3 = solveMilp(highs, t, ['A', 'B', 'C'], 'strict')
const d3 = solveMilp(highs, t, ['A', 'B', 'C'], 'diagnostic')
check('T03 HiGHS strict INFEASIBLE', s3.status === 'INFEASIBLE' && s3.targetMet === false, s3.proof)
check('T03 HiGHS diagnostic OPTIMAL ABC, partial, target unmet', d3.status === 'OPTIMAL' && d3.selected.join('') === 'ABC' && d3.partial && d3.targetMet === false)
const pABC = evaluatePlan(t, d3.selected)
check('T03 ABC min 20000 gap 10000 cost 1100', K(pABC.path.low) === 20000 && K(pABC.path.reserveGap) === 10000 && K(pABC.costMinor) === 1100)
const o3 = oracle(t, ['A', 'B', 'C'])
check('Oracle agrees with HiGHS (strict + diagnostic)', o3.strict.status === 'INFEASIBLE' && o3.best.ids.join('') === d3.selected.join(''))
const b3 = beamSearch(t, ['A', 'B', 'C'])
check('Beam benchmark never claims infeasible/optimal', b3.status === 'UNKNOWN' && b3.mode === 'heuristic', `best ${b3.best.key}, ${b3.explored} explored`)
check('Independent verification blocks false success claim', !verifyPlan(t.fixture, pABC, { targetMet: true }).ok && verifyPlan(t.fixture, pABC, { targetMet: false }).ok)

// ---- T04/T05 availability
for (const [elig, exp, low, gap] of [[['B', 'C'], 'BC', -5000, 35000], [['A', 'C'], 'AC', 2000, 28000]] as const) {
  const ex = ['A', 'B', 'C'].filter((x) => !(elig as readonly string[]).includes(x)).map((id) => ({ id, reason: 'unavailable' }))
  const d = solveMilp(highs, t, [...elig], 'diagnostic', ex)
  const s = solveMilp(highs, t, [...elig], 'strict', ex)
  const p = evaluatePlan(t, d.selected)
  check(`T0${exp === 'BC' ? 4 : 5} ${ex[0].id} unavailable → ${exp} min ${low} gap ${gap}; strict infeasible`, d.selected.join('') === exp && K(p.path.low) === low && K(p.path.reserveGap) === gap && s.status === 'INFEASIBLE' && !d.selected.includes(ex[0].id))
}

// ---- T06 optional facility
const s6 = solveMilp(highs, t, ['A', 'B', 'C', 'F'], 'strict')
const p6 = evaluatePlan(t, ['A', 'B', 'C', 'F'], { state: 'scenario' })
check('T06 ABCF strict OPTIMAL (target met) min 35000 gap 0 cost 2100', s6.status === 'OPTIMAL' && s6.selected.join('') === 'ABCF' && K(p6.path.low) === 35000 && K(p6.costMinor) === 2100)
check('T06 repayment 16000 on D75', p6.path.days[74].closing === p6.path.days[73].closing - 1_600_000)
check('T06 F disabled by default', el.F === 'disabled')
check('T06 no actual mutation', JSON.stringify(evaluatePlan(t, []).path.days.map((d) => d.closing)) === before)
const alts = alternatives(o3.all, p6)
check('N07 alternatives: primary ABC, lower-cost A+C, funding scenario-only', alts.find((a) => a.id === 'primary')?.plan.key === 'A+B+C' && alts.find((a) => a.id === 'lower_cost')?.plan.key === 'A+C' && alts.find((a) => a.id === 'funding')?.scenarioOnly === true)

// ---- T07 dedup
const dupRecords = [...defaultRecords(), fixtureRecords(t.fixture).find((r) => r.id.endsWith('AR-A-49'))!, ambiguousRecordForA(t.fixture)]
const t7 = buildTwin(dupRecords)
check('T07 one economic event for AR-A-49 (3 representations)', t7.ingest.economicEvents.filter((e) => e.id === 'AR-A-49').length === 1 && t7.ingest.economicEvents.length === 11)
check('T07 same cash path', JSON.stringify(evaluatePlan(t7, []).path.days.map((d) => d.closing)) === before)
check('T07 ambiguous link goes to review', t7.ingest.reviewQueue.some((r) => r.id === 'SRC-EMAIL-PO-55'))

// ---- Governance: freeze, approve, T09 invalidation, stale plan, T08 execution vs outcome
const plan = freezePlan(t, el, pABC, base, [s3.runId, d3.runId], 1, 'T+0')
check('Plan status PARTIAL_TARGET_UNMET with 10000 unmet gap', plan.status === 'PARTIAL_TARGET_UNMET' && K(plan.unmetGap) === 10000)
const snap = snapshotHash(t, el)
let acts = draftActions(t, plan)
check('Action drafts for A, B, C (demo-only)', acts.map((a) => a.interventionId).join('') === 'ABC' && acts.every((a) => a.demoOnly && a.status === 'ready'))
const aA = approveAction(acts[0], plan, 'Owner (synthetic)', 'owner', 'T+1')
check('Approval valid for exact payload', checkApproval(aA, plan, snap).valid)
const tampered = { ...aA, payload: { ...aA.payload, amountMinor: 3_000_000 } }
const ex9 = executeAction(tampered, plan, snap)
check('T09 modified payload invalidates approval; execution refused', !checkApproval(tampered, plan, snap).valid && ex9.error !== null && ex9.action.status === 'approved')
const tampered2 = { ...aA, payload: { ...aA.payload, recipient: 'someone@else.example' } }
check('T09 modified recipient invalidates approval', !checkApproval(tampered2, plan, snap).valid)
const staleSnap = snapshotHash(t, { ...el, A: 'unavailable' })
check('Stale plan: eligibility change invalidates approval', !checkApproval(aA, plan, staleSnap).valid && staleSnap !== snap)
const exA = executeAction(aA, plan, snap)
check('T08 execution simulated; status executed ≠ achieved', exA.error === null && exA.action.status === 'executed' && exA.action.outcome === 'pending')
check('T08 sent does not change actual cash', JSON.stringify(evaluatePlan(t, []).path.days.map((d) => d.closing)) === before)
const rec = reconcile(t, bankReceipt(t, 20000, 40), exA.action.id)
check('T08 receipt 20000 verified, 5000 remains, partial', !('error' in rec) && K(rec.verifiedMinor) === 20000 && K(rec.remainingMinor) === 5000 && rec.status === 'partial')
check('T08 non-bank evidence cannot verify cash', 'error' in reconcile(t, { ...bankReceipt(t, 20000, 40), system: 'crm' }, 'x'))
if (!('error' in rec)) {
  const after = evaluatePlan(t, ['B', 'C'], { settlements: [rec.settlement] })
  check('N09 re-forecast after settlement: actual 20000 D40 + 5000 expected D49 → low 15000', K(after.path.low) === 15000 && K(after.path.reserveGap) === 15000)
  check('Settlement counted once', doubleCountViolations(t.ingest.economicEvents, after.path.events).length === 0)
}

// ---- T10 replay
const frozen = JSON.stringify(base.path.days.map((d) => d.closing))
evaluatePlan(t, ['A', 'B', 'C', 'F'], { state: 'scenario' })
check('T10 frozen original replays identically after scenarios', JSON.stringify(evaluatePlan(t, []).path.days.map((d) => d.closing)) === frozen && snapshotHash(t, el) === snap)

// ---- T11 timeout
const t11 = solveMilp(highs, t, ['A', 'B', 'C'], 'diagnostic', [], { injectStatus: 'Time limit reached' })
check('T11 TIME_LIMIT → no optimal/infeasible claim, no plan', t11.status === 'TIME_LIMIT' && t11.targetMet === null && t11.selected.length === 0 && t11.injected === true)
const t11b = solveMilp(highs, t, ['A', 'B', 'C'], 'strict', [], { injectStatus: 'Unknown' })
check('T11 UNKNOWN strict is not INFEASIBLE', t11b.status === 'UNKNOWN' && t11b.targetMet === null)

// ---- Stress, mandatory, audit, board
const st = runStress(t, ['A', 'B', 'C'])
check('Stress S1 partial A → low 15000', K(st.find((s) => s.id === 'S1')!.low) === 15000)
check('Stress S2 A fails → low −5000', K(st.find((s) => s.id === 'S2')!.low) === -5000)
check('Mandatory obligations never moved by any intervention', t.interventions.every((i) => !i.originalEventId || !t.ingest.economicEvents.find((e) => e.id === i.originalEventId)!.mandatory))
let log = appendAudit([], 'system', 'plan.frozen', { id: plan.id }, 'T+0')
log = appendAudit(log, 'owner', 'action.approved', { id: aA.id }, 'T+1')
check('Audit chain verifies; tamper detected', verifyAudit(log) && !verifyAudit([{ ...log[0], payload: { id: 'x' } }, log[1]]))
const calls = await runBoard({ twin: t, eligibility: el, highs }, () => {})
check('AI Board: 10 real tool calls, all completed', calls.length === 10 && calls.every((c) => c.status === 'completed'))
check('AI Board optimize_plan output equals solver', JSON.stringify(calls.find((c) => c.tool === 'optimize_plan')!.output!.selected) === '["A","B","C"]')
const ind = independentPath(t.fixture, ['A', 'B', 'C'])
check('Independent path (raw JSON) equals CORE', ind.low === 20000 && ind.ending === 68900)

console.log(`\n${passed} passed, ${failed} failed`)
if (failed) process.exit(1)
