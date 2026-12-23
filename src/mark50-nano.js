import * as T from 'three'
import { COMBAT_CONFIG, applyStormbreakerAttack, findFrontEnemyTarget, isFriendlyTarget } from './combat-balance.js'

const V = T.Vector3
const UP = new V(0, 1, 0)
const { sin, cos, min, max, random, PI } = Math

export const MARK50_WEAPONS = Object.freeze(['normal', 'repulsors', 'cannons', 'blade', 'shield', 'hammer'])

// Modular PBR builders modeled directly from the Mark 50 Infinity War reference images:
// crimson metallic plating, brushed gold trim, gunmetal hydraulics, and glowing white-cyan plasma cores.
function createNanoMaterials() {
  return {
    crimson: new T.MeshStandardMaterial({ color: 0x8f0d16, metalness: 0.86, roughness: 0.24, envMapIntensity: 1.45 }),
    gold: new T.MeshStandardMaterial({ color: 0xd4ad52, metalness: 0.90, roughness: 0.22, envMapIntensity: 1.55 }),
    gunmetal: new T.MeshStandardMaterial({ color: 0x2e333c, metalness: 0.82, roughness: 0.34, envMapIntensity: 1.25 }),
    plasma: new T.MeshBasicMaterial({ color: 0x7ef3ff, toneMapped: false }),
    plasmaSoft: new T.MeshBasicMaterial({
      color: 0x62e8ff, transparent: true, opacity: 0.78,
      blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false
    })
  }
}

// 1. Dual Forearm Repulsor Cannons
function buildRepulsorCannon(mats) {
  const g = new T.Group()
  g.name = 'Mark50_RepulsorCannon'
  const barrel = new T.Mesh(new T.CylinderGeometry(0.085, 0.105, 0.34, 10), mats.crimson)
  barrel.position.set(0, 0.16, 0)
  const collar = new T.Mesh(new T.CylinderGeometry(0.095, 0.095, 0.06, 10), mats.gold)
  collar.position.set(0, 0.26, 0)
  const core = new T.Mesh(new T.CylinderGeometry(0.058, 0.058, 0.04, 10), mats.plasma)
  core.position.set(0, 0.33, 0)
  const ribs = new T.Mesh(new T.BoxGeometry(0.21, 0.22, 0.05), mats.gunmetal)
  ribs.position.set(0, 0.14, 0)
  g.add(barrel, collar, core, ribs)
  g.visible = false
  return { root: g, muzzle: core }
}

// 2. Twin Shoulder-Mounted Nanotech Cannons (Reference Image 4: sleek crimson/silver wing-cannons with glowing blue bars)
function buildShoulderCannon(mats, side) {
  const pivot = new T.Group()
  pivot.name = side < 0 ? 'Mark50_LeftShoulderCannon' : 'Mark50_RightShoulderCannon'
  pivot.position.set(side * 0.22, 0.22, -0.14)

  const wing = new T.Group()
  const strut = new T.Mesh(new T.BoxGeometry(0.08, 0.42, 0.12), mats.crimson)
  strut.position.set(side * 0.10, 0.18, -0.06)
  strut.rotation.z = -side * 0.42
  wing.add(strut)

  const barrelPivot = new T.Group()
  barrelPivot.position.set(side * 0.22, 0.36, -0.02)
  const housing = new T.Mesh(new T.CylinderGeometry(0.048, 0.072, 0.62, 10).rotateX(PI / 2), mats.crimson)
  housing.position.set(0, 0, 0.22)
  const trim = new T.Mesh(new T.BoxGeometry(0.11, 0.05, 0.38), mats.gunmetal)
  trim.position.set(0, 0.03, 0.18)
  const rail = new T.Mesh(new T.BoxGeometry(0.035, 0.055, 0.26), mats.plasma)
  rail.position.set(0, 0.01, 0.42)
  const muzzle = new T.Object3D()
  muzzle.position.set(0, 0, 0.56)
  barrelPivot.add(housing, trim, rail, muzzle)
  wing.add(barrelPivot)
  pivot.add(wing)
  pivot.visible = false
  return { root: pivot, barrel: barrelPivot, muzzle, recoil: 0, fireCd: 0.3 + (side > 0 ? 0.22 : 0), target: null }
}

