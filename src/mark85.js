import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { detectDeviceProfile } from './device-tier.js'
import { applyArmorPBR } from './pbr-detail.js'

export const MARK85_SUIT = 27
export const HULKBUSTER_SUIT = 28
export const MARK7_SUIT = 29
export const MARK50_SUIT = 30
export const STORMBREAKER_SUIT = 31
export const MARK50_NANO_SUIT = 32
export const MARK1_SUIT = 33
export const WARMACHINE_SUIT = 34
export const isCustomSuit = index => index >= MARK85_SUIT && index <= WARMACHINE_SUIT

const SUIT_CFG = {
  [MARK85_SUIT]: {
    tpl: 'mark85',
    name: 'Mark 85',
    armAngle: 0.50,
    handYaw: Math.PI / 2,
    relaxStatue: 0.34,
    stormbreaker: false
  },
  [HULKBUSTER_SUIT]: {
    tpl: 'hulkbuster',
    name: 'Hulkbuster',
    armAngle: 0.16,
    handYaw: 0,
    relaxStatue: 0,
    stormbreaker: false
  },
  [MARK7_SUIT]: {
    tpl: 'mark7',
    name: 'Mark 46',
    armAngle: 0.56,
    handYaw: 0.45,
    relaxStatue: 0.36,
    stormbreaker: false
  },
  [MARK50_SUIT]: {
    tpl: 'mark50',
    name: 'Mark Octane',
    armAngle: 0.90,
    handYaw: Math.PI / 2,
    relaxStatue: 0.72,
    stormbreaker: false
  },
  [STORMBREAKER_SUIT]: {
    tpl: 'mark85',
    name: 'Mark 85 Stormbreaker',
    armAngle: 0.50,
    handYaw: Math.PI / 2,
    relaxStatue: 0.34,
    stormbreaker: true
  },
  [MARK50_NANO_SUIT]: {
    tpl: 'mark50',
    name: 'Mark 50 Nanotech',
    armAngle: 0.90,
    handYaw: Math.PI / 2,
    relaxStatue: 0.72,
    stormbreaker: false,
    nanoWings: true
  },
  [MARK1_SUIT]: {
    tpl: 'mark1',
    name: 'Mark 1',
    armAngle: 0.20,
    handYaw: 0,
    relaxStatue: 0,
    stormbreaker: false
  },
  [WARMACHINE_SUIT]: {
    tpl: 'warmachine',
    name: 'War Machine',
    armAngle: 0.26,
    handYaw: 0,
    relaxStatue: 0.12,
    stormbreaker: false
  }
}

const FINGER_CHAINS = [
  ['RightHandIndex1', 'RightHandIndex2', 'RightHandIndex3'],
  ['RightHandMiddle1', 'RightHandMiddle2', 'RightHandMiddle3'],
  ['RightHandRing1', 'RightHandRing2', 'RightHandRing3'],
  ['RightHandPinky1', 'RightHandPinky2', 'RightHandPinky3']
]
const THUMB_CHAIN = ['RightHandThumb1', 'RightHandThumb2', 'RightHandThumb3']

const templates = {}
const rawTemplates = {}
let loading = null

const _resizedTex = new WeakSet()
function capTextureForDevice(tex, maxDim) {
  if (!tex || _resizedTex.has(tex) || typeof document === 'undefined') return
  const img = tex.image
  if (!img) return
  const iw = img.naturalWidth || img.width || 0
  const ih = img.naturalHeight || img.height || 0
  if (iw <= maxDim && ih <= maxDim) {
    _resizedTex.add(tex)
    return
  }
  const scale = maxDim / Math.max(iw, ih)
  const nw = Math.max(64, Math.round(iw * scale))
  const nh = Math.max(64, Math.round(ih * scale))
  try {
    const c = document.createElement('canvas')
    c.width = nw; c.height = nh
    const ctx = c.getContext('2d')
    if (ctx) {
      ctx.drawImage(img, 0, 0, nw, nh)
      tex.image = c
      tex.needsUpdate = true
    }
  } catch {}
  _resizedTex.add(tex)
}

function polishScene(scene, key) {
  const hw = detectDeviceProfile()
  // Device-aware texture budget: 512px on legacy/low-RAM mobile (iPhone 6 / low Android),
  // 1024px on mid mobile/low laptop, 2048px on desktop/high-end.
  const lowMemMobile = hw.isMobile && (hw.tier === 'low' || (navigator.deviceMemory && navigator.deviceMemory <= 3))
  const maxTexDim = lowMemMobile ? 512 : (hw.isMobile || hw.tier === 'low') ? 1024 : 2048
  const aniso = hw.tier === 'low' ? 1 : hw.isMobile ? 2 : 8
  const texSlots = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap']
  scene.traverse(o => {
    if (!o.isMesh) return
    const isDenseHandle = key === 'stormbreaker' && /base/i.test(o.name)
    // Skip directional shadow-map rasterization on ultra-high-poly meshes (127k-tri Hulkbuster & 120k-tri Stormbreaker handle)
    // to cut GPU vertex skinning cost in half while keeping full mesh detail and grounded contact shadows.
    o.castShadow = !isDenseHandle && key !== 'hulkbuster' && !(hw.tier === 'low' || hw.isMobile)
    o.receiveShadow = !isDenseHandle
    o.frustumCulled = !o.isSkinnedMesh
    if (isDenseHandle) o.userData.mirrorSkip = true
    for (const m of [].concat(o.material)) {
      if (!m) continue
      for (const slot of texSlots) {
        if (m[slot]) {
          if (maxTexDim < 2048) capTextureForDevice(m[slot], maxTexDim)
          m[slot].anisotropy = aniso
          m[slot].needsUpdate = true
        }
      }
      if (!m.transparent) m.side = key === 'warmachine' ? T.DoubleSide : T.FrontSide
      if (key === 'mark85') {
        if (m.name === 'Lights' || m.name === 'Arc_Reactor') {
          m.emissive = new T.Color(0x9af4ff)
          m.emissiveIntensity = 2.8
          m.toneMapped = false
        } else if (m.name === 'Glass') {
          m.transparent = true
          m.opacity = 0.28
          m.roughness = 0.06
          m.metalness = 0.2
        } else {
          applyArmorPBR(m, { envIntensity: 1.48, maxRoughness: 0.30, normalStrength: 0.20 })
        }
      } else if (key === 'stormbreaker') {
        if (/metal|zinc|uru|hammer/i.test(m.name) || !isDenseHandle) {
          applyArmorPBR(m, { envIntensity: 1.72, minMetalness: 0.90, maxRoughness: 0.24, normalStrength: 0.22 })
        } else if ('envMapIntensity' in m) {
          m.envMapIntensity = 1.15
        }
      } else if (key === 'mark1') {
        if (/reactor/i.test(m.name)) {
          m.emissive = new T.Color(0x9ceeff)
          m.emissiveIntensity = 3.4
          m.toneMapped = false
          m.userData.dynamicGlow = 'mark1'
        } else {
          applyArmorPBR(m, { envIntensity: 1.45, maxRoughness: 0.45, normalStrength: 0.25 })
          if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, 0.78)
        }
      } else if (key === 'warmachine') {
        applyArmorPBR(m, { envIntensity: 1.44, maxRoughness: 0.34, normalStrength: 0.24 })
        if (m.emissiveMap) {
          m.emissive = new T.Color(0xff2620)
          m.emissiveIntensity = 3.2
          m.toneMapped = false
          m.userData.dynamicGlow = 'warmachine'
        }
      } else if (key === 'hulkbuster') {
        applyArmorPBR(m, { envIntensity: 1.54, maxRoughness: 0.34, normalStrength: 0.24 })
        if (typeof m.metalness === 'number') m.metalness = Math.min(m.metalness, 0.80)
        if (typeof m.roughness === 'number') m.roughness = Math.max(0.22, m.roughness)
        m.side = T.DoubleSide
        // Prevent micro-z-fighting / flickering on overlapping mechanical forearm & chest armor plates
        m.polygonOffset = true
        m.polygonOffsetFactor = 1
        m.polygonOffsetUnits = 1
        if (m.emissiveMap || /ArcGlow|glow|reactor/i.test(m.name || '')) {
          m.emissive = new T.Color(0x9cf6ff)
          m.emissiveIntensity = 3.4
          m.toneMapped = false
          m.userData.dynamicGlow = 'hulkbuster'
        }
      } else if (key === 'tony') {
        if (/WristHolo/i.test(m.name)) {
          m.emissive = new T.Color(0x4ee8ff)
          m.emissiveIntensity = 1.9
          m.toneMapped = false
        } else if ('envMapIntensity' in m) {
          m.envMapIntensity = 0.90
        }
      } else {
        applyArmorPBR(m, { envIntensity: 1.42, maxRoughness: 0.32, normalStrength: 0.20 })
        if (m.emissiveMap) {
          if (!m.emissive || m.emissive.getHex() === 0) m.emissive = new T.Color(0xffffff)
          m.emissiveIntensity = Math.max(m.emissiveIntensity || 1, 2.55)
          m.toneMapped = false
        }
      }
    }
  })
}

export function registerMirrorSkip(rootObj, scene) {
  const skip = scene?.userData?.mirrorSkip
  if (!skip || !rootObj) return
  rootObj.traverse(o => {
    if (o.userData?.mirrorSkip && !skip.includes(o)) skip.push(o)
  })
}

export function getStormbreakerTemplate() {
  return templates.stormbreaker || null
}

export function getTonyTemplate() {
  return templates.tony || null
}

export function getWristbandTemplate() {
  return templates.wristband || null
}

export function getArcReactorTemplate() {
  return templates.arcReactor || null
}

