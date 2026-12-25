import * as T from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { getTonyTemplate } from './mark85.js'
import { suits, finishes } from './suits.js'

// Cinematic Iron Man Armor Equip / Remove System + Tony Stark Unarmored Character + Wrist Control Device.
// Shared across Desktop (K key), Mobile (Armor button), and the Circular Hall of Armor Hangar!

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

const PIECE_SPECS = [
  // [name, size[x,y,z], targetPos[x,y,z], startOffset[x,y,z], t0, t1, accent]
  ['chest',     [0.34, 0.34, 0.22], [ 0.00, 1.32, -0.06], [ 0.00,  0.30, -2.4], 0.10, 0.38, false],
  ['back',      [0.32, 0.36, 0.16], [ 0.00, 1.34,  0.10], [ 0.00,  0.40,  2.2], 0.12, 0.40, false],
  ['shoulderL', [0.18, 0.16, 0.18], [-0.26, 1.46,  0.00], [-1.90,  0.65, -0.6], 0.18, 0.44, true],
  ['shoulderR', [0.18, 0.16, 0.18], [ 0.26, 1.46,  0.00], [ 1.90,  0.65, -0.6], 0.18, 0.44, true],
  ['armL',      [0.13, 0.34, 0.13], [-0.30, 1.22,  0.00], [-2.10,  0.20, -0.8], 0.28, 0.56, false],
  ['armR',      [0.13, 0.34, 0.13], [ 0.30, 1.22,  0.00], [ 2.10,  0.20, -0.8], 0.28, 0.56, false],
  ['gauntletL', [0.12, 0.24, 0.13], [-0.33, 0.96, -0.04], [-1.70, -0.25, -1.4], 0.36, 0.64, true],
  ['gauntletR', [0.12, 0.24, 0.13], [ 0.33, 0.96, -0.04], [ 1.70, -0.25, -1.4], 0.36, 0.64, true],
  ['legL',      [0.17, 0.44, 0.18], [-0.12, 0.68,  0.00], [-1.40, -0.15, -1.5], 0.44, 0.72, false],
  ['legR',      [0.17, 0.44, 0.18], [ 0.12, 0.68,  0.00], [ 1.40, -0.15, -1.5], 0.44, 0.72, false],
  ['bootL',     [0.16, 0.34, 0.24], [-0.12, 0.20, -0.04], [-1.10, -0.20, -1.8], 0.52, 0.78, true],
  ['bootR',     [0.16, 0.34, 0.24], [ 0.12, 0.20, -0.04], [ 1.10, -0.20, -1.8], 0.52, 0.78, true],
  ['helmet',    [0.24, 0.28, 0.26], [ 0.00, 1.69, -0.01], [ 0.00,  1.45, -1.2], 0.66, 0.92, true]
]

