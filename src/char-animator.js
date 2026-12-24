import * as T from 'three'
import { getStormbreakerTemplate } from './mark85.js'
import { getMjolnirTemplate, getCapShieldTemplate } from './age-of-ultron/assets.js'

const { sin, cos, abs, min, max, PI } = Math
const clamp = (x, a, b) => max(a, min(x, b))
const _e = new T.Euler()
const _q = new T.Quaternion()
const _targetQ = new T.Quaternion()

// Real 3D Mjolnir from user's supplied mjolnir.zip (fallback only if GLB not loaded yet)
export function buildMjolnirMesh() {
  const g = new T.Group(); g.name = 'Mjolnir'
  const tpl = getMjolnirTemplate?.()
  if (tpl) {
    const m = tpl.clone(true)
    m.scale.setScalar(1.0)
    // Center palm grip squarely around leather handle (matching Cap reference photos: Uru head upright above fist!)
    m.position.set(0, -0.18, 0)
    g.add(m)
    return g
  }
  const uru = new T.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.9, roughness: 0.22 })
  const grip = new T.MeshStandardMaterial({ color: 0x5c3b22, metalness: 0.15, roughness: 0.85 })
  const handle = new T.Mesh(new T.CylinderGeometry(0.025, 0.028, 0.38, 8), grip)
  handle.position.y = 0.16; g.add(handle)
  const head = new T.Mesh(new T.BoxGeometry(0.18, 0.17, 0.30), uru)
  head.position.y = 0.42; g.add(head)
  return g
}

export function buildStormbreakerMesh() {
  const g = new T.Group(); g.name = 'StormbreakerHand'
  const tpl = getStormbreakerTemplate?.()
  if (tpl) {
    const axe = tpl.clone(true)
    axe.scale.setScalar(0.76)
    axe.position.set(0, 0.28, 0)
    g.add(axe)
    return g
  }
  const uru = new T.MeshStandardMaterial({ color: 0xa2b0c2, metalness: 0.92, roughness: 0.2 })
  const wood = new T.MeshStandardMaterial({ color: 0x5a3e28, metalness: 0.1, roughness: 0.9 })
  const haft = new T.Mesh(new T.CylinderGeometry(0.028, 0.035, 0.95, 8), wood)
  haft.position.y = 0.38; g.add(haft)
  const head = new T.Mesh(new T.BoxGeometry(0.14, 0.34, 0.42), uru)
  head.position.y = 0.80; g.add(head)
  return g
}

// Real 3D Captain America Shield from user's newly supplied captain-america-shield.zip!
export function buildCapShieldMesh() {
  const g = new T.Group(); g.name = 'VibraniumShield'
  const tpl = getCapShieldTemplate?.()
  if (tpl) {
    const m = tpl.clone(true)
    // Compact realistic proportions (~0.61m diameter, matching both Captain America reference images!)
    m.scale.setScalar(0.80)
    m.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false } })
    g.add(m)
    return g
  }
  const red = new T.MeshStandardMaterial({ color: 0xb81822, metalness: 0.82, roughness: 0.24 })
  const silver = new T.MeshStandardMaterial({ color: 0xdce4ee, metalness: 0.92, roughness: 0.18 })
  const blue = new T.MeshStandardMaterial({ color: 0x16449c, metalness: 0.82, roughness: 0.24 })
  const outer = new T.Mesh(new T.CylinderGeometry(0.38, 0.38, 0.045, 22), red)
  outer.rotation.x = PI / 2; g.add(outer)
  const mid = new T.Mesh(new T.CylinderGeometry(0.28, 0.28, 0.052, 22), silver)
  mid.rotation.x = PI / 2; g.add(mid)
  const inner = new T.Mesh(new T.CylinderGeometry(0.18, 0.18, 0.06, 20), blue)
  inner.rotation.x = PI / 2; g.add(inner)
  const star = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.066, 5), silver)
  star.rotation.x = PI / 2; g.add(star)
  return g
}

