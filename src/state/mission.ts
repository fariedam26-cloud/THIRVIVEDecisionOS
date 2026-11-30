import { useApp, type View } from './store'

export interface MissionStep {
  id: string
  en: string
  ar: string
  done: boolean
  view: View
}

/** Mission lifecycle (spec C05): detect → brief → investigate → simulate → solve → compare → board → decide → approve → execute → verify → learn. */
export function useMissionSteps(): MissionStep[] {
  const s = useApp()
  return [
    { id: 'detect', en: 'Detect pressure', ar: 'رصد الضغط', done: true, view: 'world' },
    { id: 'brief', en: 'Read mission brief', ar: 'قراءة موجز المهمة', done: s.flags.brief, view: 'mission' },
    { id: 'investigate', en: 'Investigate D40 evidence', ar: 'فحص أدلة اليوم 40', done: s.flags.investigated, view: 'world' },
    { id: 'simulate', en: 'Simulate a scenario', ar: 'محاكاة سيناريو', done: s.flags.simulated, view: 'lab' },
    { id: 'solve', en: 'Run strict + diagnostic solve', ar: 'تشغيل الحل الصارم والتشخيصي', done: Boolean(s.solve), view: 'lab' },
    { id: 'compare', en: 'Compare parallel worlds', ar: 'مقارنة العوالم المتوازية', done: s.flags.compared, view: 'lab' },
    { id: 'board', en: 'Convene the AI Board', ar: 'عقد المجلس الذكي', done: Boolean(s.board.ranAt), view: 'hq' },
    { id: 'decide', en: 'Select a plan', ar: 'اختيار خطة', done: Boolean(s.plan), view: 'lab' },
    { id: 'approve', en: 'Approve exact actions', ar: 'اعتماد الإجراءات', done: s.actions.some((a) => a.approval), view: 'ops' },
    { id: 'execute', en: 'Simulated execution', ar: 'تنفيذ محاكى', done: s.actions.some((a) => a.status === 'executed'), view: 'ops' },
    { id: 'verify', en: 'Verify independent outcome', ar: 'التحقق من النتيجة المستقلة', done: s.reconciliations.length > 0, view: 'ops' },
    { id: 'learn', en: 'Record decision memory', ar: 'تسجيل ذاكرة القرار', done: s.memory.length > 0, view: 'ops' },
  ]
}
