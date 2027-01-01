import * as T from 'three'
import { cloneM15Asset, fitM15Model } from './assets15.js'
import { detectDeviceProfile } from '../device-tier.js'

const V = T.Vector3
const { sin, cos, atan2, hypot, min, max, abs, random } = Math
const clamp = (x, a, b) => max(a, min(x, b))
const wrap = a => atan2(sin(a), cos(a))

const isMob = () => {
  try { const p = detectDeviceProfile(); return !!(p.isMobile || p.tier === 'low') } catch { return false }
}

// Reusable scratch vectors (zero per-frame GC allocations)
const _vA = new V()
const _vB = new V()
const _vDir = new V()
const _hpGeo = new T.PlaneGeometry(1, 0.14)
const _hpBgMat = new T.MeshBasicMaterial({ color: 0x090c14, transparent: true, opacity: 0.72, side: T.DoubleSide, depthTest: false })
const _hpFillMat = new T.MeshBasicMaterial({ color: 0xff3f2e, side: T.DoubleSide, depthTest: false, toneMapped: false })
const _trailGeo = new T.ConeGeometry(0.45, 3.6, 6).rotateX(-Math.PI / 2)

function attachHpBar(u, g, yOffset, width = 3.2) {
  const bar = new T.Group()
  bar.position.y = yOffset
  const bg = new T.Mesh(_hpGeo, _hpBgMat)
  bg.scale.set(width, 1, 1)
  const fm = _hpFillMat.clone()
  fm.userData.clonedMats = true
  const fill = new T.Mesh(_hpGeo, fm)
  fill.scale.set(width - 0.08, 0.74, 1)
  fill.position.z = 0.02
  bar.add(bg, fill)
  bar.visible = false
  g.add(bar)
  u._hpBar = bar
  u._hpFill = fill
  u._hpW = width - 0.08
}

function updateHpBar(u, eye) {
  if (!u._hpBar) return
  if (!u.alive || u.hp >= u.maxHp) { u._hpBar.visible = false; return }
  u._hpBar.visible = true
  const pct = clamp(u.hp / u.maxHp, 0.01, 1)
  u._hpFill.scale.x = u._hpW * pct
  u._hpFill.position.x = -u._hpW * (1 - pct) * 0.5
  u._hpBar.lookAt(eye.x, eye.y, eye.z)
}

function flashUnit(u, dt) {
  if (!u.flash || u.flash <= 0 || !u._mats) return
  u.flash = max(0, u.flash - dt * 6)
  for (const m of u._mats) {
    if (m && 'emissive' in m) {
      if (u.flash > 0.02) {
        m.emissive.setHex(0xff8440)
        m.emissiveIntensity = u.flash * 0.9
      } else if (!u._baseEmissive) {
        m.emissiveIntensity = 0
      }
    }
  }
}

// ============================================================================
// 1. AERIAL ENEMIES (Scout Drone, Attack Drone, Kamikaze Drone, Fighter, Stealth)
// ============================================================================
const AIR_SPECS = {
  scoutDrone: {
    key: 'm15ReconDrone', name: 'Scout Drone', length: 4.8, radius: 2.6, height: 2.2,
    hp: 36, speed: 24, dmg: 7, range: 115, cool: [1.3, 2.0], color: 0x38e2ff, yaw: 0
  },
  attackDrone: {
    key: 'm15ReconDrone', name: 'Attack Drone', length: 6.2, radius: 3.1, height: 2.8,
    hp: 58, speed: 28, dmg: 10, range: 130, cool: [0.95, 1.5], color: 0xff9a2e, yaw: 0
  },
  kamikazeDrone: {
    key: 'm15KamikazeDrone', name: 'Kamikaze Drone', length: 4.2, radius: 2.4, height: 2.0,
    hp: 24, speed: 38, dmg: 22, range: 180, cool: [99, 99], color: 0xff2842, yaw: 0, kamikaze: true
  },
  fighter: {
    key: 'm15Fighter', name: 'Heavy Fighter', length: 16, radius: 6.2, height: 4.5,
    hp: 115, speed: 36, dmg: 14, range: 165, cool: [1.2, 1.8], color: 0xff5a22, yaw: 0
  },
  stealthFighter: {
    key: 'm15Stealth', name: 'Stealth Interceptor', length: 18, radius: 6.8, height: 4.8,
    hp: 145, speed: 42, dmg: 17, range: 185, cool: [1.0, 1.6], color: 0xff2b55, yaw: 0
  }
}

