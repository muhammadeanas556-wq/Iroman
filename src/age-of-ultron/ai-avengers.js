import * as T from 'three'
import { AVENGERS_ROSTER } from './roster.js'
import { cloneAvengerModel } from './assets.js'
import { createCharacterAnimator } from '../char-animator.js'

const V = T.Vector3
const UP = new V(0, 1, 0)
const { sin, cos, atan2, hypot, min, max, abs, random } = Math

function fallbackAvengerMesh(hex, height = 1.85) {
  const g = new T.Group()
  const mat = new T.MeshStandardMaterial({ color: hex, metalness: 0.55, roughness: 0.35 })
  const dark = new T.MeshStandardMaterial({ color: 0x1b2330, metalness: 0.4, roughness: 0.6 })
  const body = new T.Mesh(new T.CapsuleGeometry(0.28, height * 0.45, 6, 10), mat)
  body.position.y = height * 0.52
  g.add(body)
  const head = new T.Mesh(new T.SphereGeometry(0.19, 10, 8), dark)
  head.position.y = height * 0.88
  g.add(head)
  return { scene: g, mats: [mat, dark] }
}

// Independent AI Avengers Squad: spawns the 5 Avengers NOT selected by the player.
// Each AI hero is assigned their own Manhattan battle zone (West Plaza, East Midtown, North Skyline,
// Central Avenue, South Flank) so they fight independent battles across the city simultaneously,
// use signature character abilities + environmental destruction, and rotate to other active zones!
export function createAIAvengers(w, selectedHeroId, { getIronManClone, cityGround, zones = null, destruction = null }) {
  const teammates = []
  const fxBolts = []
  const groundAt = (x, z) => cityGround ? cityGround(x, z) : w.floor

  const defaultZones = zones && zones.length ? zones : [
    { name: 'Midtown Avenue', x: 0, z: 255 },
    { name: 'West Plaza', x: -110, z: 195 },
    { name: 'East Intersection', x: 110, z: 215 },
    { name: 'North Bridge Approach', x: 0, z: 125 }
  ]

  const zoneByHero = {
    hulk: defaultZones[1] || defaultZones[0],
    cap: defaultZones[2] || defaultZones[0],
    thor: defaultZones[3] || defaultZones[0],
    ironman: defaultZones[0],
    widow: defaultZones[2] || defaultZones[0],
    hawkeye: defaultZones[1] || defaultZones[0]
  }

  let slot = 0
  for (const def of AVENGERS_ROSTER) {
    if (def.id === selectedHeroId) continue
    const homeZone = zoneByHero[def.id] || defaultZones[slot % defaultZones.length]
    const sx = homeZone.x + (slot % 2 ? 7 : -7)
    const sz = homeZone.z + (slot < 2 ? 8 : -8)
    const gy = groundAt(sx, sz)

    const g = new T.Group()
    g.name = 'AI_' + def.id
    let built = null
    if (def.id === 'ironman') {
      const m = getIronManClone?.()
      if (m) built = { scene: m, mats: [] }
    } else if (def.modelKey) {
      built = cloneAvengerModel(def.modelKey)
    }
    if (!built) built = fallbackAvengerMesh(def.hex, def.id === 'hulk' ? 2.55 : 1.85)
    g.add(built.scene)

    // Subtle colored tactical aura ring beneath each AI Avenger so the player spots allies instantly
    const ring = new T.Mesh(
      new T.RingGeometry(0.55, 0.72, 20).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: def.hex, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false, toneMapped: false })
    )
    ring.position.y = 0.08
    g.add(ring)
    w.root.add(g)

    const anim = def.id !== 'ironman'
      ? createCharacterAnimator(g, built.scene, { role: def.id, forwardSign: 1, height: def.id === 'hulk' ? 2.55 : 1.9 })
      : null

    const mate = {
      id: def.id,
      name: def.name,
      def,
      group: g,
      model: built.scene,
      anim,
      pos: new V(sx, def.canFly ? gy + 8 + slot * 2 : gy, sz),
      vel: new V(),
      yaw: Math.PI,
      hp: def.maxHp * 2.5,
      maxHp: def.maxHp * 2.5,
      fireCd: 0.6 + slot * 0.25,
      specialCd: 3.5 + slot * 0.7,
      leapT: 0,
      moveSpeed: 0,
      status: 'ENGAGING ' + (homeZone.name || 'SECTOR').toUpperCase(),
      homeZone,
      seed: slot * 1.73,
      target: null
    }
    g.position.copy(mate.pos)
    teammates.push(mate)
    slot++
  }

  // Visual beam / projectile helper for AI Avenger signature attacks (pooled materials by color — zero GC/shader churn)
  const beamGeo = new T.CylinderGeometry(0.06, 0.06, 1, 6).rotateX(Math.PI / 2)
  const beamMatPool = new Map()
  function getBeamMat(color) {
    let m = beamMatPool.get(color)
    if (!m) {
      m = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
      beamMatPool.set(color, m)
    }
    return m
  }
  function spawnAttackFX(from, to, color, life = 0.18, thick = 1) {
    const mesh = new T.Mesh(beamGeo, getBeamMat(color))
    const mid = from.clone().lerp(to, 0.5)
    const len = Math.max(0.2, from.distanceTo(to))
    mesh.position.copy(mid)
    mesh.scale.set(thick, thick, len)
    mesh.lookAt(to)
    w.root.add(mesh)
    fxBolts.push({ mesh, life, max: life })
  }

  function pickBestEnemy(mate, enemies) {
    let best = null, bestScore = Infinity
    for (const u of enemies) {
      if (!u || !u.alive || u.team === 'ally') continue
      const d = mate.pos.distanceTo(u.pos)
      // Favor enemies in this Avenger's assigned combat zone so teammates stay spread across the city
      const hz = mate.homeZone
      const distFromZone = hz ? hypot(u.pos.x - hz.x, u.pos.z - hz.z) : 0
      const isAir = u.pos.y - groundAt(u.pos.x, u.pos.z) > 8
      let weight = d + distFromZone * 0.45
      if (mate.def.canFly && isAir) weight *= 0.52
      if (!mate.def.canFly && isAir && d > 40) weight *= 1.85
      if (u.boss) weight *= 0.82
      // Protect teammates: boost priority of enemies very close to another Avenger
      for (const other of teammates) {
        if (other !== mate && other.pos.distanceToSquared(u.pos) < 81) weight *= 0.78
      }
      if (weight < bestScore) { bestScore = weight; best = u }
    }
    return best
  }

  function performSignatureAttack(mate, target, heavy) {
    const id = mate.id
    const from = mate.pos.clone().add(new V(0, id === 'hulk' ? 1.8 : 1.35, 0))
    const to = target.pos.clone().add(new V(0, (target.height || 2) * 0.5, 0))
    const dir = to.clone().sub(from).normalize()

    if (id === 'ironman') {
      spawnAttackFX(from, to, heavy ? 0x62f0ff : 0xffbd55, heavy ? 0.28 : 0.14, heavy ? 2.4 : 1.1)
      w.hooks.fx?.flash(to, heavy ? 0x62f0ff : 0xffb84d, heavy ? 4.2 : 2.1, 0.12)
      if (heavy) destruction?.applyCharacterImpact?.('ironman_blast', to, dir, 5.5)
      w.hurtUnit(target, heavy ? 24 : 11, { point: to, dir, source: 'ally' })
      mate.status = heavy ? 'UNIBEAM' : 'REPULSORS'
    } else if (id === 'thor') {
      mate.anim?.trigger(heavy ? 'dual_slam' : 'throw', heavy ? 0.6 : 0.42, 'both')
      spawnAttackFX(from, to, 0x62eaff, 0.22, heavy ? 2.5 : 1.5)
      if (heavy) {
        const sky = to.clone().add(new V(0, 34, 0))
        spawnAttackFX(sky, to, 0x9ef6ff, 0.30, 3.2)
        w.hooks.fx?.wave(to, 7.5)
        w.hooks.sound?.thunder?.(false)
        destruction?.applyCharacterImpact?.('thor_lightning', to, dir, 6.2)
      }
      w.hooks.fx?.flash(to, 0x6aeaff, heavy ? 5.5 : 2.6, 0.16)
      w.hurtUnit(target, heavy ? 25 : 14, { point: to, dir, source: 'ally' })
      mate.status = heavy ? 'LIGHTNING' : 'MJOLNIR'
    } else if (id === 'cap') {
      mate.anim?.trigger(heavy ? 'throw' : 'melee', 0.42, heavy ? 'left' : 'right')
      spawnAttackFX(from, to, 0x4ca6ff, 0.18, 1.8)
      w.hooks.fx?.flash(to, 0x68c4ff, 2.5, 0.12)
      if (heavy) destruction?.applyCharacterImpact?.('cap_shield', to, dir, 4.0)
      w.hurtUnit(target, heavy ? 20 : 12, { point: to, dir, source: 'ally' })
      mate.status = heavy ? 'SHIELD THROW' : 'MJOLNIR STRIKE'
    } else if (id === 'hulk') {
      mate.anim?.trigger(heavy ? 'smash' : 'punch', heavy ? 0.62 : 0.38, 'both')
      w.hooks.fx?.wave(to, heavy ? 9.0 : 4.5)
      w.hooks.fx?.flash(to, 0x4eff72, heavy ? 5.0 : 2.5, 0.16)
      if (heavy) destruction?.applyCharacterImpact?.('hulk_smash', to, dir, 7.2)
      w.hurtUnit(target, heavy ? 28 : 16, { point: to, dir, source: 'ally' })
      mate.status = heavy ? 'GAMMA SLAM' : 'HULK SMASH'
    } else if (id === 'widow') {
      mate.anim?.trigger('shoot', 0.22, 'both')
      const gunFrom = mate.anim ? mate.anim.getMuzzleWorld('right') : from
      spawnAttackFX(gunFrom, to, heavy ? 0x4ae6ff : 0xffd26a, 0.12, heavy ? 1.5 : 0.7)
      w.hooks.fx?.flash(to, heavy ? 0x4ae6ff : 0xff5a6e, 2.0, 0.10)
      w.hurtUnit(target, heavy ? 18 : 9, { point: to, dir, source: 'ally' })
      mate.status = heavy ? "WIDOW'S BITE" : 'DUAL PISTOLS'
    } else if (id === 'hawkeye') {
      mate.anim?.trigger('bow', 0.38, 'left')
      const bowFrom = mate.anim ? mate.anim.getMuzzleWorld('left') : from
      spawnAttackFX(bowFrom, to, heavy ? 0xff9438 : 0xc388ff, 0.16, heavy ? 1.6 : 0.9)
      if (heavy) w.hooks.fx?.wave(to, 5.5)
      w.hooks.fx?.flash(to, heavy ? 0xff9438 : 0xc388ff, heavy ? 3.8 : 1.9, 0.13)
      w.hurtUnit(target, heavy ? 22 : 12, { point: to, dir, source: 'ally' })
      mate.status = heavy ? 'EXPLOSIVE ARROW' : 'PRECISION BOW'
    }
  }

  function update(dt, playerPos, time) {
    w.allyUnits = teammates
    const enemies = w.units.filter(u => u.alive && u.team !== 'ally')
    const directive = w.director?.directive || null

    // Update short-lived attack FX beams (pooled materials — never dispose shared mat)
    for (let i = fxBolts.length - 1; i >= 0; i--) {
      const b = fxBolts[i]
      b.life -= dt
      if (b.life <= 0) {
        b.mesh.removeFromParent()
        fxBolts.splice(i, 1)
      } else {
        const s = max(0.15, b.life / b.max)
        b.mesh.scale.x = b.mesh.scale.y = s * 1.2
      }
    }

    for (const mate of teammates) {
      mate.fireCd = max(0, mate.fireCd - dt)
      mate.specialCd = max(0, mate.specialCd - dt)
      mate.scanCd = max(0, (mate.scanCd || 0) - dt)
      // Gentle self-regen so AI teammates stay active across all 4 stages
      mate.hp = min(mate.maxHp, mate.hp + dt * 6)

      if (!mate.target || !mate.target.alive || mate.scanCd <= 0) {
        // Cooperate with Gemini Director: focus Giant Titans when ordered!
        const pool = (directive?.squadOrder === 'FOCUS_TITAN' && enemies.some(e => e.giant))
          ? enemies.filter(e => e.giant)
          : enemies
        mate.target = pickBestEnemy(mate, pool)
        mate.scanCd = 0.28
      }
      const tgt = mate.target

      if (!tgt) {
        // Follow/flank tactical formation around player when sector is clear (never hover aimlessly!)
        mate.status = 'FLANKING FORMATION'
        const angle = mate.seed * 1.15
        const formR = mate.def.canFly ? 14 : 9
        const gx = (playerPos?.x ?? mate.homeZone?.x ?? 0) + cos(angle) * formR
        const gz = (playerPos?.z ?? mate.homeZone?.z ?? 250) + sin(angle) * formR
        const gy = groundAt(gx, gz) + (mate.def.canFly ? 8 + sin(time * 1.4 + mate.seed) * 1.6 : 0)
        const to = new V(gx - mate.pos.x, gy - mate.pos.y, gz - mate.pos.z)
        const dist = to.length()
        if (dist > 1.2) {
          const wantSpd = min(dist * 2.2, mate.def.runSpeed)
          mate.curSpeed = (mate.curSpeed || 0) + (wantSpd - (mate.curSpeed || 0)) * min(1, dt * 6)
          to.multiplyScalar(min(dist, mate.curSpeed * dt) / dist)
          mate.pos.add(to)
          const wantYaw = atan2(to.x, to.z)
          const dYaw = atan2(sin(wantYaw - mate.yaw), cos(wantYaw - mate.yaw))
          mate.yaw += max(-dt * 5.5, min(dt * 5.5, dYaw))
        } else {
          mate.curSpeed = (mate.curSpeed || 0) * max(0, 1 - dt * 8)
        }
      } else {
        const dx = tgt.pos.x - mate.pos.x
        const dz = tgt.pos.z - mate.pos.z
        const horizDist = hypot(dx, dz)
        const idealRange = mate.id === 'hulk' ? 4.2 : mate.id === 'cap' ? 7.5 : mate.id === 'widow' ? 16 : mate.id === 'hawkeye' ? 28 : 22
        const moveSpd = mate.def.canFly ? 22 : mate.def.sprintSpeed * 0.82

        // Teammate-to-teammate separation so squad never clumps or jitters!
        let sepX = 0, sepZ = 0
        for (const other of teammates) {
          if (other === mate) continue
          const sx = mate.pos.x - other.pos.x, sz = mate.pos.z - other.pos.z
          const sd = hypot(sx, sz)
          if (sd > 0.01 && sd < 3.2) { sepX += (sx / sd) * (3.2 - sd) * 2.2; sepZ += (sz / sd) * (3.2 - sd) * 2.2 }
        }

        if (horizDist > idealRange) {
          mate.curSpeed = (mate.curSpeed || 0) + (moveSpd - (mate.curSpeed || 0)) * min(1, dt * 6.5)
          const step = min(horizDist - idealRange * 0.7, mate.curSpeed * dt)
          mate.pos.x += (dx / max(0.01, horizDist)) * step + sepX * dt
          mate.pos.z += (dz / max(0.01, horizDist)) * step + sepZ * dt
        } else if (horizDist < idealRange * 0.45 && mate.id !== 'hulk') {
          const sx = -dz / max(0.01, horizDist), sz = dx / max(0.01, horizDist)
          const sign = sin(time * 0.8 + mate.seed) >= 0 ? 1 : -1
          mate.pos.x += (sx * sign * 5.5 + sepX) * dt
          mate.pos.z += (sz * sign * 5.5 + sepZ) * dt
        } else {
          mate.curSpeed = (mate.curSpeed || 0) * max(0, 1 - dt * 8)
          mate.pos.x += sepX * dt; mate.pos.z += sepZ * dt
        }

        const gFloor = groundAt(mate.pos.x, mate.pos.z)
        if (mate.def.canFly) {
          const wantY = max(gFloor + 5, tgt.pos.y + 3 + sin(time * 2.1 + mate.seed) * 2.2)
          mate.pos.y += (wantY - mate.pos.y) * min(1, dt * 3.5)
        } else {
          if (mate.id === 'hulk' && horizDist > 12 && mate.leapT <= 0) mate.leapT = 0.7
          if (mate.leapT > 0) {
            mate.leapT = max(0, mate.leapT - dt)
            mate.pos.y = gFloor + sin((mate.leapT / 0.7) * Math.PI) * 5.5
          } else {
            mate.pos.y = gFloor
          }
        }

        // Smooth angular turn-in-place (zero yaw jitter!)
        const wantYaw = atan2(dx, dz)
        const dYaw = atan2(sin(wantYaw - mate.yaw), cos(wantYaw - mate.yaw))
        mate.yaw += max(-dt * 7.5, min(dt * 7.5, dYaw))

        const attackReach = mate.id === 'hulk' ? 7.5 : mate.id === 'cap' ? 22 : mate.id === 'widow' ? 32 : 52
        if (horizDist <= attackReach) {
          if (mate.specialCd <= 0) {
            mate.specialCd = 4.2 + random() * 2.4
            mate.fireCd = 0.9
            performSignatureAttack(mate, tgt, true)
          } else if (mate.fireCd <= 0) {
            mate.fireCd = mate.id === 'widow' ? 0.55 : mate.id === 'hawkeye' ? 0.85 : 1.05 + random() * 0.4
            performSignatureAttack(mate, tgt, false)
          }
        } else {
          mate.status = mate.def.canFly ? 'INTERCEPTING' : 'ADVANCING'
        }
      }

      const prevX = mate.pos.x, prevZ = mate.pos.z
      mate.group.position.copy(mate.pos)
      mate.group.rotation.y = mate.yaw
      const spd = hypot(mate.pos.x - (mate._px ?? prevX), mate.pos.z - (mate._pz ?? prevZ)) / max(0.008, dt)
      mate._px = mate.pos.x; mate._pz = mate.pos.z
      if (mate.anim) {
        mate.anim.update(dt, {
          alive: true,
          speed: spd,
          sprint: spd > mate.def.runSpeed * 1.15 ? 1 : 0,
          flying: mate.def.canFly,
          airborne: mate.leapT > 0,
          vy: mate.leapT > 0.35 ? 6 : -6,
          yaw: mate.yaw
        })
      } else {
        mate.model.position.y = mate.def.canFly ? sin(time * 3.4 + mate.seed) * 0.18 : abs(sin(time * 7 + mate.seed)) * 0.06
      }
    }
  }

  function statusList() {
    return teammates.map(m => ({ id: m.id, name: m.name, hp: m.hp, maxHp: m.maxHp, status: m.status }))
  }

  function dispose() {
    for (const m of teammates) m.group.removeFromParent()
    for (const b of fxBolts) { b.mesh.removeFromParent(); b.mesh.material.dispose() }
    teammates.length = 0
    fxBolts.length = 0
  }

  return { update, statusList, teammates, dispose }
}
