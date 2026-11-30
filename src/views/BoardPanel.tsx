import { AlertTriangle, CheckCircle2, Circle, Clock, Loader2, Users } from 'lucide-react'
import { PERSONAS, type TaskStatus } from '../core/board.ts'
import { convene } from '../state/ops'
import { useL, useT } from '../i18n'
import { useApp } from '../state/store'
import { Mono, Notice } from '../ui/primitives'

const ST: Record<TaskStatus, { c: string; icon: React.ReactNode; en: string; ar: string }> = {
  idle: { c: '#5f82a2', icon: <Circle size={12} />, en: 'idle', ar: 'خامل' },
  queued: { c: '#E8B75A', icon: <Clock size={12} />, en: 'queued', ar: 'في الانتظار' },
  running: { c: '#65DDE6', icon: <Loader2 size={12} className="animate-spin" />, en: 'running', ar: 'قيد التشغيل' },
  completed: { c: '#35CDA2', icon: <CheckCircle2 size={12} />, en: 'completed', ar: 'مكتمل' },
  error: { c: '#EF6969', icon: <AlertTriangle size={12} />, en: 'error', ar: 'خطأ' },
}

export function BoardPanel() {
  const { t, lang } = useT()
  const L = useL()
  const b = useApp((s) => s.board)
  const set = useApp((s) => s.set)
  const kindColor = { finding: '#65DDE6', dissent: '#F08B46', question: '#E8B75A', summary: '#EAF5FF' }
  return (
    <div className="panel p-4 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="eyebrow text-cyan">08 · {t('nav_hq')}</div>
          <h2 className="text-[19px] font-semibold mt-0.5">{t('board')}</h2>
        </div>
        <button type="button" className="btn !py-1 !text-[12px]" onClick={() => set({ view: 'world' })}>
          {t('back_city')}
        </button>
      </div>
      <Notice tone="info">{t('board_note')}</Notice>
      <div className="grid grid-cols-2 gap-2">
        {PERSONAS.map((p) => {
          const st = ST[b.status[p.id]]
          return (
            <div key={p.id} className="rounded-lg border border-line p-2.5" style={{ borderColor: b.status[p.id] === 'running' ? '#65DDE688' : undefined }}>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: p.color }} aria-hidden />
                <span className="text-[12.5px] font-semibold truncate">{p.name[lang]}</span>
              </div>
              <div className="text-[11px] text-dim mt-0.5 truncate">{p.role[lang]}</div>
              <div className="flex items-center gap-1 mt-1.5 text-[11px] font-medium" style={{ color: st.c }}>
                {st.icon} {lang === 'ar' ? st.ar : st.en}
              </div>
            </div>
          )
        })}
      </div>
      <button type="button" className="btn btn-primary w-full justify-center" disabled={b.running} onClick={() => convene()}>
        <Users size={15} /> {b.running ? L('Board working…', 'المجلس يعمل…') : t('convene')}
      </button>
      <p className="text-[11px] text-dim">{L('Statuses come from real tool-call events. A 260 ms UI pacing between calls is applied for legibility (0 ms with reduced motion); the calls themselves complete in milliseconds.', 'الحالات مأخوذة من أحداث استدعاء أدوات حقيقية. يُضاف تباعد 260 مللي ثانية للعرض فقط (0 مع تقليل الحركة).')}</p>
      {b.messages.length > 0 && (
        <div className="space-y-2" aria-live="polite">
          {b.messages.map((m, i) => {
            const p = PERSONAS.find((x) => x.id === m.persona)!
            return (
              <div key={i} className="rounded-lg bg-ink/60 border border-line p-2.5">
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-2 h-2 rounded-full" style={{ background: p.color }} />
                  <span className="text-[12px] font-semibold">{p.name[lang]}</span>
                  <span className="chip !text-[10px]" style={{ color: kindColor[m.kind] }}>{m.kind}</span>
                  <Mono className="ms-auto">{m.callIds.join(',')}</Mono>
                </div>
                <p className="text-[12.5px] leading-snug">{m.text[lang]}</p>
                {m.citations.length > 0 && <div className="text-[10.5px] text-dim mt-1 truncate">cites: {m.citations.slice(0, 6).join(', ')}</div>}
              </div>
            )
          })}
        </div>
      )}
      {b.calls.length > 0 && (
        <details className="rounded-lg border border-line">
          <summary className="px-3 py-2 text-[12.5px] font-semibold cursor-pointer">{t('tool_log')} ({b.calls.length})</summary>
          <div className="px-3 pb-3 space-y-1.5 max-h-72 overflow-y-auto scroll-thin">
            {b.calls.map((c) => (
              <div key={c.id} className="text-[11px] font-mono border-b border-line/50 pb-1.5">
                <div className="flex gap-2">
                  <span className="text-cyan">{c.id}</span>
                  <span>{c.tool}</span>
                  <span className={c.status === 'completed' ? 'text-safe' : 'text-critical'}>{c.status}</span>
                  <span className="ms-auto text-dim">{c.ms.toFixed(1)} ms</span>
                </div>
                <div className="text-dim truncate">in {JSON.stringify(c.input)} · out {JSON.stringify(c.output).slice(0, 140)}…</div>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
