import * as T from 'three'

const V = T.Vector3
const { sin, cos, random, PI, min, max } = Math

// Pooled, zero-leak street & character-based destruction system for Mission 13: AGE OF ULTRON.
// Renders visible Manhattan invasion damage (cracked asphalt craters, scorch marks, broken barriers,
// overturned burning vehicles, scattered rubble, electrical arcs) and responds dynamically to
// Hulk's seismic smashes, Thor's lightning strikes, Iron Man's explosions, Cap's vibranium impacts,
// Black Widow's EMPs, and Hawkeye's explosive arrows — with strict caps so it NEVER crashes or leaks.
export function createBattlefieldDestruction(w, { cityGround, breakAt, debris }) {
  const root = new T.Group()
  root.name = 'AgeOfUltronDestruction'
  w.root.add(root)

  const groundAt = (x, z) => (cityGround ? cityGround(x, z) : w.floor)

  // Shared geometries & materials (pooled once, zero per-impact allocation!)
  const craterGeo = new T.CircleGeometry(1, 18).rotateX(-PI / 2)
  const ringGeo = new T.RingGeometry(0.68, 1.04, 18).rotateX(-PI / 2)
  const rubbleGeo = new T.DodecahedronGeometry(0.45, 0)
  const barrierGeo = new T.BoxGeometry(2.4, 0.85, 0.55)
  const carBodyGeo = new T.BoxGeometry(2.0, 0.85, 4.2)
  const carCabGeo = new T.BoxGeometry(1.75, 0.62, 2.1)
  const poleGeo = new T.CylinderGeometry(0.08, 0.11, 5.4, 6)

  const matCraterDark = new T.MeshBasicMaterial({
    color: 0x0b0c10, transparent: true, opacity: 0.78,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  })
  const matCrackSeismic = new T.MeshBasicMaterial({
    color: 0x5c4a38, transparent: true, opacity: 0.72,
    depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
  })
  const matElectricBurn = new T.MeshBasicMaterial({
    color: 0x5ceeff, transparent: true, opacity: 0.82, blending: T.AdditiveBlending,
    depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4
  })
  const matFireBurn = new T.MeshBasicMaterial({
    color: 0xff7a2e, transparent: true, opacity: 0.75, blending: T.AdditiveBlending,
    depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4
  })
  const matRubble = new T.MeshStandardMaterial({ color: 0x62666d, roughness: 0.92, metalness: 0.08 })
  const matBarrier = new T.MeshStandardMaterial({ color: 0x8e8a7d, roughness: 0.88, metalness: 0.05 })
  const matWreck = new T.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.72, metalness: 0.45 })
  const matTaxi = new T.MeshStandardMaterial({ color: 0xb88c1e, roughness: 0.65, metalness: 0.35 })
  const matSteel = new T.MeshStandardMaterial({ color: 0x4b515b, roughness: 0.55, metalness: 0.72 })

  const isMob = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && globalThis.innerWidth < 1024))
  const MAX_CRATERS = isMob ? 14 : 28
  const MAX_CHUNKS = isMob ? 18 : 36
  const craters = []
  const dynamicChunks = []
  const fires = []
  const extraDisposables = []
  const flameGeo = new T.ConeGeometry(0.65, 1.8, 7)
  const flameMat = new T.MeshBasicMaterial({ color: 0xff6e22, transparent: true, opacity: 0.78, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })

  // Spawn initial Manhattan invasion street destruction across all 4 combat zones!
  function seedInitialStreetDamage(zones) {
    // 1. Scattered rubble clusters (single InstancedMesh -> 1 draw call!)
    const RUBBLE_COUNT = isMob ? 64 : 120
    const inst = new T.InstancedMesh(rubbleGeo, matRubble, RUBBLE_COUNT)
    extraDisposables.push(inst)
    const dummy = new T.Object3D()
    for (let i = 0; i < RUBBLE_COUNT; i++) {
      const z = zones[i % zones.length]
      const ang = random() * PI * 2
      const dist = 4 + random() * 34
      const x = z.x + cos(ang) * dist
      const zp = z.z + sin(ang) * dist
      const gy = groundAt(x, zp)
      const s = 0.45 + random() * 1.35
      dummy.position.set(x, gy + s * 0.22, zp)
      dummy.scale.set(s * (0.8 + random() * 0.5), s * (0.45 + random() * 0.55), s * (0.8 + random() * 0.5))
      dummy.rotation.set(random() * 3, random() * 6, random() * 3)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.receiveShadow = true
    root.add(inst)

    // 2. Overturned/damaged taxis, broken road barriers, bent streetlights, and initial craters per zone
    zones.forEach((zone, zi) => {
      // Road crater right in each combat zone
      addCrater(new V(zone.x + (zi % 2 ? 4 : -4), groundAt(zone.x, zone.z), zone.z - 5), 4.6, 'blast')
      addCrater(new V(zone.x - (zi % 2 ? 6 : -5), groundAt(zone.x, zone.z), zone.z + 9), 3.4, 'seismic')

      // Overturned smoking damaged vehicle
      const vx = zone.x + (zi % 2 ? -8 : 8)
      const vz = zone.z + (zi % 2 ? 6 : -7)
      const gy = groundAt(vx, vz)
      const wreck = new T.Group()
      wreck.position.set(vx, gy + 0.52, vz)
      wreck.rotation.set(0.22, zi * 1.3 + 0.4, zi % 2 ? 2.65 : -0.45)
      const b = new T.Mesh(carBodyGeo, zi % 2 === 0 ? matTaxi : matWreck)
      const c = new T.Mesh(carCabGeo, matWreck)
      c.position.set(0, 0.62, -0.2)
      wreck.add(b, c)
      root.add(wreck)

      // Flickering flame plume on wrecked car (shared geometry & material = zero leak!)
      const flame = new T.Mesh(flameGeo, flameMat)
      flame.position.set(vx, gy + 1.35, vz)
      root.add(flame)
      fires.push({ mesh: flame, wreck, x: vx, z: vz, seed: zi * 2.1 })

      // Broken road barriers & toppled streetlight
      for (let k = 0; k < 2; k++) {
        const bx = zone.x + (k ? 11 : -11)
        const bz = zone.z + (k ? -12 : 12)
        const bar = new T.Mesh(barrierGeo, matBarrier)
        bar.position.set(bx, groundAt(bx, bz) + 0.4, bz)
        bar.rotation.set((random() - 0.5) * 0.35, random() * PI, (random() - 0.5) * 0.35)
        root.add(bar)
      }
      const px = zone.x + (zi % 2 ? 9 : -9)
      const pz = zone.z - 14
      const pole = new T.Mesh(poleGeo, matSteel)
      pole.position.set(px, groundAt(px, pz) + 0.9, pz)
      pole.rotation.set(1.18, zi * 0.9, 0.35)
      root.add(pole)
    })
  }

  function addCrater(point, radius = 4.2, style = 'blast') {
    try {
      const gy = groundAt(point.x, point.z)
      let entry = null
      if (craters.length >= MAX_CRATERS) {
        entry = craters.shift()
      } else {
        const g = new T.Group()
        const base = new T.Mesh(craterGeo, matCraterDark)
        const rim = new T.Mesh(ringGeo, matCrackSeismic)
        const glow = new T.Mesh(ringGeo, matFireBurn)
        g.add(base, rim, glow)
        root.add(g)
        entry = { group: g, base, rim, glow, glowLife: 0, glowMax: 1 }
      }
      entry.group.position.set(point.x, gy + 0.06, point.z)
      entry.group.rotation.y = random() * PI * 2
      entry.base.scale.setScalar(radius)
      entry.rim.scale.setScalar(radius * 1.12)
      entry.glow.scale.setScalar(radius * 0.85)
      entry.glow.visible = style === 'lightning' || style === 'blast'
      entry.glow.material = style === 'lightning' ? matElectricBurn : matFireBurn
      entry.glowLife = style === 'lightning' ? 2.8 : style === 'blast' ? 3.2 : 0
      entry.glowMax = max(0.1, entry.glowLife)
      craters.push(entry)
    } catch {}
  }

  function burstRubble(point, count = 6, power = 12) {
    try {
      const n = min(count, 8)
      for (let i = 0; i < n; i++) {
        let ch = null
        if (dynamicChunks.length >= MAX_CHUNKS) {
          ch = dynamicChunks.shift()
        } else {
          const m = new T.Mesh(rubbleGeo, matRubble)
          root.add(m)
          ch = { mesh: m, vel: new V(), spin: new V(), life: 0 }
        }
        const ang = random() * PI * 2
        const spd = power * (0.45 + random() * 0.7)
        ch.mesh.position.set(point.x + cos(ang) * 0.8, point.y + 0.5, point.z + sin(ang) * 0.8)
        ch.mesh.scale.setScalar(0.45 + random() * 0.75)
        ch.mesh.visible = true
        ch.vel.set(cos(ang) * spd, power * (0.55 + random() * 0.55), sin(ang) * spd)
        ch.spin.set((random() - 0.5) * 9, (random() - 0.5) * 9, (random() - 0.5) * 9)
        ch.life = 2.6 + random() * 1.4
        dynamicChunks.push(ch)
      }
    } catch {}
  }

  // Character-specific environmental destruction API:
  // kind: 'hulk_smash' | 'thor_lightning' | 'ironman_blast' | 'cap_shield' | 'widow_emp' | 'hawkeye_blast'
  function applyCharacterImpact(kind, point, dir = null, radius = 6.5) {
    if (!point) return
    try {
      const p = point.clone()
      if (kind === 'hulk_smash') {
        addCrater(p, max(4.5, radius * 0.72), 'seismic')
        burstRubble(p, 8, 16)
        if (breakAt?.(p, radius * 1.05, dir || new V(0, -1, 0), false, 'stormbreaker_env')) {
          debris?.hit?.(p, new V(0, 1, 0), 1.4, true)
        }
      } else if (kind === 'thor_lightning') {
        addCrater(p, max(4.2, radius * 0.68), 'lightning')
        burstRubble(p, 6, 13)
        if (breakAt?.(p, radius * 0.95, dir || new V(0, -1, 0), false, 'stormbreaker_env')) {
          debris?.hit?.(p, new V(0, 1, 0), 1.25, true)
        }
      } else if (kind === 'ironman_blast' || kind === 'hawkeye_blast') {
        addCrater(p, max(3.6, radius * 0.62), 'blast')
        burstRubble(p, 5, 14)
        if (breakAt?.(p, radius * 0.9, dir || new V(0, 0, -1), false, 'stormbreaker_env')) {
          debris?.hit?.(p, new V(0, 1, 0), 1.15, true)
        }
      } else if (kind === 'cap_shield') {
        addCrater(p, 2.5, 'seismic')
        burstRubble(p, 4, 10)
        if (breakAt?.(p, 4.2, dir || new V(0, 0, -1), false, 'stormbreaker_env')) {
          debris?.hit?.(p, new V(0, 1, 0), 0.85, false)
        }
      } else if (kind === 'widow_emp') {
        addCrater(p, 3.0, 'lightning')
      }
    } catch (err) {
      console.warn('Battlefield destruction recovered:', err)
    }
  }

  function update(dt, time) {
    for (const f of fires) {
      const s = 0.85 + 0.25 * sin(time * 11 + f.seed)
      f.mesh.scale.set(s, 0.9 + 0.3 * cos(time * 14 + f.seed), s)
      if (f.wreck) {
        const gy = groundAt(f.x, f.z)
        f.wreck.position.y = gy + 0.52
        f.mesh.position.y = gy + 1.35
      }
    }
    for (const c of craters) {
      if (c.glowLife > 0) {
        c.glowLife = max(0, c.glowLife - dt)
        c.glow.visible = c.glowLife > 0
      }
    }
    for (let i = dynamicChunks.length - 1; i >= 0; i--) {
      const ch = dynamicChunks[i]
      ch.life -= dt
      if (ch.life <= 0) {
        ch.mesh.visible = false
        continue
      }
      ch.vel.y -= 26 * dt
      ch.mesh.position.addScaledVector(ch.vel, dt)
      ch.mesh.rotation.x += ch.spin.x * dt
      ch.mesh.rotation.y += ch.spin.y * dt
      ch.mesh.rotation.z += ch.spin.z * dt
      const gy = groundAt(ch.mesh.position.x, ch.mesh.position.z) + 0.25
      if (ch.mesh.position.y < gy) {
        ch.mesh.position.y = gy
        ch.vel.y *= -0.32
        ch.vel.x *= 0.65
        ch.vel.z *= 0.65
      }
    }
  }

  function dispose() {
    root.removeFromParent()
    for (const inst of extraDisposables) inst.dispose?.()
    extraDisposables.length = 0
    for (const g of [craterGeo, ringGeo, rubbleGeo, barrierGeo, carBodyGeo, carCabGeo, poleGeo, flameGeo]) g.dispose()
    for (const m of [matCraterDark, matCrackSeismic, matElectricBurn, matFireBurn, matRubble, matBarrier, matWreck, matTaxi, matSteel, flameMat]) m.dispose()
    root.clear()
    craters.length = 0
    dynamicChunks.length = 0
    fires.length = 0
  }

  return { seedInitialStreetDamage, addCrater, burstRubble, applyCharacterImpact, update, dispose, get craterCount() { return craters.length } }
}
