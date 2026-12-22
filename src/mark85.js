import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'

export const MARK85_SUIT = 27

let template = null
let loading = null

// Load the provided Mark 85 rigged GLB once with its original Substance Painter
// PBR textures (Red, Gold, Silver, Arc_Reactor, Lights, Glass). Under Node tests
// (no DOM), resolves cleanly so all 28-suit rig/motion assertions still run.
export function prepareMark85(urlLoader) {
  if (loading) return loading
  if (typeof document === 'undefined' || !urlLoader) return (loading = Promise.resolve(null))
  loading = (async () => {
    try {
      const url = typeof urlLoader === 'function' ? await urlLoader() : urlLoader
      if (!url) return null
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      const gltf = await loader.loadAsync(url)
      gltf.scene.traverse(o => {
        if (!o.isMesh) return
        o.castShadow = true
        o.receiveShadow = true
        o.frustumCulled = !o.isSkinnedMesh
        for (const m of [].concat(o.material)) {
          if (m.name === 'Lights') {
            m.emissive = new T.Color(0x9af4ff)
            m.emissiveIntensity = 2.6
            m.toneMapped = false
          } else if (m.name === 'Glass') {
            m.transparent = true
            m.opacity = 0.28
            m.roughness = 0.08
            m.metalness = 0.15
          } else if ('envMapIntensity' in m) {
            m.envMapIntensity = 1.15
          }
        }
      })
      template = gltf.scene
      return template
    } catch (e) {
      console.warn('Mark 85 asset failed to load', e)
      return null
    }
  })()
  return loading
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

  let markRoot = null
  let modelNode = null
  let bones = null
  let rest = null
  let hipsRestPos = null
  let modelScale = 1
  let active = false
  let savedVis = new Map()

  const qInvRoot = new T.Quaternion()
  const qParentW = new T.Quaternion()
  const qTmp = new T.Quaternion()
  const qTmp2 = new T.Quaternion()
  const qDelta = new T.Quaternion()
  const qId = new T.Quaternion()
  const qArmFixL = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 0.34)
  const qArmFixR = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.34)
  const vDelta = new T.Vector3()
  const REST_PIVOT_Y = 1.035

  function mountIfReady() {
    if (markRoot || !template) return
    markRoot = clone(template)
    markRoot.name = 'Mark85Suit'
    markRoot.visible = false
    root.add(markRoot)
    markRoot.updateMatrixWorld(true)

    modelNode = markRoot.getObjectByName('Mark85Model') || markRoot.children[0] || markRoot
    modelScale = modelNode.scale.x || (1.88 / 66.5724)

    bones = {}
    rest = {}
    const rootWorldInv = new T.Quaternion()
    markRoot.getWorldQuaternion(rootWorldInv).invert()

    markRoot.traverse(o => {
      if (!o.isBone) return
      const short = o.name.replace(/^mixamorig:?/, '')
      if (!bones[short]) {
        bones[short] = o
        const wq = new T.Quaternion()
        o.getWorldQuaternion(wq).premultiply(rootWorldInv)
        rest[short] = { localQ: o.quaternion.clone(), worldQ: wq }
      }
    })
    if (bones.Hips) hipsRestPos = bones.Hips.position.clone()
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

  function setActive(on) {
    mountIfReady()
    active = !!on
    if (!markRoot) return
    markRoot.visible = active
    hideDefaultArmor(active)
  }

  // Exact root-space delta-quaternion retargeting:
  //   targetWorldQ = deltaRootQ * restWorldQ
  //   bone.quaternion = inv(curParentWorldQ) * targetWorldQ
  function driveBone(name, deltaRootQ) {
    const b = bones[name], r = rest[name]
    if (!b || !r) return
    b.parent.updateMatrixWorld(false)
    b.parent.getWorldQuaternion(qParentW).premultiply(qInvRoot)
    b.quaternion.copy(qParentW).invert().multiply(deltaRootQ).multiply(r.worldQ)
    b.updateMatrixWorld(false)
  }

  function rigDelta(obj, out) {
    obj.getWorldQuaternion(out).premultiply(qInvRoot)
    return out
  }

  function sync(state) {
    if (!active) return
    mountIfReady()
    if (!markRoot || !bones) return
    markRoot.visible = true
    // Keep any dynamically toggled AEGIS shell pieces (e.g. shutters/blades/fins) hidden.
    hideDefaultArmor(true)

    root.getWorldQuaternion(qInvRoot).invert()

    // 1. Pelvis / Hips position & rotation (accounts for model 180° Y flip & scale).
    const qPivotHip = rigDelta(hip, qTmp).clone()
    if (bones.Hips && hipsRestPos) {
      vDelta.set(
        pivot.position.x,
        pivot.position.y - REST_PIVOT_Y,
        pivot.position.z
      )
      // Mark85Model has rotation.y = PI, so local X/Z are negated relative to root.
      bones.Hips.position.set(
        hipsRestPos.x - vDelta.x / modelScale,
        hipsRestPos.y + vDelta.y / modelScale,
        hipsRestPos.z - vDelta.z / modelScale
      )
      driveBone('Hips', qPivotHip)
    }

    // 2. Spine (distribute AEGIS spine bend smoothly across Mixamo Spine / Spine1 / Spine2).
    const qSpineW = rigDelta(spine, qTmp).clone()
    const qSpineDiff = qTmp2.copy(qPivotHip).invert().multiply(qSpineW)
    driveBone('Spine', qDelta.copy(qPivotHip).multiply(qTmp.copy(qId).slerp(qSpineDiff, 0.32)))
    driveBone('Spine1', qDelta.copy(qPivotHip).multiply(qTmp.copy(qId).slerp(qSpineDiff, 0.66)))
    driveBone('Spine2', qSpineW)

    // 3. Neck & Head.
    const qHeadW = rigDelta(head, qTmp).clone()
    const qHeadDiff = qTmp2.copy(qSpineW).invert().multiply(qHeadW)
    driveBone('Neck', qDelta.copy(qSpineW).multiply(qTmp.copy(qId).slerp(qHeadDiff, 0.38)))
    driveBone('Head', qHeadW)

    // 4. Arms & Legs (limbs[0] has s = -1 -> Left; limbs[1] has s = +1 -> Right).
    for (const limb of limbs) {
      const isRight = limb.s > 0
      const side = isRight ? 'Right' : 'Left'
      const armFix = isRight ? qArmFixR : qArmFixL

      // Upper arm: relax the A-pose rest offset so arms hang naturally & aim straight at reticle.
      const qArmW = rigDelta(limb.arm, qTmp).clone().multiply(armFix)
      driveBone(side + 'Arm', qArmW)
      const qElbowW = rigDelta(limb.elbow, qTmp).clone().multiply(armFix)
      driveBone(side + 'ForeArm', qElbowW)
      const qWristW = rigDelta(limb.wrist, qTmp).clone().multiply(armFix)
      driveBone(side + 'Hand', qWristW)

      // Legs: exact match to AEGIS's IK foot-locked stride & flight leg poses.
      driveBone(side + 'UpLeg', rigDelta(limb.thigh, qTmp))
      driveBone(side + 'Leg', rigDelta(limb.knee, qTmp))
      driveBone(side + 'Foot', rigDelta(limb.boot, qTmp))
    }

    markRoot.updateMatrixWorld(true)
  }

  // Hangar bay statue with Mark 85's real PBR textures in clean standing pose.
  function statue() {
    mountIfReady()
    if (!template) return null
    const g = clone(template)
    g.name = 'Mark 85'
    // Relax A-pose arms gently down for a crisp standing bay showcase pose.
    g.updateMatrixWorld(true)
    const qRootInv = new T.Quaternion()
    g.getWorldQuaternion(qRootInv).invert()
    const relax = (name, fix) => {
      let b = null
      g.traverse(o => { if (o.isBone && !b && o.name.replace(/^mixamorig:?/, '') === name) b = o })
      if (!b) return
      const rw = new T.Quaternion(), pw = new T.Quaternion()
      b.getWorldQuaternion(rw).premultiply(qRootInv)
      b.parent.getWorldQuaternion(pw).premultiply(qRootInv)
      b.quaternion.copy(pw).invert().multiply(fix).multiply(rw)
    }
    relax('LeftArm', new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 0.34))
    relax('RightArm', new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.34))
    g.updateMatrixWorld(true)
    return g
  }

  return { setActive, sync, statue, get loaded() { return !!template } }
}
