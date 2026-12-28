import * as T from 'three'
import gsap from 'gsap'

// Dedicated 32-Part War Machine Cinematic Suit-Up System (GSAP-sequenced).
// Completely separate from legacy Iron Man suit animations:
// - Uses 100% intact Blender-separated nodes from warmachine-parts.glb (zero triangle slicing).
// - Preserves exact native +Z forward orientation (chest/faceplate front, back/cannon rear).
// - Each of the 32 components flies from its own 3D approach vector, rotates in mid-air, and locks onto Tony Stark.

const WM_PART_TRACKS = {
  // Phase 1: Core Torso & Waist (0.00 - 0.36)
  Back:                   { t0: 0.00, t1: 0.24, off: [ 0.00,  0.42, -1.55], rot: [ 0.38,  0.00,  0.00], lock: 0.020 },
  Chest:                  { t0: 0.04, t1: 0.28, off: [ 0.00,  0.48,  1.65], rot: [-0.42,  0.00,  0.00], lock: 0.024 },
  Abdomen:                { t0: 0.10, t1: 0.32, off: [ 0.00, -0.28,  1.25], rot: [ 0.26,  0.00,  0.00], lock: 0.018 },
  Waist_Pelvis:           { t0: 0.14, t1: 0.36, off: [ 0.00, -0.42,  1.30], rot: [ 0.22,  0.00,  0.00], lock: 0.020 },
  HipPlate_L:             { t0: 0.18, t1: 0.38, off: [ 1.25, -0.10,  0.30], rot: [ 0.14, -0.55, -0.35], lock: 0.016 },
  HipPlate_R:             { t0: 0.19, t1: 0.39, off: [-1.25, -0.10,  0.30], rot: [ 0.14,  0.55,  0.35], lock: 0.016 },

  // Phase 2: Legs — Boots, Shins, Knees, Thighs (0.22 - 0.60)
  Foot_L:                 { t0: 0.22, t1: 0.44, off: [ 0.72, -0.35,  1.15], rot: [ 0.45, -0.35, -0.20], lock: 0.018 },
  Foot_R:                 { t0: 0.24, t1: 0.46, off: [-0.72, -0.35,  1.15], rot: [ 0.45,  0.35,  0.20], lock: 0.018 },
  Shin_L:                 { t0: 0.28, t1: 0.50, off: [ 0.95, -0.12,  1.20], rot: [-0.28, -0.65, -0.28], lock: 0.020 },
  Shin_R:                 { t0: 0.30, t1: 0.52, off: [-0.95, -0.12,  1.20], rot: [-0.28,  0.65,  0.28], lock: 0.020 },
  Knee_L:                 { t0: 0.34, t1: 0.54, off: [ 0.38,  0.08,  1.38], rot: [ 0.52, -0.22,  0.00], lock: 0.016 },
  Knee_R:                 { t0: 0.36, t1: 0.56, off: [-0.38,  0.08,  1.38], rot: [ 0.52,  0.22,  0.00], lock: 0.016 },
  Thigh_L:                { t0: 0.38, t1: 0.58, off: [ 1.22,  0.24,  0.65], rot: [-0.22, -0.52, -0.30], lock: 0.020 },
  Thigh_R:                { t0: 0.40, t1: 0.60, off: [-1.22,  0.24,  0.65], rot: [-0.22,  0.52,  0.30], lock: 0.020 },
  ThighPlate_L:           { t0: 0.42, t1: 0.62, off: [ 1.35,  0.14,  0.85], rot: [ 0.18, -0.68, -0.25], lock: 0.016 },
  ThighPlate_R:           { t0: 0.44, t1: 0.64, off: [-1.35,  0.14,  0.85], rot: [ 0.18,  0.68,  0.25], lock: 0.016 },

  // Phase 3: Arms, Elbows, Forearms, Wrists & Hands (0.42 - 0.78)
  Shoulder_L:             { t0: 0.42, t1: 0.64, off: [ 1.32,  0.72, -0.25], rot: [ 0.25, -0.45, -0.55], lock: 0.022 },
  Shoulder_R:             { t0: 0.44, t1: 0.66, off: [-1.32,  0.72, -0.25], rot: [ 0.25,  0.45,  0.55], lock: 0.022 },
  UpperArm_L:             { t0: 0.48, t1: 0.68, off: [ 1.52,  0.32,  0.22], rot: [ 0.20, -0.58, -0.42], lock: 0.018 },
  UpperArm_R:             { t0: 0.50, t1: 0.70, off: [-1.52,  0.32,  0.22], rot: [ 0.20,  0.58,  0.42], lock: 0.018 },
  Elbow_L:                { t0: 0.52, t1: 0.71, off: [ 1.45,  0.10, -0.45], rot: [-0.30, -0.45, -0.25], lock: 0.014 },
  Elbow_R:                { t0: 0.54, t1: 0.73, off: [-1.45,  0.10, -0.45], rot: [-0.30,  0.45,  0.25], lock: 0.014 },
  Forearm_L:              { t0: 0.56, t1: 0.75, off: [ 1.36, -0.08,  1.05], rot: [-0.28, -0.62, -0.28], lock: 0.018 },
  Forearm_R:              { t0: 0.58, t1: 0.77, off: [-1.36, -0.08,  1.05], rot: [-0.28,  0.62,  0.28], lock: 0.018 },
  WristPlate_L:           { t0: 0.60, t1: 0.78, off: [ 1.24, -0.18,  1.12], rot: [-0.22, -0.48, -0.20], lock: 0.014 },
  WristPlate_R:           { t0: 0.62, t1: 0.80, off: [-1.24, -0.18,  1.12], rot: [-0.22,  0.48,  0.20], lock: 0.014 },
  Hand_L:                 { t0: 0.64, t1: 0.82, off: [ 1.04, -0.34,  1.24], rot: [ 0.34, -0.42, -0.26], lock: 0.016 },
  Hand_R:                 { t0: 0.66, t1: 0.84, off: [-1.04, -0.34,  1.24], rot: [ 0.34,  0.42,  0.26], lock: 0.016 },

  // Phase 4: Helmet, Faceplate & Shoulder Cannon (0.72 - 1.00)
  Helmet_Shell:           { t0: 0.72, t1: 0.90, off: [ 0.00,  0.92, -0.88], rot: [ 0.35,  0.00,  0.00], lock: 0.020 },
  Faceplate:              { t0: 0.80, t1: 0.96, off: [ 0.00,  0.54,  1.42], rot: [-0.92,  0.00,  0.00], lock: 0.018 },
  Shoulder_Cannon_Mount:  { t0: 0.84, t1: 0.97, off: [ 0.42,  0.86, -1.25], rot: [ 0.42, -0.36,  0.14], lock: 0.018 },
  Shoulder_Cannon_Barrel: { t0: 0.88, t1: 1.00, off: [ 0.48,  0.98, -1.58], rot: [-0.52, -0.24,  0.00], lock: 0.016 }
}

