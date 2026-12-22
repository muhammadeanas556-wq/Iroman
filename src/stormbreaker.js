import * as T from 'three'
import { getStormbreakerTemplate } from './mark85.js'

const V = T.Vector3
const UP = new V(0, 1, 0)

// Thor's Stormbreaker boomerang & lightning power (exclusive to Suit 32: Mark 85 Stormbreaker).
// Press [0] (or tap mobile Storm button) to hurl the spinning 3D axe crackling with blue Thor
// lightning; press [0] again to recall early, or let it smash targets and boomerang back to hand!
export function createStormbreaker(scene, { hero, fx, sound, aimTrace, breakAt, debris, incidents, kick, notify }) {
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
    mesh.scale.setScalar(1.06)
    // Align axe blade with forward (-Z) spin plane.
    mesh.rotation.y = Math.PI / 2
    spinGroup.add(mesh)
    modelMounted = true
  }

  // Electric blue Thor aura + dynamic light around the flying axe.
  const coreGlow = new T.Mesh(
    new T.SphereGeometry(0.42, 14, 10),
    new T.MeshBasicMaterial({
      color: 0x5be4ff,
      transparent: true,
      opacity: 0.55,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  )
  coreGlow.scale.set(0.9, 1.35, 0.9)
  root.add(coreGlow)

  const light = new T.PointLight(0x52dcff, 0, 28)
  root.add(light)

  // Jagged 3D lightning bolts: halo arcs around the axe + electric tail trail + strike arcs.
  const MAX_SEGS = 96
  const boltPos = new Float32Array(MAX_SEGS * 2 * 3)
  const boltGeo = new T.BufferGeometry()
  boltGeo.setAttribute('position', new T.BufferAttribute(boltPos, 3).setUsage(T.DynamicDrawUsage))
  const boltMat = new T.LineBasicMaterial({
    color: 0x8ef3ff,
    transparent: true,
    opacity: 0.95,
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
  const CORE_SEGS = 48
  const corePos = new Float32Array(CORE_SEGS * 2 * 3)
  const coreGeo = new T.BufferGeometry()
  coreGeo.setAttribute('position', new T.BufferAttribute(corePos, 3).setUsage(T.DynamicDrawUsage))
  const coreMat = new T.LineBasicMaterial({
    color: 0xf0fdff,
    transparent: true,
    opacity: 0.92,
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
  const nextPos = new V()
  const handPos = new V()
  const toHand = new V()
  const tmpA = new V()
  const tmpB = new V()
  const tmpC = new V()
  const trail = Array.from({ length: 12 }, () => new V())
  let trailCount = 0

  // Short-lived lightning strike bursts (e.g. sky-to-target or impact chain bolts).
  const bursts = []

  let state = 'held' // 'held' | 'out' | 'return'
  let age = 0
  let travelled = 0
  let cooldown = 0
  let hitTick = 0
  let pierceCount = 0
  let flashTimer = 0
  let segCursor = 0
  let coreCursor = 0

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

  function spawnLightningBurst(center, skyStrike = false) {
    bursts.push({
      center: center.clone(),
      life: skyStrike ? 0.26 : 0.16,
      max: skyStrike ? 0.26 : 0.16,
      skyStrike
    })
    if (bursts.length > 6) bursts.shift()
  }

  function thunderStrike(point, normal, direction, heavy = false) {
    const n = normal || UP
    const radius = heavy ? 13.5 : 10.5
    fx.wave(point, radius)
    fx.flash(point, 0x62e8ff, heavy ? 11.5 : 8.5, 0.22)
    fx.flash(point, 0xe8fdff, heavy ? 5.5 : 4.0, 0.12)
    fx.hit(point, n, heavy ? 1.45 : 1.05)
    spawnLightningBurst(point, heavy)
    if (breakAt(point, radius, direction)) {
      debris?.hit(point, n, heavy ? 1.45 : 1.0, heavy)
    }
    if (incidents?.active) {
      incidents.area(point, radius, heavy ? 135 : 95, direction, 'shock')
    }
    sound.impact(heavy)
    kick?.(heavy ? 0.16 : 0.08, heavy ? 0.42 : 0.2)
  }

  function trigger(origin, aimDir, targetPoint = null) {
    ensureModel()
    if (state === 'out') {
      // Recall Stormbreaker early!
      state = 'return'
      age = 0
      sound.combat('charge')
      fx.flash(pos, 0x6ae8ff, 5.2, 0.14)
      spawnLightningBurst(pos, false)
      notify?.('Stormbreaker returning', 0.9)
      return true
    }
    if (state !== 'held' || cooldown > 0) return false

    const start = hero.mark85?.handWorldPos ? hero.mark85.handWorldPos(pos) : pos.copy(origin)
    if (targetPoint) {
      dir.copy(targetPoint).sub(start)
      if (dir.lengthSq() < 1) dir.copy(aimDir)
      else dir.normalize()
    } else {
      dir.copy(aimDir).normalize()
    }

    // Step slightly forward of the palm so it launches cleanly without clipping self.
    pos.addScaledVector(dir, 0.55)
    root.position.copy(pos)
    root.lookAt(tmpA.copy(pos).add(dir))
    spinGroup.rotation.set(0, 0, 0)
    root.visible = true

    hero.mark85?.setStormbreakerHeld?.(false)
    state = 'out'
    age = 0
    travelled = 0
    hitTick = 0
    pierceCount = 0
    flashTimer = 0
    trailCount = 1
    trail[0].copy(pos)

    fx.flash(pos, 0x64e8ff, 5.5, 0.16)
    fx.flash(pos, 0xf0feff, 2.8, 0.09)
    spawnLightningBurst(pos, false)
    sound.combat('charge')
    sound.impact(false, 'salvo')
    kick?.(0.08, 0.22)
    return true
  }

  function catchAxe() {
    state = 'held'
    cooldown = 0.45
    root.visible = false
    light.intensity = 0
    trailCount = 0
    hero.mark85?.setStormbreakerHeld?.(true)
    const hp = hero.mark85?.handWorldPos ? hero.mark85.handWorldPos(handPos) : handPos.copy(pos)
    fx.flash(hp, 0x66eaff, 5.2, 0.16)
    fx.flash(hp, 0xf2feff, 2.6, 0.09)
    spawnLightningBurst(hp, false)
    sound.combat('absorb')
    kick?.(0.065, 0.16)
  }

  function update(dt) {
    if (cooldown > 0) cooldown = Math.max(0, cooldown - dt)
    segCursor = 0
    coreCursor = 0

    if (state !== 'held') {
      ensureModel()
      age += dt
      hitTick = Math.max(0, hitTick - dt)
      flashTimer -= dt

      if (state === 'out') {
        const speed = 98
        const stepDist = speed * dt
        const hit = aimTrace ? aimTrace(pos, dir, stepDist + 0.95, 0.45, true) : null

        if (hit) {
          pos.copy(hit.point)
          const isEnemy = !!(hit.enemy || hit.unit || hit.mission || hit.boss)
          thunderStrike(pos, hit.normal, dir, !isEnemy || pierceCount >= 2)
          pierceCount++
          if (!isEnemy || pierceCount >= 3) {
            state = 'return'
            age = 0
          } else {
            // Pierce right through weak enemies crackling with lightning!
            pos.addScaledVector(dir, 1.35)
            travelled += hit.distance + 1.35
          }
        } else {
          pos.addScaledVector(dir, stepDist)
          travelled += stepDist
          // Periodic lightning zap against nearby mission/patrol enemies during flight.
          if (hitTick <= 0) {
            const zapped = breakAt(pos, 4.6, dir, true) + (incidents?.active ? incidents.area(pos, 5.2, 65, dir, 'shock') : 0)
            if (zapped > 0) {
              hitTick = 0.11
              thunderStrike(pos, UP, dir, false)
            }
          }
        }

        if (travelled >= 115 || age >= 1.25) {
          state = 'return'
          age = 0
          sound.combat('charge')
        }
      } else if (state === 'return') {
        const target = hero.mark85?.handWorldPos ? hero.mark85.handWorldPos(handPos) : hero.palms[1].getWorldPosition(handPos)
        toHand.subVectors(target, pos)
        const dist = toHand.length()
        const speed = Math.min(165, 112 + age * 45)
        const stepDist = speed * dt

        if (dist <= Math.max(3.2, stepDist * 1.15) || age >= 2.2) {
          catchAxe()
        } else {
          dir.copy(toHand).divideScalar(dist)
          nextPos.copy(pos).addScaledVector(dir, stepDist)
          // Zap enemies along the return boomerang path!
          if (hitTick <= 0) {
            const zapped = breakAt(nextPos, 5.0, dir, true) + (incidents?.active ? incidents.area(nextPos, 5.5, 75, dir, 'shock') : 0)
            if (zapped > 0) {
              hitTick = 0.12
              fx.flash(nextPos, 0x62e8ff, 6.2, 0.14)
              fx.wave(nextPos, 7.5)
              spawnLightningBurst(nextPos, false)
              sound.combat('hit')
            }
          }
          pos.copy(nextPos)
        }
      }

      if (state !== 'held') {
        root.position.copy(pos)
        root.lookAt(tmpA.copy(pos).add(dir))
        // Iconic end-over-end Thor Stormbreaker spin!
        spinGroup.rotation.x -= dt * (state === 'return' ? 30 : 25)
        spinGroup.rotation.z = Math.sin(age * 16) * 0.16
        coreGlow.material.opacity = 0.42 + 0.22 * Math.sin(age * 42)
        light.intensity = 32 + 16 * Math.sin(age * 55)

        if (flashTimer <= 0) {
          flashTimer = 0.045
          fx.flash(pos, 0x5be4ff, 2.8, 0.085)
        }

        // Update lightning trail history.
        trail.unshift(trail.pop().copy(pos))
        trailCount = Math.min(trail.length, trailCount + 1)

        // 1. Electric trail lightning streaming behind Stormbreaker.
        for (let i = 0; i < trailCount - 1; i++) {
          addJaggedBolt(trail[i], trail[i + 1], 2, 0.42 + i * 0.08, i < 5)
        }

        // 2. Crackling Thor aura lightning arcs around the spinning axe.
        for (let k = 0; k < 5; k++) {
          const ang = age * 28 + k * 1.256
          tmpA.set(
            pos.x + Math.cos(ang) * 0.55,
            pos.y + Math.sin(ang * 1.4) * 0.55,
            pos.z + Math.sin(ang) * 0.55
          )
          tmpB.set(
            pos.x + (Math.random() - 0.5) * 2.6,
            pos.y + (Math.random() - 0.5) * 2.6,
            pos.z + (Math.random() - 0.5) * 2.6
          )
          addJaggedBolt(tmpA, tmpB, 3, 0.55, k < 2)
        }
      }
    }

    // 3. Active impact / sky lightning strike bursts.
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i]
      b.life -= dt
      if (b.life <= 0) {
        bursts.splice(i, 1)
        continue
      }
      if (b.skyStrike) {
        // Dramatic Thor lightning bolt slamming down from the sky onto the impact!
        tmpC.set(b.center.x + (Math.random() - 0.5) * 3, b.center.y + 38, b.center.z + (Math.random() - 0.5) * 3)
        addJaggedBolt(tmpC, b.center, 8, 2.2, true)
      }
      for (let k = 0; k < 4; k++) {
        const a = Math.random() * Math.PI * 2
        const r = b.skyStrike ? 7.5 : 3.4
        tmpC.set(
          b.center.x + Math.cos(a) * r,
          b.center.y + (Math.random() - 0.3) * r * 0.8,
          b.center.z + Math.sin(a) * r
        )
        addJaggedBolt(b.center, tmpC, 4, b.skyStrike ? 1.3 : 0.65, k < 2)
      }
    }

    boltGeo.setDrawRange(0, segCursor * 2)
    boltGeo.attributes.position.needsUpdate = true
    bolts.visible = segCursor > 0

    coreGeo.setDrawRange(0, coreCursor * 2)
    coreGeo.attributes.position.needsUpdate = true
    coreBolts.visible = coreCursor > 0
  }

  function reset() {
    state = 'held'
    cooldown = 0
    age = 0
    travelled = 0
    trailCount = 0
    bursts.length = 0
    root.visible = false
    bolts.visible = false
    coreBolts.visible = false
    light.intensity = 0
    hero.mark85?.setStormbreakerHeld?.(true)
  }

  return {
    trigger,
    update,
    reset,
    get state() { return state },
    get active() { return state !== 'held' },
    get cooldown() { return cooldown }
  }
}
