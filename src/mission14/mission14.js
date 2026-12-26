import * as T from 'three'
import { createMission14Dialogue, M14_SCRIPTS } from './dialogue.js'
import { spawnRobot, spawnAresNode } from './units.js'
import { apc, tank } from '../missions37-kit.js'
import { loadMissionAssets } from '../missions37-assets.js'
import { giantMonster } from '../missions37-monsters.js'

const V = T.Vector3

// MISSION 14 — IRON MAN: WAR OF DESTRUCTION
// Main Villain: ARES (Rogue AI) | Final Boss: OMEGA PRIME | Setting: Existing Shared City
export const warOfDestruction14 = {
  id: 'war_of_destruction',
  title: 'IRON MAN: WAR OF DESTRUCTION',
  location: 'ARES has taken control of an advanced robotic army. Stop the machines before humanity becomes extinct.',
  inCity: true,
  skipAutoExtras: true,
  // Fast Phase 1 boot: load ONLY Phase 1 real 3D models up front (~9.5 MB instead of 42 MB!),
  // then stream Phase 2/3/4 models quietly in the background during Phase 1 combat!
  assets: ['ironvex', 'protector', 'm14Drone', 'm14Wolf'],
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
    // Quietly preload Phase 2/3/4 real 3D assets in background after Phase 1 begins (zero startup freeze!)
    if (typeof document !== 'undefined') {
      setTimeout(() => {
        loadMissionAssets(['teslaTower', 'scoutTank', 'rocketTruck', 'm14Turret', 'm14Mech'], { includeCore: false }).catch(() => {})
      }, 1500)
    }

    // PHASE 1: Real Textured ARES Cyber Troopers (ironvex), Shock Enforcers (protector), Flying Iron Drones & 3 GIANT Titans (Power 80!)
    const isMob = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && globalThis.innerWidth < 1024))
    const squadSpots = [[-22, -32], [22, -34], [-10, -48], [14, -46], [-28, -52], [28, -50]]
    squadSpots.forEach(([dx, dz], idx) => {
      spawnRobot(w, idx < 3 ? 'cyberSoldier' : 'shockTrooper', ox + dx, oz + dz, {
        onDefeat: () => inc('p1_squad')
      })
    })
    for (let i = 0; i < 4; i++) {
      spawnRobot(w, 'ironDrone', ox + (i - 1.5) * 18, oz - 42 - (i % 2) * 12, {
        alt: 12 + i * 2.5,
        onDefeat: () => inc('p1_drones')
      })
    }
    // 3 Additional GIANT Enemies in Phase 1 (Power 80, 15.8m-17.8m tall, relentless hand-melee pursuit!)
    const p1Giants = isMob
      ? [['ironvex', 'ARES Siege Giant Alpha', -38, -62, 16.0], ['protector', 'ARES Siege Giant Beta', 38, -68, 16.8]]
      : [['ironvex', 'ARES Siege Giant Alpha', -38, -62, 16.0], ['protector', 'ARES Siege Giant Beta', 38, -68, 16.8], ['ironvex', 'ARES Vanguard Titan', 0, -92, 17.6]]
    for (const [gk, gname, dx, dz, gh] of p1Giants) {
      giantMonster(w, gk, ox + dx, oz + dz, { name: gname, hp: 80, targetHeight: gh, dmg: 22 })
    }

    S.startPhase2 = () => {
      if (S.chapter >= 2) return
      S.chapter = 2
      w.phase = 'PHASE 2 · THE HIDDEN FACTORY'
      w.reveal('p2_gens'); w.reveal('p2_waves')
      comms.play(M14_SCRIPTS.phase2)
      if (typeof document !== 'undefined') {
        loadMissionAssets(['mortarTower', 'm14Hunter', 'm14Spider', 'm14Golem', 'brute', 'gargoyle', 'heavyTank', 'spawnPortal'], { includeCore: false }).catch(() => {})
      }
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
      // Real Military Tanks (veh-scout-tank.glb & veh-rocket-truck.glb), War Machines & Pop-Up Turrets!
      const t1 = apc(w, fx - 22, fz + 14, { name: 'ARES Scout Tank' })
      if (t1) { const prev = t1.onDeath; t1.onDeath = () => { prev?.(); inc('p2_waves') } }
      const t2 = apc(w, fx + 22, fz + 14, { rocket: true, name: 'ARES Rocket Launcher' })
      if (t2) { const prev = t2.onDeath; t2.onDeath = () => { prev?.(); inc('p2_waves') } }
      spawnRobot(w, 'warMachine', fx - 12, fz + 4, { onDefeat: () => inc('p2_waves') })
      spawnRobot(w, 'warMachine', fx + 12, fz + 4, { onDefeat: () => inc('p2_waves') })
      spawnRobot(w, 'defenseTurret', fx, fz - 8, { onDefeat: () => inc('p2_waves') })
      // 2 Additional GIANT Enemies guarding the Hidden Factory (Power 80!)
      giantMonster(w, 'ironvex', fx - 32, fz - 22, { name: 'Factory Crusher Giant', hp: 80, targetHeight: 16.8, dmg: 24 })
      giantMonster(w, 'protector', fx + 32, fz - 22, { name: 'Factory Sentinel Giant', hp: 80, targetHeight: 17.4, dmg: 24 })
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
      // Hunter Mechs (robot-dog), Death Walkers (spider-robot), Lava Siege Brute (lava-brute), Winged Gargoyle (gargoyle) & Titan War Machine (stone-golem)!
      spawnRobot(w, 'hunterMech', sx - 20, sz + 14, { onDefeat: () => inc('p3_siege') })
      spawnRobot(w, 'skyGargoyle', sx + 20, sz + 14, { alt: 14, onDefeat: () => inc('p3_siege') })
      spawnRobot(w, 'deathWalker', sx - 12, sz - 2, { onDefeat: () => inc('p3_siege') })
      spawnRobot(w, 'siegeBrute', sx + 12, sz - 2, { onDefeat: () => inc('p3_siege') })
      const hTank = tank(w, sx, sz + 22, 0, { hp: 260, name: 'ARES Heavy Battle Tank' })
      if (hTank) { const prev = hTank.onDeath; hTank.onDeath = () => { prev?.(); inc('p3_siege') } }
      spawnRobot(w, 'titanWarMachine', sx, sz - 28, { onDefeat: () => inc('p3_siege') })
      // 2 Additional GIANT Enemies leading the City Siege (Power 80! Total = 7 Giants across War of Destruction!)
      giantMonster(w, 'brute', sx - 36, sz - 18, { name: 'Siege Behemoth Giant', hp: 80, targetHeight: 17.8, dmg: 25 })
      giantMonster(w, 'ironvex', sx + 36, sz - 18, { name: 'Siege Destroyer Giant', hp: 80, targetHeight: 18.2, dmg: 25 })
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
      // Final Command Guards: Steel Wolves, Pop-Up Turrets & Scout Tank
      spawnRobot(w, 'steelWolf', cx - 18, cz + 14)
      spawnRobot(w, 'steelWolf', cx + 18, cz + 14)
      spawnRobot(w, 'defenseTurret', cx - 10, cz - 18)
      spawnRobot(w, 'defenseTurret', cx + 10, cz - 18)
      apc(w, cx, cz + 20, { name: 'ARES Command Tank' })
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
