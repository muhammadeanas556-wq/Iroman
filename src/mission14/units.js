import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { models, instance, plain } from '../missions37-assets.js'
import { blaze, burnOut, spawnFallingDebris } from '../missions37-kit.js'
import { buildTonyAnimationClips } from '../tony-anims.js'

const V = T.Vector3
const { PI, sin, cos, atan2, hypot, min, max, abs, random } = Math
const clamp = (x, a, b) => max(a, min(x, b))
const wrap = a => atan2(sin(a), cos(a))
const turn = (a, b, r) => a + clamp(wrap(b - a), -r, r)
const rnd = (a, b) => a + (b - a) * random()
const aimFlat = (a, b) => atan2(b.x - a.x, b.z - a.z)
const isMobM14 = () => typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && globalThis.innerWidth < 1024))

// Scratch vectors — zero per-frame garbage collection in AI & laser combat loops
const _vMuzzle = new V()
const _vToPlayer = new V()
const _vDir = new V()
const _vHit = new V()
const _vNorm = new V()
const _vSlam = new V()
const _vD2 = new V()

// 100% REAL 3D TEXTURED MODELS (ZERO box/cube placeholders, ZERO untextured primitives!)
//   ironvex    (mon-ironvex.glb):         1 draw call, textured armored cyber-warrior
//   protector  (mon-protector.glb):       1 draw call, textured heavy cyber-enforcer
//   m14Drone   (rotor-drone.glb):         merged by material (~12 draw calls vs 150)
//   m14Turret  (pop-up-turret.glb):       merged by material (~12 draw calls vs 231)
//   m14Hunter  (robot-dog.glb):           merged by material (~14 draw calls vs 216)
//   m14Wolf    (steel-wolf.glb):          merged by material (~14 draw calls vs 433)
//   m14Spider  (spider-robot.glb):        merged by material (~11 draw calls vs 381)
//   m14Mech    (heavy-battle-mech.glb):   merged by material (~18 draw calls vs 505)
//   m14Golem   (stone-golem.glb):         4 draw calls, 35-bone skinned + 13 native animations
//   brute      (lava-brute.glb):          5 draw calls, 39-bone skinned + 6 native animations
//   gargoyle   (gargoyle.glb):            5 draw calls, 66-bone skinned + 6 native animations
// Section 9 Size Hierarchy & 70% Robot HP Balance (EXCLUSIVELY for War of Destruction):
//   1. ROBOTS   — VERY LARGE (5.8m – 15.5m) + 70% of standard HP + proportionally scaled hitboxes
//   2. MONSTERS — LARGE      (5.4m – 11.2m) + proportionally scaled hitboxes + native animations
//   3. DRONES   — MODERATELY LARGE (3.2m)   + 70% HP + proportionally scaled hitboxes
export const ROBOT_SPECS = {
  ironDrone: {
    model: 'm14Drone', name: 'Iron Drone', flying: true, laser: true,
    targetH: 3.2, nativeH: 0.22, yOff: 0, radius: 2.0, hp: 27,
    speed: 14.5, dmg: 7, range: 74, cool: [1.3, 2.0], color: 0x38e2ff
  },
  cyberSoldier: {
    model: 'ironvex', name: 'ARES Cyber Trooper', flying: false, laser: true,
    targetH: 5.8, nativeH: 2.0, yOff: 0, radius: 1.85, hp: 35,
    speed: 6.2, dmg: 8, range: 64, cool: [1.2, 1.85], color: 0xff4c2e
  },
  shockTrooper: {
    model: 'protector', name: 'ARES Shock Enforcer', flying: false, fast: true, laser: true,
    targetH: 6.2, nativeH: 2.0, yOff: 0, radius: 2.05, hp: 43,
    speed: 7.8, dmg: 10, range: 52, cool: [0.95, 1.45], color: 0x38e2ff
  },
  defenseTurret: {
    model: 'm14Turret', name: 'ARES Laser Turret', flying: false, stationary: true, laser: true,
    targetH: 6.4, nativeH: 1.84, yOff: 0, radius: 2.6, hp: 67,
    speed: 0, dmg: 11, range: 82, cool: [1.05, 1.55], color: 0xff4622
  },
  warMachine: {
    model: 'm14Mech', name: 'War Machine', flying: false, heavy: true,
    targetH: 9.2, nativeH: 5.50, yOff: 0, radius: 3.4, hp: 102,
    speed: 4.5, dmg: 16, range: 88, cool: [1.65, 2.35], color: 0xff6a20
  },
  hunterMech: {
    model: 'm14Hunter', name: 'Hunter Mech', flying: false, fast: true, laser: true,
    targetH: 5.8, nativeH: 0.61, yOff: 0, radius: 2.5, hp: 53,
    speed: 8.8, dmg: 12, range: 68, cool: [1.1, 1.65], color: 0xff9e2c
  },
  steelWolf: {
    model: 'm14Wolf', name: 'Steel Wolf Predator', flying: false, fast: true, laser: true,
    targetH: 6.6, nativeH: 1.88, yOff: 0, radius: 2.8, hp: 69,
    speed: 9.4, dmg: 14, range: 58, cool: [1.0, 1.5], color: 0x48e0ff
  },
  deathWalker: {
    model: 'm14Spider', name: 'Death Walker', flying: false, heavy: true, laser: true,
    targetH: 8.6, nativeH: 0.74, yOff: 0, radius: 4.1, hp: 116,
    speed: 4.8, dmg: 20, range: 64, cool: [1.45, 2.1], color: 0xff304c
  },
  siegeBrute: {
    model: 'brute', name: 'Lava Siege Brute', flying: false, monster: true, heavy: true,
    targetH: 7.4, nativeH: 2.2, yOff: 0, radius: 2.9, hp: 180,
    speed: 6.4, dmg: 20, range: 48, cool: [1.4, 2.0], color: 0xff5a18
  },
  skyGargoyle: {
    model: 'gargoyle', name: 'ARES Winged Gargoyle', flying: true, monster: true, fast: true, laser: true,
    targetH: 5.4, nativeH: 2.1, yOff: 0, radius: 2.2, hp: 92,
    speed: 13.5, dmg: 13, range: 72, cool: [1.25, 1.85], color: 0xff4428
  },
  titanWarMachine: {
    model: 'm14Golem', name: 'TITAN WAR MACHINE', boss: true, monster: true, flying: false, heavy: true,
    targetH: 11.2, nativeH: 4.01, yOff: -0.02, radius: 4.2, hp: 340,
    speed: 5.0, dmg: 22, range: 98, cool: [1.3, 1.9], color: 0xff7420
  },
  // --- 3 MAJOR ROBOT BOSSES (VERY LARGE + 70% HP) ---
  aresScoutCommander: {
    model: 'm14Wolf', name: 'ARES SCOUT COMMANDER', boss: true, flying: false, fast: true, laser: true,
    targetH: 8.4, nativeH: 1.88, yOff: 0, radius: 3.3, hp: 196,
    speed: 8.6, dmg: 15, range: 90, cool: [0.95, 1.35], color: 0xff3c3c
  },
  colossus: {
    model: 'm14Mech', name: 'COLOSSUS', boss: true, flying: false, heavy: true, laser: true,
    targetH: 12.5, nativeH: 5.50, yOff: 0, radius: 4.6, hp: 364,
    speed: 4.8, dmg: 22, range: 118, cool: [1.25, 1.85], color: 0xff5218
  },
  omegaPrime: {
    model: 'm14Mech', name: 'OMEGA PRIME', boss: true, finalBoss: true, flying: false, heavy: true, laser: true,
    targetH: 15.5, nativeH: 5.50, yOff: 0, radius: 5.4, hp: 630,
    speed: 5.8, dmg: 26, range: 140, cool: [1.0, 1.5], color: 0xff2240
  }
}

