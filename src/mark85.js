import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'

export const MARK85_SUIT = 27
export const HULKBUSTER_SUIT = 28
export const MARK7_SUIT = 29
export const MARK50_SUIT = 30
export const STORMBREAKER_SUIT = 31
export const isCustomSuit = index => index >= MARK85_SUIT && index <= STORMBREAKER_SUIT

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
    armAngle: 0.35,
    handYaw: Math.PI / 2,
    relaxStatue: 0.16,
    stormbreaker: false
  },
  [MARK7_SUIT]: {
    tpl: 'mark7',
    name: 'Mark VII',
    armAngle: 0.20,
    handYaw: Math.PI / 2,
    relaxStatue: 0.08,
    stormbreaker: false
  },
  [MARK50_SUIT]: {
    tpl: 'mark50',
    name: 'Mark 50',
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
  }
}

const templates = {}
let loading = null

function polishScene(scene, key) {
  scene.traverse(o => {
    if (!o.isMesh) return
    o.castShadow = true
    o.receiveShadow = true
    o.frustumCulled = !o.isSkinnedMesh
    for (const m of [].concat(o.material)) {
      if (key === 'mark85') {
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
      } else if (key === 'stormbreaker') {
        if ('envMapIntensity' in m) m.envMapIntensity = 1.35
      } else {
        if ('envMapIntensity' in m) m.envMapIntensity = 1.2
        if (m.emissiveMap) {
          if (!m.emissive || m.emissive.getHex() === 0) m.emissive = new T.Color(0xffffff)
          m.emissiveIntensity = Math.max(m.emissiveIntensity || 1, 2.2)
          m.toneMapped = false
        }
      }
    }
  })
}

export function getStormbreakerTemplate() {
  return templates.stormbreaker || null
}

// Load all custom suit GLBs + Thor's Stormbreaker once with their original PBR maps.
// Under Node unit tests (no DOM), resolves cleanly so all 32-suit rig/motion assertions run.
export function prepareMark85(urlLoader) {
  if (loading) return loading
  if (typeof document === 'undefined' || !urlLoader) return (loading = Promise.resolve(null))
  loading = (async () => {
    try {
      const raw = typeof urlLoader === 'function' ? await urlLoader() : urlLoader
      if (!raw) return null
      const map = typeof raw === 'string' ? { mark85: raw } : raw
      const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
      await Promise.all(Object.entries(map).map(async ([key, url]) => {
        if (!url) return
        try {
          const gltf = await loader.loadAsync(url)
          polishScene(gltf.scene, key)
          templates[key] = gltf.scene
        } catch (e) {
          console.warn(`Custom asset "${key}" failed to load`, e)
        }
      }))
      return templates.mark85 || null
    } catch (e) {
      console.warn('Custom suit assets failed to load', e)
      return null
    }
  })()
  return loading
}