export function createTonyArmorSystem(hero, hooks = {}) {
  const { root, pivot, hip, spine, head, limbs } = hero
  let state = 'armored' // 'armored' | 'unarmored' | 'equipping' | 'removing'
  let animT = 0
  let animDur = 1.15
  let currentSuitSlot = 0
  let tonyRoot = null
  let tonyBones = null
  let tonyRest = null
  let tonyHipsRest = null
  let wristHoloMat = null
  let wristRing = null
  let savedHeroVis = new Map()

  // Mechanical assembly pieces group (attached to hero.root so it tracks Tony's exact world position & yaw!)
  const fxGroup = new T.Group()
  fxGroup.name = 'ArmorAssemblyFX'
  fxGroup.visible = false
  root.add(fxGroup)

  const shellMat = new T.MeshStandardMaterial({ color: 0xa60f16, metalness: 0.86, roughness: 0.24 })
  const accentMat = new T.MeshStandardMaterial({ color: 0xd8a83e, metalness: 0.88, roughness: 0.22 })
  const glowMat = new T.MeshBasicMaterial({ color: 0x6ef2ff, transparent: true, opacity: 0.9, toneMapped: false })

  const pieces = PIECE_SPECS.map(([name, sz, tgt, off, t0, t1, accent]) => {
    const m = new T.Mesh(new T.BoxGeometry(sz[0], sz[1], sz[2]), accent ? accentMat : shellMat)
    m.name = 'ArmorPiece_' + name
    fxGroup.add(m)
    return {
      mesh: m,
      target: new T.Vector3(...tgt),
      offset: new T.Vector3(...off),
      t0, t1
    }
  })

  // Arc reactor ignition burst ring + wrist hologram activation ring
  const reactorBurst = new T.Mesh(
    new T.TorusGeometry(0.14, 0.022, 8, 24),
    new T.MeshBasicMaterial({ color: 0x7ef4ff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
  )
  reactorBurst.position.set(0, 1.36, -0.18)
  fxGroup.add(reactorBurst)

  const qInvRoot = new T.Quaternion()
  const qParentW = new T.Quaternion()
  const qTmp = new T.Quaternion()
  const qTmp2 = new T.Quaternion()
  const qDelta = new T.Quaternion()
  const qId = new T.Quaternion()
  const vTmp = new T.Vector3()
  const REST_PIVOT_Y = 1.035

  function ensureTonyMounted() {
    if (tonyRoot) return true
    const tpl = getTonyTemplate()
    if (!tpl) return false
    tonyRoot = clone(tpl)
    tonyRoot.name = 'TonyStarkPlayer'
    tonyRoot.visible = false
    root.add(tonyRoot)
    tonyRoot.updateMatrixWorld(true)

    tonyBones = {}
    tonyRest = {}
    const rootWorldInv = new T.Quaternion()
    tonyRoot.getWorldQuaternion(rootWorldInv).invert()

    // Tony Stark OBJ is in T-pose; armAngle = -0.72 / +0.72 drops his arms naturally to his sides!
    const qArmFixL = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), -0.72)
    const qArmFixR = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), 0.72)

    tonyRoot.traverse(o => {
      if (o.isMesh && /WristHoloScreen/i.test(o.name)) {
        wristHoloMat = o.material
      }
      if (o.isBone && !tonyBones[o.name]) {
        tonyBones[o.name] = o
        const wq = new T.Quaternion()
        o.getWorldQuaternion(wq).premultiply(rootWorldInv)
        if (o.name === 'LeftArm' || o.name === 'LeftForeArm' || o.name === 'LeftHand') wq.premultiply(qArmFixL)
        else if (o.name === 'RightArm' || o.name === 'RightForeArm' || o.name === 'RightHand') wq.premultiply(qArmFixR)
        tonyRest[o.name] = { localQ: o.quaternion.clone(), worldQ: wq }
      }
    })
    if (tonyBones.Hips) {
      tonyHipsRest = tonyRoot.worldToLocal(tonyBones.Hips.getWorldPosition(new T.Vector3()))
    }
    if (tonyBones.LeftHand) {
      wristRing = new T.Mesh(
        new T.TorusGeometry(0.075, 0.008, 8, 24).rotateX(Math.PI / 2),
        new T.MeshBasicMaterial({ color: 0x5aefff, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
      )
      wristRing.name = 'WristHoloRing'
      wristRing.position.set(0.035, 0.055, 0)
      tonyBones.LeftHand.add(wristRing)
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
    // Toggle both procedural armor meshes (pivot) and custom GLB suits (mark85.js)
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

  function tintPiecesForSuit(slot) {
    const fin = finishes[slot] || finishes[0]
    shellMat.color.setHex(fin[2] ?? 0xa60f16)
    accentMat.color.setHex(fin[9] ?? 0xd8a83e)
    const glowHex = fin[7] ?? 0x6ef2ff
    glowMat.color.setHex(glowHex)
    reactorBurst.material.color.setHex(glowHex)
  }

  function setSelectedSuit(slot) {
    currentSuitSlot = slot
    saveSelectedSuitSlot(slot)
    tintPiecesForSuit(slot)
  }

  function toggleArmor() {
    // Prevent overlapping or repeated triggers while an assembly/disassembly animation is active
    if (state === 'equipping' || state === 'removing') return false
    ensureTonyMounted()
    tintPiecesForSuit(currentSuitSlot)

    if (state === 'armored') {
      state = 'removing'
      animT = 0
      animDur = 1.05
      fxGroup.visible = true
      if (tonyRoot) tonyRoot.visible = true
      setIronManSuitVisible(false)
      hooks.sound?.click?.()
      hooks.notify?.('STARK WRIST LINK  /  DISENGAGING ARMOR', 2.0)
    } else {
      state = 'equipping'
      animT = 0
      animDur = 1.15
      fxGroup.visible = true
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
    fxGroup.visible = false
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
      driveBone(side + 'Arm', rigDelta(limb.arm, qTmp))
      driveBone(side + 'ForeArm', rigDelta(limb.elbow, qTmp))
      driveBone(side + 'Hand', rigDelta(limb.wrist, qTmp))
      driveBone(side + 'UpLeg', rigDelta(limb.thigh, qTmp))
      driveBone(side + 'Leg', rigDelta(limb.knee, qTmp))
      driveBone(side + 'Foot', rigDelta(limb.boot, qTmp))
    }
    tonyRoot.updateMatrixWorld(true)
  }

  function update(dt, time = 0) {
    ensureTonyMounted()

    if (state === 'unarmored') {
      if (tonyRoot) tonyRoot.visible = true
      setIronManSuitVisible(false)
      fxGroup.visible = false
      if (wristRing) wristRing.material.opacity = 0.22 + 0.12 * Math.sin(time * 4)
      if (wristHoloMat) wristHoloMat.emissiveIntensity = 1.6 + 0.4 * Math.sin(time * 4)
      syncTonySkeleton()
      return
    }

    if (state === 'armored') {
      if (tonyRoot) tonyRoot.visible = false
      fxGroup.visible = false
      return
    }

    // Active cinematic equipping or removing sequence!
    animT += dt
    const rawP = Math.min(1, animT / animDur)
    const p = state === 'equipping' ? rawP : (1 - rawP)

    if (tonyRoot) tonyRoot.visible = true
    setIronManSuitVisible(false)
    fxGroup.visible = true

    // Wrist holographic control device surges brightly during activation!
    const wristPulse = Math.sin(Math.min(1, rawP * 2.5) * Math.PI)
    if (wristRing) {
      wristRing.material.opacity = 0.85 * wristPulse
      wristRing.scale.setScalar(1 + 0.75 * wristPulse)
      wristRing.rotation.z = time * 6
    }
    if (wristHoloMat) wristHoloMat.emissiveIntensity = 1.8 + 4.0 * wristPulse

    // Animate each mechanical armor piece along a smooth cubic ease-out trajectory
    for (const pc of pieces) {
      const localP = T.MathUtils.clamp((p - pc.t0) / (pc.t1 - pc.t0), 0, 1)
      const ease = 1 - Math.pow(1 - localP, 3)
      pc.mesh.visible = localP > 0.01
      pc.mesh.position.copy(pc.target).addScaledVector(pc.offset, 1 - ease)
      pc.mesh.rotation.set((1 - ease) * 0.7, (1 - ease) * 1.1, (1 - ease) * 0.4)
      pc.mesh.scale.setScalar(0.55 + 0.45 * ease)
    }

    // Arc reactor & eye ignition burst near completion
    const burst = T.MathUtils.smoothstep(p, 0.82, 1.0)
    reactorBurst.material.opacity = burst * (1 - Math.abs(rawP - 0.9) * 3)
    reactorBurst.scale.setScalar(0.6 + burst * 2.4)

    syncTonySkeleton()

    if (rawP >= 1) {
      fxGroup.visible = false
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
        hooks.notify?.('ARMOR REMOVED  /  PRESS [K] TO EQUIP', 2.2)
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