export function buildWidowPistolMesh() {
  const g = new T.Group(); g.name = 'WidowPistol'
  const gun = new T.MeshStandardMaterial({ color: 0x22262e, metalness: 0.85, roughness: 0.3 })
  const glow = new T.MeshBasicMaterial({ color: 0x4ae8ff, toneMapped: false })
  const slide = new T.Mesh(new T.BoxGeometry(0.05, 0.068, 0.28), gun)
  slide.position.set(0, 0.04, 0.12); g.add(slide)
  const grip = new T.Mesh(new T.BoxGeometry(0.045, 0.13, 0.07), gun)
  grip.position.set(0, -0.04, 0); grip.rotation.x = 0.25; g.add(grip)
  const muzzle = new T.Group(); muzzle.name = 'Muzzle'; muzzle.position.set(0, 0.05, 0.28); g.add(muzzle)
  const sight = new T.Mesh(new T.BoxGeometry(0.022, 0.018, 0.055), glow)
  sight.position.set(0, 0.085, 0.20); g.add(sight)
  g.userData.muzzle = muzzle
  return g
}

export function buildHawkeyeBowMesh() {
  const g = new T.Group(); g.name = 'HawkeyeBow'
  const bowM = new T.MeshStandardMaterial({ color: 0x2b2434, metalness: 0.72, roughness: 0.32 })
  const strM = new T.MeshBasicMaterial({ color: 0xd4c2ff })
  const tipM = new T.MeshBasicMaterial({ color: 0xff8c38, toneMapped: false })
  const arc = new T.Mesh(new T.TorusGeometry(0.56, 0.022, 8, 22, PI * 0.88), bowM)
  arc.rotation.y = PI / 2; arc.rotation.z = -PI * 0.44; g.add(arc)
  const string = new T.Mesh(new T.CylinderGeometry(0.005, 0.005, 1.02, 6), strM)
  string.position.set(0, 0, -0.13); g.add(string)
  const arrow = new T.Group(); arrow.name = 'NockedArrow'
  const shaft = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.86, 6).rotateX(PI / 2), bowM)
  shaft.position.z = 0.28; arrow.add(shaft)
  const tip = new T.Mesh(new T.ConeGeometry(0.028, 0.11, 6).rotateX(PI / 2), tipM)
  tip.position.z = 0.74; arrow.add(tip)
  g.add(arrow)
  g.userData.arrow = arrow
  g.userData.string = string
  return g
}

export function buildHawkeyeQuiverMesh() {
  const g = new T.Group(); g.name = 'HawkeyeQuiver'
  const bodyM = new T.MeshStandardMaterial({ color: 0x241d2e, metalness: 0.45, roughness: 0.55 })
  const trimM = new T.MeshStandardMaterial({ color: 0x8d7ea8, metalness: 0.78, roughness: 0.3 })
  const shaftM = new T.MeshStandardMaterial({ color: 0x2b2434, metalness: 0.72, roughness: 0.32 })
  const fletchM = new T.MeshBasicMaterial({ color: 0xc87aff, toneMapped: false })
  const tube = new T.Mesh(new T.CylinderGeometry(0.075, 0.055, 0.62, 10), bodyM)
  g.add(tube)
  const rim = new T.Mesh(new T.CylinderGeometry(0.084, 0.084, 0.05, 10), trimM)
  rim.position.y = 0.29; g.add(rim)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2
    const r = i === 0 ? 0 : 0.036
    const sh = new T.Mesh(new T.CylinderGeometry(0.008, 0.008, 0.26, 5), shaftM)
    sh.position.set(cos(a) * r, 0.38, sin(a) * r); g.add(sh)
    const fl = new T.Mesh(new T.ConeGeometry(0.022, 0.075, 4), fletchM)
    fl.position.set(cos(a) * r, 0.50, sin(a) * r); g.add(fl)
  }
  return g
}

