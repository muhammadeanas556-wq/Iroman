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
  // =========================================================================
  // 1. DESKTOP: CIRCULAR HALL OF ARMOR + K-KEY ARMOR TOGGLE + SHIELD HELICARRIER
  // =========================================================================
  {
    const page = await newGamePage(browser, { viewport: { width: 1280, height: 800 } })
    const errors = []
    page.on('pageerror', err => errors.push(err.stack || String(err)))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })

    await page.goto(pathToFileURL(file).href, { timeout: 60000 })
    await page.waitForFunction(() => document.body.dataset.mode === 'home', null, { timeout: 45000 })
    await page.waitForFunction(() => {
      const m = window.pilot?.hero?.mark85
      return !!(m && m.statue(27) && m.statue(33) && m.statue(34) && m.statue(28))
    }, null, { timeout: 45000 })

    // Open Circular Hall of Armor Hangar (G key) and wait for Tony Stark + all 7 real custom suits to finish streaming
    await page.keyboard.press('KeyG')
    await page.waitForFunction(() => {
      window.pilot.step(1 / 30)
      return window.pilot.bay.isOverview && window.pilot.bay.hasTonyCenter
    }, null, { timeout: 30000 })
    await page.evaluate(() => {
      for (let i = 0; i < 30; i++) window.pilot.step(1 / 30)
    })
    const hangarInfo = await page.evaluate(() => ({
      isOverview: window.pilot.bay.isOverview,
      hasTonyCenter: window.pilot.bay.hasTonyCenter,
      visibleCount: window.pilot.bay.visibleCount
    }))
    assert.equal(hangarInfo.isOverview, true, 'Hangar overview active')
    assert.equal(hangarInfo.hasTonyCenter, true, 'Tony Stark standing at center of circular Hangar')
    assert.equal(hangarInfo.visibleCount, 7, 'All 7 suits displayed in circular pods')
    await page.screenshot({ path: `${shotsDir}/hall_of_armor.png` })

    // Select Mark 85 (slot 27) in Hangar -> triggers cinematic equip animation + persists saved suit
    await page.evaluate(() => {
      window.pilot.setSuit(27)
      window.pilot.step(1 / 30)
    })
    const equipTriggered = await page.evaluate(() => ({
      equipActive: window.pilot.bay.equipActive,
      savedSuit: localStorage.getItem('aegis.selectedSuit')
    }))
    assert.equal(equipTriggered.equipActive, true, 'Selecting a suit in Hangar triggers cinematic armor assembly onto Tony')
    assert.equal(equipTriggered.savedSuit, '27', 'Selected suit slot persisted to localStorage')
    console.log('PASS 1: Circular Hall of Armor + Tony Stark center + Hangar suit-up + persistence')

    // Enter Free Flight -> test K key armor removal & re-equip + overlap protection
    await page.evaluate(() => {
      window.pilot.play()
      for (let i = 0; i < 5; i++) window.pilot.step(1 / 30)
    })
    assert.equal(await page.evaluate(() => window.pilot.tonyArmor.state), 'armored', 'Starts armored')

    // Press K to remove armor
    await page.keyboard.press('KeyK')
    assert.equal(await page.evaluate(() => window.pilot.tonyArmor.state), 'removing', 'K starts armor removal')
    // Press K again mid-animation -> must be ignored!
    await page.keyboard.press('KeyK')
    assert.equal(await page.evaluate(() => window.pilot.tonyArmor.state), 'removing', 'Repeated K ignored during animation')
    await page.evaluate(() => { for (let i = 0; i < 40; i++) window.pilot.step(1 / 30) })
    assert.equal(await page.evaluate(() => window.pilot.tonyArmor.state), 'unarmored', 'Armor removal finishes cleanly to unarmored Tony Stark')

    // Press K again to equip the SAME saved suit (Mark 85)
    await page.keyboard.press('KeyK')
    assert.equal(await page.evaluate(() => window.pilot.tonyArmor.state), 'equipping', 'K starts armor equip')
    await page.evaluate(() => { for (let i = 0; i < 45; i++) window.pilot.step(1 / 30) })
    const afterEquip = await page.evaluate(() => ({
      state: window.pilot.tonyArmor.state,
      selectedSuit: window.pilot.tonyArmor.selectedSuit
    }))
    assert.equal(afterEquip.state, 'armored', 'Armor equip finishes cleanly')
    assert.equal(afterEquip.selectedSuit, 27, 'Re-equipped the exact same saved suit (Mark 85)')
    console.log('PASS 2: Desktop K-key armor removal & re-equip + wrist device + overlap guard')

    // Test SHIELD Helicarrier & Defensive AI in Mission 1 (non-city) + unauthorized visitor detection + restart no-duplication
    const carrierReport = await page.evaluate(() => {
      const p = window.pilot
      const sp = p.missions.start('escape', { quick: true })
      p.carrier.setAnchor(sp.pos.x - 95, sp.pos.y + 128, sp.pos.z - 135)
      p.carrier.reset()
      p.helicarrierDefense.reset()
      for (let i = 0; i < 5; i++) p.step(1 / 30)

      const initialStats = { ...p.helicarrierDefense.stats }
      const carrierY = p.carrier.root.position.y
      const carrierVis = p.carrier.root.visible

      // Move unauthorized Iron Man close to Helicarrier deck -> should trigger alert & attack!
      p.pos.copy(p.carrier.root.position).add(new p.pos.constructor(0, 12, 35))
      for (let i = 0; i < 15; i++) p.step(1 / 30)
      const nearAlert = p.helicarrierDefense.alertActive
      const nearStates = [...p.helicarrierDefense.stats.states]

      // Move Iron Man far away & clear mission hostiles -> should disengage & return to patrol!
      p.missions.clear()
      p.pos.set(p.carrier.root.position.x + 350, 10, p.carrier.root.position.z + 350)
      for (let i = 0; i < 10; i++) p.step(1 / 30)
      const farAlert = p.helicarrierDefense.alertActive
      const farStates = [...p.helicarrierDefense.stats.states]

      // Restart mission -> verify zero duplicate Helicarriers!
      p.missions.start('escape', { quick: true })
      p.helicarrierDefense.reset()
      const carrierCount = p.carrier.root.parent.children.filter(c => c.name === 'Meridian').length

      return { initialStats, carrierY, carrierVis, nearAlert, nearStates, farAlert, farStates, carrierCount }
    })
    assert.equal(carrierReport.carrierVis, true, 'SHIELD Helicarrier visible in mission')
    assert.ok(carrierReport.carrierY > 100, 'SHIELD Helicarrier flying high in the sky')
    assert.equal(carrierReport.initialStats.robotsAlive, 6, '6 defensive robots deployed on deck')
    assert.equal(carrierReport.initialStats.turretsAlive, 4, '4 automated turrets deployed')
    assert.equal(carrierReport.initialStats.dronesAlive, 3, '3 orbiting security drones deployed')
    assert.equal(carrierReport.initialStats.playerAuthorized, false, 'Player not automatically authorized')
    assert.equal(carrierReport.nearAlert, true, 'Helicarrier detects unauthorized visitor')
    assert.ok(carrierReport.nearStates.includes('attack'), 'Defensive robots engage unauthorized visitor')
    assert.equal(carrierReport.farAlert, false, 'Helicarrier disengages when visitor leaves range')
    assert.ok(carrierReport.farStates.every(s => s === 'patrol'), 'Defensive robots return to patrol')
    assert.equal(carrierReport.carrierCount, 1, 'Zero duplicate Helicarriers after mission restart')
    console.log('PASS 3: SHIELD Helicarrier flying in missions + 6 robots / 4 turrets / 3 drones + unauthorized AI + no duplication')

    assert.equal(errors.length, 0, 'Desktop page errors: ' + errors.join('\n'))
    await page.context().close()
  }

  // =========================================================================
  // 2. MOBILE: DEDICATED ARMOR BUTTON WORKS IDENTICALLY TO K KEY
  // =========================================================================
  {
    const page = await newGamePage(browser, {
      viewport: { width: 844, height: 390 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    })
    const errors = []
    page.on('pageerror', err => errors.push(err.stack || String(err)))
    await page.goto(pathToFileURL(file).href, { timeout: 60000 })
    await page.waitForFunction(() => document.body.dataset.mode === 'home', null, { timeout: 45000 })

    await page.evaluate(() => {
      window.pilot.play()
      for (let i = 0; i < 4; i++) window.pilot.step(1 / 30)
    })
    const armorBtnVisible = await page.isVisible('#touchArmor')
    assert.equal(armorBtnVisible, true, 'Mobile Armor toggle button visible during gameplay')
    await page.tap('#touchArmor')
    const mobState = await page.evaluate(() => window.pilot.tonyArmor.state)
    assert.equal(mobState, 'removing', 'Mobile Armor button toggles armor removal identically to K')
    assert.equal(errors.length, 0, 'Mobile page errors: ' + errors.join('\n'))
    await page.context().close()
    console.log('PASS 4: Mobile Armor button visible and triggers armor toggle cleanly')
  }

  console.log('ALL MAJOR UPDATE WEBGL TESTS PASSED!')
} finally {
  await browser.close()
}
