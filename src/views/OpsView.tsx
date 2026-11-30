import { ClipboardCheck, Lock, Send, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { canonicalJSON, sha256 } from '../d3-baseline/governance/sha256.ts'
import { verifyAudit } from '../core/audit.ts'
import { checkApproval, type GovernedAction } from '../core/governance.ts'
import { runStress } from '../core/stress.ts'
import { evaluatePlan } from '../core/twin.ts'
import { useL, useT } from '../i18n'
import { STATUS_COLOR, statusOf, useBaseline, useSnapshot, useTwin } from '../state/derived'
import { approve, editPayload, execute, recordReceipt } from '../state/ops'
import { useApp } from '../state/store'
import { CashChart } from '../ui/CashChart'
import { egp, k } from '../ui/format'
import { Mono, Notice, Section, Stat } from '../ui/primitives'

const FLOW: GovernedAction['status'][] = ['draft', 'ready', 'approved', 'executing', 'executed']

function ActionCard({ a }: { a: GovernedAction }) {
  const { t, lang } = useT()
  const L = useL()
  const plan = useApp((s) => s.plan)
  const snap = useSnapshot()
  const [edit, setEdit] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const chk = checkApproval(a, plan, snap)
  const idx = FLOW.indexOf(a.status)
  return (
    <article className="rounded-xl border border-line p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-mono text-[12px] text-cyan">{a.id}</span>
        <span className="chip text-muted">{a.tool}</span>
        <span className="chip text-watch">{t('demo_only')}</span>
        <span className="ms-auto chip" style={{ color: a.outcome === 'verified' ? '#35CDA2' : a.outcome === 'partial' ? '#F08B46' : '#8fb0cc' }}>
          {L('Outcome', 'النتيجة')}: {a.outcome}
        </span>
      </div>
      <ol className="flex items-center gap-1 text-[10.5px]" aria-label={t('status')}>
        {FLOW.map((f, i) => (
          <li key={f} className={`px-1.5 py-0.5 rounded ${i <= idx ? 'bg-cyan/15 text-cyan' : 'text-dim border border-line'}`}>
            {f}
          </li>
        ))}
      </ol>
      <dl className="grid sm:grid-cols-[120px_1fr] gap-x-3 gap-y-1 text-[12.5px]">
        <dt className="text-muted">{L('Recipient', 'المستلم')}</dt>
        <dd>{edit ? <input className="w-full bg-ink border border-line rounded px-2 py-1" value={a.payload.recipient} onChange={(e) => editPayload(a.id, { recipient: e.target.value })} /> : a.payload.recipient}</dd>
        <dt className="text-muted">{L('Channel', 'القناة')}</dt>
        <dd>{a.payload.channel}</dd>
        <dt className="text-muted">{L('Subject', 'الموضوع')}</dt>
        <dd>{a.payload.subject}</dd>
        <dt className="text-muted">{t('amount')}</dt>
        <dd className="num">{edit ? <input type="number" className="w-40 bg-ink border border-line rounded px-2 py-1" value={a.payload.amountMinor / 100} onChange={(e) => editPayload(a.id, { amountMinor: Math.round(Number(e.target.value) * 100) })} /> : egp(a.payload.amountMinor, lang)}</dd>
        <dt className="text-muted">{L('Exact payload', 'الحمولة الدقيقة')}</dt>
        <dd className="text-[12px] leading-snug bg-ink/60 border border-line rounded p-2">{a.payload.body}</dd>
        <dt className="text-muted">{L('Disclosure', 'الإفصاح')}</dt>
        <dd>{a.disclosure}</dd>
        <dt className="text-muted">{L('Permission', 'الصلاحية')}</dt>
        <dd>{a.permission}</dd>
        <dt className="text-muted">{L('Reason / impact', 'السبب / الأثر')}</dt>
        <dd>{a.reason} · <span className="num">{a.impact}</span></dd>
        <dt className="text-muted">{L('Prerequisites', 'المتطلبات')}</dt>
        <dd className="text-watch">{a.prerequisites}</dd>
        <dt className="text-muted">{L('Revision', 'المراجعة')}</dt>
        <dd><Mono>r{a.planRevision} · payload {a.payloadHash.slice(0, 12)}… · snapshot {a.snapshotHash.slice(0, 10)}…</Mono></dd>
      </dl>
      {a.approval && (
        <div className={`text-[12px] flex items-start gap-1.5 ${chk.valid ? 'text-safe' : 'text-critical'}`}>
          {chk.valid ? <ShieldCheck size={14} /> : <Lock size={14} />}
          {chk.valid ? L(`Approval valid for this exact payload (by ${a.approval.by}).`, `الاعتماد صالح لهذه الحمولة (بواسطة ${a.approval.by}).`) : `${L('Approval invalid', 'الاعتماد غير صالح')}: ${chk.reasons.join('; ')}`}
        </div>
      )}
      {msg && <Notice tone="danger">{msg}</Notice>}
      <div className="flex flex-wrap gap-2">
        <button className="btn !py-1 !text-[12px]" onClick={() => setEdit(!edit)} disabled={a.status === 'executed'}>
          {edit ? L('Done editing', 'إنهاء التعديل') : L('Edit payload', 'عدّل الحمولة')}
        </button>
        <button className="btn !py-1 !text-[12px]" onClick={() => (approve(a.id), setMsg(null))} disabled={a.status === 'executed' || (Boolean(a.approval) && chk.valid)}>
          <ClipboardCheck size={13} /> {t('approve')}
        </button>
        <button className="btn btn-primary !py-1 !text-[12px]" onClick={() => setMsg(execute(a.id))} disabled={!a.approval || a.status === 'executed'}>
          <Send size={13} /> {t('execute')}
        </button>
      </div>
      {a.status === 'executed' && <p className="text-[11.5px] text-muted">{L('Executed in the demo outbox only. Nothing was sent. Executed ≠ achieved: cash changes only on independent bank evidence.', 'نُفّذ في صندوق العرض فقط. لم يُرسل شيء. التنفيذ ≠ التحقق: يتغير النقد فقط بدليل بنكي مستقل.')}</p>}
      <details>
        <summary className="text-[11.5px] text-dim cursor-pointer">log ({a.log.length})</summary>
        <ul className="text-[11px] font-mono text-dim mt-1 space-y-0.5">{a.log.map((l, i) => <li key={i}>{l}</li>)}</ul>
      </details>
    </article>
  )
}

function Outcome() {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const twin = useTwin()
  const base = useBaseline()
  const [amt, setAmt] = useState(20000)
  const [day, setDay] = useState(40)
  const [ref, setRef] = useState('INV-A-1049')
  const [err, setErr] = useState<string | null>(null)
  const rec = s.reconciliations.at(-1)
  const settledIv = s.settlements.length ? ['A'] : []
  const reforecast = useMemo(() => (s.plan && s.settlements.length ? evaluatePlan(twin, s.plan.ids.filter((x) => !settledIv.includes(x)), { settlements: s.settlements }) : null), [s.plan, s.settlements, twin])
  const planEval = useMemo(() => (s.plan ? evaluatePlan(twin, s.plan.ids) : null), [s.plan, twin])
  const replayHash = useMemo(() => sha256(canonicalJSON(base.path.days.map((d) => d.closing))), [base])
  const frozenHash = useMemo(() => sha256(canonicalJSON(evaluatePlan(twin, []).path.days.map((d) => d.closing))), [twin])
  const executedA = s.actions.find((a) => a.interventionId === 'A' && a.status === 'executed')
  return (
    <Section eyebrow={`11 · ${t('outcome')}`} title={t('settlement')}>
      <div className="grid lg:grid-cols-2 gap-4">
        <div className="space-y-3">
          <Notice tone="info">{L('Enter an independent synthetic bank-feed record. A sent reminder or a payment message is never cash. Only a bank-feed record matched to INV-A-1049 changes the actual ledger.', 'أدخل سجلًا بنكيًا اصطناعيًا مستقلًا. التذكير المُرسل أو رسالة الدفع ليست نقدًا. فقط سجل بنكي مطابق لـ INV-A-1049 يغيّر الدفتر الفعلي.')}</Notice>
          {!executedA && <div className="text-[12px] text-watch">{L('Tip: approve and execute action A first to follow the full chain (not required to record evidence).', 'نصيحة: اعتمد ونفّذ الإجراء A أولًا لمتابعة السلسلة كاملة.')}</div>}
          <div className="grid grid-cols-3 gap-2 text-[12.5px]">
            <label className="space-y-1"><span className="eyebrow block">{L('Reference', 'المرجع')}</span><input className="w-full bg-ink border border-line rounded px-2 py-1.5 font-mono" value={ref} onChange={(e) => setRef(e.target.value)} /></label>
            <label className="space-y-1"><span className="eyebrow block">{t('amount')} (EGP)</span><input type="number" className="w-full bg-ink border border-line rounded px-2 py-1.5 num" value={amt} onChange={(e) => setAmt(Number(e.target.value))} /></label>
            <label className="space-y-1"><span className="eyebrow block">{t('day')}</span><input type="number" min={1} max={91} className="w-full bg-ink border border-line rounded px-2 py-1.5 num" value={day} onChange={(e) => setDay(Number(e.target.value))} /></label>
          </div>
          <button className="btn btn-primary" onClick={() => setErr(recordReceipt(amt, day, ref))}>{t('record_receipt')}</button>
          {err && <Notice tone="warn">{err}</Notice>}
          {rec && (
            <div className="rounded-xl border p-3 space-y-2" style={{ borderColor: rec.status === 'verified' ? '#35CDA288' : '#F08B4688' }}>
              <div className="flex items-center gap-2"><span className="eyebrow">{L('Reconciliation', 'المطابقة')}</span><span className="chip" style={{ color: rec.status === 'verified' ? '#35CDA2' : '#F08B46' }}>{rec.status}</span></div>
              <div className="grid grid-cols-3 gap-2">
                <Stat label={L('Planned', 'المخطط')} value={k(rec.expectedMinor)} />
                <Stat label={t('verified')} value={k(rec.verifiedMinor)} color="#35CDA2" />
                <Stat label={L('Remaining', 'المتبقي')} value={k(rec.remainingMinor)} color={rec.remainingMinor ? '#F08B46' : '#35CDA2'} />
              </div>
              <p className="text-[11.5px] text-muted leading-snug">{rec.attribution}</p>
              <Mono>{rec.record.id} · sha256 {rec.record.rawHash.slice(0, 12)}…</Mono>
            </div>
          )}
        </div>
        <div className="space-y-3">
          {reforecast && planEval && (
            <>
              <div className="eyebrow">{L('Event-driven re-forecast (N09)', 'إعادة التوقع حسب الحدث (N09)')}</div>
              <div className="grid grid-cols-3 gap-2">
                <Stat label={L('Frozen baseline low', 'أدنى الأساس المجمّد')} value={k(base.path.low)} color={STATUS_COLOR.critical} />
                <Stat label={L('Plan expected low', 'أدنى الخطة المتوقع')} value={k(planEval.path.low)} />
                <Stat label={L('Re-forecast low', 'الأدنى بعد التحديث')} value={k(reforecast.path.low)} color={STATUS_COLOR[statusOf(reforecast.path.low, reforecast.path.reserve)]} sub={`${t('reserve_gap')} ${k(reforecast.path.reserveGap)}`} />
              </div>
              <CashChart series={[{ path: reforecast.path, color: '#EAF5FF', label: 're-forecast' }, { path: planEval.path, color: '#B49CFF', dash: '4 4', label: 'plan' }, { path: base.path, color: '#8fb0cc', dash: '2 4', label: 'baseline' }]} reserve={base.path.reserve} day={s.day} onDay={(d) => s.set({ day: d })} height={120} ariaLabel="re-forecast" />
              <p className="text-[11.5px] text-muted">{L('Actual 20,000 on the receipt day + remaining 5,000 still expected on original D49 (labeled assumption) + B and C still conditional on their prerequisites. The plan is now stale: re-run the solver before any further action.', 'فعلي 20,000 في يوم الإيصال + 5,000 متبقية متوقعة في اليوم 49 (افتراض) + B و C ما زالا مشروطين. الخطة الآن قديمة: أعد تشغيل المُحسِّن قبل أي إجراء.')}</p>
            </>
          )}
          <div className="rounded-lg border border-line p-3">
            <div className="eyebrow">{t('mode_replay')}</div>
            <div className="text-[12.5px] mt-1">{L('Frozen original snapshot replays identically after all scenarios, solves and settlements:', 'اللقطة الأصلية المجمّدة تُعاد بشكل مطابق بعد كل السيناريوهات والحلول والتسويات:')} <b className={replayHash === frozenHash ? 'text-safe' : 'text-critical'}>{replayHash === frozenHash ? '✓' : '✗'}</b></div>
            <Mono>{replayHash.slice(0, 24)}…</Mono>
            <button className="btn !py-1 !text-[12px] mt-2" onClick={() => s.set({ view: 'world', mode: 'replay' })}>{L('Open replay in Cash World', 'افتح الإعادة في عالم النقد')}</button>
          </div>
        </div>
      </div>
    </Section>
  )
}

export default function OpsView() {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const twin = useTwin()
  const snap = useSnapshot()
  const plan = s.plan
  const stale = plan && plan.snapshotHash !== snap
  const worst = useMemo(() => (plan ? runStress(twin, plan.ids).filter((x) => x.applicable).sort((a, b) => a.low - b.low)[0] : null), [plan, twin])
  return (
    <div className="max-w-[1240px] mx-auto p-3 md:p-5 space-y-4 pb-10">
      <h1 className="text-[20px] font-semibold">{t('nav_ops')}</h1>
      {!plan ? (
        <Section eyebrow={`09 · ${t('selected_plan')}`}>
          <p className="text-[13px] text-muted">{L('No plan selected yet. Run the solver in the Decision Lab and select a plan.', 'لم تُختر خطة بعد. شغّل المُحسِّن في مختبر القرار واختر خطة.')}</p>
          <button className="btn btn-primary mt-3" onClick={() => s.set({ view: 'lab' })}>{t('open_lab')}</button>
        </Section>
      ) : (
        <>
          <Section eyebrow={`09 · ${t('selected_plan')}`} title={<span className="font-mono">{plan.id} · r{plan.revision}</span>} right={stale ? <span className="chip text-watch">{t('needs_refresh')}</span> : <span className="chip text-safe">{L('Current', 'حالية')}</span>}>
            {stale && <div className="mb-3"><Notice tone="warn">{L('Data or eligibility changed after this plan was frozen. Approvals are invalidated and no action can execute on a stale plan. Re-solve and re-select.', 'تغيرت البيانات أو الأهلية بعد تجميد الخطة. أُلغيت الاعتمادات ولا يُنفّذ أي إجراء على خطة قديمة.')}</Notice></div>}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <Stat label={t('status')} value={plan.status === 'TARGET_MET' ? t('target_met') : t('target_unmet')} color={plan.status === 'TARGET_MET' ? STATUS_COLOR.safe : STATUS_COLOR.pressure} />
              <Stat label={t('low_point')} value={egp(plan.expected.low, lang)} sub={`${L('baseline', 'الأساس')} ${egp(plan.baseline.low, lang)}`} />
              <Stat label={t('remaining_gap')} value={egp(plan.unmetGap, lang)} color={plan.unmetGap ? STATUS_COLOR.pressure : STATUS_COLOR.safe} />
              <Stat label={t('cost')} value={egp(plan.expected.cost, lang)} />
              <Stat label={t('ending')} value={egp(plan.expected.ending, lang)} />
            </div>
            <div className="grid md:grid-cols-2 gap-3 mt-3 text-[12px] text-muted">
              <div>{L('Timing', 'التوقيت')}: {plan.ids.map((id) => { const iv = twin.interventions.find((x) => x.id === id)!; return iv.originalEventId ? `${id} D${iv.oldDay}→D${iv.newDay}` : `${id} D${iv.newDay}/D${iv.repaymentDay}` }).join(' · ')}</div>
              <div>{L('Risk', 'المخاطر')}: {worst ? `${worst.title} → ${k(worst.low)}` : '—'}</div>
              <div>{L('Dependencies', 'الاعتماديات')}: {plan.ids.map((id) => `${id}: ${twin.interventions.find((x) => x.id === id)!.requires}`).join(' · ')}</div>
              <div><Mono>snapshot {plan.snapshotHash.slice(0, 16)}… · {plan.policyVersion} · runs {plan.solverRunIds.join(', ') || '—'}</Mono></div>
            </div>
            {plan.status === 'PARTIAL_TARGET_UNMET' && <div className="mt-3"><Notice tone="warn">{t('no_success')} {t('remaining_gap')}: <b className="num">{egp(plan.unmetGap, lang)}</b>.</Notice></div>}
          </Section>
          <Section eyebrow={`10 · ${t('action_review')}`} title={L('Exact recipient, payload, disclosure and permission — approval is separate from execution', 'المستلم والحمولة والإفصاح والصلاحية — الاعتماد منفصل عن التنفيذ')}>
            <div className="grid xl:grid-cols-2 gap-3">{s.actions.map((a) => <ActionCard key={a.id} a={a} />)}</div>
          </Section>
          <Outcome />
        </>
      )}
      <div className="grid lg:grid-cols-2 gap-4">
        <Section eyebrow={t('learning')} title={L('Verified history only; never auto-applied', 'من التاريخ الموثّق فقط؛ لا يُطبّق تلقائيًا')}>
          {s.memory.length === 0 ? <p className="text-[12.5px] text-muted">—</p> : s.memory.map((m) => <p key={m.id} className="text-[12.5px] leading-snug mb-2"><Mono>{m.id}</Mono> {m.text[lang]}</p>)}
        </Section>
        <Section eyebrow={t('decision_register')}>
          {plan ? (
            <table className="w-full text-[12px]"><tbody>
              <tr><td className="text-muted py-0.5">{L('Decision', 'القرار')}</td><td className="font-mono">{plan.id} r{plan.revision}</td></tr>
              <tr><td className="text-muted py-0.5">{t('owner')}</td><td>Owner (synthetic)</td></tr>
              <tr><td className="text-muted py-0.5">{L('Timestamp', 'الوقت')}</td><td className="num">{plan.frozenAt}</td></tr>
              <tr><td className="text-muted py-0.5">{L('Rationale', 'المبرر')}</td><td>{L('Lexicographic diagnostic optimum; strict target infeasible', 'أمثل تشخيصي معجمي؛ الهدف الصارم غير قابل')}</td></tr>
              <tr><td className="text-muted py-0.5">{L('Expected', 'المتوقع')}</td><td className="num">low {k(plan.expected.low)}, gap {k(plan.unmetGap)}</td></tr>
              <tr><td className="text-muted py-0.5">{L('Actual', 'الفعلي')}</td><td className="num">{s.reconciliations.length ? `A verified ${k(s.reconciliations.at(-1)!.verifiedMinor)}; ${k(s.reconciliations.at(-1)!.remainingMinor)} outstanding` : L('pending evidence', 'بانتظار الدليل')}</td></tr>
            </tbody></table>
          ) : <p className="text-[12.5px] text-muted">—</p>}
        </Section>
      </div>
      <Section eyebrow={t('audit')} title={<span>{L('Hash-chained, append-only', 'سلسلة تجزئة، إلحاق فقط')} · {verifyAudit(s.audit) ? <span className="text-safe">✓ {L('chain verifies', 'السلسلة سليمة')}</span> : <span className="text-critical">✗</span>}</span>}>
        <div className="max-h-64 overflow-y-auto scroll-thin">
          <table className="w-full text-[11.5px] font-mono">
            <tbody>
              {[...s.audit].reverse().map((e) => (
                <tr key={e.seq} className="border-b border-line/40 align-top">
                  <td className="py-1 pe-2 text-dim">#{e.seq}</td>
                  <td className="py-1 pe-2 text-cyan whitespace-nowrap">{e.type}</td>
                  <td className="py-1 pe-2 text-muted">{e.actor}</td>
                  <td className="py-1 pe-2 text-dim truncate max-w-[340px]">{JSON.stringify(e.payload)}</td>
                  <td className="py-1 text-dim">{e.hash.slice(0, 10)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </div>
  )
}