// 3. Forearm Nanotech Energy Blade (Reference Image 2: crimson/gold tapered blade with glowing white-cyan edge)
function buildNanoBlade(mats) {
  const g = new T.Group()
  g.name = 'Mark50_NanoBlade'
  const base = new T.Mesh(new T.BoxGeometry(0.11, 0.24, 0.13), mats.crimson)
  base.position.set(0, 0.12, 0)
  const spine = new T.Mesh(new T.ConeGeometry(0.065, 0.88, 4), mats.gold)
  spine.scale.set(0.55, 1, 1.35)
  spine.position.set(0, 0.62, 0)
  const edge = new T.Mesh(new T.ConeGeometry(0.076, 0.94, 4), mats.plasmaSoft)
  edge.scale.set(0.32, 1, 1.55)
  edge.position.set(0, 0.65, 0)
  const tip = new T.Object3D()
  tip.position.set(0, 1.08, 0)
  g.add(base, spine, edge, tip)
  g.visible = false
  return { root: g, tip }
}

// 4. Forearm Nanotech Shield (Reference Image 1: crescent-wing crimson/gold frame with bright white-cyan plasma edges)
function buildNanoShield(mats) {
  const g = new T.Group()
  g.name = 'Mark50_NanoShield'
  const coreFrame = new T.Mesh(new T.BoxGeometry(0.46, 0.86, 0.05), mats.crimson)
  coreFrame.position.set(0.12, 0.28, 0.14)
  const goldTrim = new T.Mesh(new T.BoxGeometry(0.50, 0.16, 0.06), mats.gold)
  goldTrim.position.set(0.12, 0.28, 0.15)
  const upperWing = new T.Mesh(new T.CylinderGeometry(0.04, 0.24, 0.96, 6), mats.plasmaSoft)
  upperWing.scale.set(1.2, 1, 0.18)
  upperWing.position.set(0.24, 0.42, 0.16)
  upperWing.rotation.z = -0.18
  const lowerWing = new T.Mesh(new T.CylinderGeometry(0.24, 0.04, 0.92, 6), mats.plasmaSoft)
  lowerWing.scale.set(1.2, 1, 0.18)
  lowerWing.position.set(0.02, 0.16, 0.16)
  lowerWing.rotation.z = -0.18
  g.add(coreFrame, goldTrim, upperWing, lowerWing)
  g.visible = false
  return { root: g }
}

// 5. Heavy Nanotech Hammer / Battering Ram (Reference Image 3: massive octagonal gold face + white-cyan cross vents + hydraulic barrel)
function buildNanoHammer(mats) {
  const g = new T.Group()
  g.name = 'Mark50_NanoHammer'
  const shaft = new T.Mesh(new T.CylinderGeometry(0.075, 0.085, 0.56, 8), mats.gunmetal)
  shaft.position.set(0, 0.22, 0)
  const housing = new T.Mesh(new T.CylinderGeometry(0.20, 0.17, 0.34, 8), mats.crimson)
  housing.position.set(0, 0.54, 0)
  const face = new T.Mesh(new T.CylinderGeometry(0.26, 0.24, 0.14, 8), mats.gold)
  face.position.set(0, 0.74, 0)
  const ventA = new T.Mesh(new T.BoxGeometry(0.54, 0.16, 0.07), mats.plasma)
  ventA.position.set(0, 0.70, 0)
  const ventB = new T.Mesh(new T.BoxGeometry(0.07, 0.16, 0.54), mats.plasma)
  ventB.position.set(0, 0.70, 0)
  const headTip = new T.Object3D()
  headTip.position.set(0, 0.84, 0)
  g.add(shaft, housing, face, ventA, ventB, headTip)
  g.visible = false
  return { root: g, headTip }
}

