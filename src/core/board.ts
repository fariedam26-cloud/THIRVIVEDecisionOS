// Mathematical AI Board: six visible specialists sharing the same authorized tools.
// Narration is deterministic template text built from real tool outputs (no LLM). No vote decides truth.
import { callTool, type Scope, type ToolCall, type ToolCtx } from './tools.ts'

export type PersonaId = 'cfo' | 'guardian' | 'recovery' | 'detective' | 'architect' | 'operations'
export type TaskStatus = 'idle' | 'queued' | 'running' | 'completed' | 'error'

export interface Persona {
  id: PersonaId
  name: { en: string; ar: string }
  role: { en: string; ar: string }
  color: string
  scopes: Scope[]
}

export const PERSONAS: Persona[] = [
  { id: 'guardian', name: { en: 'Cash Guardian', ar: 'حارس النقد' }, role: { en: 'Reserve, outflows, policy', ar: 'الاحتياطي والمدفوعات والسياسة' }, color: '#35CDA2', scopes: ['read'] },
  { id: 'detective', name: { en: 'Risk Detective', ar: 'محقق المخاطر' }, role: { en: 'Evidence, data health, stress', ar: 'الأدلة وجودة البيانات والضغط' }, color: '#E8B75A', scopes: ['read', 'simulate'] },
  { id: 'recovery', name: { en: 'Recovery Specialist', ar: 'أخصائي التحصيل' }, role: { en: 'Receivable eligibility & timing', ar: 'أهلية المستحقات وتوقيتها' }, color: '#65DDE6', scopes: ['read', 'simulate', 'draft'] },
  { id: 'operations', name: { en: 'Operations Partner', ar: 'شريك العمليات' }, role: { en: 'Supplier terms, continuity', ar: 'شروط الموردين واستمرارية العمل' }, color: '#9AA8FF', scopes: ['read', 'draft'] },
  { id: 'architect', name: { en: 'Strategy Architect', ar: 'مهندس الاستراتيجية' }, role: { en: 'Solver, compare, challenger', ar: 'المُحسِّن والمقارنة والتحدي' }, color: '#F08B46', scopes: ['read', 'simulate'] },
  { id: 'cfo', name: { en: 'AI CFO', ar: 'المدير المالي الذكي' }, role: { en: 'Objective, trade-offs, summary', ar: 'الهدف والمفاضلات والخلاصة' }, color: '#EAF5FF', scopes: ['read', 'simulate'] },
]

export interface BoardMessage {
  persona: PersonaId
  kind: 'finding' | 'dissent' | 'question' | 'summary'
  text: { en: string; ar: string }
  citations: string[]
  callIds: string[]
}

export interface BoardEvent {
  persona: PersonaId
  status: TaskStatus
  call?: ToolCall
  message?: BoardMessage
}

const n = (v: unknown) => Number(v).toLocaleString('en-US')

type Say = (o: Record<string, unknown>, prev: Record<string, Record<string, unknown>>) => Omit<BoardMessage, 'persona' | 'callIds' | 'citations'> | null
type Step = { persona: PersonaId; tool: string; input: Record<string, unknown> | ((prev: Record<string, Record<string, unknown>>) => Record<string, unknown>); say: Say }

const STEPS: Step[] = []

STEPS.push({
  persona: 'guardian',
  tool: 'get_cash_pressure',
  input: {},
  say: (o) => ({
    kind: 'finding',
    text: {
      en: `Cash falls to EGP ${n(o.low)} on D${o.lowDay}; first reserve breach D${o.firstBreachDay}. Reserve gap EGP ${n(o.gap)}. Objective: protect mandatory obligations, restore cash ≥ reserve.`,
      ar: `ينخفض النقد إلى ${n(o.low)} جنيه في اليوم ${o.lowDay}؛ أول خرق للاحتياطي في اليوم ${o.firstBreachDay}. فجوة الاحتياطي ${n(o.gap)} جنيه. الهدف: حماية الالتزامات الإلزامية واستعادة النقد فوق الاحتياطي.`,
    },
  }),
})