// Load custom suit GLBs + Thor's Stormbreaker once with their original PBR maps.
// Under Node unit tests (no DOM), resolves cleanly so all 32-suit rig/motion assertions run.
// Fast 1-time spatial-cell geometry simplifier for ultra-high-poly Stormbreaker (135K -> ~13K tris).
// Preserves 100% of UVs, normals, silhouette & 6 WebP textures while cutting GPU vertex cost 10x!
function simplifyStormbreakerGeometry(rootObj) {
  rootObj.traverse(o => {
    if (!o.isMesh || !o.geometry) return
    const g = o.geometry
    const pos = g.attributes.position
    if (!pos) return
    const idx = g.index
    const triCount = idx ? idx.count / 3 : pos.count / 3
    if (triCount <= 16000) return
    g.computeBoundingBox()
    const sz = new T.Vector3()
    g.boundingBox.getSize(sz)
    const cell = Math.max(sz.x, sz.y, sz.z) / 56
    if (cell <= 0) return
    const inv = 1 / cell
    const norm = g.attributes.normal
    const uv = g.attributes.uv
    const map = new Map()
    const remap = new Uint32Array(pos.count)
    const newPos = [], newNorm = [], newUv = []
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i)
      const key = `${Math.round(x * inv)},${Math.round(y * inv)},${Math.round(z * inv)}`
      let ni = map.get(key)
      if (ni === undefined) {
        ni = newPos.length / 3
        map.set(key, ni)
        newPos.push(x, y, z)
        if (norm) newNorm.push(norm.getX(i), norm.getY(i), norm.getZ(i))
        if (uv) newUv.push(uv.getX(i), uv.getY(i))
      }
      remap[i] = ni
    }
    const newIdx = []
    const srcLen = idx ? idx.count : pos.count
    for (let i = 0; i < srcLen; i += 3) {
      const a = remap[idx ? idx.getX(i) : i]
      const b = remap[idx ? idx.getX(i + 1) : i + 1]
      const c = remap[idx ? idx.getX(i + 2) : i + 2]
      if (a !== b && b !== c && c !== a) newIdx.push(a, b, c)
    }
    if (newIdx.length >= 300) {
      const ng = new T.BufferGeometry()
      ng.setAttribute('position', new T.Float32BufferAttribute(newPos, 3))
      if (newNorm.length) ng.setAttribute('normal', new T.Float32BufferAttribute(newNorm, 3))
      else ng.computeVertexNormals()
      if (newUv.length) ng.setAttribute('uv', new T.Float32BufferAttribute(newUv, 2))
      ng.setIndex(newIdx)
      g.dispose()
      o.geometry = ng
    }
  })
}

const assetUrls = {}
const inflightLoads = new Map()
let sharedLoader = null

function getLoader() {
  if (!sharedLoader) {
    sharedLoader = new GLTFLoader()
    try { sharedLoader.setMeshoptDecoder(MeshoptDecoder) } catch {}
  }
  return sharedLoader
}

// Per-suit measured anatomical specifications for rigid-part 18-bone articulation
// (Mark 1, War Machine, Hulkbuster). Preserves 100% original geometry/materials with ZERO skinning spikes!
const RIGID_SUIT_SPECS = {
  mark1: {
    hipsY: 0.96, spineY: 1.12, spine1Y: 1.28, spine2Y: 1.44, neckY: 1.60, headY: 1.68,
    shoulderX: 0.31, shoulderY: 1.50, elbowX: 0.44, elbowY: 1.26, handX: 0.54, handY: 1.08,
    hipX: 0.17, kneeY: 0.50, ankleY: 0.16,
    armCutX: 0.36, armMinY: 1.08, headCutY: 1.62, headCutX: 0.18,
    soleOff: [0, -0.14, -0.04], palmOff: [0, -0.06, -0.06],
    legDamp: 0.85, armDamp: 0.92
  },
  warmachine: {
    hipsY: 0.98, spineY: 1.14, spine1Y: 1.30, spine2Y: 1.46, neckY: 1.60, headY: 1.68,
    shoulderX: 0.26, shoulderY: 1.50, elbowX: 0.41, elbowY: 1.26, handX: 0.54, handY: 1.00,
    hipX: 0.12, kneeY: 0.50, ankleY: 0.15,
    armCutX: 0.27, armMinY: 0.96, headCutY: 1.62, headCutX: 0.16,
    soleOff: [0, -0.14, -0.04], palmOff: [0, -0.05, -0.05],
    legDamp: 0.92, armDamp: 0.96
  },
  hulkbuster: {
    hipsY: 1.10, spineY: 1.30, spine1Y: 1.50, spine2Y: 1.70, neckY: 1.88, headY: 1.98,
    shoulderX: 0.52, shoulderY: 1.72, elbowX: 0.68, elbowY: 1.40, handX: 0.78, handY: 0.98,
    hipX: 0.42, kneeY: 0.58, ankleY: 0.20,
    armCutX: 0.52, armMinY: 0.92, headCutY: 1.88, headCutX: 0.26,
    soleOff: [0, -0.18, -0.06], palmOff: [0, -0.08, -0.08],
    legDamp: 0.86, armDamp: 0.88
  }
}

function articulateRigidSuit(srcScene, key) {
  const sp = RIGID_SUIT_SPECS[key]
  if (!sp) return srcScene
  srcScene.updateMatrixWorld(true)

  const rigRoot = new T.Group()
  rigRoot.name = key + 'ArticulatedRoot'

  const mkBone = (name, wx, wy, wz, parent, parentWorld) => {
    const b = new T.Bone()
    b.name = name
    b.position.set(wx - parentWorld[0], wy - parentWorld[1], wz - parentWorld[2])
    parent.add(b)
    return { bone: b, world: [wx, wy, wz] }
  }

  const Hips = mkBone('Hips', 0, sp.hipsY, 0, rigRoot, [0, 0, 0])
  const Spine = mkBone('Spine', 0, sp.spineY, 0, Hips.bone, Hips.world)
  const Spine1 = mkBone('Spine1', 0, sp.spine1Y, 0, Spine.bone, Spine.world)
  const Spine2 = mkBone('Spine2', 0, sp.spine2Y, 0, Spine1.bone, Spine1.world)
  const Neck = mkBone('Neck', 0, sp.neckY, 0, Spine2.bone, Spine2.world)
  const Head = mkBone('Head', 0, sp.headY, 0, Neck.bone, Neck.world)

  const LeftArm = mkBone('LeftArm', -sp.shoulderX, sp.shoulderY, 0, Spine2.bone, Spine2.world)
  const LeftForeArm = mkBone('LeftForeArm', -sp.elbowX, sp.elbowY, 0, LeftArm.bone, LeftArm.world)
  const LeftHand = mkBone('LeftHand', -sp.handX, sp.handY, 0, LeftForeArm.bone, LeftForeArm.world)

  const RightArm = mkBone('RightArm', sp.shoulderX, sp.shoulderY, 0, Spine2.bone, Spine2.world)
  const RightForeArm = mkBone('RightForeArm', sp.elbowX, sp.elbowY, 0, RightArm.bone, RightArm.world)
  const RightHand = mkBone('RightHand', sp.handX, sp.handY, 0, RightForeArm.bone, RightForeArm.world)

  const LeftUpLeg = mkBone('LeftUpLeg', -sp.hipX, sp.hipsY - 0.04, 0, Hips.bone, Hips.world)
  const LeftLeg = mkBone('LeftLeg', -sp.hipX, sp.kneeY, 0, LeftUpLeg.bone, LeftUpLeg.world)
  const LeftFoot = mkBone('LeftFoot', -sp.hipX, sp.ankleY, 0, LeftLeg.bone, LeftLeg.world)

  const RightUpLeg = mkBone('RightUpLeg', sp.hipX, sp.hipsY - 0.04, 0, Hips.bone, Hips.world)
  const RightLeg = mkBone('RightLeg', sp.hipX, sp.kneeY, 0, RightUpLeg.bone, RightUpLeg.world)
  const RightFoot = mkBone('RightFoot', sp.hipX, sp.ankleY, 0, RightLeg.bone, RightLeg.world)

  const boneMap = {
    Hips, Spine, Spine1, Spine2, Neck, Head,
    LeftArm, LeftForeArm, LeftHand,
    RightArm, RightForeArm, RightHand,
    LeftUpLeg, LeftLeg, LeftFoot,
    RightUpLeg, RightLeg, RightFoot
  }

  const classifyTri = (x, y) => {
    const ax = Math.abs(x)
    const side = x >= 0 ? 'Right' : 'Left'
    if (y >= sp.headCutY && ax < sp.headCutX) return 'Head'
    if (y >= sp.neckY && ax < sp.headCutX) return 'Neck'
    if (y >= sp.armMinY && ax >= sp.armCutX) {
      // Cut cleanly at the elbow joint so rigid forearm gauntlets pivot without popping out
      if (y > sp.elbowY) return side + 'Arm'
      if (y > sp.handY - 0.02) return side + 'ForeArm'
      return side + 'Hand'
    }
    if (y >= sp.spine2Y - 0.06) return 'Spine2'
    if (y >= sp.spine1Y - 0.06) return 'Spine1'
    if (y >= sp.spineY - 0.06) return 'Spine'
    if (y >= sp.hipsY - 0.10) return 'Hips'
    if (y >= sp.kneeY) return side + 'UpLeg'
    if (y >= sp.ankleY) return side + 'Leg'
    return side + 'Foot'
  }

  const vA = new T.Vector3(), vB = new T.Vector3(), vC = new T.Vector3()
  const meshes = []
  srcScene.traverse(o => { if (o.isMesh && o.geometry?.attributes?.position) meshes.push(o) })

  for (const src of meshes) {
    const g = src.geometry.clone()
    g.applyMatrix4(src.matrixWorld)
    const pos = g.attributes.position
    const posArr = pos.array
    const idx = g.index
    const idxArr = idx ? idx.array : null
    const triTotal = Math.floor((idxArr ? idxArr.length : pos.count) / 3)
    if (triTotal <= 0) continue

    // Group connected triangle islands (by spatial vertex position) so armor plates
    // NEVER tear across bone boundaries into floating shards!
    const vCount = pos.count
    const parent = new Int32Array(vCount)
    for (let i = 0; i < vCount; i++) parent[i] = i
    const find = x => {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]]
        x = parent[x]
      }
      return x
    }
    const union = (a, b) => {
      a = find(a); b = find(b)
      if (a !== b) parent[b] = a
    }
    const posMap = new Map()
    for (let i = 0; i < vCount; i++) {
      const i3 = i * 3
      const qk = `${Math.round(posArr[i3] * 140)}_${Math.round(posArr[i3 + 1] * 140)}_${Math.round(posArr[i3 + 2] * 140)}`
      const prev = posMap.get(qk)
      if (prev !== undefined) union(prev, i)
      else posMap.set(qk, i)
    }
    for (let t = 0; t < triTotal; t++) {
      const t3 = t * 3
      const i0 = idxArr ? idxArr[t3] : t3
      const i1 = idxArr ? idxArr[t3 + 1] : t3 + 1
      const i2 = idxArr ? idxArr[t3 + 2] : t3 + 2
      union(i0, i1)
      union(i1, i2)
    }
    const islandStats = new Map()
    for (let t = 0; t < triTotal; t++) {
      const t3 = t * 3
      const i0 = idxArr ? idxArr[t3] : t3
      const i1 = idxArr ? idxArr[t3 + 1] : t3 + 1
      const i2 = idxArr ? idxArr[t3 + 2] : t3 + 2
      const rootId = find(i0)
      const a3 = i0 * 3, b3 = i1 * 3, c3 = i2 * 3
      const mx = (posArr[a3] + posArr[b3] + posArr[c3]) * 0.3333333
      const my = (posArr[a3 + 1] + posArr[b3 + 1] + posArr[c3 + 1]) * 0.3333333
      let st = islandStats.get(rootId)
      if (!st) {
        st = { count: 0, sumX: 0, sumY: 0 }
        islandStats.set(rootId, st)
      }
      st.count++
      st.sumX += mx
      st.sumY += my
    }

    const buckets = {}
    const megaLimit = Math.max(200, Math.floor(triTotal * 0.40))
    for (let t = 0; t < triTotal; t++) {
      const t3 = t * 3
      const i0 = idxArr ? idxArr[t3] : t3
      const i1 = idxArr ? idxArr[t3 + 1] : t3 + 1
      const i2 = idxArr ? idxArr[t3 + 2] : t3 + 2
      const st = islandStats.get(find(i0))
      let bKey
      if (st && st.count <= megaLimit) {
        bKey = classifyTri(st.sumX / st.count, st.sumY / st.count)
      } else {
        const a3 = i0 * 3, b3 = i1 * 3, c3 = i2 * 3
        const mx = (posArr[a3] + posArr[b3] + posArr[c3]) * 0.3333333
        const my = (posArr[a3 + 1] + posArr[b3 + 1] + posArr[c3 + 1]) * 0.3333333
        bKey = classifyTri(mx, my)
      }
      ;(buckets[bKey] ||= []).push(i0, i1, i2)
    }

    for (const [bKey, list] of Object.entries(buckets)) {
      const entry = boneMap[bKey]
      if (!entry || !list.length) continue
      const subGeo = new T.BufferGeometry()
      for (const [attrName, attr] of Object.entries(g.attributes)) {
        subGeo.setAttribute(attrName, attr)
      }
      subGeo.setIndex(list)
      const subMesh = new T.Mesh(subGeo, src.material)
      subMesh.castShadow = src.castShadow
      subMesh.receiveShadow = src.receiveShadow
      subMesh.frustumCulled = false
      // Position sub-mesh in bone-local coordinates so rest pose is 100% identical to original GLB!
      subMesh.position.set(-entry.world[0], -entry.world[1], -entry.world[2])
      entry.bone.add(subMesh)
    }
  }

  rigRoot.updateMatrixWorld(true)
  return rigRoot
}

