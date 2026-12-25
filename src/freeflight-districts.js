import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { detectDeviceProfile } from './device-tier.js'

const V = T.Vector3
const { min, max, abs, sin, cos, random, PI } = Math

// Two new Free Flight waterfront districts placed cleanly across the bay/river
// without touching or overlapping any existing Manhattan building, bridge, pier, or mission.
export const FREEFLIGHT_DISTRICTS = [
  {
    id: 'brickell_miami',
    name: 'Brickell Miami',
    pos: [-1450, 0, -180],
    halfX: 390,
    halfZ: 360,
    maxY: 265
  },
  {
    id: 'midtown_manhattan',
    name: 'Midtown Manhattan',
    pos: [1520, 0, -240],
    halfX: 525,
    halfZ: 470,
    maxY: 300
  }
]

function rayAABB(o, d, maxT, b, r = 0) {
  let tmin = 0, tmax = maxT, hitAxis = 0, hitSign = 1
  for (let a = 0; a < 3; a++) {
    const ov = a === 0 ? o.x : a === 1 ? o.y : o.z
    const dv = a === 0 ? d.x : a === 1 ? d.y : d.z
    const lo = b[a] - r, hi = b[a + 3] + r
    if (abs(dv) < 1e-8) {
      if (ov < lo || ov > hi) return null
      continue
    }
    const inv = 1 / dv
    let t1 = (lo - ov) * inv
    let t2 = (hi - ov) * inv
    let sign = -1
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; sign = 1 }
    if (t1 > tmin) { tmin = t1; hitAxis = a; hitSign = sign }
    if (t2 < tmax) tmax = t2
    if (tmin > tmax) return null
  }
  const n = new V(hitAxis === 0 ? hitSign : 0, hitAxis === 1 ? hitSign : 0, hitAxis === 2 ? hitSign : 0)
  return { distance: tmin, normal: n }
}

function boxDistSq(b, x, y, z) {
  const dx = max(0, b[0] - x, x - b[3])
  const dy = max(0, b[1] - y, y - b[4])
  const dz = max(0, b[2] - z, z - b[5])
  return dx * dx + dy * dy + dz * dz
}

