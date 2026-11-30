import type { ReactNode } from 'react'
import type { CashState } from '../core/types.ts'
import type { SolverStatus } from '../core/solver/types.ts'
import { useT } from '../i18n'
import { STATUS_COLOR } from '../state/derived'

export function StateBadge({ state }: { state: CashState }) {
  const { t } = useT()
  const map: Record<CashState, [string, string]> = {
    actual: ['#EAF5FF', t('state_actual')],
    expected: ['#65DDE6', t('state_expected')],
    conditional: ['#E8B75A', t('state_conditional')],
    scenario: ['#B49CFF', t('state_scenario')],
  }
  const [c, l] = map[state]
  return (
    <span className="chip" style={{ color: c, borderStyle: state === 'scenario' || state === 'conditional' ? 'dashed' : 'solid' }}>
      {l}
    </span>
  )
}

export function StatusPill({ status }: { status: keyof typeof STATUS_COLOR }) {
  const { t } = useT()
  const shape = { safe: '●', watch: '▲', pressure: '◆', critical: '■' }[status]
  return (
    <span className="chip" style={{ color: STATUS_COLOR[status] }}>
      <span aria-hidden>{shape}</span>
      {t(status)}
    </span>
  )
}

const SOLVER_COLOR: Record<SolverStatus, string> = { OPTIMAL: '#35CDA2', FEASIBLE: '#65DDE6', INFEASIBLE: '#EF6969', UNKNOWN: '#E8B75A', TIME_LIMIT: '#E8B75A', ERROR: '#EF6969' }
export function SolverBadge({ status }: { status: SolverStatus }) {
  return (
    <span className="chip num" style={{ color: SOLVER_COLOR[status] }}>
      {status}
    </span>
  )
}

export function Section({ title, eyebrow, right, children, className = '' }: { title?: ReactNode; eyebrow?: ReactNode; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel-solid p-4 ${className}`}>
      {(title || eyebrow || right) && (
        <header className="flex flex-wrap items-start justify-between gap-3 mb-3">
          <div>
            {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
            {title && <h2 className="text-[15px] font-semibold text-text leading-tight">{title}</h2>}
          </div>
          {right}
        </header>
      )}
      {children}
    </section>
  )
}

export function Stat({ label, value, sub, color }: { label: ReactNode; value: ReactNode; sub?: ReactNode; color?: string }) {
  return (
    <div className="min-w-0">
      <div className="eyebrow truncate">{label}</div>
      <div className="num text-[19px] font-semibold leading-tight mt-0.5" style={{ color }}>
        {value}
      </div>
      {sub && <div className="text-[11.5px] text-muted mt-0.5 truncate">{sub}</div>}
    </div>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'danger' | 'ok'; children: ReactNode }) {
  const c = { info: '#65DDE6', warn: '#E8B75A', danger: '#EF6969', ok: '#35CDA2' }[tone]
  return (
    <div className="rounded-lg px-3 py-2 text-[12.5px] leading-snug" style={{ background: c + '14', border: `1px solid ${c}55`, color: '#d9ecfb' }}>
      {children}
    </div>
  )
}

export function Mono({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`font-mono text-[11.5px] text-muted ${className}`}>{children}</span>
}
