import * as T from 'three'

const V = T.Vector3
const { sin, cos, atan2, hypot, min, max, abs } = Math

// ARMAN – Advanced Iron Man Melee & Aerial Combat System
// Inspired by the Iron Man gameplay reference trailer:
//   - Smooth 4-hit light combo (jab -> cross -> kick -> uppercut)
//   - Heavy lunging punch with knockback & hit-sparks
//   - Directional thruster dodge with brief i-frames
//   - Target lock-on with smooth facing toward the locked enemy
//   - Target-directed aerial flying strike & air-to-ground slam
//   - Special Finisher (Core Burst Takedown slamming nearby/locked enemy!)
//
// Integrated with ZERO overwrites to existing flight (F/Space/C), firing (LMB/RMB),
// specials (Q/X/E/V), armor (Backspace), or hangar/pier controls (G/R/Y in free roam).
// Non-conflicting bindings:
//   J = Light Punch Combo (or Aerial Flying Strike when flying)
//   Z = Heavy Punch (or Air-to-Ground Dive Slam when flying)
//   B = Thruster Dodge / Evasion
//   T = Enemy Lock-On toggle
//   Y = Special Finisher (when in mission/combat; Pier ride cycle stays untouched in free roam!)
export function createArmanCombat({
  actions, fx, sound, notify, kick, debris, getMissions, getHeroPos, getHeroVel, getYaw, setYaw,
  isFlying, setFlying, isLanded, isTonyHuman, getKitDamage
}) {
  const _dir = new V()
  const _hitPt = new V()
  let lockedUnit = null
  let comboIdx = 0
  let comboTimer = 0
  let heavyCD = 0
  let dodgeCD = 0
  let finishCD = 0
  let blockCD = 0
  let parryWindow = 0
  let lastAttackT = -10
  let attackActive = null // { type, delay, dmg, range, knock, up, delivered }

  function hasNearbyEnemy(range = 32) {
    if (lockedUnit && lockedUnit.alive && lockedUnit.pos.distanceTo(getHeroPos()) <= range + 10) return true
    return !!findNearestEnemy(range, false)
  }

  function blockAndCounter() {
    if (isTonyHuman?.() || blockCD > 0) return false
    const target = (lockedUnit && lockedUnit.alive) ? lockedUnit : findNearestEnemy(18, false)
    if (target) faceTarget(target, 1, 1)
    actions?.startAction?.('parry')
    blockCD = 0.65
    parryWindow = 0.45
    attackActive = {
      type: 'parry', delay: 0.12, dmg: 26, range: 7.2, vertRange: 5.5,
      knock: 16, up: 4.5, stagger: 0.55, color: 0x4de2ff, flashSize: 3.0,
      sparkScale: 0.85, kickAmt: 0.12, aoe: true, delivered: false
    }
    fx?.wave?.(getHeroPos().clone().add(new V(0, 1.1, 0)), 4.2)
    sound?.combat?.('parry')
    notify?.('BLOCK & COUNTER!', 0.65)
    return true
  }

  function findNearestEnemy(maxRange = 85, requireLOS = true) {
    const m = getMissions?.()
    const pos = getHeroPos()
    if (!m?.active || !m.world?.units) return null
    let best = null
    let bestD = maxRange
    for (const u of m.world.units) {
      if (!u || !u.alive || u.team === 'ally' || !u.pos) continue
      const d = u.pos.distanceTo(pos)
      if (d > bestD) continue
      if (requireLOS && m.world.los) {
        const chest = new V(pos.x, pos.y + 1.4, pos.z)
        const targetPt = new V(u.pos.x, u.pos.y + (u.height || 2) * 0.5, u.pos.z)
        if (!m.world.los(chest, targetPt)) continue
      }
      bestD = d
      best = u
    }
    return best
  }

  function faceTarget(u, dt, rate = 12) {
    if (!u || !u.alive || !u.pos) return
    const pos = getHeroPos()
    const targetYaw = atan2(pos.x - u.pos.x, pos.z - u.pos.z)
    const cur = getYaw()
    const diff = atan2(sin(targetYaw - cur), cos(targetYaw - cur))
    setYaw(cur + diff * min(1, dt * rate))
  }

  function toggleLockOn() {
    if (isTonyHuman?.()) return false
    if (lockedUnit && lockedUnit.alive) {
      lockedUnit = null
      notify?.('Lock-On Released', 0.9)
      sound?.click?.()
      return true
    }
    const u = findNearestEnemy(110, false)
    if (!u) {
      notify?.('No hostile target in range', 0.9)
      return true
    }
    lockedUnit = u
    notify?.(`LOCKED ON: ${(u.name || 'HOSTILE').toUpperCase()}`, 1.1)
    sound?.click?.()
    return true
  }

  function deliverStrike(atk) {
    const m = getMissions?.()
    const pos = getHeroPos()
    const yaw = getYaw()
    const fwdX = -sin(yaw), fwdZ = -cos(yaw)
    const dmgScale = getKitDamage?.() ?? 1
    let hitCount = 0

    if (m?.active && m.world?.units) {
      for (const u of m.world.units) {
        if (!u || !u.alive || u.team === 'ally' || !u.pos) continue
        const dx = u.pos.x - pos.x
        const dz = u.pos.z - pos.z
        const dy = abs((u.pos.y + (u.height || 2) * 0.4) - (pos.y + 1.1))
        const dist = hypot(dx, dz) - (u.radius || 0.8)
        if (dist > atk.range || dy > (atk.vertRange ?? 4.8)) continue
        // Cone check unless finisher/slam AOE
        if (!atk.aoe && dist > 1.5) {
          const len = hypot(dx, dz) || 1
          const dot = (dx / len) * fwdX + (dz / len) * fwdZ
          if (dot < 0.25) continue
        }
        _dir.set(dx, 0.25, dz).normalize()
        _hitPt.set(u.pos.x, u.pos.y + (u.height || 2) * 0.55, u.pos.z)
        m.world.hurtUnit(u, atk.dmg * dmgScale, { point: _hitPt.clone(), dir: _dir.clone(), source: 'player' })
        // Realistic knockback & knockdown physics!
        if (u.alive && !u.solid) {
          const kb = u.boss ? atk.knock * 0.35 : atk.knock
          u.vx = (u.vx || 0) + _dir.x * kb
          u.vz = (u.vz || 0) + _dir.z * kb
          if (atk.up > 0 && !u.boss) u.vy = max(u.vy || 0, atk.up)
          u.stagger = max(u.stagger || 0, atk.stagger ?? 0.32)
        }
        fx?.flash?.(_hitPt, atk.color, atk.flashSize, 0.14)
        fx?.hit?.(_hitPt, _dir, atk.sparkScale)
        hitCount++
        if (!atk.aoe && hitCount >= 2) break
      }
    }

    // Also deliver impact VFX & hit incidents
    if (actions?.incidents?.active) {
      actions.incidents.area(new V(pos.x + fwdX * 2.5, pos.y + 1.1, pos.z + fwdZ * 2.5), atk.range, atk.dmg * dmgScale, new V(fwdX, 0.2, fwdZ), atk.type)
    }
    if (atk.aoe) {
      fx?.wave?.(new V(pos.x, pos.y + 0.5, pos.z), atk.range)
      debris?.hit?.(pos, new V(0, 1, 0), 1.4, true)
      sound?.impact?.(true)
      kick?.(0.22, 0.35)
    } else if (hitCount > 0) {
      sound?.impact?.(atk.type === 'heavy' || atk.type === 'slam')
      kick?.(atk.kickAmt, atk.kickAmt * 1.4)
    }
  }

  function lightAttack() {
    if (isTonyHuman?.()) return false
    const flying = isFlying()
    const pos = getHeroPos()
    const vel = getHeroVel()
    const target = (lockedUnit && lockedUnit.alive) ? lockedUnit : findNearestEnemy(flying ? 32 : 16, false)
    if (target) {
      faceTarget(target, 1, 1)
      const dist = target.pos.distanceTo(pos)
      if (dist > 3.2 && dist < (flying ? 30 : 12)) {
        // Target-directed lunge punch (both ground gap-closer & aerial strike!)
        _dir.subVectors(target.pos, pos).normalize()
        vel.addScaledVector(_dir, min(flying ? 32 : 16, dist * (flying ? 2.4 : 1.6)))
      }
    }
    const seq = ['punch', 'cross', 'kick', 'uppercut']
    const actName = seq[comboIdx % seq.length]
    comboIdx = (comboIdx + 1) % seq.length
    comboTimer = 1.35
    actions?.startAction?.(actName)
    sound?.combat?.(actName)
    attackActive = {
      type: actName,
      delay: 0.12,
      dmg: actName === 'uppercut' ? 30 : actName === 'kick' ? 24 : 18,
      range: flying ? 9.0 : 6.4,
      knock: actName === 'uppercut' ? 16 : 9,
      up: actName === 'uppercut' ? 8.5 : 0,
      stagger: 0.36,
      color: 0xffd07a,
      flashSize: 2.4,
      sparkScale: 0.65,
      kickAmt: 0.09,
      aoe: false,
      delivered: false
    }
    notify?.(flying ? `AERIAL ${actName.toUpperCase()}!` : actName.toUpperCase(), 0.5)
    lastAttackT = 0
    return true
  }

  function heavyAttack() {
    if (isTonyHuman?.() || heavyCD > 0) return false
    const flying = isFlying()
    const pos = getHeroPos()
    const vel = getHeroVel()
    const target = (lockedUnit && lockedUnit.alive) ? lockedUnit : findNearestEnemy(flying ? 32 : 16, false)
    if (target) faceTarget(target, 1, 1)

    if (flying) {
      // Air-to-ground dive punch slam (just like trailer 00:04!)
      vel.set(-sin(getYaw()) * 18, -36, -cos(getYaw()) * 18)
      actions?.startAction?.('slam')
      heavyCD = 1.45
      attackActive = {
        type: 'slam', delay: 0.24, dmg: 44, range: 11.5, vertRange: 8.5,
        knock: 18, up: 8, stagger: 0.65, color: 0xff8228, flashSize: 4.0,
        sparkScale: 1.0, kickAmt: 0.18, aoe: true, delivered: false
      }
      notify?.('AIR-TO-GROUND SLAM!', 0.75)
    } else {
      // Heavy lunging right hook with knockback
      const fwdX = -sin(getYaw()), fwdZ = -cos(getYaw())
      vel.x += fwdX * 16; vel.z += fwdZ * 16
      actions?.startAction?.('cross')
      heavyCD = 0.95
      attackActive = {
        type: 'heavy', delay: 0.18, dmg: 38, range: 7.4,
        knock: 19, up: 5.5, stagger: 0.55, color: 0xff9a38, flashSize: 3.4,
        sparkScale: 0.9, kickAmt: 0.14, aoe: false, delivered: false
      }
      notify?.('HEAVY PUNCH!', 0.65)
    }
    sound?.combat?.('cross')
    return true
  }

  function dodge(sideInput = 0, forwardInput = 0) {
    if (isTonyHuman?.() || dodgeCD > 0) return false
    const vel = getHeroVel()
    const yaw = getYaw()
    const sideX = cos(yaw), sideZ = -sin(yaw)
    const fwdX = -sin(yaw), fwdZ = -cos(yaw)
    const s = sideInput !== 0 ? Math.sign(sideInput) : (Math.random() < 0.5 ? -1 : 1)
    const f = forwardInput !== 0 ? Math.sign(forwardInput) : 0
    vel.x += (sideX * s + fwdX * f) * 28
    vel.z += (sideZ * s + fwdZ * f) * 28
    actions?.startAction?.('dodge')
    dodgeCD = 0.85
    fx?.flash?.(getHeroPos().clone().add(new V(0, 1.0, 0)), 0x4de2ff, 2.2, 0.14)
    sound?.combat?.('dodge')
    return true
  }

  function finisher() {
    if (isTonyHuman?.() || finishCD > 0) return false
    const target = (lockedUnit && lockedUnit.alive) ? lockedUnit : findNearestEnemy(22, false)
    if (target) faceTarget(target, 1, 1)
    actions?.startAction?.('chest')
    finishCD = 6.5
    attackActive = {
      type: 'finisher', delay: 0.28, dmg: 78, range: 16, vertRange: 9.0,
      knock: 26, up: 10.5, stagger: 0.9, color: 0x5ce8ff, flashSize: 5.5,
      sparkScale: 1.3, kickAmt: 0.26, aoe: true, delivered: false
    }
    notify?.('SPECIAL FINISHER: CORE BURST!', 1.2)
    sound?.combat?.('chest')
    return true
  }

  function update(dt) {
    heavyCD = max(0, heavyCD - dt)
    dodgeCD = max(0, dodgeCD - dt)
    finishCD = max(0, finishCD - dt)
    blockCD = max(0, blockCD - dt)
    parryWindow = max(0, parryWindow - dt)
    if (comboTimer > 0) {
      comboTimer -= dt
      if (comboTimer <= 0) comboIdx = 0
    }
    if (lockedUnit) {
      if (!lockedUnit.alive || lockedUnit.pos.distanceTo(getHeroPos()) > 135) {
        lockedUnit = null
      } else {
        faceTarget(lockedUnit, dt, 6.5)
      }
    }
    if (attackActive) {
      attackActive.delay -= dt
      if (!attackActive.delivered && attackActive.delay <= 0) {
        attackActive.delivered = true
        deliverStrike(attackActive)
      }
      if (attackActive.delay < -0.14) {
        attackActive = null
      }
    }
  }

  return {
    lightAttack,
    heavyAttack,
    dodge,
    blockAndCounter,
    toggleLockOn,
    finisher,
    hasNearbyEnemy,
    update,
    get locked() { return lockedUnit },
    get comboStep() { return comboIdx },
    get parrying() { return parryWindow > 0 }
  }
}