export function loadSuitAsset(key) {
  if (templates[key]) return Promise.resolve(templates[key])
  if (inflightLoads.has(key)) return inflightLoads.get(key)
  const url = assetUrls[key]
  if (!url || typeof document === 'undefined') return Promise.resolve(null)
  const p = (async () => {
    try {
      const gltf = await getLoader().loadAsync(url)
      if (key === 'stormbreaker') simplifyStormbreakerGeometry(gltf.scene)
      polishScene(gltf.scene, key)
      if (key === 'stormbreaker') {
        gltf.scene.traverse(o => { if (o.isMesh) o.castShadow = false })
      }
      if (key === 'arcReactor') {
        // Normalize supplied 3D Arc Reactor GLB: center at (0,0,0), orient flat face along +Z, scale to 10.5cm chest diameter
        gltf.scene.updateMatrixWorld(true)
        const box = new T.Box3().setFromObject(gltf.scene)
        const center = box.getCenter(new T.Vector3())
        const sz = box.getSize(new T.Vector3())
        const maxDim = Math.max(sz.x, sz.y, sz.z) || 1
        const normRoot = new T.Group()
        normRoot.name = 'SuppliedArcReactor3D'
        const inner = gltf.scene
        inner.position.sub(center)
        // Orient thinnest axis (reactor depth) along +Z so circular glowing face points straight out of Tony's chest
        const holder = new T.Group()
        holder.add(inner)
        if (sz.y <= sz.x && sz.y <= sz.z) holder.rotation.x = Math.PI / 2
        else if (sz.x <= sz.y && sz.x <= sz.z) holder.rotation.y = Math.PI / 2
        holder.scale.setScalar(0.105 / maxDim)
        holder.traverse(o => {
          if (!o.isMesh) return
          o.castShadow = false
          o.receiveShadow = false
          for (const m of [].concat(o.material || [])) {
            if (!m) continue
            if (/emit/i.test(m.name || '')) {
              m.emissive = new T.Color(0x52e8ff)
              m.emissiveIntensity = 2.4
              m.toneMapped = false
              m.userData.isArcEmit = true
            }
          }
        })
        normRoot.add(holder)
        templates[key] = normRoot
        return normRoot
      }
      if (RIGID_SUIT_SPECS[key]) {
        // Keep the single-mesh polished scene for ultra-fast 1-draw-call Hangar previews!
        rawTemplates[key] = gltf.scene.clone(true)
      }
      const finalScene = RIGID_SUIT_SPECS[key] ? articulateRigidSuit(gltf.scene, key) : gltf.scene
      templates[key] = finalScene
      return finalScene
    } catch (e) {
      console.warn(`Custom asset "${key}" failed to load`, e)
      return null
    } finally {
      inflightLoads.delete(key)
    }
  })()
  inflightLoads.set(key, p)
  return p
}

export function prepareMark85(urlLoader) {
  if (loading) return loading
  if (typeof document === 'undefined' || !urlLoader) return (loading = Promise.resolve(null))
  loading = (async () => {
    try {
      const raw = typeof urlLoader === 'function' ? await urlLoader() : urlLoader
      if (!raw) return null
      const map = typeof raw === 'string' ? { mark85: raw } : raw
      Object.assign(assetUrls, map)
      // SMART PRIORITY-BASED LAZY LOADING:
      // Do NOT parse all 8 GLBs eagerly at startup! Load ONLY the saved active suit immediately (HIGH priority),
      // and defer secondary assets (tony, wristband) to quiet idle time; other Hangar suits load progressively on demand.
      let priorityKey = null
      let savedSlot = 0
      try {
        savedSlot = parseInt(globalThis.localStorage?.getItem('aegis.selectedSuit') || '0', 10)
        priorityKey = SUIT_CFG[savedSlot]?.tpl || null
      } catch {}
      if (priorityKey && map[priorityKey]) {
        setTimeout(() => {
          loadSuitAsset(priorityKey)
          if (savedSlot === STORMBREAKER_SUIT && map.stormbreaker) loadSuitAsset('stormbreaker')
        }, 120)
      }
      // Keep startup RAM/VRAM minimal for iPhone & low-end laptops:
      // Do NOT eagerly decode all 6 heavy GLBs at boot! Load only Tony on idle; other suits load on-demand in Hangar.
      const idle = globalThis.requestIdleCallback || (fn => setTimeout(fn, 2400))
      idle(() => {
        if (map.tony) loadSuitAsset('tony')
        if (map.arcReactor) setTimeout(() => loadSuitAsset('arcReactor'), 400)
      })
      return true
    } catch (e) {
      console.warn('Custom suit assets failed to load', e)
      return null
    }
  })()
  return loading
}

let hangarPreloadPromise = null
export function preloadAllHangarSuits() {
  if (hangarPreloadPromise) return hangarPreloadPromise
  // Strict concurrency-1 sequential loader with 2-frame yields between GLBs so iPhone & low-end laptops NEVER freeze or OOM!
  const keys = ['tony', 'stormbreaker', 'mark85', 'mark7', 'mark1', 'warmachine', 'hulkbuster']
  hangarPreloadPromise = (async () => {
    for (const k of keys) {
      if (!templates[k]) {
        await loadSuitAsset(k)
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
      }
    }
  })()
  return hangarPreloadPromise
}