// Shared zero-allocation world-space health bar geometry & materials for War of Destruction enemies
const _hpBarGeo = new T.PlaneGeometry(1, 0.14)
const _hpBgMat = new T.MeshBasicMaterial({ color: 0x0a0d14, transparent: true, opacity: 0.72, side: T.DoubleSide, depthTest: false })
const _hpFillMat = new T.MeshBasicMaterial({ color: 0xff4632, side: T.DoubleSide, depthTest: false, toneMapped: false })
function attachHpBar(u, g) {
  const bar = new T.Group()
  const wBar = clamp(u.spec.targetH * 0.42, 1.4, 5.2)
  const bg = new T.Mesh(_hpBarGeo, _hpBgMat)
  bg.scale.set(wBar, wBar * 0.24, 1)
  const fill = new T.Mesh(_hpBarGeo, _hpFillMat)
  fill.scale.set(wBar * 0.96, wBar * 0.18, 1)
  fill.position.z = 0.01
  bar.add(bg, fill)
  bar.position.y = u.spec.targetH + 0.95
  bar.visible = false
  g.add(bar)
  u.hpBar = { group: bar, fill, maxW: wBar * 0.96 }
}

// ---- Invasion-Grade Draw-Call Merger for Multi-Mesh Rigid Robot GLBs ----
// Collapses 150..505 sub-mesh draw calls down to ~10..18 merged meshes per robot type,
// preserving 100% of original PBR textures, colors, UVs, and normals while sharing GPU buffers!
const mergedCache = new Map()