export function spawnAircraft(w, kind, x, y, z, opts = {}) {
  const sp = AIR_SPECS[kind] || AIR_SPECS.scoutDrone
  const g = new T.Group()
  g.name = `M15_Air_${kind}`
  g.position.set(x, y, z)

  const cloned = cloneM15Asset(sp.key, { cloneMaterials: true })
  const rotors = []
  let mats = []
  if (cloned) {
    const fitted = fitM15Model(cloned, { length: sp.length, centerY: true, yaw: sp.yaw })
    g.add(fitted.root)
    mats = fitted.mats
    for (const [n, obj] of Object.entries(fitted.nodes)) {
      if (/^rotor_/i.test(n) && !/_mesh$/i.test(n)) rotors.push(obj)
    }
  } else {
    const m = new T.MeshStandardMaterial({ color: sp.color, metalness: 0.7, roughness: 0.35 })
    m.userData.clonedMats = true
    const body = new T.Mesh(new T.ConeGeometry(sp.radius * 0.45, sp.length, 6).rotateX(Math.PI / 2), m)
    g.add(body)
    mats.push(m)
  }

  // Engine exhaust glow cone
  const trailMat = new T.MeshBasicMaterial({
    color: sp.color, transparent: true, opacity: sp.kamikaze ? 0.75 : 0.5,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false
  })
  trailMat.userData.clonedMats = true
  const trail = new T.Mesh(_trailGeo, trailMat)
  trail.scale.setScalar(sp.kamikaze ? 0.6 : 1.0)
  trail.position.set(0, 0, -sp.length * 0.48)
  g.add(trail)

  w.root.add(g)

  const u = {
    id: w.nextId++,
    type: 'drone',
    airKind: kind,
    name: sp.name,
    team: 'enemy',
    flying: true,
    targetable: true,
    alive: true,
    blocks: true,
    hp: opts.hp ?? sp.hp,
    maxHp: opts.hp ?? sp.hp,
    radius: sp.radius,
    height: sp.height,
    pos: new V(x, y, z),
    vel: new V(0, 0, 0),
    group: g,
    _mats: mats,
    flash: 0,
    blastMul: 1.0,
    phase: random() * Math.PI * 2,
    orbitR: opts.orbitR ?? (sp.kamikaze ? 4 : 42 + random() * 38),
    orbitDir: random() < 0.5 ? 1 : -1,
    fireCD: 0.9 + random() * 1.1,
    carrierTarget: !!opts.carrierTarget,
    carrierCenter: opts.carrierCenter || new V(w.origin.x, (opts.baseAlt ?? 220) + 28, w.origin.z),
    onDeath: () => {
      w.explode(u.pos.clone(), sp.kamikaze ? 12 : 9, sp.kamikaze ? 18 : 0, { source: 'enemy_air', player: sp.kamikaze ? 14 : 0 })
      g.visible = false
      opts.onDefeat?.(u)
    }
  }
  attachHpBar(u, g, sp.height * 0.8 + 1.2, clamp(sp.length * 0.45, 2.8, 7.5))
  w.units.push(u)

  u.update = dt => {
    if (!u.alive) return
    flashUnit(u, dt)
    updateHpBar(u, w.player)
    for (const r of rotors) r.rotation.y += dt * 28

    // Kamikaze pulse warning
    if (sp.kamikaze) {
      trailMat.opacity = 0.55 + 0.4 * sin(w.time * 16 + u.phase)
    }

    const toPlayerDist = u.pos.distanceTo(w.player)
    // Decide target: chase Tony directly if close or kamikaze; else strafe Helicarrier
    if (sp.kamikaze) {
      _vA.set(w.player.x, w.player.y + 1.2, w.player.z)
      _vDir.subVectors(_vA, u.pos)
      const d = _vDir.length()
      if (d < 4.8) {
        // Kamikaze detonation!
        u.hp = 0
        w.hurtUnit(u, 999, { exactDamage: true })
        return
      }
      _vDir.multiplyScalar(1 / max(d, 0.01))
      u.vel.lerp(_vDir.multiplyScalar(sp.speed), clamp(dt * 3.2, 0, 1))
      u.pos.addScaledVector(u.vel, dt)
    } else if (u.carrierTarget && toPlayerDist > 110) {
      // Orbit & strafe the Helicarrier deck
      u.phase += dt * u.orbitDir * (sp.speed / max(u.orbitR, 25))
      const tx = u.carrierCenter.x + cos(u.phase) * u.orbitR
      const tz = u.carrierCenter.z + sin(u.phase) * (u.orbitR * 1.45)
      const ty = u.carrierCenter.y + 18 + sin(w.time * 1.2 + u.phase) * 12
      _vDir.set(tx - u.pos.x, ty - u.pos.y, tz - u.pos.z)
      const d = _vDir.length()
      if (d > 0.1) _vDir.multiplyScalar(sp.speed / d)
      u.vel.lerp(_vDir, clamp(dt * 2.4, 0, 1))
      u.pos.addScaledVector(u.vel, dt)
    } else {
      // Pursue & flank Iron Man
      u.phase += dt * u.orbitDir * 0.9
      const tx = w.player.x + cos(u.phase) * u.orbitR
      const tz = w.player.z + sin(u.phase) * u.orbitR
      const ty = max(u.carrierCenter.y - 45, w.player.y + 8 + sin(w.time * 1.4 + u.phase) * 8)
      _vDir.set(tx - u.pos.x, ty - u.pos.y, tz - u.pos.z)
      const d = _vDir.length()
      if (d > 0.1) _vDir.multiplyScalar(sp.speed / d)
      u.vel.lerp(_vDir, clamp(dt * 2.6, 0, 1))
      u.pos.addScaledVector(u.vel, dt)
    }

    // Orientation + banking turn
    g.position.copy(u.pos)
    if (u.vel.lengthSq() > 0.25) {
      _vB.copy(u.pos).add(u.vel)
      g.lookAt(_vB)
      g.rotateZ(clamp(u.orbitDir * 0.28, -0.45, 0.45))
    }

    // Smoke cue when critically damaged
    if (u.hp < u.maxHp * 0.35 && random() < dt * 4 && w.dust) {
      w.dust(u.pos)
    }

    // Ranged firing
    if (!sp.kamikaze) {
      u.fireCD -= dt
      if (u.fireCD <= 0 && toPlayerDist < sp.range) {
        u.fireCD = sp.cool[0] + random() * (sp.cool[1] - sp.cool[0])
        _vA.set(w.player.x, w.player.y + 1.0, w.player.z)
        _vDir.subVectors(_vA, u.pos).normalize()
        w.fireBolt(u.pos.clone(), _vDir.clone(), {
          speed: kind === 'stealthFighter' ? 112 : 92,
          dmg: sp.dmg,
          color: sp.color,
          owner: u,
          team: 'enemy',
          life: 2.2
        })
      }
    }
  }
  return u
}

