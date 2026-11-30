// Ported from D3 sound/index.ts: silent by default; cues only on key moments (no hover/scroll/drag sounds).
import { useApp } from '../state/store'

export type Cue = 'select' | 'simulate' | 'save' | 'approve' | 'verified'
type Note = { f: number; t: number; d: number; g: number }
const CUES: Record<Cue, Note[]> = {
  select: [{ f: 660, t: 0, d: 0.08, g: 0.02 }],
  simulate: [{ f: 440, t: 0, d: 0.18, g: 0.035 }, { f: 554, t: 0.08, d: 0.2, g: 0.03 }],
  save: [{ f: 392, t: 0, d: 0.2, g: 0.04 }, { f: 587.33, t: 0.09, d: 0.32, g: 0.035 }],
  approve: [{ f: 523.25, t: 0, d: 0.22, g: 0.04 }, { f: 659.25, t: 0.1, d: 0.3, g: 0.035 }],
  verified: [{ f: 523.25, t: 0, d: 0.24, g: 0.035 }, { f: 659.25, t: 0.08, d: 0.26, g: 0.032 }, { f: 783.99, t: 0.16, d: 0.4, g: 0.03 }],
}
let ctx: AudioContext | null = null
export function cue(c: Cue) {
  if (!useApp.getState().sound) return
  try {
    ctx ??= new AudioContext()
    const now = ctx.currentTime + 0.01
    for (const n of CUES[c]) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = n.f
      g.gain.setValueAtTime(0, now + n.t)
      g.gain.linearRampToValueAtTime(n.g, now + n.t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.d)
      o.connect(g).connect(ctx.destination)
      o.start(now + n.t)
      o.stop(now + n.t + n.d + 0.05)
    }
  } catch {
    /* audio unavailable */
  }
}