function resolveWarMachinePartKey(nodeName, worldCenterX) {
  if (!nodeName) return null
  if (WM_PART_TRACKS[nodeName]) {
    // Fix swapped Forearm_L / Forearm_R in warmachine-parts.glb using actual +X (Left) / -X (Right)
    if (/^Forearm_/i.test(nodeName)) {
      return worldCenterX >= 0 ? 'Forearm_L' : 'Forearm_R'
    }
    return nodeName
  }
  return null
}

export function buildWarMachineAssemblyRig(sourceModel, opts = {}) {
  const group = new T.Group()
  group.name = 'WarMachineAssemblyRig'
  group.visible = false

  sourceModel.updateMatrixWorld(true)
  const rootInv = sourceModel.matrixWorld.clone().invert()
  const box = new T.Box3().setFromObject(sourceModel)
  const size = box.getSize(new T.Vector3())
  const center = box.getCenter(new T.Vector3())
  const H = size.y || 1.94
  const heightScale = H / 1.94

  const meshes = []
  sourceModel.traverse(o => {
    if (o.isMesh && o.geometry?.attributes?.position) meshes.push(o)
  })

  const partMeta = []
  const partMap = new Map()
  const localMat = new T.Matrix4()
  const vMid = new T.Vector3()
  const tmpOrigin = new T.Vector3()

  for (const src of meshes) {
    localMat.copy(rootInv).multiply(src.matrixWorld)
    src.geometry.computeBoundingBox()
    src.geometry.boundingBox.getCenter(vMid).applyMatrix4(localMat)

    const rawName = src.parent?.name || src.name
    const key = resolveWarMachinePartKey(rawName, vMid.x - center.x) || 'Chest'
    const tr = WM_PART_TRACKS[key]

    // Pivot wrapper at the part's local center so mid-air rotation spins cleanly around the armor piece itself
    const partHolder = new T.Group()
    partHolder.name = 'WM_Holder_' + key

    const pivot = new T.Group()
    pivot.position.copy(vMid)
    partHolder.add(pivot)

    const cloneMesh = new T.Mesh(src.geometry, src.material)
    cloneMesh.matrixAutoUpdate = false
    cloneMesh.matrix.makeTranslation(-vMid.x, -vMid.y, -vMid.z).multiply(localMat)
    cloneMesh.matrixWorldNeedsUpdate = true
    cloneMesh.castShadow = src.castShadow
    cloneMesh.receiveShadow = src.receiveShadow
    pivot.add(cloneMesh)

    group.add(partHolder)

    const meta = {
      key,
      group: pivot,
      holder: partHolder,
      restPos: vMid.clone(),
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

  // Red tactical Arc Reactor activation ring (+Z front)
  const lockRing = new T.Mesh(
    new T.TorusGeometry(0.16 * heightScale, 0.018 * heightScale, 8, 28),
    new T.MeshBasicMaterial({
      color: opts.glowColor ?? 0xff3b30,
      transparent: true,
      opacity: 0,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  )
  lockRing.position.set(0, H * 0.72, 0.22 * heightScale)
  group.add(lockRing)

  function applyPart(pm, u, originOffset = null) {
    const ease = 1 - Math.pow(1 - u, 3)
    const inv = 1 - ease
    const snap = u > 0.86 && u < 1 ? Math.sin(((u - 0.86) / 0.14) * Math.PI) * pm.lock : 0

    pm.progress = u
    pm.holder.visible = u > 0.005
    if (!pm.holder.visible) return

    if (originOffset) {
      tmpOrigin.copy(originOffset).multiplyScalar(0.25).add(pm.off)
      pm.group.position.copy(pm.restPos).addScaledVector(tmpOrigin, inv + snap)
    } else {
      pm.group.position.copy(pm.restPos).addScaledVector(pm.off, inv + snap)
    }
    pm.group.rotation.set(pm.rot[0] * inv, pm.rot[1] * inv, pm.rot[2] * inv)
    const sc = 0.82 + 0.18 * ease
    pm.group.scale.setScalar(sc)
  }

  function apply(progress, { originOffset = null, reverse = false, stayEquipped = false } = {}) {
    const p = T.MathUtils.clamp(progress, 0, 1)
    const dirP = reverse ? (1 - p) : p
    group.visible = stayEquipped ? (dirP > 0.001) : (p > 0.001 && p < 0.999)

    for (const pm of partMeta) {
      const u = T.MathUtils.clamp((dirP - pm.t0) / (pm.t1 - pm.t0), 0, 1)
      applyPart(pm, u, originOffset)
    }

    const startPulse = dirP < 0.25 ? Math.sin((dirP / 0.25) * Math.PI) * 0.85 : 0
    const endFlash = dirP >= 0.995 ? 0 : T.MathUtils.smoothstep(dirP, 0.86, 1.0)
    const flash = Math.max(startPulse, endFlash)
    lockRing.material.opacity = flash * Math.max(0, 1 - Math.abs(p - 0.93) * 4.5)
    lockRing.scale.setScalar(0.65 + flash * 1.9)
  }

  function createController() {
    const state = { progress: 0 }
    let masterTl = null

    function killAll() {
      masterTl?.kill?.()
      masterTl = null
    }

    function playFullSuitUp({
      duration = 3.2,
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
      masterTl.to(state, { progress: 1, duration, ease: 'power1.inOut' })
      return masterTl
    }

    return { playFullSuitUp, killAll }
  }

  return {
    group,
    parts: partMeta,
    apply,
    createController,
    dispose() {
      lockRing.geometry.dispose()
      lockRing.material.dispose()
    }
  }
}
