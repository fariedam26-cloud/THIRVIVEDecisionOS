// Original module traceability (IDs 1–30 and 36; 31–35 intentionally do not exist) + extensions N01–N10.
export type TraceStatus = 'Implemented' | 'Implemented (synthetic/simulated)' | 'Partial' | 'Planned'

export interface TraceRow {
  id: string
  name: string
  stage: string
  status: TraceStatus
  where: string
  evidence: string
}

export const MODULES: TraceRow[] = [
  { id: '1', name: 'Private Business Workspace', stage: 'A/B', status: 'Partial', where: 'Workspace view; store', evidence: 'Single synthetic owner persona, confirmed policy POL-1, language/accessibility prefs. No auth, roles or tenants (pilot).' },
  { id: '2', name: 'Financial Digital Twin / Cash World', stage: 'A', status: 'Implemented', where: 'src/core/twin.ts; src/world/*', evidence: 'R3F world: Cash Core height = closing on selected day; one packet per cash event; selectable meshes; dependencies via chain reaction.' },
  { id: '3', name: 'Cash Now (13 weeks, daily)', stage: 'A', status: 'Implemented', where: 'src/core/cashPath.ts', evidence: '91 daily closings + 13 weekly aggregates; fixture parity 9/9 rows (tests/core.check.ts).' },
  { id: '4', name: 'Cash Ahead (12 months)', stage: 'B', status: 'Partial', where: 'src/d3-baseline/engine/cashAhead.ts', evidence: 'D3 12-month engine retained and regression-checked (2 checks pass); not wired to the TV-PYC-91 fixture (91-day horizon only).' },
  { id: '5', name: 'Strategic Outlook (24–36 months)', stage: 'C', status: 'Planned', where: '—', evidence: 'Not in competition slice.' },
  { id: '6', name: 'Why / Causal Intelligence', stage: 'A', status: 'Implemented', where: 'Inspector (Core/Event detail)', evidence: 'Result → drivers → events → source records → assumptions; labeled accounting attribution, not causal proof.' },
  { id: '7', name: 'Evidence Layer', stage: 'A/B', status: 'Implemented (synthetic/simulated)', where: 'src/core/ingest.ts; Evidence view', evidence: 'Immutable raw records with sha256, provenance, freshness, access scope. Synthetic sources only.' },
  { id: '8', name: 'Data Health', stage: 'A', status: 'Implemented', where: 'Evidence view; get_data_health tool', evidence: 'Merged/review/stale counts, review queue prioritized by forecast impact; ambiguous records excluded until resolved.' },
  { id: '9', name: 'Revenue Leakage Intelligence', stage: 'A/B', status: 'Partial', where: 'Strategy Explorer (Recover)', evidence: 'Customer A acceleration with entitlement dedup; no billing/deposit leakage detection on this fixture.' },
  { id: '10', name: 'Recovery Intelligence', stage: 'A', status: 'Implemented', where: 'Intervention A; list_recoverable_items / preview_recovery_impact', evidence: 'Eligible amount, timing, source, prerequisite, permitted action; A unavailable test T04.' },
  { id: '11', name: 'Cash Protection', stage: 'A', status: 'Implemented', where: 'Interventions B, C; verify.ts', evidence: 'Mandatory payroll/tax/operating fixed; independent check rejects moved mandatory events.' },
  { id: '12', name: 'Recovery + Protection Plan', stage: 'A', status: 'Implemented', where: 'governance.freezePlan; Ops view', evidence: 'Frozen against snapshot hash; Needs Refresh on eligibility/data change; stale-plan test.' },
  { id: '13', name: 'Scenario Simulator', stage: 'A', status: 'Implemented', where: 'Lab · Simulator', evidence: 'Private branch; dated effects; no actual mutation (T02, T10).' },
  { id: '14', name: 'Scenario Comparison', stage: 'A', status: 'Implemented', where: 'Lab · all subsets, parallel worlds, alternatives', evidence: 'Min, breach date, gap, cost, ending, stress; synced parallel 3D worlds.' },
  { id: '15', name: 'Optimization Engine', stage: 'A/B', status: 'Implemented', where: 'src/core/solver/*', evidence: 'HiGHS MILP lexicographic strict + diagnostic; exact oracle; D3 beam benchmark; statuses OPTIMAL/FEASIBLE/INFEASIBLE/UNKNOWN/TIME_LIMIT/ERROR.' },
  { id: '16', name: 'Funding Intelligence', stage: 'A/B', status: 'Partial', where: 'Intervention F', evidence: 'Hypothetical facility as separately labeled scenario with repayment D75; financing ≠ revenue. No term-sheet lifecycle.' },
  { id: '17', name: 'Decision Register', stage: 'A', status: 'Implemented', where: 'Ops view', evidence: 'Owner, timestamp, version, rationale, expected and actual result.' },
  { id: '18', name: 'Actions', stage: 'A', status: 'Implemented (synthetic/simulated)', where: 'governance.draftActions', evidence: 'Reminder, supplier request, internal task, facility draft. Demo-only.' },
  { id: '19', name: 'Action Intelligence', stage: 'A', status: 'Implemented', where: 'Ops · Action review', evidence: 'Exact payload, recipient, disclosure, reason, impact, prerequisites, payload hash before approval.' },
  { id: '20', name: 'Execution', stage: 'B', status: 'Implemented (synthetic/simulated)', where: 'governance.executeAction', evidence: 'Revalidates approval/revision/snapshot; demo outbox only; executed ≠ achieved (T08, T09).' },
  { id: '21', name: 'Outcomes', stage: 'A/B', status: 'Implemented (synthetic/simulated)', where: 'governance.reconcile; Ops · Outcome', evidence: 'Bank-feed-only verification; 25K planned vs 20K paid → 5K remaining; idempotent duplicates; attribution caveat.' },
  { id: '22', name: 'Learning Loop', stage: 'B/C', status: 'Partial', where: 'Ops · Decision memory', evidence: 'Records realization ratio from verified outcome; explicitly not auto-applied (n=1).' },
  { id: '23', name: 'Ask THIRVIVE', stage: 'A/B', status: 'Partial', where: 'AI HQ board (orchestrated tool calls)', evidence: 'One orchestrator over permissioned deterministic tools with citations; no free-text LLM chat in this slice.' },
  { id: '24', name: 'Specialized AI Agents', stage: 'A/B', status: 'Implemented (synthetic/simulated)', where: 'src/core/board.ts; tools.ts', evidence: 'Six personas, shared scoped tools, real calls; template narration labeled; no vote decides truth.' },
  { id: '25', name: 'Connections', stage: 'A/B', status: 'Planned', where: 'Evidence view (status list)', evidence: 'Manual fixture + synthetic bank feed only. No real connectors or keys.' },
  { id: '26', name: 'Privacy & Data Control', stage: 'B', status: 'Planned', where: 'Evidence view (status list)', evidence: 'Access scope recorded per record; no enforcement backend.' },
  { id: '27', name: 'Economic Event Intelligence', stage: 'A/B', status: 'Implemented', where: 'src/core/ingest.ts', evidence: 'Raw → normalize → identity resolution (R0–R4) → economic event → cash event; T07 dedup + review.' },
  { id: '28', name: 'Canonical Financial Model', stage: 'A/B', status: 'Implemented', where: 'src/core/types.ts; twin.ts', evidence: 'Integer minor units; events, interventions, policy, plans, actions, outcomes, evidence in one model.' },
  { id: '29', name: 'Business World Time Machine', stage: 'A/B', status: 'Implemented', where: 'Timeline; Expected/Scenario/Replay modes', evidence: 'Daily scrub D1–D91; actual vs expected vs scenario vs frozen replay distinct (T10).' },
  { id: '30', name: 'Change Intelligence', stage: 'A/B', status: 'Partial', where: 'Ops · re-forecast; Lab stale-solve notice', evidence: 'Explains post-settlement pressure shift and snapshot changes; no full version diff UI.' },
  { id: '36', name: 'MCP / External AI Access', stage: 'C', status: 'Planned', where: 'src/core/tools.ts (tool contracts)', evidence: 'Tool schemas/scopes exist in-app; no MCP server.' },
]