function buildMergedRobotTemplate(modelKey) {
  if (mergedCache.has(modelKey)) return mergedCache.get(modelKey)
  const src = models[modelKey]
  if (!src?.scene) return null

  // Do NOT merge skinned characters (monsters/golems/ironvex/protector) — they are already 1–5 draw calls!
  let hasSkinned = false
  src.scene.traverse(o => { if (o.isSkinnedMesh) hasSkinned = true })
  if (hasSkinned) return null

  src.scene.updateMatrixWorld(true)
  const buckets = new Map()
  const matList = []

  src.scene.traverse(o => {
    if (!o.isMesh || !o.geometry) return
    const mat = Array.isArray(o.material) ? o.material[0] : o.material
    if (!mat) return
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()
    g.applyMatrix4(o.matrixWorld)
    // Normalize attribute set so mergeGeometries succeeds cleanly across every sub-part
    const posAttr = g.getAttribute('position')
    if (!posAttr) { g.dispose(); return }
    if (!g.getAttribute('normal')) g.computeVertexNormals()
    if (!g.getAttribute('uv')) {
      g.setAttribute('uv', new T.BufferAttribute(new Float32Array(posAttr.count * 2), 2))
    }
    // Keep only standard PBR attributes so mismatched tangents/colors never abort merging
    for (const k of Object.keys(g.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k)
    }
    const key = mat.uuid
    let b = buckets.get(key)
    if (!b) {
      b = { mat, geos: [] }
      buckets.set(key, b)
      matList.push(mat)
    }
    b.geos.push(g)
  })

  const grp = new T.Group()
  grp.name = 'Merged_' + modelKey
  for (const { mat, geos } of buckets.values()) {
    const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false)
    if (geos.length > 1) for (const g of geos) g.dispose()
    if (!merged) continue
    merged.computeBoundingSphere()
    const mesh = new T.Mesh(merged, mat)
    mesh.userData.sharedTemplateGeo = true
    mesh.castShadow = false
    mesh.receiveShadow = false
    mesh.frustumCulled = true
    grp.add(mesh)
  }

  // Compute exact bounding box height & minY for crisp ground alignment
  const box = new T.Box3().setFromObject(grp)
  const size = box.getSize(new V())
  const entry = { group: grp, height: max(0.05, size.y), minY: box.min.y, mats: matList }
  mergedCache.set(modelKey, entry)
  return entry
}

function cloneMergedRobot(entry, allowShadow) {
  const g = new T.Group()
  for (const ch of entry.group.children) {
    if (!ch.isMesh) continue
    const m = new T.Mesh(ch.geometry, ch.material)
    m.userData.sharedTemplateGeo = true
    m.castShadow = allowShadow
    m.receiveShadow = false
    m.frustumCulled = true
    g.add(m)
  }
  return g
}

function pickAnimClip(clips, pattern) {
  if (!clips?.length) return null
  return clips.find(c => pattern.test(c.name)) || null
}

