import * as T from 'three'
import assert from 'node:assert/strict'
import { makeMissions, registry, CHEAT_CODE } from '../src/missions37.js'

// Mock localStorage to verify real persistence across reloads
const store = new Map()
globalThis.localStorage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k),
  clear: () => store.clear()
}

function createHarness() {
  const logs = []
  const launched = []
  const hooks = {
    camera: new T.PerspectiveCamera(),
    notify: t => logs.push(t),
    fx: { flash() {}, wave() {}, hit() {} },
    sound: { combat() {}, impact() {}, click() {} },
    hurt: n => n,
    boom() {},
    kick() {},
    teleport() {},
    launch: id => launched.push(id),
    exit() {}
  }
  const scene = new T.Scene()
  const m = makeMissions(scene, hooks)
  return { m, logs, launched }
}

// 1. Fresh game: ONLY Mission 1 unlocked; Missions 2..N (including 13 & 14) LOCKED
{
  store.clear()
  const { m } = createHarness()
  assert.ok(registry.length >= 14, 'Expected at least 14 registered missions')
  assert.equal(m.isUnlocked(registry[0].id), true, 'Mission 1 must be unlocked by default')
  assert.equal(m.getMissionStatus(registry[0].id), 'unlocked', 'Mission 1 status should be unlocked')
  for (let i = 1; i < registry.length; i++) {
    assert.equal(m.isUnlocked(registry[i].id), false, `Mission ${i + 1} (${registry[i].id}) must be locked by default`)
    assert.equal(m.getMissionStatus(registry[i].id), 'locked', `Mission ${i + 1} status should be locked`)
  }
  assert.equal(m.isUnlocked('age_of_ultron'), false, 'Mission 13 (Age of Ultron) must be locked by default')
  assert.equal(m.isUnlocked('war_of_destruction'), false, 'Mission 14 (War of Destruction) must be locked by default')
  console.log('PASS 1: Fresh game default lock state (M1 unlocked, M2..M14 locked)')
}

// 2. Failure conditions: entering, restarting, failing, or exiting must NOT unlock next mission
{
  store.clear()
  const { m } = createHarness()
  const m1 = registry[0].id
  const m2 = registry[1].id

  // Enter Mission 1 and exit immediately
  m.start(m1, { quick: true })
  m.update(0.1, new T.Vector3())
  m.clear()
  assert.equal(m.isUnlocked(m2), false, 'Exiting Mission 1 must NOT unlock Mission 2')
  assert.equal(m.isCompleted(m1), false, 'Exiting Mission 1 must NOT mark Mission 1 completed')

  // Enter Mission 1, restart it
  m.start(m1, { quick: true })
  m.start(m1, { quick: true })
  assert.equal(m.isUnlocked(m2), false, 'Restarting Mission 1 must NOT unlock Mission 2')

  // Fail Mission 1 (e.g. player dies / mission fails)
  m.world.fail('Armor offline')
  assert.equal(m.state, 'failed')
  assert.equal(m.isUnlocked(m2), false, 'Failing Mission 1 must NOT unlock Mission 2')
  assert.equal(m.isCompleted(m1), false, 'Failing Mission 1 must NOT mark Mission 1 completed')
  m.clear()
  console.log('PASS 2: Failure, restart, and exit do NOT unlock next mission')
}

