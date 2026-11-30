import { useEffect, useMemo, useState } from 'react'
import { evaluatePlan } from '../core/twin.ts'
import { useL, useT } from '../i18n'
import { STATUS_COLOR, statusOf, useBaseline, useTwin } from '../state/derived'
import { useApp } from '../state/store'
import { CityCanvas, type SceneProps } from '../world/CityScene'
import type { CashPath, DayRow } from '../core/types.ts'
import { PLACES, type PlaceId } from '../world/model'
import { egp, egpSigned } from '../ui/format'

function useIsWide() {
  const [w, setW] = useState(() => window.matchMedia('(min-width: 900px)').matches)
  useEffect(() => {
    const m = window.matchMedia('(min-width: 900px)')
    const on = () => setW(m.matches)
    m.addEventListener('change', on)
    return () => m.removeEventListener('change', on)
  }, [])
  return w
}

export function ParallelWorlds() {
  const { t, lang } = useT()
  const L = useL()
  const s = useApp()
  const twin = useTwin()
  const base = useBaseline()
  const wide = useIsWide()
  const [side, setSide] = useState<'base' | 'plan'>('plan')
  const ids = s.plan?.ids ?? s.solve?.diagnostic.selected ?? s.scenario
  const plan = useMemo(() => evaluatePlan(twin, ids, { state: 'scenario' }), [twin, ids.join()])
  const labels = useMemo(() => Object.fromEntries((Object.keys(PLACES) as PlaceId[]).map((id) => [id, t(PLACES[id].label)])) as Record<PlaceId, string>, [t])
  const rowB = base.path.days[s.day - 1]
  const rowP = plan.path.days[s.day - 1]
  const common = { day: s.day, selected: null, focus: 'city', fEnabled: s.eligibility.F === 'eligible', board: s.board.status, reduced: s.reducedMotion, compact: true, labels, reviewCount: 0, actionCount: 0, fallback: <div className="p-4 text-muted text-[12px]">{t('webgl_off')}</div> }
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <input type="range" min={1} max={91} value={s.day} onChange={(e) => s.set({ day: Number(e.target.value) })} className="flex-1 min-w-[180px]" aria-label={t('selected_day')} />
        <div className="panel px-3 py-1.5 text-[12.5px] num">
          Δ D{s.day}: <b className="text-scenario">{egpSigned(rowP.closing - rowB.closing, lang)}</b> · Δ {t('low_point')}: <b className="text-scenario">{egpSigned(plan.path.low - base.path.low, lang)}</b>
        </div>
      </div>
      {wide ? (
        <div className="grid grid-cols-2 gap-3">
          <WorldPane which="base" common={common} path={base.path} title={t('baseline')} row={rowB} stats={base.path} />
          <WorldPane which="plan" common={common} path={plan.path} title={`${t('plan')} · ${plan.key}`} row={rowP} stats={plan.path} />
        </div>
      ) : (
        <>
          <div className="flex rounded-lg border border-line p-0.5 text-[12px] w-fit" role="radiogroup" aria-label={t('parallel')}>
            {(['base', 'plan'] as const).map((x) => (
              <button key={x} role="radio" aria-checked={side === x} onClick={() => setSide(x)} className={`px-3 py-1 rounded-md ${side === x ? 'bg-surface-2 text-cyan' : 'text-muted'}`}>
                {x === 'base' ? t('baseline') : t('plan')}
              </button>
            ))}
          </div>
          <WorldPane which={side} common={common} path={side === 'base' ? base.path : plan.path} title={side === 'base' ? t('baseline') : `${t('plan')} · ${plan.key}`} row={side === 'base' ? rowB : rowP} stats={side === 'base' ? base.path : plan.path} />
          <p className="text-[11px] text-dim">{L('Single-render fallback on small screens; same day and snapshot.', 'عرض واحد على الشاشات الصغيرة؛ اليوم واللقطة نفسها.')}</p>
        </>
      )}
    </div>
  )
}

type Common = Omit<SceneProps, 'path' | 'syncId'> & { fallback: React.ReactNode }

function WorldPane({ which, common, path, title, row, stats }: { which: 'base' | 'plan'; common: Common; path: CashPath; title: string; row: DayRow; stats: CashPath }) {
  const { t, lang } = useT()
  return (
    <div className="relative rounded-xl overflow-hidden border border-line h-[340px] md:h-[400px]">
      <CityCanvas {...common} path={path} syncId={which} ariaLabel={title} />
      <div className="absolute top-2 start-2 panel px-2.5 py-1.5">
        <div className="eyebrow">{title}</div>
        <div className="num text-[15px] font-semibold" style={{ color: STATUS_COLOR[statusOf(row.closing, stats.reserve)] }}>
          D{row.day}: {egp(row.closing, lang)}
        </div>
        <div className="num text-[11px] text-muted">
          {t('low_point')} {egp(stats.low, lang)} · {t('reserve_gap')} {egp(stats.reserveGap, lang)}
        </div>
      </div>
    </div>
  )
}
