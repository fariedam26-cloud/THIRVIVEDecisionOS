import { Download, FlaskConical, Play, ShieldAlert } from 'lucide-react'
import { useMemo, useState } from 'react'
import { alternatives } from '../core/alternatives.ts'
import { solverReport } from '../core/report.ts'
import { verifyPlan } from '../core/solver/verify.ts'
import { monteCarloPlan, runStress } from '../core/stress.ts'
import { evaluatePlan } from '../core/twin.ts'
import type { EligibilityStatus } from '../core/types.ts'
import { useL, useT } from '../i18n'
import { STATUS_COLOR, statusOf, useBaseline, useScenarioEval, useSnapshot, useTwin } from '../state/derived'
import { freezeSelected, runSolve, setEligibility, toggleScenario } from '../state/ops'
import { useApp } from '../state/store'
import { CashChart } from '../ui/CashChart'
import { egp, egpSigned, k, shortDate } from '../ui/format'
import { Mono, Notice, Section, SolverBadge, StateBadge, Stat } from '../ui/primitives'
import { ParallelWorlds } from './ParallelWorlds'

const KIND_LABEL = { recover: ['Recover', 'تحصيل'], protect: ['Protect', 'حماية'], adjust: ['Adjust', 'تعديل'], fund: ['Fund', 'تمويل'] } as const

function StrategyExplorer() {
  const { t, lang } = useT()
  const L = useL()
  const twin = useTwin()
  const s = useApp()
  return (
    <Section eyebrow={`05 · ${t('strategy')}`} title={L('Eligible interventions — each is a dated move of an existing event, never a new receipt', 'التدخلات المؤهلة — كل منها نقل مؤرخ لحدث قائم، وليس إيرادًا جديدًا')}>
      <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-2.5">
        {twin.interventions.map((iv) => {
          const el = s.eligibility[iv.id]
          const inScn = s.scenario.includes(iv.id)
          const opts: EligibilityStatus[] = iv.id === 'F' ? ['disabled', 'eligible'] : ['eligible', 'unavailable']
          return (
            <div key={iv.id} className={`rounded-xl border p-3 flex flex-col gap-2 ${inScn ? 'border-scenario/70 bg-scenario/5' : 'border-line'}`}>
              <div className="flex items-center justify-between">
                <span className="eyebrow">{KIND_LABEL[iv.kind][lang === 'ar' ? 1 : 0]} · {iv.id}</span>
                {iv.id === 'F' && <span className="chip text-watch !text-[10px]">{L('scenario only', 'سيناريو فقط')}</span>}
              </div>
              <div className="text-[13px] font-semibold leading-tight">{iv.name}</div>
              <div className="text-[11.5px] text-muted num leading-snug">
                {iv.originalEventId ? (
                  <>
                    {iv.originalEventId}: D{iv.oldDay} → D{iv.newDay}
                    <br />
                    {t('cost')} {egp(iv.costMinor, lang)} @ D{iv.costDay}
                  </>
                ) : (
                  <>
                    {L('Draw', 'سحب')} {egp(iv.drawMinor, lang)} @ D{iv.newDay}
                    <br />
                    {L('Repay', 'سداد')} {egp(iv.repaymentMinor, lang)} @ D{iv.repaymentDay}
                  </>
                )}
              </div>
              <div className="text-[11px] text-dim leading-snug">{L('Requires', 'يتطلب')}: {iv.requires}</div>
              <div className="flex rounded-lg border border-line p-0.5 text-[11.5px] mt-auto" role="radiogroup" aria-label={`${iv.id} ${t('status')}`}>
                {opts.map((o) => (
                  <button key={o} role="radio" aria-checked={el === o} onClick={() => setEligibility(iv.id, o)} className={`flex-1 rounded-md py-1 ${el === o ? (o === 'eligible' ? 'bg-safe/15 text-safe' : 'bg-critical/10 text-critical') : 'text-muted'}`}>
                    {o === 'eligible' ? t('eligible') : o === 'unavailable' ? t('unavailable') : t('disabled')}
                  </button>
                ))}
              </div>
              <button type="button" className={`btn !py-1 !text-[12px] justify-center ${inScn ? '!border-scenario text-scenario' : ''}`} disabled={el !== 'eligible'} onClick={() => toggleScenario(iv.id)} aria-pressed={inScn}>
                {inScn ? L('In private scenario ✓', 'ضمن السيناريو الخاص ✓') : L('Add to scenario', 'أضف إلى السيناريو')}
              </button>
            </div>
          )
        })}
        <div className="rounded-xl border border-dashed border-line p-3 flex flex-col gap-2">
          <span className="eyebrow">{L('Accept', 'قبول')}</span>
          <div className="text-[13px] font-semibold">{L('Accept the remaining gap', 'قبول الفجوة المتبقية')}</div>
          <p className="text-[11.5px] text-muted leading-snug">{L('Always available. Mandatory payroll, tax and operating obligations are fixed and are never relaxed to close a gap.', 'متاح دائمًا. الرواتب والضرائب والالتزامات التشغيلية ثابتة ولا تُخفف أبدًا لسد الفجوة.')}</p>
        </div>
      </div>
    </Section>
  )
}

