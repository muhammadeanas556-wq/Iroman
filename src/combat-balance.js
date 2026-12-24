import * as T from 'three'

const V = T.Vector3
const tmpCenter = new V()
const tmpDelta = new V()

// Central, configurable damage & combat balancing configuration for Iron Man's Stormbreaker & Caps Lock.
// Exact flat HP damage per valid hit (single-hit-per-attackId via hitSet deduplication):
//  - TAB Attack (Stormbreaker Throw): 15 HP exact damage
//  - CAPS LOCK Attack (Heavy Lightning / Forward Charge): 25 HP exact damage
export const COMBAT_CONFIG = {
  stormbreaker: {
    throw: {
      flatDamage: 15,
      normalDamagePct: 0.15,
      bossDamagePct: 0.15,
      shieldedBossPct: 0.15,
      hitRadius: 5.2,
      sweptRadius: 0.65,
      maxPierce: 2,
      speed: 148,
      maxRange: 340,
      maxFlightSeconds: 2.55,
      returnSpeedBase: 165,
      returnSpeedMax: 255,
      maxReturnSeconds: 2.6,
      cooldown: 0.42
    },
    heavyLightning: {
      flatDamage: 25,
      normalDamagePct: 0.25,
      bossDamagePct: 0.25,
      shieldedBossPct: 0.25,
      range: 240,
      chargeSpeed: 92,
      stopDistance: 3.2,
      jumpHeight: 8.5,
      jumpDuration: 0.36,
      slamSpeed: 54,
      maxChargeSeconds: 2.9,
      noTargetLungeSeconds: 0.22,
      knockback: 11.0,
      blastRadius: 10.5,
      frontConeCos: 0.18,
      closeGuaranteedRadius: 3.6,
      cooldown: 0.85
    }
  },
  ironmanCharge: {
    flatDamage: 25,
    normalDamagePct: 0.25,
    bossDamagePct: 0.25,
    shieldedBossPct: 0.25,
    lockRange: 185,
    chargeSpeed: 88,
    maxChargeSeconds: 2.4,
    impactRadius: 6.5,
    contactDistance: 3.5,
    cooldown: 1.05
  }
}

export function configureCombatBalance(overrides = {}) {
  const sb = overrides?.stormbreaker || overrides
  if (sb.throw && typeof sb.throw === 'object') {
    Object.assign(COMBAT_CONFIG.stormbreaker.throw, sb.throw)
  }
  if (sb.heavyLightning && typeof sb.heavyLightning === 'object') {
    Object.assign(COMBAT_CONFIG.stormbreaker.heavyLightning, sb.heavyLightning)
  }
  return COMBAT_CONFIG
}

const MISSION_BOSS_TYPES = new Set([
  'doom',
  'tank',
  'fortress',
  'rival',
  'submarine',
  'cannon'
])

export function isFriendlyTarget(target, system = 'missions') {
  if (!target) return false
  if (target.friendly === true || target.team === 'ally' || target.crew === true) return true
  if (system === 'missions') {
    return target.type === 'civilian' || target.type === 'hostage' || target.type === 'vip'
  }
  return false
}

export function isBossTarget(target, system = 'missions') {
  if (!target) return false
  if (target.boss === true || target.isBoss === true) return true
  if (system === 'missions') {
    if (MISSION_BOSS_TYPES.has(target.type)) return true
    if (target.type === 'gunship' && (target.maxHp || target.hp || 0) >= 450) return true
    return false
  }
  if (system === 'incidents') {
    return !!(target.rig?.leader || target.role === 'warden')
  }
  if (system === 'invasion') {
    return !!(target.kind === 'capital' || target.core)
  }
  return false
}

export function computeStormbreakerDamage(maxHp, attackKind = 'throw', isBoss = false, hasTempShield = false) {
  const isHeavy = attackKind === 'heavy_lightning' || attackKind === 'charge'
  const profile = isHeavy
    ? COMBAT_CONFIG.stormbreaker.heavyLightning
    : COMBAT_CONFIG.stormbreaker.throw
  const amount = profile.flatDamage ?? (isHeavy ? 25 : 15)
  const safeMax = Math.max(1, Number(maxHp) || 100)
  return {
    pct: amount / safeMax,
    amount
  }
}

