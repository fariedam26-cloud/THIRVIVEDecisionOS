import { Gauge, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import expectedCsv from '../../reference/Financial_Tests/expected_results.csv?raw'
import { runSelfTests, type SelfTest } from '../core/selftest.ts'
import { EXTENSIONS, MODULES, type TraceRow } from '../core/traceability.ts'
import { useL, useT } from '../i18n'
import { useTwin } from '../state/derived'
import { getHighs } from '../state/highs'
import { useApp } from '../state/store'
import { egp } from '../ui/format'
import { Section } from '../ui/primitives'

const STATUS_C: Record<TraceRow['status'], string> = { Implemented: '#35CDA2', 'Implemented (synthetic/simulated)': '#65DDE6', Partial: '#E8B75A', Planned: '#8fb0cc' }

function Trace({ rows }: { rows: TraceRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[12px]">
        <thead className="text-muted">
          <tr className="border-b border-line">
            <th className="text-start py-1.5 font-medium w-10">ID</th>
            <th className="text-start py-1.5 font-medium">Module</th>
            <th className="text-start py-1.5 font-medium">Stage</th>
            <th className="text-start py-1.5 font-medium">Status</th>
            <th className="text-start py-1.5 font-medium">Evidence</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line/50 align-top">
              <td className="py-1.5 font-mono">{r.id}</td>
              <td className="py-1.5 pe-2">{r.name}</td>
              <td className="py-1.5 pe-2 text-dim">{r.stage}</td>
              <td className="py-1.5 pe-2 whitespace-nowrap" style={{ color: STATUS_C[r.status] }}>{r.status}</td>
              <td className="py-1.5 text-muted">
                {r.evidence} <span className="text-dim">· {r.where}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default function WorkspaceView() {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const twin = useTwin()
  const [tests, setTests] = useState<SelfTest[] | null>(null)
  const [ms, setMs] = useState(0)
  const run = async () => {
    const h = await getHighs()
    const t0 = performance.now()
    const r = runSelfTests(h, expectedCsv)
    setMs(performance.now() - t0)
    setTests(r)
  }
  return (
    <div className="max-w-[1240px] mx-auto p-3 md:p-5 space-y-4 pb-10">
      <h1 className="text-[20px] font-semibold">{t('nav_workspace')}</h1>
      <div className="grid lg:grid-cols-2 gap-4">
        <Section eyebrow={L('Business Profile · confirmed policy', 'ملف العمل · سياسة مؤكدة')}>
          <dl className="grid grid-cols-2 gap-2 text-[12.5px]">
            <dt className="text-muted">{L('Workspace', 'مساحة العمل')}</dt><dd>{L('Synthetic owner-led agency (fixture)', 'وكالة اصطناعية يقودها المالك')}</dd>
            <dt className="text-muted">{L('Policy', 'السياسة')}</dt><dd className="font-mono">{twin.policy.policyVersion} · {twin.policy.validFrom}</dd>
            <dt className="text-muted">{t('reserve')}</dt><dd className="num">{egp(twin.policy.reserveMinor, lang)}</dd>
            <dt className="text-muted">{L('Debt tolerance', 'تحمل الدين')}</dt><dd>{L('Financing only if verified facility and permitted (F disabled by default)', 'التمويل فقط بتسهيل موثق ومسموح (F معطّل افتراضيًا)')}</dd>
            <dt className="text-muted">{L('Objective order', 'ترتيب الأهداف')}</dt><dd className="font-mono text-[11px]">{twin.policy.objectiveOrder.join(' › ')}</dd>
            <dt className="text-muted">{L('Currency / timezone', 'العملة / المنطقة الزمنية')}</dt><dd>EGP · Africa/Cairo</dd>
          </dl>
          <p className="text-[11.5px] text-dim mt-2">{L('No standalone configuration studio: policy is read-only here and confirmed contextually when material.', 'لا توجد شاشة إعداد مستقلة: السياسة للقراءة هنا وتؤكَّد سياقيًا عند الحاجة.')}</p>
        </Section>
        <Section eyebrow={L('Preferences', 'التفضيلات')}>
          <div className="space-y-3 text-[13px]">
            <div className="flex items-center justify-between">
              <span>{t('language')}</span>
              <div className="flex rounded-lg border border-line p-0.5 text-[12px]" role="radiogroup" aria-label={t('language')}>
                {(['en', 'ar'] as const).map((l) => (
                  <button key={l} role="radio" aria-checked={lang === l} onClick={() => s.set({ lang: l })} className={`px-3 py-1 rounded-md ${lang === l ? 'bg-surface-2 text-cyan' : 'text-muted'}`}>{l === 'en' ? 'English' : 'العربية'}</button>
                ))}
              </div>
            </div>
            {([['reducedMotion', t('reduced_motion')], ['sound', `${t('sound')} (${L('key moments only', 'اللحظات المهمة فقط')})`], ['perfHud', L('Performance HUD in Cash World', 'مؤشر الأداء في عالم النقد')]] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between">
                <span>{label}</span>
                <input type="checkbox" checked={s[key]} onChange={(e) => s.set({ [key]: e.target.checked } as never)} className="w-4 h-4 accent-cyan" />
              </label>
            ))}
            <button className="btn" onClick={() => s.resetAll()}><RefreshCw size={14} /> {L('Reset to clean synthetic state', 'إعادة إلى الحالة الاصطناعية النظيفة')}</button>
          </div>
        </Section>
      </div>
      <Section eyebrow={t('self_tests')} right={<button className="btn btn-primary !py-1.5" onClick={run}><Gauge size={14} /> {L('Run in this browser', 'شغّل في هذا المتصفح')}</button>}>
        {!tests ? (
          <p className="text-[12.5px] text-muted">{L('Runs fixture parity and mission tests against the live bundle with HiGHS WebAssembly.', 'يشغّل اختبارات التطابق والمهمة على الحزمة الحية مع HiGHS.')}</p>
        ) : (
          <>
            <div className="text-[12.5px] mb-2"><b className={tests.every((x) => x.ok) ? 'text-safe' : 'text-critical'}>{tests.filter((x) => x.ok).length}/{tests.length} PASS</b> <span className="text-dim num">· {ms.toFixed(0)} ms</span></div>
            <ul className="grid md:grid-cols-2 gap-x-6 gap-y-1 text-[12px]">
              {tests.map((x) => <li key={x.name} className="flex gap-2"><span className={x.ok ? 'text-safe' : 'text-critical'}>{x.ok ? 'PASS' : 'FAIL'}</span><span>{x.name}</span><span className="ms-auto text-dim num truncate">{x.detail}</span></li>)}
            </ul>
          </>
        )}
      </Section>
      <Section eyebrow={t('traceability')} title={L('Original modules 1–30 and 36 (31–35 do not exist)', 'الوحدات الأصلية 1–30 و36 (31–35 غير موجودة)')}>
        <Trace rows={MODULES} />
      </Section>
      <Section eyebrow={L('Extensions (internal capabilities, not menu items)', 'امتدادات (قدرات داخلية)')}>
        <Trace rows={EXTENSIONS} />
      </Section>
    </div>
  )
}
