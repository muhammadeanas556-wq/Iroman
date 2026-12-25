import * as T from 'three'
import { instance, plain } from '../missions37-assets.js'
import { blaze, burnOut, spawnFallingDebris } from '../missions37-kit.js'

const V = T.Vector3
const { PI, sin, cos, atan2, hypot, min, max, abs, random } = Math
const clamp = (x, a, b) => max(a, min(x, b))
const wrap = a => atan2(sin(a), cos(a))
const turn = (a, b, r) => a + clamp(wrap(b - a), -r, r)
const rnd = (a, b) => a + (b - a) * random()
const aimFlat = (a, b) => atan2(b.x - a.x, b.z - a.z)

// Normalized specs for all Mission 14 Robotic Factions & Bosses using ONLY real supplied GLBs (ZERO Android humanoids!):
//   m14Drone   (rotor-drone.glb):         H=0.22, minY=0.00, 10 clips
//   m14Cyber   (combat-robot-17a943.glb): H=2.30, minY=0.00, 0 clips (procedural mech stride)
//   m14BombBot (bomb-disposal-robot.glb): H=0.88, minY=0.00, 10 clips
//   m14Turret  (pop-up-turret.glb):       H=1.84, minY=0.00, 9 clips
//   m14Hunter  (robot-dog.glb):           H=0.61, minY=0.00, 12 clips
//   m14Wolf    (steel-wolf.glb):          H=1.88, minY=0.00, 12 clips
//   m14Spider  (spider-robot.glb):        H=0.74, minY=0.00, 10 clips
//   m14Mech    (heavy-battle-mech.glb):   H=5.50, minY=0.00, 10 clips
//   m14Golem   (stone-golem.glb):         H=4.01, minY=0.02, 13 clips
export const ROBOT_SPECS = {
  ironDrone: {
    model: 'm14Drone', name: 'Iron Drone', flying: true,
    targetH: 1.65, nativeH: 0.22, yOff: 0, radius: 1.15, hp: 38,
    speed: 14.5, dmg: 7, range: 68, cool: [1.3, 2.0], color: 0x62e8ff, tint: 0xd8f0ff, emissive: 0x38d8ff
  },
  cyberSoldier: {
    model: 'm14Cyber', name: 'Combat Robot', flying: false,
    targetH: 2.75, nativeH: 2.30, yOff: 0, radius: 0.90, hp: 48,
    speed: 5.6, dmg: 8, range: 54, cool: [1.2, 1.9], color: 0xff5a36, tint: 0xd4dbe4, emissive: 0xff3b22
  },
  shockTrooper: {
    model: 'm14BombBot', name: 'Shock Assault Bot', flying: false, fast: true,
    targetH: 2.25, nativeH: 0.88, yOff: 0, radius: 1.15, hp: 56,
    speed: 7.8, dmg: 10, range: 38, cool: [0.95, 1.45], color: 0x4ae8ff, tint: 0xaad8ff, emissive: 0x2ce4ff
  },
  defenseTurret: {
    model: 'm14Turret', name: 'ARES Pop-Up Turret', flying: false, stationary: true,
    targetH: 3.1, nativeH: 1.84, yOff: 0, radius: 1.4, hp: 95,
    speed: 0, dmg: 11, range: 76, cool: [1.1, 1.6], color: 0xff5228, tint: 0xd0d6de, emissive: 0xff3b18
  },
  warMachine: {
    model: 'm14Mech', name: 'War Machine', flying: false, heavy: true,
    targetH: 5.4, nativeH: 5.50, yOff: 0, radius: 2.0, hp: 140,
    speed: 4.2, dmg: 16, range: 78, cool: [1.7, 2.5], color: 0xff6e24, tint: 0x9aa4b2, emissive: 0xff4518
  },
  hunterMech: {
    model: 'm14Hunter', name: 'Hunter Mech', flying: false, fast: true,
    targetH: 2.45, nativeH: 0.61, yOff: 0, radius: 1.25, hp: 74,
    speed: 8.6, dmg: 12, range: 64, cool: [1.1, 1.7], color: 0xffa632, tint: 0xb0bac6, emissive: 0xff8818
  },
  steelWolf: {
    model: 'm14Wolf', name: 'Steel Wolf Predator', flying: false, fast: true,
    targetH: 3.1, nativeH: 1.88, yOff: 0, radius: 1.45, hp: 95,
    speed: 9.2, dmg: 14, range: 52, cool: [1.0, 1.5], color: 0x5ce8ff, tint: 0xc2d4e4, emissive: 0x28c8ff
  },
  deathWalker: {
    model: 'm14Spider', name: 'Death Walker', flying: false, heavy: true,
    targetH: 4.4, nativeH: 0.74, yOff: 0, radius: 2.3, hp: 165,
    speed: 4.5, dmg: 20, range: 50, cool: [1.5, 2.2], color: 0xff3852, tint: 0x7a8290, emissive: 0xff2840
  },
  titanWarMachine: {
    model: 'm14Golem', name: 'TITAN WAR MACHINE', boss: true, flying: false, heavy: true,
    targetH: 9.0, nativeH: 4.01, yOff: -0.02, radius: 3.4, hp: 340,
    speed: 4.6, dmg: 22, range: 92, cool: [1.3, 1.9], color: 0xff7824, tint: 0xc8b8a8, emissive: 0xff5218
  },
  // --- 3 MAJOR BOSSES (ZERO ANDROID HUMANOIDS!) ---
  aresScoutCommander: {
    model: 'm14Wolf', name: 'ARES SCOUT COMMANDER', boss: true, flying: false, fast: true,
    targetH: 4.4, nativeH: 1.88, yOff: 0, radius: 1.85, hp: 280,
    speed: 8.2, dmg: 15, range: 86, cool: [0.95, 1.4], color: 0xff4242, tint: 0xe6c8c8, emissive: 0xff2828
  },
  colossus: {
    model: 'm14Mech', name: 'COLOSSUS', boss: true, flying: false, heavy: true,
    targetH: 8.5, nativeH: 5.50, yOff: 0, radius: 3.2, hp: 520,
    speed: 4.4, dmg: 22, range: 110, cool: [1.3, 1.9], color: 0xff5518, tint: 0xc27060, emissive: 0xff3310
  },
  omegaPrime: {
    model: 'm14Mech', name: 'OMEGA PRIME', boss: true, finalBoss: true, flying: false, heavy: true,
    targetH: 11.4, nativeH: 5.50, yOff: 0, radius: 4.1, hp: 900,
    speed: 5.6, dmg: 26, range: 135, cool: [1.05, 1.55], color: 0xff2644, tint: 0x3b3545, emissive: 0xff1e38
  }
}

