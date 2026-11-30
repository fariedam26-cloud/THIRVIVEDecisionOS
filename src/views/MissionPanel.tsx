import { Check, ChevronRight, CircleDot } from 'lucide-react'
import { setEligibility } from '../state/ops'
import { useL, useT } from '../i18n'
import { useDetection, useTwin } from '../state/derived'
import { useMissionSteps, type MissionStep } from '../state/mission'
import { useApp } from '../state/store'
import { egp, shortDate } from '../ui/format'
import { Notice } from '../ui/primitives'

function go(step: MissionStep) {
  const s = useApp.getState()
  if (step.id === 'investigate') return s.set({ view: 'world', day: 40, selected: 'core', sheet: true, flags: { ...s.flags, investigated: true } })
  if (step.id === 'brief') return s.set({ view: 'mission', flags: { ...s.flags, brief: true } })
  s.set({ view: step.view })
}

export function MissionCard() {
  const { t, lang } = useT()
  const L = useL()
  const det = useDetection()
  const steps = useMissionSteps()
  const plan = useApp((s) => s.plan)
  const done = steps.filter((x) => x.done).length
  const next = steps.find((x) => !x.done)
  return (
    <div className="panel p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="eyebrow text-cyan">{t('nav_mission')} · {t('mission_auto')}</div>
        <span className="num text-[11px] text-muted">
          {done}/{steps.length}
        </span>
      </div>
      <h2 className="text-[17px] font-semibold mt-1">{t('mission_title')}</h2>
      <p className="text-[12.5px] text-muted mt-1 leading-snug">
        {L(`Projected cash turns negative on D${det.metrics.firstNegativeDay} (${shortDate('2027-02-12', 'en')}). Payroll and tax are fixed. Restore cash ≥ reserve at minimum cost.`, `يتحول النقد المتوقع إلى سالب في اليوم ${det.metrics.firstNegativeDay} (${shortDate('2027-02-12', 'ar')}). الرواتب والضرائب ثابتة. استعد النقد فوق الاحتياطي بأقل تكلفة.`)}
      </p>
      <div className="flex gap-1 mt-3" aria-hidden>
        {steps.map((x) => (
          <div key={x.id} className="h-1.5 flex-1 rounded-full" style={{ background: x.done ? '#65DDE6' : '#1f4769' }} />
        ))}
      </div>
      {plan && plan.status === 'PARTIAL_TARGET_UNMET' && (
        <div className="mt-3">
          <Notice tone="warn">
            {t('partial')} · {t('remaining_gap')}: <b className="num">{egp(plan.unmetGap, lang)}</b>
          </Notice>
        </div>
      )}
      {next && (
        <button type="button" onClick={() => go(next)} className="btn btn-primary w-full justify-between mt-3">
          <span>
            {t('next_step')}: {lang === 'ar' ? next.ar : next.en}
          </span>
          <ChevronRight size={15} className="rtl:rotate-180" />
        </button>
      )}
    </div>
  )
}

