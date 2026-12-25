import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { detectDeviceProfile } from './device-tier.js'
import brickellUrl from './assets37/district-brickell-miami.glb'
import midtownUrl from './assets37/district-midtown-manhattan.glb'

const V = T.Vector3

// Two new Free Flight waterfront districts placed cleanly across the bay/river
// without touching or overlapping any existing Manhattan building, bridge, pier, or mission.
export const FREEFLIGHT_DISTRICTS = [
  {
    id: 'brickell_miami',
    name: 'Brickell Miami',
    url: brickellUrl,
    pos: [-1450, 0, -180],
    halfX: 390,
    halfZ: 360,
    maxY: 265
  },
  {
    id: 'midtown_manhattan',
    name: 'Midtown Manhattan',
    url: midtownUrl,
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
    if (Math.abs(dv) < 1e-8) {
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

export function createFreeFlightDistricts(scene) {
  const hw = detectDeviceProfile()
  const isLight = hw.tier === 'low' || hw.isMobile
  const root = new T.Group()
  root.name = 'FreeFlightDistricts'
  scene.add(root)

  const loader = typeof document !== 'undefined'
    ? new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    : null

  const states = FREEFLIGHT_DISTRICTS.map(def => {
    const group = new T.Group()
    group.name = def.id
    group.position.set(def.pos[0], def.pos[1], def.pos[2])
    group.visible = false
    root.add(group)

    // Solid island foundation slab under the district so it sits naturally on the water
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
    return {
      def,
      group,
      outerBox,
      colliders: [
        [def.pos[0] - def.halfX - 12, -6, def.pos[2] - def.halfZ - 12,
         def.pos[0] + def.halfX + 12, 0, def.pos[2] + def.halfZ + 12]
      ],
      loaded: false,
      loading: false,
      failed: false
    }
  })

  async function ensureLoaded(st) {
    if (st.loaded || st.loading || st.failed || !loader) return
    st.loading = true
    try {
      const gltf = await loader.loadAsync(st.def.url)
      const model = gltf.scene
      model.updateMatrixWorld(true)
      const tmpBox = new T.Box3()
      const ox = st.def.pos[0], oy = st.def.pos[1], oz = st.def.pos[2]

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
        // Extract building-scale AABB colliders (skip tiny props < 4m tall to keep raycasts ultra-fast)
        tmpBox.setFromObject(o)
        const h = tmpBox.max.y - tmpBox.min.y
        const wx = tmpBox.max.x - tmpBox.min.x
        const wz = tmpBox.max.z - tmpBox.min.z
        if (h >= 4 && wx >= 2 && wz >= 2 && wx < 260 && wz < 260) {
          st.colliders.push([
            tmpBox.min.x + ox, tmpBox.min.y + oy, tmpBox.min.z + oz,
            tmpBox.max.x + ox, tmpBox.max.y + oy, tmpBox.max.z + oz
          ])
        }
      })

      st.group.add(model)
      st.loaded = true
    } catch (err) {
      console.warn(`Free Flight district "${st.def.name}" failed to load:`, err)
      st.failed = true
    } finally {
      st.loading = false
    }
  }

  function update(pilotPos, freeFlightActive) {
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
    }
  }

  function ray(o, d, maxDist, radius = 0) {
    if (!root.visible) return null
    let best = null
    let limit = maxDist
    for (const st of states) {
      if (!st.group.visible) continue
      if (!rayAABB(o, d, limit, st.outerBox, radius)) continue
      for (const b of st.colliders) {
        const h = rayAABB(o, d, limit, b, radius)
        if (h && h.distance < limit) {
          limit = h.distance
          best = {
            distance: h.distance,
            point: o.clone().addScaledVector(d, h.distance),
            normal: h.normal,
            district: st.def.id
          }
        }
      }
    }
    return best
  }

  return {
    root,
    districts: FREEFLIGHT_DISTRICTS,
    update,
    ray,
    getState: () => states.map(s => ({ id: s.def.id, name: s.def.name, pos: s.def.pos, loaded: s.loaded, visible: s.group.visible, colliders: s.colliders.length }))
  }
}
