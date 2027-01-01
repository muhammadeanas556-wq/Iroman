import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { detectDeviceProfile } from '../device-tier.js'

// Dedicated lazy-loading, Meshopt + KTX2-capable GLB cache for Mission 15.
// Fully disposed when leaving Mission 15 so desktop & mobile VRAM stays clean.
const cache = new Map()
const pending = new Map()
let urlMap = null
let loader = null
let ktx2 = null
let activeRenderer = null

// Fast & guaranteed boot: ONLY essential ship, enterable hangar, immediate enemies & doors.
// Heavy secondary assets stream smoothly in the background so the ship is NEVER invisible or timed out!
export const M15_CORE_KEYS = Object.freeze([
  'm15Carrier',
  'm15StarshipHangar',
  'm15KamikazeDrone',
  'm15TrackedMech',
  'm15Turret',
  'm15FighterPad',
  'm15Door',
  'm15Corridor',
  'm15ReactorProp',
  'm15CryoPod'
])

export const M15_COMBAT_KEYS = Object.freeze([
  'm15Booster',
  'm15TeslaTower',
  'm15AltFighter',
  'm15AltDrone',
  'm15AltMech',
  'm15Generator',
  'm15CmdTable',
  'm15Terminal',
  'm15Holo',
  'm15Server',
  'm15Pillar',
  'm15Crate',
  'm15Barrel',
  'm15Locker',
  'm15Cargo',
  'm15Pad',
  'm15ArcReactor',
  'm15CommsSat',
  'm15ReconDrone',
  'm15Fighter',
  'm15Stealth',
  'm15Dropship',
  'm15CombatMech',
  'm15Sentry',
  'm15Hangar',
  'm15Bridge'
])

export const M15_ALL_KEYS = Object.freeze([...M15_CORE_KEYS, ...M15_COMBAT_KEYS])

function isMobileOrLow() {
  try {
    const p = detectDeviceProfile()
    return !!(p.isMobile || p.tier === 'low')
  } catch {
    return false
  }
}

export function setMission15Renderer(renderer) {
  if (renderer && renderer !== activeRenderer) {
    activeRenderer = renderer
    if (ktx2 && typeof renderer.capabilities?.isWebGL2 === 'boolean') {
      try { ktx2.detectSupport(renderer) } catch {}
    }
  }
}

async function ensureLoader() {
  if (!urlMap) urlMap = (await import('./assets15-urls.js')).default
  if (!loader) {
    loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    if (typeof document !== 'undefined') {
      try {
        const { KTX2Loader } = await import('three/examples/jsm/loaders/KTX2Loader.js')
        ktx2 = new KTX2Loader().setTranscoderPath('/assets/basis/')
        if (typeof ktx2.setWorkerLimit === 'function') ktx2.setWorkerLimit(2)
        if (activeRenderer) ktx2.detectSupport(activeRenderer)
        loader.setKTX2Loader(ktx2)
      } catch (e) {
        console.warn('[M15] KTX2Loader init fallback:', e)
      }
    }
  }
  return loader
}

function disposeObjectTree(obj) {
  if (!obj) return
  obj.traverse(o => {
    if (!o.isMesh) return
    try { o.geometry?.dispose?.() } catch {}
    const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : [])
    for (const m of mats) {
      if (!m) continue
      for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
        try { m[slot]?.dispose?.() } catch {}
      }
      try { m.dispose?.() } catch {}
    }
  })
}