function applyFactionLook(scene, spec) {
  const tintC = new T.Color(spec.tint)
  const emC = new T.Color(spec.emissive)
  scene.traverse(o => {
    if (!o.isMesh) return
    o.frustumCulled = false
    for (const m of [].concat(o.material || [])) {
      if (!m) continue
      if (m.color) m.color.multiply(tintC)
      if ('emissive' in m) {
        m.emissive = emC.clone()
        m.emissiveIntensity = spec.boss ? 0.55 : 0.25
      }
      if ('metalness' in m) m.metalness = max(m.metalness || 0, 0.55)
      if ('roughness' in m) m.roughness = min(m.roughness ?? 0.5, 0.42)
    }
  })
}

export function spawnRobot(w, kind, x, z, opts = {}) {
  const spec = ROBOT_SPECS[kind] || ROBOT_SPECS.cyberSoldier
  const inst = instance(spec.model)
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
    state: 'patrol', // idle | patrol | detect | chase | attack | dodge | stagger | death
    dodgeT: 0,
    dodgeDir: 1,
    stagger: 0,
    cool: rnd(spec.cool[0], spec.cool[1]),
    walkPhase: rnd(0, 6.28),
    deadAge: 0,
    orbitAng: rnd(0, PI * 2),
    orbitAlt: opts.alt || rnd(9, 17),
    mats: inst?.mats || [],
    onDefeat: opts.onDefeat || null
  }
  w.units.push(u)

  const scale = spec.targetH / max(0.05, spec.nativeH)
  if (inst?.scene) {
    const m = inst.scene
    m.scale.setScalar(scale)
    m.position.y = (spec.yOff || 0) * scale
    applyFactionLook(m, spec)
    g.add(m)
    u.model = m
    if (inst.clips?.length) {
      const mixer = new T.AnimationMixer(m)
      const clip = inst.clips.find(c => /walk|run|idle|move|fly|hover/i.test(c.name)) || inst.clips[0]
      if (clip) mixer.clipAction(clip).play()
      u.mixer = mixer
    }
  } else {
    // Fallback only for headless Node tests when GLBs are not decoded in DOM
    const box = new T.Mesh(new T.BoxGeometry(spec.radius * 1.4, spec.targetH, spec.radius * 1.4), new T.MeshStandardMaterial({ color: spec.tint }))
    box.position.y = spec.targetH * 0.5
    g.add(box)
    u.model = box
  }

  g.position.copy(u.pos)
  g.rotation.y = u.yaw

  if (spec.boss) {
    u.bossLabel = () => `${u.name}  —  PHASE ${u.phase}  (${Math.max(0, Math.ceil(u.hp))} / ${u.maxHp} HP)`
  }

  u.onHit = info => {
    if (!u.alive) return
    u.state = 'chase'
    u.stagger = max(u.stagger, spec.boss ? 0.10 : 0.24)
    // Shock Troopers & Iron Drones react with tactical evasive dodges!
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
          w.hooks.fx?.wave?.(u.pos.clone().add(new V(0, 3, 0)), 18)
          for (let d = 0; d < 3; d++) {
            const a = d * 2.1
            spawnRobot(w, 'ironDrone', u.pos.x + cos(a) * 14, u.pos.z + sin(a) * 14, { alt: 14 })
          }
        } else if (u.phase === 2 && frac <= 0.33) {
          u.phase = 3
          w.say('OMEGA PRIME  /  PHASE 3: CRITICAL POWER OVERLOAD!', 3.0)
          w.hooks.fx?.wave?.(u.pos.clone().add(new V(0, 4, 0)), 24)
          w.hooks.kick?.(0.24, 0.45)
        }
      } else if (kind === 'colossus' && u.phase === 1 && frac <= 0.50) {
        u.phase = 2
        w.say('COLOSSUS  /  OVERCLOCKED MISSILE BARRAGE!', 2.6)
        w.hooks.fx?.wave?.(u.pos.clone().add(new V(0, 3, 0)), 16)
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
    const c = new V(u.pos.x, u.pos.y + spec.targetH * 0.45, u.pos.z)
    w.explode(c, spec.boss ? 18 : spec.heavy ? 12 : 7, spec.boss ? 85 : 40, { source: 'ares', player: spec.boss ? 16 : 6 })
    w.hooks.fx?.flash?.(c, spec.color, spec.boss ? 11 : 5, 0.25)
    spawnFallingDebris(w, c, spec.boss ? 12 : 6, { color: 0x383e48, scale: spec.boss ? 0.85 : 0.48, electric: true })
    if (spec.boss || spec.heavy) {
      w.scorch(u.pos, spec.boss ? 7 : 4.5)
      blaze(w, new V(u.pos.x, u.pos.y + 1, u.pos.z), { size: spec.boss ? 1.7 : 1.0, attach: u, offsetY: 0.9 })
    }
    if (u.model) burnOut(u, w, u.model)
    u.onDefeat?.(u)
  }

  u.update = dt => updateRobotAI(u, w, dt)
  return u
}

