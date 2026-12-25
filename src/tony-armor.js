import * as T from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { getTonyTemplate } from './mark85.js'
import { suits, finishes } from './suits.js'
import { buildSuitAssemblyRig } from './suit-assembly.js'

// Cinematic Iron Man Armor Equip / Remove System + Tony Stark Unarmored Character + Wrist Control Device.
// Uses 100% REAL GLB armor geometry via src/suit-assembly.js (ZERO placeholder cubes!).

const SAVED_SUIT_KEY = 'aegis.selectedSuit'

export function loadSavedSuitSlot(playable) {
  try {
    const raw = globalThis.localStorage?.getItem(SAVED_SUIT_KEY)
    if (raw != null) {
      const slot = parseInt(raw, 10)
      if (Number.isFinite(slot) && playable.includes(slot)) return slot
    }
  } catch {}
  return playable[0] ?? 0
}

export function saveSelectedSuitSlot(slot) {
  try {
    globalThis.localStorage?.setItem(SAVED_SUIT_KEY, String(slot))
  } catch {}
}

export function createTonyArmorSystem(hero, hooks = {}) {
  const { root, pivot, hip, spine, head, limbs } = hero
  let state = 'armored' // 'armored' | 'unarmored' | 'equipping' | 'removing'
  let animT = 0
  let animDur = 1.35
  let currentSuitSlot = 0
  let tonyRoot = null
  let tonyBones = null
  let tonyRest = null
  let tonyHipsRest = null
  let wristHoloMat = null
  let wristRing = null
  const savedHeroVis = new Map()

  // Reusable real-GLB assembly cache (one cached assembly rig per suit slot)
  const fxGroup = new T.Group()
  fxGroup.name = 'ArmorAssemblyFX'
  root.add(fxGroup)
  const assemblyCache = new Map()
  let activeRig = null

  const qInvRoot = new T.Quaternion()
  const qParentW = new T.Quaternion()
  const qTmp = new T.Quaternion()
  const qTmp2 = new T.Quaternion()
  const qDelta = new T.Quaternion()
  const qId = new T.Quaternion()
  const vTmp = new T.Vector3()
  const REST_PIVOT_Y = 1.035

  function getOrBuildSuitRig(slot) {
    if (assemblyCache.has(slot)) return assemblyCache.get(slot)
    let src = slot >= 27 ? hero.mark85?.statue?.(slot) : null
    if (!src && slot === 0) {
      // Build reusable real-geometry assembly rig from procedural Titan suit (excluding ion plumes)
      src = new T.Group()
      hero.root.updateMatrixWorld(true)
      const inv = hero.root.matrixWorld.clone().invert()
      pivot.traverse(o => {
        if (!o.isMesh || o.material?.transparent || o.material?.isShaderMaterial) return
        const cloneM = new T.Mesh(o.geometry, o.material)
        cloneM.matrixAutoUpdate = false
        cloneM.matrix.copy(inv).multiply(o.matrixWorld)
        cloneM.matrixWorldNeedsUpdate = true
        src.add(cloneM)
      })
    }
    if (!src) return null
    const glowHex = finishes[slot]?.[7] ?? 0x7ef4ff
    const rig = buildSuitAssemblyRig(src, { glowColor: glowHex })
    fxGroup.add(rig.group)
    assemblyCache.set(slot, rig)
    return rig
  }

  function ensureTonyMounted() {
    if (tonyRoot) return true
    const tpl = getTonyTemplate()
    if (!tpl) return false
    const tonyInner = clone(tpl)
    // tony-stark.glb faces +Z natively; rotate PI around Y inside tonyRoot so Tony faces -Z forward
    // matching hero.root AND all assembling Iron Man suits outside the Hangar (zero backwards armor)!
    tonyInner.rotation.y = Math.PI
    tonyRoot = new T.Group()
    tonyRoot.name = 'TonyStarkPlayer'
    tonyRoot.visible = false
    tonyRoot.add(tonyInner)
    root.add(tonyRoot)
    tonyRoot.updateMatrixWorld(true)

    tonyBones = {}
    tonyRest = {}
    const rootWorldInv = new T.Quaternion()
    tonyRoot.getWorldQuaternion(rootWorldInv).invert()

    const qArmFixL = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 0.62)
    const qArmFixR = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.62)

    tonyInner.traverse(o => {
      if (o.isMesh && /WristHoloScreen/i.test(o.name)) {
        wristHoloMat = o.material
      }
      if (o.isBone) {
        // After rotating tonyInner PI around Y, swap Left/Right bone keys so Left = -X and Right = +X in hero space!
        const key = o.name.startsWith('Left')
          ? 'Right' + o.name.slice(4)
          : o.name.startsWith('Right')
            ? 'Left' + o.name.slice(5)
            : o.name
        if (!tonyBones[key]) {
          tonyBones[key] = o
          const wq = new T.Quaternion()
          o.getWorldQuaternion(wq).premultiply(rootWorldInv)
          if (key === 'LeftArm' || key === 'LeftForeArm' || key === 'LeftHand') wq.premultiply(qArmFixL)
          else if (key === 'RightArm' || key === 'RightForeArm' || key === 'RightHand') wq.premultiply(qArmFixR)
          tonyRest[key] = { localQ: o.quaternion.clone(), worldQ: wq }
        }
      }
    })
    if (tonyBones.Hips) {
      tonyHipsRest = tonyRoot.worldToLocal(tonyBones.Hips.getWorldPosition(new T.Vector3()))
    }
    const wristParent = tonyBones.LeftForeArm || tonyBones.LeftHand
    if (wristParent) {
      wristRing = new T.Mesh(
        new T.TorusGeometry(0.068, 0.007, 8, 24).rotateX(Math.PI / 2),
        new T.MeshBasicMaterial({ color: 0x5aefff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
      )
      wristRing.name = 'WristHoloRing'
      wristRing.position.set(-0.18, 0.04, 0)
      wristParent.add(wristRing)
    }
    return true
  }

  function driveBone(name, deltaRootQ) {
    const b = tonyBones?.[name], r = tonyRest?.[name]
    if (!b || !r) return
    b.parent.updateMatrixWorld(false)
    b.parent.getWorldQuaternion(qParentW).premultiply(qInvRoot)
    b.quaternion.copy(qParentW).invert().multiply(deltaRootQ).multiply(r.worldQ)
    b.updateMatrixWorld(false)
  }

  function setIronManSuitVisible(visible) {
    if (!visible) {
      pivot.traverse(o => {
        if (!o.isMesh) return
        if (!savedHeroVis.has(o)) savedHeroVis.set(o, o.visible)
        o.visible = false
      })
      for (const ch of root.children) {
        if (ch !== pivot && ch !== tonyRoot && ch !== fxGroup && /Suit$/.test(ch.name)) {
          ch.visible = false
        }
      }
    } else {
      for (const [o, was] of savedHeroVis) o.visible = was
      savedHeroVis.clear()
      hero.setSuit(currentSuitSlot)
    }
  }

  function setSelectedSuit(slot) {
    currentSuitSlot = slot
    saveSelectedSuitSlot(slot)
  }

  function toggleArmor() {
    if (state === 'equipping' || state === 'removing') return false
    ensureTonyMounted()
    if (activeRig) activeRig.group.visible = false
    activeRig = getOrBuildSuitRig(currentSuitSlot)

    if (state === 'armored') {
      state = 'removing'
      animT = 0
      animDur = 1.50
      if (tonyRoot) tonyRoot.visible = true
      setIronManSuitVisible(false)
      hooks.sound?.click?.()
      hooks.notify?.('STARK WRIST LINK  /  DISENGAGING ARMOR', 2.0)
    } else {
      state = 'equipping'
      animT = 0
      animDur = 1.65
      if (tonyRoot) tonyRoot.visible = true
      setIronManSuitVisible(false)
      hooks.sound?.click?.()
      const suitName = suits[currentSuitSlot]?.title || 'Iron Man'
      hooks.notify?.(`STARK WRIST LINK  /  EQUIPPING ${suitName.toUpperCase()}`, 2.4)
    }
    return true
  }

  function forceArmored(slot) {
    if (slot != null) setSelectedSuit(slot)
    state = 'armored'
    animT = 0
    if (activeRig) activeRig.group.visible = false
    if (tonyRoot) tonyRoot.visible = false
    setIronManSuitVisible(true)
  }

  function syncTonySkeleton() {
    if (!tonyRoot || !tonyRoot.visible || !tonyBones?.Hips) return
    root.getWorldQuaternion(qInvRoot).invert()
    const rigDelta = (obj, out) => obj.getWorldQuaternion(out).premultiply(qInvRoot)
    const qPivotHip = rigDelta(hip, qTmp).clone()

    if (tonyHipsRest) {
      vTmp.set(
        tonyHipsRest.x + pivot.position.x,
        tonyHipsRest.y + (pivot.position.y - REST_PIVOT_Y),
        tonyHipsRest.z + pivot.position.z
      )
      tonyRoot.localToWorld(vTmp)
      tonyBones.Hips.parent.updateMatrixWorld(false)
      tonyBones.Hips.parent.worldToLocal(vTmp)
      tonyBones.Hips.position.copy(vTmp)
      driveBone('Hips', qPivotHip)
    }

    const qSpineW = rigDelta(spine, qTmp).clone()
    const qSpineDiff = qTmp2.copy(qPivotHip).invert().multiply(qSpineW)
    driveBone('Spine', qDelta.copy(qPivotHip).multiply(qTmp.copy(qId).slerp(qSpineDiff, 0.35)))
    driveBone('Spine1', qDelta.copy(qPivotHip).multiply(qTmp.copy(qId).slerp(qSpineDiff, 0.70)))
    driveBone('Spine2', qSpineW)

    const qHeadW = rigDelta(head, qTmp).clone()
    const qHeadDiff = qTmp2.copy(qSpineW).invert().multiply(qHeadW)
    driveBone('Neck', qDelta.copy(qSpineW).multiply(qTmp.copy(qId).slerp(qHeadDiff, 0.40)))
    driveBone('Head', qHeadW)

    for (const limb of limbs) {
      const side = limb.s > 0 ? 'Right' : 'Left'
      const armD = qTmp2.copy(qPivotHip).slerp(rigDelta(limb.arm, qTmp), 0.35)
      driveBone(side + 'Arm', armD)
      if (tonyBones[side + 'ForeArm'] && tonyRest[side + 'ForeArm']) {
        tonyBones[side + 'ForeArm'].quaternion.copy(tonyRest[side + 'ForeArm'].localQ)
      }
      if (tonyBones[side + 'Hand'] && tonyRest[side + 'Hand']) {
        tonyBones[side + 'Hand'].quaternion.copy(tonyRest[side + 'Hand'].localQ)
      }
      driveBone(side + 'UpLeg', qTmp2.copy(qPivotHip).slerp(rigDelta(limb.thigh, qTmp), 0.5))
      driveBone(side + 'Leg', qTmp2.copy(qPivotHip).slerp(rigDelta(limb.knee, qTmp), 0.5))
      driveBone(side + 'Foot', qTmp2.copy(qPivotHip).slerp(rigDelta(limb.boot, qTmp), 0.4))
    }
    tonyRoot.updateMatrixWorld(true)
  }

  function update(dt, time = 0) {
    ensureTonyMounted()

    if (state === 'unarmored') {
      if (tonyRoot) tonyRoot.visible = true
      setIronManSuitVisible(false)
      if (activeRig) activeRig.group.visible = false
      if (wristRing) wristRing.material.opacity = 0.22 + 0.12 * Math.sin(time * 4)
      if (wristHoloMat) wristHoloMat.emissiveIntensity = 1.6 + 0.4 * Math.sin(time * 4)
      syncTonySkeleton()
      return
    }

    if (state === 'armored') {
      if (tonyRoot) tonyRoot.visible = false
      if (activeRig) activeRig.group.visible = false
      return
    }

    animT += dt
    const rawP = Math.min(1, animT / animDur)

    if (tonyRoot) tonyRoot.visible = true
    setIronManSuitVisible(false)

    // Phase 1 (0..0.26): Tony raises left wrist watch & taps it with right hand while wrist holo surges
    const tapAmt = rawP < 0.26 ? Math.sin((rawP / 0.26) * Math.PI) : 0
    if (wristRing) {
      wristRing.material.opacity = 0.88 * tapAmt
      wristRing.scale.setScalar(1 + 0.75 * tapAmt)
      wristRing.rotation.z = time * 6
    }
    if (wristHoloMat) wristHoloMat.emissiveIntensity = 1.8 + 4.2 * tapAmt

    // Phase 2 (0.26..1.00): Drive REAL GLB armor components (boots/legs -> waist/chest/back -> shoulders/arms -> helmet)
    if (activeRig) {
      if (rawP >= 0.26) {
        const armP = Math.min(1, (rawP - 0.26) / 0.74)
        activeRig.apply(armP, { reverse: state === 'removing' })
      } else if (state === 'removing') {
        activeRig.apply(0, { reverse: true, stayEquipped: true })
      } else {
        activeRig.group.visible = false
      }
    }

    syncTonySkeleton()
    // Overlay realistic wrist-tap arm gesture during Phase 1
    if (tapAmt > 0.001 && tonyBones && tonyRest) {
      const e = new T.Euler()
      if (tonyBones.LeftArm) {
        qTmp.setFromEuler(e.set(0.85 * tapAmt, 0.45 * tapAmt, -0.45 * tapAmt, 'YXZ'))
        tonyBones.LeftArm.quaternion.multiply(qTmp)
      }
      if (tonyBones.LeftForeArm) {
        qTmp.setFromEuler(e.set(0.95 * tapAmt, 0.35 * tapAmt, 0.35 * tapAmt, 'YXZ'))
        tonyBones.LeftForeArm.quaternion.multiply(qTmp)
      }
      if (tonyBones.RightArm) {
        qTmp.setFromEuler(e.set(0.92 * tapAmt, -0.55 * tapAmt, 0.48 * tapAmt, 'YXZ'))
        tonyBones.RightArm.quaternion.multiply(qTmp)
      }
      if (tonyBones.RightForeArm) {
        qTmp.setFromEuler(e.set(1.05 * tapAmt, -0.35 * tapAmt, -0.38 * tapAmt, 'YXZ'))
        tonyBones.RightForeArm.quaternion.multiply(qTmp)
      }
      tonyRoot.updateMatrixWorld(true)
    }

    if (rawP >= 1) {
      if (activeRig) activeRig.group.visible = false
      if (state === 'equipping') {
        state = 'armored'
        if (tonyRoot) tonyRoot.visible = false
        setIronManSuitVisible(true)
        hooks.fx?.flash?.(hero.root.position.clone().add(new T.Vector3(0, 1.4, 0)), finishes[currentSuitSlot]?.[7] ?? 0x6ef2ff, 3.2, 0.22)
        hooks.sound?.suit?.(currentSuitSlot)
      } else {
        state = 'unarmored'
        if (tonyRoot) tonyRoot.visible = true
        setIronManSuitVisible(false)
        hooks.notify?.('ARMOR REMOVED  /  PRESS [BACKSPACE] TO EQUIP', 2.2)
      }
    }
  }

  return {
    toggleArmor,
    setSelectedSuit,
    forceArmored,
    update,
    get state() { return state },
    get armored() { return state === 'armored' },
    get animating() { return state === 'equipping' || state === 'removing' },
    get selectedSuit() { return currentSuitSlot }
  }
}
