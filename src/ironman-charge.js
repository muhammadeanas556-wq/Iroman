import * as T from 'three'
import {
  COMBAT_CONFIG,
  applyStormbreakerAttack,
  findFrontEnemyTarget
} from './combat-balance.js'

const V = T.Vector3
const UP = new V(0, 1, 0)

// Iron Man Caps Lock Target-Based Assault:
// Follows the same target-driven attack architecture as Thor's assault (plus the video's
// explosive ignition -> locked-on aerial lunge -> high-impact shockwave sequence):
//   1. Strictly honors the player's explicitly selected target from targetLock (e.g. Enemy 4 of 5).
//   2. Turns cleanly toward the selected target and ignites arc-reactor/thruster charge (prep).
//   3. Accelerates directly toward the selected target, continuously tracking it if it moves.
//   4. Stops & strikes cleanly at close-range contact distance (never flies through without hitting).
//   5. Deals balanced repulsor-kinetic impact damage & shockwave, then recovers into normal flight.
//   6. Safely aborts and recovers if the locked target dies or becomes invalid mid-flight.
export function createIronManCharge({
  fx,
  sound,
  trace,
  breakAt,
  debris,
  incidents,
  getMissions,
  getDeckFight,
  getInvasion,
  targetLock,
  kick,
  notify
}) {
  const DUR = {
    prep: 0.14,
    impact: 0.18,
    recover: 0.24
  }

  let state = 'idle' // 'idle' | 'prep' | 'charge' | 'impact' | 'recover'
  let age = 0
  let cooldown = 0
  let lockedTarget = null // { unit, point, isExplicit, getPoint?, isAlive? }
  let chargeTimeLimit = 0.85
  let hitSet = new Set()
  let impactDelivered = false
  let trailTimer = 0
  const chargeDir = new V(0, 0, -1)
  const targetPos = new V()
  const prevPilotPos = new V()
  const tmpA = new V()
  const tmpB = new V()
  const tmpC = new V()
  const history = ['idle']

  function setState(next) {
    if (state !== next) {
      state = next
      age = 0
      history.push(next)
      if (history.length > 24) history.shift()
    }
  }

  function combatSystems() {
    return {
      missions: getMissions?.() || null,
      incidents: incidents || null,
      deckFight: getDeckFight?.() || null,
      invasion: getInvasion?.() || null
    }
  }

  function resolveLiveTargetPoint(lock, out) {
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
    out.set(p.x, p.y + (u.height || u.h || 1.5) * 0.52, p.z)
    return true
  }

  function trigger(pilotPos, forward, aimDir) {
    if (state !== 'idle' || cooldown > 0) return false
    const cfg = COMBAT_CONFIG.ironmanCharge
    hitSet = new Set()
    impactDelivered = false
    trailTimer = 0
    prevPilotPos.copy(pilotPos)

    const eyeOrigin = tmpA.copy(pilotPos).addScaledVector(UP, 1.05)
    const dirBase = (aimDir || forward).clone().normalize()

    // PRIORITY 1: Explicitly player-selected enemy (e.g. Enemy 4 out of 5).
    // NEVER replace an explicitly selected target with a closer enemy!
    const explicit = targetLock?.getSelected?.() || null
    if (explicit && explicit.unit) {
      lockedTarget = {
        unit: explicit.unit,
        point: explicit.point.clone(),
        label: explicit.label,
        isExplicit: true,
        getPoint: explicit.getPoint,
        isAlive: explicit.isAlive
      }
      targetPos.copy(explicit.point)
      const dist = targetPos.distanceTo(eyeOrigin)
      if (dist > 0.25) chargeDir.subVectors(targetPos, eyeOrigin).normalize()
      else chargeDir.copy(dirBase)
      chargeTimeLimit = Math.max(0.85, Math.min(cfg.maxChargeSeconds, (dist / cfg.chargeSpeed) + 0.65))
      notify?.('Repulsor Assault  /  Locked: ' + (explicit.label || 'TARGET').toUpperCase(), 0.9)
    } else {
      // PRIORITY 2 (fallback when no enemy is explicitly selected): enemy nearest to aim reticle.
      const fallback = findFrontEnemyTarget({
        origin: eyeOrigin,
        forward: dirBase,
        maxRange: cfg.lockRange,
        coneCos: 0.45,
        ...combatSystems()
      })
      if (fallback) {
        lockedTarget = {
          unit: fallback.unit,
          point: fallback.point.clone(),
          isExplicit: false
        }
        targetPos.copy(fallback.point)
        const dist = targetPos.distanceTo(eyeOrigin)
        chargeDir.subVectors(targetPos, eyeOrigin).normalize()
        chargeTimeLimit = Math.max(0.75, Math.min(cfg.maxChargeSeconds, (dist / cfg.chargeSpeed) + 0.55))
      } else {
        lockedTarget = null
        chargeDir.copy(dirBase)
        targetPos.copy(eyeOrigin).addScaledVector(chargeDir, 46)
        chargeTimeLimit = 0.62
      }
    }

    // Video-inspired energy ignition burst (arc reactor + eyes + thrusters flare)
    fx.flash(eyeOrigin, 0x5aeaff, 6.2, 0.18)
    fx.flash(eyeOrigin, 0xffffff, 3.2, 0.10)
    fx.wave(eyeOrigin, 5.2)
    sound.combat('charge')
    kick?.(0.07, 0.22)
    setState('prep')
    return true
  }

  function deliverImpact(impactPoint, pilotPos) {
    if (impactDelivered) return
    impactDelivered = true
    const cfg = COMBAT_CONFIG.ironmanCharge

    // Only grant directHit when Iron Man actually reached close strike distance of the locked target!
    let direct = null
    if (lockedTarget?.unit) {
      const liveOk = resolveLiveTargetPoint(lockedTarget, tmpA)
      if (liveOk && tmpA.distanceTo(impactPoint) <= cfg.impactRadius + 2.5) {
        direct = { unit: lockedTarget.unit, enemy: lockedTarget.unit }
      }
    }

    const res = applyStormbreakerAttack({
      attackKind: 'heavy_lightning',
      point: impactPoint,
      radius: cfg.impactRadius,
      origin: pilotPos,
      forward: chargeDir,
      coneCos: -1,
      hitSet,
      directHit: direct,
      ...combatSystems()
    })

    // High-energy Iron Man close-range repulsor shockwave + kinetic hit
    fx.wave(impactPoint, 13.0)
    fx.flash(impactPoint, 0x58ecff, 14.0, 0.26)
    fx.flash(impactPoint, 0xffd278, 9.0, 0.18)
    fx.hit(impactPoint, UP, 1.85)
    if (breakAt(impactPoint, 7.8, chargeDir, false, 'stormbreaker_env')) {
      debris?.hit(impactPoint, UP, 1.4, true)
    }
    sound.impact(true)
    kick?.(0.22, 0.52)
    if (res.hits > 0) {
      notify?.(res.bossHit ? 'Repulsor Assault  /  Boss Impact!' : 'Repulsor Assault Impact!', 0.95)
    }
    setState('impact')
  }

  function syncHeadingToCharge(setHeading, dt, rate = 14) {
    if (!setHeading) return
    const newYaw = Math.atan2(-chargeDir.x, -chargeDir.z)
    const newPitch = Math.asin(T.MathUtils.clamp(chargeDir.y, -0.88, 0.88))
    setHeading(newYaw, newPitch, Math.min(1, dt * rate))
  }

  function update(dt, pilotPos, vel, setHeading) {
    if (cooldown > 0) cooldown = Math.max(0, cooldown - dt)
    if (state === 'idle') return false

    age += dt
    const cfg = COMBAT_CONFIG.ironmanCharge

    if (state === 'prep') {
      // Turn smoothly toward the selected target while coiling thrusters
      if (lockedTarget?.unit) {
        if (!resolveLiveTargetPoint(lockedTarget, targetPos)) {
          // Target died during prep — safely abort into recovery
          lockedTarget = null
          setState('recover')
          return true
        }
        tmpA.subVectors(targetPos, tmpB.copy(pilotPos).addScaledVector(UP, 1.05))
        if (tmpA.lengthSq() > 0.04) {
          chargeDir.lerp(tmpA.normalize(), Math.min(1, dt * 16)).normalize()
        }
      }
      syncHeadingToCharge(setHeading, dt, 18)
      vel.multiplyScalar(Math.exp(-dt * 9))
      if (age >= DUR.prep) {
        fx.flash(pilotPos.clone().addScaledVector(UP, 0.95), 0x62ecff, 7.5, 0.20)
        fx.wave(pilotPos.clone().addScaledVector(UP, 0.95), 6.2)
        sound.trick('dash')
        prevPilotPos.copy(pilotPos)
        setState('charge')
      }
      return true
    }

    if (state === 'charge') {
      const eyeOrigin = tmpB.copy(pilotPos).addScaledVector(UP, 1.05)

      if (lockedTarget?.unit) {
        // Safely abort if locked target died or disappeared mid-charge
        if (!resolveLiveTargetPoint(lockedTarget, targetPos)) {
          lockedTarget = null
          vel.multiplyScalar(0.35)
          notify?.('Target eliminated  /  Assault disengaged', 0.8)
          setState('recover')
          return true
        }

        // Dynamic target tracking with smooth clamped turn rate (follows moving enemies reliably!)
        tmpA.subVectors(targetPos, eyeOrigin)
        const distToTarget = tmpA.length()
        if (distToTarget > 0.15) {
          tmpA.divideScalar(distToTarget)
          chargeDir.lerp(tmpA, Math.min(1, dt * 11.5)).normalize()
        }

        // Swept segment-to-target check so high-speed flight NEVER passes through the target without hitting!
        const stepDist = cfg.chargeSpeed * dt
        tmpC.subVectors(targetPos, prevPilotPos)
        const along = tmpC.dot(chargeDir)
        const closestDist = along >= 0 && along <= stepDist + cfg.contactDistance
          ? tmpC.addScaledVector(chargeDir, -along).length()
          : distToTarget

        if (distToTarget <= cfg.contactDistance || closestDist <= cfg.contactDistance) {
          // Stop cleanly right in front of the selected target and deliver impact!
          deliverImpact(targetPos.clone(), pilotPos)
          vel.copy(chargeDir).multiplyScalar(10)
          return true
        }
      }

      // Apply high-speed thruster velocity toward target & align Iron Man's heading
      vel.copy(chargeDir).multiplyScalar(cfg.chargeSpeed)
      syncHeadingToCharge(setHeading, dt, 16)
      prevPilotPos.copy(pilotPos)

      // Check solid world walls/buildings: when locked onto an enemy, steer smoothly up/around
      // low obstacles or street furniture instead of stopping early far away from the target!
      const stepDist = cfg.chargeSpeed * dt + 2.4
      const wallHit = trace ? trace(eyeOrigin, chargeDir, stepDist, 0.48, true, true) : null
      if (wallHit && !wallHit.moving) {
        if (lockedTarget?.unit && targetPos.distanceTo(eyeOrigin) > cfg.contactDistance + 3.0) {
          // Lift over obstacle while keeping momentum toward the locked target
          chargeDir.y = Math.max(chargeDir.y, 0.42)
          chargeDir.normalize()
          vel.copy(chargeDir).multiplyScalar(cfg.chargeSpeed * 0.85)
          pilotPos.y += Math.min(1.8, dt * 26)
        } else {
          deliverImpact(wallHit.point, pilotPos)
          vel.copy(chargeDir).multiplyScalar(-8)
          return true
        }
      }

      // If NO explicit target was locked, allow swept contact with any enemy along the assault path.
      // When an explicit target IS locked (e.g. Enemy 4 of 5), do NOT prematurely stop on Enemy 1/2/3!
      if (!lockedTarget?.isExplicit) {
        const sweepHit = applyStormbreakerAttack({
          attackKind: 'heavy_lightning',
          point: eyeOrigin.clone().addScaledVector(chargeDir, 1.9),
          radius: cfg.contactDistance,
          origin: eyeOrigin,
          forward: chargeDir,
          coneCos: 0.25,
          hitSet,
          directHit: null,
          ...combatSystems()
        })
        if (sweepHit.hits > 0) {
          impactDelivered = true
          fx.wave(eyeOrigin, 13.0)
          fx.flash(eyeOrigin, 0x58ecff, 14.0, 0.26)
          fx.flash(eyeOrigin, 0xffd278, 9.0, 0.18)
          sound.impact(true)
          kick?.(0.22, 0.52)
          vel.copy(chargeDir).multiplyScalar(12)
          setState('impact')
          return true
        }
      }

      // Energetic thruster plasma trail pulses
      trailTimer -= dt
      if (trailTimer <= 0) {
        trailTimer = 0.04
        fx.flash(pilotPos.clone().addScaledVector(UP, 0.9), 0x4ee8ff, 3.8, 0.09)
      }

      if (age >= chargeTimeLimit) {
        deliverImpact(eyeOrigin.clone().addScaledVector(chargeDir, 2.2), pilotPos)
        vel.multiplyScalar(0.30)
      }
      return true
    }

    if (state === 'impact') {
      vel.multiplyScalar(Math.exp(-dt * 10.5))
      if (age >= DUR.impact) setState('recover')
      return true
    }

    if (state === 'recover') {
      vel.multiplyScalar(Math.exp(-dt * 6.0))
      if (age >= DUR.recover) {
        cooldown = cfg.cooldown
        lockedTarget = null
        setState('idle')
      }
      return true
    }
    return false
  }

  function reset() {
    state = 'idle'
    age = 0
    cooldown = 0
    lockedTarget = null
    impactDelivered = false
    hitSet.clear()
  }

  return {
    trigger,
    update,
    reset,
    get state() { return state },
    get active() { return state !== 'idle' },
    get charging() { return state === 'charge' },
    get cooldown() { return cooldown },
    get lockedUnit() { return lockedTarget?.unit || null },
    get history() { return history },
    get pose() {
      if (state === 'idle') return null
      const dur = DUR[state] || chargeTimeLimit
      return { state, phase: Math.min(1, age / Math.max(0.01, dur)) }
    }
  }
}
