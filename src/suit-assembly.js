import * as T from 'three'
import gsap from 'gsap'

// Reusable Modular Iron Man Suit-Up & Removal Animation System (GSAP-sequenced).
// Uses 100% ACTUAL supplied GLB armor geometry, original materials, and textures — ZERO placeholder geometry!
// Automatically supports all 3 GLB archetypes:
//   1. Multi-part rigid hierarchy (e.g. Hulkbuster Mark 44)
//   2. Skinned multi/single-mesh GLB (e.g. Mark 85, Mark 46, Stormbreaker, Mark 50)
//   3. Unrigged static multi/single-mesh GLB (e.g. Mark 1, War Machine)

// 22-Component Modular Suit-Up Sequence:
// Arc Reactor activates first -> Chest & Back -> Waist -> Shoulders & Upper Arms ->
// Forearms, Hands & Fingers -> Thighs, Calves & Boots -> Helmet -> Faceplate closes last.
const STAGE_TRACKS = {
  arcReactor:   { t0: 0.00, t1: 0.16, off: [ 0.00,  0.00, -0.26], rot: [ 0.00,  0.00,  0.00], lock: 0.014 },
  chest:        { t0: 0.03, t1: 0.25, off: [ 0.00,  0.04, -0.34], rot: [-0.14,  0.00,  0.00], lock: 0.022 },
  back:         { t0: 0.07, t1: 0.29, off: [ 0.00,  0.06,  0.38], rot: [ 0.14,  0.00,  0.00], lock: 0.022 },
  abdomen:      { t0: 0.11, t1: 0.33, off: [ 0.00, -0.05, -0.30], rot: [ 0.08,  0.00,  0.00], lock: 0.018 },
  waist:        { t0: 0.15, t1: 0.37, off: [ 0.00,  0.10, -0.28], rot: [ 0.10,  0.00,  0.00], lock: 0.018 },
  hipPlateL:    { t0: 0.18, t1: 0.40, off: [-0.28,  0.08, -0.18], rot: [ 0.06,  0.18,  0.14], lock: 0.016 },
  hipPlateR:    { t0: 0.20, t1: 0.42, off: [ 0.28,  0.08, -0.18], rot: [ 0.06, -0.18, -0.14], lock: 0.016 },
  shoulderL:    { t0: 0.22, t1: 0.44, off: [-0.36,  0.16, -0.14], rot: [ 0.08,  0.22,  0.24], lock: 0.024 },
  shoulderR:    { t0: 0.24, t1: 0.46, off: [ 0.36,  0.16, -0.14], rot: [ 0.08, -0.22, -0.24], lock: 0.024 },
  upperArmL:    { t0: 0.28, t1: 0.50, off: [-0.38,  0.08, -0.12], rot: [ 0.10,  0.18,  0.18], lock: 0.018 },
  upperArmR:    { t0: 0.30, t1: 0.52, off: [ 0.38,  0.08, -0.12], rot: [ 0.10, -0.18, -0.18], lock: 0.018 },
  elbowL:       { t0: 0.33, t1: 0.55, off: [-0.40,  0.02,  0.14], rot: [-0.12,  0.20,  0.14], lock: 0.016 },
  elbowR:       { t0: 0.35, t1: 0.57, off: [ 0.40,  0.02,  0.14], rot: [-0.12, -0.20, -0.14], lock: 0.016 },
  forearmL:     { t0: 0.38, t1: 0.60, off: [-0.42, -0.02, -0.22], rot: [-0.14,  0.26,  0.14], lock: 0.020 },
  forearmR:     { t0: 0.40, t1: 0.62, off: [ 0.42, -0.02, -0.22], rot: [-0.14, -0.26, -0.14], lock: 0.020 },
  wristPlateL:  { t0: 0.43, t1: 0.65, off: [-0.38, -0.06, -0.24], rot: [-0.16,  0.22,  0.12], lock: 0.014 },
  wristPlateR:  { t0: 0.45, t1: 0.67, off: [ 0.38, -0.06, -0.24], rot: [-0.16, -0.22, -0.12], lock: 0.014 },
  handL:        { t0: 0.47, t1: 0.69, off: [-0.36, -0.12, -0.26], rot: [ 0.18,  0.20,  0.16], lock: 0.016 },
  handR:        { t0: 0.49, t1: 0.71, off: [ 0.36, -0.12, -0.26], rot: [ 0.18, -0.20, -0.16], lock: 0.016 },
  fingersL:     { t0: 0.52, t1: 0.74, off: [-0.28, -0.16, -0.28], rot: [ 0.28,  0.14,  0.12], lock: 0.012 },
  fingersR:     { t0: 0.54, t1: 0.76, off: [ 0.28, -0.16, -0.28], rot: [ 0.28, -0.14, -0.12], lock: 0.012 },
  thighL:       { t0: 0.42, t1: 0.64, off: [-0.22,  0.18, -0.20], rot: [-0.10,  0.12,  0.08], lock: 0.020 },
  thighR:       { t0: 0.44, t1: 0.66, off: [ 0.22,  0.18, -0.20], rot: [-0.10, -0.12, -0.08], lock: 0.020 },
  thighPlateL:  { t0: 0.47, t1: 0.69, off: [-0.26,  0.12, -0.22], rot: [-0.08,  0.16,  0.10], lock: 0.016 },
  thighPlateR:  { t0: 0.49, t1: 0.71, off: [ 0.26,  0.12, -0.22], rot: [-0.08, -0.16, -0.10], lock: 0.016 },
  kneeL:        { t0: 0.51, t1: 0.73, off: [-0.20,  0.06, -0.28], rot: [ 0.14,  0.08,  0.04], lock: 0.016 },
  kneeR:        { t0: 0.53, t1: 0.75, off: [ 0.20,  0.06, -0.28], rot: [ 0.14, -0.08, -0.04], lock: 0.016 },
  calfL:        { t0: 0.55, t1: 0.77, off: [-0.20,  0.16, -0.26], rot: [ 0.12,  0.10,  0.06], lock: 0.020 },
  calfR:        { t0: 0.57, t1: 0.79, off: [ 0.20,  0.16, -0.26], rot: [ 0.12, -0.10, -0.06], lock: 0.020 },
  bootL:        { t0: 0.62, t1: 0.84, off: [-0.16,  0.22, -0.18], rot: [ 0.16,  0.08,  0.06], lock: 0.018 },
  bootR:        { t0: 0.64, t1: 0.86, off: [ 0.16,  0.22, -0.18], rot: [ 0.16, -0.08, -0.06], lock: 0.018 },
  helmet:       { t0: 0.72, t1: 0.90, off: [ 0.00,  0.28,  0.18], rot: [-0.18,  0.00,  0.00], lock: 0.022 },
  faceplate:    { t0: 0.78, t1: 0.95, off: [ 0.00,  0.12, -0.24], rot: [-0.88,  0.00,  0.00], lock: 0.016 },
  cannonMount:  { t0: 0.83, t1: 0.97, off: [ 0.24,  0.34,  0.36], rot: [ 0.24, -0.28,  0.10], lock: 0.020 },
  cannonBarrel: { t0: 0.87, t1: 1.00, off: [ 0.28,  0.38,  0.44], rot: [-0.36, -0.18,  0.00], lock: 0.016 }
}

