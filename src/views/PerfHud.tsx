import { useEffect, useState } from 'react'

/** Measures real frame rate on this device (rolling 1 s window). Reported numbers are measurements, not targets. */
export function PerfHud() {
  const [fps, setFps] = useState(0)
  const [worst, setWorst] = useState(0)
  useEffect(() => {
    let raf = 0
    let frames = 0
    let last = performance.now()
    let prev = last
    let w = 0
    const loop = (now: number) => {
      frames++
      w = Math.max(w, now - prev)
      prev = now
      if (now - last >= 1000) {
        setFps(Math.round((frames * 1000) / (now - last)))
        setWorst(Math.round(w))
        frames = 0
        w = 0
        last = now
      }
      raf = requestAnimationFrame(loop)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  return (
    <div className="panel px-2.5 py-1.5 font-mono text-[11px]" data-testid="perf-hud" data-fps={fps}>
      <span className={fps >= 30 ? 'text-safe' : 'text-watch'}>{fps} fps</span> <span className="text-dim">· worst frame {worst} ms</span>
    </div>
  )
}