function fireRobotAttack(u, w, dist) {
  const spec = u.spec
  const o = new V(u.pos.x + sin(u.yaw) * (u.radius * 0.8), u.pos.y + spec.targetH * 0.68, u.pos.z + cos(u.yaw) * (u.radius * 0.8))
  const toPlayer = new V().subVectors(w.chest(), o)
  const dir = toPlayer.lengthSq() > 0.01 ? toPlayer.normalize() : new V(0, 0, -1)

  // Heavy / Boss ground shockwave + real city building destruction when close or on heavy slam!
  if ((spec.heavy || spec.boss) && dist < u.radius + 9.5) {
    const slamPt = new V(u.pos.x, u.pos.y + 0.4, u.pos.z)
    w.hooks.fx?.wave?.(slamPt, spec.boss ? 14 : 9)
    w.hooks.kick?.(spec.boss ? 0.16 : 0.08, 0.25)
    w.hooks.breakAt?.(slamPt, spec.boss ? 8.5 : 5.5, dir, false, 'ares')
    if (dist < u.radius + 8.0 && abs(w.player.y - u.pos.y) < 6.5) {
      const loss = w.hooks.hurt?.(spec.dmg, dir)
      if (loss) w.stats.damage += loss
    }
    w.hooks.sound?.impact?.(true)
    return
  }

  // Missile / Explosive barrage for War Machines, Hunter Mechs, Colossus, and Omega Prime (damages city buildings too!)
  if (spec.heavy || u.robotKind === 'hunterMech' || spec.boss) {
    const volley = spec.finalBoss ? (u.phase >= 3 ? 4 : u.phase === 2 ? 3 : 2) : (spec.boss ? 2 : 1)
    for (let k = 0; k < volley; k++) {
      const spread = (k - (volley - 1) * 0.5) * 0.09
      const d2 = dir.clone()
      d2.x += spread; d2.z += (random() - 0.5) * 0.05
      d2.normalize()
      const isExplosive = spec.heavy || u.robotKind === 'hunterMech' || k === 0
      w.fireBolt(o, d2, {
        speed: spec.finalBoss && u.phase === 3 ? 66 : 52,
        dmg: isExplosive ? 0 : spec.dmg,
        owner: u,
        color: spec.color,
        shell: isExplosive,
        life: 3.0,
        blast: isExplosive ? { r: spec.boss ? 6.5 : 4.5, dmg: spec.dmg + 8, player: spec.dmg } : null
      })
    }
    // Damage nearby city facade when heavy cannons fire close to buildings
    if (spec.boss && w.hooks.breakAt && random() < 0.35) {
      w.hooks.breakAt(w.player.clone().addScaledVector(dir, 2), 4.5, dir, false, 'ares')
    }
  } else {
    // Energy projectiles / electric bursts for Iron Drones, Cyber Soldiers, Shock Troopers
    w.fireBolt(o, dir, { speed: 62, dmg: spec.dmg, owner: u, color: spec.color, life: 2.2 })
  }
  w.hooks.fx?.flash?.(o, spec.color, spec.boss ? 4.2 : 2.2, 0.12)
  w.hooks.sound?.combat?.('hostile')
}

