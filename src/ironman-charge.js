import * as T from 'three'
import {
  COMBAT_CONFIG,
  applyStormbreakerAttack,
  findFrontEnemyTarget
} from './combat-balance.js'

const V = T.Vector3
const UP = new V(0, 1, 0)

// Iron Man Caps Lock Forward-Charge Assault:
// Multi-phase aggressive flight-combat charge (prep -> charge -> impact -> recover)
// with smooth target tracking, swept contact detection, thruster propulsion FX,
// explosive close-range repulsor impact, and seamless recovery into normal flight.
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
  kick,
  notify
}) {
  const DUR = {
    prep: 0.12,
    impact: 0.16,
    recover: 0.24
  }

  let state = 'idle' // 'idle' | 'prep' | 'charge' | 'impact' | 'recover'
  let age = 0
  let cooldown = 0
  let lockedTarget = null
  let hitSet = new Set()
  let impactDelivered = false
  let trailTimer = 0
  const chargeDir = new V(0, 0, -1)
  const targetPos = new V()
  const tmpA = new V()
  const tmpB = new V()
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

  function trigger(pilotPos, forward, aimDir) {
    if (state !== 'idle' || cooldown > 0) return false
    const cfg = COMBAT_CONFIG.ironmanCharge
    hitSet = new Set()
    impactDelivered = false
    trailTimer = 0

    const eyeOrigin = tmpA.copy(pilotPos).addScaledVector(UP, 1.05)
    const dirBase = (aimDir || forward).clone().normalize()
    const lock = findFrontEnemyTarget({
      origin: eyeOrigin,
      forward: dirBase,
      maxRange: cfg.lockRange,
      coneCos: 0.45,
      ...combatSystems()
    })
    lockedTarget = lock
    if (lock) {
      targetPos.copy(lock.point)
      chargeDir.subVectors(lock.point, eyeOrigin).normalize()
    } else {
      chargeDir.copy(dirBase)
      targetPos.copy(eyeOrigin).addScaledVector(chargeDir, 42)
    }

    fx.flash(eyeOrigin, 0x5aeaff, 5.2, 0.16)
    fx.wave(eyeOrigin, 4.2)
    sound.combat('charge')
    kick?.(0.06, 0.18)
    setState('prep')
    return true
  }

  function deliverImpact(impactPoint, pilotPos) {
    if (impactDelivered) return
    impactDelivered = true
    const cfg = COMBAT_CONFIG.ironmanCharge

    const res = applyStormbreakerAttack({
      attackKind: 'heavy_lightning',
      point: impactPoint,
      radius: cfg.impactRadius,
      origin: pilotPos,
      forward: chargeDir,
      coneCos: -1,
      hitSet,
      directHit: lockedTarget?.unit ? { unit: lockedTarget.unit, enemy: lockedTarget.unit } : null,
      ...combatSystems()
    })

    fx.wave(impactPoint, 11.5)
    fx.flash(impactPoint, 0x58ecff, 12.0, 0.24)
    fx.flash(impactPoint, 0xffd278, 7.5, 0.16)
    fx.hit(impactPoint, UP, 1.6)
    if (breakAt(impactPoint, 7.5, chargeDir, false, 'stormbreaker_env')) {
      debris?.hit(impactPoint, UP, 1.35, true)
    }
    sound.impact(true)
    kick?.(0.20, 0.48)
    if (res.hits > 0) {
      notify?.(res.bossHit ? 'Repulsor Assault  /  Boss hit!' : 'Repulsor Assault Impact!', 0.95)
    }
    setState('impact')
  }

  function update(dt, pilotPos, vel, setHeading) {
    if (cooldown > 0) cooldown = Math.max(0, cooldown - dt)
    if (state === 'idle') return false

    age += dt
    const cfg = COMBAT_CONFIG.ironmanCharge

    if (state === 'prep') {
      // Brief thruster coil before rocket launch
      vel.multiplyScalar(Math.exp(-dt * 8))
      if (age >= DUR.prep) {
        fx.flash(pilotPos.clone().addScaledVector(UP, 0.9), 0x62ecff, 6.5, 0.18)
        sound.trick('dash')
        setState('charge')
      }
      return true
    }

    if (state === 'charge') {
      // Smoothly track locked target if still alive (clamped turn rate — no unnatural snapping!)
      if (lockedTarget?.unit) {
        const u = lockedTarget.unit
        const alive = u.alive !== undefined ? u.alive : (u.hp > 0)
        if (alive) {
          const p = u.pos || u.p
          if (p) {
            targetPos.set(p.x, p.y + (u.height || u.h || 1.5) * 0.5, p.z)
            tmpA.subVectors(targetPos, tmpB.copy(pilotPos).addScaledVector(UP, 1.0))
            const distToTarget = tmpA.length()
            if (distToTarget > 0.2) {
              tmpA.divideScalar(distToTarget)
              chargeDir.lerp(tmpA, Math.min(1, dt * 7.5)).normalize()
            }
            if (distToTarget <= cfg.contactDistance) {
              deliverImpact(targetPos.clone(), pilotPos)
              vel.copy(chargeDir).multiplyScalar(14)
              return true
            }
          }
        }
      }

      // Apply aggressive forward velocity & sync pilot yaw/pitch smoothly along charge vector
      vel.copy(chargeDir).multiplyScalar(cfg.chargeSpeed)
      if (setHeading) {
        const newYaw = Math.atan2(-chargeDir.x, -chargeDir.z)
        const newPitch = Math.asin(T.MathUtils.clamp(chargeDir.y, -0.92, 0.92))
        setHeading(newYaw, newPitch)
      }

      // Swept forward obstacle / enemy contact check so Iron Man never tunnels through a target
      const stepDist = cfg.chargeSpeed * dt + 1.8
      const eyeOrigin = tmpB.copy(pilotPos).addScaledVector(UP, 1.05)
      const wallHit = trace ? trace(eyeOrigin, chargeDir, stepDist, 0.48, true, true) : null
      if (wallHit && !wallHit.moving) {
        deliverImpact(wallHit.point, pilotPos)
        vel.copy(chargeDir).multiplyScalar(-8)
        return true
      }

      // Swept proximity check against any enemy along the assault vector
      const sweepHit = applyStormbreakerAttack({
        attackKind: 'heavy_lightning',
        point: eyeOrigin.clone().addScaledVector(chargeDir, 1.8),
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
        fx.wave(eyeOrigin, 11.5)
        fx.flash(eyeOrigin, 0x58ecff, 12.0, 0.24)
        fx.flash(eyeOrigin, 0xffd278, 7.5, 0.16)
        sound.impact(true)
        kick?.(0.20, 0.48)
        vel.copy(chargeDir).multiplyScalar(16)
        setState('impact')
        return true
      }

      // Thruster plasma trail pulses
      trailTimer -= dt
      if (trailTimer <= 0) {
        trailTimer = 0.045
        fx.flash(pilotPos.clone().addScaledVector(UP, 0.9), 0x4ee8ff, 3.2, 0.09)
      }

      if (age >= cfg.maxChargeSeconds) {
        deliverImpact(eyeOrigin.clone().addScaledVector(chargeDir, 2.2), pilotPos)
        vel.multiplyScalar(0.32)
      }
      return true
    }

    if (state === 'impact') {
      vel.multiplyScalar(Math.exp(-dt * 9.5))
      if (age >= DUR.impact) setState('recover')
      return true
    }

    if (state === 'recover') {
      vel.multiplyScalar(Math.exp(-dt * 5.5))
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
    get history() { return history },
    get pose() {
      if (state === 'idle') return null
      const dur = DUR[state] || COMBAT_CONFIG.ironmanCharge.maxChargeSeconds
      return { state, phase: Math.min(1, age / dur) }
    }
  }
}