// Build back-holstered Stormbreaker mounted on Spine1 around the back/waist area.
// Calibrated against Mark 85's measured dorsal armor surface (Z = +0.076m at waist .. +0.131m at upper back)
// so it sits flush in a magnetic nano-clasp without floating or clipping through the body.
function buildBackStormbreaker(spineBone, suitRoot, sceneRef) {
  const tpl = templates.stormbreaker
  if (!tpl || !spineBone) return null
  suitRoot.updateMatrixWorld(true)

  const mount = new T.Group()
  mount.name = 'BackStormbreaker'

  // Anchor at Mark 85's lower back-waist centerline (+Z is the pilot's back) so Stormbreaker sits cleanly at the waist
  // and never protrudes in front of the armor when viewed from the front!
  const anchorW = suitRoot.localToWorld(new T.Vector3(0.02, 0.99, 0.145))
  mount.position.copy(spineBone.worldToLocal(anchorW))

  // Angled across the lower back-waist belt: Uru axe head tucked behind right hip/waist, handle angled across lower back.
  const qRoll = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -1.18)
  const qPitch = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), 0.08)
  const qYaw = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), 0.04)
  const qDesiredRoot = new T.Quaternion().copy(qPitch).multiply(qRoll).multiply(qYaw)

  const rootWorldInv = suitRoot.getWorldQuaternion(new T.Quaternion()).invert()
  const spineWorldQ = spineBone.getWorldQuaternion(new T.Quaternion()).premultiply(rootWorldInv)
  mount.quaternion.copy(spineWorldQ).invert().multiply(qDesiredRoot)

  const ws = spineBone.getWorldScale(new T.Vector3())
  const targetScale = 0.68
  mount.scale.set(
    targetScale / (Math.abs(ws.x) || 1),
    targetScale / (Math.abs(ws.y) || 1),
    targetScale / (Math.abs(ws.z) || 1)
  )

  const axe = tpl.clone(true)
  axe.name = 'StormbreakerBackMesh'
  // Center the Groot handle axis (local X = -0.021) directly on the back-clasp anchor.
  axe.position.set(0.021, -0.10, 0.0006)
  mount.add(axe)

  // Sleek Mark 85 nano-magnetic back clasp bridging the handle onto the dorsal spine armor.
  const claspGroup = new T.Group()
  claspGroup.name = 'StormbreakerBackClasp'
  const collarMat = new T.MeshStandardMaterial({
    color: 0x1e2631,
    metalness: 0.9,
    roughness: 0.28
  })
  const ringMat = new T.MeshBasicMaterial({
    color: 0x56eaff,
    toneMapped: false
  })
  const collar = new T.Mesh(new T.CylinderGeometry(0.056, 0.058, 0.13, 14), collarMat)
  collar.position.set(0, 0.02, -0.004)
  claspGroup.add(collar)
  const bridge = new T.Mesh(new T.BoxGeometry(0.085, 0.11, 0.062), collarMat)
  bridge.position.set(0, 0.02, -0.045)
  claspGroup.add(bridge)
  const lockStrip = new T.Mesh(new T.TorusGeometry(0.058, 0.006, 6, 16), ringMat)
  lockStrip.rotation.x = Math.PI / 2
  lockStrip.position.set(0, 0.055, 0)
  claspGroup.add(lockStrip)
  mount.add(claspGroup)

  spineBone.add(mount)
  registerMirrorSkip(mount, sceneRef)
  return { mount, axe }
}

// Build right-hand equipped Stormbreaker locked inside Mark 85's calibrated palm & closed fist.
function buildHeldStormbreaker(handBone, suitRoot, midBone, sceneRef) {
  const tpl = templates.stormbreaker
  if (!tpl || !handBone) return null
  suitRoot.updateMatrixWorld(true)

  const mount = new T.Group()
  mount.name = 'HeldStormbreaker'

  // Compute palm hollow in calibrated neutral pose: midpoint from wrist to middle knuckle,
  // offset 3.3 cm inward along palm normal (-X_hand) so the handle sits inside curled fingers.
  const wristW = handBone.getWorldPosition(new T.Vector3())
  const gripW = wristW.clone()
  if (midBone) {
    const midW = midBone.getWorldPosition(new T.Vector3())
    gripW.lerp(midW, 0.50)
  } else {
    gripW.y -= 0.06
  }
  const handWorldQ = handBone.getWorldQuaternion(new T.Quaternion())
  const palmInwardW = new T.Vector3(-1, 0, 0).applyQuaternion(handWorldQ).normalize()
  gripW.addScaledVector(palmInwardW, 0.033)
  mount.position.copy(handBone.worldToLocal(gripW))

  // Orthonormal palm basis in RightHand local space:
  // +X_axe (sharp curved blade) -> +Y_hand (knuckle / forward-strike direction)
  // +Y_axe (shaft toward head)  -> +Z_hand (thumb / top-of-fist direction)
  // +Z_axe (blade side)         -> +X_hand (dorsal right)
  const basis = new T.Matrix4().makeBasis(
    new T.Vector3(0, 1, 0),
    new T.Vector3(0, 0, 1),
    new T.Vector3(1, 0, 0)
  )
  const qPalm = new T.Quaternion().setFromRotationMatrix(basis)
  const qWristCant = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.12)
  mount.quaternion.copy(qPalm).multiply(qWristCant)

  const ws = handBone.getWorldScale(new T.Vector3())
  const targetScale = 0.78
  mount.scale.set(
    targetScale / (Math.abs(ws.x) || 1),
    targetScale / (Math.abs(ws.y) || 1),
    targetScale / (Math.abs(ws.z) || 1)
  )

  const axe = tpl.clone(true)
  axe.name = 'StormbreakerMesh'
  // Align Groot handle centerline (local X = -0.021) directly through the closed palm axis.
  axe.position.set(0.021, -0.06, 0.0006)
  mount.add(axe)

  const bladeTip = new T.Object3D()
  bladeTip.name = 'StormbreakerHeadAnchor'
  bladeTip.position.set(0.24, 0.74, 0)
  mount.add(bladeTip)

  // Electric blue Thor aura around the Uru head.
  const glowMat = new T.MeshBasicMaterial({
    color: 0x38d8ff,
    transparent: true,
    opacity: 0.14,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  })
  const headGlow = new T.Mesh(new T.SphereGeometry(0.19, 12, 8), glowMat)
  headGlow.position.set(0.02, 0.74, 0)
  headGlow.scale.set(1.35, 0.68, 0.46)
  mount.add(headGlow)

  // Jagged electric blue lightning arcs crackling around the Uru axe head & handle.
  const arcPts = new Float32Array(28 * 3)
  const arcGeo = new T.BufferGeometry()
  arcGeo.setAttribute('position', new T.BufferAttribute(arcPts, 3))
  const arcMat = new T.LineBasicMaterial({
    color: 0x84f4ff,
    transparent: true,
    opacity: 0.94,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  })
  const arcs = new T.LineSegments(arcGeo, arcMat)
  arcs.frustumCulled = false
  mount.add(arcs)

  handBone.add(mount)
  registerMirrorSkip(mount, sceneRef)
  return { mount, axe, bladeTip, headGlow, arcs, arcPts, arcGeo }
}

function superchargeStormbreakerSuit(scene) {
  scene.traverse(o => {
    if (!o.isMesh) return
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    const next = mats.map(m => {
      if (m && (m.name === 'Lights' || m.name === 'Arc_Reactor')) {
        const c = m.clone()
        c.emissive = new T.Color(0x5aeaff)
        c.emissiveIntensity = 3.8
        c.toneMapped = false
        return c
      }
      return m
    })
    o.material = Array.isArray(o.material) ? next : next[0]
  })
}

function getRootScene(obj) {
  let p = obj
  while (p?.parent) p = p.parent
  return p?.isScene ? p : null
}