// Complete Iron Man Mark 50 Nanotechnology Transformation, Weapon, Auto-Cannon, Jump-Hammer & Regeneration Engine
export function createMark50Nano(scene, {
  hero,
  fx,
  sound,
  aimTrace,
  breakAt,
  debris,
  incidents,
  getMissions,
  getDeckFight,
  getInvasion,
  getPilotPos,
  getPilotVel,
  getPilotForward,
  getCameraPos,
  setPilotHeading,
  enableFlight,
  targetLock,
  getHealth,
  healPilot,
  kick,
  notify
}) {
  const mats = createNanoMaterials()
  let mountedBones = null
  let leftRepulsor = null, rightRepulsor = null
  let leftCannon = null, rightCannon = null
  let blade = null, shield = null, hammer = null

  // Pooled metallic & blue-white nanotechnology particle swarm (96 particles, zero per-frame allocations!)
  const PARTICLE_N = 96
  const pPos = new Float32Array(PARTICLE_N * 3)
  const pGeo = new T.BufferGeometry()
  pGeo.setAttribute('position', new T.BufferAttribute(pPos, 3).setUsage(T.DynamicDrawUsage))
  const pMat = new T.PointsMaterial({
    color: 0x7ef2ff, size: 0.14, transparent: true, opacity: 0.9,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false
  })
  const nanoSwarm = new T.Points(pGeo, pMat)
  nanoSwarm.name = 'Mark50NanoParticles'
  nanoSwarm.frustumCulled = false
  nanoSwarm.visible = false
  scene.add(nanoSwarm)

  // Pooled cannon bolt beams (shared material, zero GC!)
  const boltGeo = new T.CylinderGeometry(0.045, 0.045, 1, 6).rotateX(PI / 2)
  const boltMat = new T.MeshBasicMaterial({
    color: 0x6ceeff, transparent: true, opacity: 0.94,
    blending: T.AdditiveBlending, depthWrite: false, toneMapped: false
  })
  const activeBolts = []

  // Weapon state
  let activeWeapon = 'normal'
  let targetWeapon = 'normal'
  let morphProgress = 0 // 0 = retracted, 1 = fully formed
  let swarmEnergy = 0
  let animTime = 0

  // Blade melee state
  let bladeCombo = 0
  let bladeSwingT = 0
  let bladeSwingDur = 0.34
  let bladeHitDelivered = false
  let bladeHitSet = new Set()

  // Hammer two-handed jump-slam state
  let hammerPhase = 'idle' // 'idle' | 'approach' | 'jump' | 'slam' | 'recover'
  let hammerAge = 0
  let hammerLimit = 1.0
  let hammerImpactDone = false
  let hammerHitSet = new Set()
  const hammerTarget = new V()
  const hammerDir = new V(0, 0, -1)

  // Nanotech regeneration state
  let repairActive = false
  let repairTimer = 0
  let shieldBlocks = 0

  const tmpA = new V(), tmpB = new V(), tmpC = new V(), tmpMuzzle = new V()

  // HUD weapon selector bar (desktop click + mobile touch)
  let barEl = null
  const btnMap = new Map()
  function ensureHud() {
    if (barEl || typeof document === 'undefined') return
    const style = document.createElement('style')
    style.textContent = `
      #mark50NanoHud{
        position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:34;
        display:none;gap:6px;padding:6px 10px;border-radius:12px;
        background:rgba(7,15,28,.84);border:1px solid rgba(110,235,255,.45);
        box-shadow:0 8px 28px rgba(0,0,0,.5);backdrop-filter:blur(6px);
        font-family:Type,"Segoe UI",sans-serif;pointer-events:auto;
      }
      #mark50NanoHud button{
        padding:6px 10px;border-radius:7px;border:1px solid rgba(120,220,255,.28);
        background:rgba(16,34,58,.85);color:#d8f4ff;font:700 11px/1.1 Type,sans-serif;
        letter-spacing:.06em;text-transform:uppercase;cursor:pointer;display:grid;gap:2px;text-align:center;
      }
      #mark50NanoHud button small{font-size:9px;opacity:.75;color:#8be9ff}
      #mark50NanoHud button[aria-pressed=true]{
        background:linear-gradient(135deg,#4ce6ff,#1e88ff);color:#041220;border-color:#c6f8ff;
        box-shadow:0 0 14px rgba(76,230,255,.65);
      }
      #mark50NanoHud button[aria-pressed=true] small{color:#052038;opacity:1}
      @media(max-width:720px){#mark50NanoHud{bottom:118px;gap:4px;padding:4px 6px}#mark50NanoHud button{padding:5px 7px;font-size:10px}}
    `
    document.head.appendChild(style)
    barEl = document.createElement('div')
    barEl.id = 'mark50NanoHud'
    const items = [
      ['normal', 'Armor', '='],
      ['repulsors', 'Repulsors', '7'],
      ['cannons', 'Cannons', '8'],
      ['blade', 'Blade', '9'],
      ['shield', 'Shield', '0'],
      ['hammer', 'Hammer', '-']
    ]
    for (const [id, lbl, key] of items) {
      const b = document.createElement('button')
      b.type = 'button'
      b.dataset.weapon = id
      b.innerHTML = `<span>${lbl}</span><small>${key}</small>`
      b.addEventListener('pointerdown', e => e.stopPropagation())
      b.addEventListener('click', e => {
        e.stopPropagation()
        selectWeapon(id === targetWeapon && id !== 'normal' ? 'normal' : id)
      })
      barEl.appendChild(b)
      btnMap.set(id, b)
    }
    document.body.appendChild(barEl)
  }

  function syncHud(visible) {
    ensureHud()
    if (!barEl) return
    barEl.style.display = visible ? 'flex' : 'none'
    for (const [id, b] of btnMap) {
      b.setAttribute('aria-pressed', String(id === targetWeapon))
    }
  }

  function ensureMounted() {
    const bones = hero.mark85?.getActiveBones?.()
    if (!bones) return false
    if (mountedBones === bones) return true
    // Attach modular nanotech weapons directly to Mark 50's live skeletal bones (zero duplication!)
    mountedBones = bones
    const rFore = bones.RightForeArm || bones.RightHand
    const lFore = bones.LeftForeArm || bones.LeftHand
    const spine = bones.Spine2 || bones.Spine1 || bones.Spine

    leftRepulsor = buildRepulsorCannon(mats)
    rightRepulsor = buildRepulsorCannon(mats)
    blade = buildNanoBlade(mats)
    shield = buildNanoShield(mats)
    hammer = buildNanoHammer(mats)
    leftCannon = buildShoulderCannon(mats, -1)
    rightCannon = buildShoulderCannon(mats, 1)

    if (lFore) { lFore.add(leftRepulsor.root); lFore.add(shield.root) }
    if (rFore) { rFore.add(rightRepulsor.root); rFore.add(blade.root); rFore.add(hammer.root) }
    if (spine) { spine.add(leftCannon.root); spine.add(rightCannon.root) }
    return true
  }

  function combatSystems() {
    return {
      missions: getMissions?.() || null,
      incidents: incidents || null,
      deckFight: getDeckFight?.() || null,
      invasion: getInvasion?.() || null
    }
  }

  function selectWeapon(next) {
    if (!MARK50_WEAPONS.includes(next)) return false
    if (targetWeapon === next) return true
    targetWeapon = next
    swarmEnergy = 1.0
    sound.combat('charge')
    const pPos = getPilotPos?.()
    if (pPos) fx.flash(tmpA.copy(pPos).addScaledVector(UP, 1.1), 0x76f2ff, 4.2, 0.14)
    const names = {
      normal: 'Mark 50 Standard Armor',
      repulsors: 'Nanotech Dual Repulsor Cannons',
      cannons: 'Shoulder-Mounted Auto-Cannons',
      blade: 'Nanotech Energy Blade',
      shield: 'Nanotech Plasma Shield',
      hammer: 'Heavy Nanotech Hammer'
    }
    notify?.(names[next] || next, 1.1)
    syncHud(true)
    return true
  }

  function spawnBoltFX(a, b, life = 0.14) {
    const m = new T.Mesh(boltGeo, boltMat)
    const len = max(0.25, a.distanceTo(b))
    m.position.copy(a).lerp(b, 0.5)
    m.scale.set(1.15, 1.15, len)
    m.lookAt(b)
    scene.add(m)
    activeBolts.push({ mesh: m, life, max: life })
  }

  // Independent Left & Right Shoulder Cannon Auto-Targeting AI (strictly ignores friendlies!)
  function collectHostiles(origin, maxRange = 95) {
    const out = []
    const sys = combatSystems()
    if (sys.missions?.fighting && sys.missions.world?.units) {
      for (const u of sys.missions.world.units) {
        if (!u || !u.alive || u.invuln || isFriendlyTarget(u, 'missions')) continue
        const p = u.pos
        const d = hypot3(p.x - origin.x, p.y - origin.y, p.z - origin.z)
        if (d <= maxRange) out.push({ unit: u, system: 'missions', point: new V(p.x, p.y + (u.height || 2) * 0.5, p.z), dist: d })
      }
    }
    if (sys.incidents?.active && sys.incidents.enemies) {
      for (const e of sys.incidents.enemies) {
        if (!e || !e.used || e.hp <= 0 || e.state === 'escape' || isFriendlyTarget(e, 'incidents')) continue
        const d = hypot3(e.p.x - origin.x, e.p.y - origin.y, e.p.z - origin.z)
        if (d <= maxRange) out.push({ unit: e, system: 'incidents', point: new V(e.p.x, e.p.y + (e.h || 1.1), e.p.z), dist: d })
      }
    }
    if (sys.invasion?.active && !sys.invasion.won) {
      for (const t of (sys.invasion.units || [])) {
        if (!t || t.hp <= 0 || t.flight) continue
        const d = t.pos.distanceTo(origin)
        if (d <= maxRange) out.push({ unit: t, system: 'invasion', point: t.pos.clone(), dist: d })
      }
    }
    out.sort((a, b) => a.dist - b.dist)
    return out
  }
  function hypot3(x, y, z) { return Math.sqrt(x * x + y * y + z * z) }

  function updateShoulderCannons(dt, pilotPos) {
    if (!leftCannon || !rightCannon || activeWeapon !== 'cannons' || morphProgress < 0.85) return
    const hostiles = collectHostiles(pilotPos, 95)
    const cannons = [leftCannon, rightCannon]
    for (let i = 0; i < 2; i++) {
      const c = cannons[i]
      c.fireCd = max(0, c.fireCd - dt)
      c.recoil = max(0, c.recoil - dt * 6)
      c.barrel.position.z = -0.02 - c.recoil * 0.14

      // Independently pick distinct targets when multiple enemies exist!
      const picked = hostiles[i] || hostiles[0] || null
      c.target = picked?.unit || null
      if (!picked) continue

      // Aim barrel independently toward the moving enemy!
      c.barrel.lookAt(picked.point)
      if (c.fireCd <= 0) {
        c.fireCd = 0.58 + random() * 0.14
        c.recoil = 1.0
        c.muzzle.getWorldPosition(tmpMuzzle)
        const dir = tmpA.subVectors(picked.point, tmpMuzzle).normalize()
        spawnBoltFX(tmpMuzzle, picked.point, 0.15)
        fx.flash(tmpMuzzle, 0x76f4ff, 3.0, 0.08)
        fx.flash(picked.point, 0x5ceeff, 4.2, 0.12)
        sound.shot(false, i, picked.dist)
        applyStormbreakerAttack({
          attackKind: 'throw',
          point: picked.point,
          radius: 3.5,
          origin: tmpMuzzle,
          forward: dir,
          coneCos: -1,
          hitSet: new Set(),
          directHit: { unit: picked.unit, enemy: picked.unit },
          ...combatSystems()
        })
      }
    }
  }

  // Trigger Nanotech Blade melee slash (3-hit combo + aerial downward strike)
  function triggerBladeSlash() {
    if (activeWeapon !== 'blade' || morphProgress < 0.7 || bladeSwingT > 0) return false
    bladeCombo = (bladeCombo + 1) % 3
    bladeSwingT = bladeSwingDur
    bladeHitDelivered = false
    bladeHitSet = new Set()
    sound.combat(bladeCombo === 2 ? 'sweep' : 'punch')
    return true
  }

  // Trigger Heavy Nanotech Hammer Two-Handed Jump Slam!
  function triggerHammerSlam(pilotPos, pilotForward, aimAxis) {
    if (hammerPhase !== 'idle') return false
    if (targetWeapon !== 'hammer') selectWeapon('hammer')
    activeWeapon = 'hammer'
    morphProgress = max(morphProgress, 0.85)
    hammerAge = 0
    hammerImpactDone = false
    hammerHitSet = new Set()

    const eyeO = tmpA.copy(pilotPos).addScaledVector(UP, 1.05)
    const rayO = getCameraPos ? getCameraPos() : eyeO
    const rayD = (aimAxis || pilotForward || new V(0, 0, -1)).clone().normalize()

    const explicit = targetLock?.getSelected?.() || null
    const front = explicit ? { unit: explicit.unit, point: explicit.point.clone() } : findFrontEnemyTarget({
      origin: eyeO, forward: rayD, maxRange: 140, coneCos: 0.25, ...combatSystems()
    })
    const groundHit = !front && aimTrace ? aimTrace(rayO, rayD, 140, 0, true) : null

    if (front) {
      hammerTarget.copy(front.point)
    } else if (groundHit?.point) {
      hammerTarget.copy(groundHit.point)
    } else {
      hammerTarget.copy(pilotPos).addScaledVector(new V(rayD.x, 0, rayD.z).normalize(), 12)
    }

    const dist = hammerTarget.distanceTo(pilotPos)
    hammerDir.subVectors(hammerTarget, pilotPos).normalize()
    enableFlight?.()
    if (dist > 16) {
      hammerPhase = 'approach'
      hammerLimit = min(2.2, dist / 76 + 0.4)
    } else {
      hammerPhase = 'jump'
      hammerLimit = 0.38
    }
    fx.flash(eyeO, 0x70f2ff, 5.5, 0.16)
    sound.combat('charge')
    return true
  }

  function deliverHammerImpact(pilotPos) {
    if (hammerImpactDone) return
    hammerImpactDone = true
    const pt = tmpB.copy(pilotPos)
    const res = applyStormbreakerAttack({
      attackKind: 'heavy_lightning',
      point: pt,
      radius: 12.0,
      origin: pilotPos,
      forward: hammerDir,
      coneCos: -1,
      hitSet: hammerHitSet,
      directHit: null,
      ...combatSystems()
    })
    fx.wave(pt, 16.5)
    fx.flash(pt, 0x72f4ff, 14.0, 0.28)
    fx.flash(pt, 0xffd278, 8.5, 0.18)
    fx.hit(pt, UP, 2.2)
    if (breakAt?.(pt, 11.0, hammerDir, false, 'stormbreaker_env')) {
      debris?.hit?.(pt, UP, 1.7, true)
    }
    sound.impact(true)
    kick?.(0.28, 0.62)
    if (res.hits > 0) notify?.('Nanotech Hammer Slam Impact!', 1.0)
  }

  // Called by main.js hurt() when Mark 50 is active:
  // If Nanotech Shield is deployed, blocks 75% damage & emits sparks; otherwise triggers Nanotech Regeneration!
  function onIncomingDamage(amount, hitDir) {
    if (activeWeapon === 'shield' && morphProgress > 0.65) {
      shieldBlocks++
      const pPos = getPilotPos?.()
      if (pPos) {
        const shieldPt = tmpA.copy(pPos).addScaledVector(UP, 1.15)
        fx.flash(shieldPt, 0x78f4ff, 6.0, 0.16)
        fx.wave(shieldPt, 3.8)
      }
      sound.combat('parry')
      return amount * 0.25 // 75% damage blocked!
    }
    repairTimer = 1.6
    repairActive = true
    swarmEnergy = max(swarmEnergy, 0.65)
    return amount
  }

  function updateWeaponsVisuals(dt, pilotPos) {
    if (!mountedBones) return
    // Smooth morphing: retract current weapon -> switch -> extend target weapon
    if (activeWeapon !== targetWeapon) {
      morphProgress = max(0, morphProgress - dt * 3.8)
      swarmEnergy = 1.0
      if (morphProgress <= 0.001) {
        activeWeapon = targetWeapon
      }
    } else if (activeWeapon !== 'normal' && morphProgress < 1) {
      morphProgress = min(1, morphProgress + dt * 3.4)
      swarmEnergy = max(swarmEnergy, 1 - morphProgress)
    }

    const s = morphProgress
    const show = (obj, on) => {
      if (!obj) return
      obj.root.visible = on && s > 0.02
      if (obj.root.visible) obj.root.scale.setScalar(0.15 + 0.85 * s)
    }
    show(leftRepulsor, activeWeapon === 'repulsors')
    show(rightRepulsor, activeWeapon === 'repulsors')
    show(leftCannon, activeWeapon === 'cannons')
    show(rightCannon, activeWeapon === 'cannons')
    show(blade, activeWeapon === 'blade')
    show(shield, activeWeapon === 'shield')
    show(hammer, activeWeapon === 'hammer')

    // Animate pooled nanotechnology particle swarm during transformation or armor repair!
    swarmEnergy = max(0, swarmEnergy - dt * 1.8)
    const showSwarm = (swarmEnergy > 0.02 || repairActive) && !!pilotPos
    nanoSwarm.visible = showSwarm
    if (showSwarm) {
      for (let i = 0; i < PARTICLE_N; i++) {
        const a = animTime * 7.5 + i * 0.72
        const r = 0.25 + ((i % 7) * 0.075) * (0.6 + swarmEnergy * 0.8)
        const h = 0.35 + ((i * 0.17 + animTime * 1.4) % 1.45)
        pPos[i * 3] = pilotPos.x + cos(a) * r
        pPos[i * 3 + 1] = pilotPos.y + h
        pPos[i * 3 + 2] = pilotPos.z + sin(a) * r
      }
      pGeo.attributes.position.needsUpdate = true
      pMat.opacity = min(0.95, max(0.38, swarmEnergy))
    }
  }

  function update(dt, isMark50Active) {
    animTime += dt
    // Update short-lived cannon bolts
    for (let i = activeBolts.length - 1; i >= 0; i--) {
      const b = activeBolts[i]
      b.life -= dt
      if (b.life <= 0) { b.mesh.removeFromParent(); activeBolts.splice(i, 1) }
      else { const k = max(0.15, b.life / b.max); b.mesh.scale.x = b.mesh.scale.y = k * 1.15 }
    }

    if (!isMark50Active) {
      syncHud(false)
      nanoSwarm.visible = false
      return
    }
    syncHud(true)
    ensureMounted()

    const pilotPos = getPilotPos?.()
    const pilotVel = getPilotVel?.()
    if (!pilotPos) return

    updateWeaponsVisuals(dt, pilotPos)
    updateShoulderCannons(dt, pilotPos)

    // Nanotech Armor Regeneration
    if (repairActive) {
      repairTimer = max(0, repairTimer - dt)
      const curHp = getHealth ? getHealth() : 100
      if (curHp >= 99.5) {
        repairActive = false
      } else if (repairTimer <= 0) {
        healPilot?.(dt * 7.5)
      }
    }

    // Blade slash hit window
    if (bladeSwingT > 0) {
      bladeSwingT = max(0, bladeSwingT - dt)
      const p = 1 - bladeSwingT / bladeSwingDur
      if (!bladeHitDelivered && p >= 0.35 && blade) {
        bladeHitDelivered = true
        blade.tip.getWorldPosition(tmpA)
        const fwd = getPilotForward?.() || new V(0, 0, -1)
        const res = applyStormbreakerAttack({
          attackKind: 'throw',
          point: tmpA,
          radius: 4.4,
          origin: pilotPos,
          forward: fwd,
          coneCos: 0.1,
          hitSet: bladeHitSet,
          directHit: null,
          ...combatSystems()
        })
        fx.flash(tmpA, 0x76f4ff, 4.5, 0.12)
        if (res.hits > 0) { fx.wave(tmpA, 4.2); sound.impact(false); kick?.(0.1, 0.22) }
      }
    }

    // Heavy Nanotech Hammer Two-Handed Jump Slam update
    if (hammerPhase !== 'idle') {
      hammerAge += dt
      if (hammerPhase === 'approach') {
        tmpA.subVectors(hammerTarget, pilotPos)
        const d = tmpA.length()
        if (d <= 15 || hammerAge >= hammerLimit) {
          hammerPhase = 'jump'; hammerAge = 0; sound.trick('dash')
        } else {
          tmpA.divideScalar(d)
          if (pilotVel) pilotVel.copy(tmpA).multiplyScalar(76)
          setPilotHeading?.(Math.atan2(-tmpA.x, -tmpA.z), 0, min(1, dt * 12))
        }
      } else if (hammerPhase === 'jump') {
        const jt = min(1, hammerAge / 0.38)
        const dx = hammerTarget.x - pilotPos.x, dz = hammerTarget.z - pilotPos.z
        const hd = Math.hypot(dx, dz)
        if (pilotVel) {
          pilotVel.set(hd > 2.5 ? (dx / hd) * 28 : 0, (1 - jt * 1.15) * 26, hd > 2.5 ? (dz / hd) * 28 : 0)
        }
        if (hammerAge >= 0.38) { hammerPhase = 'slam'; hammerAge = 0; sound.combat('sweep') }
      } else if (hammerPhase === 'slam') {
        tmpA.subVectors(hammerTarget, pilotPos)
        const d = tmpA.length()
        if (!hammerImpactDone && (d <= 3.8 || hammerAge >= 0.28)) {
          if (pilotVel) pilotVel.multiplyScalar(0.15)
          deliverHammerImpact(pilotPos)
        } else if (!hammerImpactDone && pilotVel && d > 0.2) {
          pilotVel.copy(tmpA).divideScalar(d).multiplyScalar(56)
        } else if (pilotVel) {
          pilotVel.multiplyScalar(Math.exp(-dt * 12))
        }
        if (hammerAge >= 0.56) {
          if (!hammerImpactDone) deliverHammerImpact(pilotPos)
          hammerPhase = 'recover'; hammerAge = 0
        }
      } else if (hammerPhase === 'recover') {
        if (pilotVel) pilotVel.multiplyScalar(Math.exp(-dt * 10))
        if (hammerAge >= 0.22) hammerPhase = 'idle'
      }
    }
  }

  // Returns weapon-specific skeletal pose override for mark85.js sync()
  function getPoseOverride() {
    if (hammerPhase !== 'idle') {
      const p = hammerPhase === 'approach' ? 0.18
        : hammerPhase === 'jump' ? 0.25 + min(1, hammerAge / 0.38) * 0.28
          : hammerPhase === 'slam' ? 0.54 + min(1, hammerAge / 0.56) * 0.26
            : 0.80 + min(1, hammerAge / 0.22) * 0.20
      return { state: 'heavy_lightning', phase: p }
    }
    if (bladeSwingT > 0) {
      return { state: 'throwing', phase: 1 - bladeSwingT / bladeSwingDur }
    }
    if (activeWeapon === 'hammer' && morphProgress > 0.5) {
      return { state: 'heavy_lightning', phase: 0.16 }
    }
    return null
  }

  function reset() {
    activeWeapon = targetWeapon = 'normal'
    morphProgress = 0
    swarmEnergy = 0
    hammerPhase = 'idle'
    bladeSwingT = 0
    repairActive = false
    for (const b of activeBolts) b.mesh.removeFromParent()
    activeBolts.length = 0
    syncHud(false)
  }

  return {
    selectWeapon,
    triggerBladeSlash,
    triggerHammerSlam,
    onIncomingDamage,
    update,
    getPoseOverride,
    reset,
    get weapon() { return activeWeapon },
    get targetWeapon() { return targetWeapon },
    get morphProgress() { return morphProgress },
    get hammerActive() { return hammerPhase !== 'idle' },
    get hammerPhase() { return hammerPhase },
    get leftCannonTarget() { return leftCannon?.target || null },
    get rightCannonTarget() { return rightCannon?.target || null },
    get shieldBlocks() { return shieldBlocks },
    get repairActive() { return repairActive }
  }
}
