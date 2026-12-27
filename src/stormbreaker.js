import * as T from 'three'
import { getStormbreakerTemplate, registerMirrorSkip } from './mark85.js'
import {
  COMBAT_CONFIG,
  applyStormbreakerAttack,
  findFrontEnemyTarget
} from './combat-balance.js'

const V = T.Vector3
const UP = new V(0, 1, 0)

// All 10 required Stormbreaker weapon states:
export const STORMBREAKER_STATES = Object.freeze([
  'stored',          // 1. Stored securely on Iron Man's back
  'drawing',         // 2. Drawing weapon from back into right hand
  'holding',         // 3. Holding weapon in right hand
  'preparing',       // 4. Preparing throw attack (wind-up & lightning charge)
  'throwing',        // 5. Throwing weapon forward
  'flight',          // 6. Weapon spinning in flight
  'hitting',         // 7. Hitting target with thunder & electric impact
  'returning',       // 8. Returning boomerang flight to Iron Man
  'storing',         // 9. Storing weapon back onto dorsal clasp
  'heavy_lightning'  // 10. Thor-style close-range Heavy Lightning Strike (CAPS LOCK)
])

const STATE_DURATIONS = {
  drawing: 0.16,
  holding: 0.045,
  preparing: 0.115,
  throwing: 0.095,
  hitting: 0.065,
  storing: 0.18,
  heavy_lightning: 0.74
}