export function createFreeFlightDistricts(scene, hooks = {}) {
  const hw = detectDeviceProfile()
  const isLight = hw.tier === 'low' || hw.isMobile
  const root = new T.Group()
  root.name = 'FreeFlightDistricts'
  scene.add(root)

  const loader = typeof document !== 'undefined'
    ? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    : null

  // Shared pooled falling debris InstancedMesh (1 draw call, strict real gravity, zero floating!)
  const MAX_SHARDS = isLight ? 48 : 120
  const shardGeo = new T.DodecahedronGeometry(0.65, 0)
  const shardMat = new T.MeshStandardMaterial({ color: 0x5c6068, roughness: 0.88, metalness: 0.16 })
  const shardMesh = new T.InstancedMesh(shardGeo, shardMat, MAX_SHARDS)
  shardMesh.frustumCulled = false
  shardMesh.count = 0
  root.add(shardMesh)
  const shards = []
  const dummy = new T.Object3D()

  // Pooled burning rubble fires (anchored strictly on street y=0, zero floating!)
  const MAX_FIRES = isLight ? 6 : 12
  const fireGeo = new T.ConeGeometry(1.1, 3.2, 6)
  const fireMat = new T.MeshBasicMaterial({
    color: 0xff6e20, transparent: true, opacity: 0.78,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false
  })
  const fires = []

  function spawnShards(point, count, spread = 12) {
    const n = isLight ? Math.ceil(count * 0.5) : count
    for (let i = 0; i < n; i++) {
      if (shards.length >= MAX_SHARDS) shards.shift()
      const ang = random() * PI * 2
      const spd = 4 + random() * spread
      const sc = 0.55 + random() * 1.15
      shards.push({
        x: point.x + (random() - 0.5) * 3.5,
        y: max(0.5, point.y + (random() - 0.5) * 2.5),
        z: point.z + (random() - 0.5) * 3.5,
        vx: cos(ang) * spd,
        vy: 3.5 + random() * 9.5,
        vz: sin(ang) * spd,
        rx: random() * 6, ry: random() * 6, rz: random() * 6,
        drx: (random() - 0.5) * 7, dry: (random() - 0.5) * 7, drz: (random() - 0.5) * 7,
        sc,
        halfH: sc * 0.42,
        settled: false,
        life: 16
      })
    }
  }

  function spawnFire(x, z, scale = 1) {
    if (fires.length >= MAX_FIRES) {
      const old = fires.shift()
      old.mesh.removeFromParent()
    }
    const m = new T.Mesh(fireGeo, fireMat)
    m.position.set(x, 1.4 * scale, z)
    m.scale.setScalar(scale)
    root.add(m)
    fires.push({ mesh: m, scale, seed: random() * 12, life: 22 })
  }

  const states = FREEFLIGHT_DISTRICTS.map(def => {
    const group = new T.Group()
    group.name = def.id
    group.position.set(def.pos[0], def.pos[1], def.pos[2])
    group.visible = false
    root.add(group)

    // Solid island foundation slab under the district so streets sit cleanly at y = 0
    const slab = new T.Mesh(
      new T.BoxGeometry(def.halfX * 2 + 24, 6, def.halfZ * 2 + 24),
      new T.MeshStandardMaterial({ color: 0x2f353d, roughness: 0.92, metalness: 0.05 })
    )
    slab.position.set(0, -3.02, 0)
    slab.receiveShadow = !isLight
    group.add(slab)

    const outerBox = [
      def.pos[0] - def.halfX - 20, -6, def.pos[2] - def.halfZ - 20,
      def.pos[0] + def.halfX + 20, def.maxY + 12, def.pos[2] + def.halfZ + 20
    ]
    const groundBox = [
      def.pos[0] - def.halfX - 12, -6, def.pos[2] - def.halfZ - 12,
      def.pos[0] + def.halfX + 12, 0, def.pos[2] + def.halfZ + 12
    ]
    return {
      def,
      group,
      outerBox,
      groundBox,
      buildings: [], // Destructible building entries with AABB, mesh, hp, collapse state
      loaded: false,
      loading: false,
      failed: false
    }
  })

  function registerBuildingsFromScene(st, model) {
    model.updateMatrixWorld(true)
    const tmpBox = new T.Box3()
    const ox = st.def.pos[0], oy = st.def.pos[1], oz = st.def.pos[2]
    let bid = 0

    model.traverse(o => {
      if (!o.isMesh) return
      o.castShadow = !isLight
      o.receiveShadow = !isLight
      o.frustumCulled = true
      if (isLight && o.material) {
        for (const m of [].concat(o.material)) {
          if (!m) continue
          for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) {
            if (m[slot]) m[slot].anisotropy = 1
          }
        }
      }
      tmpBox.setFromObject(o)
      const h = tmpBox.max.y - tmpBox.min.y
      const wx = tmpBox.max.x - tmpBox.min.x
      const wz = tmpBox.max.z - tmpBox.min.z
      if (h >= 3.5 && wx >= 1.8 && wz >= 1.8 && wx < 280 && wz < 280) {
        const maxHp = Math.round(min(260, max(55, h * 1.45)))
        st.buildings.push({
          id: `${st.def.id}:${bid++}`,
          mesh: o,
          origY: o.position.y,
          origRotX: o.rotation.x,
          origRotZ: o.rotation.z,
          box: [
            tmpBox.min.x + ox, tmpBox.min.y + oy, tmpBox.min.z + oz,
            tmpBox.max.x + ox, tmpBox.max.y + oy, tmpBox.max.z + oz
          ],
          origMaxY: tmpBox.max.y + oy,
          origMinY: tmpBox.min.y + oy,
          height: h,
          cx: (tmpBox.min.x + tmpBox.max.x) * 0.5 + ox,
          cz: (tmpBox.min.z + tmpBox.max.z) * 0.5 + oz,
          hp: maxHp,
          maxHp,
          stage: 0, // 0=intact, 1=damaged, 2=critical, 3=collapsing, 4=destroyed
          fallY: 0,
          vy: 0,
          tiltX: 0,
          tiltZ: 0,
          shake: 0,
          clonedMat: false
        })
      }
    })
  }

  let urlMap = null
  async function ensureLoaded(st) {
    if (st.loaded || st.loading || st.failed || !loader) return
    st.loading = true
    try {
      if (!urlMap) urlMap = (await import('./freeflight-district-urls.js')).default
      const url = urlMap[st.def.id]
      if (!url) throw new Error('Missing URL for ' + st.def.id)
      const gltf = await loader.loadAsync(url)
      registerBuildingsFromScene(st, gltf.scene)
      st.group.add(gltf.scene)
      st.loaded = true
    } catch (err) {
      console.warn(`Free Flight district "${st.def.name}" failed to load:`, err)
      st.failed = true
    } finally {
      st.loading = false
    }
  }

  function applyScorchTint(b, ratio) {
    if (!b.clonedMat && b.mesh.material) {
      b.mesh.material = Array.isArray(b.mesh.material)
        ? b.mesh.material.map(m => m.clone())
        : b.mesh.material.clone()
      b.clonedMat = true
    }
    const shade = 0.35 + 0.65 * max(0, ratio)
    for (const m of [].concat(b.mesh.material || [])) {
      if (m?.color) m.color.setRGB(shade, shade * 0.96, shade * 0.92)
    }
  }

  // Universal damage handler called by breakAt() for lasers, repulsors, missiles, beams, and Stormbreaker!
  function damage(point, radius, dir, stormPct = 0, hitSet = null) {
    if (!root.visible || !(radius > 0)) return 0
    const { x, y, z } = point
    const r2 = (radius + 1.5) ** 2
    let hits = 0

    for (const st of states) {
      if (!st.group.visible) continue
      if (boxDistSq(st.outerBox, x, y, z) > r2) continue

      for (const b of st.buildings) {
        if (b.stage >= 3) continue
        if (boxDistSq(b.box, x, y, z) > r2) continue
        if (stormPct > 0 && hitSet) {
          const key = 'dist:' + b.id
          if (hitSet.has(key)) continue
          hitSet.add(key)
        }

        const dmg = stormPct > 0
          ? b.maxHp * stormPct
          : max(12, radius * 5.2)

        b.hp = max(0, b.hp - dmg)
        b.shake = 0.28
        hits++

        const ratio = b.hp / b.maxHp
        const nextStage = b.hp <= 1e-4 ? 3 : ratio <= 0.45 ? 2 : 1
        if (nextStage > b.stage) {
          b.stage = nextStage
          applyScorchTint(b, ratio)
        }

        spawnShards(point, b.stage === 3 ? 14 : 5, b.stage === 3 ? 15 : 9)

        if (b.stage === 3) {
          // Trigger full gravity collapse + explosion + grounded fire!
          b.vy = -2.5
          const dx = (dir?.x || (b.cx - x))
          const dz = (dir?.z || (b.cz - z))
          const l = Math.hypot(dx, dz) || 1
          b.tiltX = (dz / l) * 0.22
          b.tiltZ = -(dx / l) * 0.22
          const basePt = new V(b.cx, 1.5, b.cz)
          hooks.fx?.wave?.(basePt, min(24, max(10, b.height * 0.35)))
          hooks.fx?.flash?.(point, 0xff8a2a, 8, 0.24)
          hooks.debris?.hit?.(basePt, new V(0, 1, 0), 1.6, true)
          hooks.sound?.impact?.(true)
          spawnFire(b.cx, b.cz, min(2.2, max(0.9, b.height * 0.045)))
        }
      }
    }
    return hits
  }

  function isLand(x, z) {
    if (!root.visible) return false
    for (const st of states) {
      if (!st.group.visible) continue
      const g = st.groundBox
      if (x >= g[0] && x <= g[3] && z >= g[2] && z <= g[5]) return true
    }
    return false
  }

  let clock = 0
  function update(dt, pilotPos, freeFlightActive) {
    // Support legacy 2-arg signature update(pilotPos, freeFlightActive) safely
    if (typeof dt !== 'number') {
      freeFlightActive = pilotPos
      pilotPos = dt
      dt = 1 / 60
    }
    clock += dt
    root.visible = !!freeFlightActive
    if (!freeFlightActive || !pilotPos) return

    const streamDist = isLight ? 1450 : 2100
    const visDist = isLight ? 1650 : 2600

    for (const st of states) {
      const dx = pilotPos.x - st.def.pos[0]
      const dz = pilotPos.z - st.def.pos[2]
      const dist = Math.hypot(dx, dz)
      if (dist <= streamDist && !st.loaded && !st.loading) {
        ensureLoaded(st)
      }
      st.group.visible = dist <= visDist
      if (!st.group.visible) continue

      // Step building shake & gravity collapse physics
      for (const b of st.buildings) {
        if (b.shake > 0) {
          b.shake = max(0, b.shake - dt)
          const jitter = b.shake * 0.65
          b.mesh.rotation.z = b.origRotZ + sin(clock * 65) * jitter * 0.05
        }
        if (b.stage === 3) {
          b.vy = max(-44, b.vy - 24 * dt)
          b.fallY += b.vy * dt
          const frac = min(1, abs(b.fallY) / max(4, b.height))
          b.mesh.position.y = b.origY + b.fallY
          b.mesh.rotation.x = b.origRotX + b.tiltX * frac
          b.mesh.rotation.z = b.origRotZ + b.tiltZ * frac
          b.box[4] = max(0, b.origMaxY + b.fallY)
          if (abs(b.fallY) >= b.height + 2) {
            b.stage = 4
            b.mesh.visible = false
            b.box[4] = -10
            spawnShards(new V(b.cx, 1.8, b.cz), 10, 12)
          }
        }
      }
    }

    // Step pooled falling debris shards under strict gravity (ground collision at y = 0)
    let activeShards = 0
    for (let i = shards.length - 1; i >= 0; i--) {
      const s = shards[i]
      s.life -= dt
      if (s.life <= 0) {
        shards.splice(i, 1)
        continue
      }
      if (!s.settled) {
        s.vy = max(-48, s.vy - 28 * dt)
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt
        s.rx += s.drx * dt; s.ry += s.dry * dt; s.rz += s.drz * dt
        if (s.y <= s.halfH) {
          s.y = s.halfH
          if (abs(s.vy) < 2.2) { s.vy = s.vx = s.vz = 0; s.settled = true }
          else { s.vy *= -0.28; s.vx *= 0.58; s.vz *= 0.58 }
        }
      }
      dummy.position.set(s.x, s.y, s.z)
      dummy.rotation.set(s.rx, s.ry, s.rz)
      dummy.scale.setScalar(s.sc)
      dummy.updateMatrix()
      shardMesh.setMatrixAt(activeShards++, dummy.matrix)
    }
    shardMesh.count = activeShards
    if (activeShards > 0) shardMesh.instanceMatrix.needsUpdate = true

    // Animate grounded fires
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i]
      f.life -= dt
      if (f.life <= 0) {
        f.mesh.removeFromParent()
        fires.splice(i, 1)
        continue
      }
      const fade = min(1, f.life / 4)
      const pulse = (0.85 + 0.25 * sin(clock * 12 + f.seed)) * f.scale * fade
      f.mesh.scale.set(pulse, pulse * (1.0 + 0.3 * cos(clock * 15 + f.seed)), pulse)
    }
  }

  function ray(o, d, maxDist, radius = 0) {
    if (!root.visible) return null
    let best = null
    let limit = maxDist
    for (const st of states) {
      if (!st.group.visible) continue
      if (!rayAABB(o, d, limit, st.outerBox, radius)) continue
      const gh = rayAABB(o, d, limit, st.groundBox, radius)
      if (gh && gh.distance < limit) {
        limit = gh.distance
        best = {
          distance: gh.distance,
          point: o.clone().addScaledVector(d, gh.distance),
          normal: gh.normal,
          district: st.def.id,
          ground: true
        }
      }
      for (const b of st.buildings) {
        if (b.stage >= 4) continue
        const h = rayAABB(o, d, limit, b.box, radius)
        if (h && h.distance < limit) {
          limit = h.distance
          best = {
            distance: h.distance,
            point: o.clone().addScaledVector(d, h.distance),
            normal: h.normal,
            district: st.def.id,
            building: true,
            districtBuildingId: b.id
          }
        }
      }
    }
    return best
  }

  function reset() {
    for (const st of states) {
      for (const b of st.buildings) {
        b.hp = b.maxHp; b.stage = 0; b.fallY = 0; b.vy = 0; b.shake = 0
        b.mesh.visible = true
        b.mesh.position.y = b.origY
        b.mesh.rotation.x = b.origRotX
        b.mesh.rotation.z = b.origRotZ
        b.box[4] = b.origMaxY
        if (b.clonedMat) {
          for (const m of [].concat(b.mesh.material || [])) {
            if (m?.color) m.color.setRGB(1, 1, 1)
          }
        }
      }
    }
    shards.length = 0
    shardMesh.count = 0
    for (const f of fires) f.mesh.removeFromParent()
    fires.length = 0
  }

  return {
    root,
    districts: FREEFLIGHT_DISTRICTS,
    update,
    ray,
    damage,
    isLand,
    reset,
    _registerBuildingsFromScene: registerBuildingsFromScene,
    _states: states,
    getState: () => states.map(s => ({
      id: s.def.id,
      name: s.def.name,
      pos: s.def.pos,
      loaded: s.loaded,
      visible: s.group.visible,
      buildings: s.buildings.length,
      destroyed: s.buildings.filter(b => b.stage >= 3).length,
      shards: shards.length
    }))
  }
}
