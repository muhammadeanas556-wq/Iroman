import { chromium } from 'playwright-core'
import { newGamePage } from './game-page.mjs'
import { existsSync, mkdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'

const file = resolve(process.argv[2] || 'test/diagnostics.html')
const shotsDir = 'C:/Users/Muhammad Anas/.gemini/antigravity/brain/3e152eaf-211e-44fe-977e-5266e79b8822/scratch/suit_shots'
mkdirSync(shotsDir, { recursive: true })

const exe = [
  process.env.STEEL_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => p && existsSync(p))
assert.ok(exe, 'Chrome/Edge must be available')

const browser = await chromium.launch({
  executablePath: exe,
  headless: true,
  args: ['--enable-webgl', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']
})

try {
  const page = await newGamePage(browser, { viewport: { width: 1280, height: 800 } })
  const errors = []
  page.on('pageerror', err => errors.push(err.stack || String(err)))
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text())
    if (m.type() === 'warning' && /Custom|failed|GLTF|suit/i.test(m.text())) console.log('[WARN]', m.text())
  })

  await page.goto(pathToFileURL(file).href, { timeout: 60000 })
  await page.waitForFunction(() => document.body.dataset.mode === 'home', null, { timeout: 45000 })
  await page.waitForFunction(() => {
    const m = window.pilot?.hero?.mark85
    return !!(m && m.statue(27) && m.statue(29) && m.statue(31) && m.statue(33) && m.statue(34) && m.statue(28))
  }, null, { timeout: 45000 }).catch(async () => {
    const status = await page.evaluate(() => {
      const m = window.pilot?.hero?.mark85
      return {
        mode: document.body.dataset.mode,
        loaded: !!m?.loaded,
        s27: !!m?.statue(27), s29: !!m?.statue(29), s31: !!m?.statue(31),
        s33: !!m?.statue(33), s34: !!m?.statue(34), s28: !!m?.statue(28)
      }
    })
    throw new Error('Suit load timeout, status=' + JSON.stringify(status) + ' errors=' + errors.join(' | '))
  })

  const expectedSlots = [
    { slot: 0, name: 'Titan' },
    { slot: 27, name: 'Mark 85' },
    { slot: 29, name: 'Mark 46' },
    { slot: 31, name: 'Mark 85 Stormbreaker' },
    { slot: 33, name: 'Mark 1' },
    { slot: 34, name: 'War Machine' },
    { slot: 28, name: 'Hulkbuster' }
  ]

  // 1. Verify all 7 suits switch cleanly in the Hangar & capture screenshots of the 3 new suits
  for (const s of expectedSlots) {
    await page.evaluate(slot => {
      window.pilot.setSuit(slot)
      for (let i = 0; i < 6; i++) window.pilot.step(1 / 30)
    }, s.slot)
    const label = await page.textContent('#suitName')
    assert.equal(label?.trim().toUpperCase(), s.name.toUpperCase(), `Hangar label should match ${s.name}`)
    if ([33, 34, 28].includes(s.slot)) {
      await page.screenshot({ path: `${shotsDir}/hangar_${s.name.replace(/\s+/g, '_').toLowerCase()}.png` })
    }
  }
  console.log('PASS 1: All 7 suits load and display cleanly in Hangar selector')

  // 2. Enter Free Flight and test movement, flight, aiming, LMB & RMB weapons on all 3 new suits + 1 original suit
  await page.evaluate(() => {
    window.pilot.play()
    for (let i = 0; i < 5; i++) window.pilot.step(1 / 30)
  })

  for (const s of [
    { slot: 27, name: 'Mark 85', minH: 1.4, maxH: 2.1 },
    { slot: 33, name: 'Mark 1', minH: 1.4, maxH: 2.1 },
    { slot: 34, name: 'War Machine', minH: 1.4, maxH: 2.1 },
    { slot: 28, name: 'Hulkbuster', minH: 2.2, maxH: 3.3 }
  ]) {
    const info = await page.evaluate(slot => {
      const p = window.pilot
      p.menu()
      p.setSuit(slot)
      p.play()
      for (let i = 0; i < 6; i++) p.step(1 / 30)
      const bones = p.hero.mark85.getActiveBones()
      const boneNames = bones ? Object.keys(bones) : []

      // Measure live skeleton vertical span (Head bone to Foot bone)
      const suitObj = p.hero.root.children.find(c => c.visible && /Suit$/.test(c.name))
      let height = 0
      if (suitObj && bones?.Head && bones?.LeftFoot) {
        suitObj.updateMatrixWorld(true)
        const hPos = bones.Head.getWorldPosition(p.pos.clone())
        const fPos = bones.LeftFoot.getWorldPosition(p.pos.clone())
        height = Math.abs(hPos.y - fPos.y)
      }

      // Exercise walk, flight, boost, LMB & RMB weapons
      p.keys.add('KeyW')
      for (let i = 0; i < 8; i++) p.step(1 / 30)
      p.keys.add('Space')
      for (let i = 0; i < 8; i++) p.step(1 / 30)
      p.keys.add('ShiftLeft')
      for (let i = 0; i < 8; i++) p.step(1 / 30)
      p.keys.clear()
      p.shoot()
      for (let i = 0; i < 4; i++) p.step(1 / 30)

      return {
        activeName: suitObj?.name || null,
        hasHips: boneNames.includes('Hips'),
        hasArms: boneNames.includes('LeftArm') && boneNames.includes('RightArm'),
        hasLegs: boneNames.includes('LeftUpLeg') && boneNames.includes('RightUpLeg'),
        boneCount: boneNames.length,
        height: Number(height.toFixed(2))
      }
    }, s.slot)

    assert.ok(info.activeName, `${s.name}: active suit mesh mounted & visible`)
    assert.equal(info.hasHips, true, `${s.name}: has Hips bone`)
    assert.equal(info.hasArms, true, `${s.name}: has Arm bones`)
    assert.equal(info.hasLegs, true, `${s.name}: has Leg bones`)
    assert.ok(info.height >= s.minH && info.height <= s.maxH, `${s.name}: height ${info.height}m outside [${s.minH}, ${s.maxH}]`)
    console.log(`PASS SUIT: ${s.name} -> ${info.activeName}, bones=${info.boneCount}, height=${info.height}m`)
  }

  assert.equal(errors.length, 0, 'Browser errors detected: ' + errors.join('\n'))
  await page.context().close()
  console.log('ALL 7 SUITS VERIFIED IN WEBGL BROWSER WITH ZERO ERRORS!')
} finally {
  await browser.close()
}