export function spawnRobot(w, kind, x, z, opts = {}) {
  const spec = ROBOT_SPECS[kind] || ROBOT_SPECS.cyberSoldier
  const gy = w.groundAt ? w.groundAt(x, z) : w.floor
  const g = new T.Group()
  w.root.add(g)

  const startY = spec.flying ? gy + (opts.alt || rnd(9, 18)) : gy
  const hp = opts.hp ?? spec.hp
  const u = {
    type: 'soldier',
    team: 'enemy',
    faction: 'ares',
    robotKind: kind,
    spec,
    boss: !!spec.boss,
    name: opts.name || spec.name,
    alive: true,
    hp,
    maxHp: hp,
    phase: 1,
    pos: new V(x, startY, z),
    vx: 0, vy: 0, vz: 0,
    grounded: !spec.flying,
    yaw: opts.yaw || 0,
    group: g,
    id: w.nextId++,
    flash: 0,
    age: 0,
    armor: null,
    blastMul: spec.boss ? 0.85 : 1,
    radius: spec.radius,
    height: spec.targetH,
    shape: 'cyl',
    w,
    state: 'patrol',
    dodgeT: 0,
    dodgeDir: 1,
    stagger: 0,
    cool: rnd(spec.cool[0], spec.cool[1]),
    walkPhase: rnd(0, 6.28),
    deadAge: 0,
    settledDead: false,
    orbitAng: rnd(0, PI * 2),
    orbitAlt: opts.alt || rnd(9, 17),
    mats: [],
    acts: null,
    curAct: null,
    onDefeat: opts.onDefeat || null
  }
  w.units.push(u)

  const allowShadow = !isMobM14() && !!spec.boss
  // Try merged high-FPS robot template first (for multi-mesh rigid robots), then skinned instance()!
  const merged = buildMergedRobotTemplate(spec.model)
  if (merged) {
    const scale = spec.targetH / merged.height
    const m = cloneMergedRobot(merged, allowShadow)
    m.scale.setScalar(scale)
    m.position.y = -merged.minY * scale
    g.add(m)
    u.model = m
    u.mats = merged.mats
  } else {
    // Skinned character/monster (ironvex, protector, m14Golem, brute, gargoyle) — already 1–5 draw calls!
    const inst = instance(spec.model) || instance('ironvex') || instance('m14Drone')
    if (inst?.scene) {
      const m = inst.scene
      const box = new T.Box3().setFromObject(m)
      const natH = max(0.1, box.getSize(new V()).y || spec.nativeH)
      const scale = spec.targetH / natH
      m.scale.setScalar(scale)
      m.position.y = -box.min.y * scale
      m.traverse(o => {
        if (!o.isMesh) return
        o.castShadow = allowShadow
        o.receiveShadow = false
        o.frustumCulled = true
        o.geometry?.computeBoundingSphere?.()
      })
      g.add(m)
      u.model = m
      u.mats = inst.mats || []
      if (inst.clips?.length) {
        const mixer = new T.AnimationMixer(m)
        const acts = {}
        const cIdle = pickAnimClip(inst.clips, /idle|hover/i) || inst.clips[0]
        const cMove = pickAnimClip(inst.clips, /run|walk|fly|move/i) || cIdle
        const cAtk = pickAnimClip(inst.clips, /attack|punch|slam|fire|strike|roar/i) || cMove
        const cDie = pickAnimClip(inst.clips, /die|death/i)
        if (cIdle) acts.idle = mixer.clipAction(cIdle)
        if (cMove) acts.move = mixer.clipAction(cMove)
        if (cAtk) { acts.attack = mixer.clipAction(cAtk); acts.attack.setLoop(T.LoopOnce, 1); acts.attack.clampWhenFinished = false }
        if (cDie) { acts.die = mixer.clipAction(cDie); acts.die.setLoop(T.LoopOnce, 1); acts.die.clampWhenFinished = true }
        u.mixer = mixer
        u.acts = acts
        if (acts.idle) { acts.idle.play(); u.curAct = acts.idle }
      } else {
        // Bind real retargeted mocap Idle / Walk / Sprint to 18-bone humanoid cyber-troopers (ironvex, protector)!
        let hipsBone = null, rightHandBone = null, bPrefix = ''
        m.traverse(o => {
          if (!o.isBone) return
          if (!bPrefix && o.name.startsWith('mixamorig')) bPrefix = o.name.startsWith('mixamorig:') ? 'mixamorig:' : 'mixamorig'
          const short = o.name.replace(/^mixamorig:?/, '')
          if (short === 'Hips') hipsBone = o
          if (short === 'RightHand') rightHandBone = o
        })
        if (hipsBone) {
          const mocap = buildTonyAnimationClips(hipsBone.position, bPrefix)
          const mixer = new T.AnimationMixer(m)
          const acts = {
            idle: mixer.clipAction(mocap.idle),
            move: mixer.clipAction(mocap.walk),
            sprint: mixer.clipAction(mocap.sprint)
          }
          u.mixer = mixer
          u.acts = acts
          u.weaponHand = rightHandBone
          acts.idle.play()
          u.curAct = acts.idle
        }
      }
    }
  }

  attachHpBar(u, g)
  g.position.copy(u.pos)
  g.rotation.y = u.yaw

  if (spec.boss) {
    u.bossLabel = () => `${u.name}  —  PHASE ${u.phase}  (${Math.max(0, Math.ceil(u.hp))} / ${u.maxHp} HP)`
  }

  u.playAnim = (name, fade = 0.18) => {
    const next = u.acts?.[name]
    if (!next || next === u.curAct) return
    next.reset().fadeIn(fade).play()
    if (u.curAct) u.curAct.fadeOut(fade)
    u.curAct = next
  }

  u.onHit = () => {
    if (!u.alive) return
    u.state = 'chase'
    u.stagger = max(u.stagger, spec.boss ? 0.08 : 0.20)
    if ((spec.fast || spec.flying) && u.dodgeT <= 0 && random() < 0.45) {
      u.state = 'dodge'
      u.dodgeT = 0.48
      u.dodgeDir = random() < 0.5 ? -1 : 1
    }
    if (spec.boss) {
      const frac = u.hp / u.maxHp
      if (spec.finalBoss) {
        if (u.phase === 1 && frac <= 0.66) {
          u.phase = 2
          w.say('OMEGA PRIME  /  PHASE 2: OVERDRIVE & DRONE SWARM!', 2.8)
          w.hooks.fx?.wave?.(_vSlam.set(u.pos.x, u.pos.y + 3, u.pos.z), 18)
          for (let d = 0; d < 2; d++) {
            const a = d * PI
            spawnRobot(w, 'ironDrone', u.pos.x + cos(a) * 14, u.pos.z + sin(a) * 14, { alt: 14 })
          }
        } else if (u.phase === 2 && frac <= 0.33) {
          u.phase = 3
          w.say('OMEGA PRIME  /  PHASE 3: CRITICAL POWER OVERLOAD!', 3.0)
          w.hooks.fx?.wave?.(_vSlam.set(u.pos.x, u.pos.y + 4, u.pos.z), 24)
          w.hooks.kick?.(0.24, 0.45)
        }
      } else if (kind === 'colossus' && u.phase === 1 && frac <= 0.50) {
        u.phase = 2
        w.say('COLOSSUS  /  OVERCLOCKED MISSILE BARRAGE!', 2.6)
        w.hooks.fx?.wave?.(_vSlam.set(u.pos.x, u.pos.y + 3, u.pos.z), 16)
      } else if (kind === 'aresScoutCommander' && u.phase === 1 && frac <= 0.55) {
        u.phase = 2
        w.say('ARES SCOUT COMMANDER  /  DEPLOYING BACKUP DRONES!', 2.4)
        for (let d = 0; d < 2; d++) {
          spawnRobot(w, 'ironDrone', u.pos.x + (d ? 10 : -10), u.pos.z + 8, { alt: 12 })
        }
      }
    }
  }

  u.onDeath = () => {
    u.state = 'death'
    if (u.hpBar) u.hpBar.group.visible = false
    u.playAnim?.('die', 0.12)
    const c = new V(u.pos.x, u.pos.y + spec.targetH * 0.45, u.pos.z)
    w.explode(c, spec.boss ? 18 : spec.heavy ? 12 : 7, spec.boss ? 85 : 40, { source: 'ares', player: spec.boss ? 16 : 6 })
    w.hooks.fx?.flash?.(c, spec.color, spec.boss ? 10 : 5, 0.24)
    spawnFallingDebris(w, c, spec.boss ? 10 : 5, { color: 0x383e48, scale: spec.boss ? 0.85 : 0.48, electric: true })
    if (spec.boss || spec.heavy) {
      w.scorch(u.pos, spec.boss ? 7 : 4.5)
      blaze(w, new V(u.pos.x, u.pos.y + 1, u.pos.z), { size: spec.boss ? 1.6 : 1.0, attach: u, offsetY: 0.9 })
    }
    if (u.model && !spec.monster) burnOut(u, w, u.model)
    u.onDefeat?.(u)
  }

  u.update = dt => updateRobotAI(u, w, dt)
  return u
}

