import { chromium } from 'playwright-core'
import { newGamePage } from './game-page.mjs'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { strict as assert } from 'node:assert'

const file = resolve(process.argv[2] || 'test/diagnostics.html')
const exe = [
  process.env.STEEL_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
].find(p => p && existsSync(p))

assert.ok(exe, 'Chrome or Edge executable must be installed to run browser tests')

const browser = await chromium.launch({
  executablePath: exe,
  headless: true,
  args: ['--enable-webgl', '--disable-background-timer-throttling', '--disable-renderer-backgrounding']
})

async function waitForHome(page) {
  await page.waitForFunction(() => document.body.dataset.mode === 'home' && window.pilot?.missions, { timeout: 20000 })
}

async function readMissionList(page) {
  return page.evaluate(() => {
    const items = [...document.querySelectorAll('#ms37 .ms-select ol li')]
    return items.map(li => ({
      id: li.dataset.id,
      locked: li.dataset.locked === '1',
      status: li.dataset.status,
      ariaDisabled: li.getAttribute('aria-disabled'),
      hasLockIcon: !!li.querySelector('.ms-ico-lock'),
      hasCheckIcon: !!li.querySelector('.ms-ico-check'),
      badge: li.querySelector('.ms-badge')?.textContent?.trim() || '',
      title: li.querySelector('strong')?.textContent?.trim() || '',
      sub: li.querySelector('small')?.textContent?.trim() || ''
    }))
  })
}

async function completeMissionInPage(page, id) {
  await page.evaluate(missionId => {
    const m = window.pilot.missions
    const meta = m.getDef(missionId)
    if (!meta) throw new Error('Unknown mission: ' + missionId)
    m.start(missionId, { quick: true })
    const pos = m.spawn?.pos?.clone?.() || m.world.origin.clone()
    for (let i = 0; i < 65; i++) m.update(0.05, pos)
    const orig = meta.def.isComplete
    meta.def.isComplete = () => true
    m.update(0.05, pos)
    meta.def.isComplete = orig
  }, id)
}