export const COMPONENT_KEYS = Object.keys(STAGE_TRACKS)

function classifyWarMachineNode(nodeName, nx) {
  if (!nodeName) return null
  const side = nx < 0 ? 'L' : 'R'
  if (/^Chest_Armor_Front$/i.test(nodeName)) return 'chest'
  if (/^Arc_Reactor$/i.test(nodeName)) return 'arcReactor'
  if (/^Back_Armor$/i.test(nodeName)) return 'back'
  if (/^Abdomen_Armor$/i.test(nodeName)) return 'abdomen'
  if (/^Pelvis_Waist_Armor$/i.test(nodeName)) return 'waist'
  if (/^Hip_Side_Plate/i.test(nodeName)) return `hipPlate${side}`
  if (/^Shoulder_Pauldron/i.test(nodeName)) return `shoulder${side}`
  if (/^Upper_Arm/i.test(nodeName)) return `upperArm${side}`
  if (/^Elbow_Guard/i.test(nodeName)) return `elbow${side}`
  if (/^Forearm/i.test(nodeName)) return `forearm${side}`
  if (/^Wrist_Plate/i.test(nodeName)) return `wristPlate${side}`
  if (/^Hand_/i.test(nodeName)) return `hand${side}`
  if (/^Thigh_Plate/i.test(nodeName)) return `thighPlate${side}`
  if (/^Thigh_/i.test(nodeName)) return `thigh${side}`
  if (/^Knee_Guard/i.test(nodeName)) return `knee${side}`
  if (/^Shin_Lower_Leg/i.test(nodeName)) return `calf${side}`
  if (/^Boot_Foot/i.test(nodeName)) return `boot${side}`
  if (/^Helmet_Mask$/i.test(nodeName)) return 'faceplate'
  if (/^Helmet_Base$/i.test(nodeName)) return 'helmet'
  if (/^Shoulder_Cannon_Mount$/i.test(nodeName)) return 'cannonMount'
  if (/^Shoulder_Cannon_Barrel$/i.test(nodeName)) return 'cannonBarrel'
  return null
}

