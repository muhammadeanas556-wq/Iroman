import * as T from 'three'
import { getStormbreakerTemplate } from './mark85.js'

const { sin, cos, abs, min, max, PI } = Math
const clamp = (x, a, b) => max(a, min(x, b))

// Build detailed, properly scaled, hand-attached superhero weapon meshes (zero floating or sideways offset).
export function buildMjolnirMesh() {
  const g = new T.Group(); g.name = 'Mjolnir'
  const uru = new T.MeshStandardMaterial({ color: 0x9aa4b2, metalness: 0.9, roughness: 0.22, emissive: 0x2688cc, emissiveIntensity: 0.35 })
  const grip = new T.MeshStandardMaterial({ color: 0x5c3b22, metalness: 0.15, roughness: 0.85 })
  const rune = new T.MeshBasicMaterial({ color: 0x6ef0ff, toneMapped: false })
  const handle = new T.Mesh(new T.CylinderGeometry(0.028, 0.032, 0.42, 8), grip)
  handle.position.y = 0.18; g.add(handle)
  const head = new T.Mesh(new T.BoxGeometry(0.19, 0.18, 0.32), uru)
  head.position.y = 0.44; g.add(head)
  const band = new T.Mesh(new T.BoxGeometry(0.20, 0.04, 0.33), rune)
  band.position.y = 0.44; g.add(band)
  return g
}

export function buildStormbreakerMesh() {
  const g = new T.Group(); g.name = 'StormbreakerHand'
  const tpl = getStormbreakerTemplate?.()
  if (tpl) {
    const axe = tpl.clone(true)
    axe.scale.setScalar(0.82)
    axe.position.set(0, 0.32, 0)
    g.add(axe)
    return g
  }
  const uru = new T.MeshStandardMaterial({ color: 0xa2b0c2, metalness: 0.92, roughness: 0.2, emissive: 0x38b6ff, emissiveIntensity: 0.45 })
  const wood = new T.MeshStandardMaterial({ color: 0x5a3e28, metalness: 0.1, roughness: 0.9 })
  const edge = new T.MeshBasicMaterial({ color: 0x7ef6ff, toneMapped: false })
  const haft = new T.Mesh(new T.CylinderGeometry(0.03, 0.038, 1.05, 8), wood)
  haft.position.y = 0.42; g.add(haft)
  const head = new T.Mesh(new T.BoxGeometry(0.14, 0.36, 0.44), uru)
  head.position.y = 0.86; g.add(head)
  const blade = new T.Mesh(new T.BoxGeometry(0.04, 0.42, 0.18), edge)
  blade.position.set(0, 0.86, 0.24); g.add(blade)
  return g
}

export function buildCapShieldMesh() {
  const g = new T.Group(); g.name = 'VibraniumShield'
  const red = new T.MeshStandardMaterial({ color: 0xb81822, metalness: 0.82, roughness: 0.24 })
  const silver = new T.MeshStandardMaterial({ color: 0xdce4ee, metalness: 0.92, roughness: 0.18 })
  const blue = new T.MeshStandardMaterial({ color: 0x16449c, metalness: 0.82, roughness: 0.24 })
  const outer = new T.Mesh(new T.CylinderGeometry(0.42, 0.42, 0.05, 22), red)
  outer.rotation.x = PI / 2; g.add(outer)
  const mid = new T.Mesh(new T.CylinderGeometry(0.31, 0.31, 0.058, 22), silver)
  mid.rotation.x = PI / 2; g.add(mid)
  const inner = new T.Mesh(new T.CylinderGeometry(0.20, 0.20, 0.066, 20), blue)
  inner.rotation.x = PI / 2; g.add(inner)
  const star = new T.Mesh(new T.CylinderGeometry(0.09, 0.09, 0.072, 5), silver)
  star.rotation.x = PI / 2; g.add(star)
  return g
}

export function buildWidowPistolMesh() {
  const g = new T.Group(); g.name = 'WidowPistol'
  const gun = new T.MeshStandardMaterial({ color: 0x22262e, metalness: 0.85, roughness: 0.3 })
  const glow = new T.MeshBasicMaterial({ color: 0x4ae8ff, toneMapped: false })
  const slide = new T.Mesh(new T.BoxGeometry(0.055, 0.075, 0.30), gun)
  slide.position.set(0, 0.05, 0.12); g.add(slide)
  const grip = new T.Mesh(new T.BoxGeometry(0.05, 0.14, 0.075), gun)
  grip.position.set(0, -0.04, 0.0); grip.rotation.x = 0.25; g.add(grip)
  const muzzle = new T.Group(); muzzle.name = 'Muzzle'; muzzle.position.set(0, 0.06, 0.30); g.add(muzzle)
  const sight = new T.Mesh(new T.BoxGeometry(0.025, 0.02, 0.06), glow)
  sight.position.set(0, 0.095, 0.22); g.add(sight)
  g.userData.muzzle = muzzle
  return g
}