// ============================================================================
// 2. GROUND BATTLE ROBOTS (Tracked Mech & Combat Guard)
// ============================================================================
export function spawnGroundRobot(w, kind, x, y, z, opts = {}) {
  const isHeavy = kind === 'combatGuard'
  const height = isHeavy ? 6.8 : 4.2
  const g = new T.Group()
  g.name = `M15_Robot_${kind}`
  g.position.set(x, y, z)

  const cloned = cloneM15Asset(isHeavy ? 'm15CombatMech' : 'm15TrackedMech', { cloneMaterials: true })
  let torso = null, armL = null, armR = null, mats = []
  if (cloned) {
    const fitted = fitM15Model(cloned, { height })
    g.add(fitted.root)
    mats = fitted.mats
    torso = fitted.nodes['Torso'] || fitted.nodes['body'] || null
    armL = fitted.nodes['Arm_L'] || null
    armR = fitted.nodes['Arm_R'] || null
  } else {
    const m = new T.MeshStandardMaterial({ color: 0x3b4a54, metalness: 0.75, roughness: 0.35 })
    m.userData.clonedMats = true
    g.add(new T.Mesh(new T.BoxGeometry(height * 0.5, height, height * 0.5), m).translateY(height * 0.5))
    mats.push(m)
  }

  w.root.add(g)
  const hp = opts.hp ?? (isHeavy ? 140 : 78)
  const u = {
    id: w.nextId++,
    type: 'soldier',
    name: isHeavy ? 'Breach Combat Mech' : 'Battle Robot',
    team: 'enemy',
    targetable: true,
    alive: true,
    blocks: true,
    hp, maxHp: hp,
    radius: isHeavy ? 2.5 : 1.75,
    height,
    pos: new V(x, y, z),
    group: g,
    _mats: mats,
    flash: 0,
    blastMul: 1,
    fireCD: 0.8 + random() * 0.9,
    patrolOrigin: new V(x, y, z),
    walkPhase: random() * Math.PI * 2,
    onDeath: () => {
      w.explode(u.pos.clone().add(new V(0, height * 0.5, 0)), 7, 0, { source: 'robot', player: 0 })
      g.visible = false
      opts.onDefeat?.(u)
    }
  }
  attachHpBar(u, g, height + 1.4, isHeavy ? 4.4 : 3.2)
  w.units.push(u)

  u.update = dt => {
    if (!u.alive) return
    flashUnit(u, dt)
    updateHpBar(u, w.player)
    const deckY = opts.carrier ? opts.carrier.deckY : w.groundAt(u.pos.x, u.pos.z)
    u.pos.y = deckY

    const dx = w.player.x - u.pos.x
    const dz = w.player.z - u.pos.z
    const dist = hypot(dx, dz)
    const targetYaw = atan2(dx, dz)

    if (dist > 14 && dist < 130) {
      const spd = isHeavy ? 5.2 : 7.0
      u.pos.x += (dx / max(dist, 0.01)) * spd * dt
      u.pos.z += (dz / max(dist, 0.01)) * spd * dt
      // Keep on deck bounds
      u.pos.x = clamp(u.pos.x, w.origin.x - 32, w.origin.x + 32)
      u.pos.z = clamp(u.pos.z, w.origin.z - 140, w.origin.z + 100)
      u.walkPhase += dt * 4.5
    } else if (dist >= 130) {
      // Gentle patrol near spawn
      u.walkPhase += dt * 1.4
      u.pos.x = u.patrolOrigin.x + sin(u.walkPhase * 0.5) * 6
    }

    g.position.copy(u.pos)
    g.rotation.y = targetYaw
    if (torso) torso.rotation.y = sin(w.time * 1.2 + u.walkPhase) * 0.08
    if (armL) armL.rotation.x = sin(u.walkPhase) * 0.22
    if (armR) armR.rotation.x = -sin(u.walkPhase) * 0.22

    u.fireCD -= dt
    if (u.fireCD <= 0 && dist < 120) {
      u.fireCD = (isHeavy ? 1.1 : 1.45) + random() * 0.65
      _vA.set(u.pos.x, u.pos.y + height * 0.7, u.pos.z)
      _vB.set(w.player.x, w.player.y + 1.1, w.player.z)
      _vDir.subVectors(_vB, _vA).normalize()
      w.fireBolt(_vA.clone(), _vDir.clone(), {
        speed: isHeavy ? 78 : 66,
        dmg: isHeavy ? 12 : 8,
        color: isHeavy ? 0xff4622 : 0x45e8ff,
        owner: u,
        team: 'enemy',
        life: 2.2
      })
    }
  }
  return u
}

