import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox', '--disable-3d-apis', '--disable-webgl'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 } })
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type()==='error' && errs.push(m.text().slice(0,200)))
await p.goto(process.argv[2], { waitUntil: 'networkidle' }); await p.waitForTimeout(2500)
const r = await p.evaluate(() => ({ canvas: document.querySelectorAll('canvas').length, notice: document.body.innerText.includes('WebGL unavailable'), table: document.querySelectorAll('table').length, d40: document.body.innerText.includes('−EGP 35,000'), sw: document.documentElement.scrollWidth }))
await p.screenshot({ path: '/tmp/shots/m-07-nowebgl.png' })
// keyboard: tab to the day slider and press ArrowRight
let found = false
for (let i = 0; i < 60 && !found; i++) { await p.keyboard.press('Tab'); found = await p.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Selected day') }
if (found) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(300) }
r.keyboardSlider = found
r.afterKey = await p.evaluate(() => document.querySelector('input[aria-label="Selected day"]')?.value)
console.log(JSON.stringify({ ...r, errors: errs }))
await b.close()