function inFrontCone(targetCenter, origin, forward, coneCos, closeGuaranteed = 3.4) {
  if (coneCos <= -0.999 || !origin || !forward) return true
  tmpDelta.subVectors(targetCenter, origin)
  const dist = tmpDelta.length()
  if (dist <= closeGuaranteed) return true
  // Use horizontal alignment primarily so flying slightly above/below a tall monster or boss still connects cleanly.
  const flatLen = Math.hypot(tmpDelta.x, tmpDelta.z)
  const fwdFlatLen = Math.hypot(forward.x, forward.z)
  if (flatLen > 0.25 && fwdFlatLen > 0.25) {
    const flatDot = (tmpDelta.x * forward.x + tmpDelta.z * forward.z) / (flatLen * fwdFlatLen)
    const fullDot = tmpDelta.dot(forward) / dist
    return Math.max(flatDot, fullDot) >= coneCos
  }
  return (tmpDelta.dot(forward) / dist) >= coneCos
}

// Find the best enemy in front of Iron Man for locking onto during CAPS LOCK Heavy Lightning Strike.
export function findFrontEnemyTarget({ origin, forward, maxRange = 13.5, coneCos = 0.18, missions, incidents, deckFight, invasion }) {
  let bestPoint = null
  let bestUnit = null
  let bestScore = Infinity

  const consider = (center, unit) => {
    tmpDelta.subVectors(center, origin)
    const dist = tmpDelta.length()
    if (dist > maxRange || dist < 0.05) return
    if (!inFrontCone(center, origin, forward, coneCos, 3.2)) return
    const align = tmpDelta.dot(forward) / dist
    const score = dist * (1.25 - 0.55 * align)
    if (score < bestScore) {
      bestScore = score
      bestPoint = center.clone()
      bestUnit = unit
    }
  }

  if (missions?.fighting && missions.world?.units) {
    for (const u of missions.world.units) {
      if (!u.alive || u.invuln || isFriendlyTarget(u, 'missions')) continue
      tmpCenter.set(u.pos.x, u.pos.y + (u.height || 2) * 0.5, u.pos.z)
      consider(tmpCenter, u)
    }
  }
  if (incidents?.active && incidents.enemies) {
    for (const e of incidents.enemies) {
      if (!e.used || e.hp <= 0 || e.state === 'escape' || isFriendlyTarget(e, 'incidents')) continue
      tmpCenter.set(e.p.x, e.p.y + (e.h || 1.1), e.p.z)
      consider(tmpCenter, e)
    }
  }
  if (deckFight?.active && deckFight.enemyWorldCenters) {
    for (const entry of deckFight.enemyWorldCenters()) {
      consider(entry.point, entry.actor)
    }
  }
  if (invasion?.active && !invasion.won) {
    for (const list of [invasion.units || [], invasion.towers || []]) {
      for (const t of list) {
        if (!t || t.hp <= 0 || t.flight || (t.core && invasion.shielded)) continue
        const ty = t.maxHp
          ? T.MathUtils.clamp(origin.y, t.pos.y + 1, t.pos.y + Math.max(2, (t.height || 2) - 1))
          : t.pos.y + (t.ground ? (t.height || 2) * 0.5 : 0)
        tmpCenter.set(t.pos.x, ty, t.pos.z)
        consider(tmpCenter, t)
      }
    }
  }

  return bestPoint ? { point: bestPoint, unit: bestUnit, distance: origin.distanceTo(bestPoint) } : null
}

