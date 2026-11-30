import { Pause, Play, RotateCcw } from 'lucide-react'
import { useT } from '../i18n'
import { useActiveWorld } from '../state/derived'
import { useApp } from '../state/store'
import { CashChart } from '../ui/CashChart'
import { egp, shortDate } from '../ui/format'

export function Timeline() {
  const { t, lang } = useT()
  const s = useApp()
  const w = useActiveWorld()
  const row = w.path.days[s.day - 1]
  const series = [{ path: w.path, color: w.mode === 'scenario' ? '#B49CFF' : '#65DDE6', label: w.mode === 'scenario' ? t('scenario') : t('baseline'), dash: w.mode === 'replay' ? '5 4' : undefined }]
  if (w.ghost) series.push({ path: w.ghost, color: '#8fb0cc', label: t('baseline'), dash: '4 4' })
  return (
    <div className="panel px-3 pt-2 pb-2 max-w-[1400px] mx-auto">
      <div className="flex items-center gap-2 md:gap-3">
        <button type="button" className="btn btn-primary !p-2 !rounded-full" onClick={() => s.set({ playing: !s.playing, day: !s.playing && s.day >= 91 ? 1 : s.day })} aria-label={s.playing ? t('pause') : t('play')}>
          {s.playing ? <Pause size={15} /> : <Play size={15} />}
        </button>
        <button type="button" className="btn !p-2 !rounded-full" onClick={() => s.set({ playing: false, day: 40 })} aria-label={t('reset')}>
          <RotateCcw size={14} />
        </button>
        <div className="min-w-0">
          <div className="eyebrow hidden sm:block">{t('timeline')}</div>
          <div className="text-[12.5px] num whitespace-nowrap">
            <span className="text-text font-semibold">D{s.day}</span>
            <span className="text-muted"> · {shortDate(row.date, lang)} · W{row.week} · </span>
            <span className="text-text">{egp(row.closing, lang)}</span>
          </div>
        </div>
        <div className="ms-auto hidden md:flex items-center gap-3 text-[11px] text-muted">
          {series.map((x) => (
            <span key={x.label} className="flex items-center gap-1.5">
              <svg width="18" height="4" aria-hidden>
                <line x1="0" y1="2" x2="18" y2="2" stroke={x.color} strokeWidth="2" strokeDasharray={x.dash} />
              </svg>
              {x.label}
            </span>
          ))}
          <span className="flex items-center gap-1.5">
            <svg width="18" height="4" aria-hidden>
              <line x1="0" y1="2" x2="18" y2="2" stroke="#E8B75A" strokeWidth="2" strokeDasharray="4 3" />
            </svg>
            {t('reserve')}
          </span>
          <span className="text-dim">{t('same_day')}</span>
        </div>
      </div>
      <div className="mt-1">
        <CashChart series={series} reserve={w.path.reserve} day={s.day} onDay={(d) => s.set({ day: d, playing: false })} height={86} ariaLabel={`${t('timeline')}: ${egp(w.path.low, lang)} D${w.path.lowDay}`} />
      </div>
      <input
        type="range"
        min={1}
        max={91}
        value={s.day}
        onChange={(e) => s.set({ day: Number(e.target.value), playing: false })}
        className="w-full -mt-1"
        aria-label={t('selected_day')}
        aria-valuetext={`D${s.day}, ${row.date}, ${egp(row.closing, lang)}`}
      />
    </div>
  )
}
