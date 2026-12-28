import * as T from 'three'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { getTonyTemplate, getArcReactorTemplate, getWarMachinePartsTemplate, loadSuitAsset } from './mark85.js'
import { suits, finishes } from './suits.js'
import { buildSuitAssemblyRig } from './suit-assembly.js'
import { buildWarMachineAssemblyRig } from './warmachine-assembly.js'
import { buildTonyAnimationClips } from './tony-anims.js'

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
  let tonyMixer = null
  let tonyActions = null
  let wIdle = 1, wFormal = 0, wWalk = 0, wSprint = 0
  let arcCoreMat = null
  let arcHalo = null
  let arcHitMesh = null
  let arcContainer = null
  let arcModelMounted = false
  let arcEmitMats = []
  let arcPulse = 0
  let humanStride = 0
  let humanMoveBlend = 0
  let humanJogBlend = 0
  let humanSprintBlend = 0
  let humanTurnVel = 0
  let humanTurnLean = 0
  let humanBodyYawOff = 0
  let humanStopPlant = 0
  let humanWallBump = 0
  let prevGroundSpeed = 0
  let prevMoveYaw = 0
  let hasPrevMoveYaw = false
  let peakFallVy = 0
  let landAbsorb = 0
  let landIntensity = 0.6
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
    if (slot === 34) {
      const wmParts = getWarMachinePartsTemplate()
      if (wmParts) {
        const rig = buildWarMachineAssemblyRig(wmParts, { glowColor: finishes[slot]?.[7] ?? 0xff3b30 })
        // Gameplay Tony faces -Z (tonyInner.rotation.y = Math.PI); rotate +Z-facing War Machine GLB to match
        rig.group.rotation.y = Math.PI
        fxGroup.add(rig.group)
        assemblyCache.set(slot, rig)
        return rig
      }
      loadSuitAsset('warmachineParts').then(() => assemblyCache.delete(34))
    }
    let src = slot >= 27 ? hero.mark85?.statue?.(slot) : null
    if (!src && slot >= 27) {
      // Fallback: clone the live custom suit root if statue isn't cached yet
      for (const ch of root.children) {
        if (ch !== pivot && ch !== tonyRoot && ch !== fxGroup && /Suit$/.test(ch.name)) {
          src = ch
          break
        }
      }
    }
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
    if (!rig || !rig.parts.length) return null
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
    // Align mesh soles (minY = 0.0000) flush with the road/sidewalk surface (compensating the 0.024m capsule contact margin)
    tonyRoot.position.y = -0.024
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

    // Build retargeted mocap AnimationClips (Idle, Formal walk, Walk, Sprint) bound to tonyInner's 18-bone skeleton
    const clips = buildTonyAnimationClips(tonyHipsRest)
    tonyMixer = new T.AnimationMixer(tonyInner)
    tonyActions = {}
    for (const [k, clip] of Object.entries(clips)) {
      const act = tonyMixer.clipAction(clip)
      act.enabled = true
      act.setLoop(T.LoopRepeat, Infinity)
      act.setEffectiveWeight(k === 'idle' ? 1 : 0)
      act.play()
      tonyActions[k] = act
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
      animDur = currentSuitSlot === 34 ? 2.10 : 1.45
      arcPulse = 1.0
      if (tonyRoot) tonyRoot.visible = true
      setIronManSuitVisible(false)
      hooks.onArmorRemoving?.()
      hooks.sound?.click?.()
      hooks.notify?.('ARC REACTOR  /  DISENGAGING ARMOR', 2.0)
    } else {
      state = 'equipping'
      animT = 0
      animDur = currentSuitSlot === 34 ? 5.20 : 1.50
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

  // GTA V-Style Weighty, Smooth Humanoid Locomotion State Machine + Blend Tree + Ground Foot-Plant IK.
  function animateHumanTony(dt, time, move = {}, tapAmt = 0, tPoseAmt = 0) {
    if (!tonyRoot || !tonyRoot.visible || !tonyBones?.Hips) return

    const speed = move.speed || 0
    const landed = move.landed !== false
    const vy = move.vy || 0
    const sprinting = !!move.sprint
    const fwdIn = move.forward || 0
    const sideIn = move.side || 0
    const camYaw = move.yaw || 0
    const vx = move.vx || 0
    const vz = move.vz || 0

    // Wall / obstacle collision stumble impulse (GTA V balance recovery)
    if (move.wallBump > 0) {
      humanWallBump = Math.min(1, Math.max(humanWallBump, move.wallBump))
    }
    humanWallBump = Math.max(0, humanWallBump - dt * 2.8)

    // Height-scaled jump & landing impact absorption (small hop vs medium drop vs heavy fall)
    if (!landed) {
      wasAirborne = true
      if (vy < peakFallVy) peakFallVy = vy
    } else if (wasAirborne) {
      wasAirborne = false
      const impactSpd = Math.abs(peakFallVy)
      landIntensity = T.MathUtils.clamp((impactSpd - 3.0) / 14.0, 0.38, 1.35)
      landAbsorb = 1.0
      peakFallVy = 0
    }
    landAbsorb = Math.max(0, landAbsorb - dt * (landIntensity > 1.0 ? 2.6 : 4.2))

    // Detect sharp deceleration / stopping plant (GTA V weight transfer on hard stop)
    const decel = (prevGroundSpeed - speed) / Math.max(0.016, dt)
    if (landed && decel > 8.5 && prevGroundSpeed > 3.0) {
      humanStopPlant = Math.min(1, humanStopPlant + 0.65)
    }
    humanStopPlant = Math.max(0, humanStopPlant - dt * 4.0)
    prevGroundSpeed = speed

    // Smooth GTA V 4-tier locomotion blend tree: Idle (0) -> Walk (0..4.2) -> Jog (4.2..6.2) -> Sprint (6.2..7.8)
    const targetMove = landed ? T.MathUtils.clamp(speed / 2.2, 0, 1) : 0
    const targetJog = landed ? T.MathUtils.clamp((speed - 3.6) / 2.2, 0, 1) : 0
    const targetSprint = landed && sprinting ? T.MathUtils.clamp((speed - 5.4) / 2.0, 0, 1) : 0
    humanMoveBlend = T.MathUtils.damp(humanMoveBlend, targetMove, 9, dt)
    humanJogBlend = T.MathUtils.damp(humanJogBlend, targetJog, 7.5, dt)
    humanSprintBlend = T.MathUtils.damp(humanSprintBlend, targetSprint, 6.5, dt)

    // Smooth GTA V directional body turning (45°, 90°, 180° & gradual curves — never snaps robotically!)
    let targetBodyYawOff = 0
    let strideSign = 1
    if (landed && speed > 0.35) {
      // Actual velocity heading in world space vs character root facing (-sin(camYaw), -cos(camYaw))
      const velYaw = Math.atan2(-vx, -vz)
      let relYaw = Math.atan2(Math.sin(velYaw - camYaw), Math.cos(velYaw - camYaw))
      // For pure backward walk (S key only), walk backwards naturally; for diagonal/side/forward, orient body smoothly toward travel
      if (fwdIn < -0.25 && Math.abs(sideIn) < 0.25 && speed < 4.5) {
        targetBodyYawOff = 0
        strideSign = -1
      } else {
        targetBodyYawOff = T.MathUtils.clamp(relYaw, -Math.PI, Math.PI)
        strideSign = 1
      }
      if (hasPrevMoveYaw) {
        const dYaw = Math.atan2(Math.sin(velYaw - prevMoveYaw), Math.cos(velYaw - prevMoveYaw))
        const rawTurnVel = T.MathUtils.clamp(dYaw / Math.max(0.016, dt), -6, 6)
        humanTurnVel = T.MathUtils.damp(humanTurnVel, rawTurnVel, 8, dt)
      }
      prevMoveYaw = velYaw
      hasPrevMoveYaw = true
    } else {
      hasPrevMoveYaw = false
      humanTurnVel = T.MathUtils.damp(humanTurnVel, 0, 9, dt)
    }

    // Damped body-yaw offset with shortest-angle wrap (smooth 45°/90°/180° turn rate)
    const yawDiff = Math.atan2(Math.sin(targetBodyYawOff - humanBodyYawOff), Math.cos(targetBodyYawOff - humanBodyYawOff))
    const turnResponsiveness = Math.abs(yawDiff) > 2.1 ? 6.2 : 9.5
    humanBodyYawOff += yawDiff * (1 - Math.exp(-dt * turnResponsiveness))
    tonyRoot.rotation.y = (tapAmt > 0.05 || tPoseAmt > 0.05) ? T.MathUtils.damp(tonyRoot.rotation.y, 0, 14, dt) : humanBodyYawOff

    // High-speed turn bank/lean (GTA V centrifugal body lean into turns)
    const targetLean = landed ? T.MathUtils.clamp(-humanTurnVel * Math.min(1, speed / 5.5) * 0.095, -0.22, 0.22) : 0
    humanTurnLean = T.MathUtils.damp(humanTurnLean, targetLean, 7.5, dt)

    // Speed-locked stride phase (strideLength scales realistically from walk 1.35m -> jog 1.85m -> sprint 2.35m = ZERO foot sliding!)
    if (landed && speed > 0.18) {
      const strideLen = T.MathUtils.lerp(1.35, 2.30, humanJogBlend * 0.55 + humanSprintBlend * 0.45)
      humanStride += strideSign * (speed * dt / strideLen) * Math.PI * 2
    } else if (landed) {
      // Smoothly settle stride phase toward neutral double-support standing pose when stopped
      const nearestStop = Math.round(humanStride / Math.PI) * Math.PI
      humanStride = T.MathUtils.damp(humanStride, nearestStop, 10, dt)
    }

    // Determine exact locomotion state
    if (tapAmt > 0.05) humanState = 'ARC_REACTOR_ACTIVATION'
    else if (state === 'equipping') humanState = 'SUIT_EQUIPPING'
    else if (state === 'removing') humanState = 'SUIT_UNEQUIPPING'
    else if (humanWallBump > 0.25) humanState = 'HUMAN_STUMBLE'
    else if (!landed) humanState = vy > 1.0 ? 'HUMAN_JUMPING' : 'HUMAN_FALLING'
    else if (landAbsorb > 0.35 && landIntensity > 0.75) humanState = 'HUMAN_LANDING'
    else if (humanSprintBlend > 0.45) humanState = 'HUMAN_SPRINTING'
    else if (humanJogBlend > 0.40) humanState = 'HUMAN_JOGGING'
    else if (speed > 0.25) humanState = strideSign < 0 ? 'HUMAN_WALKING_BACK' : 'HUMAN_WALKING'
    else humanState = 'HUMAN_IDLE'

    // Primary Ground Locomotion: Real Retargeted Mocap AnimationMixer (Idle / Formal Walk / Walk / Sprint)
    // Smoothly cross-faded with speed-locked timeScale (zero foot sliding, natural arm/leg/hip/spine motion!)
    if (tonyMixer && tonyActions && landed && tapAmt <= 0.05 && tPoseAmt <= 0.05 && humanWallBump <= 0.2) {
      let tIdle = 0, tFormal = 0, tWalk = 0, tSprint = 0
      if (speed < 0.22) {
        tIdle = 1
      } else if (speed < 2.6) {
        const f = T.MathUtils.clamp((speed - 0.22) / 1.4, 0, 1)
        tIdle = 1 - f
        tFormal = f
      } else if (speed < 5.0 && !(sprinting && speed > 4.4)) {
        const f = T.MathUtils.clamp((speed - 2.6) / 1.8, 0, 1)
        tFormal = 1 - f
        tWalk = f
      } else {
        const f = T.MathUtils.clamp((speed - 4.4) / 1.8, 0, 1)
        tWalk = 1 - f
        tSprint = f
      }
      wIdle = T.MathUtils.damp(wIdle, tIdle, 9, dt)
      wFormal = T.MathUtils.damp(wFormal, tFormal, 9, dt)
      wWalk = T.MathUtils.damp(wWalk, tWalk, 9, dt)
      wSprint = T.MathUtils.damp(wSprint, tSprint, 8, dt)
      const wSum = wIdle + wFormal + wWalk + wSprint || 1
      tonyActions.idle.setEffectiveWeight(wIdle / wSum)
      tonyActions.formalWalk.setEffectiveWeight(wFormal / wSum)
      tonyActions.walk.setEffectiveWeight(wWalk / wSum)
      tonyActions.sprint.setEffectiveWeight(wSprint / wSum)

      // Speed-locked playback rate so feet never slide (and smoothly reverses when walking backwards)
      tonyActions.idle.setEffectiveTimeScale(1.0)
      tonyActions.formalWalk.setEffectiveTimeScale(strideSign * T.MathUtils.clamp(speed / 1.45, 0.45, 1.9))
      tonyActions.walk.setEffectiveTimeScale(strideSign * T.MathUtils.clamp(speed / 1.75, 0.45, 2.1))
      tonyActions.sprint.setEffectiveTimeScale(strideSign * T.MathUtils.clamp(speed / 5.2, 0.72, 1.5))

      tonyMixer.update(dt)

      // Subtle additive GTA V polish on top of mocap (landing crouch, turn banking, head look anticipation)
      if (tonyHipsRest && (landAbsorb > 0.01 || humanStopPlant > 0.01)) {
        const landDip = -(0.095 * landIntensity) * Math.sin(landAbsorb * Math.PI)
        const stopDip = -0.035 * humanStopPlant
        tonyBones.Hips.position.y += landDip + stopDip
      }
      if (Math.abs(humanTurnLean) > 0.004 && tonyBones.Spine) {
        qTmp.setFromEuler(eTmp.set(0, 0, humanTurnLean * 0.55, 'YXZ'))
        tonyBones.Spine.quaternion.multiply(qTmp)
      }
      const headLookTurn = T.MathUtils.clamp(humanTurnVel * 0.09, -0.30, 0.30)
      if (Math.abs(headLookTurn) > 0.004 && tonyBones.Head) {
        qTmp.setFromEuler(eTmp.set(0, headLookTurn, 0, 'YXZ'))
        tonyBones.Head.quaternion.multiply(qTmp)
      }
      tonyRoot.updateMatrixWorld(true)
      return
    }

    const s = Math.sin(humanStride)
    const c = Math.cos(humanStride)
    const mb = humanMoveBlend
    const jb = humanJogBlend
    const sb = humanSprintBlend
    const rb = jb * 0.55 + sb * 0.45
    const breath = Math.sin(time * 2.0)
    const idleShift = Math.sin(time * 0.65) * (1 - mb)

    // 1. Hips + Lightweight Foot-Plant Ground IK:
    // Lower pelvis by exact geometric leg drop L*(1 - cos(thighAngle)) so the stance foot NEVER floats or sinks!
    const legSwing = (0.40 + 0.26 * jb + 0.20 * sb) * mb
    const geomDrop = landed ? 0.82 * (1 - Math.cos(Math.abs(s) * legSwing * 0.72)) : 0
    if (tonyHipsRest) {
      // Keep planted foot flush on the road: only lower pelvis (geomDrop + crouch/stop/stumble), never float above rest!
      const strideLift = Math.abs(c) * (0.012 + 0.014 * rb) * mb
      const landDip = -(0.095 * landIntensity) * Math.sin(landAbsorb * Math.PI)
      const stopDip = -0.04 * humanStopPlant
      const stumbleDip = -0.05 * humanWallBump
      const yOff = Math.min(0.004, -geomDrop + strideLift + landDip + stopDip + stumbleDip + 0.004 * breath * (1 - mb))
      tonyBones.Hips.position.set(
        tonyHipsRest.x + idleShift * 0.012,
        tonyHipsRest.y + yOff,
        tonyHipsRest.z
      )
    }
    const hipTwist = s * (0.08 + 0.06 * rb) * mb
    const hipTilt = c * (0.032 + 0.015 * rb) * mb + humanTurnLean * 0.45 + idleShift * 0.022
    const hipPitch = (0.06 * landIntensity * Math.sin(landAbsorb * Math.PI)) - 0.14 * humanWallBump
    setBoneLocalEuler('Hips', hipPitch, hipTwist, hipTilt)

    // 2. Spine & Torso: GTA V forward acceleration lean, turn banking, braking uprightness, wall-bump recoil
    const forwardLean = (0.04 + 0.11 * jb + 0.12 * sb) * mb * strideSign
      - 0.10 * humanStopPlant
      - 0.22 * humanWallBump
      + (0.14 * landIntensity * Math.sin(landAbsorb * Math.PI))
      + (landed ? 0 : (vy < -3 ? 0.16 : -0.08))
    const spineTwist = -hipTwist * 0.55 + T.MathUtils.clamp(humanTurnVel * 0.06, -0.22, 0.22)
    setBoneLocalEuler('Spine', forwardLean * 0.45, spineTwist * 0.5, humanTurnLean * 0.45)
    setBoneLocalEuler('Spine1', forwardLean * 0.35 + 0.014 * breath, spineTwist * 0.4, humanTurnLean * 0.35)
    setBoneLocalEuler('Spine2', forwardLean * 0.20 + 0.014 * breath, spineTwist * 0.25, humanTurnLean * 0.2)

    // 3. Legs & Feet: heel-to-toe gait, natural knee flexion, landing crouch, airborne tuck
    if (landed) {
      const lThigh = s * legSwing - 0.16 * landIntensity * landAbsorb - 0.12 * humanStopPlant
      const rThigh = -s * legSwing - 0.16 * landIntensity * landAbsorb + 0.08 * humanStopPlant
      // Knee bends smoothly during swing lift + absorbs landing impact & hard stops (never hyperextends!)
      const lKnee = Math.max(0, -c * strideSign) * (0.48 + 0.32 * jb + 0.22 * sb) * mb
        + (0.34 * landIntensity) * landAbsorb + 0.18 * humanStopPlant + 0.16 * humanWallBump
      const rKnee = Math.max(0, c * strideSign) * (0.48 + 0.32 * jb + 0.22 * sb) * mb
        + (0.34 * landIntensity) * landAbsorb + 0.12 * humanStopPlant + 0.16 * humanWallBump
      // Subtle heel-strike / toe-off ankle articulation
      const lAnkle = lKnee * 0.32 + Math.max(0, s * strideSign) * 0.14 * mb
      const rAnkle = rKnee * 0.32 + Math.max(0, -s * strideSign) * 0.14 * mb
      setBoneLocalEuler('LeftUpLeg', lThigh, 0, -0.02 * (1 - mb))
      setBoneLocalEuler('LeftLeg', -lKnee, 0, 0)
      setBoneLocalEuler('LeftFoot', lAnkle, 0, 0)
      setBoneLocalEuler('RightUpLeg', rThigh, 0, 0.02 * (1 - mb))
      setBoneLocalEuler('RightLeg', -rKnee, 0, 0)
      setBoneLocalEuler('RightFoot', rAnkle, 0, 0)
    } else {
      // Natural airborne jump takeoff & falling posture with wind balance
      const fallFlutter = Math.sin(time * 7.2) * 0.07
      const tuck = vy > 1.5 ? 0.48 : vy < -8 ? 0.34 : 0.24
      setBoneLocalEuler('LeftUpLeg', tuck + fallFlutter, 0, -0.05)
      setBoneLocalEuler('LeftLeg', -(tuck * 1.38), 0, 0)
      setBoneLocalEuler('LeftFoot', 0.22, 0, 0)
      setBoneLocalEuler('RightUpLeg', tuck * 0.65 - fallFlutter, 0, 0.05)
      setBoneLocalEuler('RightLeg', -(tuck * 1.05), 0, 0)
      setBoneLocalEuler('RightFoot', 0.18, 0, 0)
    }

    // 4. Arms & Head: nanotech assembly pose, Chest Arc Reactor tap, wall-bump brace, or GTA V natural gait!
    if (tPoseAmt > 0.001) {
      setBoneLocalEuler('LeftArm', 0, 0, -0.52 * tPoseAmt)
      setBoneLocalEuler('LeftForeArm', 0, 0, 0)
      setBoneLocalEuler('LeftHand', 0, 0, 0)
      setBoneLocalEuler('RightArm', 0, 0, 0.52 * tPoseAmt)
      setBoneLocalEuler('RightForeArm', 0, 0, 0)
      setBoneLocalEuler('RightHand', 0, 0, 0)
      setBoneLocalEuler('Neck', 0, 0, 0)
      setBoneLocalEuler('Head', 0, 0, 0)
    } else if (tapAmt > 0.001) {
      setBoneLocalEuler('LeftArm', 0.06 * tapAmt, 0, 0.04 * tapAmt)
      setBoneLocalEuler('LeftForeArm', -0.14 * tapAmt, 0, 0)
      setBoneLocalEuler('LeftHand', 0, 0, 0)
      setBoneLocalEuler('RightArm', -0.85 * tapAmt, -0.55 * tapAmt, 0.35 * tapAmt)
      setBoneLocalEuler('RightForeArm', -1.15 * tapAmt, -0.35 * tapAmt, -0.22 * tapAmt)
      setBoneLocalEuler('RightHand', 0.12 * tapAmt, 0.18 * tapAmt, 0)
      setBoneLocalEuler('Neck', 0.16 * tapAmt, 0, 0)
      setBoneLocalEuler('Head', 0.18 * tapAmt, 0, 0)
    } else if (landed) {
      // Opposite-phase arm swing scaled smoothly from relaxed idle -> walk -> athletic jog -> pump sprint
      const armSwing = (0.34 + 0.28 * jb + 0.26 * sb) * mb
      const lSwing = -s * armSwing * strideSign - 0.52 * humanWallBump - 0.24 * landAbsorb
      const rSwing = s * armSwing * strideSign - 0.52 * humanWallBump - 0.24 * landAbsorb
      const lElbow = (0.04 + 0.34 * jb + 0.36 * sb) * mb + Math.max(0, -lSwing) * 0.42 + 0.55 * humanWallBump + 0.28 * landAbsorb
      const rElbow = (0.04 + 0.34 * jb + 0.36 * sb) * mb + Math.max(0, -rSwing) * 0.42 + 0.55 * humanWallBump + 0.28 * landAbsorb
      const flareOut = 0.025 * breath + 0.22 * landAbsorb + 0.16 * humanWallBump + 0.12 * humanStopPlant
      setBoneLocalEuler('LeftArm', lSwing, 0, flareOut)
      setBoneLocalEuler('LeftForeArm', -lElbow, 0, 0)
      setBoneLocalEuler('LeftHand', 0.06 * humanWallBump, 0, 0)

      setBoneLocalEuler('RightArm', rSwing, 0, -flareOut)
      setBoneLocalEuler('RightForeArm', -rElbow, 0, 0)
      setBoneLocalEuler('RightHand', 0.06 * humanWallBump, 0, 0)

      // Head anticipates turns naturally & stays level during locomotion
      const headLookTurn = T.MathUtils.clamp(humanTurnVel * 0.11, -0.35, 0.35)
      setBoneLocalEuler('Neck', -forwardLean * 0.35, headLookTurn * 0.45, -humanTurnLean * 0.35)
      setBoneLocalEuler('Head', -forwardLean * 0.35 + 0.02 * Math.sin(time * 0.9), headLookTurn * 0.55 + 0.05 * Math.sin(time * 0.65) * (1 - mb), -humanTurnLean * 0.25)
    } else {
      const wave = Math.sin(time * 6.5) * 0.10
      setBoneLocalEuler('LeftArm', -0.28 + wave, 0, -0.42)
      setBoneLocalEuler('LeftForeArm', -0.34, 0, 0)
      setBoneLocalEuler('RightArm', -0.28 - wave, 0, 0.42)
      setBoneLocalEuler('RightForeArm', -0.34, 0, 0)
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

  function suitUpComponent(key, opts = {}) {
    const rig = activeRig || ensureAssemblyRig(currentSuitSlot)
    if (!rig?.controller) return null
    activeRig = rig
    return rig.controller.playComponent(key, opts)
  }

  return {
    toggleArmor,
    checkArcReactorHit,
    setSelectedSuit,
    forceArmored,
    suitUpComponent,
    getAssemblyRig: (slot = currentSuitSlot) => ensureAssemblyRig(slot),
    update,
    get state() { return state },
    get humanState() { return humanState },
    get armored() { return state === 'armored' },
    get animating() { return state === 'equipping' || state === 'removing' },
    get wristCameraWeight() { return wristCamWeight },
    get selectedSuit() { return currentSuitSlot }
  }
}
