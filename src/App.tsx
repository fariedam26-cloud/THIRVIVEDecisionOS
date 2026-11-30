import { Building2, ClipboardCheck, Database, FlaskConical, Globe2, Settings2, Target, Volume2, VolumeX } from 'lucide-react'
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { DICT, useT, type Key } from './i18n'
import { useActiveWorld, useTwin } from './state/derived'
import { useApp, type View } from './state/store'
import { WorldStage } from './views/WorldStage'

const LabView = lazy(() => import('./views/LabView'))
const OpsView = lazy(() => import('./views/OpsView'))
const EvidenceView = lazy(() => import('./views/EvidenceView'))
const WorkspaceView = lazy(() => import('./views/WorkspaceView'))

const NAV: { id: View; key: Key; icon: ReactNode }[] = [
  { id: 'world', key: 'nav_world', icon: <Globe2 size={19} /> },
  { id: 'mission', key: 'nav_mission', icon: <Target size={19} /> },
  { id: 'lab', key: 'nav_lab', icon: <FlaskConical size={19} /> },
  { id: 'hq', key: 'nav_hq', icon: <Building2 size={19} /> },
  { id: 'ops', key: 'nav_ops', icon: <ClipboardCheck size={19} /> },
  { id: 'evidence', key: 'nav_evidence', icon: <Database size={19} /> },
  { id: 'workspace', key: 'nav_workspace', icon: <Settings2 size={19} /> },
]

function Logo() {
  return (
    <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden>
      <path d="M16 2 28 9v14l-12 7-12-7V9z" fill="none" stroke="#65DDE6" strokeWidth="1.6" />
      <path d="M16 9 22 12.5v7L16 23l-6-3.5v-7z" fill="#65DDE6" opacity=".9" />
      <path d="M16 2v7M28 9l-6 3.5M4 9l6 3.5" stroke="#65DDE6" strokeWidth="1" opacity=".5" />
    </svg>
  )
}

function Rail() {
  const { t } = useT()
  const view = useApp((s) => s.view)
  const set = useApp((s) => s.set)
  const pending = useApp((s) => s.actions.filter((a) => a.status === 'ready').length)
  return (
    <nav aria-label="Primary" className="hidden md:flex flex-col items-center w-[84px] shrink-0 border-e border-line bg-ink-2/80 py-3 gap-1">
      <div className="mb-3 flex flex-col items-center gap-1">
        <Logo />
        <span className="text-[9.5px] font-bold tracking-[0.18em] text-cyan">NEXT</span>
      </div>
      {NAV.map((n) => (
        <button
          key={n.id}
          type="button"
          onClick={() => set({ view: n.id, flags: n.id === 'mission' ? { ...useApp.getState().flags, brief: true } : useApp.getState().flags })}
          aria-current={view === n.id ? 'page' : undefined}
          className={`relative w-[70px] rounded-xl py-2 flex flex-col items-center gap-1 text-[10.5px] font-medium transition-colors ${view === n.id ? 'bg-surface text-cyan' : 'text-muted hover:text-text hover:bg-surface/60'}`}
        >
          {n.icon}
          <span className="leading-tight text-center">{t(n.key)}</span>
          {n.id === 'ops' && pending > 0 && <span className="absolute top-1 end-2 min-w-4 h-4 px-1 rounded-full bg-watch text-[10px] text-ink font-bold num">{pending}</span>}
        </button>
      ))}
    </nav>
  )
}

function BottomNav() {
  const { t } = useT()
  const view = useApp((s) => s.view)
  const set = useApp((s) => s.set)
  const items = NAV.filter((n) => ['world', 'mission', 'lab', 'hq', 'ops', 'workspace'].includes(n.id))
  return (
    <nav aria-label="Primary" className="md:hidden grid grid-cols-6 border-t border-line bg-ink-2 shrink-0" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
      {items.map((n) => (
        <button key={n.id} type="button" onClick={() => set({ view: n.id, flags: n.id === 'mission' ? { ...useApp.getState().flags, brief: true } : useApp.getState().flags })} aria-current={view === n.id ? 'page' : undefined} className={`py-2 flex flex-col items-center gap-0.5 text-[10px] ${view === n.id ? 'text-cyan' : 'text-muted'}`}>
          {n.icon}
          <span className="truncate max-w-full px-0.5">{t(n.key)}</span>
        </button>
      ))}
    </nav>
  )
}