export function createStormbreaker(scene, {
  hero,
  fx,
  sound,
  aimTrace,
  breakAt,
  debris,
  incidents,
  getMissions,
  getDeckFight,
  getInvasion,
  getPilotPos,
  getPilotVel,
  getPilotForward,
  getCameraPos,
  setPilotHeading,
  enableFlight,
  targetLock,
  nudgePilot,
  kick,
  notify
}) {
  const root = new T.Group()
  root.name = 'FlyingStormbreaker'
  root.visible = false
  scene.add(root)

  const spinGroup = new T.Group()
  root.add(spinGroup)

  let modelMounted = false
  function ensureModel() {
    if (modelMounted) return
    const tpl = getStormbreakerTemplate()
    if (!tpl) return
    const mesh = tpl.clone(true)
    mesh.scale.setScalar(0.92)
    // Align sharp curved axe blade (+X) with forward (-Z) spin plane; disable shadow cast on glowing flying axe!
    mesh.rotation.y = Math.PI / 2
    mesh.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false } })
    spinGroup.add(mesh)
    registerMirrorSkip(mesh, scene)
    modelMounted = true
  }

  // Electric blue Thor aura + dynamic point light around the flying axe.
  const coreGlow = new T.Mesh(
    new T.SphereGeometry(0.40, 12, 8),
    new T.MeshBasicMaterial({
      color: 0x5be4ff,
      transparent: true,
      opacity: 0.52,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  )
  coreGlow.scale.set(0.9, 1.35, 0.9)
  root.add(coreGlow)

  // NOTE: Do NOT attach a T.PointLight to `root` (which toggles visible=false -> true on first TAB throw).
  // Adding a PointLight to the scene for the first time changes NUM_POINT_LIGHTS (0 -> 1) and forces Three.js
  // to synchronously recompile all 300+ city shaders (~9s freeze on desktop/mobile!). Use pooled fx.flash + coreGlow instead.

  // Glowing Weapon Trail Ribbon (renders crisp sweeping cyan-white motion arc for both Flight & Heavy Cleave!).
  const RIBBON_NODES = 14
  const ribbonVerts = new Float32Array(RIBBON_NODES * 2 * 3)
  const ribbonIndices = []
  for (let i = 0; i < RIBBON_NODES - 1; i++) {
    const a = i * 2, b = a + 1, c = a + 2, d = a + 3
    ribbonIndices.push(a, b, c, b, d, c)
  }
  const ribbonGeo = new T.BufferGeometry()
  ribbonGeo.setAttribute('position', new T.BufferAttribute(ribbonVerts, 3).setUsage(T.DynamicDrawUsage))
  ribbonGeo.setIndex(ribbonIndices)
  const ribbonMat = new T.MeshBasicMaterial({
    color: 0x5ce8ff,
    transparent: true,
    opacity: 0.42,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  })
  const ribbon = new T.Mesh(ribbonGeo, ribbonMat)
  ribbon.name = 'StormbreakerTrailRibbon'
  ribbon.frustumCulled = false
  ribbon.visible = false
  scene.add(ribbon)
  if (scene.userData?.mirrorSkip) scene.userData.mirrorSkip.push(ribbon)

  // Jagged 3D lightning bolts: halo arcs around the axe + electric tail trail + sky strike bolts.
  const MAX_SEGS = 128
  const boltPos = new Float32Array(MAX_SEGS * 2 * 3)
  const boltGeo = new T.BufferGeometry()
  boltGeo.setAttribute('position', new T.BufferAttribute(boltPos, 3).setUsage(T.DynamicDrawUsage))
  const boltMat = new T.LineBasicMaterial({
    color: 0x8ef3ff,
    transparent: true,
    opacity: 0.96,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  })
  const bolts = new T.LineSegments(boltGeo, boltMat)
  bolts.name = 'StormbreakerLightning'
  bolts.frustumCulled = false
  bolts.visible = false
  scene.add(bolts)

  // Secondary white-hot inner lightning core for crisp Thor crackle.
  const CORE_SEGS = 64
  const corePos = new Float32Array(CORE_SEGS * 2 * 3)
  const coreGeo = new T.BufferGeometry()
  coreGeo.setAttribute('position', new T.BufferAttribute(corePos, 3).setUsage(T.DynamicDrawUsage))
  const coreMat = new T.LineBasicMaterial({
    color: 0xf4feff,
    transparent: true,
    opacity: 0.94,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  })
  const coreBolts = new T.LineSegments(coreGeo, coreMat)
  coreBolts.name = 'StormbreakerCoreLightning'
  coreBolts.frustumCulled = false
  coreBolts.visible = false
  scene.add(coreBolts)

  const pos = new V()
  const dir = new V(0, 0, -1)
  const queuedOrigin = new V()
  const queuedAimDir = new V(0, 0, -1)
  const queuedTarget = new V()
  let hasQueuedTarget = false

  const heavyForward = new V(0, 0, -1)
  const heavyChargeDir = new V(0, 0, -1)
  const heavyTargetPos = new V()
  const heavyStrikePoint = new V()
  let heavyLockedTarget = null
  let heavyReticleHit = null
  let heavyGroundTarget = false
  let heavySubPhase = 'slam' // 'approach' | 'jump' | 'slam'
  let heavyChargeAge = 0
  let heavyChargeLimit = 0.24
  let heavyJumpAge = 0
  let heavyJumpStartY = 0
  let heavySwingAge = 0
  let strikeDelivered = false

  const nextPos = new V()
  const handPos = new V()
  const bladePos = new V()
  const toHand = new V()
  const tmpA = new V()
  const tmpB = new V()
  const tmpC = new V()
  const tmpSide = new V()

  const trail = Array.from({ length: RIBBON_NODES }, () => ({ a: new V(), b: new V() }))
  let trailCount = 0

  const bursts = []
  const stateHistory = ['stored']

  let state = 'stored'
  let intent = 'throw' // 'throw' | 'heavy_lightning'
  let stateAge = 0
  let flightAge = 0
  let travelled = 0
  let throwCooldown = 0
  let heavyCooldown = 0
  let pierceCount = 0
  let postHitAction = 'returning' // 'flight' | 'returning'
  let flashTimer = 0
  let segCursor = 0
  let coreCursor = 0
  let attackId = 0
  let activeHitSet = new Set()

  function enterState(next) {
    if (state !== next) {
      state = next
      stateAge = 0
      stateHistory.push(next)
      if (stateHistory.length > 32) stateHistory.shift()
    }
    syncAttachment()
  }

  // Enforce strict single-weapon visibility invariant across Back, Hand, and Flying meshes:
  // Never duplicated, never missing, never conflicting!
  function syncAttachment() {
    const dur = STATE_DURATIONS[state] || 1
    const phase = Math.min(1, stateAge / dur)
    let attachment = 'back'
    let flyingVis = false

    if (state === 'stored') {
      attachment = 'back'
    } else if (state === 'drawing') {
      attachment = phase < 0.52 ? 'back' : 'hand'
    } else if (state === 'holding' || state === 'preparing' || state === 'heavy_lightning') {
      attachment = 'hand'
    } else if (state === 'throwing') {
      if (phase < 0.45) {
        attachment = 'hand'
      } else {
        attachment = 'none'
        flyingVis = true
      }
    } else if (state === 'flight' || state === 'hitting' || state === 'returning') {
      attachment = 'none'
      flyingVis = true
    } else if (state === 'storing') {
      attachment = phase < 0.56 ? 'hand' : 'back'
    }

    root.visible = flyingVis
    const poseDesc = state === 'stored'
      ? null
      : (state === 'heavy_lightning'
        ? {
            state: 'heavy_lightning',
            phase: heavySubPhase === 'approach'
              ? Math.min(0.26, 0.10 + (heavyChargeAge / Math.max(0.15, heavyChargeLimit)) * 0.16)
              : heavySubPhase === 'jump'
                ? 0.24 + Math.min(1, heavyJumpAge / Math.max(0.15, COMBAT_CONFIG.stormbreaker.heavyLightning.jumpDuration || 0.36)) * 0.30
                : Math.min(1, 0.54 + (heavySwingAge / Math.max(0.12, STATE_DURATIONS.heavy_lightning * 0.62)) * 0.46)
          }
        : { state, phase })
    hero.mark85?.setStormbreakerState?.(attachment, poseDesc)
  }

  function pushTrailPair(edgeA, edgeB) {
    const slot = trail.pop()
    slot.a.copy(edgeA)
    slot.b.copy(edgeB)
    trail.unshift(slot)
    trailCount = Math.min(RIBBON_NODES, trailCount + 1)
  }

  function updateRibbonGeometry() {
    if (trailCount < 2) {
      ribbon.visible = false
      return
    }
    for (let i = 0; i < RIBBON_NODES; i++) {
      const node = trail[Math.min(i, trailCount - 1)]
      const base = i * 6
      ribbonVerts[base] = node.a.x
      ribbonVerts[base + 1] = node.a.y
      ribbonVerts[base + 2] = node.a.z
      ribbonVerts[base + 3] = node.b.x
      ribbonVerts[base + 4] = node.b.y
      ribbonVerts[base + 5] = node.b.z
    }
    ribbonGeo.setDrawRange(0, (trailCount - 1) * 6)
    ribbonGeo.attributes.position.needsUpdate = true
    ribbon.visible = true
  }

  function pushSeg(ax, ay, az, bx, by, bz, white = false) {
    if (segCursor < MAX_SEGS) {
      const i = segCursor++ * 6
      boltPos[i] = ax; boltPos[i + 1] = ay; boltPos[i + 2] = az
      boltPos[i + 3] = bx; boltPos[i + 4] = by; boltPos[i + 5] = bz
    }
    if (white && coreCursor < CORE_SEGS) {
      const j = coreCursor++ * 6
      corePos[j] = ax; corePos[j + 1] = ay; corePos[j + 2] = az
      corePos[j + 3] = bx; corePos[j + 4] = by; corePos[j + 5] = bz
    }
  }

  function addJaggedBolt(a, b, steps, jitter, white = false) {
    let px = a.x, py = a.y, pz = a.z
    for (let s = 1; s <= steps; s++) {
      const f = s / steps
      const fade = s < steps ? 1 : 0
      const nx = a.x + (b.x - a.x) * f + (Math.random() - 0.5) * jitter * fade
      const ny = a.y + (b.y - a.y) * f + (Math.random() - 0.5) * jitter * fade
      const nz = a.z + (b.z - a.z) * f + (Math.random() - 0.5) * jitter * fade
      pushSeg(px, py, pz, nx, ny, nz, white)
      px = nx; py = ny; pz = nz
    }
  }

  function spawnLightningBurst(center, skyStrike = false, intensity = 1) {
    bursts.push({
      center: center.clone(),
      life: skyStrike ? 0.34 : 0.17,
      max: skyStrike ? 0.34 : 0.17,
      skyStrike,
      intensity
    })
    if (bursts.length > 4) bursts.shift()
  }

  function combatSystems() {
    return {
      missions: getMissions?.() || null,
      incidents: incidents || null,
      deckFight: getDeckFight?.() || null,
      invasion: getInvasion?.() || null
    }
  }

  function emitImpactFX(point, normal, direction, heavy = false, stormMeta = null) {
    const n = normal || UP
    const radius = heavy ? 11.5 : 8.2
    fx.wave(point, radius)
    fx.flash(point, 0x62e8ff, heavy ? 13.5 : 8.5, heavy ? 0.28 : 0.20)
    fx.flash(point, 0xf0feff, heavy ? 6.8 : 4.0, heavy ? 0.15 : 0.11)
    fx.hit(point, n, heavy ? 1.65 : 1.05)
    spawnLightningBurst(point, heavy, heavy ? 1.45 : 1.0)
    // Apply universal Stormbreaker structural damage using the exact existing configured percentage
    // (15% for throw, 25% for heavy lightning slam), deduplicated per attackId via hitSet.
    const meta = stormMeta || {
      pct: heavy
        ? (COMBAT_CONFIG.stormbreaker.heavyLightning.normalDamagePct ?? 0.25)
        : (COMBAT_CONFIG.stormbreaker.throw.normalDamagePct ?? 0.15),
      hitSet: activeHitSet,
      directHit: null
    }
    if (breakAt(point, heavy ? 9.5 : 6.8, direction, false, 'stormbreaker_env', meta)) {
      debris?.hit(point, n, heavy ? 1.45 : 1.0, heavy)
    }
    if (sound.thunder) sound.thunder(heavy)
    else sound.impact(heavy)
    kick?.(heavy ? 0.22 : 0.095, heavy ? 0.56 : 0.22)
  }

  function launchProjectileFromHand() {
    ensureModel()
    const start = hero.mark85?.handWorldPos ? hero.mark85.handWorldPos(pos) : pos.copy(queuedOrigin)
    if (hasQueuedTarget) {
      dir.copy(queuedTarget).sub(start)
      if (dir.lengthSq() < 1.0) dir.copy(queuedAimDir)
      else dir.normalize()
    } else {
      dir.copy(queuedAimDir).normalize()
    }

    pos.addScaledVector(dir, 0.58)
    root.position.copy(pos)
    root.lookAt(tmpA.copy(pos).add(dir))
    spinGroup.rotation.set(0, 0, 0)

    flightAge = 0
    travelled = 0
    pierceCount = 0
    flashTimer = 0
    trailCount = 0
    tmpSide.crossVectors(dir, UP)
    if (tmpSide.lengthSq() < 0.01) tmpSide.set(1, 0, 0)
    else tmpSide.normalize()
    pushTrailPair(
      tmpA.copy(pos).addScaledVector(tmpSide, -0.34),
      tmpB.copy(pos).addScaledVector(tmpSide, 0.34)
    )

    fx.flash(pos, 0x64e8ff, 5.6, 0.16)
    fx.flash(pos, 0xf0feff, 2.8, 0.09)
    spawnLightningBurst(pos, false, 0.85)
    if (sound.thunder) sound.thunder(false)
    else sound.impact(false, 'salvo')
    kick?.(0.085, 0.22)
  }

  // TAB Key (or mobile Storm button): Throw Stormbreaker from back, or recall early mid-flight!
  function triggerThrow(origin, aimDir, targetPoint = null) {
    ensureModel()
    if (state === 'flight') {
      enterState('returning')
      sound.combat('charge')
      fx.flash(pos, 0x6ae8ff, 5.2, 0.14)
      spawnLightningBurst(pos, false, 0.8)
      notify?.('Stormbreaker returning', 0.9)
      return true
    }
    // Block simultaneous attacks while drawing, preparing, throwing, hitting, returning, storing, or heavy striking.
    if (state !== 'stored' || throwCooldown > 0) return false

    intent = 'throw'
    attackId++
    activeHitSet = new Set()
    queuedOrigin.copy(origin)
    queuedAimDir.copy(aimDir).normalize()
    if (targetPoint) {
      queuedTarget.copy(targetPoint)
      hasQueuedTarget = true
    } else {
      hasQueuedTarget = false
    }
    trailCount = 0
    sound.combat('charge')
    enterState('drawing')
    return true
  }

  function resolveHeavyTargetPoint(lock, out) {
    if (!lock?.unit) return false
    if (lock.isAlive && !lock.isAlive()) return false
    if (lock.getPoint) {
      lock.getPoint(out)
      return true
    }
    const u = lock.unit
    const alive = u.alive !== undefined ? u.alive : (u.hp > 0 && u.state !== 'escape')
    if (!alive) return false
    const p = u.pos || u.p
    if (!p) return false
    if (u.maxHp && (u.height || 0) > 12 && lock.point) {
      out.set(p.x, T.MathUtils.clamp(lock.point.y, p.y + 1, p.y + u.height - 1), p.z)
      return true
    }
    out.set(p.x, p.y + (u.height || u.h || 1.5) * 0.52, p.z)
    return true
  }

  // CAPS LOCK Key (or mobile Bolt button): Long-Range Thor-Style Two-Handed Jump Hammer Slam!
  function triggerHeavy(pilotPos, pilotForward, aimAxis = null) {
    ensureModel()
    // Prevent overlapping with an active throw or another strike.
    if (state !== 'stored' || heavyCooldown > 0) return false

    intent = 'heavy_lightning'
    attackId++
    activeHitSet = new Set()
    strikeDelivered = false
    trailCount = 0
    heavyChargeAge = 0
    heavyJumpAge = 0
    heavySwingAge = 0
    heavyGroundTarget = false

    heavyForward.copy(pilotForward || aimAxis || dir)
    heavyForward.y = 0
    if (heavyForward.lengthSq() < 0.01) heavyForward.set(0, 0, -1)
    else heavyForward.normalize()

    const cfg = COMBAT_CONFIG.stormbreaker.heavyLightning
    const maxRange = cfg.range || 240
    const searchOrigin = tmpA.copy(pilotPos).addScaledVector(UP, 1.05)
    const rayOrigin = getCameraPos ? getCameraPos() : searchOrigin
    const rayDir = (aimAxis || heavyForward).clone().normalize()

    // Priority 1: Explicitly locked enemy (targetLock) up to 240 m
    const explicit = targetLock?.getSelected?.() || null
    let lock = null
    if (explicit && explicit.unit && explicit.point.distanceTo(searchOrigin) <= maxRange) {
      lock = {
        unit: explicit.unit,
        point: explicit.point.clone(),
        getPoint: explicit.getPoint,
        isAlive: explicit.isAlive
      }
    }

    // Priority 2: Enemy directly under the player's reticle raycast or front cone (up to 240 m)
    const minStart = Math.max(0.25, rayOrigin.distanceTo(searchOrigin) + 0.55)
    const castStart = tmpC.copy(rayOrigin).addScaledVector(rayDir, minStart)
    const reticleHit = (!lock && aimTrace && maxRange > minStart) ? aimTrace(castStart, rayDir, maxRange - minStart, 0.45, true) : null
    if (!lock && reticleHit && (reticleHit.unit || reticleHit.enemy)) {
      const u = reticleHit.unit || reticleHit.enemy
      lock = { unit: u, point: reticleHit.point.clone() }
    }
    if (!lock) {
      lock = findFrontEnemyTarget({
        origin: searchOrigin,
        forward: rayDir,
        maxRange,
        coneCos: cfg.frontConeCos,
        ...combatSystems()
      })
    }

    heavyLockedTarget = lock
    heavyReticleHit = (!lock && reticleHit && reticleHit.point) ? reticleHit : null
    if (lock) {
      heavyTargetPos.copy(lock.point)
      heavyStrikePoint.copy(lock.point)
    } else if (reticleHit && reticleHit.point) {
      // Priority 3: Exact ground / building / rooftop / ship / Helicarrier surface under reticle (up to 240 m!)
      heavyGroundTarget = true
      heavyTargetPos.copy(reticleHit.point)
      heavyStrikePoint.copy(reticleHit.point)
    } else {
      // Sensible forward hammer jump-slam if aiming into open sky
      heavyGroundTarget = true
      heavyTargetPos.copy(pilotPos).addScaledVector(heavyForward, 14)
      heavyStrikePoint.copy(heavyTargetPos)
    }

    tmpB.subVectors(heavyTargetPos, searchOrigin)
    const dist = tmpB.length()
    if (dist > 0.2) heavyChargeDir.copy(tmpB).divideScalar(dist)
    else heavyChargeDir.copy(heavyForward)
    const flat = Math.hypot(heavyChargeDir.x, heavyChargeDir.z)
    if (flat > 0.05) heavyForward.set(heavyChargeDir.x / flat, 0, heavyChargeDir.z / flat)

    // Distance-adapted approach: short (<18m) -> direct physical jump-slam; medium/long (18..240m) -> aerial dash -> jump -> slam!
    heavyJumpStartY = pilotPos.y
    enableFlight?.()
    if (dist > 18) {
      heavySubPhase = 'approach'
      heavyChargeLimit = Math.max(0.35, Math.min(cfg.maxChargeSeconds || 2.9, (dist / (cfg.chargeSpeed || 92)) + 0.5))
    } else {
      heavySubPhase = 'jump'
      heavyJumpAge = 0
    }

    // Rotate Iron Man toward destination immediately on initiation
    if (setPilotHeading) {
      const ny = Math.atan2(-heavyChargeDir.x, -heavyChargeDir.z)
      const np = Math.asin(T.MathUtils.clamp(heavyChargeDir.y, -0.78, 0.78))
      setPilotHeading(ny, np, 0.7)
    }

    fx.flash(searchOrigin, 0x62ecff, 6.0, 0.18)
    sound.combat('charge')
    enterState('drawing')
    return true
  }

  function deliverHeavyLightningStrike() {
    if (strikeDelivered) return
    strikeDelivered = true

    const cfg = COMBAT_CONFIG.stormbreaker.heavyLightning
    const pPos = getPilotPos ? getPilotPos() : queuedOrigin
    const pFwd = getPilotForward ? getPilotForward() : heavyForward
    if (pFwd && pFwd.lengthSq() > 0.01) {
      heavyForward.set(pFwd.x, 0, pFwd.z)
      if (heavyForward.lengthSq() > 0.01) heavyForward.normalize()
    }

    // Re-evaluate front enemy at strike apex using full 3D strike direction so airborne targets
    // (Leviathan Capital Cruisers, Fighters, Dragons, tall Relays) above/below Iron Man never miss!
    const eyeOrigin = tmpA.copy(pPos).addScaledVector(UP, 1.05)
    const strikeDir = heavyChargeDir.lengthSq() > 0.01 ? heavyChargeDir : heavyForward
    const liveLock = findFrontEnemyTarget({
      origin: eyeOrigin,
      forward: strikeDir,
      maxRange: cfg.range,
      coneCos: cfg.frontConeCos,
      ...combatSystems()
    })
    const lockedUnit = liveLock?.unit || (heavyLockedTarget?.unit && resolveHeavyTargetPoint(heavyLockedTarget, heavyTargetPos) ? heavyLockedTarget.unit : null)
    let strikeHit = heavyReticleHit
    if (liveLock) {
      heavyStrikePoint.copy(liveLock.point)
      strikeHit = null
    } else if (lockedUnit) {
      heavyStrikePoint.copy(heavyTargetPos)
      strikeHit = null
    } else if (heavyGroundTarget && heavyReticleHit?.point) {
      // Preserve the exact 3D building / flat / rooftop / Helicarrier impact point targeted by the player!
      heavyStrikePoint.copy(heavyTargetPos)
    } else {
      const directProbe = aimTrace ? aimTrace(eyeOrigin, strikeDir, 24, 0.35, true) : null
      const downProbe = (!directProbe && aimTrace) ? aimTrace(eyeOrigin, tmpB.set(0, -1, 0), 22, 0.45, true) : null
      const chosen = directProbe || downProbe
      if (chosen) {
        heavyStrikePoint.copy(chosen.point)
        strikeHit = chosen
      } else {
        heavyStrikePoint.copy(pPos).addScaledVector(heavyForward, 4.8).addScaledVector(UP, 0.4)
      }
    }

    const res = applyStormbreakerAttack({
      attackKind: 'heavy_lightning',
      point: heavyStrikePoint,
      radius: cfg.blastRadius,
      origin: eyeOrigin,
      forward: strikeDir,
      coneCos: cfg.frontConeCos,
      hitSet: activeHitSet,
      directHit: lockedUnit ? { unit: lockedUnit, enemy: lockedUnit } : null,
      ...combatSystems()
    })

    // Connect sky bolt through raised Stormbreaker blade straight into the impact point
    // PLUS 6 radial ground-level blue-white electrical discharges around the slam zone!
    const bladeW = hero.mark85?.bladeWorldPos ? hero.mark85.bladeWorldPos(bladePos) : eyeOrigin
    tmpC.set(bladeW.x + (Math.random() - 0.5) * 2.4, bladeW.y + 44, bladeW.z + (Math.random() - 0.5) * 2.4)
    addJaggedBolt(tmpC, bladeW, 9, 1.9, true)
    addJaggedBolt(bladeW, heavyStrikePoint, 6, 0.95, true)
    for (let f = 0; f < 6; f++) {
      const ang = (f / 6) * Math.PI * 2 + Math.random() * 0.4
      const rad = 5.5 + Math.random() * 5.0
      tmpB.set(heavyStrikePoint.x + Math.cos(ang) * rad, heavyStrikePoint.y + 0.35, heavyStrikePoint.z + Math.sin(ang) * rad)
      addJaggedBolt(heavyStrikePoint, tmpB, 4, 0.75, f % 2 === 0)
    }

    const heavyPct = COMBAT_CONFIG.stormbreaker.heavyLightning.normalDamagePct ?? 0.25
    emitImpactFX(heavyStrikePoint, strikeHit?.normal || UP, heavyForward, true, {
      pct: heavyPct,
      hitSet: activeHitSet,
      directHit: strikeHit
    })
    if (res.hits > 0) {
      notify?.(res.bossHit ? 'Thunder Strike  /  Boss hit!' : 'Thunder Strike!', 1.05)
    }
  }

  function beginStoringFromCatch() {
    trailCount = 0
    ribbon.visible = false
    const hp = hero.mark85?.handWorldPos ? hero.mark85.handWorldPos(handPos) : handPos.copy(pos)
    fx.flash(hp, 0x66eaff, 4.8, 0.14)
    fx.flash(hp, 0xf2feff, 2.4, 0.08)
    spawnLightningBurst(hp, false, 0.7)
    sound.combat('absorb')
    kick?.(0.055, 0.14)
    throwCooldown = COMBAT_CONFIG.stormbreaker.throw.cooldown
    enterState('storing')
  }

  function update(dt) {
    if (throwCooldown > 0) throwCooldown = Math.max(0, throwCooldown - dt)
    if (heavyCooldown > 0) heavyCooldown = Math.max(0, heavyCooldown - dt)

    segCursor = 0
    coreCursor = 0

    if (state !== 'stored') {
      ensureModel()
      stateAge += dt

      if (state === 'drawing') {
        syncAttachment()
        if (stateAge >= STATE_DURATIONS.drawing) {
          enterState('holding')
        }
      } else if (state === 'holding') {
        syncAttachment()
        if (stateAge >= STATE_DURATIONS.holding) {
          if (intent === 'heavy_lightning') {
            sound.combat('sweep')
            enterState('heavy_lightning')
          } else {
            enterState('preparing')
          }
        }
      } else if (state === 'preparing') {
        syncAttachment()
        const bladeW = hero.mark85?.bladeWorldPos ? hero.mark85.bladeWorldPos(bladePos) : null
        if (bladeW) {
          tmpA.set(bladeW.x + (Math.random() - 0.5) * 0.9, bladeW.y + 0.6, bladeW.z + (Math.random() - 0.5) * 0.9)
          addJaggedBolt(bladeW, tmpA, 3, 0.32, true)
        }
        if (stateAge >= STATE_DURATIONS.preparing) {
          sound.combat('throw')
          enterState('throwing')
        }
      } else if (state === 'throwing') {
        const wasFlying = root.visible
        syncAttachment()
        if (!wasFlying && root.visible) {
          launchProjectileFromHand()
        }
        if (stateAge >= STATE_DURATIONS.throwing) {
          if (!root.visible) launchProjectileFromHand()
          enterState('flight')
        }
      } else if (state === 'flight') {
        const cfg = COMBAT_CONFIG.stormbreaker.throw
        flightAge += dt
        flashTimer -= dt
        const stepDist = cfg.speed * dt
        const sweptR = cfg.sweptRadius || 0.65
        const hit = aimTrace ? aimTrace(pos, dir, stepDist + sweptR, sweptR, true) : null

        if (hit) {
          pos.copy(hit.point)
          const res = applyStormbreakerAttack({
            attackKind: 'throw',
            point: pos,
            radius: cfg.hitRadius,
            origin: queuedOrigin,
            forward: dir,
            coneCos: -1,
            hitSet: activeHitSet,
            directHit: hit,
            ...combatSystems()
          })
          const hitEnemy = !!(hit.enemy || hit.unit || res.hits > 0)
          pierceCount += Math.max(1, res.hits)
          const throwPct = COMBAT_CONFIG.stormbreaker.throw.normalDamagePct ?? 0.15
          emitImpactFX(pos, hit.normal, dir, res.bossHit, {
            pct: throwPct,
            hitSet: activeHitSet,
            directHit: hit
          })
          // Return immediately after hitting a solid building/object, boss, or reaching max pierces.
          if (!hitEnemy || res.bossHit || pierceCount >= cfg.maxPierce) {
            postHitAction = 'returning'
          } else {
            postHitAction = 'flight'
            pos.addScaledVector(dir, 1.35)
            travelled += (hit.distance || 0) + 1.35
          }
          enterState('hitting')
        } else {
          // Swept multi-sample check along the frame's travel segment so fast throws (148 m/s) never tunnel through enemies!
          const subSteps = Math.max(1, Math.ceil(stepDist / 3.8))
          let sweptHit = null
          for (let s = 1; s <= subSteps; s++) {
            tmpC.copy(pos).addScaledVector(dir, (stepDist * s) / subSteps)
            const res = applyStormbreakerAttack({
              attackKind: 'throw',
              point: tmpC,
              radius: cfg.hitRadius,
              origin: queuedOrigin,
              forward: dir,
              coneCos: -1,
              hitSet: activeHitSet,
              directHit: null,
              ...combatSystems()
            })
            if (res.hits > 0) {
              pos.copy(tmpC)
              travelled += (stepDist * s) / subSteps
              sweptHit = res
              break
            }
          }
          if (sweptHit) {
            pierceCount += sweptHit.hits
            emitImpactFX(pos, UP, dir, sweptHit.bossHit)
            postHitAction = (sweptHit.bossHit || pierceCount >= cfg.maxPierce) ? 'returning' : 'flight'
            enterState('hitting')
          } else {
            pos.addScaledVector(dir, stepDist)
            travelled += stepDist
            if (travelled >= cfg.maxRange || flightAge >= cfg.maxFlightSeconds) {
              sound.combat('charge')
              enterState('returning')
            }
          }
        }
      } else if (state === 'hitting') {
        syncAttachment()
        flightAge += dt
        if (stateAge >= STATE_DURATIONS.hitting) {
          enterState(postHitAction)
        }
      } else if (state === 'returning') {
        const cfg = COMBAT_CONFIG.stormbreaker.throw
        flightAge += dt
        flashTimer -= dt
        const target = hero.mark85?.handWorldPos
          ? hero.mark85.handWorldPos(handPos)
          : hero.palms[1].getWorldPosition(handPos)
        toHand.subVectors(target, pos)
        const dist = toHand.length()
        const speed = Math.min(cfg.returnSpeedMax || 255, (cfg.returnSpeedBase || 165) + stateAge * 72)
        const stepDist = speed * dt

        // Guaranteed catch & failsafe timeout so Stormbreaker never floats or gets stuck!
        if (dist <= Math.max(3.4, stepDist * 1.18) || stateAge >= (cfg.maxReturnSeconds || 2.6)) {
          pos.copy(target)
          beginStoringFromCatch()
        } else {
          dir.copy(toHand).divideScalar(dist)
          nextPos.copy(pos).addScaledVector(dir, stepDist)
          const res = applyStormbreakerAttack({
            attackKind: 'throw',
            point: nextPos,
            radius: COMBAT_CONFIG.stormbreaker.throw.hitRadius,
            origin: target,
            forward: dir,
            coneCos: -1,
            hitSet: activeHitSet,
            directHit: null,
            ...combatSystems()
          })
          if (res.hits > 0) {
            fx.flash(nextPos, 0x62e8ff, 6.2, 0.14)
            fx.wave(nextPos, 7.2)
            spawnLightningBurst(nextPos, false, 0.9)
            if (sound.thunder) sound.thunder(false)
            else sound.combat('hit')
          }
          pos.copy(nextPos)
        }
      } else if (state === 'heavy_lightning') {
        const cfg = COMBAT_CONFIG.stormbreaker.heavyLightning
        const pPos = getPilotPos?.()
        const pVel = getPilotVel?.()
        const bladeW = hero.mark85?.bladeWorldPos ? hero.mark85.bladeWorldPos(bladePos) : null
        const handW = hero.mark85?.handWorldPos ? hero.mark85.handWorldPos(handPos) : null

        // Live target tracking for moving enemies throughout approach & jump
        if (heavyLockedTarget?.unit) {
          if (resolveHeavyTargetPoint(heavyLockedTarget, heavyTargetPos)) {
            heavyStrikePoint.copy(heavyTargetPos)
          } else {
            heavyLockedTarget = null
          }
        }

        if (heavySubPhase === 'approach') {
          heavyChargeAge += dt
          const maxSpd = cfg.chargeSpeed || 92
          let enterJump = false

          if (pPos) {
            const eyeO = tmpC.copy(pPos).addScaledVector(UP, 1.05)
            tmpA.subVectors(heavyTargetPos, eyeO)
            const dist = tmpA.length()
            const targetRad = heavyLockedTarget?.unit?.radius || 0
            if (dist <= Math.max(15.5, targetRad + 10)) {
              enterJump = true
            } else {
              tmpA.divideScalar(dist)
              // Maintain slight altitude clearance during long-range flight dash
              if (dist > 22 && pPos.y < heavyTargetPos.y + 5.5) tmpA.y = Math.max(tmpA.y, 0.16)
              heavyChargeDir.lerp(tmpA.normalize(), Math.min(1, dt * 13)).normalize()
              const flat = Math.hypot(heavyChargeDir.x, heavyChargeDir.z)
              if (flat > 0.05) heavyForward.set(heavyChargeDir.x / flat, 0, heavyChargeDir.z / flat)

              const accel = T.MathUtils.smoothstep(heavyChargeAge, 0, 0.16)
              const spd = maxSpd * (0.45 + 0.55 * accel)
              if (pVel) pVel.copy(heavyChargeDir).multiplyScalar(spd)
              else nudgePilot?.(heavyChargeDir, spd * dt)

              // Arc cleanly over solid buildings/obstacles during long-range approach
              const obs = aimTrace ? aimTrace(eyeO, heavyChargeDir, spd * dt + 2.4, 0.45, true) : null
              if (obs && !obs.unit && !obs.enemy && !obs.moving) {
                heavyChargeDir.y = Math.max(heavyChargeDir.y, 0.48)
                heavyChargeDir.normalize()
                if (pVel) pVel.copy(heavyChargeDir).multiplyScalar(spd * 0.88)
              }

              if (setPilotHeading) {
                const ny = Math.atan2(-heavyChargeDir.x, -heavyChargeDir.z)
                const np = Math.asin(T.MathUtils.clamp(heavyChargeDir.y, -0.78, 0.78))
                setPilotHeading(ny, np, Math.min(1, dt * 14))
              }
            }
          }
          if (heavyChargeAge >= heavyChargeLimit) enterJump = true

          if (bladeW && handW) {
            pushTrailPair(handW, bladeW)
            updateRibbonGeometry()
            for (let k = 0; k < 2; k++) {
              tmpB.set(bladeW.x + (Math.random() - 0.5) * 2.0, bladeW.y + (Math.random() - 0.5) * 2.0, bladeW.z + (Math.random() - 0.5) * 2.0)
              addJaggedBolt(bladeW, tmpB, 3, 0.45, k === 0)
            }
          }

          if (enterJump) {
            heavySubPhase = 'jump'
            heavyJumpAge = 0
            heavyJumpStartY = pPos ? pPos.y : 0
            sound.trick('dash')
          }
          syncAttachment()
        } else if (heavySubPhase === 'jump') {
          // PHYSICAL UPWARD THOR JUMP: Iron Man leaps upward (+8.5m) while closing horizontally & raising Stormbreaker overhead with BOTH hands!
          heavyJumpAge += dt
          const jumpDur = cfg.jumpDuration || 0.36
          const jumpT = Math.min(1, heavyJumpAge / jumpDur)
          const jumpH = cfg.jumpHeight || 8.5

          if (pPos) {
            const dx = heavyTargetPos.x - pPos.x
            const dz = heavyTargetPos.z - pPos.z
            const hDist = Math.hypot(dx, dz)
            const stopDist = cfg.stopDistance || 3.2
            const wantVx = hDist > stopDist ? (dx / hDist) * Math.min(44, (hDist - stopDist * 0.6) / Math.max(0.12, jumpDur - heavyJumpAge + 0.12)) : 0
            const wantVz = hDist > stopDist ? (dz / hDist) * Math.min(44, (hDist - stopDist * 0.6) / Math.max(0.12, jumpDur - heavyJumpAge + 0.12)) : 0
            // Parabolic upward leap velocity (strong upward lift then apex hang ready for slam!)
            const wantVy = (1 - jumpT * 1.15) * (jumpH * 3.1)
            if (pVel) pVel.set(wantVx, wantVy, wantVz)
            if (hDist > 0.2) {
              heavyForward.set(dx / hDist, 0, dz / hDist)
              if (setPilotHeading) {
                setPilotHeading(Math.atan2(-heavyForward.x, -heavyForward.z), -0.18, Math.min(1, dt * 14))
              }
            }
          }

          if (bladeW && handW) {
            tmpA.set(bladeW.x + (Math.random() - 0.5) * 2.0, bladeW.y + 10.5, bladeW.z + (Math.random() - 0.5) * 2.0)
            addJaggedBolt(tmpA, bladeW, 5, 0.9, true)
            pushTrailPair(handW, bladeW)
            updateRibbonGeometry()
          }

          if (heavyJumpAge >= jumpDur) {
            heavySubPhase = 'slam'
            heavySwingAge = 0
            sound.combat('sweep')
          }
          syncAttachment()
        } else {
          // OVERHEAD TWO-HANDED HAMMER SLAM: drives forcefully down into target -> impact -> multi-bolt lightning discharge -> recovery!
          heavySwingAge += dt
          const slamDur = STATE_DURATIONS.heavy_lightning * 0.68
          const phase = Math.min(1, heavySwingAge / slamDur)

          if (pPos && pVel) {
            if (!strikeDelivered) {
              tmpA.subVectors(heavyTargetPos, pPos)
              const dist = tmpA.length()
              const targetRad = heavyLockedTarget?.unit?.radius || 0
              if (dist <= Math.max((cfg.stopDistance || 3.2) + 0.8, targetRad + 5.5) || phase >= 0.36) {
                pVel.multiplyScalar(0.15)
                deliverHeavyLightningStrike()
              } else {
                const spd = cfg.slamSpeed || 54
                pVel.copy(tmpA).divideScalar(dist).multiplyScalar(spd)
              }
            } else {
              pVel.multiplyScalar(Math.exp(-dt * 14))
            }
          } else if (!strikeDelivered && phase >= 0.34) {
            deliverHeavyLightningStrike()
          }

          syncAttachment()

          if (bladeW && handW) {
            if (phase <= 0.72) {
              pushTrailPair(handW, bladeW)
              updateRibbonGeometry()
            }
            for (let k = 0; k < 3; k++) {
              tmpB.set(bladeW.x + (Math.random() - 0.5) * 2.0, bladeW.y + (Math.random() - 0.5) * 2.0, bladeW.z + (Math.random() - 0.5) * 2.0)
              addJaggedBolt(bladeW, tmpB, 3, 0.45, k === 0)
            }
          }

          if (heavySwingAge >= slamDur) {
            if (!strikeDelivered) deliverHeavyLightningStrike()
            trailCount = 0
            ribbon.visible = false
            heavyLockedTarget = null
            heavyReticleHit = null
            heavyGroundTarget = false
            heavyCooldown = cfg.cooldown
            enterState('storing')
          }
        }
      } else if (state === 'storing') {
        syncAttachment()
        if (stateAge >= STATE_DURATIONS.storing) {
          enterState('stored')
        }
      }

      // Render spinning flying axe, blade trail ribbon, and electric tail arcs during flight states.
      if (root.visible) {
        root.position.copy(pos)
        root.lookAt(tmpA.copy(pos).add(dir))
        spinGroup.rotation.x -= dt * (state === 'returning' ? 30 : 25)
        spinGroup.rotation.z = Math.sin(flightAge * 16) * 0.14
        coreGlow.material.opacity = 0.40 + 0.20 * Math.sin(flightAge * 42)

        if (flashTimer <= 0) {
          flashTimer = 0.11
          fx.flash(pos, 0x5be4ff, 2.6, 0.08)
        }

        tmpSide.crossVectors(dir, UP)
        if (tmpSide.lengthSq() < 0.01) tmpSide.set(1, 0, 0)
        else tmpSide.normalize()
        pushTrailPair(
          tmpA.copy(pos).addScaledVector(tmpSide, -0.38),
          tmpB.copy(pos).addScaledVector(tmpSide, 0.38)
        )
        updateRibbonGeometry()

        for (let i = 0; i < trailCount - 1; i += 2) {
          addJaggedBolt(trail[i].a, trail[i + 1].b, 2, 0.36 + i * 0.05, i < 4)
        }
        for (let k = 0; k < 4; k++) {
          const ang = flightAge * 28 + k * 1.57
          tmpA.set(
            pos.x + Math.cos(ang) * 0.52,
            pos.y + Math.sin(ang * 1.4) * 0.52,
            pos.z + Math.sin(ang) * 0.52
          )
          tmpB.set(
            pos.x + (Math.random() - 0.5) * 2.4,
            pos.y + (Math.random() - 0.5) * 2.4,
            pos.z + (Math.random() - 0.5) * 2.4
          )
          addJaggedBolt(tmpA, tmpB, 3, 0.52, k < 2)
        }
      }
    } else if (ribbon.visible) {
      trailCount = 0
      ribbon.visible = false
    }

    // Active impact & sky lightning strike bursts.
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]
      b.life -= dt
      if (b.life <= 0) {
        bursts.splice(i, 1)
        continue
      }
      if (b.skyStrike) {
        tmpC.set(
          b.center.x + (Math.random() - 0.5) * 2.8,
          b.center.y + 40,
          b.center.z + (Math.random() - 0.5) * 2.8
        )
        addJaggedBolt(tmpC, b.center, 9, 2.3, true)
      }
      const branches = b.skyStrike ? 6 : 4
      for (let k = 0; k < branches; k++) {
        const a = Math.random() * Math.PI * 2
        const r = (b.skyStrike ? 8.2 : 3.4) * (b.intensity || 1)
        tmpC.set(
          b.center.x + Math.cos(a) * r,
          b.center.y + (Math.random() - 0.25) * r * 0.75,
          b.center.z + Math.sin(a) * r
        )
        addJaggedBolt(b.center, tmpC, 4, b.skyStrike ? 1.35 : 0.65, k < 3)
      }
    }

    // Only upload GPU vertex buffers when lightning segments are actually active (ZERO idle upload stall!)
    if (segCursor > 0) {
      boltGeo.setDrawRange(0, segCursor * 2)
      boltGeo.attributes.position.needsUpdate = true
      bolts.visible = true
    } else if (bolts.visible) {
      bolts.visible = false
    }

    if (coreCursor > 0) {
      coreGeo.setDrawRange(0, coreCursor * 2)
      coreGeo.attributes.position.needsUpdate = true
      coreBolts.visible = true
    } else if (coreBolts.visible) {
      coreBolts.visible = false
    }
  }

  function reset() {
    state = 'stored'
    intent = 'throw'
    stateAge = 0
    flightAge = 0
    travelled = 0
    throwCooldown = 0
    heavyCooldown = 0
    pierceCount = 0
    strikeDelivered = false
    heavyLockedTarget = null
    trailCount = 0
    bursts.length = 0
    activeHitSet.clear()
    stateHistory.length = 0
    stateHistory.push('stored')
    root.visible = false
    ribbon.visible = false
    bolts.visible = false
    coreBolts.visible = false
    hero.mark85?.setStormbreakerState?.('back', null)
  }

  return {
    trigger: triggerThrow,
    triggerThrow,
    triggerHeavy,
    update,
    reset,
    get state() { return state },
    get states() { return STORMBREAKER_STATES },
    get stateHistory() { return stateHistory },
    get active() { return state !== 'stored' },
    get charging() { return state === 'heavy_lightning' && (heavySubPhase === 'approach' || heavySubPhase === 'jump' || (heavySubPhase === 'slam' && !strikeDelivered)) },
    get heavyPhase() { return heavySubPhase },
    get flyingVisible() { return root.visible },
    get travelled() { return travelled },
    get cooldown() { return throwCooldown },
    get throwCooldown() { return throwCooldown },
    get heavyCooldown() { return heavyCooldown }
  }
}
