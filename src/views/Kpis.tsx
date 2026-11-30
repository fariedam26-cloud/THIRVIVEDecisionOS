import { useT } from '../i18n'
import { statusOf, STATUS_COLOR, useActiveWorld } from '../state/derived'
import { useApp } from '../state/store'
import { egp, shortDate } from '../ui/format'
import { StatusPill } from '../ui/primitives'

function Card({ label, value, sub, color, accent }: { label: string; value: string; sub?: React.ReactNode; color?: string; accent?: string }) {
  return (
    <div className="panel px-3 py-2 min-w-[150px] md:min-w-0 md:flex-1 shrink-0 relative overflow-hidden">
      {accent && <div className="absolute inset-y-0 start-0 w-[3px]" style={{ background: accent }} />}
      <div className="eyebrow truncate">{label}</div>
      <div className="num text-[17px] md:text-[18px] font-semibold leading-tight mt-0.5 whitespace-nowrap" style={{ color }}>
        {value}
      </div>
      {sub && <div className="text-[11px] text-muted mt-0.5 whitespace-nowrap">{sub}</div>}
    </div>
  )
}

export function Kpis() {
  const { t, lang } = useT()
  const day = useApp((s) => s.day)
  const w = useActiveWorld()
  const p = w.path
  const row = p.days[day - 1]
  const st = statusOf(p.low, p.reserve)
  const selSt = statusOf(row.closing, p.reserve)
  const modeTag = w.mode === 'scenario' ? t('state_scenario') : w.mode === 'replay' ? t('mode_replay') : t('state_expected')
  return (
    <div className="flex gap-2 overflow-x-auto scroll-thin pb-1 md:pb-0 max-w-[1100px]" aria-label="Key figures">
      <Card label={t('cash_now')} value={egp(p.opening, lang)} sub={<StatusPill status={statusOf(p.opening, p.reserve)} />} accent={STATUS_COLOR.safe} />
      <Card label={t('low_point')} value={egp(p.low, lang)} color={STATUS_COLOR[st]} sub={<span className="num">D{p.lowDay} · {shortDate(p.days[p.lowDay - 1].date, lang)} · {modeTag}</span>} accent={STATUS_COLOR[st]} />
      <Card
        label={t('first_breach')}
        value={p.firstBreachDay ? `D${p.firstBreachDay} · W${p.days[p.firstBreachDay - 1].week}` : '—'}
        color={p.firstBreachDay ? STATUS_COLOR.critical : STATUS_COLOR.safe}
        sub={p.firstBreachDay ? shortDate(p.days[p.firstBreachDay - 1].date, lang) : lang === 'ar' ? 'لا خرق في الأفق' : 'No breach in horizon'}
        accent={p.firstBreachDay ? STATUS_COLOR.critical : STATUS_COLOR.safe}
      />
      <Card label={t('reserve_gap')} value={egp(p.reserveGap, lang)} color={p.reserveGap ? STATUS_COLOR.pressure : STATUS_COLOR.safe} sub={`${t('reserve')} ${egp(p.reserve, lang)}`} accent={p.reserveGap ? STATUS_COLOR.pressure : STATUS_COLOR.safe} />
      <Card label={`${t('selected_day')} · D${day}`} value={egp(row.closing, lang)} color={STATUS_COLOR[selSt]} sub={<span className="num">{shortDate(row.date, lang)} · W{row.week}</span>} accent="#65DDE6" />
    </div>
  )
}
