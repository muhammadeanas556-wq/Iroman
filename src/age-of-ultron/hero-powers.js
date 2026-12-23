import * as T from 'three'
import { getAvengerById } from './roster.js'
import { cloneAvengerModel } from './assets.js'

const V = T.Vector3
const UP = new V(0, 1, 0)
const { min, max, sin } = Math

// Distinct playable superhero controller for Mission 13: AGE OF ULTRON.
// Handles hero avatar swap (for Thor, Cap, Hulk, Black Widow, Hawkeye; keeps real Iron Man suit for 'ironman'),
// hero-specific abilities (LMB, RMB, 1/Q, 2/E, 3/X), projectiles (Mjolnir boomerang, Cap ricochet shield,
// Hulk boulder/slam/rage, Widow dual pistols/stingers/stealth, Hawkeye explosive/electric/split arrows),
// and movement/flight rules.
export function createAvengerController({ scene, hero, fx, sound, aimTrace, breakAt, debris, kick, notify }) {
  let active = false
  let heroDef = getAvengerById('ironman')
  let avatarRoot = null
  let savedHeroVis = new Map()
  let missionWorld = null
  let cds = [0, 0, 0, 0, 0] // LMB, RMB, 1/Q, 2/E, 3/X
  let rageTimer = 0
  let stealthTimer = 0
  let guardTimer = 0
  let animTime = 0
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

    if (heroDef.id !== 'ironman') {
      avatarRoot = new T.Group()
      avatarRoot.name = 'PlayableAvenger_' + heroDef.id
      const built = heroDef.modelKey ? cloneAvengerModel(heroDef.modelKey) : null
      if (built?.scene) {
        // Face -Z to match AEGIS player camera forward axis!
        built.scene.rotation.y = Math.PI
        avatarRoot.add(built.scene)
      } else {
        const cap = new T.Mesh(
          new T.CapsuleGeometry(0.32, 1.15, 6, 12),
          new T.MeshStandardMaterial({ color: heroDef.hex, metalness: 0.45, roughness: 0.4 })
        )
        cap.position.y = 0.92
        avatarRoot.add(cap)
      }
      hero.root.add(avatarRoot)
      hideIronMan(true)
    }
  }

  function deactivate() {
    active = false
    missionWorld = null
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

  function hurt(u, dmg, point, dir) {
    if (!missionWorld || !u || !u.alive) return
    const mult = rageTimer > 0 ? 1.5 : 1.0
    missionWorld.hurtUnit(u, dmg * mult, { point: point.clone(), dir, source: 'player' })
  }

  // Launch a visual physical projectile (Mjolnir/Stormbreaker boomerang, Cap ricochet shield, Hulk boulder, Hawkeye explosive arrow)
  function launchSpecialProjectile({ kind, origin, dir, speed, dmg, color, bounces = 0, boomerang = false, blastRadius = 0, maxRange = 95, maxTime = 1.25 }) {
    const geo = kind === 'shield'
      ? new T.CylinderGeometry(0.42, 0.42, 0.08, 18)
      : kind === 'hammer'
        ? new T.BoxGeometry(0.32, 0.24, 0.52)
        : kind === 'boulder'
          ? new T.DodecahedronGeometry(0.55, 0)
          : new T.CylinderGeometry(0.05, 0.05, 1.1, 6).rotateX(Math.PI / 2)
    const mat = new T.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.75,
      metalness: kind === 'boulder' ? 0.1 : 0.8,
      roughness: kind === 'boulder' ? 0.9 : 0.25
    })
    const mesh = new T.Mesh(geo, mat)
    mesh.position.copy(origin)
    scene.add(mesh)
    activeProjs.push({
      kind, mesh, pos: origin.clone(), dir: dir.clone().normalize(),
      speed, dmg, color, bouncesLeft: bounces, boomerang, returning: false,
      blastRadius, maxRange, maxTime, travelled: 0, age: 0, hitSet: new Set()
    })
  }

  // Trigger ability slot: 0=LMB, 1=RMB, 2=1/Q, 3=2/E, 4=3/X
  function triggerSlot(slotIndex, { origin, forward, pos }) {
    if (!active || !missionWorld) return false
    if (cds[slotIndex] > 0) return false
    const id = heroDef.id
    const aim = findAimTarget(origin, forward, 340, 0.55)
    const targetPt = aim ? aim.point : origin.clone().addScaledVector(forward, 48)
    const dir = targetPt.clone().sub(origin).normalize()

    // IRON MAN enhanced Mission 13 abilities (slots 2, 3, 4; LMB/RMB also handled by base suit)
    if (id === 'ironman') {
      if (slotIndex === 2) {
        // Homing missile salvo
        cds[2] = 4.5
        const targets = enemiesInRange(origin, 95).slice(0, 4)
        for (const u of (targets.length ? targets : [null])) {
          const pt = u ? u.pos.clone().add(new V(0, (u.height || 2) * 0.5, 0)) : targetPt
          spawnBeam(origin, pt, 0xffaa38, 0.24, 1.6)
          fx.wave(pt, 6.5); fx.flash(pt, 0xffa838, 5.0, 0.18)
          missionWorld?.destruction?.applyCharacterImpact?.('ironman_blast', pt, dir, 6.0)
          if (u) hurt(u, 36, pt, dir)
        }
        sound.combat('salvo'); kick(0.11, 0.25); notify('Micro-Missile Salvo!', 0.9)
        return true
      }
      if (slotIndex === 3) {
        // 360 Repulsor Nova
        cds[3] = 5.5
        fx.wave(pos, 15); fx.flash(pos, 0x5aeaff, 9.0, 0.24)
        for (const u of enemiesInRange(pos, 15)) hurt(u, 44, u.pos, dir)
        sound.impact(true); kick(0.16, 0.4); notify('Repulsor Nova!', 0.9)
        return true
      }
      if (slotIndex === 4) {
        // Unibeam Ultimate
        cds[4] = 12.0
        spawnBeam(origin, targetPt, 0x70f4ff, 0.52, 5.2)
        fx.wave(targetPt, 14); fx.flash(targetPt, 0x70f4ff, 12.0, 0.32)
        missionWorld?.destruction?.applyCharacterImpact?.('ironman_blast', targetPt, dir, 10.5)
        for (const u of enemiesInRange(targetPt, 13)) hurt(u, 95, targetPt, dir)
        if (aim?.unit) hurt(aim.unit, 60, targetPt, dir)
        sound.combat('chest'); kick(0.24, 0.6); notify('UNIBEAM ULTIMATE!', 1.2)
        return true
      }
      return false
    }

    // THOR
    if (id === 'thor') {
      if (slotIndex === 0) {
        cds[0] = 0.34
        const close = enemiesInRange(pos, 7.5)
        for (const u of close.slice(0, 3)) {
          const pt = u.pos.clone().add(new V(0, 1.2, 0))
          spawnBeam(origin, pt, 0x62e8ff, 0.14, 1.8)
          hurt(u, 34, pt, dir)
        }
        fx.flash(origin.clone().addScaledVector(forward, 1.8), 0x62e8ff, 3.2, 0.12)
        sound.combat('punch'); kick(0.08, 0.15)
        return true
      }
      if (slotIndex === 1) {
        cds[1] = 1.1
        launchSpecialProjectile({ kind: 'hammer', origin: origin.clone().addScaledVector(forward, 0.8), dir, speed: 148, dmg: 52, color: 0x6ceeff, boomerang: true, blastRadius: 6.5, maxRange: 340, maxTime: 2.55 })
        sound.thunder?.(false); kick(0.09, 0.22); notify('Stormbreaker / Mjolnir Throw!', 0.8)
        return true
      }
      if (slotIndex === 2) {
        cds[2] = 4.0
        const sky = targetPt.clone().add(new V(0, 42, 0))
        spawnBeam(sky, targetPt, 0x9cf6ff, 0.36, 4.2)
        fx.wave(targetPt, 10); fx.flash(targetPt, 0x6ceeff, 10.0, 0.25)
        missionWorld?.destruction?.applyCharacterImpact?.('thor_lightning', targetPt, UP, 8.0)
        for (const u of enemiesInRange(targetPt, 10)) hurt(u, 62, targetPt, dir)
        sound.thunder?.(true); kick(0.18, 0.45); notify('Sky Lightning!', 0.9)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 6.0
        fx.wave(pos, 16); fx.flash(pos, 0x70f2ff, 11.0, 0.28)
        missionWorld?.destruction?.applyCharacterImpact?.('thor_lightning', pos, UP, 10.0)
        for (const u of enemiesInRange(pos, 16)) hurt(u, 72, u.pos, UP)
        sound.thunder?.(true); kick(0.22, 0.55); notify('Thunder Ground Slam!', 1.0)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 13.0
        const list = enemiesInRange(pos, 65).slice(0, 6)
        const pts = list.length ? list.map(u => u.pos.clone().add(new V(0, 1.5, 0))) : [targetPt]
        for (const pt of pts) {
          spawnBeam(pt.clone().add(new V(0, 46, 0)), pt, 0xa8f8ff, 0.45, 4.8)
          fx.wave(pt, 11); fx.flash(pt, 0x62e8ff, 9.5, 0.26)
          for (const u of enemiesInRange(pt, 11)) hurt(u, 85, pt, UP)
        }
        sound.thunder?.(true); kick(0.28, 0.7); notify('LIGHTNING STORM ULTIMATE!', 1.3)
        return true
      }
    }

    // CAPTAIN AMERICA
    if (id === 'cap') {
      if (slotIndex === 0) {
        cds[0] = 0.28
        for (const u of enemiesInRange(pos, 6.5).slice(0, 2)) {
          hurt(u, 28, u.pos, dir)
          fx.flash(u.pos.clone().add(new V(0, 1.2, 0)), 0x5ab0ff, 2.5, 0.1)
        }
        sound.combat('punch'); kick(0.06, 0.1)
        return true
      }
      if (slotIndex === 1) {
        cds[1] = 1.8
        launchSpecialProjectile({ kind: 'shield', origin: origin.clone().addScaledVector(forward, 0.8), dir, speed: 58, dmg: 42, color: 0x3c9aff, bounces: 4, boomerang: true })
        sound.combat('throw'); kick(0.07, 0.14); notify('Vibranium Shield Ricochet!', 0.85)
        return true
      }
      if (slotIndex === 2) {
        cds[2] = 4.5; guardTimer = 3.0
        fx.wave(pos, 10); fx.flash(pos, 0x4ca8ff, 6.0, 0.2)
        for (const u of enemiesInRange(pos, 10)) hurt(u, 36, u.pos, dir)
        sound.combat('parry'); kick(0.12, 0.25); notify('Vibranium Guard Active!', 1.0)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 5.0
        pos.addScaledVector(new V(forward.x, 0, forward.z).normalize(), 7.5)
        fx.wave(pos, 9); fx.flash(pos, 0x5ab8ff, 7.0, 0.2)
        missionWorld?.destruction?.applyCharacterImpact?.('cap_shield', pos, dir, 5.5)
        for (const u of enemiesInRange(pos, 9)) hurt(u, 58, u.pos, dir)
        sound.impact(true); kick(0.16, 0.35); notify('Charging Shield Bash!', 0.9)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 11.5
        launchSpecialProjectile({ kind: 'shield', origin: origin.clone().addScaledVector(forward, 0.8), dir, speed: 72, dmg: 76, color: 0x70d0ff, bounces: 6, boomerang: true, blastRadius: 7 })
        fx.wave(pos, 13); sound.impact(true); kick(0.22, 0.5); notify('VIBRANIUM SHIELD ULTIMATE!', 1.2)
        return true
      }
    }

    // HULK
    if (id === 'hulk') {
      if (slotIndex === 0) {
        cds[0] = 0.42
        fx.wave(pos.clone().addScaledVector(forward, 2.2), 6.5)
        for (const u of enemiesInRange(pos, 8.2)) hurt(u, 52, u.pos, dir)
        sound.impact(false); kick(0.12, 0.2)
        return true
      }
      if (slotIndex === 1) {
        cds[1] = 2.2
        launchSpecialProjectile({ kind: 'boulder', origin: origin.clone().addScaledVector(forward, 1.2), dir, speed: 54, dmg: 64, color: 0x6dff80, blastRadius: 8.5 })
        sound.combat('throw'); kick(0.13, 0.24); notify('Gamma Boulder Hurl!', 0.85)
        return true
      }
      if (slotIndex === 2) {
        cds[2] = 4.8
        const conePt = pos.clone().addScaledVector(forward, 8)
        fx.wave(conePt, 14); fx.flash(conePt, 0x4eff6e, 8.5, 0.24)
        missionWorld?.destruction?.applyCharacterImpact?.('hulk_smash', conePt, dir, 9.5)
        for (const u of enemiesInRange(conePt, 14)) hurt(u, 68, u.pos, dir)
        sound.impact(true); kick(0.2, 0.45); notify('HULK THUNDER CLAP!', 1.0)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 10.0; rageTimer = 8.0
        fx.wave(pos, 12); fx.flash(pos, 0x38ff5e, 10.0, 0.3)
        sound.impact(true); kick(0.18, 0.45); notify('HULK RAGE MODE (+50% DMG)!', 1.4)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 13.5
        fx.wave(pos, 22); fx.flash(pos, 0x4eff72, 14.0, 0.35)
        missionWorld?.destruction?.applyCharacterImpact?.('hulk_smash', pos, UP, 13.5)
        for (const u of enemiesInRange(pos, 22)) hurt(u, 115, u.pos, UP)
        sound.impact(true); kick(0.32, 0.72); notify('WORLDBREAKER GAMMA SLAM!', 1.4)
        return true
      }
    }

    // BLACK WIDOW
    if (id === 'widow') {
      if (slotIndex === 0) {
        cds[0] = 0.16
        spawnBeam(origin, targetPt, 0xff5a6e, 0.10, 0.65)
        if (aim?.unit) hurt(aim.unit, 20, targetPt, dir)
        fx.flash(targetPt, 0xff6b7c, 2.0, 0.08); sound.shot(false, 0, 20)
        return true
      }
      if (slotIndex === 1) {
        cds[1] = 1.5
        spawnBeam(origin, targetPt, 0x4ee8ff, 0.22, 1.8)
        fx.wave(targetPt, 6.5); fx.flash(targetPt, 0x4ee8ff, 5.0, 0.18)
        for (const u of enemiesInRange(targetPt, 6.5)) hurt(u, 42, targetPt, dir)
        sound.thunder?.(false); kick(0.08, 0.2); notify("Widow's Bite Shock!", 0.85)
        return true
      }
      if (slotIndex === 2) {
        cds[2] = 5.0; stealthTimer = 3.5
        if (aim?.unit && aim.point.distanceTo(pos) < 28) {
          pos.copy(aim.unit.pos).addScaledVector(dir, -2.5)
          hurt(aim.unit, 78, aim.point, dir)
          fx.flash(aim.point, 0xff4f64, 6.0, 0.2)
        }
        sound.trick('dash'); kick(0.11, 0.25); notify('Stealth Takedown!', 1.0)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 4.2
        fx.wave(pos, 10); fx.flash(pos, 0x4ee8ff, 6.5, 0.2)
        missionWorld?.destruction?.applyCharacterImpact?.('widow_emp', pos, UP, 5.0)
        for (const u of enemiesInRange(pos, 10)) hurt(u, 48, u.pos, UP)
        sound.trick('backroll'); kick(0.1, 0.22); notify('Acrobatic Electro-Mines!', 0.9)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 11.0
        for (const u of enemiesInRange(pos, 32).slice(0, 6)) {
          const pt = u.pos.clone().add(new V(0, 1.4, 0))
          spawnBeam(origin, pt, 0x52ecff, 0.34, 2.2)
          fx.wave(pt, 7); hurt(u, 76, pt, dir)
        }
        sound.thunder?.(true); kick(0.22, 0.55); notify('EMP CHAIN-SHOCK ULTIMATE!', 1.2)
        return true
      }
    }

    // HAWKEYE
    if (id === 'hawkeye') {
      if (slotIndex === 0) {
        cds[0] = 0.24
        spawnBeam(origin, targetPt, 0xc78aff, 0.14, 0.85)
        if (aim?.unit) hurt(aim.unit, 32, targetPt, dir)
        fx.flash(targetPt, 0xc78aff, 2.5, 0.1); sound.combat('orb')
        return true
      }
      if (slotIndex === 1) {
        cds[1] = 2.0
        launchSpecialProjectile({ kind: 'arrow', origin: origin.clone().addScaledVector(forward, 0.8), dir, speed: 84, dmg: 56, color: 0xff8c32, blastRadius: 9.0 })
        sound.combat('throw'); kick(0.09, 0.2); notify('Explosive Arrow!', 0.85)
        return true
      }
      if (slotIndex === 2) {
        cds[2] = 3.8
        spawnBeam(origin, targetPt, 0x58eaff, 0.28, 2.2)
        fx.wave(targetPt, 9); fx.flash(targetPt, 0x58eaff, 7.0, 0.22)
        for (const u of enemiesInRange(targetPt, 9)) hurt(u, 54, targetPt, dir)
        sound.thunder?.(false); kick(0.12, 0.28); notify('Electric Shock Arrow!', 0.9)
        return true
      }
      if (slotIndex === 3) {
        cds[3] = 5.5
        const list = enemiesInRange(pos, 95).slice(0, 5)
        for (const u of (list.length ? list : [null])) {
          const pt = u ? u.pos.clone().add(new V(0, (u.height || 2) * 0.5, 0)) : targetPt
          spawnBeam(origin, pt, 0xd496ff, 0.24, 1.3)
          fx.flash(pt, 0xd496ff, 3.8, 0.14)
          if (u) hurt(u, 48, pt, dir)
        }
        sound.combat('salvo'); kick(0.12, 0.25); notify('5-Target Split Volley!', 0.95)
        return true
      }
      if (slotIndex === 4) {
        cds[4] = 12.0
        const list = enemiesInRange(pos, 100).slice(0, 7)
        for (const u of (list.length ? list : [null])) {
          const pt = u ? u.pos.clone().add(new V(0, 1.5, 0)) : targetPt
          spawnBeam(pt.clone().add(new V(0, 35, 0)), pt, 0xff9a3a, 0.36, 2.4)
          fx.wave(pt, 9.5); fx.flash(pt, 0xff9a3a, 8.0, 0.22)
          missionWorld?.destruction?.applyCharacterImpact?.('hawkeye_blast', pt, UP, 6.5)
          for (const v of enemiesInRange(pt, 9.5)) hurt(v, 70, pt, UP)
        }
        sound.impact(true); kick(0.24, 0.55); notify('RAIN OF TRICK ARROWS ULTIMATE!', 1.2)
        return true
      }
    }
    return false
  }

  function update(dt, pilotPos) {
    if (!active) return
    animTime += dt
    for (let i = 0; i < cds.length; i++) cds[i] = max(0, cds[i] - dt)
    if (rageTimer > 0) rageTimer = max(0, rageTimer - dt)
    if (stealthTimer > 0) stealthTimer = max(0, stealthTimer - dt)
    if (guardTimer > 0) guardTimer = max(0, guardTimer - dt)

    if (avatarRoot) {
      hideIronMan(true)
      avatarRoot.position.y = heroDef.canFly ? sin(animTime * 3.5) * 0.12 : 0
      avatarRoot.scale.setScalar(rageTimer > 0 ? 1.12 : 1.0)
    }

    // Update active special projectiles (Mjolnir, Cap shield ricochet, Hulk boulder, explosive arrows)
    for (let i = activeProjs.length - 1; i >= 0; i--) {
      const p = activeProjs[i]
      p.age += dt
      p.mesh.rotation.y += dt * 18
      p.mesh.rotation.x += dt * (p.kind === 'hammer' ? 22 : 4)

      if (p.returning) {
        const backTarget = pilotPos.clone().add(new V(0, 1.2, 0))
        const toP = backTarget.sub(p.pos)
        const d = toP.length()
        if (d < 3.2 || p.age > (p.maxTime || 1.5) + 2.6) {
          p.mesh.removeFromParent()
          activeProjs.splice(i, 1)
          continue
        }
        p.dir.copy(toP).divideScalar(d)
        p.pos.addScaledVector(p.dir, Math.min(250, p.speed * 1.45) * dt)
      } else {
        const stepDist = p.speed * dt
        // Swept world/building raycast so fast throws hit distant buildings reliably
        const envHit = aimTrace ? aimTrace(p.pos, p.dir, stepDist + 0.65, 0.55, true) : null
        // Swept enemy check along the frame segment
        let hit = null
        const sub = Math.max(1, Math.ceil(stepDist / 3.8))
        for (let s = 1; s <= sub && !hit; s++) {
          const probe = p.pos.clone().addScaledVector(p.dir, (stepDist * s) / sub)
          hit = enemiesInRange(probe, 5.0).find(u => !p.hitSet.has(u)) || null
          if (hit) { p.pos.copy(probe); p.travelled += (stepDist * s) / sub }
        }
        if (hit) {
          p.hitSet.add(hit)
          const pt = hit.pos.clone().add(new V(0, (hit.height || 2) * 0.5, 0))
          hurt(hit, p.dmg, pt, p.dir)
          fx.flash(pt, p.color, 4.8, 0.16)
          if (p.blastRadius > 0) {
            fx.wave(pt, p.blastRadius)
            for (const u of enemiesInRange(pt, p.blastRadius)) if (!p.hitSet.has(u)) { p.hitSet.add(u); hurt(u, p.dmg * 0.7, pt, p.dir) }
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
              p.mesh.removeFromParent(); activeProjs.splice(i, 1); continue
            }
          } else if (p.boomerang) {
            p.returning = true
          } else {
            p.mesh.removeFromParent(); activeProjs.splice(i, 1); continue
          }
        } else if (envHit && !envHit.unit && !envHit.enemy) {
          p.pos.copy(envHit.point)
          fx.wave(p.pos, p.blastRadius || 6.5)
          fx.flash(p.pos, p.color, 7.5, 0.18)
          if (breakAt?.(p.pos, p.blastRadius || 7.2, p.dir, false, 'stormbreaker_env')) {
            debris?.hit?.(p.pos, envHit.normal || UP, 1.2, true)
          }
          sound.thunder?.(false)
          if (p.boomerang) p.returning = true
          else { p.mesh.removeFromParent(); activeProjs.splice(i, 1); continue }
        } else {
          p.pos.addScaledVector(p.dir, stepDist)
          p.travelled += stepDist
          if (p.travelled >= (p.maxRange || 95) || p.age >= (p.maxTime || 1.25)) {
            if (p.boomerang) p.returning = true
            else { p.mesh.removeFromParent(); activeProjs.splice(i, 1); continue }
          }
        }
      }
      p.mesh.position.copy(p.pos)
    }

    for (let i = fxBeams.length - 1; i >= 0; i--) {
      const b = fxBeams[i]
      b.life -= dt
      if (b.life <= 0) {
        b.mesh.removeFromParent(); fxBeams.splice(i, 1)
      } else {
        const s = Math.max(0.15, b.life / b.max)
        b.mesh.scale.x = b.mesh.scale.y = s * 1.4
      }
    }
  }

  return {
    activate,
    deactivate,
    triggerSlot,
    update,
    get active() { return active },
    get hero() { return heroDef },
    get isCustomHero() { return active && heroDef.id !== 'ironman' },
    get canFly() { return !active || heroDef.canFly },
    get cooldowns() { return cds },
    get rage() { return rageTimer },
    get damageScale() { return guardTimer > 0 ? 0.25 : stealthTimer > 0 ? 0.45 : 1.0 }
  }
}