// ============================================================================
// 3. DEFENSE TURRETS (sci-fi-turret.glb & sentry-turret-v1-lod0.glb)
// ============================================================================
export function spawnTurret15(w, kind, x, y, z, opts = {}) {
  const isSentry = kind === 'sentry'
  const height = isSentry ? 3.8 : 4.6
  const g = new T.Group()
  g.name = `M15_Turret_${kind}`
  g.position.set(x, y, z)

  const cloned = cloneM15Asset(isSentry ? 'm15Sentry' : 'm15Turret', { cloneMaterials: true })
  let yawNode = null, pitchNode = null, mats = []
  if (cloned) {
    const fitted = fitM15Model(cloned, { height })
    g.add(fitted.root)
    mats = fitted.mats
    yawNode = fitted.nodes['yaw'] || fitted.nodes['sci-fi-turret_dome'] || null
    pitchNode = fitted.nodes['pitch'] || null
  }
  w.root.add(g)

  const hp = opts.hp ?? 90
  const u = {
    id: w.nextId++,
    type: 'turret',
    name: isSentry ? 'Sentry Defense Turret' : 'Sabotage Defense Turret',
    team: 'enemy',
    targetable: true,
    alive: true,
    blocks: true,
    hp, maxHp: hp,
    radius: 2.2,
    height,
    pos: new V(x, y, z),
    group: g,
    _mats: mats,
    flash: 0,
    blastMul: 1,
    fireCD: 0.7 + random() * 0.8,
    onDeath: () => {
      w.explode(u.pos.clone().add(new V(0, height * 0.5, 0)), 8, 0, { source: 'turret', player: 0 })
      g.visible = false
      opts.onDefeat?.(u)
    }
  }
  attachHpBar(u, g, height + 1.2, 3.2)
  w.units.push(u)

  u.update = dt => {
    if (!u.alive) return
    flashUnit(u, dt)
    updateHpBar(u, w.player)
    if (opts.localOffset && opts.carrier) {
      opts.carrier.localToWorld(opts.localOffset.x, opts.localOffset.y, opts.localOffset.z, u.pos)
      g.position.copy(u.pos)
    }
    const d = u.pos.distanceTo(w.player)
    if (d < 155) {
      const targetYaw = atan2(w.player.x - u.pos.x, w.player.z - u.pos.z)
      if (yawNode) yawNode.rotation.y = targetYaw
      if (pitchNode) {
        const dy = (w.player.y + 1.0) - (u.pos.y + height * 0.7)
        pitchNode.rotation.x = clamp(-atan2(dy, hypot(w.player.x - u.pos.x, w.player.z - u.pos.z)), -0.6, 0.5)
      }
      u.fireCD -= dt
      if (u.fireCD <= 0) {
        u.fireCD = 1.05 + random() * 0.65
        _vA.set(u.pos.x, u.pos.y + height * 0.75, u.pos.z)
        _vB.set(w.player.x, w.player.y + 1.0, w.player.z)
        _vDir.subVectors(_vB, _vA).normalize()
        w.fireBolt(_vA.clone(), _vDir.clone(), {
          speed: 86, dmg: 9, color: isSentry ? 0xff4622 : 0x3ee4ff,
          owner: u, team: 'enemy', life: 2.0
        })
      }
    }
  }
  return u
}