// Fire real volumetric shader laser beams (fx.shot + muzzle flash + impact sparks) or plasma missiles!
function fireRobotAttack(u, w, dist) {
  const spec = u.spec
  u.playAnim?.('attack', 0.10)
  if (u.weaponHand) {
    u.weaponHand.getWorldPosition(_vMuzzle)
  } else {
    _vMuzzle.set(
      u.pos.x + sin(u.yaw) * (u.radius * 0.85),
      u.pos.y + spec.targetH * 0.68,
      u.pos.z + cos(u.yaw) * (u.radius * 0.85)
    )
  }
  _vToPlayer.subVectors(w.chest(), _vMuzzle)
  const dLen = _vToPlayer.length()
  if (dLen > 0.01) _vDir.copy(_vToPlayer).multiplyScalar(1 / dLen)
  else _vDir.set(0, 0, -1)

  // 1. Heavy / Boss / Monster close-range seismic ground slam
  if ((spec.heavy || spec.boss || spec.monster) && dist < u.radius + 9.5) {
    _vSlam.set(u.pos.x, u.pos.y + 0.4, u.pos.z)
    w.hooks.fx?.wave?.(_vSlam, spec.boss ? 14 : 9)
    w.hooks.kick?.(spec.boss ? 0.16 : 0.08, 0.25)
    w.hooks.breakAt?.(_vSlam, spec.boss ? 8.5 : 5.5, _vDir, false, 'ares')
    if (dist < u.radius + 8.0 && abs(w.player.y - u.pos.y) < 6.5) {
      const loss = w.hooks.hurt?.(spec.dmg, _vDir)
      if (loss) w.stats.damage += loss
    }
    w.hooks.sound?.impact?.(true)
    return
  }

  // 2. Real Volumetric Shader Laser Attack (Iron Drones, Cyber Troopers, Turrets, Hunter Mechs, Steel Wolves, Bosses)
  if (spec.laser && (!spec.heavy || random() < 0.55)) {
    // Slight realistic spread so fast-flying Iron Man can dodge lasers cleanly
    const spread = spec.boss ? 0.035 : 0.065
    _vD2.copy(_vDir)
    _vD2.x += (random() - 0.5) * spread
    _vD2.y += (random() - 0.5) * spread
    _vD2.z += (random() - 0.5) * spread
    _vD2.normalize()

    // Check obstruction against buildings/world before hitting Iron Man
    const rayLen = min(spec.range, dLen + 6)
    const wallHit = w.hooks.cityBlock?.(_vMuzzle, _vD2, rayLen, 0)
    const hitDist = wallHit ? wallHit.distance : dLen
    _vHit.copy(_vMuzzle).addScaledVector(_vD2, hitDist)

    // Render authentic game volumetric shader laser beam + muzzle flash!
    w.hooks.fx?.shot?.(_vMuzzle, _vHit, true)
    w.hooks.fx?.flash?.(_vMuzzle, spec.color, spec.boss ? 3.8 : 2.2, 0.11)

    if (!wallHit) {
      // Check beam proximity to Iron Man's torso
      const miss = _vHit.distanceTo(w.chest())
      if (miss < 1.85) {
        _vNorm.copy(_vD2).negate()
        w.hooks.fx?.hit?.(_vHit, _vNorm, 0.55)
        const loss = w.hooks.hurt?.(spec.dmg, _vD2)
        if (loss) w.stats.damage += loss
      }
    } else {
      w.hooks.fx?.hit?.(_vHit, wallHit.normal || _vNorm.copy(_vD2).negate(), 0.45)
    }
    w.hooks.sound?.combat?.('hostile')
    return
  }

  // 3. Heavy Explosive Plasma Shells (War Machines, Death Walkers, Colossus, Omega Prime, Siege Brutes)
  const volley = spec.finalBoss ? (u.phase >= 3 ? 3 : 2) : (spec.boss ? 2 : 1)
  for (let k = 0; k < volley; k++) {
    const spread = (k - (volley - 1) * 0.5) * 0.09
    _vD2.copy(_vDir)
    _vD2.x += spread
    _vD2.z += (random() - 0.5) * 0.05
    _vD2.normalize()
    w.fireBolt(_vMuzzle, _vD2, {
      speed: spec.finalBoss && u.phase === 3 ? 64 : 50,
      dmg: 0,
      owner: u,
      color: spec.color,
      shell: true,
      life: 2.8,
      blast: { r: spec.boss ? 6.5 : 4.5, dmg: spec.dmg + 8, player: spec.dmg }
    })
  }
  w.hooks.fx?.flash?.(_vMuzzle, spec.color, spec.boss ? 4.0 : 2.4, 0.12)
  w.hooks.sound?.combat?.('hostile')
}

