import { chromium } from 'playwright-core'
const base = process.argv[2] || 'http://localhost:3000/'
const out = process.argv[3] || '/tmp/shots/flow'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1440, height: 900 } })
const logs = []; const timings = {}
p.on('console', m => { if (['error'].includes(m.type())) logs.push(`[${m.type()}] ${m.text().slice(0,300)}`) })
p.on('pageerror', e => logs.push(`[pageerror] ${e.message}`))
const t0 = Date.now()
await p.goto(base, { waitUntil: 'networkidle' })
await p.waitForSelector('canvas'); timings.canvasMs = Date.now() - t0
await p.waitForTimeout(3500)
await p.screenshot({ path: `${out}-01-world.png` })
const nav = async (label) => { await p.locator('nav[aria-label="Primary"]:visible button', { hasText: label }).first().click(); await p.waitForTimeout(600) }
// inspect core at D40
await p.locator('aside button', { hasText: 'Cash Core' }).first().click(); await p.waitForTimeout(1500)
await p.screenshot({ path: `${out}-02-inspect-core.png` })
// mission brief
await nav('Mission'); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}-03-mission.png` })
// lab: simulate A+B, solve
await nav('Decision Lab')
const add = p.locator('button', { hasText: 'Add to scenario' })
await add.nth(0).click(); await add.nth(0).click(); await p.waitForTimeout(400)
const simText = await p.locator('section', { hasText: '06 · Scenario Simulator' }).innerText()
let ts = Date.now(); await p.locator('button', { hasText: 'Run solver' }).click()
await p.waitForSelector('text=Independent verification'); timings.solveClickToResultMs = Date.now() - ts
await p.waitForTimeout(500)
await p.screenshot({ path: `${out}-04-lab-solve.png`, fullPage: false })
const solverText = await p.locator('section', { hasText: '07 · Compare' }).innerText()
await p.locator('button', { hasText: 'Open parallel worlds' }).click(); await p.waitForTimeout(3500)
await p.locator('section', { hasText: 'Parallel worlds' }).scrollIntoViewIfNeeded()
await p.screenshot({ path: `${out}-05-parallel.png` })
await p.locator('button', { hasText: 'Select this plan: A+B+C' }).click(); await p.waitForTimeout(400)
// HQ board
await nav('AI HQ'); await p.waitForTimeout(1500)
await p.locator('button', { hasText: 'Convene the board' }).click()
await p.waitForSelector('text=Summary:', { timeout: 20000 }); await p.waitForTimeout(2500)
await p.screenshot({ path: `${out}-06-hq.png` })
const boardText = await p.locator('div.panel', { hasText: 'Mathematical AI Board' }).first().innerText()
// ops: approve, tamper, execute, settle
await nav('Operations')
await p.locator('button', { hasText: 'Approve exact payload' }).first().click(); await p.waitForTimeout(300)
await p.screenshot({ path: `${out}-07-approval.png` })
await p.locator('button', { hasText: 'Execute (simulated)' }).first().click(); await p.waitForTimeout(300)
await p.locator('button', { hasText: 'Record bank-feed receipt' }).click(); await p.waitForTimeout(800)
await p.locator('section', { hasText: '11 · Outcome' }).scrollIntoViewIfNeeded()
await p.screenshot({ path: `${out}-08-outcome.png` })
const outcomeText = await p.locator('section', { hasText: '11 · Outcome' }).innerText()
// T09: tamper approved payload on B
await p.locator('button', { hasText: 'Approve exact payload' }).nth(1).click(); await p.waitForTimeout(200)
await p.locator('button', { hasText: 'Edit payload' }).nth(1).click()
await p.locator('input[type=number]').first().fill('30000'); await p.waitForTimeout(200)
const tamperText = await p.locator('article').nth(1).innerText()
// stale plan: make A unavailable in Lab
await nav('Decision Lab')
await p.locator('[role=radiogroup][aria-label="A Status"] button', { hasText: 'Unavailable' }).click(); await p.waitForTimeout(300)
await nav('Operations')
const staleText = await p.locator('section', { hasText: '09 · Selected plan' }).innerText()
// replay + table
await nav('Cash World'); await p.locator('button[role=radio]', { hasText: 'Replay' }).click(); await p.waitForTimeout(1500)
await p.screenshot({ path: `${out}-09-replay.png` })
await p.locator('button[role=radio]', { hasText: 'Table' }).click(); await p.waitForTimeout(800)
await p.screenshot({ path: `${out}-10-table.png` })
// arabic
await p.locator('button[role=radio]', { hasText: '3D' }).click(); await p.locator('button', { hasText: 'عربي' }).click(); await p.waitForTimeout(2000)
await p.screenshot({ path: `${out}-11-arabic.png` })
const dir = await p.evaluate(() => document.documentElement.dir)
console.log(JSON.stringify({ timings, dir, simText: simText.slice(0,400), solverText: solverText.slice(0,900), boardTail: boardText.slice(-700), outcomeText: outcomeText.slice(0,700), tamper: tamperText.match(/Approval invalid[^\n]*/)?.[0], stale: staleText.slice(0,300), errors: logs }, null, 1))
await b.close()
