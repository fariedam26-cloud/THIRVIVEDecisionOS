// Writes submission/solver_result*.json from the same CORE used by the app.
import fs from 'node:fs'
import loadHighs from 'highs'
import { solverReport } from '../src/core/report.ts'
import { beamSearch } from '../src/core/solver/beam.ts'
import { solveMilp } from '../src/core/solver/milp.ts'
import { oracle } from '../src/core/solver/oracle.ts'
import { buildTwin, defaultEligibility, eligibleIds } from '../src/core/twin.ts'
import type { Eligibility } from '../src/core/types.ts'

const highs = await loadHighs()
const t = buildTwin()
fs.mkdirSync(new URL('../submission/', import.meta.url), { recursive: true })
const cases: [string, Eligibility][] = [
  ['solver_result.json', defaultEligibility(t)],
  ['solver_result_A_unavailable.json', { ...defaultEligibility(t), A: 'unavailable' }],
  ['solver_result_B_unavailable.json', { ...defaultEligibility(t), B: 'unavailable' }],
  ['solver_result_F_enabled.json', { ...defaultEligibility(t), F: 'eligible' }],
]
for (const [file, el] of cases) {
  const ids = eligibleIds(t, el)
  const ex = t.interventions.filter((i) => !ids.includes(i.id)).map((i) => ({ id: i.id, reason: el[i.id] }))
  const s = solveMilp(highs, t, ids, 'strict', ex)
  const d = solveMilp(highs, t, ids, 'diagnostic', ex)
  const r = solverReport(t, el, s, d, oracle(t, ids, ex), beamSearch(t, ids))
  fs.writeFileSync(new URL(`../submission/${file}`, import.meta.url), JSON.stringify({ generatedBy: 'tests/solverReport.ts', solver: 'highs-js 1.16.0 (HiGHS WebAssembly)', ...r }, null, 2))
  console.log(`${file}: strict ${s.status}, diagnostic ${d.status} ${d.selected.join('+')}, gap ${r.selectedPlan.reserveGap}, verified ${r.selectedPlan.independentVerification.ok}`)
}