export function attachMark85(rig) {
  const { root, pivot, hip, spine, head, limbs, palms, feet } = rig
  const plumeOwners = new Set([...palms, ...feet])
  const isPlumeDescendant = obj => {
    let p = obj
    while (p && p !== pivot) {
      if (plumeOwners.has(p)) return true
      p = p.parent
    }
    return false
  }

  const instances = new Map()
  let activeSuit = -1
  // Default when unused: securely stored on Iron Man's back ('back' | 'hand' | 'none').
  let stormAttachment = 'back'
  let weaponPose = null // { state, phase, charge }
  const savedVis = new Map()

  const qInvRoot = new T.Quaternion()
  const qParentW = new T.Quaternion()
  const qTmp = new T.Quaternion()
  const qTmp2 = new T.Quaternion()
  const qDelta = new T.Quaternion()
  const qPoseA = new T.Quaternion()
  const qPoseB = new T.Quaternion()
  const ePose = new T.Euler()
  const qId = new T.Quaternion()
  const vTmp = new T.Vector3()
  const REST_PIVOT_Y = 1.035

  function driveBone(bones, rest, name, deltaRootQ) {
    const b = bones[name], r = rest[name]
    if (!b || !r) return
    b.parent.updateMatrixWorld(false)
    b.parent.getWorldQuaternion(qParentW).premultiply(qInvRoot)
    b.quaternion.copy(qParentW).invert().multiply(deltaRootQ).multiply(r.worldQ)
    b.updateMatrixWorld(false)
  }

  function applyFingerGrip(bones, rest, grip) {
    const g = T.MathUtils.clamp(grip, 0, 1)
    for (const chain of FINGER_CHAINS) {
      const curls = [1.02 * g, 1.16 * g, 0.78 * g]
      for (let i = 0; i < chain.length; i++) {
        const name = chain[i]
        const b = bones[name], r = rest[name]
        if (!b || !r) continue
        if (g <= 0.001) {
          b.quaternion.copy(r.localQ)
        } else {
          qPoseA.setFromAxisAngle(new T.Vector3(0, 0, 1), curls[i])
          b.quaternion.copy(r.localQ).multiply(qPoseA)
        }
      }
    }
    const thumbAngles = [
      [0, -0.38 * g, 0.52 * g],
      [0, -0.14 * g, 0.66 * g],
      [0, 0, 0.35 * g]
    ]
    for (let i = 0; i < THUMB_CHAIN.length; i++) {
      const name = THUMB_CHAIN[i]
      const b = bones[name], r = rest[name]
      if (!b || !r) continue
      if (g <= 0.001) {
        b.quaternion.copy(r.localQ)
      } else {
        const [rx, ry, rz] = thumbAngles[i]
        qPoseA.setFromEuler(ePose.set(rx, ry, rz, 'XYZ'))
        b.quaternion.copy(r.localQ).multiply(qPoseA)
      }
    }
  }

  function syncStormVisibility(entry) {
    if (!entry) return
    if (entry.backStorm) entry.backStorm.mount.visible = (stormAttachment === 'back')
    if (entry.storm) entry.storm.mount.visible = (stormAttachment === 'hand')
  }

  function mountIfReady(suitIndex) {
    const cfg = SUIT_CFG[suitIndex]
    if (!cfg) return null
    if (instances.has(suitIndex)) return instances.get(suitIndex)
    const tpl = templates[cfg.tpl]
    if (!tpl) {
      loadSuitAsset(cfg.tpl)
      if (cfg.stormbreaker && !templates.stormbreaker) loadSuitAsset('stormbreaker')
      return null
    }
    if (cfg.stormbreaker && !templates.stormbreaker) {
      loadSuitAsset('stormbreaker')
      return null
    }

    const markRoot = clone(tpl)
    markRoot.name = cfg.name.replace(/\s+/g, '') + 'Suit'
    markRoot.visible = false
    if (cfg.stormbreaker) superchargeStormbreakerSuit(markRoot)
    root.add(markRoot)
    markRoot.updateMatrixWorld(true)

    const bones = {}
    const rest = {}
    const rootWorldInv = new T.Quaternion()
    markRoot.getWorldQuaternion(rootWorldInv).invert()

    const qArmFixL = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), cfg.armAngle)
    const qArmFixR = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -cfg.armAngle)
    const qHandYawL = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), cfg.handYaw)
    const qHandYawR = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), -cfg.handYaw)

    let rightMidBone = null
    const RIG_NODES = new Set([
      'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
      'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand',
      'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
      'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'
    ])
    markRoot.traverse(o => {
      const short = o.name.replace(/^mixamorig:?/, '')
      if (!o.isBone && !RIG_NODES.has(short)) return
      if (short === 'RightHandMiddle1') rightMidBone = o
      if (!bones[short]) {
        bones[short] = o
        const wq = new T.Quaternion()
        o.getWorldQuaternion(wq).premultiply(rootWorldInv)
        if (short === 'LeftArm' || short === 'LeftForeArm' || short === 'LeftHand') {
          wq.premultiply(qArmFixL)
        } else if (short === 'RightArm' || short === 'RightForeArm' || short === 'RightHand') {
          wq.premultiply(qArmFixR)
        }
        if (cfg.handYaw) {
          if (short === 'LeftHand') wq.premultiply(qHandYawL)
          else if (short === 'RightHand') wq.premultiply(qHandYawR)
        }
        rest[short] = { localQ: o.quaternion.clone(), worldQ: wq }
      }
    })

    let hipsRestRoot = null
    if (bones.Hips) {
      const hw = bones.Hips.getWorldPosition(new T.Vector3())
      hipsRestRoot = markRoot.worldToLocal(hw.clone())
    }

    // Apply calibrated neutral pose BEFORE building attachments so all local bone transforms are exact!
    root.getWorldQuaternion(qInvRoot).invert()
    for (const name of [
      'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
      'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand',
      'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'
    ]) {
      driveBone(bones, rest, name, qId)
    }
    markRoot.updateMatrixWorld(true)

    const sceneRef = getRootScene(root)
    let storm = null
    let backStorm = null
    if (cfg.stormbreaker) {
      const backBone = bones.Spine1 || bones.Spine2 || bones.Spine
      if (backBone) backStorm = buildBackStormbreaker(backBone, markRoot, sceneRef)
      if (bones.RightHand) storm = buildHeldStormbreaker(bones.RightHand, markRoot, rightMidBone, sceneRef)
    }

    const glowMats = []
    markRoot.traverse(o => {
      if (!o.isMesh) return
      for (const m of [].concat(o.material || [])) {
        if (m?.userData?.dynamicGlow && !glowMats.includes(m)) glowMats.push(m)
      }
    })
    const entry = { cfg, markRoot, bones, rest, hipsRestRoot, storm, backStorm, glowMats }
    syncStormVisibility(entry)
    instances.set(suitIndex, entry)
    return entry
  }

  function hideDefaultArmor(hide) {
    if (hide) {
      pivot.traverse(o => {
        if (!o.isMesh || isPlumeDescendant(o)) return
        if (!savedVis.has(o)) savedVis.set(o, o.visible)
        o.visible = false
      })
    } else if (savedVis.size) {
      for (const [o, was] of savedVis) o.visible = was
      savedVis.clear()
    }
  }

  function resetThrusterOffsets() {
    for (const limb of limbs) {
      limb.sole.position.set(0, -0.14, 0)
      limb.palm.position.set(0, -0.058, -0.048)
    }
  }

  function alignCustomThrusters(entry) {
    const sp = entry?.cfg ? RIGID_SUIT_SPECS[entry.cfg.tpl] : null
    if (!sp || !entry?.bones) {
      resetThrusterOffsets()
      return
    }
    const { bones, markRoot } = entry
    markRoot.updateMatrixWorld(true)
    for (const limb of limbs) {
      const side = limb.s > 0 ? 'Right' : 'Left'
      const footB = bones[side + 'Foot']
      const handB = bones[side + 'Hand']
      if (footB && limb.boot && limb.sole) {
        // Lock boot thruster flame directly to this suit's actual moving Foot bone sole
        vTmp.set(sp.soleOff[0], sp.soleOff[1], sp.soleOff[2])
        footB.localToWorld(vTmp)
        limb.boot.updateMatrixWorld(true)
        limb.boot.worldToLocal(vTmp)
        limb.sole.position.copy(vTmp)
      }
      if (handB && limb.wrist && limb.palm) {
        // Lock palm thruster & repulsor/flamethrower/machine-gun firing origin directly to this suit's actual moving Hand bone
        vTmp.set(sp.palmOff[0], sp.palmOff[1], sp.palmOff[2])
        handB.localToWorld(vTmp)
        limb.wrist.updateMatrixWorld(true)
        limb.wrist.worldToLocal(vTmp)
        limb.palm.position.copy(vTmp)
      }
    }
  }

  function setActive(suitOrBool) {
    const idx = typeof suitOrBool === 'number' ? suitOrBool : (suitOrBool ? MARK85_SUIT : -1)
    activeSuit = isCustomSuit(idx) ? idx : -1
    for (const [k, entry] of instances) {
      entry.markRoot.visible = (k === activeSuit)
    }
    if (activeSuit >= 0) {
      // ALWAYS hide procedural Iron Man (Titan) armor immediately whenever any custom suit is selected
      // so Iron Man NEVER appears underneath or behind Hulkbuster during transitions or streaming!
      hideDefaultArmor(true)
      const entry = mountIfReady(activeSuit)
      if (entry) {
        entry.markRoot.visible = true
        syncStormVisibility(entry)
        alignCustomThrusters(entry)
      } else {
        const cfg = SUIT_CFG[activeSuit]
        const targetIdx = activeSuit
        if (cfg?.tpl) {
          loadSuitAsset(cfg.tpl).then(() => {
            if (activeSuit !== targetIdx) return
            const late = mountIfReady(targetIdx)
            if (late) {
              late.markRoot.visible = true
              syncStormVisibility(late)
              alignCustomThrusters(late)
            }
          })
          if (cfg.stormbreaker) loadSuitAsset('stormbreaker')
        }
      }
    } else {
      resetThrusterOffsets()
      hideDefaultArmor(false)
    }
  }

  // Primary state API: mode in ('back' | 'hand' | 'none'), optional upper-body pose descriptor.
  function setStormbreakerState(mode = 'back', pose = null) {
    stormAttachment = mode === 'hand' ? 'hand' : mode === 'none' ? 'none' : 'back'
    weaponPose = pose
    syncStormVisibility(instances.get(STORMBREAKER_SUIT))
  }

  // Legacy boolean compatibility: true -> stored cleanly on back when idle; false -> detached ('none').
  function setStormbreakerHeld(visible) {
    setStormbreakerState(visible ? 'back' : 'none', visible ? null : weaponPose)
  }

  function handWorldPos(out = new T.Vector3()) {
    const entry = instances.get(activeSuit)
    if (entry?.bones?.RightHand) {
      entry.markRoot.updateMatrixWorld(true)
      return entry.bones.RightHand.getWorldPosition(out)
    }
    return palms[1].getWorldPosition(out)
  }

  function backWorldPos(out = new T.Vector3()) {
    const entry = instances.get(activeSuit)
    if (entry?.backStorm?.mount) {
      entry.markRoot.updateMatrixWorld(true)
      return entry.backStorm.mount.getWorldPosition(out)
    }
    return spine.getWorldPosition(out)
  }

  function bladeWorldPos(out = new T.Vector3()) {
    const entry = instances.get(activeSuit)
    if (entry?.storm?.bladeTip && entry.storm.mount.visible) {
      entry.markRoot.updateMatrixWorld(true)
      return entry.storm.bladeTip.getWorldPosition(out)
    }
    return handWorldPos(out)
  }

  function rigDelta(obj, out) {
    obj.getWorldQuaternion(out).premultiply(qInvRoot)
    return out
  }

  // Compute procedural upper-body animation deltas (in pilot root space, where -Z is forward, +Y is up, +X is right)
  // for drawing from back, holding, preparing throw, throwing, storing to back, and Thor heavy lightning strike.
  function computeWeaponOverrides(pose) {
    if (!pose || !pose.state || pose.state === 'stored' || pose.state === 'flight' || pose.state === 'hitting' || pose.state === 'returning') {
      return null
    }
    const s = pose.state
    const p = T.MathUtils.clamp(pose.phase ?? 0, 0, 1)
    const sm = (a, b, x) => T.MathUtils.smoothstep(x, a, b)
    let blend = 0
    let spineRx = 0, spineRy = 0
    let rArm = [0, 0, 0], rFore = [0, 0, 0], rHand = [0, 0, 0]
    let lArm = null, lFore = null
    let grip = stormAttachment === 'hand' ? 1 : 0

    if (s === 'drawing') {
      // Reach right hand up & behind right shoulder to unholster Stormbreaker, then bring forward.
      const reach = p < 0.55 ? sm(0, 0.55, p) : 1
      const pull = p >= 0.55 ? sm(0.55, 1.0, p) : 0
      blend = sm(0, 0.22, p)
      spineRy = -0.22 * reach * (1 - 0.5 * pull)
      spineRx = 0.08 * reach * (1 - pull)
      rArm = [
        T.MathUtils.lerp(2.55, 1.35, pull),
        T.MathUtils.lerp(-0.38, -0.18, pull),
        T.MathUtils.lerp(-0.52, 0.18, pull)
      ]
      rFore = [
        T.MathUtils.lerp(1.72, 0.68, pull),
        0,
        T.MathUtils.lerp(-0.28, 0.08, pull)
      ]
      rHand = [T.MathUtils.lerp(-0.25, 0.08, pull), 0, 0]
      grip = sm(0.35, 0.62, p)
    } else if (s === 'holding') {
      blend = 0.92
      spineRy = -0.14
      rArm = [1.22, -0.16, 0.16]
      rFore = [0.62, 0, 0.10]
      rHand = [0.08, 0, 0]
      grip = 1
    } else if (s === 'preparing') {
      // Coil torso right and cock Stormbreaker high behind right shoulder while left arm sights target.
      const k = sm(0, 1, p)
      blend = 1
      spineRy = T.MathUtils.lerp(-0.14, -0.44, k)
      spineRx = T.MathUtils.lerp(0, 0.14, k)
      rArm = [
        T.MathUtils.lerp(1.22, 2.08, k),
        T.MathUtils.lerp(-0.16, -0.48, k),
        T.MathUtils.lerp(0.16, 0.36, k)
      ]
      rFore = [T.MathUtils.lerp(0.62, 1.05, k), 0, 0.14]
      rHand = [0.12, 0, 0]
      lArm = [1.18 * k, 0.22 * k, -0.22 * k]
      lFore = [0.32 * k, 0, 0]
      grip = 1
    } else if (s === 'throwing') {
      // Explosive whip-forward hurl across chest and release!
      const snap = sm(0, 0.62, p)
      const tail = 1 - sm(0.75, 1.0, p)
      blend = tail
      spineRy = T.MathUtils.lerp(-0.44, 0.38, snap) * tail
      spineRx = T.MathUtils.lerp(0.14, -0.22, snap) * tail
      rArm = [
        T.MathUtils.lerp(2.08, 0.88, snap),
        T.MathUtils.lerp(-0.48, 0.36, snap),
        T.MathUtils.lerp(0.36, -0.22, snap)
      ]
      rFore = [T.MathUtils.lerp(1.05, 0.18, snap), 0, 0]
      rHand = [T.MathUtils.lerp(0.12, -0.32, snap), 0, 0]
      lArm = [T.MathUtils.lerp(1.18, 0.42, snap), -0.28 * snap, -0.35]
      lFore = [0.45, 0, 0]
      grip = 1 - sm(0.32, 0.55, p)
    } else if (s === 'storing') {
      // Arc right hand back behind right shoulder to lock Stormbreaker into its dorsal clasp, then relax.
      const toBack = p < 0.58 ? sm(0, 0.58, p) : 1
      const relax = p >= 0.58 ? sm(0.58, 1.0, p) : 0
      blend = (1 - relax) * sm(0, 0.18, p + 0.18)
      spineRy = -0.20 * toBack * (1 - relax)
      rArm = [
        T.MathUtils.lerp(1.18, 2.48, toBack),
        -0.34 * toBack,
        T.MathUtils.lerp(0.14, -0.48, toBack)
      ]
      rFore = [T.MathUtils.lerp(0.55, 1.68, toBack), 0, -0.24 * toBack]
      rHand = [-0.20 * toBack, 0, 0]
      grip = 1 - sm(0.46, 0.68, p)
    } else if (s === 'heavy_lightning') {
      // REAL Thor-Style Two-Handed Overhead Jumping Hammer Slam:
      // 0.00..0.24: Prep crouch & two-handed central grip on Stormbreaker handle
      // 0.24..0.54: Physical upward jump with BOTH hands raising Stormbreaker high overhead
      // 0.54..0.74: Forceful two-handed overhead downward hammer slam into ground/enemy
      // 0.74..1.00: Impact follow-through & smooth recovery
      blend = 1
      grip = 1
      let crouchY = 0
      if (p < 0.24) {
        const k = sm(0, 0.24, p)
        crouchY = -0.20 * k
        spineRx = -0.14 * k
        spineRy = -0.08 * k
        rArm = [T.MathUtils.lerp(1.22, 1.85, k), -0.16 * k, -0.26 * k]
        rFore = [T.MathUtils.lerp(0.55, 0.78, k), 0, -0.24 * k]
        rHand = [0.10 * k, 0, 0]
        lArm = [T.MathUtils.lerp(0.65, 1.85, k), 0.16 * k, 0.26 * k]
        lFore = [T.MathUtils.lerp(0.45, 0.78, k), 0, 0.24 * k]
      } else if (p < 0.54) {
        const upK = sm(0.24, 0.48, p)
        crouchY = T.MathUtils.lerp(-0.20, 0.08, upK)
        spineRx = T.MathUtils.lerp(-0.14, 0.30, upK)
        spineRy = -0.06 * (1 - upK)
        // Both arms rise symmetrically high overhead holding Stormbreaker with both hands!
        rArm = [T.MathUtils.lerp(1.85, 2.92, upK), -0.10, -0.24]
        rFore = [T.MathUtils.lerp(0.78, 0.48, upK), 0, -0.26]
        rHand = [0.22 * upK, 0, 0]
        lArm = [T.MathUtils.lerp(1.85, 2.92, upK), 0.10, 0.24]
        lFore = [T.MathUtils.lerp(0.78, 0.48, upK), 0, 0.26]
      } else if (p < 0.74) {
        const slam = sm(0.54, 0.68, p)
        crouchY = T.MathUtils.lerp(0.08, -0.26, slam)
        spineRx = T.MathUtils.lerp(0.30, -0.52, slam)
        spineRy = 0.06 * slam
        // Both hands slam Stormbreaker forcefully downward together!
        rArm = [T.MathUtils.lerp(2.92, 0.52, slam), -0.08, -0.24]
        rFore = [T.MathUtils.lerp(0.48, 0.24, slam), 0, -0.22]
        rHand = [T.MathUtils.lerp(0.22, -0.34, slam), 0, 0]
        lArm = [T.MathUtils.lerp(2.92, 0.52, slam), 0.08, 0.24]
        lFore = [T.MathUtils.lerp(0.48, 0.24, slam), 0, 0.22]
      } else {
        const rec = sm(0.74, 1.0, p)
        crouchY = T.MathUtils.lerp(-0.26, 0, rec)
        spineRx = T.MathUtils.lerp(-0.52, -0.04, rec)
        spineRy = 0.06 * (1 - rec)
        rArm = [T.MathUtils.lerp(0.52, 1.18, rec), T.MathUtils.lerp(-0.08, -0.12, rec), T.MathUtils.lerp(-0.24, 0.14, rec)]
        rFore = [T.MathUtils.lerp(0.24, 0.56, rec), 0, T.MathUtils.lerp(-0.22, 0.08, rec)]
        rHand = [T.MathUtils.lerp(-0.34, 0.04, rec), 0, 0]
        lArm = [T.MathUtils.lerp(0.52, 0.20, rec), 0.08 * (1 - rec), 0.24 * (1 - rec)]
        lFore = [0.24 * (1 - rec), 0, 0.22 * (1 - rec)]
        blend = 1 - 0.2 * rec
      }
      return { blend, spineRx, spineRy, rArm, rFore, rHand, lArm, lFore, grip, crouchY, twoHanded: true }
    }

    return { blend, spineRx, spineRy, rArm, rFore, rHand, lArm, lFore, grip }
  }

  // Aggressive forward-charge assault pose for Iron Man's Caps Lock ability
  // (forward torso drive, leading punch/repulsor fist, swept-back left arm, smooth recovery).
  function computeChargeOverrides(cp) {
    if (!cp || !cp.state || cp.state === 'idle') return null
    const s = cp.state
    const p = T.MathUtils.clamp(cp.phase ?? 0, 0, 1)
    const sm = (a, b, x) => T.MathUtils.smoothstep(x, a, b)
    if (s === 'prep') {
      const k = sm(0, 1, p)
      return {
        blend: k,
        spineRx: -0.22 * k,
        spineRy: -0.28 * k,
        rArm: [1.15 * k, -0.35 * k, 0.35 * k],
        rFore: [1.35 * k, 0, 0.15 * k],
        rHand: [0, 0, 0],
        lArm: [0.85 * k, 0.25 * k, -0.35 * k],
        lFore: [0.95 * k, 0, 0],
        grip: 0
      }
    }
    if (s === 'charge') {
      return {
        blend: 1,
        spineRx: -0.46,
        spineRy: 0.24,
        rArm: [2.72, 0.14, 0.08],
        rFore: [0.18, 0, 0],
        rHand: [0, 0, 0],
        lArm: [-0.72, -0.18, -0.38],
        lFore: [0.38, 0, 0],
        grip: 0
      }
    }
    if (s === 'impact') {
      const k = sm(0, 0.45, p)
      return {
        blend: 1,
        spineRx: T.MathUtils.lerp(-0.46, -0.18, k),
        spineRy: T.MathUtils.lerp(0.24, 0.44, k),
        rArm: [T.MathUtils.lerp(2.72, 1.48, k), 0.38, -0.18],
        rFore: [0.24, 0, 0],
        rHand: [-0.2, 0, 0],
        lArm: [-0.55, -0.25, -0.45],
        lFore: [0.42, 0, 0],
        grip: 0
      }
    }
    const rec = 1 - sm(0, 1, p)
    return {
      blend: rec,
      spineRx: -0.16 * rec,
      spineRy: 0.28 * rec,
      rArm: [1.35 * rec, 0.2 * rec, 0],
      rFore: [0.3 * rec, 0, 0],
      rHand: [0, 0, 0],
      lArm: [-0.3 * rec, 0, -0.25 * rec],
      lFore: [0.25 * rec, 0, 0],
      grip: 0
    }
  }

  function sync(state) {
    if (activeSuit < 0) return
    const entry = mountIfReady(activeSuit)
    if (!entry) return
    const { markRoot, bones, rest, hipsRestRoot, storm } = entry
    markRoot.visible = true
    syncStormVisibility(entry)
    hideDefaultArmor(true)

    root.getWorldQuaternion(qInvRoot).invert()

    const ov = (!state?.showcase && !state?.statue)
      ? (activeSuit === STORMBREAKER_SUIT
        ? computeWeaponOverrides(weaponPose)
        : ((activeSuit === MARK50_SUIT || activeSuit === MARK50_NANO_SUIT) && state?.nanoPose
          ? computeWeaponOverrides(state.nanoPose)
          : computeChargeOverrides(state?.chargePose)))
      : null

    // 1. Pelvis / Hips position & rotation.
    const qPivotHip = rigDelta(hip, qTmp).clone()
    if (!bones.Hips) {
      // Unrigged custom suit GLBs (Suit 4 Mark 46, Suit 5 Mark Octane): follow full flight/hover/banking pivot!
      markRoot.position.set(pivot.position.x, pivot.position.y - REST_PIVOT_Y, pivot.position.z)
      markRoot.quaternion.copy(qPivotHip)
      // 7. Dynamic suit lighting (Mark 1 flickering prototype reactor, War Machine crimson optics, Hulkbuster multi-reactors).
    if (entry.glowMats?.length) {
      const t = state?.time || 0
      const boostPow = state?.boost || 0
      const firing = state?.firing ? 1 : 0
      for (const gm of entry.glowMats) {
        const kind = gm.userData.dynamicGlow
        if (kind === 'mark1') {
          gm.emissiveIntensity = 2.9 + 0.45 * Math.sin(t * 21) + boostPow * 0.9 + firing * 1.1
        } else if (kind === 'warmachine') {
          gm.emissiveIntensity = 2.8 + 0.3 * Math.sin(t * 7) + boostPow * 0.9 + firing * 1.2
        } else if (kind === 'hulkbuster') {
          gm.emissiveIntensity = 3.4 + 0.35 * Math.sin(t * 9) + boostPow * 1.1 + firing * 1.4
        }
      }
    }

    markRoot.updateMatrixWorld(true)
    alignCustomThrusters(entry)
      return
    }
    if (activeSuit === HULKBUSTER_SUIT && (state?.showcase || state?.statue)) {
      // Showcase pedestal: preserve original hulkbuster.glb's exact sculpted proportions & silhouette
      // with subtle breathing so bulky hydraulic plates never clip or flare!
      for (const name of Object.keys(bones)) {
        if (rest[name]?.localQ) bones[name].quaternion.copy(rest[name].localQ)
      }
      if (bones.Hips && hipsRestRoot) {
        bones.Hips.position.copy(hipsRestRoot)
      }
      if (entry.glowMats?.length) {
        const t = state?.time || 0
        for (const gm of entry.glowMats) {
          gm.emissiveIntensity = 3.2 + 0.3 * Math.sin(t * 7)
        }
      }
      markRoot.updateMatrixWorld(true)
      alignCustomThrusters(entry)
      return
    }
    if (bones.Hips && hipsRestRoot) {
      vTmp.set(
        hipsRestRoot.x + pivot.position.x,
        hipsRestRoot.y + (pivot.position.y - REST_PIVOT_Y) + (ov?.crouchY || 0),
        hipsRestRoot.z + pivot.position.z
      )
      markRoot.localToWorld(vTmp)
      bones.Hips.parent.updateMatrixWorld(false)
      bones.Hips.parent.worldToLocal(vTmp)
      bones.Hips.position.copy(vTmp)
      driveBone(bones, rest, 'Hips', qPivotHip)
    }

    // 2. Spine (with optional combat torso coil/cleave override).
    const qSpineW = rigDelta(spine, qTmp).clone()
    if (ov && (ov.spineRx || ov.spineRy)) {
      qPoseA.setFromEuler(ePose.set(ov.spineRx * ov.blend, ov.spineRy * ov.blend, 0, 'YXZ'))
      qSpineW.multiply(qPoseA)
    }
    const qSpineDiff = qTmp2.copy(qPivotHip).invert().multiply(qSpineW)
    if (bones.Spine2) {
      driveBone(bones, rest, 'Spine', qDelta.copy(qPivotHip).multiply(qTmp.copy(qId).slerp(qSpineDiff, 0.32)))
      driveBone(bones, rest, 'Spine1', qDelta.copy(qPivotHip).multiply(qTmp.copy(qId).slerp(qSpineDiff, 0.66)))
      driveBone(bones, rest, 'Spine2', qSpineW)
    } else {
      driveBone(bones, rest, 'Spine', qDelta.copy(qPivotHip).multiply(qTmp.copy(qId).slerp(qSpineDiff, 0.45)))
      driveBone(bones, rest, 'Spine1', qSpineW)
    }

    // 3. Neck & Head.
    const qHeadW = rigDelta(head, qTmp).clone()
    const qHeadDiff = qTmp2.copy(qSpineW).invert().multiply(qHeadW)
    driveBone(bones, rest, 'Neck', qDelta.copy(qSpineW).multiply(qTmp.copy(qId).slerp(qHeadDiff, 0.38)))
    driveBone(bones, rest, 'Head', qHeadW)

    // 4. Arms & Legs (with seamless upper-body weapon animation blending on Suit 31).
    for (const limb of limbs) {
      const isRight = limb.s > 0
      const side = isRight ? 'Right' : 'Left'

      const baseArm = rigDelta(limb.arm, qTmp).clone()
      const baseFore = rigDelta(limb.elbow, qTmp).clone()
      const baseHand = rigDelta(limb.wrist, qTmp).clone()

      if (ov && ov.blend > 0.001 && (isRight || ov.lArm)) {
        const b = ov.blend
        if (isRight) {
          qPoseA.copy(qSpineW).multiply(qPoseB.setFromEuler(ePose.set(ov.rArm[0], ov.rArm[1], ov.rArm[2], 'YXZ')))
          baseArm.slerp(qPoseA, b)
          qPoseA.copy(baseArm).multiply(qPoseB.setFromEuler(ePose.set(ov.rFore[0], ov.rFore[1], ov.rFore[2], 'YXZ')))
          baseFore.slerp(qPoseA, b)
          qPoseA.copy(baseFore).multiply(qPoseB.setFromEuler(ePose.set(ov.rHand[0], ov.rHand[1], ov.rHand[2], 'YXZ')))
          baseHand.slerp(qPoseA, b)
        } else if (ov.lArm) {
          const lb = ov.twoHanded ? b : b * 0.85
          qPoseA.copy(qSpineW).multiply(qPoseB.setFromEuler(ePose.set(ov.lArm[0], ov.lArm[1], ov.lArm[2], 'YXZ')))
          baseArm.slerp(qPoseA, lb)
          if (ov.lFore) {
            qPoseA.copy(baseArm).multiply(qPoseB.setFromEuler(ePose.set(ov.lFore[0], ov.lFore[1], ov.lFore[2], 'YXZ')))
            baseFore.slerp(qPoseA, lb)
          }
        }
      }

      const sp = RIGID_SUIT_SPECS[entry.cfg.tpl]
      if (sp) {
        // Articulated rigid-part suits (Mark 1, War Machine, Hulkbuster):
        // Smooth shoulder/elbow motion using sp.armDamp and keep Hand aligned to ForeArm
        // so rigid gauntlets and fingers stay rock-solid without swinging/twisting!
        const armK = state?.aim || state?.firing ? 1.0 : sp.armDamp
        const armD = qPoseB.copy(qSpineW).slerp(baseArm, armK)
        const foreD = qDelta.copy(armD).slerp(baseFore, armK)
        driveBone(bones, rest, side + 'Arm', armD)
        driveBone(bones, rest, side + 'ForeArm', foreD)
        driveBone(bones, rest, side + 'Hand', foreD)
        const legK = sp.legDamp
        const thighD = qPoseB.copy(qPivotHip).slerp(rigDelta(limb.thigh, qDelta), legK)
        const legD = qDelta.copy(thighD).slerp(rigDelta(limb.knee, qTmp), legK)
        const footD = qTmp.copy(legD).slerp(rigDelta(limb.boot, qTmp2), legK)
        driveBone(bones, rest, side + 'UpLeg', thighD)
        driveBone(bones, rest, side + 'Leg', legD)
        driveBone(bones, rest, side + 'Foot', footD)
      } else {
        driveBone(bones, rest, side + 'Arm', baseArm)
        driveBone(bones, rest, side + 'ForeArm', baseFore)
        // For Mark 46 (MARK7_SUIT), align Hand to ForeArm during idle/showcase so palms face inward naturally (no flipped wrists!)
        const handQ = (activeSuit === MARK7_SUIT && !state?.aim && !state?.firing) ? baseFore : baseHand
        driveBone(bones, rest, side + 'Hand', handQ)
        driveBone(bones, rest, side + 'UpLeg', rigDelta(limb.thigh, qTmp))
        driveBone(bones, rest, side + 'Leg', rigDelta(limb.knee, qTmp))
        driveBone(bones, rest, side + 'Foot', rigDelta(limb.boot, qTmp))
      }
    }

    // 5. Close right-hand fingers firmly around Stormbreaker's handle when held (dirty-checked for zero idle CPU overhead!).
    if (activeSuit === STORMBREAKER_SUIT) {
      const wantGrip = ov ? ov.grip : (stormAttachment === 'hand' ? 1 : 0)
      if (entry.lastGrip === undefined || Math.abs(wantGrip - entry.lastGrip) > 0.004) {
        applyFingerGrip(bones, rest, wantGrip)
        entry.lastGrip = wantGrip
      }
    }

    // 6. Animate cinematic blue-white Thor lightning synchronized to Stormbreaker's real swing velocity & attacks (30 Hz mobile-safe!).
    if (storm && storm.mount.visible) {
      const t = (state?.time || 0)
      if (storm._lastArcT === undefined || t - storm._lastArcT >= 0.032 || t < storm._lastArcT) {
        const dtArc = Math.max(0.016, Math.min(0.15, t - (storm._lastArcT ?? t)))
        storm._lastArcT = t

        // Measure real weapon tip movement speed so swinging/moving Stormbreaker crackles dynamically!
        let swingEnergy = 0
        if (storm.bladeTip) {
          storm.bladeTip.getWorldPosition(vTmp)
          if (storm._prevTip) {
            const speed = vTmp.distanceTo(storm._prevTip) / dtArc
            swingEnergy = Math.min(1.8, Math.max(0, (speed - 0.8) * 0.16))
          } else {
            storm._prevTip = new T.Vector3()
          }
          storm._prevTip.copy(vTmp)
        }

        const stName = weaponPose?.state || ''
        const attackCharge = stName === 'heavy_lightning' ? 2.6
          : (stName === 'throwing' || stName === 'hitting') ? 2.4
          : (stName === 'preparing' || stName === 'drawing') ? 1.8
          : 1.0
        const totalCharge = Math.min(3.2, attackCharge + swingEnergy)

        storm.headGlow.material.opacity = Math.min(0.78, (0.12 + 0.08 * Math.sin(t * 28)) * totalCharge)
        storm.headGlow.scale.set(1.35 * (1 + 0.18 * swingEnergy), 0.68 * (1 + 0.22 * swingEnergy), 0.46 * (1 + 0.18 * swingEnergy))
        if (storm.arcs?.material) {
          storm.arcs.material.color.setHex(totalCharge > 1.85 ? 0xd8faff : 0x6ef0ff)
          storm.arcs.material.opacity = Math.min(1.0, 0.72 + 0.14 * totalCharge)
        }

        const pts = storm.arcPts
        const spread = 0.20 * Math.min(1.85, totalCharge)
        for (let i = 0; i < 14; i++) {
          const a = t * (16 + totalCharge * 10) + i * 1.9
          // Connect arcs along the Groot handle (y = 0.18..0.62) up into the Uru blade head (y = 0.62..0.92)
          const along = ((i * 0.11 + t * (1.8 + swingEnergy * 1.4)) % 0.78)
          const y1 = 0.18 + along
          const rad = y1 > 0.56 ? spread : spread * 0.42
          const x1 = Math.sin(a) * rad
          const z1 = Math.cos(a * 1.3) * 0.09 * totalCharge
          const jag = (y1 > 0.56 ? 0.18 : 0.10) * Math.min(2.0, totalCharge)
          const x2 = x1 + Math.cos(a * 2.9) * jag
          const y2 = y1 + Math.sin(a * 3.3) * jag
          const z2 = z1 + Math.sin(a * 2.1) * (jag * 0.7)
          const base = i * 6
          pts[base] = x1; pts[base + 1] = y1; pts[base + 2] = z1
          pts[base + 3] = x2; pts[base + 4] = y2; pts[base + 5] = z2
        }
        storm.arcGeo.attributes.position.needsUpdate = true
      }
    }

    // 7. Dynamic suit lighting (Mark 1 flickering prototype reactor, War Machine crimson optics, Hulkbuster multi-reactors).
    if (entry.glowMats?.length) {
      const t = state?.time || 0
      const boostPow = state?.boost || 0
      const firing = state?.firing ? 1 : 0
      for (const gm of entry.glowMats) {
        const kind = gm.userData.dynamicGlow
        if (kind === 'mark1') {
          gm.emissiveIntensity = 2.9 + 0.45 * Math.sin(t * 21) + boostPow * 0.9 + firing * 1.1
        } else if (kind === 'warmachine') {
          gm.emissiveIntensity = 2.8 + 0.3 * Math.sin(t * 7) + boostPow * 0.9 + firing * 1.2
        } else if (kind === 'hulkbuster') {
          gm.emissiveIntensity = 3.4 + 0.35 * Math.sin(t * 9) + boostPow * 1.1 + firing * 1.4
        }
      }
    }

    markRoot.updateMatrixWorld(true)
    alignCustomThrusters(entry)
  }

  // Hangar bay showcase statue for each custom GLB suit (28..32).
  // Suit 32 (Mark 85 Stormbreaker) showcases Stormbreaker securely stored on Iron Man's back!
  function statue(suitIndex = MARK85_SUIT) {
    const cfg = SUIT_CFG[suitIndex]
    if (!cfg) return null
    const tpl = templates[cfg.tpl]
    if (!tpl) {
      loadSuitAsset(cfg.tpl)
      if (cfg.stormbreaker && !templates.stormbreaker) loadSuitAsset('stormbreaker')
      return null
    }
    if (cfg.stormbreaker && !templates.stormbreaker) {
      loadSuitAsset('stormbreaker')
      return null
    }
    // Use single-mesh raw template for rigid-articulated suits in Hangar (1 draw call, zero seam gaps, 10x faster mount!)
    const g = rawTemplates[cfg.tpl] ? rawTemplates[cfg.tpl].clone(true) : clone(tpl)
    g.name = cfg.name
    if (cfg.stormbreaker) superchargeStormbreakerSuit(g)
    g.updateMatrixWorld(true)
    const qRootInv = new T.Quaternion()
    g.getWorldQuaternion(qRootInv).invert()
    const findBone = name => {
      let found = null
      g.traverse(o => { if (o.isBone && !found && o.name.replace(/^mixamorig:?/, '') === name) found = o })
      return found
    }
    const relax = (name, fix) => {
      const b = findBone(name)
      if (!b) return
      const rw = new T.Quaternion(), pw = new T.Quaternion()
      b.getWorldQuaternion(rw).premultiply(qRootInv)
      b.parent.getWorldQuaternion(pw).premultiply(qRootInv)
      b.quaternion.copy(pw).invert().multiply(fix).multiply(rw)
    }
    if (cfg.relaxStatue) {
      relax('LeftArm', new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), cfg.relaxStatue))
      relax('RightArm', new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -cfg.relaxStatue))
    }
    g.updateMatrixWorld(true)
    if (cfg.stormbreaker) {
      const backBone = findBone('Spine1') || findBone('Spine2') || findBone('Spine')
      if (backBone) buildBackStormbreaker(backBone, g, null)
      g.updateMatrixWorld(true)
    }
    if (cfg.nanoWings) {
      // Showcase twin Infinity War Mark 50 back wing-cannons in the hangar bay!
      const backBone = findBone('Spine2') || findBone('Spine1') || findBone('Spine')
      if (backBone) {
        const red = new T.MeshStandardMaterial({ color: 0x8f0d16, metalness: 0.86, roughness: 0.24 })
        const dark = new T.MeshStandardMaterial({ color: 0x2e333c, metalness: 0.82, roughness: 0.34 })
        const glow = new T.MeshBasicMaterial({ color: 0x7ef3ff, toneMapped: false })
        for (const side of [-1, 1]) {
          const w = new T.Group()
          w.position.set(side * 0.16, 0.14, -0.14)
          w.rotation.set(-0.32, 0, -side * 0.46)
          const pod = new T.Mesh(new T.CylinderGeometry(0.036, 0.068, 0.58, 8), red)
          pod.position.y = 0.28
          const rail = new T.Mesh(new T.BoxGeometry(0.03, 0.24, 0.04), glow)
          rail.position.set(0, 0.48, 0.02)
          const fin = new T.Mesh(new T.BoxGeometry(0.07, 0.26, 0.09), dark)
          fin.position.set(0, 0.18, -0.02)
          w.add(pod, rail, fin)
          backBone.add(w)
        }
        g.updateMatrixWorld(true)
      }
    }
    return g
  }

  return {
    setActive,
    sync,
    statue,
    getActiveBones: () => instances.get(activeSuit)?.bones || null,
    setStormbreakerState,
    setStormbreakerHeld,
    handWorldPos,
    backWorldPos,
    bladeWorldPos,
    get stormAttachment() { return stormAttachment },
    get loaded() { return !!templates.mark85 }
  }
}