try {
  // =========================================================================
  // 1. DESKTOP BROWSER TEST (1280x800)
  // =========================================================================
  {
    const page = await newGamePage(browser, { viewport: { width: 1280, height: 800 } })
    const errors = []
    page.on('pageerror', err => errors.push(err.stack || String(err)))
    const url = pathToFileURL(file).href

    await page.goto(url)
    await waitForHome(page)
    await page.evaluate(() => localStorage.removeItem('aegis.missions37'))
    await page.reload()
    await waitForHome(page)

    // Open Missions select
    await page.click('#missions')
    await page.waitForSelector('#ms37 .ms-select:not([hidden])')
    let list = await readMissionList(page)
    assert.equal(list.length, 14, 'Desktop: all 14 missions rendered')
    assert.equal(list[0].locked, false, 'Desktop: Mission 1 unlocked by default')
    assert.equal(list[0].status, 'unlocked', 'Desktop: Mission 1 status is UNLOCKED')
    assert.equal(list[0].badge, 'UNLOCKED')
    for (let i = 1; i < list.length; i++) {
      assert.equal(list[i].locked, true, `Desktop: Mission ${i + 1} locked by default`)
      assert.equal(list[i].hasLockIcon, true, `Desktop: Mission ${i + 1} shows lock icon`)
      assert.equal(list[i].badge, 'LOCKED')
      assert.equal(list[i].sub, 'Complete Previous Mission to Unlock')
    }

    // Attempt to click locked Mission 2 & Mission 14 -> must remain non-selectable
    await page.click('#ms37 .ms-select ol li:nth-child(2)', { force: true })
    await page.click('#ms37 .ms-select ol li:nth-child(14)', { force: true })
    const stillOpen = await page.evaluate(() => window.pilot.missions.selecting && !window.pilot.missions.active)
    assert.equal(stillOpen, true, 'Desktop: clicking locked missions must not start them')

    // Failure condition: fail Mission 1 -> Mission 2 remains locked
    await page.evaluate(() => {
      const m = window.pilot.missions
      m.start('escape', { quick: true })
      m.world.fail('Armor offline')
      m.clear()
      m.openSelect()
    })
    list = await readMissionList(page)
    assert.equal(list[1].locked, true, 'Desktop: failing Mission 1 keeps Mission 2 locked')

    // Complete Mission 1 -> Mission 2 unlocks + notification & unlock banner displayed
    await completeMissionInPage(page, 'escape')
    const resultInfo = await page.evaluate(() => ({
      kicker: document.querySelector('#ms37 .ms-result > span')?.textContent?.trim(),
      bannerHidden: document.querySelector('#ms37 .ms-unlock-banner')?.hidden,
      bannerTitle: document.querySelector('#ms37 .ms-unlock-banner strong')?.textContent?.trim(),
      bannerText: document.querySelector('#ms37 .ms-unlock-banner span')?.textContent?.trim()
    }))
    assert.equal(resultInfo.kicker, 'MISSION COMPLETED', 'Desktop: Result shows MISSION COMPLETED')
    assert.equal(resultInfo.bannerHidden, false, 'Desktop: Unlock banner visible')
    assert.equal(resultInfo.bannerTitle, 'NEW MISSION UNLOCKED', 'Desktop: Banner shows NEW MISSION UNLOCKED')
    assert.ok(resultInfo.bannerText.includes('02'), 'Desktop: Banner includes Mission 02')

    // Return to Mission Select and verify states
    await page.evaluate(() => { window.pilot.missions.clear(); window.pilot.missions.openSelect() })
    list = await readMissionList(page)
    assert.equal(list[0].status, 'completed', 'Desktop: Mission 1 shows COMPLETED')
    assert.equal(list[0].hasCheckIcon, true, 'Desktop: Mission 1 shows checkmark')
    assert.equal(list[0].locked, false, 'Desktop: Mission 1 remains playable')
    assert.equal(list[1].status, 'unlocked', 'Desktop: Mission 2 is now UNLOCKED')
    assert.equal(list[1].locked, false, 'Desktop: Mission 2 is selectable')
    assert.equal(list[2].locked, true, 'Desktop: Mission 3 remains LOCKED')

    // Reload page -> persistence check
    await page.reload()
    await waitForHome(page)
    await page.click('#missions')
    await page.waitForSelector('#ms37 .ms-select:not([hidden])')
    list = await readMissionList(page)
    assert.equal(list[0].status, 'completed', 'Desktop reload: Mission 1 still COMPLETED')
    assert.equal(list[1].status, 'unlocked', 'Desktop reload: Mission 2 still UNLOCKED')
    assert.equal(list[2].locked, true, 'Desktop reload: Mission 3 still LOCKED')

    // Desktop existing keyboard cheat code: type 'mrnobody12' directly
    await page.keyboard.type('mrnobody12')
    list = await readMissionList(page)
    for (let i = 0; i < list.length; i++) {
      assert.equal(list[i].locked, false, `Desktop cheat: Mission ${i + 1} unlocked immediately`)
      assert.equal(list[i].hasLockIcon, false, `Desktop cheat: Mission ${i + 1} lock icon removed`)
    }

    // Reload page -> cheat unlock must persist
    await page.reload()
    await waitForHome(page)
    await page.click('#missions')
    await page.waitForSelector('#ms37 .ms-select:not([hidden])')
    list = await readMissionList(page)
    assert.equal(list[13].locked, false, 'Desktop cheat reload: Mission 14 remains unlocked after reload')

    assert.equal(errors.length, 0, 'Desktop had page errors: ' + errors.join('\n'))
    await page.context().close()
    console.log('PASS DESKTOP BROWSER: default lock, failure check, completion unlock, reload persistence, mrnobody12 keyboard cheat + persistence')
  }

  // =========================================================================
  // 2. MOBILE BROWSER TEST (Portrait 390x844 & Landscape 844x390, touch)
  // =========================================================================
  {
    const page = await newGamePage(browser, {
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    })
    const errors = []
    page.on('pageerror', err => errors.push(err.stack || String(err)))
    const url = pathToFileURL(file).href

    await page.goto(url)
    await waitForHome(page)
    await page.evaluate(() => localStorage.removeItem('aegis.missions37'))
    await page.reload()
    await waitForHome(page)

    // Verify touch mode active
    const isTouch = await page.evaluate(() => document.body.classList.contains('touch33'))
    assert.equal(isTouch, true, 'Mobile: touch33 class active')

    // Portrait: open Mission Select
    await page.tap('#missions')
    await page.waitForSelector('#ms37 .ms-select:not([hidden])')
    let list = await readMissionList(page)
    assert.equal(list.length, 14, 'Mobile portrait: all 14 missions rendered')
    assert.equal(list[0].locked, false, 'Mobile portrait: Mission 1 unlocked')
    assert.equal(list[1].locked, true, 'Mobile portrait: Mission 2 locked')
    assert.equal(list[13].locked, true, 'Mobile portrait: Mission 14 locked')

    // Switch to Landscape (844x390) and verify Mission Select & Cheat Code UI fit and work
    await page.setViewportSize({ width: 844, height: 390 })
    const cheatToggleVisible = await page.isVisible('#ms37 .ms-cheat-toggle')
    assert.equal(cheatToggleVisible, true, 'Mobile landscape: Cheat Code button visible')

    // Complete Mission 1 on mobile -> verify Mission 2 unlocks & persists
    await completeMissionInPage(page, 'escape')
    await page.reload()
    await waitForHome(page)
    await page.tap('#missions')
    await page.waitForSelector('#ms37 .ms-select:not([hidden])')
    list = await readMissionList(page)
    assert.equal(list[0].status, 'completed', 'Mobile reload: Mission 1 COMPLETED')
    assert.equal(list[1].status, 'unlocked', 'Mobile reload: Mission 2 UNLOCKED')
    assert.equal(list[2].locked, true, 'Mobile reload: Mission 3 LOCKED')

    // Test Mobile Cheat Code input (invalid first, then valid mrnobody12)
    await page.tap('#ms37 .ms-cheat-toggle')
    await page.waitForSelector('#ms37 .ms-cheat-form:not([hidden])')
    await page.fill('#ms37 .ms-cheat-input', 'badcode')
    await page.tap('#ms37 .ms-cheat-submit')
    const errMsg = await page.textContent('#ms37 .ms-cheat-msg')
    assert.match(errMsg || '', /invalid/i, 'Mobile cheat: invalid code rejected')
    list = await readMissionList(page)
    assert.equal(list[13].locked, true, 'Mobile cheat: Mission 14 still locked after bad code')

    // Valid existing cheat code on mobile
    await page.fill('#ms37 .ms-cheat-input', 'mrnobody12')
    await page.tap('#ms37 .ms-cheat-submit')
    const okMsg = await page.textContent('#ms37 .ms-cheat-msg')
    assert.match(okMsg || '', /ALL MISSIONS UNLOCKED/i, 'Mobile cheat: valid code accepted')
    list = await readMissionList(page)
    for (let i = 0; i < list.length; i++) {
      assert.equal(list[i].locked, false, `Mobile cheat: Mission ${i + 1} unlocked immediately`)
    }

    // Mobile reload -> cheat unlock must persist
    await page.reload()
    await waitForHome(page)
    await page.tap('#missions')
    await page.waitForSelector('#ms37 .ms-select:not([hidden])')
    list = await readMissionList(page)
    assert.equal(list[13].locked, false, 'Mobile cheat reload: Mission 14 remains unlocked after reload')

    assert.equal(errors.length, 0, 'Mobile had page errors: ' + errors.join('\n'))
    await page.context().close()
    console.log('PASS MOBILE BROWSER: portrait & landscape lock UI, completion + persistence, mobile cheat input (mrnobody12) + persistence')
  }

  console.log('ALL DESKTOP & MOBILE BROWSER TESTS PASSED!')
} finally {
  await browser.close()
}