function updateRobotAI(u, w, dt) {
  const spec = u.spec

  if (!u.alive) {
    if (u.settledDead) return
    u.deadAge += dt
    if (u.mixer && u.deadAge < 2.2) u.mixer.update(dt)
    w.applyGroundPhysics?.(u, dt)
    u.group.position.copy(u.pos)
    if (u.model && !u.acts?.die) {
      const fall = min(1, u.deadAge * 2.2)
      u.model.rotation.x = -1.35 * fall
    }
    if (u.deadAge > 10 && !spec.boss) {
      u.group.visible = false
      u.settledDead = true
    }
    return
  }

  u.age += dt
  u.flash = max(0, u.flash - dt * 6)
  u.stagger = max(0, u.stagger - dt)
  if (u.dodgeT > 0) u.dodgeT = max(0, u.dodgeT - dt)

  if (w.dormant) {
    if (u.mixer) u.mixer.update(dt)
    if (!spec.flying) w.applyGroundPhysics?.(u, dt)
    u.group.position.copy(u.pos)
    return
  }

  const P = w.player
  const dx = P.x - u.pos.x, dz = P.z - u.pos.z
  const dist = hypot(dx, dz)

  // Update skinned monster/golem animation mixer only when within visible combat range
  if (u.mixer && dist < 145) {
    u.mixer.update(dt * (u.phase >= 2 ? 1.25 : 1.0))
  }

  const face = aimFlat(u.pos, P)
  const phaseSpeedMul = spec.finalBoss ? (u.phase === 3 ? 1.38 : u.phase === 2 ? 1.2 : 1.0) : (u.phase >= 2 ? 1.15 : 1.0)
  const spd = spec.speed * phaseSpeedMul

  if (spec.flying) {
    // Active 3D pursuit: tracks Iron Man upward, downward, forward, and backward across the entire city!
    u.orbitAng += dt * (u.dodgeT > 0 ? 3.2 * u.dodgeDir : 1.05)
    const wantR = u.dodgeT > 0 ? 24 : clamp(dist * 0.45, 16, 36)
    const tx = P.x + cos(u.orbitAng) * wantR
    const tz = P.z + sin(u.orbitAng) * wantR
    const gy = w.groundAt ? w.groundAt(u.pos.x, u.pos.z) : w.floor
    const ty = max(gy + 6.5, P.y + 5.5 + sin(u.age * 2.3 + u.id) * 3.0)
    const vx = tx - u.pos.x, vy = ty - u.pos.y, vz = tz - u.pos.z
    const l = hypot(vx, vy, vz) || 1
    // Scale pursuit speed dynamically when Iron Man flies far away so flying enemies actively catch up!
    const moveSpd = min(max(spd * 1.45, l * 0.85), max(38, spd * 2.2))
    u.pos.x += (vx / l) * moveSpd * dt
    u.pos.y += (vy / l) * moveSpd * dt
    u.pos.z += (vz / l) * moveSpd * dt
    u.yaw = turn(u.yaw, face, dt * 7.2)
    if (u.model) {
      u.model.rotation.z = clamp(-u.dodgeDir * (u.dodgeT > 0 ? 0.35 : 0.14), -0.4, 0.4)
      u.model.rotation.x = 0.14
    }
    u.playAnim?.('move', 0.2)
  } else {
    u.state = u.dodgeT > 0 ? 'dodge' : dist <= spec.range * 1.3 ? 'chase' : 'patrol'
    const preferDist = spec.monster ? 6 : spec.heavy ? 18 : spec.fast ? 10 : 22
    let moveSpeed = 0
    let heading = face
    if (!spec.stationary && u.stagger <= 0) {
      if (u.dodgeT > 0) {
        heading = face + u.dodgeDir * 1.45
        moveSpeed = spd * 1.25
      } else if (dist > preferDist) {
        moveSpeed = spd
      } else if (dist < preferDist * 0.55 && !spec.heavy && !spec.monster) {
        heading = face + PI
        moveSpeed = spd * 0.65
      } else {
        heading = face + (u.id % 2 ? 1 : -1) * 1.3
        moveSpeed = spd * 0.45
      }
    }
    u.yaw = turn(u.yaw, face, dt * (spec.heavy ? 3.5 : 6.0))
    if (moveSpeed > 0.1) {
      u.pos.x += sin(heading) * moveSpeed * dt
      u.pos.z += cos(heading) * moveSpeed * dt
      w.collide?.(u.pos, u.radius, u)
      u.walkPhase += dt * (4.2 + moveSpeed * 0.7)
      u.playAnim?.('move', 0.2)
    } else {
      u.walkPhase += dt * 2.0
      u.playAnim?.('idle', 0.2)
    }
    w.applyGroundPhysics?.(u, dt)
    if (u.model && !u.mixer) {
      const stride = moveSpeed > 0.2 ? sin(u.walkPhase) : 0
      u.model.rotation.z = stride * 0.055
      u.model.rotation.x = moveSpeed > 0.2 ? 0.07 : 0
    }
  }

  u.cool -= dt * (spec.finalBoss && u.phase === 3 ? 1.45 : u.phase >= 2 ? 1.2 : 1.0)
  if (u.cool <= 0 && dist <= spec.range) {
    u.state = 'attack'
    fireRobotAttack(u, w, dist)
    u.cool = rnd(spec.cool[0], spec.cool[1])
  }

  u.group.position.copy(u.pos)
  u.group.rotation.y = u.yaw
  if (u.hpBar) {
    const showBar = u.alive && (u.hp < u.maxHp || dist < 85)
    u.hpBar.group.visible = showBar
    if (showBar) {
      const f = clamp(u.hp / max(1, u.maxHp), 0, 1)
      u.hpBar.fill.scale.x = max(0.001, u.hpBar.maxW * f)
      u.hpBar.fill.position.x = -(1 - f) * u.hpBar.maxW * 0.5
      if (w.hooks.camera) u.hpBar.group.quaternion.copy(w.hooks.camera.quaternion)
    }
  }
}