export async function loadM15Asset(key, { timeoutMs = 45000, retries = 1 } = {}) {
  const isCritical = key === 'm15Carrier' || key === 'm15StarshipHangar'
  const actualTimeout = isCritical ? 60000 : timeoutMs
  const actualRetries = isCritical ? 2 : retries
  if (typeof document === 'undefined') return null
  if (cache.has(key)) return cache.get(key)
  if (pending.has(key)) return pending.get(key)
  const mobile = isMobileOrLow()
  const p = (async () => {
    const gltfLoader = await ensureLoader()
    const url = urlMap?.[key]
    if (!url) return null
    let lastErr = null
    for (let attempt = 0; attempt <= actualRetries; attempt++) {
      try {
        const g = await Promise.race([
          gltfLoader.loadAsync(url),
          new Promise((_, rej) => setTimeout(() => rej(new Error(`M15 asset timeout: ${key}`)), actualTimeout))
        ])
        g.scene.traverse(o => {
          if (!o.isMesh) return
          o.castShadow = !mobile
          o.receiveShadow = !mobile
          o.frustumCulled = true
          o.userData.m15TemplateGeo = true
          if (mobile) {
            for (const m of [].concat(o.material || [])) {
              if (!m) continue
              for (const slot of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']) {
                if (m[slot]) m[slot].anisotropy = 1
              }
            }
          }
        })
        cache.set(key, g)
        return g
      } catch (err) {
        lastErr = err
        if (attempt < retries) await new Promise(r => setTimeout(r, 350 * (attempt + 1)))
      }
    }
    console.warn('[M15] Asset failed to load:', key, lastErr)
    return null
  })().finally(() => pending.delete(key))
  pending.set(key, p)
  return p
}

export async function preloadM15Assets(keys = M15_CORE_KEYS, { onProgress } = {}) {
  if (typeof document === 'undefined') return
  const list = [...new Set(keys)]
  const total = list.length
  const mobile = isMobileOrLow()
  const concurrency = mobile ? 2 : 4
  let done = 0
  let cursor = 0
  onProgress?.({ loaded: 0, total, pct: 0 })
  async function worker() {
    while (cursor < total) {
      const k = list[cursor++]
      await loadM15Asset(k)
      done++
      onProgress?.({ loaded: done, total, pct: total ? Math.round((done / total) * 100) : 100, key: k })
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker))
}

export function hasM15Asset(key) {
  return cache.has(key)
}

/**
 * Clone a cached M15 model with independent materials (for per-unit hit flash & emissive states).
 * Returns { scene, mats, nodes, size, center, clips } or null if unavailable.
 */
export function cloneM15Asset(key, { cloneMaterials = true } = {}) {
  const src = cache.get(key)
  if (!src) return null
  const sc = clone(src.scene)
  const mats = []
  const nodes = {}
  sc.traverse(o => {
    if (o.name && !nodes[o.name]) nodes[o.name] = o
    if (!o.isMesh) return
    o.userData.m15TemplateGeo = true
    o.frustumCulled = false
    if (cloneMaterials) {
      o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone()
      o.userData.clonedMats = true
      for (const m of [].concat(o.material || [])) {
        if (!m) continue
        // Ensure interiors & carrier hulls are visible from both inside and outside!
        if (key === 'm15Carrier' || key === 'm15StarshipHangar' || key === 'm15Corridor' || key === 'm15Door') {
          m.side = T.DoubleSide
        }
        mats.push(m)
      }
    }
  })
  sc.updateMatrixWorld(true)
  const box = new T.Box3().setFromObject(sc)
  const size = new T.Vector3()
  const center = new T.Vector3()
  box.getSize(size)
  box.getCenter(center)
  return { scene: sc, mats, nodes, box, size, center, clips: src.animations || [] }
}

/**
 * Normalize a cloned model so its bounding box matches targetHeight (or targetLength on largest horizontal axis).
 * Places the bottom center at y=0 (or centered if centerY=true).
 */
export function fitM15Model(cloned, { height = null, length = null, centerY = false, yaw = 0 } = {}) {
  if (!cloned) return null
  const wrapper = new T.Group()
  const { scene: sc, size, center, box } = cloned
  let s = 1
  if (height && size.y > 1e-4) s = height / size.y
  else if (length && Math.max(size.x, size.z) > 1e-4) s = length / Math.max(size.x, size.z)
  sc.scale.setScalar(s)
  sc.position.set(-center.x * s, centerY ? -center.y * s : -box.min.y * s, -center.z * s)
  const rotGroup = new T.Group()
  rotGroup.rotation.y = yaw
  rotGroup.add(sc)
  wrapper.add(rotGroup)
  return { root: wrapper, pivot: rotGroup, scene: sc, scale: s, mats: cloned.mats, nodes: cloned.nodes }
}

export function disposeMission15Assets() {
  for (const [, g] of cache.entries()) {
    disposeObjectTree(g?.scene)
  }
  cache.clear()
  pending.clear()
}