function buildHeldStormbreaker(handBone, suitRoot, midBone, calibratedHandWorldQ) {
  const tpl = templates.stormbreaker
  if (!tpl || !handBone) return null
  suitRoot.updateMatrixWorld(true)

  const mount = new T.Group()
  mount.name = 'HeldStormbreaker'

  // Anchor right inside the palm grip (midpoint toward middle knuckle if present).
  const gripW = new T.Vector3()
  handBone.getWorldPosition(gripW)
  if (midBone) {
    const midW = midBone.getWorldPosition(new T.Vector3())
    gripW.lerp(midW, 0.52)
  } else {
    gripW.y -= 0.05
  }
  const gripLocal = handBone.worldToLocal(gripW.clone())
  mount.position.copy(gripLocal)

  // Compute grip orientation relative to RightHand's calibrated rest worldQ so the shaft
  // runs cleanly straight through Mark 85's fist with the axe blade pointing forward!
  const qBladeYaw = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI / 2)
  const qPitch = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI * 0.62)
  const qRoll = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.32)
  const qDesiredRoot = qRoll.multiply(qPitch).multiply(qBladeYaw)
  mount.quaternion.copy(calibratedHandWorldQ).invert().multiply(qDesiredRoot)

  // Compensate for any bone hierarchy scale (e.g. Mark 85's 0.02824 cm->m scale)
  // so Stormbreaker is always ~1.22m real-world height locked tightly in his grip.
  const ws = handBone.getWorldScale(new T.Vector3())
  const targetScale = 0.78
  mount.scale.set(
    targetScale / (Math.abs(ws.x) || 1),
    targetScale / (Math.abs(ws.y) || 1),
    targetScale / (Math.abs(ws.z) || 1)
  )

  const axe = tpl.clone(true)
  axe.name = 'StormbreakerMesh'
  // Shift axe slightly along shaft so his fist grips cleanly near the center-lower handle.
  axe.position.set(0, 0.16, 0)
  mount.add(axe)

  // Subtle electric blue Thor aura that keeps the real Uru metal blade & Groot handle crystal clear!
  const glowMat = new T.MeshBasicMaterial({
    color: 0x38d8ff,
    transparent: true,
    opacity: 0.14,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  })
  const headGlow = new T.Mesh(new T.SphereGeometry(0.18, 12, 8), glowMat)
  headGlow.position.set(0, 0.88, 0)
  headGlow.scale.set(1.3, 0.65, 0.45)
  mount.add(headGlow)

  // Jagged electric blue lightning arcs crackling around the Uru axe head & handle.
  const arcPts = new Float32Array(24 * 3)
  const arcGeo = new T.BufferGeometry()
  arcGeo.setAttribute('position', new T.BufferAttribute(arcPts, 3))
  const arcMat = new T.LineBasicMaterial({
    color: 0x7ef2ff,
    transparent: true,
    opacity: 0.92,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false
  })
  const arcs = new T.LineSegments(arcGeo, arcMat)
  arcs.frustumCulled = false
  mount.add(arcs)

  handBone.add(mount)
  return { mount, headGlow, arcs, arcPts, arcGeo }
}

