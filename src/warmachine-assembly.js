import * as T from 'three'
import gsap from 'gsap'

// Dedicated 32-Part War Machine Cinematic Suit-Up System (GSAP-sequenced).
// Completely separate from legacy Iron Man suit animations:
// - Uses 100% intact Blender-separated nodes from warmachine-parts.glb (zero triangle slicing).
// - Preserves exact native +Z forward orientation (chest/faceplate front, back/cannon rear).
// - Every individual armor part flies in from a camera-visible 3D approach trajectory, rotates in mid-air, and locks onto Tony Stark.

const WM_PART_TRACKS = {
  // Phase 1: Boots, Shins & Knees (0.00 - 0.36)
  Foot_L:                 { t0: 0.00, t1: 0.16, off: [ 1.05,  0.18,  0.72], rot: [ 0.55, -0.45, -0.25], lock: 0.020 },
  Foot_R:                 { t0: 0.04, t1: 0.20, off: [-1.05,  0.18,  0.72], rot: [ 0.55,  0.45,  0.25], lock: 0.020 },
  Shin_L:                 { t0: 0.10, t1: 0.26, off: [ 1.32,  0.28,  0.65], rot: [-0.35, -0.75, -0.32], lock: 0.020 },
  Shin_R:                 { t0: 0.14, t1: 0.30, off: [-1.32,  0.28,  0.65], rot: [-0.35,  0.75,  0.32], lock: 0.020 },
  Knee_L:                 { t0: 0.20, t1: 0.34, off: [ 0.78,  0.22,  0.88], rot: [ 0.65, -0.30,  0.00], lock: 0.018 },
  Knee_R:                 { t0: 0.23, t1: 0.37, off: [-0.78,  0.22,  0.88], rot: [ 0.65,  0.30,  0.00], lock: 0.018 },

  // Phase 2: Thighs & Pelvis/Waist (0.28 - 0.56)
  Thigh_L:                { t0: 0.28, t1: 0.44, off: [ 1.42,  0.46,  0.48], rot: [-0.28, -0.62, -0.35], lock: 0.020 },
  Thigh_R:                { t0: 0.31, t1: 0.47, off: [-1.42,  0.46,  0.48], rot: [-0.28,  0.62,  0.35], lock: 0.020 },
  ThighPlate_L:           { t0: 0.35, t1: 0.49, off: [ 1.50,  0.32,  0.68], rot: [ 0.24, -0.75, -0.28], lock: 0.016 },
  ThighPlate_R:           { t0: 0.38, t1: 0.52, off: [-1.50,  0.32,  0.68], rot: [ 0.24,  0.75,  0.28], lock: 0.016 },
  Waist_Pelvis:           { t0: 0.41, t1: 0.55, off: [ 0.00, -0.18,  0.88], rot: [ 0.32,  0.00,  0.00], lock: 0.020 },
  HipPlate_L:             { t0: 0.44, t1: 0.56, off: [ 1.28,  0.10,  0.35], rot: [ 0.18, -0.65, -0.40], lock: 0.016 },
  HipPlate_R:             { t0: 0.46, t1: 0.58, off: [-1.28,  0.10,  0.35], rot: [ 0.18,  0.65,  0.40], lock: 0.016 },

  // Phase 3: Abdomen, Back & Chest (0.48 - 0.70)
  Abdomen:                { t0: 0.48, t1: 0.62, off: [-0.45,  0.12,  0.86], rot: [ 0.28,  0.35,  0.00], lock: 0.018 },
  Back:                   { t0: 0.52, t1: 0.66, off: [ 0.00,  0.78, -1.10], rot: [ 0.42,  0.00,  0.00], lock: 0.020 },
  Chest:                  { t0: 0.56, t1: 0.70, off: [ 0.55,  0.82,  0.86], rot: [-0.45, -0.32,  0.00], lock: 0.024 },

  // Phase 4: Shoulders, Arms, Forearms & Hands (0.62 - 0.88)
  Shoulder_L:             { t0: 0.62, t1: 0.74, off: [ 1.45,  0.88, -0.15], rot: [ 0.30, -0.52, -0.62], lock: 0.022 },
  Shoulder_R:             { t0: 0.64, t1: 0.76, off: [-1.45,  0.88, -0.15], rot: [ 0.30,  0.52,  0.62], lock: 0.022 },
  UpperArm_L:             { t0: 0.67, t1: 0.79, off: [ 1.62,  0.48,  0.28], rot: [ 0.24, -0.68, -0.48], lock: 0.018 },
  UpperArm_R:             { t0: 0.69, t1: 0.81, off: [-1.62,  0.48,  0.28], rot: [ 0.24,  0.68,  0.48], lock: 0.018 },
  Elbow_L:                { t0: 0.71, t1: 0.82, off: [ 1.50,  0.18, -0.42], rot: [-0.35, -0.50, -0.30], lock: 0.014 },
  Elbow_R:                { t0: 0.73, t1: 0.84, off: [-1.50,  0.18, -0.42], rot: [-0.35,  0.50,  0.30], lock: 0.014 },
  Forearm_L:              { t0: 0.75, t1: 0.86, off: [ 1.38,  0.08,  0.82], rot: [-0.32, -0.72, -0.34], lock: 0.018 },
  Forearm_R:              { t0: 0.77, t1: 0.88, off: [-1.38,  0.08,  0.82], rot: [-0.32,  0.72,  0.34], lock: 0.018 },
  WristPlate_L:           { t0: 0.79, t1: 0.89, off: [ 1.24, -0.04,  0.88], rot: [-0.26, -0.55, -0.25], lock: 0.014 },
  WristPlate_R:           { t0: 0.80, t1: 0.90, off: [-1.24, -0.04,  0.88], rot: [-0.26,  0.55,  0.25], lock: 0.014 },
  Hand_L:                 { t0: 0.82, t1: 0.92, off: [ 1.12, -0.18,  0.90], rot: [ 0.42, -0.48, -0.30], lock: 0.016 },
  Hand_R:                 { t0: 0.83, t1: 0.93, off: [-1.12, -0.18,  0.90], rot: [ 0.42,  0.48,  0.30], lock: 0.016 },

  // Phase 5: Helmet, Faceplate & Shoulder Cannon (0.85 - 1.00)
  Helmet_Shell:           { t0: 0.85, t1: 0.94, off: [ 0.00,  1.05, -0.55], rot: [ 0.40,  0.00,  0.00], lock: 0.020 },
  Faceplate:              { t0: 0.89, t1: 0.97, off: [ 0.00,  0.65,  0.85], rot: [-1.05,  0.00,  0.00], lock: 0.018 },
  Shoulder_Cannon_Mount:  { t0: 0.91, t1: 0.98, off: [ 0.48,  0.95, -0.95], rot: [ 0.45, -0.40,  0.18], lock: 0.018 },
  Shoulder_Cannon_Barrel: { t0: 0.94, t1: 1.00, off: [ 0.56,  1.08, -1.18], rot: [-0.55, -0.28,  0.00], lock: 0.016 }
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

  function applyPart(pm, u) {
    const ease = 1 - Math.pow(1 - u, 3)
    const inv = 1 - ease
    const snap = u > 0.86 && u < 1 ? Math.sin(((u - 0.86) / 0.14) * Math.PI) * pm.lock : 0

    pm.progress = u
    pm.holder.visible = u > 0.005
    if (!pm.holder.visible) return

    pm.group.position.copy(pm.restPos).addScaledVector(pm.off, inv + snap)
    pm.group.rotation.set(pm.rot[0] * inv, pm.rot[1] * inv, pm.rot[2] * inv)
    const sc = 0.84 + 0.16 * ease
    pm.group.scale.setScalar(sc)
  }

  function apply(progress, { reverse = false, stayEquipped = false } = {}) {
    const p = T.MathUtils.clamp(progress, 0, 1)
    const dirP = reverse ? (1 - p) : p
    group.visible = stayEquipped ? (dirP > 0.001) : (p > 0.001 && p < 0.999)

    for (const pm of partMeta) {
      const u = T.MathUtils.clamp((dirP - pm.t0) / (pm.t1 - pm.t0), 0, 1)
      applyPart(pm, u)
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
      duration = 5.2,
      reverse = false,
      stayEquipped = false,
      onUpdate = null,
      onComplete = null
    } = {}) {
      killAll()
      state.progress = 0
      group.visible = true
      masterTl = gsap.timeline({
        onUpdate: () => {
          apply(state.progress, { reverse, stayEquipped })
          onUpdate?.(state.progress)
        },
        onComplete: () => {
          apply(1, { reverse, stayEquipped })
          onComplete?.()
        }
      })
      masterTl.to(state, { progress: 1, duration, ease: 'none' })
      return masterTl
    }

    return { playFullSuitUp, killAll }
  }

  return {
    isWarMachine: true,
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
