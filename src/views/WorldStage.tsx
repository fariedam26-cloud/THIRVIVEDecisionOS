import { useEffect, useMemo } from 'react'
import { useT } from '../i18n'
import { useActiveWorld, useTwin } from '../state/derived'
import { useApp } from '../state/store'
import { CityCanvas, hasWebGL } from '../world/CityScene'
import { PLACES, type PlaceId } from '../world/model'
import { BoardPanel } from './BoardPanel'
import { Inspector } from './Inspector'
import { Kpis } from './Kpis'
import { MissionCard, MissionPanel } from './MissionPanel'
import { TableView } from './TableView'
import { Timeline } from './Timeline'
import { PerfHud } from './PerfHud'

export function WorldStage() {
  const { t, lang } = useT()
  const s = useApp()
  const twin = useTwin()
  const world = useActiveWorld()
  useEffect(() => {
    if (!hasWebGL()) useApp.getState().set({ webgl: false, display: 'table' })
  }, [])
  const labels = useMemo(() => Object.fromEntries((Object.keys(PLACES) as PlaceId[]).map((id) => [id, t(PLACES[id].label)])) as Record<PlaceId, string>, [t])
  const focus = s.view === 'hq' ? 'hq' : s.selected && s.selected in PLACES ? s.selected : 'city'
  const solveCaption = s.solve ? `${s.solve.strict.status} / ${s.solve.diagnostic.status}` : s.board.running ? 'running' : 'idle'
  const onSelect = (id: string | null) => {
    if (id === 'hq') return s.set({ view: 'hq', selected: null })
    s.set({ selected: id, sheet: Boolean(id), flags: id === 'core' && s.day === 40 ? { ...s.flags, investigated: true } : s.flags })
  }
  const table = s.display === 'table' || !s.webgl
  return (
    <div className="absolute inset-0">
      {table ? (
        <div className="absolute inset-0 overflow-y-auto scroll-thin pb-56 md:pb-44">
          {!s.webgl && <div className="m-3 text-watch text-[12.5px]">{t('webgl_off')}</div>}
          <TableView />
        </div>
      ) : (
        <CityCanvas
          ariaLabel={lang === 'ar' ? 'عالم نقد ثلاثي الأبعاد. استخدم قائمة الكيانات أو عرض الجدول للوصول بلوحة المفاتيح.' : '3D Cash World. Use the entity list or the Table view for keyboard access.'}
          path={world.path}
          ghost={world.ghost}
          day={s.day}
          selected={s.selected}
          onSelect={onSelect}
          focus={focus}
          fEnabled={s.eligibility.F === 'eligible'}
          board={s.board.status}
          hqCaption={solveCaption}
          reduced={s.reducedMotion}
          labels={labels}
          reviewCount={twin.ingest.reviewQueue.length}
          actionCount={s.actions.length}
          fallback={<TableView />}
          onGLError={() => s.set({ webgl: false, display: 'table' })}
        />
      )}
      {/* subtle vignette for legibility */}
      {!table && <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 55%, #081726cc 100%)' }} />}
      <div className="pointer-events-none absolute inset-0 flex flex-col">
        <div className="pointer-events-auto p-2 md:p-3">
          <Kpis />
        </div>
        <div className="flex-1 min-h-0 relative">
          {s.view === 'world' && !table && (
            <div className="pointer-events-auto absolute top-0 start-2 md:start-3 w-[min(340px,calc(100%-1rem))] hidden md:block">
              <MissionCard />
            </div>
          )}
          {s.view === 'mission' && (
            <div className="pointer-events-auto absolute inset-x-2 top-0 bottom-2 md:inset-x-auto md:start-3 md:w-[440px] overflow-y-auto scroll-thin">
              <MissionPanel />
            </div>
          )}
          {s.view === 'hq' && (
            <div className="pointer-events-auto absolute inset-x-2 top-0 bottom-2 md:inset-x-auto md:end-3 md:w-[460px] overflow-y-auto scroll-thin">
              <BoardPanel />
            </div>
          )}
          {s.view === 'world' && !table && <Inspector />}
          {s.perfHud && (
            <div className="absolute bottom-2 start-2 md:start-3">
              <PerfHud />
            </div>
          )}
        </div>
        <div className="pointer-events-auto p-2 md:p-3 pt-0">
          <Timeline />
        </div>
      </div>
    </div>
  )
}
