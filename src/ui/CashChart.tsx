import { useEffect, useRef, useState } from 'react'
import type { CashPath } from '../core/types.ts'
import { k } from './format'

export interface Series {
  path: CashPath
  color: string
  dash?: string
  label: string
}

/** Daily cash path chart, synchronized with the world's selected day. Same numbers as the 3D core. */
export function CashChart({ series, reserve, day, onDay, height = 120, compact = false, ariaLabel }: { series: Series[]; reserve: number; day: number; onDay?: (d: number) => void; height?: number; compact?: boolean; ariaLabel: string }) {
  const ref = useRef<SVGSVGElement>(null)
  const [W, setW] = useState(1000)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const H = height
  const padL = compact ? 6 : 44
  const padR = 8
  const padT = 10
  const padB = compact ? 6 : 18
  const all = series.flatMap((s) => s.path.days.map((d) => d.closing))
  const max = Math.max(...all, reserve) * 1.05
  const min = Math.min(...all, 0) * 1.15 - 1
  const x = (d: number) => padL + ((d - 1) / 90) * (W - padL - padR)
  const y = (v: number) => padT + (1 - (v - min) / (max - min)) * (H - padT - padB)
  const line = (p: CashPath) => p.days.map((d, i) => `${i ? 'L' : 'M'}${x(d.day).toFixed(1)},${y(d.closing).toFixed(1)}`).join(' ')
  const pick = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect()
    if (!r || !onDay) return
    const rel = ((clientX - r.left) / r.width) * W
    onDay(Math.min(91, Math.max(1, Math.round(((rel - padL) / (W - padL - padR)) * 90 + 1))))
  }
  const main = series[0]?.path
  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${W} ${H}`}
      className="w-full block touch-none select-none"
      style={{ height }}
      role="img"
      aria-label={ariaLabel}
      onPointerDown={(e) => {
        ;(e.target as Element).setPointerCapture?.(e.pointerId)
        pick(e.clientX)
      }}
      onPointerMove={(e) => e.buttons && pick(e.clientX)}
    >
      <rect x={padL} y={y(reserve)} width={W - padL - padR} height={Math.max(0, y(min) - y(reserve))} fill="#EF6969" opacity={0.07} />
      {[...Array(14)].map((_, w) => (
        <line key={w} x1={x(w * 7 + 1)} x2={x(w * 7 + 1)} y1={padT} y2={H - padB} stroke="#16334f" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      ))}
      <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="#5f82a2" strokeWidth={1} vectorEffect="non-scaling-stroke" />
      <line x1={padL} x2={W - padR} y1={y(reserve)} y2={y(reserve)} stroke="#E8B75A" strokeDasharray="6 5" strokeWidth={1.2} vectorEffect="non-scaling-stroke" />
      {series.map((s, i) => (
        <path key={i} d={line(s.path)} fill="none" stroke={s.color} strokeWidth={i === 0 ? 2.2 : 1.6} strokeDasharray={s.dash} vectorEffect="non-scaling-stroke" opacity={i === 0 ? 1 : 0.85} />
      ))}
      {main?.firstBreachDay && <circle cx={x(main.firstBreachDay)} cy={y(main.days[main.firstBreachDay - 1].closing)} r={4} fill="#EF6969" vectorEffect="non-scaling-stroke" />}
      <line x1={x(day)} x2={x(day)} y1={padT - 4} y2={H - padB} stroke="#EAF5FF" strokeWidth={1.4} vectorEffect="non-scaling-stroke" />
      {!compact && (
        <>
          <text x={padL - 6} y={y(max / 1.05) + 4} textAnchor="end" fontSize={11} fill="#8fb0cc" fontFamily="JetBrains Mono">
            {k(max / 1.05)}
          </text>
          {Math.abs(y(0) - y(reserve)) > 12 && (
            <text x={padL - 6} y={y(0) + 4} textAnchor="end" fontSize={11} fill="#8fb0cc" fontFamily="JetBrains Mono">
              0
            </text>
          )}
          <text x={padL - 6} y={y(reserve) + 4} textAnchor="end" fontSize={11} fill="#E8B75A" fontFamily="JetBrains Mono">
            {k(reserve)}
          </text>
          {[...Array(13)].filter((_, w) => W > 640 || w % 2 === 0).map((_, i) => i * (W > 640 ? 1 : 2)).map((w) => (
            <text key={w} x={x(w * 7 + 4)} y={H - 4} textAnchor="middle" fontSize={10.5} fill="#5f82a2" fontFamily="JetBrains Mono">
              W{w + 1}
            </text>
          ))}
        </>
      )}
    </svg>
  )
}