function Simulator() {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const base = useBaseline()
  const sc = useScenarioEval()
  return (
    <Section
      eyebrow={`06 · ${t('simulate')}`}
      title={sc ? `${t('scenario')} ${sc.key}` : L('Private branch is empty — add interventions above', 'الفرع الخاص فارغ — أضف تدخلات أعلاه')}
      right={
        sc && (
          <button className="btn !py-1 !text-[12px]" onClick={() => s.set({ view: 'world', mode: 'scenario' })}>
            {L('Show in Cash World', 'اعرض في عالم النقد')}
          </button>
        )
      }
    >
      {sc ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label={t('low_point')} value={egp(sc.path.low, lang)} sub={`${egpSigned(sc.path.low - base.path.low, lang)} vs ${t('baseline')}`} color={STATUS_COLOR[statusOf(sc.path.low, sc.path.reserve)]} />
            <Stat label={t('reserve_gap')} value={egp(sc.path.reserveGap, lang)} color={sc.path.reserveGap ? STATUS_COLOR.pressure : STATUS_COLOR.safe} />
            <Stat label={t('cost')} value={egp(sc.costMinor, lang)} />
            <Stat label={t('ending')} value={egp(sc.path.ending, lang)} sub={L('fees & repayments included', 'شاملة الرسوم والسداد')} />
          </div>
          <CashChart series={[{ path: sc.path, color: '#B49CFF', label: t('scenario') }, { path: base.path, color: '#8fb0cc', dash: '4 4', label: t('baseline') }]} reserve={base.path.reserve} day={s.day} onDay={(d) => s.set({ day: d })} height={130} ariaLabel={t('simulate')} />
          <div>
            <div className="eyebrow mb-1">{L('Dated effects (reversal + reinsertion + later costs)', 'الآثار المؤرخة (عكس + إعادة إدراج + تكاليف لاحقة)')}</div>
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <tbody>
                  {sc.effects.map((e) => (
                    <tr key={e.id} className="border-b border-line/50">
                      <td className="py-1 pe-2 font-mono">{e.id}</td>
                      <td className="py-1 pe-2 num">D{e.day} · {shortDate(sc.path.days[e.day - 1].date, lang)}</td>
                      <td className="py-1 pe-2 text-muted">{e.origin}</td>
                      <td className="py-1 pe-2"><StateBadge state={e.state} /></td>
                      <td className={`py-1 num text-end ${e.amountMinor < 0 ? 'text-pressure' : 'text-safe'}`}>{egpSigned(e.amountMinor, lang)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Notice tone="info">{L('Scenario-only: the expected path and the actual ledger are not modified (scenario isolation).', 'سيناريو فقط: لا يتغير المسار المتوقع ولا الدفتر الفعلي (عزل السيناريو).')}</Notice>
        </div>
      ) : (
        <p className="text-[12.5px] text-muted">{L('Example: add A and B to compare A+B (expected low +8,000, gap 22,000, cost 1,100).', 'مثال: أضف A و B لمقارنة A+B.')}</p>
      )}
    </Section>
  )
}

function SolverPanel() {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const twin = useTwin()
  const snap = useSnapshot()
  const sol = s.solve
  const stale = sol && sol.snapshot !== snap
  const best = useMemo(() => (sol && sol.diagnostic.status === 'OPTIMAL' ? evaluatePlan(twin, sol.diagnostic.selected) : null), [sol, twin])
  const ver = useMemo(() => (best && sol ? verifyPlan(twin.fixture, best, { targetMet: sol.diagnostic.targetMet }) : null), [best, sol, twin])
  const exportJson = () => {
    if (!sol) return
    const r = solverReport(twin, s.eligibility, sol.strict, sol.diagnostic, sol.oracle, sol.beam)
    const blob = new Blob([JSON.stringify({ ...r, strictModelLP: sol.strict.model, diagnosticModelLP: sol.diagnostic.model }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `solver_result_${sol.eligible.join('') || 'none'}.json`
    a.click()
  }
  return (
    <Section
      eyebrow={`07 · ${t('compare')}`}
      title={L('Formal MILP (HiGHS) · exact oracle · beam benchmark', 'برمجة خطية صحيحة (HiGHS) · حصر دقيق · مرجع البحث الشعاعي')}
      right={
        <div className="flex gap-2 items-center">
          <label className="flex items-center gap-1.5 text-[11.5px] text-muted">
            <input type="checkbox" checked={s.injectTimeout} onChange={(e) => s.set({ injectTimeout: e.target.checked })} />
            {L('Inject timeout (test T11)', 'حقن مهلة (اختبار T11)')}
          </label>
          {sol && (
            <button className="btn !py-1 !text-[12px]" onClick={exportJson}>
              <Download size={13} /> JSON
            </button>
          )}
          <button className="btn btn-primary !py-1.5" onClick={() => runSolve()} disabled={s.solving}>
            <Play size={14} /> {s.solving ? t('solver_running') : t('run_solver')}
          </button>
        </div>
      }
    >
      {!sol && <p className="text-[12.5px] text-muted">{L('Lexicographic objective: (1) minimize maximum negative cash, (2) maximum reserve gap, (3) economic cost, (4) action count, (5) stable ID. Strict solve enforces C(t) ≥ 30,000 on all 91 days.', 'الهدف المعجمي: (1) تقليل أكبر نقد سالب، (2) أكبر فجوة احتياطي، (3) التكلفة، (4) عدد الإجراءات، (5) معرّف ثابت.')}</p>}
      {sol && (
        <div className="space-y-3">
          {stale && <Notice tone="warn">{t('needs_refresh')}: {L('eligibility or data changed since this run. Re-run before selecting a plan.', 'تغيرت الأهلية أو البيانات منذ هذا التشغيل. أعد التشغيل قبل اختيار خطة.')}</Notice>}
          {sol.strict.injected && <Notice tone="warn">{L('Injected solver status (test). No optimality or infeasibility is claimed and no plan is offered.', 'حالة محقونة للاختبار. لا ادعاء بالأمثلية أو عدم الجدوى ولا تُعرض خطة.')}</Notice>}
          <div className="grid md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-line p-3">
              <div className="flex items-center justify-between"><span className="eyebrow">{t('strict')}</span><SolverBadge status={sol.strict.status} /></div>
              <div className="text-[13px] mt-2">{sol.strict.status === 'INFEASIBLE' ? L('No subset of eligible actions keeps cash ≥ reserve on every day.', 'لا توجد مجموعة من الإجراءات المؤهلة تبقي النقد فوق الاحتياطي في كل يوم.') : sol.strict.status === 'OPTIMAL' ? `${L('Cheapest plan meeting the target', 'أرخص خطة تحقق الهدف')}: ${sol.strict.selected.join('+')}` : L('Inconclusive — no claim.', 'غير حاسم — لا ادعاء.')}</div>
              <p className="text-[11px] text-dim mt-1.5 leading-snug">{sol.strict.proof}</p>
              <div className="text-[11px] text-muted mt-1.5">{L('Oracle', 'الحصر')}: <SolverBadge status={sol.oracle.strict.status} /> · {sol.oracle.strict.stages[0].rawStatus}</div>
            </div>
            <div className="rounded-xl border p-3" style={{ borderColor: sol.diagnostic.partial ? '#F08B4677' : '#1f4769' }}>
              <div className="flex items-center justify-between"><span className="eyebrow">{t('diagnostic')}</span><SolverBadge status={sol.diagnostic.status} /></div>
              {best ? (
                <>
                  <div className="flex items-baseline gap-2 mt-2">
                    <span className="text-[22px] font-semibold num">{sol.diagnostic.selected.join(' + ') || '∅'}</span>
                    {sol.diagnostic.partial ? <span className="chip text-pressure">{t('partial')} · {t('target_unmet')}</span> : <span className="chip text-safe">{t('target_met')}</span>}
                  </div>
                  <div className="grid grid-cols-3 gap-2 mt-2">
                    <Stat label={t('low_point')} value={k(best.path.low)} color={STATUS_COLOR[statusOf(best.path.low, best.path.reserve)]} />
                    <Stat label={t('remaining_gap')} value={k(best.path.reserveGap)} color={best.path.reserveGap ? STATUS_COLOR.pressure : STATUS_COLOR.safe} />
                    <Stat label={t('cost')} value={egp(best.costMinor, lang)} />
                  </div>
                  <div className="text-[11px] text-dim mt-2 num">{sol.diagnostic.stages.map((x) => `${x.name}: ${x.objective ?? '—'}`).join(' · ')}</div>
                </>
              ) : (
                <div className="text-[13px] mt-2 text-watch">{L('No plan — solver status is not OPTIMAL.', 'لا خطة — حالة المُحسِّن ليست مثلى.')}</div>
              )}
              <div className="text-[11px] text-muted mt-1.5">{L('Oracle agrees', 'الحصر يتفق')}: {sol.oracle.best.ids.join('+') === sol.diagnostic.selected.join('+') ? '✓' : '✗'} · {L('Beam benchmark', 'مرجع شعاعي')}: <SolverBadge status={sol.beam.status} /> {sol.beam.selected.join('+')}</div>
            </div>
          </div>
          {best && sol.diagnostic.partial && (
            <div className="rounded-xl p-3 flex gap-3 items-start" style={{ background: '#F08B4612', border: '1px solid #F08B4655' }}>
              <ShieldAlert size={18} className="text-pressure shrink-0 mt-0.5" />
              <div className="text-[13px] leading-snug">
                <b>{t('no_success')}</b> {L(`Best partial relief leaves EGP ${(best.path.reserveGap / 100).toLocaleString('en-US')} below the reserve on D${best.path.lowDay}. Options: accept the gap, or evaluate financing F as a separately labeled scenario.`, `أفضل تخفيف جزئي يترك ${(best.path.reserveGap / 100).toLocaleString('en-US')} جنيه دون الاحتياطي في اليوم ${best.path.lowDay}. الخيارات: قبول الفجوة أو تقييم التمويل F كسيناريو منفصل.`)}
              </div>
            </div>
          )}
          {ver && (
            <details className="rounded-lg border border-line" open>
              <summary className="px-3 py-2 text-[12.5px] font-semibold cursor-pointer">{L('Independent verification (recomputed from raw fixture JSON)', 'تحقق مستقل (أعيد حسابه من ملف الاختبار الخام)')} — {ver.ok ? '✓' : '✗'}</summary>
              <ul className="px-3 pb-3 grid sm:grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
                {ver.checks.map((c) => (
                  <li key={c.name} className="flex gap-2"><span className={c.ok ? 'text-safe' : 'text-critical'}>{c.ok ? '✓' : '✗'}</span><span>{c.name}</span><span className="text-dim ms-auto num">{c.detail}</span></li>
                ))}
              </ul>
            </details>
          )}
          {best && !stale && (
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={() => freezeSelected(best.ids)}>
                {t('select_plan')}: {best.key}
              </button>
              <span className="text-[11.5px] text-dim self-center">{L('Selecting freezes the plan against the current snapshot; it is not approval.', 'الاختيار يجمّد الخطة على اللقطة الحالية؛ وليس اعتمادًا.')}</span>
            </div>
          )}
          <details className="rounded-lg border border-line">
            <summary className="px-3 py-2 text-[12.5px] cursor-pointer">{L('Model evidence (CPLEX LP sent to HiGHS)', 'دليل النموذج (LP المرسل إلى HiGHS)')} · {sol.diagnostic.elapsedMs.toFixed(1)} ms</summary>
            <pre className="px-3 pb-3 text-[10.5px] font-mono text-muted max-h-60 overflow-auto scroll-thin whitespace-pre">{(sol.diagnostic.model ?? '').split('\n').slice(0, 40).join('\n')}{'\n'}…</pre>
          </details>
        </div>
      )}
    </Section>
  )
}

function Combos() {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const sol = s.solve
  if (!sol) return null
  const rows = [...sol.oracle.all].sort((a, b) => a.ids.length - b.ids.length || (a.key < b.key ? -1 : 1))
  return (
    <Section eyebrow={t('all_combos')} title={L(`${rows.length} subsets of {${sol.eligible.join(',')}} evaluated on 91 dated days`, `${rows.length} مجموعة من {${sol.eligible.join(',')}} على 91 يومًا`)}>
      <div className="overflow-x-auto">
        <table className="w-full text-[12.5px]">
          <thead className="text-muted">
            <tr className="border-b border-line">
              <th className="text-start py-1.5 font-medium">{t('plan')}</th>
              <th className="text-end py-1.5 font-medium">{t('low_point')}</th>
              <th className="text-end py-1.5 font-medium">{t('first_breach')}</th>
              <th className="text-end py-1.5 font-medium">{t('reserve_gap')}</th>
              <th className="text-end py-1.5 font-medium">{t('cost')}</th>
              <th className="text-end py-1.5 font-medium">{t('ending')}</th>
              <th className="text-end py-1.5 font-medium">{t('reserve')} ✓</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const best = p.key === sol.oracle.best.key
              return (
                <tr key={p.key} className={`border-b border-line/50 ${best ? 'bg-cyan/5' : ''}`}>
                  <td className="py-1.5 font-mono">{p.key}{best && <span className="chip text-cyan ms-2 !text-[10px]">{L('best', 'الأفضل')}</span>}</td>
                  <td className="py-1.5 num text-end" style={{ color: STATUS_COLOR[statusOf(p.path.low, p.path.reserve)] }}>{k(p.path.low)}</td>
                  <td className="py-1.5 num text-end">{p.path.firstBreachDay ? `D${p.path.firstBreachDay}` : '—'}</td>
                  <td className="py-1.5 num text-end">{k(p.path.reserveGap)}</td>
                  <td className="py-1.5 num text-end">{egp(p.costMinor, lang)}</td>
                  <td className="py-1.5 num text-end">{k(p.path.ending)}</td>
                  <td className="py-1.5 text-end">{p.targetMet ? <span className="text-safe">{L('Yes', 'نعم')}</span> : <span className="text-critical">{L('No', 'لا')}</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </Section>
  )
}

function StressAndAlts() {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const twin = useTwin()
  const sol = s.solve
  const ids = sol?.diagnostic.selected ?? []
  const stress = useMemo(() => (sol ? runStress(twin, ids) : []), [sol, twin, ids.join()])
  const mc = useMemo(() => (sol ? monteCarloPlan(twin, ids) : null), [sol, twin, ids.join()])
  const alts = useMemo(() => {
    if (!sol) return []
    const withF = s.eligibility.F === 'eligible' ? null : evaluatePlan(twin, [...sol.oracle.best.ids, 'F'].sort(), { state: 'scenario' })
    return alternatives(sol.oracle.all, withF)
  }, [sol, twin, s.eligibility.F])
  if (!sol || sol.diagnostic.status !== 'OPTIMAL') return null
  return (
    <div className="grid xl:grid-cols-2 gap-4">
      <Section eyebrow={t('alternatives')} title={L('Autonomous alternative futures (objective bounds, no fabricated best)', 'بدائل مستقلة (حدود الهدف، دون "أفضل" مختلق)')}>
        <div className="space-y-2">
          {alts.map((a) => (
            <div key={a.id} className={`rounded-lg border p-2.5 ${a.scenarioOnly ? 'border-dashed border-watch/60' : 'border-line'}`}>
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold">{a.title}</span>
                <span className="font-mono text-[12px] text-cyan">{a.plan.key}</span>
                {a.scenarioOnly && <span className="chip text-watch !text-[10px]">{L('separate scenario · F disabled by default', 'سيناريو منفصل · F معطّل افتراضيًا')}</span>}
              </div>
              <div className="text-[12px] num text-muted mt-1">{t('low_point')} {k(a.plan.path.low)} · {t('reserve_gap')} {k(a.plan.path.reserveGap)} · {t('cost')} {egp(a.plan.costMinor, lang)}</div>
              <div className="text-[11.5px] text-dim mt-0.5">{a.rationale}</div>
              {a.id !== 'baseline' && (
                <div className="flex gap-2 mt-2">
                  <button className="btn !py-1 !text-[11.5px]" onClick={() => s.set({ scenario: a.plan.ids, mode: 'scenario', view: 'world', flags: { ...s.flags, simulated: true } })}>{L('View in world', 'اعرض في العالم')}</button>
                  {!a.scenarioOnly && <button className="btn !py-1 !text-[11.5px]" onClick={() => freezeSelected(a.plan.ids)}>{t('select_plan')}</button>}
                </div>
              )}
            </div>
          ))}
        </div>
      </Section>
      <Section eyebrow={t('stress')} title={`${L('Stress on', 'الضغط على')} ${ids.join('+') || '∅'}`}>
        <table className="w-full text-[12.5px]">
          <tbody>
            {stress.map((c) => (
              <tr key={c.id} className="border-b border-line/50 align-top">
                <td className="py-1.5 pe-2 font-mono text-dim">{c.id}</td>
                <td className="py-1.5 pe-2">
                  <div>{c.title}</div>
                  <div className="text-[11px] text-dim">{c.assumption}</div>
                </td>
                <td className="py-1.5 num text-end whitespace-nowrap" style={{ color: c.applicable ? STATUS_COLOR[statusOf(c.low, twin.policy.reserveMinor)] : '#5f82a2' }}>{c.applicable ? k(c.low) : 'n/a'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {mc && (
          <div className="mt-3 rounded-lg border border-line p-2.5">
            <div className="eyebrow">{L('Seeded Monte Carlo of the fixed plan', 'مونت كارلو بذرة ثابتة للخطة')} · seed {mc.seed} · {mc.runs} runs</div>
            <div className="grid grid-cols-5 gap-2 mt-1.5">
              <Stat label="P10" value={k(mc.p10)} />
              <Stat label="P50" value={k(mc.p50)} />
              <Stat label="P90" value={k(mc.p90)} />
              <Stat label="P(<0)" value={`${Math.round(mc.pNegative * 100)}%`} color={STATUS_COLOR.critical} />
              <Stat label="P(<R)" value={`${Math.round(mc.pBelowReserve * 100)}%`} color={STATUS_COLOR.pressure} />
            </div>
            <ul className="text-[11px] text-dim mt-2 list-disc ps-4">
              {mc.assumptions.map((a) => <li key={a}>{a}</li>)}
              <li>{L('Illustrative, uncalibrated distributions — not a probability of real outcomes.', 'توزيعات توضيحية غير معايرة — ليست احتمالًا لنتائج حقيقية.')}</li>
            </ul>
          </div>
        )}
      </Section>
    </div>
  )
}

export default function LabView() {
  const { t } = useT()
  const L = useL()
  const [showWorlds, setShowWorlds] = useState(false)
  const s = useApp()
  return (
    <div className="max-w-[1320px] mx-auto p-3 md:p-5 space-y-4 pb-10">
      <header className="flex items-center gap-3">
        <FlaskConical className="text-cyan" />
        <div>
          <h1 className="text-[20px] font-semibold">{t('nav_lab')}</h1>
          <p className="text-[12.5px] text-muted">{L('Recover · Protect · Adjust · Fund · Accept — simulate privately, solve formally, compare worlds, then select. Selection is not approval.', 'تحصيل · حماية · تعديل · تمويل · قبول — حاكِ بخصوصية، حُلّ رسميًا، قارن العوالم، ثم اختر. الاختيار ليس اعتمادًا.')}</p>
        </div>
      </header>
      <StrategyExplorer />
      <Simulator />
      <SolverPanel />
      <Section
        eyebrow={t('parallel')}
        title={L('Same snapshot, same day, same camera — baseline vs plan', 'اللقطة نفسها، اليوم نفسه، الكاميرا نفسها — الأساس مقابل الخطة')}
        right={
          !showWorlds && (
            <button className="btn btn-primary !py-1.5" onClick={() => (setShowWorlds(true), s.set({ flags: { ...s.flags, compared: true } }))}>
              {L('Open parallel worlds', 'افتح العوالم المتوازية')}
            </button>
          )
        }
      >
        {showWorlds ? <ParallelWorlds /> : <p className="text-[12.5px] text-muted">{L('Renders two synchronized 3D worlds (single-world fallback on small screens).', 'يعرض عالمين ثلاثيي الأبعاد متزامنين (عالم واحد على الشاشات الصغيرة).')}</p>}
      </Section>
      <Combos />
      <StressAndAlts />
      <p className="text-[11px] text-dim"><Mono>{L('All values are synthetic (TV-PYC-91-v1). Solver statuses apply to the modeled problem only.', 'كل القيم اصطناعية. حالات المُحسِّن تخص النموذج فقط.')}</Mono></p>
    </div>
  )
}