// ============================================================================
// 4. ENEMY DROPSHIP (scifi-dropship-v1-lod0.glb — animated ramp, legs, engines!)
// ============================================================================
export function spawnDropship(w, carrier, opts = {}) {
  const landLocal = opts.landLocal || new V(0, carrier.deckOffsetY, -34)
  const startWorld = carrier.localToWorld(landLocal.x + 120, landLocal.y + 110, landLocal.z - 160)

  const g = new T.Group()
  g.name = 'M15_EnemyDropship'
  g.position.copy(startWorld)

  const cloned = cloneM15Asset('m15Dropship', { cloneMaterials: true })
  let ramp = null, engines = [], legs = [], mats = []
  if (cloned) {
    const fitted = fitM15Model(cloned, { length: 34, yaw: Math.PI })
    g.add(fitted.root)
    mats = fitted.mats
    ramp = fitted.nodes['ramp'] || null
    for (const [n, obj] of Object.entries(fitted.nodes)) {
      if (/^engine_(FL|FR|RL|RR)$/i.test(n)) engines.push(obj)
      if (/^leg_(FL|FR|RL|RR)$/i.test(n)) legs.push(obj)
    }
  } else {
    const m = new T.MeshStandardMaterial({ color: 0x383f4a, metalness: 0.78, roughness: 0.35 })
    m.userData.clonedMats = true
    g.add(new T.Mesh(new T.BoxGeometry(16, 8, 30), m).translateY(4))
    mats.push(m)
  }

  // Dropship engine exhaust cones
  const exMat = new T.MeshBasicMaterial({
    color: 0xff7a2e, transparent: true, opacity: 0.55,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false
  })
  exMat.userData.clonedMats = true
  const exGeo = new T.ConeGeometry(2.2, 9, 8)
  const exhausts = []
  for (const [ex, ez] of [[-9, -8], [9, -8], [-9, 8], [9, 8]]) {
    const c = new T.Mesh(exGeo, exMat)
    c.rotation.x = Math.PI
    c.position.set(ex, 0.2, ez)
    g.add(c)
    exhausts.push(c)
  }

  w.root.add(g)

  const hp = opts.hp ?? 320
  let phase = 'approach' // approach -> landed -> rampOpen -> deployed
  let rampT = 0
  let deployT = 0
  let deployedCount = 0
  const maxDeploy = opts.deployCount ?? 4
  const landWorld = new V()

  const u = {
    id: w.nextId++,
    type: 'gunship',
    name: opts.name || 'Enemy Deployment Dropship',
    team: 'enemy',
    targetable: true,
    alive: true,
    blocks: true,
    hp, maxHp: hp,
    radius: 12,
    height: 9,
    pos: startWorld.clone(),
    group: g,
    _mats: mats,
    flash: 0,
    blastMul: 1,
    fireCD: 2.2,
    onDeath: () => {
      w.explode(u.pos.clone().add(new V(0, 4, 0)), 18, 0, { source: 'dropship', player: 0 })
      g.visible = false
      opts.onDefeat?.(u)
    }
  }
  attachHpBar(u, g, 12.5, 11)
  w.units.push(u)

  u.update = dt => {
    if (!u.alive) return
    flashUnit(u, dt)
    updateHpBar(u, w.player)
    carrier.localToWorld(landLocal.x, landLocal.y, landLocal.z, landWorld)

    if (phase === 'approach') {
      _vDir.subVectors(landWorld, u.pos)
      const dist = _vDir.length()
      const spd = clamp(dist * 0.9, 18, 62)
      if (dist < 1.2) {
        u.pos.copy(landWorld)
        phase = 'rampOpen'
      } else {
        u.pos.addScaledVector(_vDir.normalize(), spd * dt)
      }
      g.position.copy(u.pos)
      g.rotation.y = atan2(landWorld.x - u.pos.x, landWorld.z - u.pos.z)
      for (const e of engines) e.rotation.x = clamp(dist * 0.015, 0, 0.55)
      for (const l of legs) l.rotation.x = 0
      exMat.opacity = 0.45 + 0.25 * sin(w.time * 18)
    } else {
      u.pos.copy(landWorld)
      g.position.copy(u.pos)
      g.rotation.y = 0
      exMat.opacity = 0.14
      for (const e of engines) e.rotation.x *= Math.exp(-3 * dt)

      if (phase === 'rampOpen' || phase === 'deployed') {
        rampT = min(1, rampT + dt * 0.9)
        if (ramp) ramp.rotation.x = rampT * 1.12
        deployT -= dt
        if (deployT <= 0 && deployedCount < maxDeploy) {
          deployT = 1.15
          deployedCount++
          const side = (deployedCount % 2 === 0 ? -1 : 1) * 4.5
          opts.onDeployUnit?.(deployedCount, u.pos.x + side, u.pos.y, u.pos.z + 18)
          if (deployedCount >= maxDeploy) {
            phase = 'deployed'
            opts.onDeployComplete?.(u)
          }
        }
      }
    }

    // Defensive cannon fire once landed/approaching
    u.fireCD -= dt
    if (u.fireCD <= 0 && u.pos.distanceTo(w.player) < 160) {
      u.fireCD = 2.0 + random() * 0.9
      _vA.set(u.pos.x, u.pos.y + 4.5, u.pos.z)
      _vB.set(w.player.x, w.player.y + 1.0, w.player.z)
      _vDir.subVectors(_vB, _vA).normalize()
      w.fireBolt(_vA.clone(), _vDir.clone(), {
        speed: 82, dmg: 12, color: 0xff6220, owner: u, team: 'enemy', life: 2.4
      })
    }
  }
  return u
}