STEPS.push({
  persona: 'detective',
  tool: 'get_data_health',
  input: {},
  say: (o) => ({
    kind: 'finding',
    text: {
      en: `${o.records} source records → ${o.economicEvents} economic events; ${o.merged} duplicate representation merged (counted once); ${o.review} in review; ${o.stale} stale. All data is synthetic.`,
      ar: `${o.records} سجلات مصدر ← ${o.economicEvents} أحداث اقتصادية؛ دُمج ${o.merged} تمثيل مكرر (يُحتسب مرة واحدة)؛ ${o.review} قيد المراجعة؛ ${o.stale} قديمة. جميع البيانات اصطناعية.`,
    },
  }),
})

STEPS.push({
  persona: 'detective',
  tool: 'explain_cash_period',
  input: { day: 40 },
  say: (o) => {
    const drv = (o.drivers as { id: string; amount: number }[]).map((d) => `${d.id} ${n(d.amount)}`).join(', ')
    return { kind: 'finding', text: { en: `D40 drivers: ${drv}. Accounting attribution, not causal proof; same-day ordering assumed end-of-day.`, ar: `محركات اليوم 40: ${drv}. إسناد محاسبي وليس إثباتًا سببيًا؛ يُفترض صافي الحركات في نهاية اليوم.` } }
  },
})

STEPS.push({
  persona: 'recovery',
  tool: 'list_recoverable_items',
  input: {},
  say: (o) => {
    const items = (o.items as { id: string; eligibility: string }[]).map((i) => `${i.id}:${i.eligibility}`).join(' · ')
    return { kind: 'finding', text: { en: `Interventions: ${items}. A requires confirmed accelerated timing — no collection is assumed without it.`, ar: `التدخلات: ${items}. يتطلب (A) تأكيد التعجيل — لا يُفترض أي تحصيل بدونه.` } }
  },
})

STEPS.push({
  persona: 'recovery',
  tool: 'preview_recovery_impact',
  input: { ids: ['A'] },
  say: (o) => ({ kind: 'finding', text: { en: `A alone (conditional): low EGP ${n(o.low)}, gap ${n(o.gap)}, cost ${n(o.cost)}. Not sufficient alone.`, ar: `(A) وحده (مشروط): أدنى نقد ${n(o.low)}، فجوة ${n(o.gap)}، تكلفة ${n(o.cost)}. غير كافٍ وحده.` } }),
})

STEPS.push({
  persona: 'operations',
  tool: 'request_supplier_change',
  input: { bill: 'BILL-B-0340', newDay: 55 },
  say: () => ({ kind: 'question', text: { en: 'Drafted (not submitted) Supplier B change to D55. Needs a valid signed agreement — can you confirm Supplier B will accept?', ar: 'تمت صياغة طلب (غير مُرسل) لتأجيل المورد B إلى اليوم 55. يلزم اتفاق موقّع — هل يمكنك تأكيد قبول المورد B؟' } }),
})

STEPS.push({
  persona: 'architect',
  tool: 'optimize_plan',
  input: {},
  say: (o) => ({
    kind: 'finding',
    text: {
      en: `HiGHS MILP: strict reserve target ${o.strict}. Diagnostic ${o.diagnostic}: ${(o.selected as string[]).join('+') || 'none'} → low EGP ${n(o.low)}, remaining gap EGP ${n(o.gap)}, cost ${n(o.cost)}. Independent check ${o.verified ? 'passed' : 'FAILED'}.${o.partial ? ' PARTIAL — target unmet.' : ''}`,
      ar: `مُحسِّن HiGHS: هدف الاحتياطي الصارم ${o.strict}. التشخيصي ${o.diagnostic}: ${(o.selected as string[]).join('+') || 'لا شيء'} ← أدنى نقد ${n(o.low)}، فجوة متبقية ${n(o.gap)}، تكلفة ${n(o.cost)}. التحقق المستقل ${o.verified ? 'نجح' : 'فشل'}.${o.partial ? ' جزئي — الهدف لم يتحقق.' : ''}`,
    },
  }),
})

