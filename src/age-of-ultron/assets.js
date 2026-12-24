import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

const cache = new Map()
const inflight = new Map()
let urlsPromise = null

function getUrls() {
  if (!urlsPromise) {
    urlsPromise = import('./assets-urls.js').then(m => m.default).catch(() => ({}))
  }
  return urlsPromise
}

function polishModel(scene, key) {
  scene.traverse(o => {
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = true
    o.frustumCulled = true
    for (const m of [].concat(o.material)) {
      if (!m) continue
      m.side = T.FrontSide
      if ('envMapIntensity' in m) {
        m.envMapIntensity = key === 'loki' || key === 'thor' ? 1.35 : 1.15
      }
      if (key === 'loki' && /glass|wp/i.test(m.name || '')) {
        m.emissive = new T.Color(0x28ff7a)
        m.emissiveIntensity = 0.65
      }
    }
  })
}

const isMobileBrowser = () => typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && typeof innerWidth === 'number' && innerWidth < 1024))

export async function loadAvengerAssets(keys = ['thor', 'cap', 'hulk', 'widow', 'hawkeye', 'loki', 'mjolnir', 'capShield']) {
  if (typeof document === 'undefined') return
  const urls = await getUrls()
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const mobile = isMobileBrowser()

  const loadOne = key => {
    if (cache.has(key)) return Promise.resolve(cache.get(key))
    if (inflight.has(key)) return inflight.get(key)
    const url = urls[key]
    if (!url) return Promise.resolve(null)
    const p = loader.loadAsync(url).then(gltf => {
      polishModel(gltf.scene, key)
      cache.set(key, { scene: gltf.scene, clips: gltf.animations || [] })
      inflight.delete(key)
      return gltf.scene
    }).catch(e => {
      console.warn(`Avenger asset "${key}" failed to load:`, e)
      inflight.delete(key)
      return null
    })
    inflight.set(key, p)
    return p
  }

  // On Mobile (iPhone & Android): load sequentially with frame yields to prevent GPU/RAM OOM spikes!
  if (mobile) {
    for (const key of keys) {
      await loadOne(key)
      await new Promise(r => setTimeout(r, 16))
    }
    return
  }
  await Promise.all(keys.map(loadOne))
}

export function hasAvengerModel(key) {
  return cache.has(key)
}
export function getMjolnirTemplate() {
  return cache.get('mjolnir')?.scene || null
}
export function getCapShieldTemplate() {
  return cache.get('capShield')?.scene || null
}

export function cloneAvengerModel(key) {
  const entry = cache.get(key)
  if (!entry) return null
  const tpl = entry.scene || entry
  const g = cloneSkinned(tpl)
  // On Mobile, share base materials (avoid duplicating heavy PBR texture/shader instances per clone!)
  const mobile = isMobileBrowser()
  const mats = []
  g.traverse(o => {
    if (!o.isMesh) return
    o.frustumCulled = !o.isSkinnedMesh
    if (mobile) {
      o.castShadow = false
      for (const m of [].concat(o.material)) if (m) mats.push(m)
      return
    }
    const arr = Array.isArray(o.material) ? o.material : [o.material]
    const next = arr.map(m => {
      const c = m.clone()
      mats.push(c)
      return c
    })
    o.material = Array.isArray(o.material) ? next : next[0]
  })
  return { scene: g, mats, clips: entry.clips || [] }
}
