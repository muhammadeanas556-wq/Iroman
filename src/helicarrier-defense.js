import * as T from 'three'
import { deckActor } from './deck33-actors.js'

const V = T.Vector3
const { sin, cos, atan2, hypot, min, max } = Math

// SHIELD Helicarrier Security & Defensive AI System (Active across ALL Missions!)
// Features:
//  - 6 Upper-Deck Defensive Robots patrolling & guarding strategic flight deck zones
//  - 4 Automated Perimeter Defense Turrets
//  - 3 Orbiting Security Drones patrolling restricted airspace
//  - 8-state defensive AI (patrol, guard, detect, track, aim, attack, pursue, return_to_patrol)
//  - Configurable Faction & Authorization system (playerAuthorized: false by default!)
//  - Engages BOTH unauthorized Iron Man AND hostile mission enemies approaching the carrier.

const ROBOT_STATIONS = [
  { pos: [-16, 0, -28], patrol: [[-16, -28], [-16, 12]], role: 'Landing Deck West' },
  { pos: [ 16, 0, -28], patrol: [[ 16, -28], [ 16, 12]], role: 'Landing Deck East' },
  { pos: [ 28, 0,   4], patrol: [[ 28,  -8], [ 28, 28]], role: 'Control Tower Guard' },
  { pos: [-26, 0,  22], patrol: [[-26,  10], [-26, 44]], role: 'Flight Deck Perimeter' },
  { pos: [  0, 0, -52], patrol: [[-14, -52], [ 14, -52]], role: 'Bow Entry Point' },
  { pos: [  0, 0,  46], patrol: [[-14,  46], [ 14,  46]], role: 'Stern Defense' }
]

const TURRET_SPOTS = [
  [-28, 1.4, -46],
  [ 28, 1.4, -46],
  [-30, 1.4,  38],
  [ 30, 1.4,  38]
]