// ============================================================================
// 5. SABOTAGE DEVICE (mounted on each of the 3 Propulsion Turbines)
// ============================================================================
export function spawnSabotageDevice(w, carrier, turbineIdx, opts = {}) {
  const turb = carrier.turbines[turbineIdx]
  if (!turb) return null
  const g = new T.Group()
  g.name = `M15_SabotageDevice_${turbineIdx}`

  const baseMat = new T.MeshStandardMaterial({ color: 0x2a2f3a, metalness: 0.8, roughness: 0.3 })
  const coreMat = new T.MeshBasicMaterial({ color: 0xff3b28, toneMapped: false })
  const ringMat = new T.MeshBasicMaterial({ color: 0xffa629, side: T.DoubleSide, transparent: true, opacity: 0.85, toneMapped: false })
  baseMat.userData.clonedMats = true
  coreMat.userData.clonedMats = true
  ringMat.userData.clonedMats = true

  const body = new T.Mesh(new T.CylinderGeometry(2.6, 3.2, 5.2, 8), baseMat)
  const core = new T.Mesh(new T.OctahedronGeometry(2.1, 0), coreMat)
  core.position.y = 4.2
  const ring = new T.Mesh(new T.RingGeometry(4.4, 5.4, 24).rotateX(Math.PI / 2), ringMat)
  ring.position.y = 2.6
  g.add(body, core, ring)
  w.root.add(g)

  const localOff = new V(turb.localPos.x, turb.localPos.y + 8.5, turb.localPos.z)
  const worldPos = carrier.localToWorld(localOff.x, localOff.y, localOff.z)
  g.position.copy(worldPos)

  const u = {
    id: w.nextId++,
    type: 'reactor',
    name: `Sabotage Device (${turb.label})`,
    team: 'enemy',
    targetable: true,
    alive: true,
    blocks: true,
    hp: opts.hp ?? 140,
    maxHp: opts.hp ?? 140,
    radius: 5.5,
    height: 8.5,
    pos: worldPos.clone(),
    group: g,
    _mats: [baseMat],
    flash: 0,
    blastMul: 1.2,
    onDeath: () => {
      w.explode(u.pos.clone().add(new V(0, 3, 0)), 14, 0, { source: 'sabotage', player: 0 })
      g.visible = false
      carrier.setEngineCompromised(turbineIdx, false)
      opts.onDestroyed?.(turbineIdx, u)
    }
  }
  attachHpBar(u, g, 9.2, 6.2)
  w.units.push(u)

  u.update = dt => {
    if (!u.alive) return
    flashUnit(u, dt)
    updateHpBar(u, w.player)
    carrier.localToWorld(localOff.x, localOff.y, localOff.z, u.pos)
    g.position.copy(u.pos)
    core.rotation.y += dt * 2.8
    ring.scale.setScalar(1 + 0.16 * sin(w.time * 5 + turbineIdx))
    coreMat.color.setHex(sin(w.time * 9 + turbineIdx) > 0 ? 0xff2828 : 0xff9b28)
  }
  return u
}