function updateRobotAI(u, w, dt) {
  const spec = u.spec
  if (u.mixer && u.alive) u.mixer.update(dt * (u.phase >= 2 ? 1.25 : 1.0))

  if (!u.alive) {
    u.deadAge += dt
    // Fallen flying drones and ground mechs obey real gravity down to the street/crater!
    w.applyGroundPhysics?.(u, dt)
    u.group.position.copy(u.pos)
    if (u.model) {
      const fall = min(1, u.deadAge * 2.2)
      u.model.rotation.x = -1.35 * fall
    }
    if (u.deadAge > 14 && !spec.boss) u.group.visible = false
    return
  }

  u.age += dt
  u.flash = max(0, u.flash - dt * 6)
  u.stagger = max(0, u.stagger - dt)
  if (u.dodgeT > 0) u.dodgeT = max(0, u.dodgeT - dt)

  if (w.dormant) {
    if (!spec.flying) w.applyGroundPhysics?.(u, dt)
    u.group.position.copy(u.pos)
    return
  }

  const P = w.player
  const dx = P.x - u.pos.x, dz = P.z - u.pos.z
  const dist = hypot(dx, dz)
  const face = aimFlat(u.pos, P)
  const phaseSpeedMul = spec.finalBoss ? (u.phase === 3 ? 1.38 : u.phase === 2 ? 1.2 : 1.0) : (u.phase >= 2 ? 1.15 : 1.0)
  const spd = spec.speed * phaseSpeedMul

  if (spec.flying) {
    // Flying Iron Drone: 3D pursuit, orbital strafing around Iron Man, active dodge bursts!
    u.orbitAng += dt * (u.dodgeT > 0 ? 3.2 * u.dodgeDir : 0.95)
    const wantR = u.dodgeT > 0 ? 22 : 16
    const tx = P.x + cos(u.orbitAng) * wantR
    const tz = P.z + sin(u.orbitAng) * wantR
    const gy = w.groundAt ? w.groundAt(u.pos.x, u.pos.z) : w.floor
    const ty = max(gy + 5.5, P.y + 4.5 + sin(u.age * 2.3 + u.id) * 2.5)
    const vx = tx - u.pos.x, vy = ty - u.pos.y, vz = tz - u.pos.z
    const l = Math.hypot(vx, vy, vz) || 1
    const moveSpd = min(spd, l * 2.2)
    u.pos.x += (vx / l) * moveSpd * dt
    u.pos.y += (vy / l) * moveSpd * dt
    u.pos.z += (vz / l) * moveSpd * dt
    u.yaw = turn(u.yaw, face, dt * 6.5)
    if (u.model) {
      u.model.rotation.z = clamp(-u.dodgeDir * (u.dodgeT > 0 ? 0.35 : 0.12), -0.4, 0.4)
      u.model.rotation.x = 0.14
    }
  } else {
    // Ground Robotic Units & Bosses: grounded walk/run/strafe + real collision + zero hopping!
    u.state = u.dodgeT > 0 ? 'dodge' : dist <= spec.range * 1.3 ? 'chase' : 'patrol'
    const preferDist = spec.heavy ? 18 : spec.fast ? 10 : 22
    let moveSpeed = 0
    let heading = face
    if (!spec.stationary && u.stagger <= 0) {
      if (u.dodgeT > 0) {
        heading = face + u.dodgeDir * 1.45
        moveSpeed = spd * 1.25
      } else if (dist > preferDist) {
        moveSpeed = spd
      } else if (dist < preferDist * 0.55 && !spec.heavy) {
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
    } else {
      u.walkPhase += dt * 2.0
    }
    w.applyGroundPhysics?.(u, dt)
    if (u.model && !u.mixer) {
      // Crisp grounded mechanical stride sway (zero floating/hopping!)
      const stride = moveSpeed > 0.2 ? sin(u.walkPhase) : 0
      u.model.rotation.z = stride * 0.055
      u.model.rotation.x = moveSpeed > 0.2 ? 0.08 : 0
    }
  }

  // Combat firing & attack cadence
  u.cool -= dt * (spec.finalBoss && u.phase === 3 ? 1.45 : u.phase >= 2 ? 1.2 : 1.0)
  if (u.cool <= 0 && dist <= spec.range) {
    u.state = 'attack'
    fireRobotAttack(u, w, dist)
    u.cool = rnd(spec.cool[0], spec.cool[1])
  }

  u.group.position.copy(u.pos)
  u.group.rotation.y = u.yaw
}

// Destructible ARES Infrastructure Node (Power Generators, Drone Command Centers, Central Power Reactors)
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

  const glb = plain(model)
  if (glb) {
    glb.scale.setScalar(1.85)
    g.add(glb)
  } else {
    const core = new T.Mesh(new T.CylinderGeometry(1.5, 1.8, 6.5, 8), new T.MeshStandardMaterial({ color: 0x35485c, emissive: 0xff2c38, emissiveIntensity: 0.6 }))
    core.position.y = 3.25
    g.add(core)
  }
  g.position.copy(u.pos)

  u.update = dt => {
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
    w.hooks.fx?.flash?.(c, 0xff4040, 10, 0.28)
    w.scorch(u.pos, 5.5)
    burnOut(u, w, u.group)
    spawnFallingDebris(w, c, 9, { color: 0x323b48, scale: 0.65, electric: true })
    blaze(w, new V(u.pos.x, u.pos.y + 1.0, u.pos.z), { size: 1.35, attach: u, offsetY: 1.0 })
    w.say(name + ' DESTROYED!', 2.2)
    onDestroy?.(u)
  }
  return u
}