export const EXTENSIONS: TraceRow[] = [
  { id: 'N01', name: 'State detection', stage: 'A', status: 'Implemented', where: 'objective.ts', evidence: 'negative_projected_cash detected from measured path.' },
  { id: 'N02', name: 'Adaptive objective', stage: 'A', status: 'Implemented', where: 'objective.ts; Mission', evidence: 'protect_cash selected automatically with explanation.' },
  { id: 'N03', name: 'Constraint library', stage: 'A', status: 'Partial', where: 'milp.ts', evidence: 'Reserve, eligibility, conflicts, dependencies supported; fixture has no conflicts.' },
  { id: 'N04', name: 'Intervention discovery', stage: 'A', status: 'Partial', where: 'fixture interventions', evidence: 'Uses fixture-declared interventions; no automatic discovery from raw data.' },
  { id: 'N05', name: 'Formal solver', stage: 'A', status: 'Implemented', where: 'HiGHS MILP', evidence: 'Matches oracle on all tested eligibility sets.' },
  { id: 'N06', name: 'Business Decision Graph', stage: 'B', status: 'Planned', where: '—', evidence: '—' },
  { id: 'N07', name: 'Autonomous counterfactuals', stage: 'A', status: 'Implemented', where: 'alternatives.ts', evidence: 'Primary, lower-cost (bound), funding scenario.' },
  { id: 'N08', name: 'Stress/robust testing', stage: 'A', status: 'Implemented', where: 'stress.ts', evidence: '4 deterministic cases + seeded Monte Carlo (uncalibrated, labeled).' },
  { id: 'N09', name: 'Re-optimization', stage: 'A/B', status: 'Partial', where: 'Ops re-forecast; stale invalidation', evidence: 'Re-forecast after settlement; manual re-solve.' },
  { id: 'N10', name: 'Decision memory', stage: 'B', status: 'Partial', where: 'Ops · memory', evidence: 'Stores verified realization; not applied.' },
]