export function buildHawkeyeBowMesh() {
  const g = new T.Group(); g.name = 'HawkeyeBow'
  const bowM = new T.MeshStandardMaterial({ color: 0x2b2434, metalness: 0.72, roughness: 0.32 })
  const strM = new T.MeshBasicMaterial({ color: 0xd4c2ff })
  const tipM = new T.MeshBasicMaterial({ color: 0xff8c38, toneMapped: false })
  const arc = new T.Mesh(new T.TorusGeometry(0.62, 0.025, 8, 22, PI * 0.88), bowM)
  arc.rotation.y = PI / 2; arc.rotation.z = -PI * 0.44; g.add(arc)
  const string = new T.Mesh(new T.CylinderGeometry(0.006, 0.006, 1.12, 6), strM)
  string.position.set(0, 0, -0.14); g.add(string)
  const arrow = new T.Group(); arrow.name = 'NockedArrow'
  const shaft = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.92, 6).rotateX(PI / 2), bowM)
  shaft.position.z = 0.32; arrow.add(shaft)
  const tip = new T.Mesh(new T.ConeGeometry(0.032, 0.12, 6).rotateX(PI / 2), tipM)
  tip.position.z = 0.80; arrow.add(tip)
  g.add(arrow)
  g.userData.arrow = arrow
  g.userData.string = string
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

