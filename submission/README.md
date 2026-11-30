# THIRVIVE Next — candidate `next-make-c07`

| Field | Value |
|---|---|
| Concept | **C · Living Business Universe** (D7-inspired genuine 3D; maps to optional Next-07): City ↔ AI HQ ↔ Decision Lab in one R3F world |
| Base | D3 `allemnytech-star/ProfessionalFinancialDecisionGame2` @ `a2c12b276f86c48930652736d8c18c3a6a23f3be` (engine vendored byte-identical in `src/d3-baseline/`) |
| Candidate source | This isolated Figma Make project (bootstrap `b4cb9c1`); commit hash = the Make version created for this delivery |
| Preview | The Make preview of this project. No independent public deployment was made (not authorized). |
| Build | `pnpm install && pnpm typecheck && pnpm build` |
| Tests | `pnpm test` (fixture verifier + 25 D3 checks + 70 CORE checks) · `pnpm solver:report` · `pnpm traceability:csv` |
| E2E (optional) | `tests/e2e/*.mjs` need `playwright-core` + a Chromium binary (run outside the project) |
| Data | Synthetic fixture TV-PYC-91-v1 only, read from the unmodified `reference/Financial_Tests/` |

## Concept
One living city: the **Cash Core** tower rises and falls with the closing balance of the selected day, and the gold reserve ring shows the EGP 30,000 policy. Every dated cash event is one packet travelling between its district and the core. The **AI Headquarters** pavilion in the same world holds six specialists. Their monitors reflect real tool-call status. The **Decision Lab** places baseline and plan in two synchronized worlds that share the same day and camera.
- Advantages: one model drives every pixel. The solver is formal (HiGHS) and checked against an exhaustive oracle. Trust gates are hard: payload-hash approvals, stale-plan invalidation, bank-only outcomes.
- Risks: largest scope of the four concepts; procedural geometry rather than licensed GLB assets; client-side only.

## Architecture (one canonical model)
`src/core/` holds pure TypeScript shared by the UI, the AI tools, the Node tests and the report:
`ingest.ts` (raw → identity resolution → economic events) · `cashPath.ts` (daily C(t), reversal/reinsertion/fees/repayment, no-double-count invariant) · `twin.ts` · `objective.ts` (N01/N02) · `solver/milp.ts` (HiGHS lexicographic strict + diagnostic) · `solver/oracle.ts` · `solver/beam.ts` (D3 benchmark) · `solver/verify.ts` (independent recomputation from raw JSON) · `stress.ts` · `alternatives.ts` · `governance.ts` · `audit.ts` · `tools.ts` + `board.ts` (six personas, scoped tools, template narration labeled).
UI: `src/world/` (R3F scene, DOM label projector, on-demand rendering), `src/views/` (Cash World, Mission, Lab, HQ, Operations, Evidence, Workspace), EN/AR + RTL in `src/i18n.ts`.

## Key results (TV-PYC-91-v1)
Baseline low −35,000 on D40 (W6), reserve gap 65,000. **Strict reserve target: INFEASIBLE** (HiGHS, confirmed by the oracle over 8 subsets). Diagnostic optimum is **A+B+C**: low +20,000, **remaining gap 10,000**, cost 1,100. It is marked PARTIAL; no success is declared. With A unavailable the optimum is B+C (−5,000); with B unavailable it is A+C (+2,000). With F enabled as a scenario, ABCF is OPTIMAL at +35,000, repaying 16,000 on D75. See `solver_result*.json`.

## Evidence index
`acceptance_gates.csv` · `evaluation_scorecard.csv` (provisional self-assessment) · `mission_test_results.csv` (T01–T12 PASS, T13 NOT TESTED) · `original_module_traceability.csv` · `donor_file_mapping.csv` · `reference_access_log.csv` · `logs/` · `screenshots/` (desktop 1440×900 and mobile 390×844: live, inspector, mission, lab/solver, compare, HQ, approval, outcome, replay, table, Arabic, no-WebGL).

## Measured performance (honest scope)
Environment: container with 6-core AMD EPYC, Chromium 156 headless, **SwiftShader software WebGL, no GPU**. Production build: DOMContentLoaded ~0.3 s, canvas visible ~0.6–0.75 s, 1.6 MB transferred on first load (the 1.37 MB-gzip HiGHS WASM loads only on first solve). Solve click → verified result 0.5–0.7 s including the WASM load. Software-GL frame rate is 6–18 fps and day-scrub latency 0.12–0.64 s; neither represents GPU devices. **Real-device FPS: NOT TESTED.**

## Added / merged / replaced
- **Added:** daily canonical twin with dated event identity; HiGHS MILP + oracle + independent verifier; strict/diagnostic statuses incl. TIME_LIMIT/UNKNOWN; stress + seeded MC; autonomous alternatives; tool-grounded AI Board with dissent; payload-hash approvals; bank-only outcome reconciliation; replay hash; in-browser self tests; DOM label projector.
- **Merged:** D2 Evidence Vault/Action Depot become contextual buildings over shared services; D1/D6 inspectors merge into one inspector with chain reaction; live/sim/replay become Expected/Scenario/Replay modes.
- **Replaced:** image/pseudo-3D (D6/D7) → genuine R3F; D3 weekly path → daily path (D3 retained as regression suite); timer-driven/manually confirmed outcomes (D5/D6) → independent evidence only; standalone configuration → confirmed policy + contextual questions.
- **Removed:** nothing from the module inventory; modules not built are listed as Planned.

## Known limitations
Client-side only (no server authority, tenants, RBAC or durable audit anchoring). Settlement is synthetic and judge-entered. Interventions come from the fixture, not discovered automatically. The MILP covers binary moves on fixed dates. Monte Carlo distributions are illustrative and uncalibrated. Cash Ahead (12-month) exists only in the D3 regression engine; the Strategic Outlook, connectors, privacy controls and MCP are Planned. Some long-form evidence and log strings are English-only. No GLB assets or bloom. Not user-tested. G01 note: no `feature/next-*` git branch was created inside the Make workspace, whose history is platform-managed.

## Next steps
1. Move CORE behind a FastAPI/HiGHS service with tenant-scoped storage and server-side approvals.
2. Extend the MILP to variable dates z(i,t), partial amounts and conflict/dependency libraries; benchmark scale.
3. Wire Cash Ahead to the canonical model.
4. Measure FPS on reference mid-range hardware; add LOD/GLB assets and optional bloom.
5. Run a full screen-reader audit and complete Arabic coverage.
6. Run 3D vs 2D comprehension tests with pilot owners.