// Apply balanced, frame-rate-independent, single-hit-per-attackId Stormbreaker damage across all combat modes.
export function applyStormbreakerAttack({
  attackKind = 'throw',
  point,
  radius = 4.8,
  origin = null,
  forward = null,
  coneCos = -1,
  hitSet,
  directHit = null,
  missions = null,
  incidents = null,
  deckFight = null,
  invasion = null
}) {
  if (!hitSet) throw new Error('applyStormbreakerAttack requires a per-attack hitSet')
  const profile = attackKind === 'heavy_lightning'
    ? COMBAT_CONFIG.stormbreaker.heavyLightning
    : COMBAT_CONFIG.stormbreaker.throw
  const closeR = profile.closeGuaranteedRadius ?? 3.4
  let hits = 0
  let bossHit = false
  let totalDamage = 0

  // 1. Campaign Missions (including Victor Von Doom, Dragons, Monsters, Warlord Tank, Fortress, etc.)
  if (missions?.fighting && missions.world?.units) {
    const w = missions.world
    for (const u of w.units) {
      if (!u || !u.alive || u.invuln || isFriendlyTarget(u, 'missions') || hitSet.has(u)) continue
      const isDirect = directHit?.unit === u
      const g = w.gap ? w.gap(u, point) : u.pos.distanceTo(point)
      if (!isDirect && g > radius) continue
      tmpCenter.set(u.pos.x, u.pos.y + (u.height || 2) * 0.5, u.pos.z)
      if (!isDirect && !inFrontCone(tmpCenter, origin, forward, coneCos, closeR)) continue

      hitSet.add(u)
      const boss = isBossTarget(u, 'missions')
      const { amount } = computeStormbreakerDamage(u.maxHp || u.hp, attackKind, boss, !!u.shieldOn)
      const dealt = w.hurtUnit(u, amount, {
        point: point.clone(),
        dir: forward || undefined,
        source: 'player',
        exactDamage: true,
        stormbreaker: attackKind
      })
      if (dealt > 0) {
        hits++
        totalDamage += dealt
        if (boss) bossHit = true
        // Apply physical knockback & brief hit-stun on heavy hammer/lightning impact
        if (attackKind === 'heavy_lightning' && forward && u.alive && !boss) {
          const kb = COMBAT_CONFIG.stormbreaker.heavyLightning.knockback || 9.5
          const pushX = forward.x * kb * 0.42
          const pushZ = forward.z * kb * 0.42
          u.pos.x += pushX
          u.pos.z += pushZ
          if (w.collide) w.collide(u.pos, u.radius || 0.8, u)
          if (u.group) u.group.position.copy(u.pos)
          u.stun = Math.max(u.stun || 0, 0.55)
        } else if (attackKind === 'heavy_lightning' && boss && u.alive) {
          u.stun = Math.max(u.stun || 0, 0.28)
        }
      }
    }
    if (hits > 0 && w.noise && origin) w.noise(origin, 38, null)
  }

  // 2. City Patrol (Raiders, Enforcers, Jet Wings, and Boss Wardens)
  if (incidents?.active && incidents.enemies) {
    const reactionType = attackKind === 'heavy_lightning' ? 'slam' : 'throw'
    for (const e of incidents.enemies) {
      if (!e || !e.used || e.hp <= 0 || e.state === 'escape' || isFriendlyTarget(e, 'incidents') || hitSet.has(e)) continue
      const isDirect = directHit?.enemy === e
      tmpCenter.set(e.p.x, e.p.y + (e.h || 1.1), e.p.z)
      if (!isDirect && tmpCenter.distanceTo(point) > radius + 0.55) continue
      if (!isDirect && !inFrontCone(tmpCenter, origin, forward, coneCos, closeR)) continue

      hitSet.add(e)
      const boss = isBossTarget(e, 'incidents')
      const { amount } = computeStormbreakerDamage(e.maxHP || e.hp, attackKind, boss, false)
      const dealt = incidents.damage(e, amount, forward, reactionType, point)
      if (dealt > 0) {
        hits++
        totalDamage += dealt
        if (boss) bossHit = true
      }
    }
  }

  // 3. Meridian Skyport Deck (Boarders & Security Robots — strictly excludes friendly deck crew!)
  if (deckFight?.active && deckFight.stormStrike) {
    const { pct } = computeStormbreakerDamage(100, attackKind, false, false)
    const res = deckFight.stormStrike({
      point,
      radius,
      origin,
      forward,
      coneCos,
      closeR,
      hitSet,
      pct
    })
    if (res?.hits) {
      hits += res.hits
      totalDamage += res.damage || 0
    }
  }

  // 4. Rift Invasion (Infantry, Bikes, Fighters, Relays, plus Boss Capital Cruisers & Rift Core)
  if (invasion?.active && !invasion.won && invasion.stormStrike) {
    const res = invasion.stormStrike({
      point,
      radius,
      origin,
      forward,
      coneCos,
      closeR,
      hitSet,
      directUnit: directHit?.unit || null,
      resolveDamage: target => {
        const boss = isBossTarget(target, 'invasion')
        const fullHp = target.maxHp || target.baseHp || target.hp || 100
        const { amount: flatAmount } = computeStormbreakerDamage(fullHp, attackKind, boss, false)
        // Invasion Relay Towers (780 HP), Rift Core (1320 HP), and Capital Cruisers (2650 HP)
        // use the exact configured Stormbreaker percentage (15% throw / 25% heavy slam) of fullHp!
        const isHeavy = attackKind === 'heavy_lightning' || attackKind === 'charge'
        const cfgPct = isHeavy
          ? (COMBAT_CONFIG.stormbreaker.heavyLightning.normalDamagePct ?? 0.25)
          : (COMBAT_CONFIG.stormbreaker.throw.normalDamagePct ?? 0.15)
        const amount = (target.maxHp || target.kind === 'capital')
          ? Math.max(flatAmount, Math.round(fullHp * cfgPct))
          : flatAmount
        return { amount, boss }
      }
    })
    if (res?.hits) {
      hits += res.hits
      totalDamage += res.damage || 0
      if (res.bossHit) bossHit = true
    }
  }

  return { hits, bossHit, totalDamage }
}
