import * as T from 'three'
import { createMission14Dialogue, M14_SCRIPTS } from './dialogue.js'
import { spawnRobot, spawnAresNode } from './units.js'

const V = T.Vector3

// MISSION 14 — IRON MAN: WAR OF DESTRUCTION
// Main Villain: ARES (Rogue AI) | Final Boss: OMEGA PRIME | Setting: Existing Shared City
export const warOfDestruction14 = {
  id: 'war_of_destruction',
  title: 'IRON MAN: WAR OF DESTRUCTION',
  location: 'ARES has taken control of an advanced robotic army. Stop the machines before humanity becomes extinct.',
  inCity: true,
  alwaysOpen: true,
  skipAutoExtras: true,
  assets: ['m14Drone', 'm14Cyber', 'm14Mech', 'm14Spider', 'm14Hunter', 'm14Commander', 'teslaTower', 'mortarTower', 'spawnPortal'],
  introSeconds: 3.0,
  origin: [156, 0, -240],
  briefing: 'ARES has taken control of an advanced robotic army. The city is under attack. Stop the machines before humanity becomes extinct.',
  outro: 'OMEGA PRIME is destroyed and ARES is offline — but an unknown encrypted signal just left Earth.',
  objectives: [
    // PHASE 1: FIRST CONTACT
    { id: 'p1_squad', kind: 'main', text: 'Phase 1: Eliminate robotic attack squad', max: 6 },
    { id: 'p1_drones', kind: 'main', text: 'Phase 1: Destroy ARES Iron Drones', max: 4 },
    { id: 'p1_boss', kind: 'main', text: 'Phase 1: Defeat ARES Scout Commander', max: 1, hidden: true },
    // PHASE 2: THE HIDDEN FACTORY
    { id: 'p2_gens', kind: 'main', text: 'Phase 2: Destroy factory Power Generators', max: 3, hidden: true },
    { id: 'p2_waves', kind: 'main', text: 'Phase 2: Defeat War Machines & factory guards', max: 5, hidden: true },
    { id: 'p2_boss', kind: 'main', text: 'Phase 2: Defeat COLOSSUS', max: 1, hidden: true },
    // PHASE 3: THE CITY UNDER SIEGE
    { id: 'p3_hubs', kind: 'main', text: 'Phase 3: Destroy Drone Command Centers', max: 2, hidden: true },
    { id: 'p3_siege', kind: 'main', text: 'Phase 3: Defeat Hunter Mechs, Death Walkers & Titan', max: 6, hidden: true },
    // PHASE 4: THE OMEGA PROTOCOL
    { id: 'p4_reactors', kind: 'main', text: 'Phase 4: Destroy Central Power Reactors', max: 3, hidden: true },
    { id: 'p4_omega', kind: 'main', text: 'Phase 4: Defeat OMEGA PRIME & shut down ARES', max: 1, hidden: true }
  ],
  statRows: w => [
    ['Story Phase Reached', `Phase ${w.s?.chapter || 1} / 4`],
    ['ARES Machines Destroyed', String(w.stats.kills)],
    ['Final Boss', w.obj('p4_omega')?.done ? 'OMEGA PRIME DEFEATED' : 'ACTIVE']
  ],
  bossHint: (w, b) => {
    if (!b) return ''
    if (b.robotKind === 'omegaPrime') {
      return b.phase === 3 ? 'OVERLOAD  /  Evade missiles & strike with Stormbreaker or Unibeam!'
        : b.phase === 2 ? 'Phase 2  /  Clear Iron Drones & keep moving!'
        : 'Phase 1  /  Dodge heavy cannons & missiles'
    }
    if (b.robotKind === 'colossus') return 'Heavy armor  /  Evade missile barrages & shockwaves'
    return 'Fast commander  /  Watch for backup Iron Drones'
  },

  build(w) {
    const [ox, oz] = [w.origin.x, w.origin.z]
    const comms = createMission14Dialogue()
    const S = {
      chapter: 1,
      comms,
      p1BossSpawned: false,
      p2BossSpawned: false,
      p4BossSpawned: false,
      endingPlayed: false,
      endingDone: false,
      ox, oz
    }
    w.s = S
    w.phase = 'PHASE 1 · FIRST CONTACT'
    w.bounds = { x0: -850, x1: 850, z0: -1250, z1: 850 }

    const inc = id => {
      const o = w.obj(id)
      if (o && !o.done) w.progress(id, (o.count || 0) + 1)
    }

    // Play opening cinematic dialogue (Tony, FRIDAY, ARES city network takeover)
    comms.play(M14_SCRIPTS.opening)

    // PHASE 1: Robotic Attack Squad (4 Cyber Soldiers + 2 Shock Troopers) & 4 Iron Drones
    const squadSpots = [[-22, -32], [22, -34], [-10, -48], [14, -46], [-28, -52], [28, -50]]
    squadSpots.forEach(([dx, dz], idx) => {
      spawnRobot(w, idx < 4 ? 'cyberSoldier' : 'shockTrooper', ox + dx, oz + dz, {
        onDefeat: () => inc('p1_squad')
      })
    })
    for (let i = 0; i < 4; i++) {
      spawnRobot(w, 'ironDrone', ox + (i - 1.5) * 18, oz - 42 - (i % 2) * 12, {
        alt: 11 + i * 2,
        onDefeat: () => inc('p1_drones')
      })
    }

    S.startPhase2 = () => {
      if (S.chapter >= 2) return
      S.chapter = 2
      w.phase = 'PHASE 2 · THE HIDDEN FACTORY'
      w.reveal('p2_gens'); w.reveal('p2_waves')
      comms.play(M14_SCRIPTS.phase2)
      const fx = ox - 110, fz = oz - 110
      // 3 Destructible Factory Power Generators
      ;[[-24, -18], [0, -32], [24, -18]].forEach(([dx, dz], idx) => {
        spawnAresNode(w, fx + dx, fz + dz, {
          name: `Factory Power Generator ${idx + 1}`,
          model: 'teslaTower',
          hp: 170,
          onDestroy: () => inc('p2_gens')
        })
      })
      // 2 War Machines + 3 Factory Cyber/Shock Guards
      spawnRobot(w, 'warMachine', fx - 18, fz + 8, { onDefeat: () => inc('p2_waves') })
      spawnRobot(w, 'warMachine', fx + 18, fz + 8, { onDefeat: () => inc('p2_waves') })
      spawnRobot(w, 'cyberSoldier', fx - 10, fz + 22, { onDefeat: () => inc('p2_waves') })
      spawnRobot(w, 'shockTrooper', fx + 10, fz + 22, { onDefeat: () => inc('p2_waves') })
      spawnRobot(w, 'shockTrooper', fx, fz - 6, { onDefeat: () => inc('p2_waves') })
      w.marks.length = 0
      w.marks.push({ pos: new V(fx, 8, fz), label: 'HIDDEN FACTORY' })
    }

    S.startPhase3 = () => {
      if (S.chapter >= 3) return
      S.chapter = 3
      w.phase = 'PHASE 3 · THE CITY UNDER SIEGE'
      w.reveal('p3_hubs'); w.reveal('p3_siege')
      comms.play(M14_SCRIPTS.phase3)
      const sx = ox + 115, sz = oz - 125
      // 2 Drone Command Centers
      spawnAresNode(w, sx - 26, sz - 14, { name: 'Drone Command Center Alpha', model: 'mortarTower', hp: 195, onDestroy: () => inc('p3_hubs') })
      spawnAresNode(w, sx + 26, sz - 14, { name: 'Drone Command Center Beta', model: 'mortarTower', hp: 195, onDestroy: () => inc('p3_hubs') })
      // Hunter Mechs, Death Walkers & Titan War Machine
      spawnRobot(w, 'hunterMech', sx - 20, sz + 14, { onDefeat: () => inc('p3_siege') })
      spawnRobot(w, 'hunterMech', sx + 20, sz + 14, { onDefeat: () => inc('p3_siege') })
      spawnRobot(w, 'deathWalker', sx - 12, sz - 2, { onDefeat: () => inc('p3_siege') })
      spawnRobot(w, 'deathWalker', sx + 12, sz - 2, { onDefeat: () => inc('p3_siege') })
      spawnRobot(w, 'ironDrone', sx, sz + 6, { alt: 14, onDefeat: () => inc('p3_siege') })
      spawnRobot(w, 'warMachine', sx, sz - 28, { name: 'TITAN WAR MACHINE', hp: 220, onDefeat: () => inc('p3_siege') })
      w.marks.length = 0
      w.marks.push({ pos: new V(sx, 10, sz), label: 'CITY SIEGE ZONE' })
    }

    S.startPhase4 = () => {
      if (S.chapter >= 4) return
      S.chapter = 4
      w.phase = 'PHASE 4 · THE OMEGA PROTOCOL'
      w.reveal('p4_reactors')
      comms.play(M14_SCRIPTS.phase4)
      const cx = ox, cz = oz - 210
      // 3 Central Power Reactors
      ;[[-30, -10], [0, -34], [30, -10]].forEach(([dx, dz], idx) => {
        spawnAresNode(w, cx + dx, cz + dz, {
          name: `Central Power Reactor ${idx + 1}`,
          model: 'spawnPortal',
          hp: 210,
          onDestroy: () => inc('p4_reactors')
        })
      })
      // Final Command Guards
      spawnRobot(w, 'shockTrooper', cx - 18, cz + 14)
      spawnRobot(w, 'shockTrooper', cx + 18, cz + 14)
      spawnRobot(w, 'hunterMech', cx, cz + 18)
      w.marks.length = 0
      w.marks.push({ pos: new V(cx, 12, cz), label: 'ARES CENTRAL COMMAND' })
    }

    return { pos: new V(ox, w.groundAt ? w.groundAt(ox, oz) : 0, oz), yaw: 0 }
  },

  update(w, dt) {
    const S = w.s
    if (!S) return
    S.comms?.update(dt)

    // Phase 1 -> Boss 1: ARES SCOUT COMMANDER
    if (S.chapter === 1 && !S.p1BossSpawned && w.obj('p1_squad')?.done && w.obj('p1_drones')?.done) {
      S.p1BossSpawned = true
      w.reveal('p1_boss')
      w.say('BOSS INCOMING  /  ARES SCOUT COMMANDER!', 3.0)
      const boss = spawnRobot(w, 'aresScoutCommander', S.ox, S.oz - 58, {
        onDefeat: () => {
          w.complete('p1_boss')
          w.boss = null
          S.startPhase2()
        }
      })
      w.boss = boss
    }

    // Phase 2 -> Boss 2: COLOSSUS
    if (S.chapter === 2 && !S.p2BossSpawned && w.obj('p2_gens')?.done && w.obj('p2_waves')?.done) {
      S.p2BossSpawned = true
      w.reveal('p2_boss')
      w.say('BOSS INCOMING  /  COLOSSUS!', 3.2)
      const boss = spawnRobot(w, 'colossus', S.ox - 110, S.oz - 125, {
        onDefeat: () => {
          w.complete('p2_boss')
          w.boss = null
          S.startPhase3()
        }
      })
      w.boss = boss
    }

    // Phase 3 -> Phase 4
    if (S.chapter === 3 && w.obj('p3_hubs')?.done && w.obj('p3_siege')?.done) {
      S.startPhase4()
    }

    // Phase 4 -> Final Boss: OMEGA PRIME
    if (S.chapter === 4 && !S.p4BossSpawned && w.obj('p4_reactors')?.done) {
      S.p4BossSpawned = true
      w.reveal('p4_omega')
      w.say('FINAL BOSS  /  OMEGA PRIME ACTIVATED!', 3.6)
      const boss = spawnRobot(w, 'omegaPrime', S.ox, S.oz - 220, {
        onDefeat: () => {
          w.complete('p4_omega')
          w.boss = null
          if (!S.endingPlayed) {
            S.endingPlayed = true
            S.comms.play(M14_SCRIPTS.ending, () => { S.endingDone = true })
          }
        }
      })
      w.boss = boss
    }
  },

  isComplete: w => !!(w.obj('p4_omega')?.done && w.s?.endingDone),

  cleanup(w) {
    w.s?.comms?.dispose?.()
  }
}