// 3. Sequential progression: completing Mission i unlocks Mission i+1, persists across reload, keeps previous playable
{
  store.clear()
  let h = createHarness()
  for (let i = 0; i < registry.length; i++) {
    const cur = registry[i]
    const next = registry[i + 1] || null
    assert.equal(h.m.isUnlocked(cur.id), true, `Mission ${i + 1} (${cur.id}) should be unlocked`)
    if (next) {
      assert.equal(h.m.isUnlocked(next.id), false, `Mission ${i + 2} (${next.id}) should still be locked before completing Mission ${i + 1}`)
    }

    // Start mission and satisfy its actual completion condition
    const origIsComplete = cur.isComplete
    h.m.start(cur.id, { quick: true })
    // Advance past intro (quick = 2.6s)
    for (let t = 0; t < 3.0; t += 0.05) h.m.update(0.05, h.m.spawn?.pos || new T.Vector3())
    assert.equal(h.m.state, 'active', `Mission ${i + 1} should be active after intro`)

    // Trigger real completion check in missions37.js update loop
    cur.isComplete = () => true
    h.m.update(0.05, h.m.spawn?.pos || new T.Vector3())
    cur.isComplete = origIsComplete

    assert.equal(h.m.state, 'complete', `Mission ${i + 1} should complete`)
    assert.equal(h.m.isCompleted(cur.id), true, `Mission ${i + 1} should be marked completed`)
    assert.equal(h.m.getMissionStatus(cur.id), 'completed', `Mission ${i + 1} status should be completed`)
    assert.equal(h.m.isUnlocked(cur.id), true, `Completed Mission ${i + 1} remains playable`)

    if (next) {
      assert.equal(h.m.isUnlocked(next.id), true, `Mission ${i + 2} (${next.id}) must unlock automatically`)
      assert.equal(h.m.getMissionStatus(next.id), 'unlocked', `Mission ${i + 2} status should be unlocked`)
      const expectedLog = h.logs.some(msg => msg.includes('MISSION COMPLETED') && msg.includes('NEW MISSION UNLOCKED') && msg.includes(next.title))
      assert.ok(expectedLog, `Notification should announce MISSION COMPLETED & NEW MISSION UNLOCKED for ${next.title}`)
      if (registry[i + 2]) {
        assert.equal(h.m.isUnlocked(registry[i + 2].id), false, `Mission ${i + 3} must remain locked`)
      }
    }

    // Simulate page refresh / browser restart
    h.m.clear()
    h = createHarness()
    assert.equal(h.m.isCompleted(cur.id), true, `Mission ${i + 1} completion must persist after reload`)
    if (next) {
      assert.equal(h.m.isUnlocked(next.id), true, `Mission ${i + 2} unlock must persist after reload`)
    }
  }
  console.log(`PASS 3: Sequential progression M1 -> M${registry.length} + persistence across reload`)
}

// 4. Cheat code system: preserves exact existing code 'mrnobody12', unlocks ALL missions persistently
{
  store.clear()
  let h = createHarness()
  assert.equal(CHEAT_CODE, 'mrnobody12', 'Existing cheat code must remain mrnobody12')
  assert.equal(h.m.applyCheatCode('invalid123'), false, 'Invalid cheat code must be rejected')
  assert.equal(h.m.isUnlocked(registry[registry.length - 1].id), false, 'Mission 14 remains locked on invalid code')

  assert.equal(h.m.applyCheatCode('mrnobody12'), true, 'Exact cheat code must succeed')
  assert.equal(h.m.progress.cheatUnlocked, true, 'cheatUnlocked must be true')
  for (const m of registry) {
    assert.equal(h.m.isUnlocked(m.id), true, `Cheat must unlock ${m.id}`)
  }

  // Simulate browser refresh — cheat unlock must remain saved!
  h = createHarness()
  assert.equal(h.m.progress.cheatUnlocked, true, 'cheatUnlocked must persist after reload')
  for (const m of registry) {
    assert.equal(h.m.isUnlocked(m.id), true, `Cheat unlock for ${m.id} must persist after reload`)
  }
  console.log('PASS 4: Cheat code (mrnobody12) unlocks all missions persistently across reload')
}

// 5. Legacy save migration: old save with { unlocked: 3, best: { escape: ..., arsenal: ... } } preserves progress
{
  store.clear()
  globalThis.localStorage.setItem('aegis.missions37', JSON.stringify({
    unlocked: 3,
    best: { escape: { time: 95, side: 1 }, arsenal: { time: 110, side: 0 } }
  }))
  const { m } = createHarness()
  assert.equal(m.isCompleted('escape'), true, 'Legacy completed M1 preserved')
  assert.equal(m.isCompleted('arsenal'), true, 'Legacy completed M2 preserved')
  assert.equal(m.isUnlocked('factories'), true, 'Legacy unlocked M3 preserved')
  assert.equal(m.isUnlocked('compound'), false, 'M4 remains locked')
  assert.equal(m.isUnlocked('war_of_destruction'), false, 'M14 remains locked')
  console.log('PASS 5: Legacy save migration preserves player progress')
}

console.log('ALL MISSION PROGRESSION UNIT TESTS PASSED!')
