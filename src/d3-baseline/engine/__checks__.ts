// Engine invariant checks. Run: node src/engine/__checks__.ts
import { buildSeed } from '../data/seed/nileInk.ts'
import { makeEvent, replay, resultHashOf, verifyChain } from '../governance/audit.ts'
import { initialState, reduce } from '../governance/policy.ts'
import { sha256 } from '../governance/sha256.ts'
import type { AuditEvent, DomainEvent } from '../domain/types.ts'
import { cashAhead } from './cashAhead.ts'
import { cashNow } from './cashNow.ts'
import { drivers } from './drivers.ts'
import { optimize } from './optimize.ts'
import { detectRisks } from './risks.ts'
import { monteCarlo } from './simulate.ts'

let failed = 0
const check = (name: string, ok: boolean, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`)
  if (!ok) failed++
}
const egp = (n: number) => `EGP ${(n / 100).toLocaleString('en-US', { maximumFractionDigits: 0 })}`

const ds = buildSeed()
const now = cashNow(ds)

check('sha256 test vector', sha256('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
check(
  'closing = opening + in − out (every week)',
  now.weeks.every((w) => w.closing === w.opening + w.totalIn - w.totalOut),
)
check(
  'weeks chain (opening = previous closing)',
  now.weeks.every((w, i) => i === 0 || w.opening === now.weeks[i - 1].closing),
)
check('week 7 breaches the minimum cash buffer', now.breachWeeks.includes(6), `W7 close ${egp(now.weeks[6].closing)} vs min ${egp(now.minCash)}`)
check('week 7 is the low point', now.minWeek === 6)
check('only week 7 breaches', now.breachWeeks.length === 1, `breach weeks: ${now.breachWeeks.map((w) => w + 1).join(',')}`)
check('determinism (same inputs, same output)', JSON.stringify(cashNow(ds).weeks.map((w) => w.closing)) === JSON.stringify(now.weeks.map((w) => w.closing)))

const payrollGross = ds.employees.reduce((s, e) => s + e.monthlyGross, 0)
check('payroll ≈ EGP 1.9M / month', Math.abs(payrollGross - 190_000_000) < 1_000_000, egp(payrollGross))

const ahead = cashAhead(ds)
check('cash ahead: 12 months', ahead.months.length === 12)
check(
  'cash ahead: closing chain',
  ahead.months.every((m, i) => i === 0 || m.opening === ahead.months[i - 1].closing),
)

const risks = detectRisks(ds)
check(
  'risks: min cash breach detected',
  risks.some((r) => r.kind === 'min_cash' && r.severity === 'breach'),
)
check(
  'risks: concentration > 30% detected',
  risks.some((r) => r.kind === 'concentration'),
  String(risks.find((r) => r.kind === 'concentration')?.params.share ?? ''),
)
check(
  'risks: each has 1–4 interventions',
  risks.every((r) => r.interventions.length >= 1 && r.interventions.length <= 4),
)
console.log('      risks:', risks.map((r) => `${r.kind}(${r.severity})`).join(', '))

const t0 = performance.now()
const mc1 = monteCarlo(ds, [], 1000, 42)
const t1 = performance.now()
const mc2 = monteCarlo(ds, [], 1000, 42)
check('monte carlo: deterministic for fixed seed', JSON.stringify(mc1.bands) === JSON.stringify(mc2.bands), `${Math.round(t1 - t0)} ms / 1000 runs`)
check(
  'monte carlo: P10 ≤ P50 ≤ P90',
  mc1.bands.every((b) => b.p10 <= b.p50 && b.p50 <= b.p90),
)
check('monte carlo: breach probability in (0,1]', mc1.breachProb > 0 && mc1.breachProb <= 1, `${Math.round(mc1.breachProb * 100)}%`)

const demo = [
  {
    id: 'd1',
    kind: 'collect_early' as const,
    invoiceIds: risks[0].interventions
      .filter((i) => i.kind === 'collect_early')
      .flatMap((i) => (i.lever.kind === 'collect_early' ? i.lever.invoiceIds : []))
      .slice(0, 2),
    discountPct: 2,
    date: '2026-01-22',
  },
  { id: 'd2', kind: 'defer_hire' as const, hireId: 'h-motion', months: 2 },
]
const fixed = cashNow(ds, demo)
check('demo plan (collect 2 early + defer hire) resolves breach', fixed.breachWeeks.length === 0, `min ${egp(fixed.minClosing)} in W${fixed.minWeek + 1}`)

const t2 = performance.now()
const opt = optimize(ds, [], 'max_min_cash', { noLayoffs: true, maxCost: 15_000_000, minServiceLevel: 0.8 })
check('optimizer: returns up to 3 plans', opt.plans.length > 0 && opt.plans.length <= 3, `${Math.round(performance.now() - t2)} ms`)
check('optimizer: best plan is breach-free', opt.plans[0]?.breachFree === true, opt.plans[0]?.interventions.map((i) => i.id).join(' + '))
check(
  'optimizer: respects no-layoffs',
  opt.plans.every((p) => p.interventions.every((i) => i.kind !== 'reduce_headcount')),
)
const infeasible = optimize(ds, [], 'max_min_cash', { noLayoffs: true, maxCost: 0, minServiceLevel: 1 })
check('optimizer: infeasible constraints reported', !infeasible.feasible && infeasible.binding !== null, `binding: ${infeasible.binding}`)

const d = drivers(ds)
check('drivers: sensitivities computed', d.sensitivities.length >= 5)

// audit chain + replay
const evs: AuditEvent[] = []
let st = initialState(ds)
const push = (p: DomainEvent, ts: number) => {
  st = reduce(st, p)
  evs.push(makeEvent(evs[evs.length - 1], p, { type: 'user', id: 'p-omar' }, ts, resultHashOf(st)))
}
push({ type: 'policy.updated', minCash: 120_000_000 }, 1)
push({ type: 'scenario.saved', scenario: { id: 's1', name: 'x', levers: demo, createdAt: 2, seed: 42 } }, 2)
check('audit: chain verifies', verifyChain(evs).ok)
check('audit: replay matches recorded result hash', replay(ds, evs, 2).match)
const tampered = evs.map((e, i) => (i === 0 ? { ...e, payload: { type: 'policy.updated' as const, minCash: 1 } } : e))
check('audit: tamper detected', !verifyChain(tampered).ok)

if (failed) {
  console.log(`\n${failed} check(s) failed`)
  process.exit(1)
}
console.log('\nAll engine checks passed')