export function createHelicarrierDefense(scene, carrier, hooks = {}) {
  const root = new T.Group()
  root.name = 'ShieldHelicarrierDefense'
  carrier.root.add(root)

  const boltRoot = new T.Group()
  boltRoot.name = 'HelicarrierDefenseBolts'
  scene.add(boltRoot)

  // Configurable authorization & faction rules
  const config = {
    playerAuthorized: false,
    authorizedFactions: new Set(['shield', 'ally']),
    detectRadius: 175,
    fireRadius: 135,
    disengageRadius: 195
  }

  const robots = []
  const turrets = []
  const drones = []
  const bolts = []
  const boltGeo = new T.BoxGeometry(0.14, 0.14, 2.2)
  const boltMatRed = new T.MeshBasicMaterial({ color: 0xff3b28, toneMapped: false })
  const boltMatCyan = new T.MeshBasicMaterial({ color: 0x38d8ff, toneMapped: false })
  let alertActive = false
  let lastAlertNotify = -20
  let clock = 0

  function buildTurret(x, y, z, idx) {
    const g = new T.Group()
    g.name = `ShieldTurret_${idx}`
    g.position.set(x, y, z)
    const baseMat = new T.MeshStandardMaterial({ color: 0x2a323d, metalness: 0.82, roughness: 0.34 })
    const headMat = new T.MeshStandardMaterial({ color: 0x3f4a58, metalness: 0.85, roughness: 0.28 })
    const optMat = new T.MeshBasicMaterial({ color: 0xff3b28, toneMapped: false })
    const base = new T.Mesh(new T.CylinderGeometry(1.15, 1.45, 1.1, 10), baseMat)
    base.position.y = 0.55
    const head = new T.Group()
    head.position.y = 1.25
    const pod = new T.Mesh(new T.BoxGeometry(1.3, 0.85, 1.6), headMat)
    const barrelL = new T.Mesh(new T.CylinderGeometry(0.11, 0.13, 2.0, 8).rotateX(Math.PI / 2), baseMat)
    barrelL.position.set(-0.36, 0.05, -1.2)
    const barrelR = barrelL.clone(); barrelR.position.x = 0.36
    const optic = new T.Mesh(new T.SphereGeometry(0.18, 8, 8), optMat)
    optic.position.set(0, 0.16, -0.82)
    head.add(pod, barrelL, barrelR, optic)
    g.add(base, head)
    root.add(g)
    return {
      id: idx, kind: 'turret', group: g, head, opticMat: optMat,
      localPos: new V(x, y + 1.3, z),
      hp: 140, maxHp: 140, alive: true,
      state: 'guard', fireCD: 0.4 + idx * 0.25
    }
  }

  function buildDrone(idx) {
    const g = new T.Group()
    g.name = `ShieldDrone_${idx}`
    const bodyMat = new T.MeshStandardMaterial({ color: 0x303a48, metalness: 0.85, roughness: 0.28 })
    const ringMat = new T.MeshBasicMaterial({ color: 0x38d8ff, toneMapped: false })
    const core = new T.Mesh(new T.OctahedronGeometry(1.05, 1), bodyMat)
    const ring = new T.Mesh(new T.TorusGeometry(1.35, 0.12, 6, 18).rotateX(Math.PI / 2), ringMat)
    g.add(core, ring)
    root.add(g)
    return {
      id: idx, kind: 'drone', group: g, ringMat,
      angle: (idx * Math.PI * 2) / 3,
      orbitR: 56 + idx * 10,
      orbitY: 22 + idx * 5,
      hp: 95, maxHp: 95, alive: true,
      state: 'patrol', fireCD: 0.7 + idx * 0.3
    }
  }

  function initUnits() {
    if (robots.length) return
    ROBOT_STATIONS.forEach((st, idx) => {
      const a = deckActor('robot', 40 + idx)
      a.root.position.set(st.pos[0], st.pos[1], st.pos[2])
      root.add(a.root)
      robots.push({
        id: idx, kind: 'robot', actor: a, root: a.root,
        station: st, wpIdx: 0,
        hp: 130, maxHp: 130, alive: true,
        state: 'patrol', fireCD: 0.5 + idx * 0.2,
        yaw: 0
      })
    })
    TURRET_SPOTS.forEach(([x, y, z], idx) => turrets.push(buildTurret(x, y, z, idx)))
    for (let i = 0; i < 3; i++) drones.push(buildDrone(i))
  }

  function spawnBolt(originW, dirW, targetKind, dmg) {
    let b = bolts.find(q => !q.live)
    if (!b) {
      if (bolts.length >= 48) return
      const mesh = new T.Mesh(boltGeo, targetKind === 'player' ? boltMatRed : boltMatCyan)
      boltRoot.add(mesh)
      b = { mesh, pos: new V(), vel: new V(), live: false }
      bolts.push(b)
    }
    b.mesh.material = targetKind === 'player' ? boltMatRed : boltMatCyan
    b.live = true; b.age = 0; b.life = 2.6; b.dmg = dmg; b.targetKind = targetKind
    b.pos.copy(originW)
    b.vel.copy(dirW).normalize().multiplyScalar(82)
    b.mesh.visible = true
    b.mesh.position.copy(originW)
    b.mesh.lookAt(originW.x + dirW.x, originW.y + dirW.y, originW.z + dirW.z)
  }

  function reset() {
    initUnits()
    alertActive = false
    for (const r of robots) {
      r.alive = true; r.hp = r.maxHp; r.state = 'patrol'; r.wpIdx = 0; r.fireCD = 0.6 + r.id * 0.2
      r.root.visible = true
      r.root.position.set(r.station.pos[0], r.station.pos[1], r.station.pos[2])
    }
    for (const t of turrets) {
      t.alive = true; t.hp = t.maxHp; t.state = 'guard'; t.fireCD = 0.4 + t.id * 0.2
      t.group.visible = true
    }
    for (const d of drones) {
      d.alive = true; d.hp = d.maxHp; d.state = 'patrol'; d.fireCD = 0.7 + d.id * 0.2
      d.group.visible = true
    }
    for (const b of bolts) { b.live = false; b.mesh.visible = false }
  }

  function damage(pointW, radius, dmg = 35) {
    let hits = 0
    const wp = new V()
    for (const unit of [...robots, ...turrets, ...drones]) {
      if (!unit.alive) continue
      const obj = unit.root || unit.group
      obj.getWorldPosition(wp)
      wp.y += 1.0
      if (wp.distanceTo(pointW) <= radius + 1.8) {
        unit.hp -= dmg
        hits++
        if (unit.hp <= 0) {
          unit.alive = false
          obj.visible = false
          hooks.fx?.flash?.(wp, 0xff8a2a, 3.2, 0.22)
          hooks.sound?.impact?.(true)
        }
      }
    }
    return hits
  }

  function pickThreat(playerPos, missionUnits) {
    const carrierPos = carrier.root.position
    let best = null
    let bestDist = config.detectRadius

    // 1. Check hostile mission enemies approaching the Helicarrier
    if (Array.isArray(missionUnits)) {
      for (const u of missionUnits) {
        if (!u?.alive || u.team === 'ally' || !u.pos) continue
        const d = u.pos.distanceTo(carrierPos)
        if (d < bestDist) {
          bestDist = d
          best = { kind: 'enemy', unit: u, pos: u.pos.clone().add(new V(0, (u.height || 2) * 0.5, 0)), dist: d }
        }
      }
    }

    // 2. Check unauthorized player (Iron Man / Avenger) approaching restricted airspace
    if (!config.playerAuthorized && playerPos && !hooks.dead?.()) {
      const pd = playerPos.distanceTo(carrierPos)
      if (pd < bestDist) {
        bestDist = pd
        best = { kind: 'player', pos: playerPos.clone().add(new V(0, 1.1, 0)), dist: pd }
      }
    }

    return best
  }

  function update(dt, playerPos, missionUnits = null) {
    if (!robots.length) initUnits()
    if (carrier.wrecked || carrier.falling) {
      root.visible = false
      return
    }
    root.visible = true
    clock += dt

    const threat = pickThreat(playerPos, missionUnits)
    const wasAlert = alertActive
    alertActive = Boolean(threat)
    if (alertActive && !wasAlert && clock - lastAlertNotify > 10) {
      lastAlertNotify = clock
      if (threat.kind === 'player') {
        hooks.notify?.('SHIELD HELICARRIER  /  RESTRICTED AIRSPACE — DEFENSES ACTIVE', 3.2)
      } else {
        hooks.notify?.('SHIELD HELICARRIER  /  HOSTILES DETECTED — ENGAGING', 2.8)
      }
    }

    const originW = new V()
    const dirW = new V()

    // Update 6 Upper-Deck Defensive Robots
    for (const r of robots) {
      if (!r.alive) continue
      r.fireCD = max(0, r.fireCD - dt)
      if (threat) {
        r.root.getWorldPosition(originW); originW.y += 1.45
        const d = originW.distanceTo(threat.pos)
        r.state = d <= config.fireRadius ? 'attack' : 'track'
        // Rotate robot toward threat in carrier local space
        const localTgt = carrier.local(threat.pos)
        const desiredYaw = atan2(localTgt.x - r.root.position.x, localTgt.z - r.root.position.z)
        r.root.rotation.y = desiredYaw
        if (r.state === 'attack' && r.fireCD <= 0) {
          r.fireCD = 1.15
          dirW.subVectors(threat.pos, originW).normalize()
          spawnBolt(originW, dirW, threat.kind, 6)
          hooks.fx?.flash?.(originW, threat.kind === 'player' ? 0xff3b28 : 0x38d8ff, 1.2, 0.08)
        }
      } else {
        r.state = 'patrol'
        const wp = r.station.patrol[r.wpIdx]
        const dx = wp[0] - r.root.position.x, dz = wp[1] - r.root.position.z
        const dist = hypot(dx, dz)
        if (dist < 1.2) {
          r.wpIdx = (r.wpIdx + 1) % r.station.patrol.length
        } else {
          const step = min(dist, 3.6 * dt)
          r.root.position.x += (dx / dist) * step
          r.root.position.z += (dz / dist) * step
          r.root.rotation.y = atan2(dx, dz)
        }
      }
    }

    // Update 4 Automated Perimeter Turrets
    for (const t of turrets) {
      if (!t.alive) continue
      t.fireCD = max(0, t.fireCD - dt)
      if (threat) {
        t.group.getWorldPosition(originW); originW.y += 1.35
        const d = originW.distanceTo(threat.pos)
        t.state = d <= config.fireRadius ? 'attack' : 'aim'
        const localTgt = carrier.local(threat.pos)
        t.head.rotation.y = atan2(localTgt.x - t.group.position.x, localTgt.z - t.group.position.z) + Math.PI
        t.opticMat.color.setHex(0xff2820)
        if (t.state === 'attack' && t.fireCD <= 0) {
          t.fireCD = 0.85
          dirW.subVectors(threat.pos, originW).normalize()
          spawnBolt(originW, dirW, threat.kind, 7)
          hooks.fx?.flash?.(originW, 0xff4a24, 1.5, 0.09)
        }
      } else {
        t.state = 'guard'
        t.head.rotation.y = sin(clock * 0.6 + t.id) * 0.9
        t.opticMat.color.setHex(0x38d8ff)
      }
    }

    // Update 3 Orbiting Security Drones
    for (const d of drones) {
      if (!d.alive) continue
      d.fireCD = max(0, d.fireCD - dt)
      d.angle += dt * (threat ? 0.55 : 0.30)
      d.group.position.set(
        cos(d.angle) * d.orbitR,
        d.orbitY + sin(clock * 1.8 + d.id) * 2.2,
        sin(d.angle) * d.orbitR
      )
      d.group.rotation.y = -d.angle
      if (threat) {
        d.state = 'attack'
        d.ringMat.color.setHex(0xff3b28)
        d.group.getWorldPosition(originW)
        if (originW.distanceTo(threat.pos) <= config.fireRadius && d.fireCD <= 0) {
          d.fireCD = 1.05
          dirW.subVectors(threat.pos, originW).normalize()
          spawnBolt(originW, dirW, threat.kind, 5)
        }
      } else {
        d.state = 'patrol'
        d.ringMat.color.setHex(0x38d8ff)
      }
    }

    // Update active defense bolts & hit detection
    for (const b of bolts) {
      if (!b.live) continue
      b.age += dt
      b.pos.addScaledVector(b.vel, dt)
      b.mesh.position.copy(b.pos)
      if (b.age >= b.life) { b.live = false; b.mesh.visible = false; continue }

      if (b.targetKind === 'player' && playerPos && !hooks.dead?.()) {
        const chest = new V(playerPos.x, playerPos.y + 1.0, playerPos.z)
        if (b.pos.distanceTo(chest) < 1.65) {
          b.live = false; b.mesh.visible = false
          hooks.hurt?.(b.dmg, b.vel.clone().normalize())
          hooks.fx?.flash?.(chest, 0xff4422, 1.4, 0.08)
          continue
        }
      } else if (b.targetKind === 'enemy' && Array.isArray(missionUnits)) {
        for (const u of missionUnits) {
          if (!u?.alive || u.team === 'ally' || !u.pos) continue
          if (b.pos.distanceTo(u.pos) < (u.radius || 1.2) + 1.5) {
            b.live = false; b.mesh.visible = false
            hooks.hurtMissionUnit?.(u, b.dmg, { point: b.pos.clone(), source: 'shield' })
            hooks.fx?.flash?.(b.pos, 0x38d8ff, 1.4, 0.08)
            break
          }
        }
      }
    }
  }

  return {
    reset,
    update,
    damage,
    setPlayerAuthorized(v) { config.playerAuthorized = Boolean(v) },
    get playerAuthorized() { return config.playerAuthorized },
    get alertActive() { return alertActive },
    get stats() {
      return {
        robotsAlive: robots.filter(r => r.alive).length,
        turretsAlive: turrets.filter(t => t.alive).length,
        dronesAlive: drones.filter(d => d.alive).length,
        alertActive,
        playerAuthorized: config.playerAuthorized,
        states: robots.map(r => r.state)
      }
    }
  }
}