STEPS.push({
  persona: 'architect',
  tool: 'compare_scenarios',
  input: {},
  say: (o) => {
    const t = o.table as { plan: string; low: number; gap: number; cost: number }[]
    const ac = t.find((r) => r.plan === 'A+C')
    if (!ac) return null
    return { kind: 'dissent', text: { en: `Challenger: A+C costs only EGP ${n(ac.cost)} and keeps cash ≥ 0 (low ${n(ac.low)}), but leaves a ${n(ac.gap)} gap. I flag it as the lower-cost alternative, not the primary.`, ar: `اعتراض: (A+C) يكلف ${n(ac.cost)} فقط ويحافظ على نقد غير سالب (أدنى ${n(ac.low)})، لكنه يترك فجوة ${n(ac.gap)}. أقترحه كبديل أقل تكلفة لا كخطة أساسية.` } }
  },
})

STEPS.push({
  persona: 'detective',
  tool: 'stress_plan',
  input: (prev) => ({ ids: (prev.optimize_plan?.selected as string[] | undefined) ?? [] }),
  say: (o) => {
    const c = o.cases as { id: string; title: string; low: number; applicable: boolean }[]
    const worst = [...c].filter((x) => x.applicable).sort((a, b) => a.low - b.low)[0]
    if (!worst) return null
    return { kind: 'dissent', text: { en: `Stress on selected plan: worst case "${worst.title}" → low EGP ${n(worst.low)}. Plan depends on counterparties' confirmations.`, ar: `اختبار الضغط على الخطة المختارة: أسوأ حالة "${worst.title}" ← أدنى نقد ${n(worst.low)}. تعتمد الخطة على تأكيدات الأطراف المقابلة.` } }
  },
})

STEPS.push({
  persona: 'cfo',
  tool: 'get_cash_now',
  input: {},
  say: (_o, prev) => {
    const opt = prev.optimize_plan ?? {}
    const sel = (opt.selected as string[] | undefined)?.join('+') || '—'
    const met = opt.targetMet === true
    return {
      kind: 'summary',
      text: {
        en: met
          ? `Summary: the solver (not this board) establishes ${sel} as meeting the reserve target in this scenario. Financing remains scenario-only until a verified facility exists.`
          : `Summary: the solver (not this board) establishes ${sel} as best partial relief. Reserve target remains UNMET by EGP ${n(opt.gap)}. Owner decides: accept the gap, or explore financing F as a separate scenario requiring a verified facility. No success declared.`,
        ar: met
          ? `الخلاصة: المُحسِّن (وليس هذا المجلس) يحدد ${sel} كخطة تحقق هدف الاحتياطي في هذا السيناريو. يبقى التمويل سيناريو فقط حتى يتوفر تسهيل موثق.`
          : `الخلاصة: المُحسِّن (وليس هذا المجلس) يحدد ${sel} كأفضل تخفيف جزئي. هدف الاحتياطي لم يتحقق بفارق ${n(opt.gap)} جنيه. القرار للمالك: قبول الفجوة أو دراسة التمويل F كسيناريو منفصل يتطلب تسهيلًا موثقًا. لا يُعلن نجاح.`,
      },
    }
  },
})

export const BOARD_STEPS = STEPS

/** Runs the board by executing real tool calls in order. `paceMs` only spaces UI updates (labeled in UI). */
export async function runBoard(ctx: ToolCtx, onEvent: (e: BoardEvent) => void, paceMs = 0): Promise<ToolCall[]> {
  const calls: ToolCall[] = []
  const prev: Record<string, Record<string, unknown>> = {}
  for (const p of new Set(STEPS.map((s) => s.persona))) onEvent({ persona: p, status: 'queued' })
  for (const step of STEPS) {
    onEvent({ persona: step.persona, status: 'running' })
    if (paceMs) await new Promise((r) => setTimeout(r, paceMs))
    const persona = PERSONAS.find((p) => p.id === step.persona)!
    const input = typeof step.input === 'function' ? step.input(prev) : step.input
    const call = callTool(ctx, persona.name.en, persona.scopes, step.tool, input)
    calls.push(call)
    if (call.status !== 'completed' || !call.output) {
      onEvent({ persona: step.persona, status: 'error', call })
      continue
    }
    prev[step.tool] = call.output
    const msg = step.say(call.output, prev)
    onEvent({ persona: step.persona, status: 'completed', call, message: msg ? { ...msg, persona: step.persona, citations: call.citations, callIds: [call.id] } : undefined })
  }
  return calls
}