function superchargeStormbreakerSuit(scene) {
  scene.traverse(o => {
    if (!o.isMesh) return
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    const next = mats.map(m => {
      if (m.name === 'Lights' || m.name === 'Arc_Reactor') {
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
  let stormHeld = true
  const savedVis = new Map()

  const qInvRoot = new T.Quaternion()
  const qParentW = new T.Quaternion()
  const qTmp = new T.Quaternion()
  const qTmp2 = new T.Quaternion()
  const qDelta = new T.Quaternion()
  const qId = new T.Quaternion()
  const vTmp = new T.Vector3()
  const REST_PIVOT_Y = 1.035

  function mountIfReady(suitIndex) {
    const cfg = SUIT_CFG[suitIndex]
    if (!cfg) return null
    if (instances.has(suitIndex)) return instances.get(suitIndex)
    const tpl = templates[cfg.tpl]
    if (!tpl) return null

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
    markRoot.traverse(o => {
      if (!o.isBone) return
      const short = o.name.replace(/^mixamorig:?/, '')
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

    // Store Hips rest position in markRoot's local space so worldToLocal works for ANY model orientation/scale!
    let hipsRestRoot = null
    if (bones.Hips) {
      const hw = bones.Hips.getWorldPosition(new T.Vector3())
      hipsRestRoot = markRoot.worldToLocal(hw.clone())
    }

    let storm = null
    if (cfg.stormbreaker && bones.RightHand && rest.RightHand) {
      storm = buildHeldStormbreaker(bones.RightHand, markRoot, rightMidBone, rest.RightHand.worldQ)
      if (storm) storm.mount.visible = stormHeld
    }

    const entry = { cfg, markRoot, bones, rest, hipsRestRoot, storm }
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

  function setActive(suitOrBool) {
    const idx = typeof suitOrBool === 'number' ? suitOrBool : (suitOrBool ? MARK85_SUIT : -1)
    activeSuit = isCustomSuit(idx) ? idx : -1
    for (const [k, entry] of instances) {
      entry.markRoot.visible = (k === activeSuit)
    }
    if (activeSuit >= 0) {
      const entry = mountIfReady(activeSuit)
      if (entry) {
        entry.markRoot.visible = true
        hideDefaultArmor(true)
      } else {
        hideDefaultArmor(false)
      }
    } else {
      hideDefaultArmor(false)
    }
  }

  function setStormbreakerHeld(visible) {
    stormHeld = !!visible
    const entry = instances.get(STORMBREAKER_SUIT)
    if (entry?.storm) entry.storm.mount.visible = stormHeld
  }

  function handWorldPos(out = new T.Vector3()) {
    const entry = instances.get(activeSuit)
    if (entry?.bones?.RightHand) {
      entry.markRoot.updateMatrixWorld(true)
      return entry.bones.RightHand.getWorldPosition(out)
    }
    return palms[1].getWorldPosition(out)
  }

  function driveBone(bones, rest, name, deltaRootQ) {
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
    if (activeSuit < 0) return
    const entry = mountIfReady(activeSuit)
    if (!entry) return
    const { markRoot, bones, rest, hipsRestRoot, storm } = entry
    markRoot.visible = true
    hideDefaultArmor(true)

    root.getWorldQuaternion(qInvRoot).invert()

    // 1. Pelvis / Hips position & rotation (orientation- and scale-independent!).
    const qPivotHip = rigDelta(hip, qTmp).clone()
    if (bones.Hips && hipsRestRoot) {
      vTmp.set(
        hipsRestRoot.x + pivot.position.x,
        hipsRestRoot.y + (pivot.position.y - REST_PIVOT_Y),
        hipsRestRoot.z + pivot.position.z
      )
      markRoot.localToWorld(vTmp)
      bones.Hips.parent.updateMatrixWorld(false)
      bones.Hips.parent.worldToLocal(vTmp)
      bones.Hips.position.copy(vTmp)
      driveBone(bones, rest, 'Hips', qPivotHip)
    }

    // 2. Spine (supports 3-bone Spine/Spine1/Spine2 and 2-bone Spine/Spine1 skeletons).
    const qSpineW = rigDelta(spine, qTmp).clone()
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

    // 4. Arms & Legs (limbs[0] has s = -1 -> Left; limbs[1] has s = +1 -> Right).
    for (const limb of limbs) {
      const side = limb.s > 0 ? 'Right' : 'Left'
      driveBone(bones, rest, side + 'Arm', rigDelta(limb.arm, qTmp))
      driveBone(bones, rest, side + 'ForeArm', rigDelta(limb.elbow, qTmp))
      driveBone(bones, rest, side + 'Hand', rigDelta(limb.wrist, qTmp))
      driveBone(bones, rest, side + 'UpLeg', rigDelta(limb.thigh, qTmp))
      driveBone(bones, rest, side + 'Leg', rigDelta(limb.knee, qTmp))
      driveBone(bones, rest, side + 'Foot', rigDelta(limb.boot, qTmp))
    }

    // 5. Animate subtle crackling Thor blue lightning around held Stormbreaker.
    if (storm && storm.mount.visible) {
      const t = (state?.time || 0)
      storm.headGlow.material.opacity = 0.09 + 0.07 * Math.sin(t * 23)
      const pts = storm.arcPts
      for (let i = 0; i < 12; i++) {
        const a = t * 14 + i * 1.9
        const x1 = Math.sin(a) * 0.24
        const y1 = 0.45 + ((i * 0.14 + t * 1.8) % 0.65)
        const z1 = Math.cos(a * 1.3) * 0.10
        const x2 = x1 + Math.cos(a * 2.7) * 0.16
        const y2 = y1 + Math.sin(a * 3.1) * 0.14
        const z2 = z1 + Math.sin(a * 1.9) * 0.10
        const base = i * 6
        pts[base] = x1; pts[base + 1] = y1; pts[base + 2] = z1
        pts[base + 3] = x2; pts[base + 4] = y2; pts[base + 5] = z2
      }
      storm.arcGeo.attributes.position.needsUpdate = true
    }

    markRoot.updateMatrixWorld(true)
  }

  // Hangar bay showcase statue for each custom GLB suit (28..32).
  function statue(suitIndex = MARK85_SUIT) {
    const cfg = SUIT_CFG[suitIndex]
    if (!cfg) return null
    const tpl = templates[cfg.tpl]
    if (!tpl) return null
    const g = clone(tpl)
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
      const rh = findBone('RightHand')
      const mid = findBone('RightHandMiddle1')
      if (rh) {
        const rw = new T.Quaternion()
        rh.getWorldQuaternion(rw).premultiply(qRootInv)
        buildHeldStormbreaker(rh, g, mid, rw)
      }
      g.updateMatrixWorld(true)
    }
    return g
  }

  return {
    setActive,
    sync,
    statue,
    setStormbreakerHeld,
    handWorldPos,
    get loaded() { return !!templates.mark85 }
  }
}
