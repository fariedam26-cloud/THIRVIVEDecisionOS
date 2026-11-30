// In-browser self tests (subset of tests/core.check.ts) so judges can verify the running build.
import { doubleCountViolations } from './cashPath.ts'
import { approveAction, bankReceipt, checkApproval, draftActions, executeAction, freezePlan, reconcile, snapshotHash } from './governance.ts'
import { solveMilp, type HighsLike } from './solver/milp.ts'
import { oracle } from './solver/oracle.ts'
import { verifyPlan } from './solver/verify.ts'
import { buildTwin, defaultEligibility, evaluatePlan } from './twin.ts'

export interface SelfTest {
  name: string
  ok: boolean
  detail: string
}

export function runSelfTests(highs: HighsLike, expectedCsv: string): SelfTest[] {
  const out: SelfTest[] = []
  const add = (name: string, ok: boolean, detail = '') => out.push({ name, ok, detail })
  const t = buildTwin()
  const K = (m: number) => m / 100
  const lines = expectedCsv.replace(/^\uFEFF/, '').trim().split(/\r?\n/)
  const head = lines[0].split(',')
  for (const line of lines.slice(1)) {
    const r = Object.fromEntries(line.split(',').map((v, i) => [head[i], v]))
    const p = evaluatePlan(t, r.selected === 'none' ? [] : r.selected.split('+'))
    const ok = K(p.path.low) === +r.minimum_egp && K(p.path.reserveGap) === +r.reserve_gap_egp && K(p.costMinor) === +r.economic_cost_egp && K(p.path.ending) === +r.ending_egp && verifyPlan(t.fixture, p).ok && doubleCountViolations(t.ingest.economicEvents, p.path.events).length === 0
    add(`Fixture ${r.selected}`, ok, `low ${K(p.path.low)} · gap ${K(p.path.reserveGap)} · cost ${K(p.costMinor)} · end ${K(p.path.ending)}`)
  }
  const s = solveMilp(highs, t, ['A', 'B', 'C'], 'strict')
  const d = solveMilp(highs, t, ['A', 'B', 'C'], 'diagnostic')
  add('T03 strict INFEASIBLE (HiGHS)', s.status === 'INFEASIBLE')
  add('T03 diagnostic ABC partial, gap 10000', d.selected.join('') === 'ABC' && d.partial && K(evaluatePlan(t, d.selected).path.reserveGap) === 10000)
  add('Oracle = HiGHS', oracle(t, ['A', 'B', 'C']).best.ids.join('') === d.selected.join(''))
  for (const [el, exp] of [[['B', 'C'], 'BC'], [['A', 'C'], 'AC']] as const) {
    const r = solveMilp(highs, t, [...el], 'diagnostic')
    add(`T0${exp === 'BC' ? 4 : 5} ${exp === 'BC' ? 'A' : 'B'} unavailable → ${exp}`, r.selected.join('') === exp)
  }
  const f = solveMilp(highs, t, ['A', 'B', 'C', 'F'], 'strict')
  add('T06 ABCF strict OPTIMAL, repayment D75', f.status === 'OPTIMAL' && evaluatePlan(t, ['A', 'B', 'C', 'F']).path.days[74].closing === evaluatePlan(t, ['A', 'B', 'C', 'F']).path.days[73].closing - 1_600_000)
  const el = defaultEligibility(t)
  const base = evaluatePlan(t, [])
  const plan = freezePlan(t, el, evaluatePlan(t, ['A', 'B', 'C']), base, [], 1, 'self-test')
  const snap = snapshotHash(t, el)
  const a = approveAction(draftActions(t, plan)[0], plan, 'self-test', 'owner', 'self-test')
  add('T09 edited payload invalidates approval', !checkApproval({ ...a, payload: { ...a.payload, amountMinor: 1 } }, plan, snap).valid)
  add('Stale snapshot invalidates approval', !checkApproval(a, plan, snapshotHash(t, { ...el, A: 'unavailable' })).valid)
  add('T08 execution does not change cash', executeAction(a, plan, snap).action.status === 'executed' && evaluatePlan(t, []).path.low === base.path.low)
  const rec = reconcile(t, bankReceipt(t, 20000, 40), a.id)
  add('T08 20000 verified, 5000 remaining', !('error' in rec) && rec.remainingMinor === 500_000)
  const t11 = solveMilp(highs, t, ['A', 'B', 'C'], 'diagnostic', [], { injectStatus: 'Time limit reached' })
  add('T11 timeout → no claim', t11.status === 'TIME_LIMIT' && t11.targetMet === null && t11.selected.length === 0)
  return out
}