export function MissionPanel() {
  const { t, lang } = useT()
  const L = useL()
  const det = useDetection()
  const twin = useTwin()
  const steps = useMissionSteps()
  const el = useApp((s) => s.eligibility)
  const m = det.metrics
  return (
    <div className="panel p-4 space-y-4">
      <div>
        <div className="eyebrow text-cyan">03 · {t('mission_auto')}</div>
        <h2 className="text-[20px] font-semibold mt-1">{t('mission_title')}</h2>
        <div className="flex flex-wrap gap-1.5 mt-2">
          <span className="chip text-critical">{det.state}</span>
          <span className="chip text-cyan">{det.objectiveId}</span>
          <span className="chip text-muted">{det.policyVersion}</span>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-[12.5px]">
        <div>
          <dt className="eyebrow">{t('low_point')}</dt>
          <dd className="num text-critical font-semibold">{egp(m.low, lang)} · D{m.lowDay}</dd>
        </div>
        <div>
          <dt className="eyebrow">{t('first_breach')}</dt>
          <dd className="num">D{m.firstBreachDay} · W6 · {shortDate('2027-02-12', lang)}</dd>
        </div>
        <div>
          <dt className="eyebrow">{t('reserve')}</dt>
          <dd className="num">{egp(m.reserve, lang)}</dd>
        </div>
        <div>
          <dt className="eyebrow">{t('reserve_gap')}</dt>
          <dd className="num text-pressure">{egp(m.reserveGap, lang)}</dd>
        </div>
        <div>
          <dt className="eyebrow">{t('horizon')}</dt>
          <dd className="num">D1–D91 · {twin.fixture.start_date} → {twin.fixture.end_date}</dd>
        </div>
        <div>
          <dt className="eyebrow">{t('owner')}</dt>
          <dd>{L('Owner (synthetic persona)', 'المالك (شخصية اصطناعية)')}</dd>
        </div>
      </dl>
      <div>
        <div className="eyebrow mb-1">{t('objective')}</div>
        <p className="text-[13px] leading-snug">{L(det.successCondition, 'النقد ≥ 0 وفوق الاحتياطي في كل يوم من أفق 13 أسبوعًا، بأقل تكلفة')}</p>
        <p className="text-[11.5px] text-muted mt-1 leading-snug">
          {L(
            `Why this objective: the measured state is "negative projected cash" (trigger: ${det.trigger}). Policy B01 maps it to "protect mandatory obligations; restore non-negative cash and reserve at minimum cost". No configuration studio — policy comes from the confirmed Business Profile (${det.policyVersion}).`,
            `لماذا هذا الهدف: الحالة المقاسة هي "نقد متوقع سالب" (${det.trigger}). تربطها السياسة B01 بـ "حماية الالتزامات الإلزامية واستعادة النقد والاحتياطي بأقل تكلفة". لا توجد شاشة إعداد — السياسة من ملف العمل المؤكد (${det.policyVersion}).`,
          )}
        </p>
      </div>
      <div>
        <div className="eyebrow mb-1">{t('constraints')}</div>
        <ul className="text-[12.5px] space-y-1 list-disc ps-4 marker:text-dim">
          {det.constraints.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
      <div>
        <div className="eyebrow mb-1.5">{L('Contextual confirmation (asked only because it is material)', 'تأكيد سياقي (يُطلب فقط لأنه جوهري)')}</div>
        <div className="space-y-2">
          {[
            { id: 'A', q: L('Has Customer A confirmed it can pay INV-A-1049 on D40?', 'هل أكد العميل A إمكانية سداد INV-A-1049 في اليوم 40؟') },
            { id: 'B', q: L('Is a signed deferral agreement with Supplier B available?', 'هل يتوفر اتفاق تأجيل موقّع مع المورد B؟') },
          ].map((x) => (
            <div key={x.id} className="rounded-lg border border-line p-2.5">
              <div className="text-[12.5px]">{x.q}</div>
              <div className="flex gap-1.5 mt-2" role="radiogroup" aria-label={x.q}>
                <button role="radio" aria-checked={el[x.id] === 'eligible'} className={`btn !py-1 !text-[12px] ${el[x.id] === 'eligible' ? '!border-safe text-safe' : ''}`} onClick={() => setEligibility(x.id, 'eligible')}>
                  {L('Assume eligible (conditional)', 'افترض الأهلية (مشروط)')}
                </button>
                <button role="radio" aria-checked={el[x.id] === 'unavailable'} className={`btn !py-1 !text-[12px] ${el[x.id] === 'unavailable' ? '!border-critical text-critical' : ''}`} onClick={() => setEligibility(x.id, 'unavailable')}>
                  {t('unavailable')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="eyebrow mb-1.5">{L('Mission lifecycle', 'دورة المهمة')}</div>
        <ol className="space-y-1">
          {steps.map((x, i) => (
            <li key={x.id}>
              <button type="button" onClick={() => go(x)} className="w-full flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-start hover:bg-surface/70">
                <span className={`w-5 h-5 rounded-full grid place-items-center text-[10px] shrink-0 ${x.done ? 'bg-cyan text-ink' : 'border border-line text-dim'}`}>{x.done ? <Check size={12} /> : i + 1}</span>
                <span className={`text-[13px] ${x.done ? 'text-text' : 'text-muted'}`}>{lang === 'ar' ? x.ar : x.en}</span>
                {!x.done && steps.find((y) => !y.done)?.id === x.id && <CircleDot size={13} className="text-cyan ms-auto" />}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
