import * as T from 'three'

// Reusable Cinematic Iron Man Suit-Up & Removal Animation System.
// Uses 100% ACTUAL supplied GLB armor geometry, original materials, and textures — ZERO placeholder cubes!
// Automatically supports all 3 GLB archetypes present in the hangar:
//   1. Multi-part rigid hierarchy (e.g. Hulkbuster Mark 44 — 78 rigid meshes on rig nodes)
//   2. Skinned multi/single-mesh GLB (e.g. Mark 85, Mark 46, Stormbreaker)
//   3. Unrigged static multi/single-mesh GLB (e.g. Mark 1, War Machine)

// Exact 4-stage mechanical assembly timing (Phase 3 specification):
// Stage 1: Boots & Leg Armor -> Stage 2: Waist, Chest & Back -> Stage 3: Shoulders & Arms -> Stage 4: Helmet Last
const STAGE_TRACKS = {
  bootL:  { t0: 0.00, t1: 0.26, off: [-0.85, -0.10, -1.10], rot: [ 0.25,  0.40,  0.22] },
  bootR:  { t0: 0.02, t1: 0.28, off: [ 0.85, -0.10, -1.10], rot: [ 0.25, -0.40, -0.22] },
  legL:   { t0: 0.08, t1: 0.34, off: [-1.15,  0.10, -0.95], rot: [-0.20,  0.45,  0.30] },
  legR:   { t0: 0.10, t1: 0.36, off: [ 1.15,  0.10, -0.95], rot: [-0.20, -0.45, -0.30] },
  waist:  { t0: 0.24, t1: 0.50, off: [ 0.00,  0.05, -1.45], rot: [ 0.18,  0.00,  0.00] },
  chest:  { t0: 0.30, t1: 0.56, off: [ 0.00,  0.28, -1.75], rot: [-0.30,  0.00,  0.00] },
  back:   { t0: 0.32, t1: 0.58, off: [ 0.00,  0.35,  1.65], rot: [ 0.30,  0.00,  0.00] },
  armL:   { t0: 0.48, t1: 0.76, off: [-1.85,  0.35, -0.65], rot: [ 0.22,  0.55,  0.42] },
  armR:   { t0: 0.50, t1: 0.78, off: [ 1.85,  0.35, -0.65], rot: [ 0.22, -0.55, -0.42] },
  helmet: { t0: 0.72, t1: 0.96, off: [ 0.00,  1.35, -0.95], rot: [-0.42,  0.00,  0.00] }
}

const PART_KEYS = Object.keys(STAGE_TRACKS)

function classifyByBoneName(name) {
  if (!name) return null
  const n = name.replace(/^mixamorig:?/i, '')
  if (/head|neck/i.test(n)) return 'helmet'
  if (/left.*(foot|toe)/i.test(n)) return 'bootL'
  if (/right.*(foot|toe)/i.test(n)) return 'bootR'
  if (/left.*(upleg|leg|thigh|calf)/i.test(n)) return 'legL'
  if (/right.*(upleg|leg|thigh|calf)/i.test(n)) return 'legR'
  if (/left.*(shoulder|collar|arm|forearm|hand|finger|thumb|index|middle|ring|pinky)/i.test(n)) return 'armL'
  if (/right.*(shoulder|collar|arm|forearm|hand|finger|thumb|index|middle|ring|pinky)/i.test(n)) return 'armR'
  if (/hips|pelvis/i.test(n)) return 'waist'
  if (/spine|ribcage|chest/i.test(n)) return 'chest'
  return null
}

function classifyByNormalizedPos(nx, ny, nz) {
  // Normalized coordinates relative to suit bounding box:
  // ny in [0..1] (0 = soles, 1 = crown), nx = x / H, nz = z / H (-Z is front, +Z is back)
  if (ny >= 0.84 && Math.abs(nx) < 0.14) return 'helmet'
  if (ny < 0.16) return nx < 0 ? 'bootL' : 'bootR'
  if (ny < 0.48) return nx < 0 ? 'legL' : 'legR'
  if (ny >= 0.50 && Math.abs(nx) >= 0.145) return nx < 0 ? 'armL' : 'armR'
  if (ny < 0.58) return 'waist'
  return nz > 0.02 ? 'back' : 'chest'
}