export function buildLokiScepterMesh() {
  const g = new T.Group(); g.name = 'LokiScepter'
  const gold = new T.MeshStandardMaterial({ color: 0xd8b24c, metalness: 0.9, roughness: 0.24 })
  const gem = new T.MeshBasicMaterial({ color: 0x35ff88, toneMapped: false })
  const shaft = new T.Mesh(new T.CylinderGeometry(0.03, 0.035, 1.65, 8), gold)
  shaft.position.y = 0.65; g.add(shaft)
  const blade = new T.Mesh(new T.BoxGeometry(0.14, 0.42, 0.06), gold)
  blade.position.y = 1.55; g.add(blade)
  const stone = new T.Mesh(new T.OctahedronGeometry(0.11, 0), gem)
  stone.position.y = 1.48; g.add(stone)
  return g
}

// Unified 18-Bone Mixamo Skeletal & Hand-Weapon Character Animator!
// - When `modelScene` has Mixamo bones (Thor, Cap, Hulk, Widow, Hawkeye), drives REAL arm/leg/knee/elbow/hip/spine
//   rotations AND attaches every weapon directly inside the actual LeftHand / RightHand bone!
// - When `modelScene` has no limb bones (Loki, Doctor Doom), drives smooth procedural body + weapon animation!
export function createCharacterAnimator(rootGroup, modelScene, opts = {}) {
  const role = opts.role || 'generic'
  const forwardSign = opts.forwardSign ?? 1
  const height = opts.height || (role === 'hulk' ? 2.55 : role === 'doom' ? 4.2 : role === 'loki' ? 4.1 : 1.92)
  const scaleRef = height / 1.9

  // Collect Mixamo bones if present on modelScene
  const bones = {}, rest = {}
  if (modelScene) {
    modelScene.traverse(o => {
      if (!o.isBone) return
      const short = o.name.replace(/^mixamorig:?/, '')
      if (!bones[short]) {
        bones[short] = o
        rest[short] = o.quaternion.clone()
      }
    })
  }
  const hasRig = !!(bones.Hips && bones.LeftArm && bones.RightArm && bones.LeftUpLeg && bones.RightUpLeg)

  // Character-specific rest-pose arm relaxation (measured directly from each GLB's actual arm angle!):
  // Prevents Thor (-67°), Cap (re-centered), & Hawkeye (-74°) arms from over-rotating into their legs/thighs!
  const ARM_RELAX = { thor: 0.04, cap: 0.06, hulk: 0.14, widow: 0.12, hawkeye: 0.02, loki: 0.34 }
  const armRelaxZ = ARM_RELAX[role] ?? 0.20

  // Weapon mounts: parent directly to REAL geometry-fitted LeftHand / RightHand bones!
  const rightMount = new T.Group(); rightMount.name = 'RightWeaponMount'
  const leftMount = new T.Group(); leftMount.name = 'LeftWeaponMount'
  const rBase = new T.Vector3(0.42 * scaleRef * forwardSign, 1.12 * scaleRef, 0.24 * scaleRef * forwardSign)
  const lBase = new T.Vector3(-0.42 * scaleRef * forwardSign, 1.12 * scaleRef, 0.24 * scaleRef * forwardSign)

  if (hasRig) {
    bones.RightHand.add(rightMount)
    bones.LeftHand.add(leftMount)
    // Lock weapon mount pivots directly at exact RightHand / LeftHand bone origin (0,0,0) so Mjolnir/weapons NEVER drift!
    rightMount.position.set(0, 0, 0)
    rightMount.rotation.set(0, 0, -armRelaxZ)
    leftMount.position.set(0, 0, 0)
    leftMount.rotation.set(0, 0, armRelaxZ)
  } else {
    rightMount.position.copy(rBase)
    leftMount.position.copy(lBase)
    if (forwardSign < 0) { rightMount.rotation.y = PI; leftMount.rotation.y = PI }
    rootGroup.add(rightMount, leftMount)
  }

  const weapons = {}
  if (role === 'thor') {
    weapons.stormbreaker = buildStormbreakerMesh()
    weapons.mjolnir = buildMjolnirMesh()
    // Right hand firmly grips Stormbreaker handle (axe head forward/up); Left hand firmly grips real Mjolnir!
    weapons.stormbreaker.position.set(0, -0.06, 0.04)
    weapons.stormbreaker.rotation.set(PI * 0.26, 0, 0)
    weapons.mjolnir.position.set(0, 0, 0.02)
    weapons.mjolnir.rotation.set(PI * 0.42, 0, 0)
    rightMount.add(weapons.stormbreaker)
    leftMount.add(weapons.mjolnir)
  } else if (role === 'cap') {
    weapons.mjolnir = buildMjolnirMesh()
    weapons.shield = buildCapShieldMesh()
    // Match both Captain America reference photos: Mjolnir upright in right fist (Uru head clearly above hand!), compact shield strapped flush on outer left forearm!
    weapons.mjolnir.position.set(0, 0, 0.02)
    weapons.mjolnir.rotation.set(PI * 0.12, 0, 0)
    rightMount.add(weapons.mjolnir)
    if (hasRig && bones.LeftForeArm) {
      bones.LeftForeArm.add(weapons.shield)
      weapons.shield.position.set(0.10, -0.05, 0.04)
      weapons.shield.rotation.set(0, PI * 0.50, -armRelaxZ)
    } else {
      leftMount.add(weapons.shield)
      weapons.shield.position.set(-0.08 * scaleRef, 0.04 * scaleRef, 0.16 * scaleRef)
    }
  } else if (role === 'widow') {
    weapons.gunR = buildWidowPistolMesh()
    weapons.gunL = buildWidowPistolMesh()
    weapons.gunR.position.set(0.02, -0.02, 0.03)
    weapons.gunL.position.set(-0.02, -0.02, 0.03)
    rightMount.add(weapons.gunR)
    leftMount.add(weapons.gunL)
  } else if (role === 'hawkeye') {
    weapons.bow = buildHawkeyeBowMesh()
    leftMount.add(weapons.bow)
    weapons.bow.position.set(0.08, 0.04, 0.02)
    weapons.quiver = buildHawkeyeQuiverMesh()
    weapons.quiver.scale.setScalar(0.66)
    if (hasRig && bones.Spine1) {
      bones.Spine1.add(weapons.quiver)
      weapons.quiver.position.set(0.05, 0.02, -0.15)
      weapons.quiver.rotation.set(0.12, 0, -0.35)
    } else {
      weapons.quiver.position.set(0.05 * scaleRef, 1.24 * scaleRef, -0.18 * scaleRef * forwardSign)
      weapons.quiver.rotation.set(0.12, 0, -0.35)
      rootGroup.add(weapons.quiver)
    }
  } else if (role === 'loki') {
    weapons.scepter = buildLokiScepterMesh()
    weapons.scepter.position.set(0, -0.10, 0.04)
    weapons.scepter.rotation.set(PI * 0.16, 0, 0)
    rightMount.add(weapons.scepter)
  }

  const baseModelY = modelScene ? modelScene.position.y : 0
  const baseModelRotY = modelScene ? modelScene.rotation.y : 0
  const baseScale = modelScene ? modelScene.scale.clone() : new T.Vector3(1, 1, 1)

  let time = 0
  let stridePhase = Math.random() * 6.28
  let action = null
  let hurtT = 0
  let knockT = 0
  let dieT = 0
  let prevYaw = 0
  let poseInitialized = false

  function setBoneEuler(name, rx, ry, rz, alpha = 1) {
    const b = bones[name], r0 = rest[name]
    if (!b || !r0) return
    _q.setFromEuler(_e.set(rx, ry, rz, 'XYZ'))
    _targetQ.copy(r0).multiply(_q)
    if (alpha >= 0.999) b.quaternion.copy(_targetQ)
    else b.quaternion.slerp(_targetQ, alpha)
  }

  function trigger(type, dur = 0.48, hand = 'both') {
    action = { type, t: 0, dur, hand }
  }
  function hit(knockback = false) {
    hurtT = 0.24
    if (knockback) knockT = 0.38
  }
  function setWeaponVisible(key, vis) {
    if (weapons[key]) weapons[key].visible = vis
  }
  function getMuzzleWorld(hand = 'right', out = new T.Vector3()) {
    const w = hand === 'left' ? (weapons.gunL || weapons.bow || leftMount) : (weapons.gunR || weapons.scepter || rightMount)
    const m = w?.userData?.muzzle || w
    m.updateMatrixWorld(true)
    return m.getWorldPosition(out)
  }

  function update(dt, state = {}) {
    time += dt
    const alive = state.alive !== false
    const speed = state.speed || 0
    const flying = !!state.flying
    const airborne = !!state.airborne
    const yaw = state.yaw ?? prevYaw
    const yawVel = clamp((yaw - prevYaw) / max(0.008, dt), -6, 6)
    prevYaw = yaw

    if (hurtT > 0) hurtT = max(0, hurtT - dt)
    if (knockT > 0) knockT = max(0, knockT - dt)

    if (!alive) {
      dieT = min(1, dieT + dt * 2.2)
      const f = dieT * dieT
      if (modelScene) {
        modelScene.rotation.x = -1.42 * f * forwardSign
        modelScene.position.y = baseModelY + 0.14 * f
      }
      rightMount.visible = false
      leftMount.visible = false
      return
    }
    dieT = 0
    rightMount.visible = true
    leftMount.visible = true

    let stepPulse = false
    const sprintK = state.sprint || 0
    if (speed > 0.25 && !flying && !airborne) {
      const prevSin = sin(stridePhase)
      stridePhase += dt * ((role === 'hulk' ? 4.4 : 5.6) + speed * (0.85 + sprintK * 0.25))
      if ((prevSin < 0 && sin(stridePhase) >= 0) || (prevSin > 0 && sin(stridePhase) <= 0)) {
        stepPulse = true
      }
    }

    // ==================== REAL 18-BONE MIXAMO SKELETAL ANIMATION ====================
    if (hasRig) {
      // Base bone angles (remember model faces +Z: +X = Left, -X = Right; rotating Arm around Z relaxes A-pose downward!)
      // LeftArm (+X): negative Z rotation lowers arm to side! RightArm (-X): positive Z rotation lowers arm to side!
      let hipsRx = 0, hipsRy = 0, hipsRz = clamp(-yawVel * 0.05, -0.2, 0.2)
      let spineRx = 0, spineRy = 0
      let lArmX = 0.04, lArmY = 0, lArmZ = -armRelaxZ, lForeX = -0.18
      let rArmX = 0.04, rArmY = 0, rArmZ =  armRelaxZ, rForeX = -0.18
      let lUpX = 0, lLegX = 0, rUpX = 0, rLegX = 0
      let posY = baseModelY

      if (flying) {
        // Superhero horizontal flight pose (Mjolnir-propelled forward arm for Thor & Cap!)
        const fLean = clamp(speed * 0.025, 0.28, 1.12)
        hipsRx = fLean
        hipsRz = clamp(-yawVel * 0.14, -0.45, 0.45)
        posY += sin(time * 3.4) * 0.12
        if (role === 'cap') {
          // Captain America Mjolnir Flight: Right Arm thrust forward gripping Mjolnir, Left Arm holding Shield tight!
          rArmX = -2.35; rArmZ = 0.08; rForeX = -0.10
          lArmX = 0.25; lArmZ = -armRelaxZ * 0.8; lForeX = -0.55
        } else if (role === 'thor') {
          // Thor Mjolnir Flight: Left Arm thrust forward with Mjolnir, Right Arm swept with Stormbreaker!
          lArmX = -2.35; lArmZ = -0.08; lForeX = -0.10
          rArmX = 0.32; rArmZ = armRelaxZ * 0.8; rForeX = -0.18
        } else {
          lArmX = 0.35; lArmZ = -armRelaxZ * 0.8; lForeX = -0.15
          rArmX = 0.35; rArmZ =  armRelaxZ * 0.8; rForeX = -0.15
        }
        lUpX = 0.10; lLegX = 0.12; rUpX = 0.16; rLegX = 0.18
      } else if (airborne) {
        // High Super-Jump / Falling pose
        const vy = state.vy || 0
        hipsRx = vy > 0 ? -0.12 : 0.18
        lArmX = -1.25; lArmZ = -armRelaxZ * 0.5; lForeX = -0.45
        rArmX = -1.25; rArmZ =  armRelaxZ * 0.5; rForeX = -0.45
        lUpX = -0.55; lLegX = 0.85; rUpX = -0.22; rLegX = 0.45
      } else if (speed > 0.25) {
        // Full athletic Walk (W) / Sprint (Shift+W) skeletal cycle synced to actual capsule velocity!
        const runK = clamp(speed / 9 + sprintK * 0.45, 0.35, 1.55)
        const s = sin(stridePhase)
        const c = cos(stridePhase)
        const weightMul = role === 'hulk' ? 1.35 : 1.0
        posY += abs(s) * 0.09 * scaleRef * min(1.25, runK) * weightMul
        hipsRx = clamp(speed * 0.02 + sprintK * 0.16, 0.04, 0.32)
        hipsRy = s * 0.11 * runK
        spineRy = -s * 0.15 * runK
        // Legs: opposite-phase thigh swing + knee bend on swing-forward!
        lUpX = -s * 0.70 * runK
        rUpX =  s * 0.70 * runK
        lLegX = max(0, -c * 0.88 * runK) + 0.10
        rLegX = max(0,  c * 0.88 * runK) + 0.10
        // Arms: natural opposite swing to legs + bent elbows!
        lArmX =  s * 0.60 * runK
        rArmX = -s * 0.60 * runK
        lForeX = -0.28 - max(0, -s * 0.48 * runK) - sprintK * 0.35
        rForeX = -0.28 - max(0,  s * 0.48 * runK) - sprintK * 0.35
      } else {
        // Natural standing idle breathing (arms relaxed at character's calibrated stance!)
        const br = sin(time * 2.4)
        spineRx = br * 0.028
        lArmZ = -armRelaxZ + br * 0.02
        rArmZ =  armRelaxZ - br * 0.02
        lForeX = -0.22; rForeX = -0.22
      }

      // Apply Combat Action Overrides directly to the Mixamo Skeleton!
      if (action) {
        action.t += dt
        const p = clamp(action.t / max(0.05, action.dur), 0, 1)
        const t = action.type

        if (t === 'clap') {
          // Hulk Thunder Clap: sweep both arms wide out (0..0.42), then CLAP together forcefully in front (0.42..0.75)!
          if (p < 0.42) {
            const k = p / 0.42
            spineRx = -0.22 * k
            lArmX = -1.25 * k; lArmZ = -0.52 + 0.95 * k; lForeX = -0.2
            rArmX = -1.25 * k; rArmZ =  0.52 - 0.95 * k; rForeX = -0.2
          } else {
            const k = min(1, (p - 0.42) / 0.25)
            const rec = p > 0.72 ? (p - 0.72) / 0.28 : 0
            const cl = k * (1 - rec)
            spineRx = 0.28 * cl
            lArmX = -1.35 * cl; lArmY = -0.82 * cl; lArmZ = -0.15; lForeX = -0.35 * cl
            rArmX = -1.35 * cl; rArmY =  0.82 * cl; rArmZ =  0.15; rForeX = -0.35 * cl
          }
        } else if (t === 'smash' || t === 'dual_slam' || t === 'jump_slam') {
          // Overhead two-handed / hammer slam!
          if (p < 0.42) {
            const k = p / 0.42
            hipsRx = -0.24 * k
            lArmX = -2.45 * k; lArmZ = -0.18; lForeX = -0.45 * k
            rArmX = -2.45 * k; rArmZ =  0.18; rForeX = -0.45 * k
          } else if (p < 0.75) {
            const k = (p - 0.42) / 0.33
            hipsRx = -0.24 * (1 - k) + 0.52 * k
            lArmX = -2.45 * (1 - k) - 0.35 * k; lArmZ = -0.18; lForeX = -0.25
            rArmX = -2.45 * (1 - k) - 0.35 * k; rArmZ =  0.18; rForeX = -0.25
          } else {
            const k = 1 - (p - 0.75) / 0.25
            hipsRx = 0.52 * k
            lArmX = -0.35 * k; rArmX = -0.35 * k
          }
        } else if (t === 'melee' || t === 'punch') {
          const thr = sin(p * PI)
          if (action.hand === 'left') {
            spineRy = -0.52 * thr; lArmX = -1.45 * thr; lArmZ = -0.12; lForeX = -0.18 * thr
          } else {
            spineRy =  0.52 * thr; rArmX = -1.45 * thr; rArmZ =  0.12; rForeX = -0.18 * thr
          }
        } else if (t === 'throw') {
          const wind = p < 0.35 ? p / 0.35 : 0
          const rel = p >= 0.35 ? sin(((p - 0.35) / 0.65) * PI) : 0
          if (action.hand === 'left') {
            spineRy = 0.45 * wind - 0.65 * rel
            lArmX = -2.1 * wind - 1.35 * rel; lArmZ = -0.15; lForeX = -0.5 * wind
          } else {
            spineRy = -0.45 * wind + 0.65 * rel
            rArmX = -2.1 * wind - 1.35 * rel; rArmZ =  0.15; rForeX = -0.5 * wind
          }
        } else if (t === 'shoot' || t === 'dual_shoot') {
          // Black Widow aiming forward + recoil!
          const kick = sin(p * PI)
          const useL = t === 'dual_shoot' || action.hand === 'left'
          const useR = t === 'dual_shoot' || action.hand === 'right'
          if (useL) { lArmX = -1.48 - 0.22 * kick; lArmZ = -0.10; lForeX = -0.12 }
          if (useR) { rArmX = -1.48 - 0.22 * kick; rArmZ =  0.10; rForeX = -0.12 }
        } else if (t === 'bow') {
          // Hawkeye Left Arm extends bow forward, Right Arm draws bowstring back to cheek!
          const draw = p < 0.58 ? p / 0.58 : max(0, 1 - (p - 0.58) / 0.25)
          spineRy = -0.45
          lArmX = -1.45; lArmY = 0.25; lArmZ = -0.12; lForeX = -0.08
          rArmX = -1.25; rArmY = -0.35 * draw; rArmZ = 0.22; rForeX = -1.55 * draw
          if (weapons.bow?.userData?.arrow) {
            weapons.bow.userData.arrow.visible = p < 0.68
            weapons.bow.userData.arrow.position.z = -0.30 * draw
          }
        } else if (t === 'cast') {
          const s = sin(p * PI)
          rArmX = -1.65 * s; rArmZ = 0.14; rForeX = -0.2 * s
          if (action.hand === 'both') { lArmX = -1.65 * s; lArmZ = -0.14; lForeX = -0.2 * s }
        } else if (t === 'jump_prep') {
          // Hulk Super-Jump crouch windup before launch!
          const s = sin(p * PI)
          hipsRx = 0.34 * s
          lUpX = -0.72 * s; lLegX = 1.15 * s
          rUpX = -0.72 * s; rLegX = 1.15 * s
          lArmX = 0.65 * s; rArmX = 0.65 * s
          posY -= 0.22 * s * scaleRef
        }

        if (p >= 1) action = null
      }

      if (hurtT > 0) spineRx -= 0.24 * (hurtT / 0.24)
      if (knockT > 0) hipsRx -= 0.35 * (knockT / 0.38)

      // Smooth quaternion slerp blending between Idle / Walk / Run / Jump / Fly / Combat states!
      const blendAlpha = !poseInitialized ? 1 : clamp(1 - Math.exp(-(action ? 22 : 14) * max(0.004, dt)), 0.18, 1)
      poseInitialized = true

      setBoneEuler('Hips', hipsRx, hipsRy, hipsRz, blendAlpha)
      setBoneEuler('Spine', spineRx * 0.5, spineRy * 0.5, 0, blendAlpha)
      setBoneEuler('Spine1', spineRx * 0.5, spineRy * 0.5, 0, blendAlpha)
      setBoneEuler('Spine2', 0, spineRy * 0.3, 0, blendAlpha)
      setBoneEuler('Head', -hipsRx * 0.55, -spineRy * 0.4, 0, blendAlpha)
      setBoneEuler('LeftArm', lArmX, lArmY, lArmZ, blendAlpha)
      setBoneEuler('LeftForeArm', lForeX, 0, 0, blendAlpha)
      setBoneEuler('RightArm', rArmX, rArmY, rArmZ, blendAlpha)
      setBoneEuler('RightForeArm', rForeX, 0, 0, blendAlpha)
      setBoneEuler('LeftUpLeg', lUpX, 0, 0, blendAlpha)
      setBoneEuler('LeftLeg', lLegX, 0, 0, blendAlpha)
      setBoneEuler('RightUpLeg', rUpX, 0, 0, blendAlpha)
      setBoneEuler('RightLeg', rLegX, 0, 0, blendAlpha)

      modelScene.position.y = posY
      modelScene.rotation.set(0, baseModelRotY, 0)
      return stepPulse
    }

    // ==================== FALLBACK FOR UNRIGGED BOSSES (LOKI, DOOM) ====================
    let posY = baseModelY, posZ = 0, rotX = 0, rotY = baseModelRotY, rotZ = clamp(-yawVel * 0.055, -0.22, 0.22), scaleY = baseScale.y
    if (flying) {
      posY += sin(time * 3.4) * 0.14; rotX = clamp(speed * 0.018, 0.12, 0.5) * forwardSign
    } else if (speed > 0.25) {
      const s = sin(stridePhase)
      posY += abs(s) * 0.14 * scaleRef; rotX = 0.14 * forwardSign; rotY += s * 0.12; rotZ += cos(stridePhase) * 0.07
    } else {
      scaleY = baseScale.y * (1 + sin(time * 2.4) * 0.016)
    }
    if (action) {
      action.t += dt
      const p = clamp(action.t / max(0.05, action.dur), 0, 1)
      const surge = sin(p * PI)
      rotX += -0.18 * surge * forwardSign
      rightMount.position.set(rBase.x, rBase.y + 0.42 * surge * scaleRef, rBase.z + 0.34 * surge * scaleRef * forwardSign)
      if (p >= 1) action = null
    } else {
      rightMount.position.copy(rBase); leftMount.position.copy(lBase)
    }
    if (hurtT > 0) rotX -= 0.22 * (hurtT / 0.24) * forwardSign
    if (modelScene) {
      modelScene.position.y = posY; modelScene.position.z = posZ
      modelScene.rotation.set(rotX, rotY, rotZ); modelScene.scale.set(baseScale.x, scaleY, baseScale.z)
    }
  }

  return { update, trigger, hit, setWeaponVisible, getMuzzleWorld, weapons, rightMount, leftMount, bones, hasRig }
}