// ============================================================================
// 6. MAIN BOSS — OVERLORD MK-X (m15CombatMech scaled massively, 4 Phases + Weak Point!)
// ============================================================================
export function spawnOverlordBoss(w, carrier, opts = {}) {
  const height = 18.5
  const spawnWorld = carrier.localToWorld(0, carrier.deckOffsetY, -46)

  const g = new T.Group()
  g.name = 'M15_Boss_OVERLORD'
  g.position.copy(spawnWorld)

  const cloned = cloneM15Asset('m15CombatMech', { cloneMaterials: true })
  let hipL = null, hipR = null, kneeL = null, kneeR = null, bodyNode = null, mats = []
  if (cloned) {
    const fitted = fitM15Model(cloned, { height })
    g.add(fitted.root)
    mats = fitted.mats
    hipL = fitted.nodes['hip_L'] || null
    hipR = fitted.nodes['hip_R'] || null
    kneeL = fitted.nodes['knee_L'] || null
    kneeR = fitted.nodes['knee_R'] || null
    bodyNode = fitted.nodes['body'] || null
  } else {
    const m = new T.MeshStandardMaterial({ color: 0x383d46, metalness: 0.85, roughness: 0.3 })
    m.userData.clonedMats = true
    g.add(new T.Mesh(new T.BoxGeometry(8, height, 6), m).translateY(height * 0.5))
    mats.push(m)
  }

  // Exposed Central Reactor Core Weak Point (covered by armor shutters until Phase 3!)
  const reactorMat = new T.MeshBasicMaterial({ color: 0x3ee4ff, toneMapped: false })
  reactorMat.userData.clonedMats = true
  const reactorCore = new T.Mesh(new T.SphereGeometry(2.1, 14, 12), reactorMat)
  reactorCore.position.set(0, height * 0.62, 3.6)
  const shutterMat = new T.MeshStandardMaterial({ color: 0x262c36, metalness: 0.86, roughness: 0.25 })
  shutterMat.userData.clonedMats = true
  const shutterL = new T.Mesh(new T.BoxGeometry(2.5, 4.6, 0.9), shutterMat)
  shutterL.position.set(-1.3, height * 0.62, 4.8)
  const shutterR = new T.Mesh(new T.BoxGeometry(2.5, 4.6, 0.9), shutterMat)
  shutterR.position.set(1.3, height * 0.62, 4.8)
  const shoulderGlowMat = new T.MeshBasicMaterial({ color: 0xff5a22, toneMapped: false })
  shoulderGlowMat.userData.clonedMats = true
  const podL = new T.Mesh(new T.CylinderGeometry(1.1, 1.3, 2.2, 8).rotateX(Math.PI / 2), shoulderGlowMat)
  podL.position.set(-5.2, height * 0.84, 1.4)
  const podR = podL.clone(); podR.position.x = 5.2
  g.add(reactorCore, shutterL, shutterR, podL, podR)

  w.root.add(g)

  const maxHp = opts.hp ?? 900
  const u = {
    id: w.nextId++,
    type: 'battlesuit',
    boss: true,
    name: 'OVERLORD MK-X',
    team: 'enemy',
    targetable: true,
    alive: true,
    blocks: true,
    hp: maxHp,
    maxHp,
    phase: 1,
    act: 'range',
    reactorExposed: false,
    radius: 6.4,
    height,
    pos: spawnWorld.clone(),
    group: g,
    _mats: mats,
    flash: 0,
    blastMul: 1.0,
    cannonCD: 1.3,
    missileCD: 4.0,
    droneCD: 6.5,
    stridePhase: 0,
    armor: info => {
      // Phase 3 & 4: hitting the exposed reactor core deals bonus weak-point damage!
      if (u.reactorExposed && info?.point) {
        const coreWorld = _vA.set(0, height * 0.62, 3.6).applyMatrix4(g.matrixWorld)
        if (info.point.distanceTo(coreWorld) < 5.5) return 1.55
      }
      return u.reactorExposed ? 1.05 : 0.85
    },
    hint: () => {
      if (u.phase === 4) return 'OVERLOAD  /  Destroy the exposed central reactor!'
      if (u.phase === 3) return 'REACTOR EXPOSED  /  Target the glowing chest core!'
      if (u.phase === 2) return 'Phase 2  /  Dodge missiles & clear escort drones'
      return 'Phase 1  /  Avoid heavy cannon & shoulder missiles'
    },
    bossLabel: () => u.phase === 4 ? 'OVERLORD MK-X  ·  CRITICAL OVERLOAD' : `OVERLORD MK-X  ·  PHASE ${u.phase}`,
    onDeath: () => {
      // Optimized cinematic multi-stage explosion (lightweight, capped particles)
      const c = u.pos.clone().add(new V(0, height * 0.55, 0))
      w.explode(c, 24, 0, { source: 'boss', player: 0 })
      w.later(0.28, () => w.explode(c.clone().add(new V(-5, 3, 2)), 16, 0, { source: 'boss', player: 0 }))
      w.later(0.55, () => w.explode(c.clone().add(new V(5, -2, -3)), 18, 0, { source: 'boss', player: 0 }))
      g.visible = false
      opts.onDefeat?.(u)
    }
  }
  w.boss = u
  w.units.push(u)

  u.update = dt => {
    if (!u.alive) return
    flashUnit(u, dt)

    // Keep grounded on flight deck
    u.pos.y = carrier.deckY

    // Phase transitions by HP ratio
    const ratio = u.hp / u.maxHp
    const nextPhase = ratio <= 0.25 ? 4 : ratio <= 0.5 ? 3 : ratio <= 0.75 ? 2 : 1
    if (nextPhase > u.phase) {
      u.phase = nextPhase
      u.reactorExposed = u.phase >= 3
      opts.onPhaseChange?.(u.phase, u)
    }

    // Animate armor shutters opening when reactor is exposed
    const openTarget = u.reactorExposed ? 3.2 : 0
    shutterL.position.x += (-1.3 - openTarget - shutterL.position.x) * min(1, dt * 3.5)
    shutterR.position.x += (1.3 + openTarget - shutterR.position.x) * min(1, dt * 3.5)
    if (u.phase === 4) {
      reactorMat.color.setHex(sin(w.time * 16) > 0 ? 0xff2828 : 0xfff0b0)
      reactorCore.scale.setScalar(1.15 + 0.18 * sin(w.time * 14))
    } else if (u.phase === 3) {
      reactorMat.color.setHex(0xff9b28)
      reactorCore.scale.setScalar(1.0 + 0.12 * sin(w.time * 8))
    } else {
      reactorMat.color.setHex(0x3ee4ff)
    }

    // Track Iron Man & stride along the deck
    const dx = w.player.x - u.pos.x
    const dz = w.player.z - u.pos.z
    const dist = hypot(dx, dz)
    g.rotation.y = atan2(dx, dz)
    if (dist > 28 && dist < 190) {
      const spd = u.phase === 4 ? 7.8 : 5.4
      u.pos.x += (dx / max(dist, 0.01)) * spd * dt
      u.pos.z += (dz / max(dist, 0.01)) * spd * dt
      u.pos.x = clamp(u.pos.x, w.origin.x - 28, w.origin.x + 28)
      u.pos.z = clamp(u.pos.z, w.origin.z - 125, w.origin.z + 75)
      u.stridePhase += dt * (u.phase === 4 ? 4.4 : 3.0)
    }
    g.position.copy(u.pos)

    // Articulated leg stride using actual GLB hip/knee nodes
    if (hipL) hipL.rotation.x = sin(u.stridePhase) * 0.28
    if (hipR) hipR.rotation.x = -sin(u.stridePhase) * 0.28
    if (kneeL) kneeL.rotation.x = max(0, -sin(u.stridePhase)) * 0.35
    if (kneeR) kneeR.rotation.x = max(0, sin(u.stridePhase)) * 0.35
    if (bodyNode) bodyNode.rotation.z = sin(u.stridePhase) * 0.04

    // Attack 1: Arm cannon ranged volley
    u.cannonCD -= dt
    if (u.cannonCD <= 0 && dist < 210) {
      u.cannonCD = u.phase === 4 ? 0.85 : u.phase >= 2 ? 1.2 : 1.55
      _vA.set(u.pos.x, u.pos.y + height * 0.65, u.pos.z)
      _vB.set(w.player.x, w.player.y + 1.2, w.player.z)
      _vDir.subVectors(_vB, _vA).normalize()
      w.fireBolt(_vA.clone(), _vDir.clone(), {
        speed: u.phase === 4 ? 105 : 88,
        dmg: u.phase === 4 ? 16 : 12,
        color: u.phase >= 3 ? 0xff3b28 : 0xff7b28,
        owner: u, team: 'enemy', life: 2.5
      })
    }

    // Attack 2: Shoulder-mounted missile barrage
    u.missileCD -= dt
    if (u.missileCD <= 0 && dist < 230) {
      u.missileCD = u.phase === 4 ? 3.2 : 4.8
      shoulderGlowMat.color.setHex(0xffffff)
      w.later(0.25, () => { shoulderGlowMat.color.setHex(0xff5a22) })
      for (const side of [-5.2, 5.2]) {
        const origin = new V(side, height * 0.84, 1.4).applyMatrix4(g.matrixWorld)
        _vB.set(w.player.x, w.player.y + 1.2, w.player.z)
        _vDir.subVectors(_vB, origin).normalize()
        w.fireBolt(origin, _vDir.clone(), {
          speed: 74, dmg: 16, shell: true, color: 0xff461a,
          blast: { r: 9.5, dmg: 16, player: 14 },
          owner: u, team: 'enemy', life: 3.2
        })
      }
    }

    // Attack 3: Deploy combat drones (Phase 2 & Phase 4)
    if (u.phase === 2 || u.phase === 4) {
      u.droneCD -= dt
      if (u.droneCD <= 0) {
        u.droneCD = u.phase === 4 ? 7.5 : 10.0
        const aliveDrones = w.units.filter(x => x.alive && x.type === 'drone').length
        if (aliveDrones < (isMob() ? 4 : 6)) {
          opts.onSpawnDrones?.(u.pos.clone())
        }
      }
    }
  }
  return u
}
