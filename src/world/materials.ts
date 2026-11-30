import * as THREE from 'three'
import { mulberry32 } from '../d3-baseline/engine/prng.ts'

const cache = new Map<string, THREE.CanvasTexture>()

/** Procedural lit-window façade (generated at runtime; no external assets, no licensing risk). */
export function windowTexture(cols: number, rows: number, seed: number, lit = '#ffd9a0', density = 0.45): THREE.CanvasTexture {
  const key = `${cols}x${rows}:${seed}:${lit}:${density}`
  const hit = cache.get(key)
  if (hit) return hit
  const c = document.createElement('canvas')
  const cw = 8
  c.width = cols * cw
  c.height = rows * cw * 1.4
  const g = c.getContext('2d')!
  g.fillStyle = '#0b1c2e'
  g.fillRect(0, 0, c.width, c.height)
  const rng = mulberry32(seed)
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const on = rng() < density
      g.fillStyle = on ? lit : '#132b44'
      g.globalAlpha = on ? 0.55 + rng() * 0.45 : 1
      g.fillRect(x * cw + 2, y * cw * 1.4 + 2, cw - 4, cw * 1.4 - 5)
    }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  cache.set(key, tex)
  return tex
}
