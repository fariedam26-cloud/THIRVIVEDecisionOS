import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/chromium', args: ['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
const logs = []
p.on('console', m => { if (m.type()==='error') logs.push(m.text().slice(0,200)) }); p.on('pageerror', e => logs.push(e.message))
await p.goto(process.argv[2] || 'http://localhost:3000/', { waitUntil: 'networkidle' }); await p.waitForTimeout(4000)
const overflow = async () => p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, bodyW: document.body.scrollWidth }))
const res = { world: await overflow() }
await p.screenshot({ path: '/tmp/shots/m-01-world.png' })
await p.locator('button', { hasText: 'Inspector' }).click(); await p.waitForTimeout(500)
await p.locator('aside:visible button', { hasText: 'Cash Core' }).first().click(); await p.waitForTimeout(1200)
await p.screenshot({ path: '/tmp/shots/m-02-inspect.png' })
const nav = async (l) => { await p.locator('nav[aria-label="Primary"]:visible button', { hasText: l }).click(); await p.waitForTimeout(700) }
await nav('Decision Lab'); await p.locator('button', { hasText: 'Run solver' }).click(); await p.waitForSelector('text=Independent verification'); await p.waitForTimeout(400)
await p.locator('section', { hasText: '07 · Compare' }).scrollIntoViewIfNeeded(); res.lab = await overflow()
await p.screenshot({ path: '/tmp/shots/m-03-lab.png' })
await p.locator('button', { hasText: 'Select this plan: A+B+C' }).click()
await nav('AI HQ'); await p.locator('button', { hasText: 'Convene the board' }).click(); await p.waitForSelector('text=Summary:', { timeout: 20000 }); await p.waitForTimeout(1500)
res.hq = await overflow(); await p.screenshot({ path: '/tmp/shots/m-04-hq.png' })
await nav('Operations'); await p.locator('button', { hasText: 'Approve exact payload' }).first().click(); await p.waitForTimeout(300)
res.ops = await overflow(); await p.screenshot({ path: '/tmp/shots/m-05-approval.png' })
await nav('Mission'); await p.waitForTimeout(800); await p.screenshot({ path: '/tmp/shots/m-06-mission.png' })
console.log(JSON.stringify({ res, logs }))
await b.close()
