import { chromium } from 'playwright-core'
const url = process.argv[2]
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] })
const out = {}
for (const [name, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  const p = await b.newPage({ viewport: vp })
  const errs = []; p.on('console', m => m.type()==='error' && errs.push(m.text())); p.on('pageerror', e => errs.push(e.message))
  const t0 = Date.now()
  await p.goto(url, { waitUntil: 'load' })
  await p.waitForSelector('canvas'); const canvas = Date.now() - t0
  await p.waitForTimeout(2500)
  const nav = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; const fcp = performance.getEntriesByName('first-contentful-paint')[0]; return { domContentLoaded: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), fcp: fcp ? Math.round(fcp.startTime) : null, transferKB: Math.round(performance.getEntriesByType('resource').reduce((s, r) => s + (r.transferSize || 0), 0) / 1024) } })
  // FPS over 4 s of idle world animation
  const fps = await p.evaluate(() => new Promise((res) => { let f = 0, worst = 0, prev = performance.now(); const t0 = prev; const loop = (t) => { f++; worst = Math.max(worst, t - prev); prev = t; if (t - t0 < 4000) requestAnimationFrame(loop); else res({ fps: Math.round(f * 1000 / (t - t0)), worstFrameMs: Math.round(worst) }) }; requestAnimationFrame(loop) }))
  // interaction latency: scrub day via slider
  const slider = p.locator('input[type=range]').first()
  const t1 = Date.now(); await slider.fill('47'); await p.waitForFunction(() => document.body.innerText.includes('D47')); const scrubMs = Date.now() - t1
  out[name] = { canvasVisibleMs: canvas, ...nav, ...fps, scrubToUpdateMs: scrubMs, errors: errs.length }
  await p.close()
}
console.log(JSON.stringify(out, null, 1))
await b.close()
