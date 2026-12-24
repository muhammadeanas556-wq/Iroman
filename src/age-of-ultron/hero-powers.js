import * as T from 'three'
import { getAvengerById } from './roster.js'
import { cloneAvengerModel } from './assets.js'
import {
  createCharacterAnimator,
  buildMjolnirMesh,
  buildStormbreakerMesh,
  buildCapShieldMesh
} from '../char-animator.js'

const V = T.Vector3
const UP = new V(0, 1, 0)
const { min, max, sin } = Math

// Complete playable superhero controller for Mission 13: AGE OF ULTRON.
// Features articulated procedural animation & hand-mounted weapons for all 5 non-Iron-Man Avengers:
//  - Thor: Dual Weapons (Mjolnir left + Stormbreaker right), TAB+1 Mjolnir, TAB+2 Stormbreaker, TAB Dual Throw, CAPS LOCK Dual Melee Smash, Lightning, Flight
//  - Hulk: Super-Jump + Landing Smash, Alternating Power Punches, Two-Handed Ground Smash (NO flight, NO repulsors!)
//  - Captain America: Vibranium Shield (throw + ricochet + return) + Mjolnir hammer melee & lightning
//  - Black Widow: Dual Pistols in both hands, muzzle-origin shots, aiming & recoil animations
//  - Hawkeye: Recurve Bow + Arrow draw & release animations, physical arrow projectiles
export function createAvengerController({ scene, hero, fx, sound, aimTrace, breakAt, debris, kick, notify }) {
  let active = false
  let heroDef = getAvengerById('ironman')
  let avatarRoot = null
  let charAnim = null
  let savedHeroVis = new Map()
  let missionWorld = null
  let cds = [0, 0, 0, 0, 0] // LMB, RMB, 1/Q, 2/E, 3/X
  let rageTimer = 0
  let stealthTimer = 0
  let guardTimer = 0
  let animTime = 0
  let punchSide = 1
  let shotSide = 1
  let wasAirborne = false
  let peakAirY = 0
  let leapAttack = null
  const activeProjs = []
  const fxBeams = []

  const beamGeo = new T.CylinderGeometry(0.065, 0.065, 1, 6).rotateX(Math.PI / 2)
  const beamMatPool = new Map()
  function getBeamMat(color) {
    let m = beamMatPool.get(color)
    if (!m) {
      m = new T.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })
      beamMatPool.set(color, m)
    }
    return m
  }
  function spawnBeam(a, b, color, life = 0.16, thick = 1.1) {
    const m = new T.Mesh(beamGeo, getBeamMat(color))
    const len = max(0.2, a.distanceTo(b))
    m.position.copy(a).lerp(b, 0.5)
    m.scale.set(thick, thick, len)
    m.lookAt(b)
    scene.add(m)
    fxBeams.push({ mesh: m, life, max: life })
  }

  function hideIronMan(hide) {
    if (hide) {
      hero.root.traverse(o => {
        if (o === avatarRoot || (avatarRoot && isDescendant(o, avatarRoot))) return
        if (!o.isMesh) return
        if (!savedHeroVis.has(o)) savedHeroVis.set(o, o.visible)
        o.visible = false
      })
    } else if (savedHeroVis.size) {
      for (const [o, was] of savedHeroVis) o.visible = was
      savedHeroVis.clear()
    }
  }

  function isDescendant(obj, ancestor) {
    let p = obj
    while (p) { if (p === ancestor) return true; p = p.parent }
    return false
  }

  function activate(heroId, w) {
    deactivate()
    heroDef = getAvengerById(heroId)
    missionWorld = w
    active = true
    cds = [0, 0, 0, 0, 0]
    rageTimer = stealthTimer = guardTimer = 0
    wasAirborne = false; peakAirY = 0; leapAttack = null

    if (heroDef.id !== 'ironman') {
      avatarRoot = new T.Group()
      avatarRoot.name = 'PlayableAvenger_' + heroDef.id
      const built = heroDef.modelKey ? cloneAvengerModel(heroDef.modelKey) : null
      let modelScene = null
      if (built?.scene) {
        built.scene.rotation.y = Math.PI
        avatarRoot.add(built.scene)
        modelScene = built.scene
      } else {
        const cap = new T.Mesh(
          new T.CapsuleGeometry(0.32, 1.15, 6, 12),
          new T.MeshStandardMaterial({ color: heroDef.hex, metalness: 0.45, roughness: 0.4 })
        )
        cap.position.y = 0.92
        avatarRoot.add(cap)
        modelScene = cap
      }
      charAnim = createCharacterAnimator(avatarRoot, modelScene, {
        role: heroDef.id,
        forwardSign: -1,
        height: heroDef.id === 'hulk' ? 2.55 : 1.9
      })
      hero.root.add(avatarRoot)
      hideIronMan(true)
    }
  }

  function deactivate() {
    active = false
    missionWorld = null
    charAnim = null
    leapAttack = null
    if (avatarRoot) {
      avatarRoot.removeFromParent()
      avatarRoot = null
    }
    hideIronMan(false)
    for (const p of activeProjs) p.mesh.removeFromParent()
    activeProjs.length = 0
    for (const b of fxBeams) b.mesh.removeFromParent()
    fxBeams.length = 0
  }

  function enemiesInRange(origin, maxRange) {
    if (!missionWorld?.units) return []
    return missionWorld.units
      .filter(u => u.alive && u.team !== 'ally' && u.pos.distanceTo(origin) <= maxRange)
      .sort((a, b) => a.pos.distanceToSquared(origin) - b.pos.distanceToSquared(origin))
  }

  function findAimTarget(origin, forward, maxRange = 95, cone = 0.65) {
    const list = enemiesInRange(origin, maxRange)
    let best = null, bestScore = Infinity
    for (const u of list) {
      const center = u.pos.clone().add(new V(0, (u.height || 2) * 0.5, 0))
      const d = center.clone().sub(origin)
      const len = d.length()
      if (len < 0.1) continue
      const dot = d.dot(forward) / len
      if (dot < cone && len > 4.5) continue
      const score = len * (1.3 - 0.6 * dot)
      if (score < bestScore) { bestScore = score; best = { unit: u, point: center } }
    }
    return best
  }

  function hurt(u, dmg, point, dir, kb = 0) {
    if (!missionWorld || !u || !u.alive) return
    const mult = rageTimer > 0 ? 1.5 : 1.0
    missionWorld.hurtUnit(u, dmg * mult, { point: point.clone(), dir, source: 'player', exactDamage: true })
    if (kb > 0 && u.alive && !u.solid) {
      u.vx = (u.vx || 0) + dir.x * kb
      u.vz = (u.vz || 0) + dir.z * kb
      if (!u.boss) u.vy = max(u.vy || 0, min(7, kb * 0.4))
    }
  }

  // Launch a physical weapon projectile (Mjolnir, Stormbreaker, Cap Vibranium Shield, Hulk Boulder, Hawkeye Arrow)
  function launchSpecialProjectile({ kind, weaponKey = null, origin, dir, speed, dmg, color, bounces = 0, boomerang = false, blastRadius = 0, maxRange = 140, maxTime = 1.6 }) {
    let mesh
    if (kind === 'mjolnir') mesh = buildMjolnirMesh()
    else if (kind === 'stormbreaker') mesh = buildStormbreakerMesh()
    else if (kind === 'shield') mesh = buildCapShieldMesh()
    else if (kind === 'boulder') {
      mesh = new T.Mesh(new T.DodecahedronGeometry(0.58, 0), new T.MeshStandardMaterial({ color: 0x6f736d, roughness: 0.92, metalness: 0.08 }))
    } else {
      // Physical Arrow
      mesh = new T.Group()
      const shaft = new T.Mesh(new T.CylinderGeometry(0.02, 0.02, 1.15, 6).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0x2a2434, metalness: 0.7 }))
      const tip = new T.Mesh(new T.ConeGeometry(0.055, 0.22, 6).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color, toneMapped: false }))
      tip.position.z = 0.62
      mesh.add(shaft, tip)
    }
    if (weaponKey && charAnim) charAnim.setWeaponVisible(weaponKey, false)
    mesh.position.copy(origin)
    mesh.lookAt(origin.clone().add(dir))
    scene.add(mesh)
    activeProjs.push({
      kind, weaponKey, mesh, pos: origin.clone(), dir: dir.clone().normalize(),
      speed, dmg, color, bouncesLeft: bounces, boomerang, returning: false,
      blastRadius, maxRange, maxTime, travelled: 0, age: 0, hitSet: new Set()
    })
  }

  // Shared Thor & Captain America Mjolnir / Stormbreaker throw & recall system:
  //  - Thor: 'mjolnir' (2), 'stormbreaker' (3), 'both'
  //  - Captain America: 'mjolnir' (3) -> throws Mjolnir from Right Hand -> 25 HP lightning hit -> returns to Right Hand!
  function triggerThorThrow(mode = 'both', { origin, forward }) {
    if (!active || (heroDef.id !== 'thor' && heroDef.id !== 'cap') || !missionWorld) return false
    const isCap = heroDef.id === 'cap'
    if (isCap && mode !== 'mjolnir') mode = 'mjolnir'
    const aim = findAimTarget(origin, forward, 260, 0.5)
    const targetPt = aim ? aim.point : origin.clone().addScaledVector(forward, 65)
    const dir = targetPt.clone().sub(origin).normalize()
    const rightV = new V().crossVectors(forward, UP).normalize()

    const alreadyOut = key => activeProjs.some(p => p.weaponKey === key)
    let launched = false

    if ((mode === 'mjolnir' || mode === 'both') && !alreadyOut('mjolnir')) {
      const sideSign = isCap ? 0.55 : -0.55
      const startPos = origin.clone().addScaledVector(rightV, sideSign).addScaledVector(forward, 0.8)
      launchSpecialProjectile({ kind: 'mjolnir', weaponKey: 'mjolnir', origin: startPos, dir, speed: 128, dmg: 25, color: 0x6ceeff, boomerang: true, blastRadius: 5.5, maxRange: 220, maxTime: 2.0 })
      charAnim?.trigger('throw', 0.44, isCap ? 'right' : 'left')
      launched = true
    }
    if (!isCap && (mode === 'stormbreaker' || mode === 'both') && !alreadyOut('stormbreaker')) {
      const startR = origin.clone().addScaledVector(rightV, 0.55).addScaledVector(forward, 0.8)
      launchSpecialProjectile({ kind: 'stormbreaker', weaponKey: 'stormbreaker', origin: startR, dir, speed: 136, dmg: 25, color: 0x8ef8ff, boomerang: true, blastRadius: 6.2, maxRange: 240, maxTime: 2.1 })
      charAnim?.trigger('throw', 0.44, 'right')
      launched = true
    }
    if (launched) {
      sound.thunder?.(false); kick(0.11, 0.24)
      notify(mode === 'mjolnir' ? 'Mjolnir Throw!' : mode === 'stormbreaker' ? 'Stormbreaker Throw!' : 'Dual Hammer Throw!', 0.85)
    }
    return launched
  }

  // Dedicated Thor & Cap Multi-Frame Powered Parabolic Leap & Lightning Hammer Slam (matches Iron Man CAPS LOCK!)
  function triggerThorDualMelee({ origin, forward, pos, vel }) {
    if (!active || (heroDef.id !== 'thor' && heroDef.id !== 'cap') || !missionWorld) return false
    if (cds[3] > 0 || leapAttack) return false
    cds[3] = 1.15
    const aim = findAimTarget(origin, forward, 85, 0.3)
    const flatFwd = new V(forward.x, 0, forward.z).normalize()
    const startPos = pos.clone()
    let endPos
    if (aim?.unit) {
      const to = aim.unit.pos.clone().sub(pos); to.y = 0
      const d = to.length()
      const travel = d > 2.6 ? min(d - 2.2, 34) : 0
      endPos = pos.clone().addScaledVector(d > 0.01 ? to.normalize() : flatFwd, travel)
      endPos.y = aim.unit.pos.y
    } else {
      endPos = pos.clone().addScaledVector(flatFwd, 15)
    }
    const dist = startPos.distanceTo(endPos)
    const dur = max(0.32, min(0.58, dist / 34))
    const apex = max(4.2, min(9.5, 3.6 + dist * 0.14))
    charAnim?.trigger('jump_slam', dur + 0.26, 'both')
    fx.flash(origin, 0x7ef6ff, 5.5, 0.18)
    sound.thunder?.(false)
    leapAttack = {
      startPos, endPos, targetUnit: aim?.unit || null,
      t: 0, dur, apex, posRef: pos, velRef: vel, flatFwd,
      heroId: heroDef.id
    }
    return true
  }

  // Dedicated Black Widow TAB Dual-Gun Synchronized Rapid Barrage!
  function triggerWidowDualShot({ origin, forward }) {
    if (!active || heroDef.id !== 'widow' || !missionWorld) return false
    if (cds[0] > 0) return false
    cds[0] = 0.22
    const aim = findAimTarget(origin, forward, 160, 0.5)
    const targetPt = aim ? aim.point : origin.clone().addScaledVector(forward, 50)
    const dir = targetPt.clone().sub(origin).normalize()
    charAnim?.trigger('dual_shoot', 0.24, 'both')
    const mL = charAnim ? charAnim.getMuzzleWorld('left') : origin.clone()
    const mR = charAnim ? charAnim.getMuzzleWorld('right') : origin.clone()
    spawnBeam(mL, targetPt, 0xffd26a, 0.12, 0.65)
    spawnBeam(mR, targetPt, 0xffd26a, 0.12, 0.65)
    fx.flash(mL, 0xffc84a, 1.5, 0.06); fx.flash(mR, 0xffc84a, 1.5, 0.06)
    fx.flash(targetPt, 0xff6b7c, 2.8, 0.1)
    if (aim?.unit) {
      hurt(aim.unit, 12, targetPt, dir, 3)
      hurt(aim.unit, 12, targetPt, dir, 3)
    }
    sound.shot(false, 0, 24); kick(0.06, 0.12)
    return true
  }

  // Trigger ability slot: 0=LMB, 1=RMB, 2=1/Q, 3=2/E, 4=3/X
  function triggerSlot(slotIndex, { origin, forward, pos }) {
    if (!active || !missionWorld) return false
    if (cds[slotIndex] > 0) return false
    const id = heroDef.id
    const aim = findAimTarget(origin, forward, 340, 0.55)
    const targetPt = aim ? aim.point : origin.clone().addScaledVector(forward, 48)
    const dir = targetPt.clone().sub(origin).normalize()

    // IRON MAN enhanced Mission 13 abilities
    if (id === 'ironman') {
      if (slotIndex === 2) {
        cds[2] = 4.5
        const targets = enemiesInRange(origin, 95).slice(0, 4)
        for (const u of (targets.length ? targets : [null])) {
          const pt = u ? u.pos.clone().add(new V(0, (u.height || 2) * 0.5, 0)) : targetPt
          spawnBeam(origin, pt, 0xffaa38, 0.24, 1.6)
          fx.wave(pt, 6.5); fx.flash(pt, 0xffa838, 5.0, 0.18)
          missionWorld?.destruction?.applyCharacterImpact?.('ironman_blast', pt, dir, 6.0)
          if (u) hurt(u, 25, pt, dir, 8)
        }
        sound.combat('salvo'); kick(0.11, 0.25); notify('Micro-Missile Salvo!', 0.9)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 5.5
        fx.wave(pos, 15); fx.flash(pos, 0x5aeaff, 9.0, 0.24)
        for (const u of enemiesInRange(pos, 15)) hurt(u, 25, u.pos, dir, 12)
        sound.impact(true); kick(0.16, 0.4); notify('Repulsor Nova!', 0.9)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 12.0
        spawnBeam(origin, targetPt, 0x70f4ff, 0.52, 5.2)
        fx.wave(targetPt, 14); fx.flash(targetPt, 0x70f4ff, 12.0, 0.32)
        missionWorld?.destruction?.applyCharacterImpact?.('ironman_blast', targetPt, dir, 10.5)
        for (const u of enemiesInRange(targetPt, 13)) hurt(u, 45, targetPt, dir, 12)
        if (aim?.unit) hurt(aim.unit, 25, targetPt, dir, 10)
        sound.combat('chest'); kick(0.24, 0.6); notify('UNIBEAM ULTIMATE!', 1.2)
        return true
      }
      return false
    }

    // THOR (Dual Mjolnir + Stormbreaker + Lightning)
    if (id === 'thor') {
      if (slotIndex === 0) {
        cds[0] = 0.34
        punchSide = -punchSide
        charAnim?.trigger('melee', 0.34, punchSide > 0 ? 'right' : 'left')
        const close = enemiesInRange(pos, 8.0)
        for (const u of close.slice(0, 3)) {
          const pt = u.pos.clone().add(new V(0, 1.4, 0))
          spawnBeam(origin, pt, 0x62e8ff, 0.14, 1.8)
          hurt(u, 18, pt, dir, 9)
        }
        fx.flash(origin.clone().addScaledVector(forward, 1.8), 0x62e8ff, 3.2, 0.12)
        sound.combat('punch'); kick(0.08, 0.15)
        return true
      }
      if (slotIndex === 1) {
        // RMB: Directed Lightning Bolt Throw toward targeted enemy!
        cds[1] = 0.65
        charAnim?.trigger('cast', 0.38, 'right')
        spawnBeam(origin, targetPt, 0x7cf4ff, 0.24, 2.8)
        fx.flash(targetPt, 0x7cf4ff, 7.0, 0.2)
        fx.wave(targetPt, 6.0)
        if (aim?.unit) hurt(aim.unit, 22, targetPt, dir, 8)
        for (const u of enemiesInRange(targetPt, 6.0)) if (u !== aim?.unit) hurt(u, 12, u.pos, dir, 5)
        sound.thunder?.(false); kick(0.1, 0.22); notify('Thor Lightning Bolt!', 0.8)
        return true
      }
      if (slotIndex === 2) {
        cds[2] = 4.0
        charAnim?.trigger('cast', 0.48, 'both')
        const sky = targetPt.clone().add(new V(0, 42, 0))
        spawnBeam(sky, targetPt, 0x9cf6ff, 0.36, 4.2)
        fx.wave(targetPt, 10); fx.flash(targetPt, 0x6ceeff, 10.0, 0.25)
        missionWorld?.destruction?.applyCharacterImpact?.('thor_lightning', targetPt, UP, 8.0)
        for (const u of enemiesInRange(targetPt, 10)) hurt(u, 30, targetPt, dir, 12)
        sound.thunder?.(true); kick(0.18, 0.45); notify('Sky Lightning!', 0.9)
        return true
      }
      if (slotIndex === 3) return triggerThorDualMelee({ origin, forward, pos })
      if (slotIndex === 4) {
        cds[4] = 13.0
        charAnim?.trigger('dual_slam', 0.72, 'both')
        const list = enemiesInRange(pos, 65).slice(0, 6)
        const pts = list.length ? list.map(u => u.pos.clone().add(new V(0, 1.5, 0))) : [targetPt]
        for (const pt of pts) {
          spawnBeam(pt.clone().add(new V(0, 46, 0)), pt, 0xa8f8ff, 0.45, 4.8)
          fx.wave(pt, 11); fx.flash(pt, 0x62e8ff, 9.5, 0.26)
          for (const u of enemiesInRange(pt, 11)) hurt(u, 45, pt, UP, 14)
        }
        sound.thunder?.(true); kick(0.28, 0.7); notify('LIGHTNING STORM ULTIMATE!', 1.3)
        return true
      }
    }

    // CAPTAIN AMERICA (Vibranium Shield + Mjolnir!)
    if (id === 'cap') {
      if (slotIndex === 0) {
        // LMB: Mjolnir Hammer Melee + Lightning Strike!
        cds[0] = 0.34
        charAnim?.trigger('melee', 0.34, 'right')
        for (const u of enemiesInRange(pos, 7.2).slice(0, 3)) {
          const pt = u.pos.clone().add(new V(0, 1.3, 0))
          spawnBeam(origin, pt, 0x62e8ff, 0.14, 1.5)
          hurt(u, 20, pt, dir, 10)
          fx.flash(pt, 0x62e8ff, 3.0, 0.12)
        }
        sound.thunder?.(false); kick(0.08, 0.15)
        return true
      }
      if (slotIndex === 1) {
        // RMB: Vibranium Shield Throw & Ricochet Return!
        if (activeProjs.some(p => p.weaponKey === 'shield')) return false
        cds[1] = 1.4
        charAnim?.trigger('throw', 0.42, 'left')
        launchSpecialProjectile({ kind: 'shield', weaponKey: 'shield', origin: origin.clone().addScaledVector(forward, 0.8), dir, speed: 68, dmg: 25, color: 0x3c9aff, bounces: 4, boomerang: true })
        sound.combat('throw'); kick(0.08, 0.16); notify('Vibranium Shield Ricochet!', 0.85)
        return true
      }
      if (slotIndex === 2) {
        cds[2] = 4.5; guardTimer = 3.0
        charAnim?.trigger('dual_slam', 0.55, 'both')
        fx.wave(pos, 11); fx.flash(pos, 0x5aeaff, 7.5, 0.22)
        for (const u of enemiesInRange(pos, 11)) hurt(u, 25, u.pos, dir, 12)
        sound.thunder?.(true); kick(0.14, 0.3); notify('Shield + Mjolnir Shockwave!', 1.0)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 5.0
        charAnim?.trigger('melee', 0.45, 'left')
        pos.addScaledVector(new V(forward.x, 0, forward.z).normalize(), 7.5)
        fx.wave(pos, 9); fx.flash(pos, 0x5ab8ff, 7.0, 0.2)
        missionWorld?.destruction?.applyCharacterImpact?.('cap_shield', pos, dir, 5.5)
        for (const u of enemiesInRange(pos, 9)) hurt(u, 30, u.pos, dir, 14)
        sound.impact(true); kick(0.16, 0.35); notify('Charging Shield Bash!', 0.9)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 11.5
        charAnim?.trigger('throw', 0.48, 'left')
        launchSpecialProjectile({ kind: 'shield', weaponKey: 'shield', origin: origin.clone().addScaledVector(forward, 0.8), dir, speed: 76, dmg: 38, color: 0x70d0ff, bounces: 6, boomerang: true, blastRadius: 7 })
        fx.wave(pos, 13); sound.impact(true); kick(0.22, 0.5); notify('VIBRANIUM SHIELD ULTIMATE!', 1.2)
        return true
      }
    }

    // HULK (Punches, Ground Smash, High Super-Jump — ZERO flight, ZERO repulsors!)
    if (id === 'hulk') {
      if (slotIndex === 0) {
        // Alternating Heavy Hulk Punches with knockback!
        cds[0] = 0.38
        punchSide = -punchSide
        charAnim?.trigger('punch', 0.38, punchSide > 0 ? 'right' : 'left')
        const hitPt = pos.clone().addScaledVector(forward, 2.6)
        fx.wave(hitPt, 6.5); fx.flash(hitPt, 0x4eff72, 3.8, 0.14)
        for (const u of enemiesInRange(hitPt, 7.5)) hurt(u, 22, u.pos, dir, 16)
        sound.impact(false); kick(0.14, 0.22)
        return true
      }
      if (slotIndex === 1) {
        // Two-Handed Hulk Ground Smash!
        cds[1] = 1.6
        charAnim?.trigger('smash', 0.62, 'both')
        const slamPt = pos.clone().addScaledVector(new V(forward.x, 0, forward.z).normalize(), 3.2)
        fx.wave(slamPt, 14); fx.flash(slamPt, 0x4eff72, 9.5, 0.25)
        missionWorld?.destruction?.applyCharacterImpact?.('hulk_smash', slamPt, UP, 9.5)
        for (const u of enemiesInRange(slamPt, 13)) {
          const kdir = u.pos.clone().sub(slamPt); kdir.y = 0.35; kdir.normalize()
          hurt(u, 30, u.pos, kdir, 18)
        }
        sound.impact(true); kick(0.24, 0.5); notify('HULK SMASH!', 0.9)
        return true
      }
      if (slotIndex === 2) {
        // Key 1: Hulk Thunder Clap (claps both hands together for massive long-range shockwave & destruction!)
        cds[2] = 3.2
        charAnim?.trigger('clap', 0.65, 'both')
        const conePt = pos.clone().addScaledVector(forward, 9.5)
        fx.wave(conePt, 20); fx.flash(conePt, 0x4eff6e, 11.0, 0.28)
        missionWorld?.destruction?.applyCharacterImpact?.('hulk_smash', conePt, dir, 12.5)
        for (const u of enemiesInRange(conePt, 20)) hurt(u, 25, u.pos, dir, 22)
        sound.impact(true); kick(0.26, 0.55); notify('HULK THUNDER CLAP!', 1.0)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 10.0; rageTimer = 8.0
        charAnim?.trigger('smash', 0.5, 'both')
        fx.wave(pos, 12); fx.flash(pos, 0x38ff5e, 10.0, 0.3)
        sound.impact(true); kick(0.18, 0.45); notify('HULK RAGE MODE (+50% DMG)!', 1.4)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 13.5
        charAnim?.trigger('smash', 0.72, 'both')
        fx.wave(pos, 22); fx.flash(pos, 0x4eff72, 14.0, 0.35)
        missionWorld?.destruction?.applyCharacterImpact?.('hulk_smash', pos, UP, 13.5)
        for (const u of enemiesInRange(pos, 22)) hurt(u, 55, u.pos, UP, 24)
        sound.impact(true); kick(0.32, 0.72); notify('WORLDBREAKER GAMMA SLAM!', 1.4)
        return true
      }
    }

    // BLACK WIDOW (Dual Pistols in hands, muzzle-origin gunfire & aiming recoil!)
    if (id === 'widow') {
      if (slotIndex === 0) {
        cds[0] = 0.15
        shotSide = -shotSide
        const hand = shotSide > 0 ? 'right' : 'left'
        charAnim?.trigger('shoot', 0.16, hand)
        const muzzle = charAnim ? charAnim.getMuzzleWorld(hand) : origin.clone()
        spawnBeam(muzzle, targetPt, 0xffd26a, 0.09, 0.55)
        fx.flash(muzzle, 0xffc84a, 1.4, 0.05)
        if (aim?.unit) hurt(aim.unit, 12, targetPt, dir, 3)
        fx.flash(targetPt, 0xff6b7c, 2.0, 0.08); sound.shot(false, 0, 20)
        return true
      }
      if (slotIndex === 1) {
        cds[1] = 1.5
        charAnim?.trigger('shoot', 0.28, 'both')
        const muzzle = charAnim ? charAnim.getMuzzleWorld('right') : origin.clone()
        spawnBeam(muzzle, targetPt, 0x4ee8ff, 0.22, 1.8)
        fx.wave(targetPt, 6.5); fx.flash(targetPt, 0x4ee8ff, 5.0, 0.18)
        for (const u of enemiesInRange(targetPt, 6.5)) hurt(u, 22, targetPt, dir, 6)
        sound.thunder?.(false); kick(0.08, 0.2); notify("Widow's Bite Shock!", 0.85)
        return true
      }
      if (slotIndex === 2) {
        cds[2] = 5.0; stealthTimer = 3.5
        charAnim?.trigger('melee', 0.35, 'right')
        if (aim?.unit && aim.point.distanceTo(pos) < 28) {
          pos.copy(aim.unit.pos).addScaledVector(dir, -2.5)
          hurt(aim.unit, 38, aim.point, dir, 10)
          fx.flash(aim.point, 0xff4f64, 6.0, 0.2)
        }
        sound.trick('dash'); kick(0.11, 0.25); notify('Stealth Takedown!', 1.0)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 4.2
        charAnim?.trigger('smash', 0.42, 'both')
        fx.wave(pos, 10); fx.flash(pos, 0x4ee8ff, 6.5, 0.2)
        missionWorld?.destruction?.applyCharacterImpact?.('widow_emp', pos, UP, 5.0)
        for (const u of enemiesInRange(pos, 10)) hurt(u, 26, u.pos, UP, 8)
        sound.trick('backroll'); kick(0.1, 0.22); notify('Acrobatic Electro-Mines!', 0.9)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 11.0
        charAnim?.trigger('shoot', 0.45, 'both')
        for (const u of enemiesInRange(pos, 32).slice(0, 6)) {
          const pt = u.pos.clone().add(new V(0, 1.4, 0))
          spawnBeam(origin, pt, 0x52ecff, 0.34, 2.2)
          fx.wave(pt, 7); hurt(u, 36, pt, dir, 8)
        }
        sound.thunder?.(true); kick(0.22, 0.55); notify('EMP CHAIN-SHOCK ULTIMATE!', 1.2)
        return true
      }
    }

    // HAWKEYE (Recurve Bow + Arrow Draw & Release + Physical Flying Arrows!)
    if (id === 'hawkeye') {
      if (slotIndex === 0) {
        cds[0] = 0.28
        charAnim?.trigger('bow', 0.32, 'left')
        const bowPos = charAnim ? charAnim.getMuzzleWorld('left') : origin.clone()
        launchSpecialProjectile({ kind: 'arrow', origin: bowPos, dir, speed: 112, dmg: 18, color: 0xc78aff, blastRadius: 0, maxRange: 140, maxTime: 1.4 })
        sound.combat('orb')
        return true
      }
      if (slotIndex === 1) {
        cds[1] = 1.8
        charAnim?.trigger('bow', 0.42, 'left')
        const bowPos = charAnim ? charAnim.getMuzzleWorld('left') : origin.clone()
        launchSpecialProjectile({ kind: 'arrow', origin: bowPos, dir, speed: 94, dmg: 28, color: 0xff8c32, blastRadius: 8.5, maxRange: 160, maxTime: 1.8 })
        sound.combat('throw'); kick(0.09, 0.2); notify('Explosive Arrow!', 0.85)
        return true
      }
      if (slotIndex === 2) {
        cds[2] = 3.8
        charAnim?.trigger('bow', 0.42, 'left')
        const bowPos = charAnim ? charAnim.getMuzzleWorld('left') : origin.clone()
        spawnBeam(bowPos, targetPt, 0x58eaff, 0.28, 2.2)
        fx.wave(targetPt, 9); fx.flash(targetPt, 0x58eaff, 7.0, 0.22)
        for (const u of enemiesInRange(targetPt, 9)) hurt(u, 28, targetPt, dir, 8)
        sound.thunder?.(false); kick(0.12, 0.28); notify('Electric Shock Arrow!', 0.9)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 5.5
        charAnim?.trigger('bow', 0.45, 'left')
        const bowPos = charAnim ? charAnim.getMuzzleWorld('left') : origin.clone()
        const list = enemiesInRange(pos, 95).slice(0, 5)
        for (const u of (list.length ? list : [null])) {
          const pt = u ? u.pos.clone().add(new V(0, (u.height || 2) * 0.5, 0)) : targetPt
          launchSpecialProjectile({ kind: 'arrow', origin: bowPos, dir: pt.clone().sub(bowPos).normalize(), speed: 105, dmg: 24, color: 0xd496ff, blastRadius: 3.5 })
        }
        sound.combat('salvo'); kick(0.12, 0.25); notify('5-Target Split Volley!', 0.95)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 12.0
        charAnim?.trigger('bow', 0.55, 'left')
        const list = enemiesInRange(pos, 100).slice(0, 7)
        for (const u of (list.length ? list : [null])) {
          const pt = u ? u.pos.clone().add(new V(0, 1.5, 0)) : targetPt
          spawnBeam(pt.clone().add(new V(0, 35, 0)), pt, 0xff9a3a, 0.36, 2.4)
          fx.wave(pt, 9.5); fx.flash(pt, 0xff9a3a, 8.0, 0.22)
          missionWorld?.destruction?.applyCharacterImpact?.('hawkeye_blast', pt, UP, 6.5)
          for (const v of enemiesInRange(pt, 9.5)) hurt(v, 36, pt, UP, 10)
        }
        sound.impact(true); kick(0.24, 0.55); notify('RAIN OF TRICK ARROWS ULTIMATE!', 1.2)
        return true
      }
    }
    return false
  }

  function update(dt, pilotPos, motionInfo = {}) {
    if (!active) return
    animTime += dt
    for (let i = 0; i < cds.length; i++) cds[i] = max(0, cds[i] - dt)
    if (rageTimer > 0) rageTimer = max(0, rageTimer - dt)
    if (stealthTimer > 0) stealthTimer = max(0, stealthTimer - dt)
    if (guardTimer > 0) guardTimer = max(0, guardTimer - dt)

    // Smooth Multi-Frame Thor / Cap Powered Leap & Overhead Lightning Slam!
    if (leapAttack) {
      leapAttack.t += dt
      const k = min(1, leapAttack.t / leapAttack.dur)
      if (leapAttack.targetUnit?.alive) {
        const to = leapAttack.targetUnit.pos.clone().sub(leapAttack.startPos); to.y = 0
        const d = to.length()
        if (d > 2.4) {
          leapAttack.endPos.copy(leapAttack.startPos).addScaledVector(to.normalize(), min(d - 2.1, 34))
          leapAttack.endPos.y = leapAttack.targetUnit.pos.y
        }
      }
      const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2
      const p = leapAttack.posRef
      p.x = leapAttack.startPos.x + (leapAttack.endPos.x - leapAttack.startPos.x) * ease
      p.z = leapAttack.startPos.z + (leapAttack.endPos.z - leapAttack.startPos.z) * ease
      p.y = leapAttack.startPos.y + (leapAttack.endPos.y - leapAttack.startPos.y) * ease + sin(Math.PI * k) * leapAttack.apex
      if (leapAttack.velRef) leapAttack.velRef.set(0, 0, 0)

      if (k >= 1) {
        const impactPt = p.clone().addScaledVector(leapAttack.flatFwd, 1.8)
        // Iron Man-quality Thunder Strike VFX: sky-to-impact thunderbolt + 6 radial ground lightning discharges + double cyan/white flash!
        fx.wave(impactPt, 15)
        fx.flash(impactPt, 0x62e8ff, 13.5, 0.34)
        fx.flash(impactPt, 0xf2feff, 7.0, 0.16)
        spawnBeam(impactPt.clone().add(new V(0, 44, 0)), impactPt, 0x9ef8ff, 0.38, 5.0)
        spawnBeam(impactPt.clone().add(new V(0.5, 44, -0.5)), impactPt, 0xf2feff, 0.24, 2.2)
        for (let b = 0; b < 6; b++) {
          const ang = (b / 6) * Math.PI * 2 + 0.3
          const rad = 6.5 + (b % 2) * 3.5
          const endB = impactPt.clone().add(new V(Math.cos(ang) * rad, 0.4, Math.sin(ang) * rad))
          spawnBeam(impactPt.clone().add(new V(0, 0.5, 0)), endB, b % 2 === 0 ? 0xf0feff : 0x68eeff, 0.28, 1.8)
        }
        missionWorld?.destruction?.applyCharacterImpact?.('thor_lightning', impactPt, UP, 9.5)
        for (const u of enemiesInRange(impactPt, 13)) {
          const kdir = u.pos.clone().sub(impactPt); kdir.y = 0.25; kdir.normalize()
          hurt(u, 25, u.pos, kdir, 15)
        }
        sound.thunder?.(true); kick(0.24, 0.55)
        notify(leapAttack.heroId === 'cap' ? 'CAPTAIN AMERICA MJOLNIR LIGHTNING STRIKE!' : 'THOR JUMPING HAMMER SLAM!', 1.0)
        leapAttack = null
      }
    }

    // Hulk High-Jump Landing Shockwave Smash!
    const airborne = !!motionInfo.airborne
    if (heroDef.id === 'hulk') {
      if (airborne) {
        if (!wasAirborne) peakAirY = pilotPos.y
        peakAirY = max(peakAirY, pilotPos.y)
      } else if (wasAirborne && peakAirY - pilotPos.y > 4.0) {
        charAnim?.trigger('smash', 0.55, 'both')
        fx.wave(pilotPos, 15); fx.flash(pilotPos, 0x4eff72, 10.0, 0.26)
        missionWorld?.destruction?.applyCharacterImpact?.('hulk_smash', pilotPos, UP, 9.0)
        for (const u of enemiesInRange(pilotPos, 14)) {
          const kdir = u.pos.clone().sub(pilotPos); kdir.y = 0.35; kdir.normalize()
          hurt(u, 28, u.pos, kdir, 18)
        }
        sound.impact(true); kick(0.26, 0.55); notify('HULK JUMP SMASH!', 0.9)
      }
      wasAirborne = airborne
    }

    if (avatarRoot) {
      hideIronMan(true)
      avatarRoot.scale.setScalar(rageTimer > 0 ? 1.12 : 1.0)
      const stepped = charAnim?.update(dt, {
        alive: true,
        speed: motionInfo.speed || 0,
        flying: !!motionInfo.flying,
        airborne,
        vy: motionInfo.vy || 0,
        yaw: motionInfo.yaw || 0,
        sprint: motionInfo.sprint || 0
      })
      // Hulk heavy grounded mass feedback: subtle camera shake + dust wave on every footstep!
      if (stepped && heroDef.id === 'hulk' && !airborne && (motionInfo.speed || 0) > 1.2) {
        kick(0.038 + (motionInfo.sprint || 0) * 0.032, 0.025)
        fx.wave(pilotPos, 2.0 + (motionInfo.sprint || 0) * 1.4)
      }
    }

    // Update active physical projectiles (Mjolnir, Stormbreaker, Cap Shield, Hulk Boulder, Hawkeye Arrows)
    for (let i = activeProjs.length - 1; i >= 0; i--) {
      const p = activeProjs[i]
      p.age += dt
      if (p.kind === 'mjolnir' || p.kind === 'stormbreaker') {
        p.mesh.rotation.x += dt * 22
      } else if (p.kind === 'shield') {
        p.mesh.rotation.y += dt * 24
      } else if (p.kind === 'boulder') {
        p.mesh.rotation.x += dt * 8; p.mesh.rotation.y += dt * 10
      }

      if (p.returning) {
        const backTarget = pilotPos.clone().add(new V(0, 1.25, 0))
        const toP = backTarget.sub(p.pos)
        const d = toP.length()
        if (d < 3.4 || p.age > (p.maxTime || 1.6) + 2.4) {
          if (p.weaponKey && charAnim) charAnim.setWeaponVisible(p.weaponKey, true)
          p.mesh.removeFromParent()
          activeProjs.splice(i, 1)
          continue
        }
        p.dir.copy(toP).divideScalar(d)
        p.pos.addScaledVector(p.dir, Math.min(240, p.speed * 1.45) * dt)
      } else {
        const stepDist = p.speed * dt
        const envHit = aimTrace ? aimTrace(p.pos, p.dir, stepDist + 0.65, 0.55, true) : null
        let hit = null
        const sub = Math.max(1, Math.ceil(stepDist / 3.8))
        for (let s = 1; s <= sub && !hit; s++) {
          const probe = p.pos.clone().addScaledVector(p.dir, (stepDist * s) / sub)
          hit = enemiesInRange(probe, 4.8).find(u => !p.hitSet.has(u)) || null
          if (hit) { p.pos.copy(probe); p.travelled += (stepDist * s) / sub }
        }
        if (hit) {
          p.hitSet.add(hit)
          const pt = hit.pos.clone().add(new V(0, (hit.height || 2) * 0.5, 0))
          hurt(hit, p.dmg, pt, p.dir, 10)
          fx.flash(pt, p.color, 4.8, 0.16)
          if (p.blastRadius > 0) {
            fx.wave(pt, p.blastRadius)
            for (const u of enemiesInRange(pt, p.blastRadius)) if (!p.hitSet.has(u)) { p.hitSet.add(u); hurt(u, p.dmg * 0.7, pt, p.dir, 7) }
          }
          sound.impact(p.blastRadius > 0)
          if (p.bouncesLeft > 0) {
            p.bouncesLeft--
            const next = enemiesInRange(pt, 28).find(u => !p.hitSet.has(u))
            if (next) {
              p.dir.copy(next.pos).add(new V(0, 1.2, 0)).sub(p.pos).normalize()
            } else if (p.boomerang) {
              p.returning = true
            } else {
              if (p.weaponKey && charAnim) charAnim.setWeaponVisible(p.weaponKey, true)
              p.mesh.removeFromParent(); activeProjs.splice(i, 1); continue
            }
          } else if (p.boomerang) {
            p.returning = true
          } else {
            if (p.weaponKey && charAnim) charAnim.setWeaponVisible(p.weaponKey, true)
            p.mesh.removeFromParent(); activeProjs.splice(i, 1); continue
          }
        } else if (envHit && !envHit.unit && !envHit.enemy) {
          p.pos.copy(envHit.point)
          fx.wave(p.pos, p.blastRadius || 5.5)
          fx.flash(p.pos, p.color, 6.5, 0.16)
          if (breakAt?.(p.pos, p.blastRadius || 6.0, p.dir, false, 'stormbreaker_env')) {
            debris?.hit?.(p.pos, envHit.normal || UP, 1.2, true)
          }
          sound.thunder?.(false)
          if (p.boomerang) p.returning = true
          else {
            if (p.weaponKey && charAnim) charAnim.setWeaponVisible(p.weaponKey, true)
            p.mesh.removeFromParent(); activeProjs.splice(i, 1); continue
          }
        } else {
          p.pos.addScaledVector(p.dir, stepDist)
          p.travelled += stepDist
          if (p.travelled >= (p.maxRange || 95) || p.age >= (p.maxTime || 1.5)) {
            if (p.boomerang) p.returning = true
            else {
              if (p.weaponKey && charAnim) charAnim.setWeaponVisible(p.weaponKey, true)
              p.mesh.removeFromParent(); activeProjs.splice(i, 1); continue
            }
          }
        }
      }
      p.mesh.position.copy(p.pos)
      if (p.kind === 'arrow') p.mesh.lookAt(p.pos.clone().add(p.dir))
    }

    for (let i = fxBeams.length - 1; i >= 0; i--) {
      const b = fxBeams[i]
      b.life -= dt
      if (b.life <= 0) {
        b.mesh.removeFromParent()
        fxBeams.splice(i, 1)
      } else {
        const s = max(0.15, b.life / b.max)
        b.mesh.scale.x = b.mesh.scale.y = s * 1.4
      }
    }
  }

  return {
    activate,
    deactivate,
    triggerSlot,
    triggerThorThrow,
    triggerThorDualMelee,
    triggerWidowDualShot,
    update,
    get active() { return active },
    get hero() { return heroDef },
    get isCustomHero() { return active && heroDef.id !== 'ironman' },
    get canFly() { return !active || !!heroDef.canFly },
    get flightSource() { return !active ? 'Thruster' : (heroDef.flightSource || 'None') },
    get canLeap() { return active && !!heroDef.canLeap },
    get cooldowns() { return cds },
    get rage() { return rageTimer },
    get animator() { return charAnim },
    get damageScale() { return guardTimer > 0 ? 0.25 : stealthTimer > 0 ? 0.45 : 1.0 }
  }
}