// Builds a reusable real-geometry assembly rig from any loaded Three.js suit model.
// Returns { group, parts, height, apply(progress, opts), dispose() }
export function buildSuitAssemblyRig(sourceModel, opts = {}) {
  const group = new T.Group()
  group.name = 'RealGlbSuitAssembly'
  group.visible = false

  sourceModel.updateMatrixWorld(true)
  const rootInv = sourceModel.matrixWorld.clone().invert()

  // Measure normalized suit bounding box in sourceModel local space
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
    return { group, parts: [], height: 1.9, apply() {}, dispose() {} }
  }

  const size = box.getSize(new T.Vector3())
  const H = Math.max(0.5, size.y)
  const cx = (box.min.x + box.max.x) * 0.5
  const cz = (box.min.z + box.max.z) * 0.5
  const minY = box.min.y

  // Create one pivot container per anatomical stage
  const partGroups = {}
  const partMeta = []
  for (const key of PART_KEYS) {
    const g = new T.Group()
    g.name = 'SuitPart_' + key
    group.add(g)
    partGroups[key] = g
  }

  const isMultiPartRigid = meshes.length >= 12 && !meshes.some(m => m.isSkinnedMesh)
  const vA = new T.Vector3(), vB = new T.Vector3(), vC = new T.Vector3(), vMid = new T.Vector3()
  const localMat = new T.Matrix4()

  if (isMultiPartRigid) {
    // Archetype 1 (e.g. Hulkbuster Mark 44): directly group existing rigid meshes without slicing!
    for (const src of meshes) {
      localMat.copy(rootInv).multiply(src.matrixWorld)
      src.geometry.computeBoundingBox()
      src.geometry.boundingBox.getCenter(vMid).applyMatrix4(localMat)

      // Prefer parent rig node classification if available
      let key = null
      let p = src.parent
      while (p && p !== sourceModel) {
        key = classifyByBoneName(p.name)
        if (key) break
        p = p.parent
      }
      const nx = (vMid.x - cx) / H
      const ny = (vMid.y - minY) / H
      const nz = (vMid.z - cz) / H
      if (!key || key === 'chest') {
        key = classifyByNormalizedPos(nx, ny, nz)
      }

      const cloneMesh = new T.Mesh(src.geometry, src.material)
      cloneMesh.matrixAutoUpdate = false
      cloneMesh.matrix.copy(localMat)
      cloneMesh.matrixWorldNeedsUpdate = true
      partGroups[key].add(cloneMesh)
    }
  } else {
    // Archetype 2 & 3 (Skinned GLB like Mark 85/Mark 46 OR Static GLB like Mark 1/War Machine):
    // Partition each mesh's actual triangle index buffer by anatomical region, sharing GPU vertex buffers!
    for (const src of meshes) {
      localMat.copy(rootInv).multiply(src.matrixWorld)
      const g = src.geometry
      const pos = g.attributes.position
      const idx = g.index
      const triTotal = Math.floor((idx ? idx.count : pos.count) / 3)
      if (triTotal <= 0) continue

      const skinIdx = src.isSkinnedMesh ? g.attributes.skinIndex : null
      const bones = src.isSkinnedMesh ? src.skeleton?.bones : null

      // For SkinnedMesh (e.g. Mark 85, Mark 46, Stormbreaker), bake exact posed vertex positions
      // via src.applyBoneTransform() so non-skinned assembly pieces match the statue's exact scale & height!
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

      // Bucket triangles into anatomical stages
      const buckets = {}
      for (const k of PART_KEYS) buckets[k] = []

      for (let t = 0; t < triTotal; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2

        vA.fromBufferAttribute(bakedPosAttr, i0).applyMatrix4(localMat)
        vB.fromBufferAttribute(bakedPosAttr, i1).applyMatrix4(localMat)
        vC.fromBufferAttribute(bakedPosAttr, i2).applyMatrix4(localMat)
        vMid.copy(vA).add(vB).add(vC).multiplyScalar(1 / 3)

        let key = null
        if (skinIdx && bones) {
          const bName = bones[skinIdx.getX(i0)]?.name
          key = classifyByBoneName(bName)
        }
        const nx = (vMid.x - cx) / H
        const ny = (vMid.y - minY) / H
        const nz = (vMid.z - cz) / H
        if (!key || key === 'chest') {
          key = classifyByNormalizedPos(nx, ny, nz)
        }
        buckets[key].push(i0, i1, i2)
      }

      const mat = src.material
      for (const key of PART_KEYS) {
        const list = buckets[key]
        if (!list.length) continue
        const subGeo = new T.BufferGeometry()
        // Share original GPU vertex buffers (normal, uv) and use baked posed positions for skinned suits!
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

  // Finalize populated parts list with scaled offsets proportional to suit height
  const heightScale = H / 1.92
  for (const key of PART_KEYS) {
    const pg = partGroups[key]
    if (!pg.children.length) continue
    const tr = STAGE_TRACKS[key]
    partMeta.push({
      key,
      group: pg,
      t0: tr.t0,
      t1: tr.t1,
      off: new T.Vector3(tr.off[0] * heightScale, tr.off[1] * heightScale, tr.off[2] * heightScale),
      rot: tr.rot
    })
  }

  // Optional subtle cyan/suit-color assembly lock flash ring (no placeholder geometry!)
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

  const tmpOrigin = new T.Vector3()
  function apply(progress, { originOffset = null, reverse = false, stayEquipped = false } = {}) {
    const p = T.MathUtils.clamp(progress, 0, 1)
    const dirP = reverse ? (1 - p) : p
    group.visible = stayEquipped ? (dirP > 0.001) : (p > 0.001 && p < 0.999)

    for (const pm of partMeta) {
      const u = T.MathUtils.clamp((dirP - pm.t0) / (pm.t1 - pm.t0), 0, 1)
      // Smooth cubic deceleration + subtle mechanical lock-in rebound beat
      const ease = 1 - Math.pow(1 - u, 3)
      const inv = 1 - ease
      const snap = u > 0.85 && u < 1 ? Math.sin(((u - 0.85) / 0.15) * Math.PI) * 0.025 : 0

      pm.group.visible = u > 0.005
      if (originOffset) {
        tmpOrigin.copy(originOffset).add(pm.off)
        pm.group.position.copy(tmpOrigin).multiplyScalar(inv)
      } else {
        pm.group.position.copy(pm.off).multiplyScalar(inv + snap)
      }
      pm.group.rotation.set(pm.rot[0] * inv, pm.rot[1] * inv, pm.rot[2] * inv)
      const sc = 0.82 + 0.18 * ease
      pm.group.scale.setScalar(sc)
    }

    // Arc reactor ignition flash at end of assembly (fades cleanly to 0 when settled)
    const flash = dirP >= 0.995 ? 0 : T.MathUtils.smoothstep(dirP, 0.84, 1.0)
    lockRing.material.opacity = flash * Math.max(0, 1 - Math.abs(p - 0.92) * 5)
    lockRing.scale.setScalar(0.7 + flash * 2.2)
  }

  function dispose() {
    for (const pm of partMeta) {
      for (const ch of pm.group.children) {
        if (ch.isMesh && !isMultiPartRigid) ch.geometry?.dispose?.()
      }
    }
    lockRing.geometry.dispose()
    lockRing.material.dispose()
  }

  return { group, parts: partMeta, height: H, apply, dispose }
}