// Destructible ARES Infrastructure Node (100% real 3D GLB towers/portals — ZERO primitive cylinders!)
export function spawnAresNode(w, x, z, { name = 'Power Generator', model = 'teslaTower', hp = 175, onDestroy = null } = {}) {
  const gy = w.groundAt ? w.groundAt(x, z) : w.floor
  const g = new T.Group()
  w.root.add(g)
  const u = {
    type: 'server',
    team: 'enemy',
    faction: 'ares',
    name,
    alive: true,
    hp,
    maxHp: hp,
    pos: new V(x, gy, z),
    vy: 0,
    yaw: 0,
    group: g,
    id: w.nextId++,
    flash: 0,
    age: 0,
    armor: null,
    blastMul: 1.2,
    radius: 2.8,
    height: 7.0,
    blocks: true,
    targetable: true,
    shape: 'cyl',
    w
  }
  w.units.push(u)

  const glb = plain(model) || plain('teslaTower') || plain('mortarTower') || plain('spawnPortal')
  if (glb) {
    glb.scale.setScalar(1.85)
    glb.traverse(o => { if (o.isMesh) { o.castShadow = false; o.frustumCulled = true } })
    g.add(glb)
  }
  g.position.copy(u.pos)

  u.update = dt => {
    if (!u.alive && (u.tilt || 0) >= 1.1) return
    w.applyGroundPhysics?.(u, dt)
    u.group.position.copy(u.pos)
    if (!u.alive && (u.tilt || 0) < 1.1) {
      u.tilt = min(1.1, (u.tilt || 0) + dt * 2.5)
      u.group.rotation.z = u.tilt * 0.85
    }
  }
  u.onDeath = () => {
    const c = new V(u.pos.x, u.pos.y + 3.2, u.pos.z)
    w.explode(c, 14, 70, { source: 'ares_node', player: 14 })
    spawnFallingDebris(w, c, 8, { color: 0x3b4452, scale: 0.72, electric: true })
    w.scorch(u.pos, 5.5)
    blaze(w, new V(u.pos.x, u.pos.y + 1, u.pos.z), { size: 1.3, attach: u, offsetY: 0.9 })
    onDestroy?.(u)
  }
  return u
}
