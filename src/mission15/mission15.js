import * as T from 'three'
import { createMission15Dialogue, M15_SCRIPTS } from './dialogue.js'
import { createHelicarrierWorld } from './helicarrier.js'
import {
  spawnAircraft,
  spawnGroundRobot,
  spawnTurret15,
  spawnDropship,
  spawnSabotageDevice,
  spawnOverlordBoss
} from './units15.js'
import {
  preloadM15Assets,
  M15_COMBAT_KEYS,
  disposeMission15Assets
} from './assets15.js'
import { loadMissionAssets } from '../missions37-assets.js'
import { monster, giantMonster, available as monsterReady } from '../missions37-monsters.js'
import { detectDeviceProfile } from '../device-tier.js'

const V = T.Vector3
const { sin, cos, hypot, max } = Math

const isMob = () => {
  try { const p = detectDeviceProfile(); return !!(p.isMobile || p.tier === 'low') } catch { return false }
}

// MISSION 15 — CAGE MATCH: HELICARRIER ASSAULT
// Airborne Pacific Ocean battle aboard a massive S.H.I.E.L.D.-style Helicarrier.
// 6 Chapters:
//   1. Emergency Transmission (reach the Helicarrier command deck)
//   2. The First Wave (controlled waves of drones & fighter interceptors)
//   3. Helicarrier Breach (animated dropship opens ramp, deploys battle robots)
//   4. Engine Failure (carrier descends; disable 3 propulsion sabotage devices)
//   5. The Enemy Commander (OVERLORD MK-X boss, 4 phases + exposed reactor)
//   6. Final Cage Match (reactor overload, carrier descends, destroy core -> stabilize)
export const cageMatch15 = {
  id: 'cage_match',
  title: 'CAGE MATCH – HELICARRIER ASSAULT',
  location: 'Pacific Ocean · Airborne Helicarrier',
  inCity: false,
  skipAutoExtras: true,
  assets: [], // Handled by dedicated Meshopt + KTX2 loader (src/mission15/assets15.js)
  introSeconds: 3.0,
  origin: [2400, 220, -2400],
  briefing: 'An unidentified airborne aircraft carrier is under full-scale assault over the Pacific Ocean. Intercept hostile aircraft, repel the flight deck breach, disable three propulsion sabotage devices, and destroy the enemy commander.',
  outro: 'Helicarrier stabilization confirmed. The airborne carrier is secure and back under friendly control.',
  objectives: [
    // Chapter 1
    { id: 'c1_reach', kind: 'main', text: 'REACH THE HELICARRIER COMMAND DECK', max: 1 },
    // Chapter 2
    { id: 'c2_air', kind: 'main', text: 'ELIMINATE ENEMY AIRCRAFT', max: 8, hidden: true },
    // Chapter 3
    { id: 'c3_robots', kind: 'main', text: 'DEFEND THE FLIGHT DECK', max: 4, hidden: true },
    { id: 'c3_dropship', kind: 'main', text: 'DESTROY THE ENEMY DROPSHIP', max: 1, hidden: true },
    // Chapter 4
    { id: 'c4_sabotage', kind: 'main', text: 'DISABLE PROPULSION SABOTAGE DEVICES', max: 3, hidden: true },
    { id: 'c4_return', kind: 'main', text: 'RETURN TO THE FLIGHT DECK', max: 1, hidden: true },
    // Chapter 5 & 6
    { id: 'c5_boss', kind: 'main', text: 'DEFEAT THE ENEMY COMMANDER (OVERLORD MK-X)', max: 1, hidden: true }
  ],
  statRows: w => [
    ['Chapter Reached', `Chapter ${w.s?.chapter || 1} / 6`],
    ['Sabotage Devices Disabled', `${w.obj('c4_sabotage')?.count || 0} / 3`],
    ['Enemy Commander', w.obj('c5_boss')?.done ? 'OVERLORD MK-X DESTROYED' : 'ACTIVE']
  ],
  bossHint: (w, b) => b?.hint?.(w) || 'Target the exposed central reactor core!',

  build(w) {
    const ox = w.origin.x
    const oz = w.origin.z
    const mob = isMob()

    const carrier = createHelicarrierWorld(w)
    const comms = createMission15Dialogue()

    const waveTotal = mob ? 6 : 8
    const c2Obj = w.obj('c2_air')
    if (c2Obj) c2Obj.max = waveTotal

    const S = {
      chapter: 1,
      carrier,
      comms,
      ox, oz,
      waveTotal,
      waveSpawned: 0,
      waveKills: 0,
      c3RobotsDefeated: 0,
      c3DropshipDown: false,
      c4Disabled: 0,
      bossSpawned: false,
      endingTriggered: false,
      missionDone: false,
      sabotageDevices: [],
      deckBeaconPos: new V(ox, carrier.deckY + 6, oz - 16)
    }
    w.s = S
    w.enforcePlayerBounds = (p, v) => S.carrier.enforcePlayerBounds(p, v)
    w.phase = 'CHAPTER 1 · EMERGENCY TRANSMISSION'
    // Keep w.floor at ocean level (y=0) so Iron Man can freely fly beneath the Helicarrier in Chapter 4!
    w.floor = 0
    w.bounds = { x0: ox - 650, x1: ox + 650, z0: oz - 650, z1: oz + 650 }

    // Background stream remaining aircraft/boss GLBs AND existing animated monsters from src/assets37/
    if (typeof document !== 'undefined') {
      setTimeout(() => {
        preloadM15Assets(M15_COMBAT_KEYS).catch(() => {})
        loadMissionAssets(['demon','cyclops','gargoyle','lurker','brute','ironvex','nyxarion','flameBull','forestGolem','hellforged','malgorath','rhaum'], { includeCore: false }).catch(() => {})
      }, 400)
    }

    // Helper: spawn a room-contained existing animated monster (NEVER clips outside its room or falls through floor!)
    const roomEncounters = []
    function spawnRoomMonster(room, modelKey, xOff, zOff, opts = {}) {
      if (!room || !monsterReady(modelKey)) return null
      const mx = room.center.x + xOff
      const mz = room.center.z + zOff
      const my = room.bounds.y
      const u = opts.giant
        ? giantMonster(w, modelKey, mx, mz, { name: opts.name, hp: opts.hp ?? 220, targetHeight: opts.targetHeight ?? 8.8, dmg: opts.dmg ?? 20 })
        : monster(w, modelKey, mx, mz, { yaw: opts.yaw ?? 0 })
      if (!u) return null
      u.pos.set(mx, my, mz)
      u.roomBounds = room.bounds
      u.roomLevel = room.level
      if (u.group) u.group.position.copy(u.pos)
      roomEncounters.push(u)
      return u
    }

    S.checkInteriorEncounters = () => {
      const intr = S.carrier.interior
      if (!intr) return
      const activeRoom = intr.getActiveRoom(w.player)
      if (!activeRoom || activeRoom.triggered) return
      activeRoom.triggered = true
      w.say(`${activeRoom.label}`, 2.2)

      if (activeRoom.id === 'l2_security') {
        spawnRoomMonster(activeRoom, 'lurker', -2, 0)
        spawnTurret15(w, 'scifiTurret', activeRoom.center.x + 2, activeRoom.bounds.y, activeRoom.center.z - 8, { hp: 80 })
      } else if (activeRoom.id === 'l2_contain_a') {
        spawnRoomMonster(activeRoom, 'cyclops', 0, -4)
        spawnRoomMonster(activeRoom, 'demon', 0, 6)
      } else if (activeRoom.id === 'l2_contain_b') {
        spawnRoomMonster(activeRoom, 'brute', 0, -4)
        spawnRoomMonster(activeRoom, 'ironvex', 0, 6)
      } else if (activeRoom.id === 'l2_contain_c') {
        spawnRoomMonster(activeRoom, 'nyxarion', 0, -4)
        spawnRoomMonster(activeRoom, 'flameBull', 0, 6)
      } else if (activeRoom.id === 'l2_arena') {
        spawnRoomMonster(activeRoom, 'forestGolem', -8, -8, { giant: true, name: 'CONTAINMENT COLOSSUS', hp: 260, targetHeight: 9.2, dmg: 22 })
        spawnRoomMonster(activeRoom, 'hellforged', 10, 6, { giant: true, name: 'INFERNAL BREAKER', hp: 220, targetHeight: 8.6, dmg: 20 })
        if (!mob) spawnRoomMonster(activeRoom, 'malgorath', 0, -18, { giant: true, name: 'ARENA TITAN', hp: 240, targetHeight: 9.5, dmg: 22 })
      } else if (activeRoom.id === 'l1_engineering') {
        spawnRoomMonster(activeRoom, 'rhaum', -10, -4, { giant: true, name: 'REACTOR GUARD', hp: 200, targetHeight: 8.2, dmg: 18 })
        spawnRoomMonster(activeRoom, 'demon', 10, 8)
      }
    }

    // Also spawn BIG GIANT animated monsters attacking directly on the exterior flight deck!
    const deckMonsters = []
    function spawnDeckGiant(modelKey, lx, lz, opts = {}) {
      if (!monsterReady(modelKey)) return null
      const mx = ox + lx
      const mz = oz + lz
      const u = giantMonster(w, modelKey, mx, mz, {
        name: opts.name || 'HELICARRIER TITAN',
        hp: opts.hp ?? 240,
        targetHeight: opts.targetHeight ?? 12.0,
        dmg: opts.dmg ?? 20
      })
      if (!u) return null
      u.pos.set(mx, carrier.deckY, mz)
      if (u.group) u.group.position.copy(u.pos)
      deckMonsters.push(u)
      return u
    }
    let deckGiantsSpawned = false
    S.spawnDeckGiants = () => {
      if (deckGiantsSpawned) return
      const specs = mob
        ? [['forestGolem', -14, -36, 'BOW COLOSSUS', 11.5], ['hellforged', 16, 12, 'DECK BEHEMOTH', 12.0]]
        : [['forestGolem', -16, -48, 'BOW COLOSSUS', 12.2], ['hellforged', 16, -12, 'DECK BEHEMOTH', 12.8], ['malgorath', -12, 26, 'SIEGE TITAN', 13.4]]
      let any = false
      for (const [k, lx, lz, name, h] of specs) {
        if (spawnDeckGiant(k, lx, lz, { name, targetHeight: h, hp: mob ? 190 : 250, dmg: 20 })) any = true
      }
      if (any) deckGiantsSpawned = true
    }
    S.clampDeckMonsters = () => {
      const dy = carrier.deckY
      for (const u of deckMonsters) {
        if (!u || !u.alive) continue
        u.pos.x = Math.max(ox - 34, Math.min(ox + 34, u.pos.x))
        u.pos.z = Math.max(oz - 150, Math.min(oz + 76, u.pos.z))
        u.pos.y = dy
        if (u.group) u.group.position.copy(u.pos)
      }
    }

    S.clampRoomEnemies = () => {
      const liveAlt = S.carrier.altitude
      const intr = S.carrier.interior
      if (!intr) return
      for (const u of roomEncounters) {
        if (!u || !u.alive || !u.roomBounds) continue
        const b = u.roomBounds
        const rad = max(1.0, u.radius || 1.5)
        if (u.pos.x < b.x0 + rad) u.pos.x = b.x0 + rad
        if (u.pos.x > b.x1 - rad) u.pos.x = b.x1 - rad
        if (u.pos.z < b.z0 + rad) u.pos.z = b.z0 + rad
        if (u.pos.z > b.z1 - rad) u.pos.z = b.z1 - rad
        const floorOff = u.roomLevel === 1 ? intr.L1_OFF : intr.L2_OFF
        u.pos.y = liveAlt + floorOff
        if (u.group) u.group.position.copy(u.pos)
      }
    }

    // Play Chapter 1 opening transmission dialogue
    comms.play(M15_SCRIPTS.opening)

    // Spawn a few distant scouting drones along the bow so the carrier feels under live attack immediately
    const cCenter = new V(ox, carrier.baseAlt + 26, oz)
    for (let i = 0; i < 2; i++) {
      spawnAircraft(w, 'scoutDrone', ox + (i === 0 ? -48 : 52), carrier.deckY + 34, oz - 110, {
        carrierTarget: true,
        carrierCenter: cCenter,
        baseAlt: carrier.baseAlt,
        orbitR: 58 + i * 16
      })
    }

    // --- Chapter transitions ---
    S.inc = id => {
      const o = w.obj(id)
      if (o && !o.done) w.progress(id, (o.count || 0) + 1)
    }

    S.spawnWaveBatch = count => {
      const kinds = ['scoutDrone', 'attackDrone', 'kamikazeDrone', 'fighter', 'stealthFighter']
      for (let i = 0; i < count && S.waveSpawned < S.waveTotal; i++) {
        const idx = S.waveSpawned++
        const k = kinds[idx % kinds.length]
        const ang = (idx / max1(S.waveTotal)) * Math.PI * 2
        const dist = k === 'fighter' || k === 'stealthFighter' ? 165 : 115
        const sx = ox + cos(ang) * dist
        const sz = oz + sin(ang) * dist
        const sy = carrier.deckY + 26 + (idx % 3) * 14
        spawnAircraft(w, k, sx, sy, sz, {
          carrierTarget: idx % 2 === 0,
          carrierCenter: new V(ox, carrier.deckY + 24, oz),
          baseAlt: carrier.baseAlt,
          onDefeat: () => {
            S.waveKills++
            w.progress('c2_air', S.waveKills)
            if (S.chapter === 2 && S.waveSpawned < S.waveTotal && S.waveKills >= Math.floor(S.waveSpawned * 0.5)) {
              S.spawnWaveBatch(mob ? 2 : 3)
            }
          }
        })
      }
    }

    S.startChapter2 = () => {
      if (S.chapter >= 2) return
      S.chapter = 2
      w.complete('c1_reach')
      w.reveal('c2_air')
      w.phase = 'CHAPTER 2 · THE FIRST WAVE'
      comms.play(M15_SCRIPTS.firstWave)
      S.spawnWaveBatch(mob ? 3 : 4)
    }

    S.startChapter3 = () => {
      if (S.chapter >= 3) return
      S.chapter = 3
      w.complete('c2_air')
      w.reveal('c3_robots')
      w.reveal('c3_dropship')
      w.phase = 'CHAPTER 3 · HELICARRIER BREACH'
      comms.play(M15_SCRIPTS.breach)

      // 1 robot on the deck outside + 1 robot INSIDE the real enterable starship-hangar-bay!
      spawnGroundRobot(w, 'trackedMech', ox - 14, carrier.deckY, oz + 36, {
        carrier, onDefeat: () => { S.c3RobotsDefeated++; w.progress('c3_robots', S.c3RobotsDefeated) }
      })
      spawnGroundRobot(w, 'combatGuard', ox + 8, carrier.deckY, oz + 96, {
        carrier, onDefeat: () => { S.c3RobotsDefeated++; w.progress('c3_robots', S.c3RobotsDefeated) }
      })

      // Enemy dropship descends, opens its front ramp, and deploys 2 more battle robots!
      spawnDropship(w, carrier, {
        name: 'Enemy Breach Dropship',
        landLocal: new V(0, carrier.deckOffsetY, -28),
        deployCount: 2,
        hp: mob ? 240 : 320,
        onDeployUnit: (n, dx, dy, dz) => {
          spawnGroundRobot(w, n === 1 ? 'trackedMech' : 'combatGuard', dx, dy, dz, {
            carrier, onDefeat: () => { S.c3RobotsDefeated++; w.progress('c3_robots', S.c3RobotsDefeated) }
          })
        },
        onDefeat: () => {
          S.c3DropshipDown = true
          w.complete('c3_dropship')
        }
      })
    }

    S.startChapter4 = () => {
      if (S.chapter >= 4) return
      S.chapter = 4
      w.reveal('c4_sabotage')
      w.phase = 'CHAPTER 4 · ENGINE FAILURE'
      comms.play(M15_SCRIPTS.engineFailure)
      // Helicarrier visibly begins losing altitude and banking!
      carrier.setDescentState(-42, 0.055, 0.03)

      for (let i = 0; i < 3; i++) {
        carrier.setEngineCompromised(i, true)
        const dev = spawnSabotageDevice(w, carrier, i, {
          hp: mob ? 110 : 145,
          onDestroyed: () => {
            S.c4Disabled++
            w.progress('c4_sabotage', S.c4Disabled)
            // Gradually stabilize altitude & tilt as each sabotage device goes down!
            const rem = 3 - S.c4Disabled
            carrier.setDescentState(-rem * 14, rem * 0.018, rem * 0.01)
            if (S.c4Disabled >= 3) {
              w.complete('c4_sabotage')
              w.reveal('c4_return')
              comms.play(M15_SCRIPTS.enginesRestored)
            }
          }
        })
        if (dev) S.sabotageDevices.push(dev)

        // Defense turret guarding each propulsion sabotage device cleanly on the open deck
        const t = carrier.turbines[i]
        const sp = t.sabPos || t.localPos
        spawnTurret15(w, i % 2 === 0 ? 'scifiTurret' : 'sentry', 0, 0, 0, {
          carrier,
          localOffset: new V(sp.x + (i === 0 ? 6 : i === 1 ? -6 : 8), sp.y, sp.z + (i === 2 ? -6 : 8)),
          hp: 75
        })
      }
    }

    S.startChapter5 = () => {
      if (S.chapter >= 5) return
      S.chapter = 5
      S.bossSpawned = true
      w.complete('c4_return')
      w.reveal('c5_boss')
      w.phase = 'CHAPTER 5 · THE ENEMY COMMANDER'
      carrier.setDescentState(0, 0, 0)
      comms.play(M15_SCRIPTS.bossIntro)

      // Spawn the massive OVERLORD MK-X Heavy Combat Mech Boss!
      spawnOverlordBoss(w, carrier, {
        hp: mob ? 720 : 950,
        onPhaseChange: (phase, boss) => {
          if (phase === 2) {
            comms.play(M15_SCRIPTS.bossPhase2)
          } else if (phase === 3) {
            comms.play(M15_SCRIPTS.bossPhase3)
          } else if (phase === 4) {
            // Chapter 6: Final Cage Match! Emergency overload + carrier descends again!
            S.chapter = 6
            w.phase = 'CHAPTER 6 · FINAL CAGE MATCH'
            carrier.setDescentState(-52, -0.05, 0.04)
            comms.play(M15_SCRIPTS.finalCageMatch)
          }
        },
        onSpawnDrones: pos => {
          const n = mob ? 2 : 3
          for (let i = 0; i < n; i++) {
            spawnAircraft(w, i % 2 === 0 ? 'kamikazeDrone' : 'attackDrone',
              pos.x + (i - 1) * 24, pos.y + 24, pos.z + (i % 2 === 0 ? -18 : 18), {
                carrierCenter: new V(ox, carrier.deckY + 24, oz),
                baseAlt: carrier.baseAlt,
                orbitR: 38
              }
            )
          }
        },
        onDefeat: () => {
          if (S.endingTriggered) return
          S.endingTriggered = true
          w.complete('c5_boss')
          w.phase = 'MISSION COMPLETE'
          // Stabilize the Helicarrier!
          carrier.setDescentState(0, 0, 0)
          comms.play(M15_SCRIPTS.ending, () => {
            S.missionDone = true
          })
          // Safety fallback in case user skips or speech stalls
          w.later(8.5, () => { S.missionDone = true })
        }
      })
    }

    // Spawn Tony cleanly on the interior Hangar_Hall floor (Y = deckY + 0.05, exact flush boots!)
    // facing straight forward through Launch_Door down the Helicarrier flight deck!
    return {
      pos: new V(ox, carrier.deckY + 0.05, oz + 102),
      yaw: 0
    }
  },

  update(w, dt) {
    const S = w.s
    if (!S) return
    S.carrier.update(dt, w.time)
    S.carrier.enforcePlayerBounds(w.player)
    S.spawnDeckGiants?.()
    S.clampDeckMonsters?.()
    S.checkInteriorEncounters?.()
    S.clampRoomEnemies?.()
    S.comms.update(dt)

    // Ocean/below-ship safety rescue: boost back onto deck if player dives far below the carrier
    if (w.player.y < 80 && w.hooks?.teleport) {
      w.hooks.teleport(new V(S.ox, S.carrier.deckY + 2, S.oz + 40), Math.PI)
      w.say('F.R.I.D.A.Y.: Repulsors boosting back to flight deck', 2.0)
    }

    // Update pulsing objective markers sequentially for the current chapter
    if (S.chapter === 1) {
      const target = S.deckBeaconPos
      target.y = S.carrier.deckY + 6
      w.mark(target, 'COMMAND DECK', 'primary')
      if (hypot(w.player.x - target.x, w.player.z - target.z) < 38 || w.time > 28) {
        S.startChapter2()
      }
    } else if (S.chapter === 2) {
      const air = w.units.find(u => u.alive && u.type === 'drone')
      if (air) w.mark(air.pos, air.name.toUpperCase(), 'primary')
      if (w.obj('c2_air')?.done) {
        S.startChapter3()
      }
    } else if (S.chapter === 3) {
      const drop = w.units.find(u => u.alive && u.type === 'gunship')
      const bot = w.units.find(u => u.alive && u.type === 'soldier')
      if (drop) w.mark(drop.pos.clone().add(new V(0, 8, 0)), 'ENEMY DROPSHIP', 'primary')
      else if (bot) w.mark(bot.pos.clone().add(new V(0, 5, 0)), bot.name.toUpperCase(), 'primary')
      if (w.obj('c3_robots')?.done && w.obj('c3_dropship')?.done) {
        S.startChapter4()
      }
    } else if (S.chapter === 4) {
      if (!w.obj('c4_sabotage')?.done) {
        for (const d of S.sabotageDevices) {
          if (d.alive) {
            w.mark(d.pos.clone().add(new V(0, 6, 0)), 'SABOTAGE DEVICE', 'primary')
            break
          }
        }
      } else {
        const ret = S.deckBeaconPos
        ret.y = S.carrier.deckY + 6
        w.mark(ret, 'FLIGHT DECK', 'primary')
        if (hypot(w.player.x - ret.x, w.player.z - ret.z) < 48 && w.player.y > S.carrier.deckY - 8) {
          S.startChapter5()
        }
      }
    } else if (S.chapter >= 5 && w.boss?.alive) {
      w.mark(w.boss.pos.clone().add(new V(0, w.boss.height + 3, 0)), 'OVERLORD MK-X', 'primary')
    }
  },

  isComplete(w) {
    return !!w.s?.missionDone
  },

  cleanup(w) {
    w.enforcePlayerBounds = null
    try { w.s?.comms?.dispose?.() } catch {}
    try { w.s?.carrier?.restoreGround?.() } catch {}
    disposeMission15Assets()
  }
}

function max1(n) { return n > 0 ? n : 1 }
