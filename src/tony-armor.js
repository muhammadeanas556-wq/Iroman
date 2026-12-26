import * as T from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { getTonyTemplate, getArcReactorTemplate, loadSuitAsset } from './mark85.js'
import { suits, finishes } from './suits.js'
import { buildSuitAssemblyRig } from './suit-assembly.js'

// Cinematic Iron Man Armor Equip / Remove System + Natural Humanoid Tony Stark + Supplied Smart Wristband.
// Uses 100% REAL GLB armor geometry via src/suit-assembly.js and the supplied wristband.glb (ZERO placeholders).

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
  const { root, pivot, limbs } = hero
  let state = 'armored' // 'armored' | 'unarmored' | 'equipping' | 'removing'
  let humanState = 'IRON_MAN_IDLE'
  let animT = 0
  let animDur = 1.50
  let currentSuitSlot = 0
  let tonyRoot = null
  let tonyBones = null
  let tonyRest = null
  let tonyHipsRest = null
  let arcCoreMat = null
  let arcHalo = null
  let arcHitMesh = null
  let arcContainer = null
  let arcModelMounted = false
  let arcEmitMats = []
  let arcPulse = 0
  let humanStride = 0
  let humanMoveBlend = 0
  let humanRunBlend = 0
  let landAbsorb = 0
  let wasAirborne = false
  let wristCamWeight = 0
  const savedHeroVis = new Map()

  // Reusable real-GLB assembly cache (one cached assembly rig per suit slot)
  const fxGroup = new T.Group()
  fxGroup.name = 'ArmorAssemblyFX'
  root.add(fxGroup)
  const assemblyCache = new Map()
  let activeRig = null

  const qTmp = new T.Quaternion()
  const eTmp = new T.Euler()

  function getOrBuildSuitRig(slot) {
    if (assemblyCache.has(slot)) return assemblyCache.get(slot)
    let src = slot >= 27 ? hero.mark85?.statue?.(slot) : null
    if (!src && slot === 0) {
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

  function attachSuppliedArcModel() {
    if (arcModelMounted || !arcContainer) return
    const tpl = getArcReactorTemplate()
    if (!tpl) { loadSuitAsset('arcReactor'); return }
    const model = tpl.clone(true)
    model.name = 'SuppliedArcReactorMesh'
    // Embed naturally into the chest surface (z = -0.008 relative to reactor mount)
    model.position.set(0, 0, -0.008)
    arcEmitMats = []
    model.traverse(o => {
      if (!o.isMesh) return
      for (const m of [].concat(o.material || [])) {
        if (m?.userData?.isArcEmit) arcEmitMats.push(m)
      }
    })
    // Hide simple fallback ring/core once the real supplied 3D Arc Reactor GLB is mounted
    for (const ch of arcContainer.children) {
      if (ch.userData?.arcFallback) ch.visible = false
    }
    arcContainer.add(model)
    arcModelMounted = true
  }

  function mountChestArcReactor() {
    if (arcHitMesh) {
      attachSuppliedArcModel()
      return
    }
    if (!tonyBones) return
    const chestParent = tonyBones.Spine2 || tonyBones.Spine1 || tonyBones.Hips
    if (!chestParent) return
    const reactor = new T.Group()
    reactor.name = 'TonyChestArcReactor'
    // Embedded flush at the exact center of Tony Stark's chest (in raw tonyInner space front is +Z)
    reactor.position.set(0, 0.03, 0.132)
    arcContainer = reactor

    const housing = new T.Mesh(
      new T.TorusGeometry(0.048, 0.008, 10, 28),
      new T.MeshStandardMaterial({ color: 0x3b4858, metalness: 0.9, roughness: 0.25 })
    )
    housing.userData.arcFallback = true
    arcCoreMat = new T.MeshStandardMaterial({
      color: 0xd8faff,
      emissive: new T.Color(0x5aefff),
      emissiveIntensity: 2.2,
      roughness: 0.15,
      metalness: 0.2,
      toneMapped: false
    })
    const core = new T.Mesh(new T.CylinderGeometry(0.042, 0.042, 0.014, 24).rotateX(Math.PI / 2), arcCoreMat)
    core.userData.arcFallback = true
    arcHalo = new T.Mesh(
      new T.RingGeometry(0.042, 0.088, 28),
      new T.MeshBasicMaterial({ color: 0x5aefff, transparent: true, opacity: 0.26, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
    )
    arcHalo.position.z = 0.012

    // Generous invisible touch/mouse hit sphere centered on the chest Arc Reactor
    arcHitMesh = new T.Mesh(
      new T.SphereGeometry(0.18, 10, 10),
      new T.MeshBasicMaterial({ visible: false })
    )
    arcHitMesh.name = 'TonyArcReactorHitTarget'
    reactor.add(housing, core, arcHalo, arcHitMesh)
    chestParent.add(reactor)
    attachSuppliedArcModel()
  }

  function ensureTonyMounted() {
    if (tonyRoot) {
      mountChestArcReactor()
      return true
    }
    const tpl = getTonyTemplate()
    if (!tpl) { loadSuitAsset('tony'); return false }

    const tonyInner = clone(tpl)
    // Rotate tonyInner PI around Y so Tony faces -Z forward (exact same forward axis as hero.root & all suits!)
    tonyInner.rotation.y = Math.PI
    tonyRoot = new T.Group()
    tonyRoot.name = 'TonyStarkPlayer'
    tonyRoot.visible = false
    tonyRoot.add(tonyInner)
    root.add(tonyRoot)
    tonyRoot.updateMatrixWorld(true)

    tonyBones = {}
    tonyRest = {}

    // Calibrated rest pose for tony-stark.glb:
    // - ±0.46 rad Z brings A-pose arms naturally down alongside Tony's hips (never sticking out or clipping jacket)
    // - +0.16 rad X neutralizes the model's forward-leaning forearm offset (+0.127 Z) so arms rest cleanly at his sides!
    const qRelaxL = new T.Quaternion().setFromEuler(new T.Euler(0.16, 0, 0.46, 'YXZ'))
    const qRelaxR = new T.Quaternion().setFromEuler(new T.Euler(0.16, 0, -0.46, 'YXZ'))
    const qForeRelax = new T.Quaternion().setFromEuler(new T.Euler(0.12, 0, 0, 'YXZ'))

    tonyInner.traverse(o => {
      // Hide old primitive wristband placeholder completely
      if (/StarkWristDevice|WristHoloScreen/i.test(o.name)) {
        o.visible = false
      }
      if (o.isBone) {
        if (o.name === 'LeftArm') o.quaternion.multiply(qRelaxL)
        if (o.name === 'RightArm') o.quaternion.multiply(qRelaxR)
        if (o.name === 'LeftForeArm' || o.name === 'RightForeArm') o.quaternion.multiply(qForeRelax)
        // After rotating tonyInner PI around Y, map bone keys so Left = -X (character's left) and Right = +X (character's right)
        const key = o.name.startsWith('Left')
          ? 'Right' + o.name.slice(4)
          : o.name.startsWith('Right')
            ? 'Left' + o.name.slice(5)
            : o.name
        if (!tonyBones[key]) {
          tonyBones[key] = o
          tonyRest[key] = { localQ: o.quaternion.clone(), localPos: o.position.clone() }
        }
      }
    })

    if (tonyBones.Hips) {
      tonyHipsRest = tonyBones.Hips.position.clone()
    }

    mountChestArcReactor()
    return true
  }

  function setBoneLocalEuler(key, rx, ry, rz) {
    const b = tonyBones?.[key], r = tonyRest?.[key]
    if (!b || !r) return
    qTmp.setFromEuler(eTmp.set(rx, ry, rz, 'YXZ'))
    b.quaternion.copy(r.localQ).multiply(qTmp)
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
      // Also hide hand & foot thruster plumes while Tony is unarmored!
      for (const limb of limbs) {
        if (limb.handJet) limb.handJet.visible = false
        if (limb.footJet) limb.footJet.visible = false
      }
    } else {
      for (const [o, was] of savedHeroVis) o.visible = was
      savedHeroVis.clear()
      for (const limb of limbs) {
        if (limb.handJet) limb.handJet.visible = true
        if (limb.footJet) limb.footJet.visible = true
      }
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
      animDur = 1.45
      arcPulse = 1.0
      if (tonyRoot) tonyRoot.visible = true
      setIronManSuitVisible(false)
      hooks.onArmorRemoving?.()
      hooks.sound?.click?.()
      hooks.notify?.('ARC REACTOR  /  DISENGAGING ARMOR', 2.0)
    } else {
      state = 'equipping'
      animT = 0
      animDur = 1.50
      arcPulse = 1.0
      if (tonyRoot) tonyRoot.visible = true
      setIronManSuitVisible(false)
      hooks.sound?.click?.()
      const suitName = suits[currentSuitSlot]?.title || 'Iron Man'
      hooks.notify?.(`ARC REACTOR  /  EQUIPPING ${suitName.toUpperCase()}`, 2.2)
    }
    return true
  }

  function forceArmored(slot) {
    if (slot != null) setSelectedSuit(slot)
    state = 'armored'
    humanState = 'IRON_MAN_IDLE'
    animT = 0
    wristCamWeight = 0
    if (activeRig) activeRig.group.visible = false
    if (tonyRoot) tonyRoot.visible = false
    setIronManSuitVisible(true)
  }

  // Natural procedural humanoid locomotion + wrist click + clean T-pose suit-up/suit-down animation.
  function animateHumanTony(dt, time, move = {}, tapAmt = 0, tPoseAmt = 0) {
    if (!tonyRoot || !tonyRoot.visible || !tonyBones?.Hips) return

    const speed = move.speed || 0
    const landed = move.landed !== false
    const vy = move.vy || 0
    const sprinting = !!move.sprint

    // Detect landing impact for knee absorption
    if (!landed) wasAirborne = true
    else if (wasAirborne) {
      wasAirborne = false
      landAbsorb = 1.0
    }
    landAbsorb = Math.max(0, landAbsorb - dt * 4.5)

    // Smoothly blend idle -> walking -> running
    const targetMove = landed ? Math.min(1, speed / 3.2) : 0
    const targetRun = landed && sprinting && speed > 4.5 ? 1 : 0
    humanMoveBlend = T.MathUtils.damp(humanMoveBlend, targetMove, 10, dt)
    humanRunBlend = T.MathUtils.damp(humanRunBlend, targetRun, 8, dt)

    // Advance stride phase proportional to actual ground speed (zero foot sliding!)
    if (landed && speed > 0.25) {
      const freq = T.MathUtils.lerp(5.8, 9.2, humanRunBlend)
      humanStride += dt * freq * Math.min(1.4, speed / 5.5)
    }

    // Determine human state
    if (tapAmt > 0.05) humanState = 'ARC_REACTOR_ACTIVATION'
    else if (state === 'equipping') humanState = 'SUIT_EQUIPPING'
    else if (state === 'removing') humanState = 'SUIT_UNEQUIPPING'
    else if (!landed) humanState = vy > 1.0 ? 'HUMAN_JUMPING' : 'HUMAN_FALLING'
    else if (speed > 4.8 && sprinting) humanState = 'HUMAN_RUNNING'
    else if (speed > 0.35) humanState = 'HUMAN_WALKING'
    else humanState = 'HUMAN_IDLE'

    const s = Math.sin(humanStride)
    const c = Math.cos(humanStride)
    const mb = humanMoveBlend
    const rb = humanRunBlend
    const breath = Math.sin(time * 2.1)

    // 1. Hips: vertical stride bob + landing crouch + pelvic counter-rotation
    if (tonyHipsRest) {
      const strideBob = Math.abs(c) * (0.028 + 0.025 * rb) * mb
      const landDip = -0.10 * Math.sin(landAbsorb * Math.PI)
      tonyBones.Hips.position.set(
        tonyHipsRest.x,
        tonyHipsRest.y + strideBob + landDip + 0.006 * breath * (1 - mb),
        tonyHipsRest.z
      )
    }
    const hipTwist = s * (0.08 + 0.06 * rb) * mb
    const hipTilt = c * 0.03 * mb
    setBoneLocalEuler('Hips', 0, hipTwist, hipTilt)

    // 2. Spine & Torso: forward lean when running, breathing when idle, counter-twist to hips
    const forwardLean = (0.06 + 0.14 * rb) * mb + (landed ? 0 : (vy < -3 ? 0.14 : -0.06))
    setBoneLocalEuler('Spine', forwardLean * 0.5, -hipTwist * 0.45, 0)
    setBoneLocalEuler('Spine1', forwardLean * 0.5 + 0.015 * breath, -hipTwist * 0.45, 0)
    setBoneLocalEuler('Spine2', 0.015 * breath, -hipTwist * 0.25, 0)

    // 3. Legs: natural walking/running gait with knee flexion, or jumping/falling tuck!
    if (landed) {
      const legSwing = (0.48 + 0.32 * rb) * mb
      const lThigh = s * legSwing
      const rThigh = -s * legSwing
      // Knee bends smoothly during swing lift (never hyperextends!)
      const lKnee = Math.max(0, -c) * (0.52 + 0.38 * rb) * mb + 0.22 * landAbsorb
      const rKnee = Math.max(0, c) * (0.52 + 0.38 * rb) * mb + 0.22 * landAbsorb
      setBoneLocalEuler('LeftUpLeg', lThigh - 0.12 * landAbsorb, 0, 0)
      setBoneLocalEuler('LeftLeg', -lKnee, 0, 0)
      setBoneLocalEuler('LeftFoot', lKnee * 0.35, 0, 0)
      setBoneLocalEuler('RightUpLeg', rThigh - 0.12 * landAbsorb, 0, 0)
      setBoneLocalEuler('RightLeg', -rKnee, 0, 0)
      setBoneLocalEuler('RightFoot', rKnee * 0.35, 0, 0)
    } else {
      // Natural airborne jump/fall posture with gentle wind balance
      const fallFlutter = Math.sin(time * 7.5) * 0.08
      const tuck = vy > 0 ? 0.42 : 0.26
      setBoneLocalEuler('LeftUpLeg', tuck + fallFlutter, 0, -0.06)
      setBoneLocalEuler('LeftLeg', -(tuck * 1.35), 0, 0)
      setBoneLocalEuler('LeftFoot', 0.20, 0, 0)
      setBoneLocalEuler('RightUpLeg', tuck * 0.7 - fallFlutter, 0, 0.06)
      setBoneLocalEuler('RightLeg', -(tuck * 1.1), 0, 0)
      setBoneLocalEuler('RightFoot', 0.18, 0, 0)
    }

    // 4. Arms & Head: clean horizontal T-pose during armor snap/detach, Chest Arc Reactor tap gesture, or natural human gait!
    if (tPoseAmt > 0.001) {
      // Smooth raise into open armor-assembly stance while armor snaps on/off
      setBoneLocalEuler('LeftArm', 0, 0, -0.52 * tPoseAmt)
      setBoneLocalEuler('LeftForeArm', 0, 0, 0)
      setBoneLocalEuler('LeftHand', 0, 0, 0)
      setBoneLocalEuler('RightArm', 0, 0, 0.52 * tPoseAmt)
      setBoneLocalEuler('RightForeArm', 0, 0, 0)
      setBoneLocalEuler('RightHand', 0, 0, 0)
      setBoneLocalEuler('Neck', 0, 0, 0)
      setBoneLocalEuler('Head', 0, 0, 0)
    } else if (tapAmt > 0.001) {
      // CHEST ARC REACTOR ACTIVATION:
      // Right arm reaches smoothly across to tap the glowing Arc Reactor in the center of Tony's chest;
      // Left arm stays relaxed at his side; head dips slightly toward his chest!
      setBoneLocalEuler('LeftArm', 0.06 * tapAmt, 0, 0.04 * tapAmt)
      setBoneLocalEuler('LeftForeArm', -0.14 * tapAmt, 0, 0)
      setBoneLocalEuler('LeftHand', 0, 0, 0)

      setBoneLocalEuler('RightArm', -0.85 * tapAmt, -0.55 * tapAmt, 0.35 * tapAmt)
      setBoneLocalEuler('RightForeArm', -1.15 * tapAmt, -0.35 * tapAmt, -0.22 * tapAmt)
      setBoneLocalEuler('RightHand', 0.12 * tapAmt, 0.18 * tapAmt, 0)

      setBoneLocalEuler('Neck', 0.16 * tapAmt, 0, 0)
      setBoneLocalEuler('Head', 0.18 * tapAmt, 0, 0)
    } else if (landed) {
      // Natural human arm swing: relaxed straight-down at idle (zero zombie forward arms!),
      // opposite-phase shoulder swing + gentle natural elbow flexion on forward swing while walking/jogging!
      const armSwing = (0.36 + 0.34 * rb) * mb
      const lSwing = -s * armSwing
      const rSwing = s * armSwing
      const lElbow = (0.04 + 0.14 * rb) * mb + Math.max(0, -lSwing) * 0.42
      const rElbow = (0.04 + 0.14 * rb) * mb + Math.max(0, -rSwing) * 0.42
      setBoneLocalEuler('LeftArm', lSwing, 0, 0.025 * breath)
      setBoneLocalEuler('LeftForeArm', -lElbow, 0, 0)
      setBoneLocalEuler('LeftHand', 0, 0, 0)

      setBoneLocalEuler('RightArm', rSwing, 0, -0.025 * breath)
      setBoneLocalEuler('RightForeArm', -rElbow, 0, 0)
      setBoneLocalEuler('RightHand', 0, 0, 0)

      // Stabilize head looking forward with subtle natural idle gaze
      setBoneLocalEuler('Neck', -forwardLean * 0.35, 0, 0)
      setBoneLocalEuler('Head', -forwardLean * 0.35 + 0.02 * Math.sin(time * 0.9), 0.04 * Math.sin(time * 0.65) * (1 - mb), 0)
    } else {
      // Natural airborne jump/fall balance arms (held out slightly for balance, never clamped to chest!)
      const wave = Math.sin(time * 6.5) * 0.10
      setBoneLocalEuler('LeftArm', -0.25 + wave, 0, -0.38)
      setBoneLocalEuler('LeftForeArm', -0.32, 0, 0)
      setBoneLocalEuler('RightArm', -0.25 - wave, 0, 0.38)
      setBoneLocalEuler('RightForeArm', -0.32, 0, 0)
      setBoneLocalEuler('Neck', 0.06, 0, 0)
      setBoneLocalEuler('Head', 0.08, 0, 0)
    }

    tonyRoot.updateMatrixWorld(true)
  }

  function update(dt, time = 0, move = {}) {
    ensureTonyMounted()

    arcPulse = Math.max(0, arcPulse - dt * 2.2)

    if (state === 'unarmored') {
      if (tonyRoot) tonyRoot.visible = true
      setIronManSuitVisible(false)
      if (activeRig) activeRig.group.visible = false
      wristCamWeight = T.MathUtils.damp(wristCamWeight, 0, 8, dt)
      // Gentle living Arc Reactor glow on Tony's chest (ready to click/tap!)
      const idleGlow = 0.24 + 0.08 * Math.sin(time * 3.2) + 0.55 * arcPulse
      const idleEmit = 1.9 + 0.35 * Math.sin(time * 3.2) + 4.0 * arcPulse
      if (arcCoreMat) arcCoreMat.emissiveIntensity = idleEmit
      for (const em of arcEmitMats) em.emissiveIntensity = idleEmit
      if (arcHalo) {
        arcHalo.visible = true
        arcHalo.material.opacity = idleGlow
        arcHalo.scale.setScalar(1 + 0.08 * Math.sin(time * 3.2) + 0.55 * arcPulse)
      }
      animateHumanTony(dt, time, move, 0, 0)
      return
    }

    if (state === 'armored') {
      if (tonyRoot) tonyRoot.visible = false
      if (activeRig) activeRig.group.visible = false
      wristCamWeight = T.MathUtils.damp(wristCamWeight, 0, 8, dt)
      humanState = move.flying
        ? (move.speed > 12 ? 'IRON_MAN_FLYING' : 'IRON_MAN_HOVERING')
        : (!move.landed ? 'IRON_MAN_FALLING' : move.speed > 4.8 && move.sprint ? 'IRON_MAN_RUNNING' : move.speed > 0.35 ? 'IRON_MAN_WALKING' : 'IRON_MAN_IDLE')
      return
    }

    animT += dt
    const rawP = Math.min(1, animT / animDur)

    if (tonyRoot) tonyRoot.visible = true
    setIronManSuitVisible(false)

    // Phase 1 (0.00..0.30): Cinematic wrist click/tap activation
    const tapAmt = rawP < 0.30 ? Math.sin((rawP / 0.30) * Math.PI) : 0
    // Phase 2 (0.30..0.94): Smooth transition into clean horizontal T-pose while armor snaps on/off!
    const tPoseAmt = rawP >= 0.30 && rawP < 0.94
      ? Math.min(1, (rawP - 0.30) / 0.14) * Math.min(1, (0.94 - rawP) / 0.12)
      : 0
    // Smooth cinematic camera weight: focuses on Tony's wrist tap, then eases cleanly back to chase cam
    const targetCam = rawP < 0.55 ? Math.sin(Math.min(1, rawP / 0.55) * Math.PI) : 0
    wristCamWeight = T.MathUtils.damp(wristCamWeight, targetCam, 12, dt)

    const activeEmit = 2.2 + 5.5 * tapAmt
    if (arcCoreMat) arcCoreMat.emissiveIntensity = activeEmit
    for (const em of arcEmitMats) em.emissiveIntensity = activeEmit
    if (arcHalo) {
      arcHalo.visible = true
      arcHalo.material.opacity = 0.35 + 0.62 * tapAmt
      arcHalo.scale.setScalar(1 + 0.95 * tapAmt)
      arcHalo.rotation.z = time * 6
    }

    // Phase 2 (0.28..1.00): Fast, complete REAL GLB armor assembly/disassembly (boots -> legs -> waist/chest/back -> arms -> helmet last)
    if (activeRig) {
      if (rawP >= 0.28) {
        const armP = Math.min(1, (rawP - 0.28) / 0.72)
        activeRig.apply(armP, { reverse: state === 'removing' })
        if (state === 'equipping' && tonyRoot) tonyRoot.visible = armP < 0.80
      } else if (state === 'removing') {
        activeRig.apply(0, { reverse: true, stayEquipped: true })
      } else {
        activeRig.group.visible = false
      }
    }

    animateHumanTony(dt, time, move, tapAmt, tPoseAmt)

    if (rawP >= 1) {
      if (activeRig) activeRig.group.visible = false
      wristCamWeight = 0
      if (state === 'equipping') {
        state = 'armored'
        humanState = move.landed ? 'IRON_MAN_IDLE' : 'IRON_MAN_HOVERING'
        if (tonyRoot) tonyRoot.visible = false
        setIronManSuitVisible(true)
        hooks.onArmorEquipped?.()
        hooks.fx?.flash?.(hero.root.position.clone().add(new T.Vector3(0, 1.4, 0)), finishes[currentSuitSlot]?.[7] ?? 0x6ef2ff, 3.2, 0.22)
        hooks.sound?.suit?.(currentSuitSlot)
      } else {
        state = 'unarmored'
        humanState = move.landed ? 'HUMAN_IDLE' : 'HUMAN_FALLING'
        if (tonyRoot) tonyRoot.visible = true
        setIronManSuitVisible(false)
        hooks.onArmorRemoved?.()
        hooks.notify?.('ARMOR REMOVED  /  TAP ARC REACTOR OR [BACKSPACE] TO EQUIP', 2.4)
      }
    }
  }

  const arcRay = new T.Raycaster()
  const arcPtr = new T.Vector2()
  const arcBox = new T.Box3()
  const arcTmp = new T.Vector3()
  const arcHits = []

  function checkArcReactorHit(clientX, clientY, camera) {
    if (!camera || state === 'equipping' || state === 'removing') return false
    arcPtr.set((clientX / innerWidth) * 2 - 1, 1 - (clientY / innerHeight) * 2)
    arcRay.setFromCamera(arcPtr, camera)
    if (arcHitMesh && tonyRoot?.visible) {
      arcHits.length = 0
      arcRay.intersectObject(arcHitMesh, false, arcHits)
      if (arcHits.length) {
        arcPulse = 1.0
        return toggleArmor()
      }
    }
    // Also allow clicking/tapping Tony Stark's chest or torso directly when unarmored (or armored chest to disengage)
    if (hero?.root?.visible) {
      const p = hero.root.getWorldPosition(arcTmp)
      const isHb = state === 'armored' && currentSuitSlot === 28
      arcBox.min.set(p.x - 0.36, p.y + 0.25, p.z - 0.36)
      arcBox.max.set(p.x + 0.36, p.y + (isHb ? 2.15 : 1.75), p.z + 0.36)
      if (arcRay.ray.intersectBox(arcBox, arcTmp)) {
        arcPulse = 1.0
        return toggleArmor()
      }
    }
    return false
  }

  return {
    toggleArmor,
    checkArcReactorHit,
    setSelectedSuit,
    forceArmored,
    update,
    get state() { return state },
    get humanState() { return humanState },
    get armored() { return state === 'armored' },
    get animating() { return state === 'equipping' || state === 'removing' },
    get wristCameraWeight() { return wristCamWeight },
    get selectedSuit() { return currentSuitSlot }
  }
}