function TopBar() {
  const { t, lang } = useT()
  const s = useApp()
  const twin = useTwin()
  const world = useActiveWorld()
  const title = t(NAV.find((n) => n.id === s.view)!.key)
  const modes: { id: typeof s.mode; key: Key; disabled?: boolean }[] = [
    { id: 'expected', key: 'mode_expected' },
    { id: 'scenario', key: 'mode_scenario', disabled: s.scenario.length === 0 },
    { id: 'replay', key: 'mode_replay' },
  ]
  return (
    <header className="flex items-center gap-2 md:gap-3 px-3 md:px-4 h-14 border-b border-line bg-ink/90 shrink-0 z-20">
      <div className="md:hidden">
        <Logo />
      </div>
      <div className="min-w-0 hidden sm:block">
        <div className="text-[15px] font-semibold leading-tight truncate">{title}</div>
        <div className="text-[11px] text-dim truncate hidden sm:block">{DICT[lang].brand} · {t('tagline')}</div>
      </div>
      <div role="radiogroup" aria-label="Data mode" className="ms-auto md:ms-4 flex rounded-lg border border-line bg-ink-2 p-0.5 text-[12px]">
        {modes.map((m) => (
          <button key={m.id} role="radio" aria-checked={s.mode === m.id} disabled={m.disabled} onClick={() => s.set({ mode: m.id })} className={`px-2 md:px-3 py-1 rounded-md font-medium disabled:opacity-35 ${s.mode === m.id ? (m.id === 'scenario' ? 'bg-scenario/20 text-scenario' : m.id === 'replay' ? 'bg-watch/15 text-watch' : 'bg-surface-2 text-cyan') : 'text-muted'}`}>
            {t(m.key)}
            {m.id === 'scenario' && s.scenario.length > 0 && <span className="num ms-1">{s.scenario.join('')}</span>}
          </button>
        ))}
      </div>
      <div className="hidden lg:flex items-center gap-2 ms-auto text-[11.5px] text-muted">
        <span className="chip text-watch" title={twin.fixture.source_note}>
          SYNTHETIC · {twin.fixture.id}
        </span>
        <span className="num">
          {twin.fixture.start_date} → {twin.fixture.end_date}
        </span>
        {world.mode === 'expected' && s.settlements.length > 0 && <span className="chip text-text">+{s.settlements.length} actual</span>}
      </div>
      <div className="flex items-center gap-1.5 ms-auto lg:ms-2">
        {(s.view === 'world' || s.view === 'mission' || s.view === 'hq') && (
          <div role="radiogroup" aria-label="Display" className="hidden sm:flex rounded-lg border border-line bg-ink-2 p-0.5 text-[12px]">
            {(['3d', 'table'] as const).map((d) => (
              <button key={d} role="radio" aria-checked={s.display === d} onClick={() => s.set({ display: d })} className={`px-2.5 py-1 rounded-md font-medium ${s.display === d ? 'bg-surface-2 text-cyan' : 'text-muted'}`}>
                {t(d === '3d' ? 'view_3d' : 'view_table')}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="btn !px-2.5 !py-1.5" aria-pressed={s.sound} aria-label={`${t('sound')}: ${s.sound ? t('on') : t('off')}`} onClick={() => s.set({ sound: !s.sound })}>
          {s.sound ? <Volume2 size={15} /> : <VolumeX size={15} />}
        </button>
        <button type="button" className="btn !px-2.5 !py-1.5 font-semibold" onClick={() => s.set({ lang: lang === 'en' ? 'ar' : 'en' })} aria-label={t('language')}>
          {lang === 'en' ? 'عربي' : 'EN'}
        </button>
      </div>
    </header>
  )
}

export default function App() {
  const lang = useApp((s) => s.lang)
  const view = useApp((s) => s.view)
  const playing = useApp((s) => s.playing)
  const set = useApp((s) => s.set)
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
    document.title = lang === 'ar' ? 'ثرايف نكست · عالم النقد' : 'THIRVIVE Next · Cash World'
  }, [lang])
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => {
      const d = useApp.getState().day
      if (d >= 91) set({ playing: false })
      else set({ day: d + 1 })
    }, 420)
    return () => clearInterval(id)
  }, [playing, set])
  const stage = view === 'world' || view === 'mission' || view === 'hq'
  return (
    <div className="h-full flex flex-col md:flex-row bg-ink text-text">
      <Rail />
      <div className="flex-1 min-w-0 min-h-0 flex flex-col">
        <TopBar />
        <main className="relative flex-1 min-h-0">
          {stage ? (
            <WorldStage />
          ) : (
            <Suspense fallback={<div className="p-6 text-muted">…</div>}>
              <div className="absolute inset-0 overflow-y-auto scroll-thin">
                {view === 'lab' && <LabView />}
                {view === 'ops' && <OpsView />}
                {view === 'evidence' && <EvidenceView />}
                {view === 'workspace' && <WorkspaceView />}
              </div>
            </Suspense>
          )}
        </main>
        <BottomNav />
      </div>
    </div>
  )
}