function classifyByBoneName(name) {
  if (!name) return null
  const n = name.replace(/^mixamorig:?/i, '')
  if (/head|neck/i.test(n)) return 'helmet'
  if (/left.*(thumb|index|middle|ring|pinky|finger)/i.test(n)) return 'fingersL'
  if (/right.*(thumb|index|middle|ring|pinky|finger)/i.test(n)) return 'fingersR'
  if (/left.*hand/i.test(n)) return 'handL'
  if (/right.*hand/i.test(n)) return 'handR'
  if (/left.*forearm/i.test(n)) return 'forearmL'
  if (/right.*forearm/i.test(n)) return 'forearmR'
  if (/left.*(shoulder|collar)/i.test(n)) return 'shoulderL'
  if (/right.*(shoulder|collar)/i.test(n)) return 'shoulderR'
  if (/left.*arm/i.test(n)) return 'upperArmL'
  if (/right.*arm/i.test(n)) return 'upperArmR'
  if (/left.*(foot|toe)/i.test(n)) return 'bootL'
  if (/right.*(foot|toe)/i.test(n)) return 'bootR'
  if (/left.*(leg|calf|shin)/i.test(n) && !/upleg/i.test(n)) return 'calfL'
  if (/right.*(leg|calf|shin)/i.test(n) && !/upleg/i.test(n)) return 'calfR'
  if (/left.*(upleg|thigh)/i.test(n)) return 'thighL'
  if (/right.*(upleg|thigh)/i.test(n)) return 'thighR'
  if (/hips|pelvis/i.test(n)) return 'waist'
  if (/spine|ribcage|chest/i.test(n)) return 'chest'
  return null
}

function classifyByNormalizedPos(nx, ny, nz, boneHint = null) {
  // Normalized coordinates relative to suit bounding box:
  // ny in [0..1] (0 = soles, 1 = crown), nx = x / H, nz = z / H (-Z is front, +Z is back)
  if (boneHint === 'helmet' || (ny >= 0.84 && Math.abs(nx) < 0.14)) {
    return nz < -0.025 && ny < 0.955 ? 'faceplate' : 'helmet'
  }
  if (boneHint === 'fingersL' || boneHint === 'fingersR') return boneHint
  if (boneHint === 'handL' || boneHint === 'handR') return boneHint
  if (boneHint === 'forearmL' || boneHint === 'forearmR') return boneHint
  if (boneHint === 'shoulderL' || boneHint === 'shoulderR') return boneHint
  if (boneHint === 'upperArmL' || boneHint === 'upperArmR') return boneHint
  if (boneHint === 'bootL' || boneHint === 'bootR') return boneHint
  if (boneHint === 'calfL' || boneHint === 'calfR') return boneHint
  if (boneHint === 'thighL' || boneHint === 'thighR') return boneHint

  if (ny < 0.11) return nx < 0 ? 'bootL' : 'bootR'
  if (ny < 0.29) return nx < 0 ? 'calfL' : 'calfR'
  if (ny < 0.48) return nx < 0 ? 'thighL' : 'thighR'
  if (ny >= 0.50 && Math.abs(nx) >= 0.145) {
    const side = nx < 0 ? 'L' : 'R'
    if (ny >= 0.74 && Math.abs(nx) < 0.24) return 'shoulder' + side
    if (ny >= 0.60) return 'upperArm' + side
    if (ny >= 0.49) return 'forearm' + side
    if (ny >= 0.43) return 'hand' + side
    return 'fingers' + side
  }
  if (ny < 0.58) return 'waist'
  if (nz < -0.075 && ny >= 0.67 && ny <= 0.77 && Math.abs(nx) < 0.055) return 'arcReactor'
  return nz > 0.02 ? 'back' : 'chest'
}