// Unified Procedural Character Animator & Articulated Weapon Rig:
// Works for BOTH player-controlled Avengers, AI Avengers, Loki, Doctor Doom, and static monsters!
// Drives dynamic full-body locomotion (idle breathing, walk/run stride + torso twist + banking,
// jump/fall/fly poses, melee/smash/throw/shoot/bow attacks, hit stagger, knockback, and death collapse)
// PLUS articulated left/right hand weapon mounts that swing, aim, recoil, draw, and hide when thrown!
export function createCharacterAnimator(rootGroup, modelScene, opts = {}) {
  const role = opts.role || 'generic' // 'thor'|'cap'|'hulk'|'widow'|'hawkeye'|'loki'|'doom'|'monster'
  const forwardSign = opts.forwardSign ?? 1 // +1 for AI/NPCs (+Z forward), -1 for player hero (-Z forward)
  const height = opts.height || (role === 'hulk' ? 2.55 : role === 'doom' ? 4.2 : role === 'loki' ? 3.6 : 1.9)
  const scaleRef = height / 1.9

  // Create articulated hand/weapon mounts anchored at anatomically accurate shoulder/hand offsets
  const rightMount = new T.Group(); rightMount.name = 'RightWeaponMount'
  const leftMount = new T.Group(); leftMount.name = 'LeftWeaponMount'
  const rBase = new T.Vector3(0.42 * scaleRef * forwardSign, 1.12 * scaleRef, 0.24 * scaleRef * forwardSign)
  const lBase = new T.Vector3(-0.42 * scaleRef * forwardSign, 1.12 * scaleRef, 0.24 * scaleRef * forwardSign)
  rightMount.position.copy(rBase)
  leftMount.position.copy(lBase)
  if (forwardSign < 0) {
    rightMount.rotation.y = PI
    leftMount.rotation.y = PI
  }
  rootGroup.add(rightMount, leftMount)

  const weapons = {}
  if (role === 'thor') {
    weapons.stormbreaker = buildStormbreakerMesh()
    weapons.mjolnir = buildMjolnirMesh()
    rightMount.add(weapons.stormbreaker)
    leftMount.add(weapons.mjolnir)
  } else if (role === 'cap') {
    weapons.mjolnir = buildMjolnirMesh()
    weapons.shield = buildCapShieldMesh()
    rightMount.add(weapons.mjolnir)
    leftMount.add(weapons.shield)
    weapons.shield.position.set(-0.08 * scaleRef, 0.04 * scaleRef, 0.16 * scaleRef)
    weapons.shield.rotation.y = 0.45
  } else if (role === 'widow') {
    weapons.gunR = buildWidowPistolMesh()
    weapons.gunL = buildWidowPistolMesh()
    rightMount.add(weapons.gunR)
    leftMount.add(weapons.gunL)
    rBase.set(0.30 * scaleRef * forwardSign, 1.18 * scaleRef, 0.34 * scaleRef * forwardSign)
    lBase.set(-0.30 * scaleRef * forwardSign, 1.18 * scaleRef, 0.34 * scaleRef * forwardSign)
    rightMount.position.copy(rBase)
    leftMount.position.copy(lBase)
  } else if (role === 'hawkeye') {
    weapons.bow = buildHawkeyeBowMesh()
    leftMount.add(weapons.bow)
    lBase.set(-0.22 * scaleRef * forwardSign, 1.24 * scaleRef, 0.42 * scaleRef * forwardSign)
    leftMount.position.copy(lBase)
  } else if (role === 'loki') {
    weapons.scepter = buildLokiScepterMesh()
    rightMount.add(weapons.scepter)
  }

  const baseModelY = modelScene ? modelScene.position.y : 0
  const baseModelRotY = modelScene ? modelScene.rotation.y : 0
  const baseScale = modelScene ? modelScene.scale.clone() : new T.Vector3(1, 1, 1)

  let time = 0
  let stridePhase = Math.random() * 6.28
  let action = null // { type, t, dur, hand }
  let hurtT = 0
  let knockT = 0
  let dieT = 0
  let prevYaw = 0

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

    // Death collapse animation
    if (!alive) {
      dieT = min(1, dieT + dt * 2.2)
      const f = dieT * dieT
      if (modelScene) {
        modelScene.rotation.x = -1.42 * f * forwardSign
        modelScene.position.y = baseModelY + 0.14 * f
        modelScene.rotation.z = 0.18 * f
      }
      rightMount.visible = false
      leftMount.visible = false
      return
    }
    dieT = 0
    rightMount.visible = true
    leftMount.visible = true

    // Locomotion base transforms
    let posY = baseModelY
    let posZ = 0
    let rotX = 0
    let rotY = baseModelRotY
    let rotZ = clamp(-yawVel * 0.055, -0.22, 0.22)
    let scaleY = baseScale.y

    if (flying) {
      posY += sin(time * 3.4) * 0.14
      rotX = clamp(speed * 0.018, 0.12, 0.62) * forwardSign
      rotZ += clamp(-yawVel * 0.12, -0.38, 0.38)
    } else if (airborne) {
      // Dynamic jump / fall pose
      const vy = state.vy || 0
      rotX = (vy > 0 ? -0.18 : 0.24) * forwardSign
      scaleY = baseScale.y * (vy > 0 ? 1.05 : 0.96)
    } else if (speed > 0.25) {
      const runFactor = clamp(speed / 9, 0.3, 1.6)
      stridePhase += dt * (5.2 + speed * 0.95)
      const s = sin(stridePhase)
      const bounce = abs(s) * 0.14 * scaleRef * min(1.3, runFactor)
      posY += bounce
      rotX = clamp(speed * 0.025, 0.04, 0.26) * forwardSign
      rotY += s * 0.11 * min(1.2, runFactor)
      rotZ += cos(stridePhase) * 0.075 * min(1.2, runFactor)
    } else {
      // Natural idle breathing & alert stance
      const breath = sin(time * 2.4)
      scaleY = baseScale.y * (1 + breath * 0.016)
      rotZ += sin(time * 1.1) * 0.022
    }

    // Default weapon mount positions (athletic bob + stride swing)
    const swing = speed > 0.25 && !flying ? sin(stridePhase) * 0.24 : sin(time * 2.4) * 0.03
    rightMount.position.copy(rBase)
    leftMount.position.copy(lBase)
    rightMount.rotation.set(swing, forwardSign < 0 ? PI : 0, 0)
    leftMount.rotation.set(-swing, forwardSign < 0 ? PI : 0, 0)

    // Combat Action Animations (melee, heavy smash, dual slam, throw, shoot, bow draw, cast)
    if (action) {
      action.t += dt
      const p = clamp(action.t / max(0.05, action.dur), 0, 1)
      const t = action.type

      if (t === 'smash' || t === 'dual_slam') {
        // Phase 1 (0..0.42): crouch + raise both arms/weapons overhead -> Phase 2 (0.42..0.72): explosive downward slam -> Phase 3: recover
        if (p < 0.42) {
          const k = p / 0.42
          rotX += -0.34 * k * forwardSign
          posY -= 0.12 * k * scaleRef
          rightMount.position.y = rBase.y + 0.72 * k * scaleRef
          leftMount.position.y = lBase.y + 0.72 * k * scaleRef
          rightMount.rotation.x = -1.65 * k
          leftMount.rotation.x = -1.65 * k
        } else if (p < 0.74) {
          const k = (p - 0.42) / 0.32
          rotX += (0.58 * k - 0.22 * (1 - k)) * forwardSign
          posZ += 0.42 * k * scaleRef * forwardSign
          rightMount.position.y = rBase.y + (0.72 * (1 - k) - 0.35 * k) * scaleRef
          leftMount.position.y = lBase.y + (0.72 * (1 - k) - 0.35 * k) * scaleRef
          rightMount.position.z = rBase.z + 0.45 * k * scaleRef * forwardSign
          leftMount.position.z = lBase.z + 0.45 * k * scaleRef * forwardSign
          rightMount.rotation.x = -1.65 * (1 - k) + 1.45 * k
          leftMount.rotation.x = -1.65 * (1 - k) + 1.45 * k
        } else {
          const k = (p - 0.74) / 0.26
          rotX += 0.36 * (1 - k) * forwardSign
          rightMount.rotation.x = 1.45 * (1 - k)
          leftMount.rotation.x = 1.45 * (1 - k)
        }
      } else if (t === 'melee' || t === 'punch') {
        const side = action.hand === 'left' ? -1 : 1
        const thrust = sin(p * PI)
        rotY += -0.45 * side * thrust
        rotX += 0.26 * thrust * forwardSign
        posZ += 0.38 * thrust * scaleRef * forwardSign
        const m = side > 0 ? rightMount : leftMount
        m.position.z += 0.55 * thrust * scaleRef * forwardSign
        m.position.y += 0.15 * thrust * scaleRef
        m.rotation.x = 1.25 * thrust
      } else if (t === 'throw') {
        const wind = p < 0.35 ? p / 0.35 : 0
        const release = p >= 0.35 ? sin(((p - 0.35) / 0.65) * PI) : 0
        rotY += (0.42 * wind - 0.52 * release) * (action.hand === 'left' ? -1 : 1)
        rotX += (-0.18 * wind + 0.28 * release) * forwardSign
        const m = action.hand === 'left' ? leftMount : rightMount
        m.position.z += (-0.28 * wind + 0.52 * release) * scaleRef * forwardSign
        m.rotation.x = -1.1 * wind + 1.35 * release
      } else if (t === 'shoot') {
        // Black Widow dual pistol aim & alternating recoil
        const kick = sin(p * PI)
        rotX += -0.06 * kick * forwardSign
        rightMount.position.z += (0.28 - 0.14 * kick) * scaleRef * forwardSign
        leftMount.position.z += (0.28 - 0.10 * kick) * scaleRef * forwardSign
        rightMount.position.y += 0.16 * scaleRef
        leftMount.position.y += 0.16 * scaleRef
        rightMount.rotation.x = -0.28 * kick
        leftMount.rotation.x = -0.18 * kick
      } else if (t === 'bow') {
        // Hawkeye bow raise + arrow draw + release
        const draw = p < 0.55 ? p / 0.55 : max(0, 1 - (p - 0.55) / 0.25)
        rotY += 0.35 * (1 - p * 0.4)
        leftMount.position.z += 0.28 * scaleRef * forwardSign
        leftMount.position.y += 0.12 * scaleRef
        if (weapons.bow?.userData?.arrow) {
          weapons.bow.userData.arrow.visible = p < 0.65
          weapons.bow.userData.arrow.position.z = -0.32 * draw
        }
      } else if (t === 'cast') {
        const surge = sin(p * PI)
        rotX += -0.18 * surge * forwardSign
        rightMount.position.y += 0.42 * surge * scaleRef
        rightMount.position.z += 0.34 * surge * scaleRef * forwardSign
        rightMount.rotation.x = -0.65 * surge
      }

      if (p >= 1) action = null
    }

    // Damage flinch & knockback tilt
    if (hurtT > 0) rotX -= 0.22 * (hurtT / 0.24) * forwardSign
    if (knockT > 0) {
      rotX -= 0.38 * (knockT / 0.38) * forwardSign
      rotZ += 0.22 * (knockT / 0.38)
    }

    if (modelScene) {
      modelScene.position.y = posY
      modelScene.position.z = posZ
      modelScene.rotation.set(rotX, rotY, rotZ)
      modelScene.scale.set(baseScale.x, scaleY, baseScale.z)
    }
  }

  return { update, trigger, hit, setWeaponVisible, getMuzzleWorld, weapons, rightMount, leftMount }
}