// Builds a reusable modular assembly rig from any loaded Three.js suit model,
// complete with a GSAP-powered timeline controller for full and per-component animations.
export function buildSuitAssemblyRig(sourceModel, opts = {}) {
  const group = new T.Group()
  group.name = 'RealGlbSuitAssembly'
  group.visible = false

  sourceModel.updateMatrixWorld(true)
  const rootInv = sourceModel.matrixWorld.clone().invert()

  const box = new T.Box3()
  const meshes = []
  sourceModel.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return
    meshes.push(o)
    o.geometry.computeBoundingBox()
    if (o.geometry.boundingBox) {
      const m = rootInv.clone().multiply(o.matrixWorld)
      const bb = o.geometry.boundingBox.clone().applyMatrix4(m)
      box.union(bb)
    }
  })

  if (!meshes.length || box.isEmpty()) {
    return {
      group,
      parts: [],
      partMap: new Map(),
      height: 1.9,
      apply() {},
      controller: null,
      dispose() {}
    }
  }

  const size = box.getSize(new T.Vector3())
  const H = Math.max(0.5, size.y)
  const cx = (box.min.x + box.max.x) * 0.5
  const cz = (box.min.z + box.max.z) * 0.5
  const minY = box.min.y

  const partGroups = {}
  const partMeta = []
  const partMap = new Map()
  for (const key of COMPONENT_KEYS) {
    const g = new T.Group()
    g.name = 'SuitPart_' + key
    group.add(g)
    partGroups[key] = g
  }

  const isMultiPartRigid = meshes.length >= 12 && !meshes.some(m => m.isSkinnedMesh)
  const vA = new T.Vector3(), vB = new T.Vector3(), vC = new T.Vector3(), vMid = new T.Vector3()
  const localMat = new T.Matrix4()

  if (isMultiPartRigid) {
    for (const src of meshes) {
      localMat.copy(rootInv).multiply(src.matrixWorld)
      src.geometry.computeBoundingBox()
      src.geometry.boundingBox.getCenter(vMid).applyMatrix4(localMat)

      let boneHint = null
      let p = src.parent
      while (p && p !== sourceModel) {
        boneHint = classifyByBoneName(p.name)
        if (boneHint) break
        p = p.parent
      }
      const nx = (vMid.x - cx) / H
      const ny = (vMid.y - minY) / H
      const nz = (vMid.z - cz) / H
      const wmKey = classifyWarMachineNode(src.parent?.name || src.name, nx)
      const key = wmKey || classifyByNormalizedPos(nx, ny, nz, boneHint)

      const cloneMesh = new T.Mesh(src.geometry, src.material)
      cloneMesh.matrixAutoUpdate = false
      cloneMesh.matrix.copy(localMat)
      cloneMesh.matrixWorldNeedsUpdate = true
      partGroups[key].add(cloneMesh)
    }
  } else {
    for (const src of meshes) {
      localMat.copy(rootInv).multiply(src.matrixWorld)
      const g = src.geometry
      const pos = g.attributes.position
      const idx = g.index
      const triTotal = Math.floor((idx ? idx.count : pos.count) / 3)
      if (triTotal <= 0) continue

      const skinIdx = src.isSkinnedMesh ? g.attributes.skinIndex : null
      const bones = src.isSkinnedMesh ? src.skeleton?.bones : null

      let bakedPosAttr = pos
      if (src.isSkinnedMesh && typeof src.applyBoneTransform === 'function') {
        const baked = new Float32Array(pos.count * 3)
        for (let vi = 0; vi < pos.count; vi++) {
          vA.fromBufferAttribute(pos, vi)
          src.applyBoneTransform(vi, vA)
          baked[vi * 3] = vA.x
          baked[vi * 3 + 1] = vA.y
          baked[vi * 3 + 2] = vA.z
        }
        bakedPosAttr = new T.Float32BufferAttribute(baked, 3)
      }

      const buckets = {}
      for (const k of COMPONENT_KEYS) buckets[k] = []

      for (let t = 0; t < triTotal; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2

        vA.fromBufferAttribute(bakedPosAttr, i0).applyMatrix4(localMat)
        vB.fromBufferAttribute(bakedPosAttr, i1).applyMatrix4(localMat)
        vC.fromBufferAttribute(bakedPosAttr, i2).applyMatrix4(localMat)
        vMid.copy(vA).add(vB).add(vC).multiplyScalar(1 / 3)

        let boneHint = null
        if (skinIdx && bones) {
          const bName = bones[skinIdx.getX(i0)]?.name
          boneHint = classifyByBoneName(bName)
        }
        const nx = (vMid.x - cx) / H
        const ny = (vMid.y - minY) / H
        const nz = (vMid.z - cz) / H
        const key = classifyByNormalizedPos(nx, ny, nz, boneHint)
        buckets[key].push(i0, i1, i2)
      }

      const mat = src.material
      for (const key of COMPONENT_KEYS) {
        const list = buckets[key]
        if (!list.length) continue
        const subGeo = new T.BufferGeometry()
        for (const [attrName, attr] of Object.entries(g.attributes)) {
          if (attrName === 'skinIndex' || attrName === 'skinWeight') continue
          subGeo.setAttribute(attrName, attrName === 'position' ? bakedPosAttr : attr)
        }
        subGeo.setIndex(list)
        const subMesh = new T.Mesh(subGeo, mat)
        subMesh.matrixAutoUpdate = false
        subMesh.matrix.copy(localMat)
        subMesh.matrixWorldNeedsUpdate = true
        partGroups[key].add(subMesh)
      }
    }
  }

  const heightScale = H / 1.92
  for (const key of COMPONENT_KEYS) {
    const pg = partGroups[key]
    if (!pg.children.length) continue
    const tr = STAGE_TRACKS[key]
    const meta = {
      key,
      group: pg,
      t0: tr.t0,
      t1: tr.t1,
      lock: tr.lock ?? 0.018,
      off: new T.Vector3(tr.off[0] * heightScale, tr.off[1] * heightScale, tr.off[2] * heightScale),
      rot: tr.rot,
      progress: 0
    }
    partMeta.push(meta)
    partMap.set(key, meta)
  }

  // Arc Reactor activation ring & pulse
  const lockRing = new T.Mesh(
    new T.TorusGeometry(0.16 * heightScale, 0.018 * heightScale, 8, 28),
    new T.MeshBasicMaterial({
      color: opts.glowColor ?? 0x7ef4ff,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  )
  lockRing.position.set(0, H * 0.72, -0.22 * heightScale)
  group.add(lockRing)

  const NANO_N = 48
  const nanoPos = new Float32Array(NANO_N * 3)
  const nanoSeed = new Float32Array(NANO_N * 3)
  for (let i = 0; i < NANO_N; i++) {
    const a = (i / NANO_N) * Math.PI * 2 + (i % 5) * 0.31
    nanoSeed[i * 3] = Math.cos(a) * (0.28 + (i % 4) * 0.12)
    nanoSeed[i * 3 + 1] = -0.65 + (i / NANO_N) * 1.15
    nanoSeed[i * 3 + 2] = Math.sin(a) * 0.22
  }
  const nanoGeo = new T.BufferGeometry()
  nanoGeo.setAttribute('position', new T.BufferAttribute(nanoPos, 3))
  const nanoMat = new T.PointsMaterial({
    color: opts.glowColor ?? 0x6ef2ff,
    size: 0.045 * heightScale,
    transparent: true,
    opacity: 0,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  })
  const nanoPoints = new T.Points(nanoGeo, nanoMat)
  nanoPoints.frustumCulled = false
  group.add(nanoPoints)

  const tmpOrigin = new T.Vector3()
  function applyComponent(pm, u, originOffset = null) {
    const ease = 1 - Math.pow(1 - u, 3)
    const inv = 1 - ease
    const snap = u > 0.84 && u < 1 ? Math.sin(((u - 0.84) / 0.16) * Math.PI) * pm.lock : 0

    pm.progress = u
    pm.group.visible = u > 0.005
    if (originOffset) {
      tmpOrigin.copy(originOffset).multiplyScalar(0.35).add(pm.off)
      pm.group.position.copy(tmpOrigin).multiplyScalar(inv)
    } else {
      pm.group.position.copy(pm.off).multiplyScalar(inv + snap)
    }
    pm.group.rotation.set(pm.rot[0] * inv, pm.rot[1] * inv, pm.rot[2] * inv)
    const sc = 0.86 + 0.14 * ease
    pm.group.scale.setScalar(sc)
  }

  function updateVfx(dirP, p) {
    const waveVis = dirP > 0.02 && dirP < 0.98 ? Math.sin(dirP * Math.PI) : 0
    nanoPoints.visible = waveVis > 0.02
    if (nanoPoints.visible) {
      nanoMat.opacity = 0.82 * waveVis
      const chestY = H * 0.72
      for (let i = 0; i < NANO_N; i++) {
        const spread = Math.min(1, dirP * 1.25)
        nanoPos[i * 3] = nanoSeed[i * 3] * spread * heightScale
        nanoPos[i * 3 + 1] = chestY + nanoSeed[i * 3 + 1] * spread * heightScale
        nanoPos[i * 3 + 2] = (-0.16 + nanoSeed[i * 3 + 2] * spread) * heightScale
      }
      nanoGeo.attributes.position.needsUpdate = true
    }

    const startPulse = dirP < 0.25 ? Math.sin((dirP / 0.25) * Math.PI) * 0.85 : 0
    const endFlash = dirP >= 0.995 ? 0 : T.MathUtils.smoothstep(dirP, 0.84, 1.0)
    const flash = Math.max(startPulse, endFlash)
    lockRing.material.opacity = flash * Math.max(0, 1 - Math.abs(p - 0.92) * 4.5)
    lockRing.scale.setScalar(0.65 + flash * 1.9)
  }

  function apply(progress, { originOffset = null, reverse = false, stayEquipped = false } = {}) {
    const p = T.MathUtils.clamp(progress, 0, 1)
    const dirP = reverse ? (1 - p) : p
    group.visible = stayEquipped ? (dirP > 0.001) : (p > 0.001 && p < 0.999)

    for (const pm of partMeta) {
      const u = T.MathUtils.clamp((dirP - pm.t0) / (pm.t1 - pm.t0), 0, 1)
      applyComponent(pm, u, originOffset)
    }
    updateVfx(dirP, p)
  }

  // GSAP-sequenced modular suit-up & per-component animation controller
  function createController() {
    const state = { progress: 0 }
    let masterTl = null
    const compTweens = new Map()

    function killAll() {
      masterTl?.kill?.()
      masterTl = null
      for (const tw of compTweens.values()) tw.kill()
      compTweens.clear()
    }

    function playFullSuitUp({
      duration = 2.2,
      reverse = false,
      originOffset = null,
      stayEquipped = false,
      onUpdate = null,
      onComplete = null
    } = {}) {
      killAll()
      state.progress = 0
      group.visible = true
      masterTl = gsap.timeline({
        onUpdate: () => {
          apply(state.progress, { originOffset, reverse, stayEquipped })
          onUpdate?.(state.progress)
        },
        onComplete: () => {
          apply(1, { originOffset, reverse, stayEquipped })
          onComplete?.()
        }
      })
      masterTl.to(state, { progress: 1, duration, ease: 'power2.inOut' })
      return masterTl
    }

    function playComponent(key, {
      duration = 0.55,
      reverse = false,
      originOffset = null,
      onUpdate = null,
      onComplete = null
    } = {}) {
      const pm = partMap.get(key)
      if (!pm) return null
      compTweens.get(key)?.kill()
      group.visible = true
      const proxy = { u: reverse ? 1 : 0 }
      const targetU = reverse ? 0 : 1
      const tw = gsap.to(proxy, {
        u: targetU,
        duration,
        ease: reverse ? 'power2.in' : 'back.out(1.35)',
        onUpdate: () => {
          applyComponent(pm, T.MathUtils.clamp(proxy.u, 0, 1), originOffset)
          onUpdate?.(proxy.u, key)
        },
        onComplete: () => {
          applyComponent(pm, targetU, originOffset)
          compTweens.delete(key)
          onComplete?.(key)
        }
      })
      compTweens.set(key, tw)
      return tw
    }

    return {
      playFullSuitUp,
      playComponent,
      pause: () => masterTl?.pause(),
      resume: () => masterTl?.resume(),
      seek: t => masterTl?.seek(t),
      setProgress: p => {
        if (masterTl) masterTl.progress(T.MathUtils.clamp(p, 0, 1))
        else apply(p)
      },
      setSpeed: rate => masterTl?.timeScale(rate),
      kill: killAll,
      get components() { return partMeta.map(m => m.key) },
      get active() { return !!(masterTl?.isActive() || compTweens.size) }
    }
  }

  const controller = createController()

  function dispose() {
    controller.kill()
    for (const pm of partMeta) {
      for (const ch of pm.group.children) {
        if (ch.isMesh && !isMultiPartRigid) ch.geometry?.dispose?.()
      }
    }
    nanoGeo.dispose()
    nanoMat.dispose()
    lockRing.geometry.dispose()
    lockRing.material.dispose()
  }

  return { group, parts: partMeta, partMap, height: H, apply, controller, dispose }
}
