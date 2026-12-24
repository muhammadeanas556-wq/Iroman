import * as T from 'three'
import { breachArt } from '../invasion33-art.js'
import { PORTAL_Y } from '../altitude36.js'
import * as K from '../missions37-kit.js'
import * as Monsters from '../missions37-monsters.js'
import { cloneAvengerModel } from './assets.js'
import { createAIAvengers } from './ai-avengers.js'
import { createBattlefieldDestruction } from './destruction.js'
import { createGeminiDirector } from './gemini-director.js'
import { detectDeviceProfile } from '../device-tier.js'
import { createCharacterAnimator } from '../char-animator.js'

const V = T.Vector3
const { sin, cos, atan2, hypot, min, max, random, PI } = Math
const portalPos = new V(-62, PORTAL_Y, 0)

function tintUltronChrome(unit, accentHex = 0xff2838) {
  if (!unit?.group) return
  unit.group.traverse(o => {
    if (!o.isMesh) return
    const arr = Array.isArray(o.material) ? o.material : [o.material]
    const next = arr.map(m => {
      if (!m) return m
      const c = m.clone()
      c.color = new T.Color(0x8894a6)
      if ('metalness' in c) c.metalness = 0.85
      if ('roughness' in c) c.roughness = 0.28
      if ('emissive' in c) {
        c.emissive = new T.Color(accentHex)
        c.emissiveIntensity = 0.55
      }
      return c
    })
    o.material = Array.isArray(o.material) ? next : next[0]
  })
}

function spawnUltronUnit(w, cls, x, z, route) {
  const specs = {
    standard: { monster: 'nyxarion', hp: 30, scale: 1.0, color: 0xff3040, name: 'Ultron Sentry' },
    fast:     { monster: 'aetherion', hp: 30, scale: 0.96, color: 0xff6230, name: 'Ultron Striker' },
    heavy:    { monster: 'umbraxon', hp: 50, scale: 1.08, color: 0xff1e38, name: 'Ultron Heavy' },
    large:    { monster: 'ironvex', hp: 75, scale: 1.12, color: 0xff2255, name: 'Ultron Juggernaut' },
    prime:    { monster: 'doomreaver', hp: 100, scale: 1.0, color: 0xff1128, name: 'Ultron Prime Overlord', boss: true }
  }
  const sp = specs[cls] || specs.standard
  const u = Monsters.monster(w, sp.monster, x, z, { route, hp: sp.hp, name: sp.name, boss: !!sp.boss })
    || Monsters.monster(w, 'demon', x, z, { route, hp: sp.hp, name: sp.name })
    || K.soldier(w, x, z, { route, role: cls === 'heavy' ? 'heavy' : 'rifle' })
  u.hp = sp.hp
  u.maxHp = sp.hp
  u.name = sp.name
  u.ultronClass = cls
  if (sp.boss) u.boss = true
  if (u.group && sp.scale !== 1.0) u.group.scale.multiplyScalar(sp.scale)
  tintUltronChrome(u, sp.color)
  return u
}

// Massive Flying Leviathan Warship (reuses the Invasion capital warship silhouette + glowing weak points!)
function spawnLeviathan(w, center) {
  const g = new T.Group()
  g.name = 'FlyingLeviathan'
  const armorMat = new T.MeshStandardMaterial({ color: 0x3b3f4a, metalness: 0.82, roughness: 0.32 })
  const finMat = new T.MeshStandardMaterial({ color: 0x6c6558, metalness: 0.65, roughness: 0.42 })
  const coreMat = new T.MeshBasicMaterial({ color: 0x52e6ff, toneMapped: false })

  // Segmented armored whale-like Leviathan hull
  const segs = []
  for (let i = 0; i < 8; i++) {
    const r = (1 - Math.abs(i - 2.5) / 6.5) * 4.2 + 1.4
    const seg = new T.Mesh(new T.CylinderGeometry(r * 0.85, r, 5.2, 10).rotateX(PI / 2), armorMat)
    seg.position.set(0, 0, -i * 4.4)
    g.add(seg)
    segs.push(seg)
    if (i % 2 === 1) {
      for (const s of [-1, 1]) {
        const fin = new T.Mesh(new T.BoxGeometry(r * 1.9, 0.55, 3.2), finMat)
        fin.position.set(s * r * 1.15, 0, -i * 4.4)
        fin.rotation.z = s * 0.25
        g.add(fin)
      }
    }
  }
  // Glowing weak-point energy cores along dorsal spine
  const cores = []
  for (const zOff of [-3, -12, -22]) {
    const c = new T.Mesh(new T.SphereGeometry(1.55, 12, 10), coreMat.clone())
    c.position.set(0, 3.4, zOff)
    g.add(c)
    cores.push(c)
  }

  const u = {
    type: 'leviathan',
    team: 'enemy',
    alive: true,
    boss: true,
    name: 'CHITAURI LEVIATHAN',
    hp: 100,
    maxHp: 100,
    radius: 9.5,
    height: 8.5,
    shape: 'cyl',
    pos: new V(center.x - 65, w.floor + 46, center.z - 55),
    yaw: 0,
    angle: 0,
    group: g,
    id: w.nextId++,
    flash: 0,
    age: 0,
    fireT: 1.6,
    blastMul: 1,
    targetable: true,
    bossLabel() { return `CHITAURI LEVIATHAN  —  ${Math.max(0, Math.ceil(this.hp))} / ${this.maxHp} HP` }
  }
  g.position.copy(u.pos)
  w.root.add(g)
  w.units.push(u)

  u.update = dt => {
    if (!u.alive) return
    u.age += dt
    u.flash = max(0, u.flash - dt * 5)
    u.angle += dt * 0.34
    const gx = center.x + cos(u.angle) * 78
    const gz = center.z + sin(u.angle) * 68
    const gy = w.floor + 36 + sin(u.age * 1.1) * 7
    const dx = gx - u.pos.x, dy = gy - u.pos.y, dz = gz - u.pos.z
    const d = hypot(dx, dy, dz)
    if (d > 0.2) {
      const step = min(d, 22 * dt)
      u.pos.x += (dx / d) * step; u.pos.y += (dy / d) * step; u.pos.z += (dz / d) * step
      u.yaw = atan2(dx, dz)
    }
    for (let i = 0; i < segs.length; i++) {
      segs[i].position.x = sin(u.age * 2.6 - i * 0.55) * (0.4 + i * 0.16)
    }
    for (const c of cores) c.scale.setScalar(0.92 + 0.18 * sin(u.age * 7) + u.flash * 0.35)
    g.position.copy(u.pos)
    g.rotation.y = u.yaw

    u.fireT -= dt
    if (u.fireT <= 0) {
      u.fireT = 2.1
      const tgt = w.chest()
      const dir = tgt.clone().sub(u.pos).normalize()
      w.fireBolt(u.pos.clone(), dir, { speed: 52, dmg: 12, owner: u, color: 0x52e6ff, shell: true, life: 3.5, blast: { r: 6.5, dmg: 26, player: 14 } })
      w.hooks.fx?.flash(u.pos, 0x52e6ff, 5.0, 0.16)
    }
  }
  u.onDeath = () => {
    w.explode(u.pos.clone(), 24, 90, { source: 'leviathan', player: 0 })
    g.visible = false
    w.say('LEVIATHAN DESTROYED!', 2.6)
  }
  return u
}

// LOKI — Main Villain Boss using supplied 3D model (av-loki.glb):
// Horned helmet, green & gold armor, magic scepter, teleportation, illusion decoys, emerald attacks!
function spawnLokiBoss(w, x, z, center) {
  const g = new T.Group()
  g.name = 'LokiBoss'
  const built = cloneAvengerModel('loki')
  let lokiMesh = null
  if (built?.scene) {
    // Imposing Boss scale (1.65x -> ~3.26m tall, clearly visible & well-proportioned vs Avengers, 18-bone rigged!)
    built.scene.scale.setScalar(1.65)
    g.add(built.scene)
    lokiMesh = built.scene
  } else {
    const body = new T.Mesh(new T.CapsuleGeometry(0.55, 1.9, 6, 12), new T.MeshStandardMaterial({ color: 0x125a32, metalness: 0.45, roughness: 0.35 }))
    body.position.y = 1.65
    g.add(body)
    lokiMesh = body
  }
  const lokiAnim = createCharacterAnimator(g, lokiMesh, { role: 'loki', forwardSign: 1, height: 3.3 })
  // Glowing green scepter energy halo + mystic ring
  const aura = new T.Mesh(
    new T.TorusGeometry(1.9, 0.08, 8, 28).rotateX(PI / 2),
    new T.MeshBasicMaterial({ color: 0x2cff7a, transparent: true, opacity: 0.72, toneMapped: false })
  )
  aura.position.y = 0.18
  g.add(aura)

  const u = {
    type: 'loki',
    team: 'enemy',
    alive: true,
    boss: true,
    name: 'LOKI — GOD OF MISCHIEF',
    hp: 100,
    maxHp: 100,
    radius: 1.65,
    height: 3.3,
    shape: 'cyl',
    pos: new V(x, w.groundAt ? w.groundAt(x, z) : w.floor, z),
    anim: lokiAnim,
    yaw: 0,
    phase: 1,
    teleportT: 5.5,
    illusionT: 7.5,
    fireT: 1.2,
    decoys: [],
    group: g,
    id: w.nextId++,
    flash: 0,
    age: 0,
    blastMul: 1,
    targetable: true,
    bossLabel() { return `LOKI  —  ${Math.max(0, Math.ceil(this.hp))} / ${this.maxHp} HP` }
  }
  g.position.copy(u.pos)
  w.root.add(g)
  w.units.push(u)

  function spawnIllusionDecoy() {
    if (u.decoys.filter(d => d.alive).length >= 2) return
    const ang = random() * PI * 2
    const dx = u.pos.x + cos(ang) * 10
    const dz = u.pos.z + sin(ang) * 10
    const dg = new T.Group()
    const clone = cloneAvengerModel('loki')
    if (clone?.scene) {
      clone.scene.scale.setScalar(1.32)
      clone.scene.traverse(o => {
        if (!o.isMesh) return
        for (const m of [].concat(o.material)) {
          if (!m) continue
          m.transparent = true
          m.opacity = 0.58
          if ('emissive' in m) { m.emissive = new T.Color(0x28ff7a); m.emissiveIntensity = 0.85 }
        }
      })
      dg.add(clone.scene)
    }
    const dec = {
      type: 'loki_illusion', team: 'enemy', alive: true, hp: 35, maxHp: 35,
      radius: 1.2, height: 2.6, shape: 'cyl', pos: new V(dx, w.floor, dz),
      group: dg, id: w.nextId++, flash: 0, age: 0, blastMul: 1, targetable: true
    }
    dg.position.copy(dec.pos)
    w.root.add(dg)
    w.units.push(dec)
    u.decoys.push(dec)
    dec.update = dt => {
      if (!dec.alive) return
      dec.age += dt
      dg.rotation.y += dt * 1.4
      if (dec.age > 9) { dec.alive = false; dg.visible = false }
    }
    dec.onDeath = () => {
      w.hooks.fx?.flash(dec.pos.clone().add(new V(0, 1.5, 0)), 0x35ff88, 5.0, 0.2)
      dg.visible = false
    }
  }

  u.onHit = () => {
    lokiAnim.hit(false)
    const f = u.hp / u.maxHp
    if (u.phase === 1 && f < 0.65) {
      u.phase = 2
      w.say('LOKI: "Kneel before your king!"  /  Illusions & Teleportation active!', 2.8)
      spawnIllusionDecoy()
    } else if (u.phase === 2 && f < 0.32) {
      u.phase = 3
      w.say('LOKI FINAL PHASE  /  Emerald Scepter Overdrive!', 2.8)
      spawnIllusionDecoy()
      spawnIllusionDecoy()
    }
  }

  u.update = dt => {
    if (!u.alive) return
    u.age += dt
    u.flash = max(0, u.flash - dt * 5)
    aura.rotation.z += dt * 2.5
    if (w.dormant) return

    const tgt = w.chest()
    const dx = tgt.x - u.pos.x, dz = tgt.z - u.pos.z
    const dist = hypot(dx, dz)
    u.yaw = atan2(dx, dz)

    // Strafe & hover slightly during Phase 2/3
    const strafeAng = u.yaw + (sin(u.age * 0.9) >= 0 ? 1.25 : -1.25)
    const spd = dist > 32 ? 13 : dist < 12 ? -8 : 9
    u.pos.x += sin(dist > 32 ? u.yaw : strafeAng) * spd * dt
    u.pos.z += cos(dist > 32 ? u.yaw : strafeAng) * spd * dt
    const gy = w.groundAt ? w.groundAt(u.pos.x, u.pos.z) : w.floor
    const targetY = gy + (u.phase >= 2 ? 4.5 + sin(u.age * 2.2) * 1.6 : 0.15)
    u.pos.y += (targetY - u.pos.y) * min(1, dt * 4.5)
    if (u.phase === 1 && u.pos.y < gy) u.pos.y = gy
    g.position.copy(u.pos)
    g.rotation.y = u.yaw
    lokiAnim.update(dt, { alive: u.alive, speed: Math.abs(spd), flying: u.phase >= 2, yaw: u.yaw })

    // Teleportation
    u.teleportT -= dt
    if (u.teleportT <= 0) {
      u.teleportT = u.phase === 3 ? 4.2 : 6.2
      w.hooks.fx?.flash(u.pos.clone().add(new V(0, 1.5, 0)), 0x2eff80, 6.5, 0.22)
      const a = random() * PI * 2
      u.pos.set(center.x + cos(a) * 26, w.floor + 2, center.z + sin(a) * 26)
      w.hooks.fx?.flash(u.pos.clone().add(new V(0, 1.5, 0)), 0x2eff80, 6.5, 0.22)
      w.hooks.sound?.combat('field')
    }

    // Illusions
    u.illusionT -= dt
    if (u.illusionT <= 0) {
      u.illusionT = u.phase === 3 ? 6.5 : 9.5
      spawnIllusionDecoy()
    }

    // Scepter magic bolts & Emerald Nova
    u.fireT -= dt
    if (u.fireT <= 0) {
      u.fireT = u.phase === 3 ? 0.55 : u.phase === 2 ? 0.8 : 1.05
      lokiAnim.trigger('cast', 0.42, 'right')
      const o = u.pos.clone().add(new V(0, 2.5, 0))
      const dir = tgt.clone().sub(o).normalize()
      w.fireBolt(o, dir, { speed: 62, dmg: 9, owner: u, color: 0x35ff84, life: 2.8 })
      w.hooks.fx?.flash(o, 0x35ff84, 2.5, 0.1)
      w.hooks.sound?.combat('hostile')
    }
  }

  u.onDeath = () => {
    for (const d of u.decoys) { d.alive = false; if (d.group) d.group.visible = false }
    w.explode(u.pos.clone().add(new V(0, 1.5, 0)), 18, 0, { source: 'loki', player: 0 })
    g.visible = false
    w.say('LOKI DEFEATED! The portal collapses — Avengers victorious!', 3.6)
  }
  return u
}

export const ageOfUltron13 = {
  id: 'age_of_ultron',
  title: 'Age of Ultron',
  location: 'New York Invasion  /  Avengers Crossover',
  inCity: true,
  alwaysOpen: true,
  needsHeroSelect: true,
  assets: ['fireDragon', 'forestGolem', 'doomreaver', 'voidNemesis', 'aetherion', 'protector', 'ironvex', 'umbraxon', 'auric', 'nyxarion', 'scoutTank', 'rocketTruck', 'vtolJet', 'stealthJet'],
  introSeconds: 3.0,
  origin: [0, 0, 0],
  briefing: 'Loki has opened the sky portal over Manhattan while Ultron\'s robotic army storms the streets. Choose your Avenger, fight alongside the AI Avengers team, destroy the Flying Leviathan, and defeat Loki!',
  outro: 'Loki is defeated, the Ultron army is shattered, and the New York rift has closed. Avengers Assemble!',
  objectives: [
    { id: 'stage1', kind: 'main', text: 'Stage 1: Repel Chitauri invaders across Manhattan', max: 14 },
    { id: 'stage2', kind: 'main', text: 'Stage 2: Destroy Ultron Robot waves across all zones', max: 14, hidden: true },
    { id: 'stage3', kind: 'main', text: 'Stage 3: Bring down the Flying Leviathan', max: 1, hidden: true },
    { id: 'stage4', kind: 'main', text: 'Stage 4: Defeat Loki — God of Mischief', max: 1, hidden: true }
  ],
  statRows: w => [
    ['Selected Avenger', w.s?.heroName || 'Iron Man'],
    ['Stages Cleared', `${w.s?.stage || 1} / 4`],
    ['Aliens & Ultron Defeated', String(w.stats.kills)]
  ],

  build(w) {
    const hw = detectDeviceProfile()
    const isLowOrMobile = hw.tier === 'low' || hw.isMobile
    const zones = [
      { name: 'Midtown Avenue', x: 0, z: 255 },
      { name: 'West Plaza', x: -110, z: 195 },
      { name: 'East Intersection', x: 110, z: 215 },
      { name: 'North Bridge Approach', x: 0, z: 125 }
    ]
    const stage1Target = isLowOrMobile ? 18 : 24
    const stage2Target = isLowOrMobile ? 18 : 24
    w.obj('stage1').max = stage1Target
    w.obj('stage2').max = stage2Target

    const S = {
      stage: 1,
      wave: 1,
      heroId: w.selectedHeroId || 'ironman',
      heroName: w.selectedHeroName || 'Iron Man',
      zones,
      stage1Target,
      stage2Target,
      chitauri: [],
      ultron: [],
      leviathan: null,
      loki: null,
      portalArt: null,
      aiSquad: null,
      destruction: null,
      age: 0
    }
    w.s = S
    w.bounds = { x0: -850, x1: 850, z0: -1250, z1: 850 }

    // Clone the Invasion sky portal atmosphere using invasion33-art.js (read-only reuse, zero edits to original Invasion!)
    try {
      S.portalArt = breachArt(w.root, portalPos, w.hooks)
      S.portalArt.start()
    } catch {}

    // Seed visible Manhattan street destruction (craters, smoking taxis, broken barriers, rubble) across all 4 zones!
    S.destruction = createBattlefieldDestruction(w, {
      cityGround: w.hooks.cityGround,
      breakAt: w.hooks.breakAt,
      debris: w.hooks.debris
    })
    S.destruction.seedInitialStreetDamage(zones)
    w.destruction = S.destruction

    // Spawn the 5 independent AI Avengers teammates spread across the 4 Manhattan combat zones!
    S.aiSquad = createAIAvengers(w, S.heroId, {
      getIronManClone: w.hooks.getIronManClone,
      cityGround: w.hooks.cityGround,
      zones,
      destruction: S.destruction
    })

    // LOKI IS VISIBLY PRESENT FROM STAGE 1! He commands the invasion above Midtown Avenue with emerald aura & attacks,
    // shielded until Stage 4 when he descends for the final showdown!
    S.loki = spawnLokiBoss(w, 0, 232, new V(0, 0, 255))
    S.loki.invuln = true
    S.loki.pos.y = w.floor + 11.5
    S.loki.group.position.copy(S.loki.pos)

    // Stage 1: Large multi-zone Alien & Monster Invasion across all 4 city sectors + Oversized 100 HP Boss + Tanks & Fighter Jets!
    const alienKinds = ['protector', 'aetherion', 'voidNemesis', 'auric', 'umbraxon', 'ironvex', 'demon', 'gargoyle']
    for (let i = 0; i < stage1Target; i++) {
      const zObj = zones[i % zones.length]
      const ang = (i * 2.39996) % (PI * 2)
      const rad = 10 + (i % 4) * 7
      const x = zObj.x + cos(ang) * rad
      const z = zObj.z + sin(ang) * rad
      const kind = alienKinds[i % alienKinds.length]
      const u = (i === 0 ? Monsters.bossMonster(w, 'forestGolem', zObj.x + 18, zObj.z - 14, { name: 'Forest Guardian Golem', hp: 100 }) : null)
        || (i === 5 ? Monsters.bossMonster(w, 'doomreaver', zObj.x - 20, zObj.z + 12, { name: 'Velkaroth Doomreaver', hp: 100 }) : null)
        || Monsters.monster(w, kind, x, z, { route: [[x, z], [zObj.x, zObj.z + 18]] })
        || K.soldier(w, x, z, { route: [[x, z], [zObj.x, zObj.z + 18]], role: 'heavy' })
      S.chitauri.push(u)
    }
    // Armored vehicles & aerial fighter jet support over Manhattan!
    K.apc(w, -82, 215, { route: [[-82, 215], [-25, 235], [-82, 260]], variant: 'scout' })
    K.apc(w, 82, 215, { route: [[82, 215], [25, 235], [82, 260]], variant: 'rocket' })
    K.allyJet(w, -135, 62, 220, { name: 'Avengers VTOL-1', center: new V(0, 0, 225), radius: 150, alt: 62, phase: 0, hp: 240 })

    // Gemini AI Tactical Battle Director (low-frequency 12s cycle, zero per-frame lag, secure proxy + local fallback)
    S.director = createGeminiDirector({ onCallout: msg => w.say?.(msg, 2.8) })
    w.director = S.director

    w.phase = 'STAGE 1 · MANHATTAN UNDER SIEGE'
    return { pos: new V(0, 0, 316), yaw: 0 }
  },

  onStart(w) {
    w.say('AVENGERS ASSEMBLE! Loki commands the alien army across 4 Manhattan zones!', 3.4)
  },

  update(w, dt) {
    const S = w.s
    if (!S) return
    S.age += dt
    if (S.portalArt) {
      try { S.portalArt.paint([], S.age, 0, false, [], [], [], { charge: 0 }, 'medium') } catch {}
    }
    S.destruction?.update(dt, S.age)
    S.director?.update(dt, w, S.stage)
    S.aiSquad?.update(dt, w.player, S.age)

    // Keep Loki visibly commanding above Midtown during Stages 1-3
    if (S.loki && S.loki.alive && S.stage < 4) {
      w.mark(S.loki.pos.clone().add(new V(0, 3.6, 0)), 'LOKI (COMMANDING)', 'side')
    }

    // Stage 1 -> Stage 2: Ultron Robot Assault across all 4 Manhattan zones!
    const s1Dead = S.chitauri.filter(u => !u.alive).length
    w.progress('stage1', s1Dead)
    if (S.stage === 1 && s1Dead >= S.chitauri.length) {
      w.complete('stage1')
      S.stage = 2; S.wave = 2
      w.phase = 'STAGE 2 · ULTRON ROBOT ASSAULT'
      w.reveal('stage2')
      w.say('ULTRON ARMY DEPLOYING ACROSS MANHATTAN! Destroy all Ultron waves!', 3.2)
      const classes = ['standard', 'fast', 'heavy', 'standard', 'large', 'fast', 'heavy']
      const w1Count = Math.ceil(S.stage2Target / 2)
      for (let i = 0; i < w1Count; i++) {
        const zObj = S.zones[i % S.zones.length]
        const x = zObj.x + ((i % 3) - 1) * 14
        const z = zObj.z + (i % 2 ? 12 : -12)
        S.ultron.push(spawnUltronUnit(w, classes[i % classes.length], x, z, [[x, z], [zObj.x, zObj.z + 24]]))
      }
    }

    // Stage 2 Wave 2 reinforcement + transition to Stage 3 (Flying Leviathan!)
    if (S.stage === 2) {
      const deadU = S.ultron.filter(u => !u.alive).length
      w.progress('stage2', deadU)
      const w1Count = Math.ceil(S.stage2Target / 2)
      if (S.wave === 2 && deadU >= w1Count && S.ultron.length < S.stage2Target) {
        S.wave = 3
        w.say('ULTRON WAVE 2! Heavy Juggernauts & Prime Drones across the city!', 3.0)
        const wave2 = ['fast', 'heavy', 'large', 'prime', 'standard', 'heavy', 'prime']
        const remain = S.stage2Target - S.ultron.length
        for (let i = 0; i < remain; i++) {
          const zObj = S.zones[i % S.zones.length]
          const x = zObj.x + ((i % 3) - 1) * 15
          const z = zObj.z + (i % 2 ? -14 : 14)
          S.ultron.push(spawnUltronUnit(w, wave2[i % wave2.length], x, z, [[x, z], [zObj.x, zObj.z + 28]]))
        }
      }
      if (S.ultron.length >= S.stage2Target && deadU >= S.stage2Target) {
        w.complete('stage2')
        S.stage = 3; S.wave = 4
        w.phase = 'STAGE 3 · LEVIATHAN ATTACK'
        w.reveal('stage3')
        S.leviathan = spawnLeviathan(w, new V(0, 0, 255))
        w.boss = S.leviathan
        w.say('FLYING LEVIATHAN ENTERING MANHATTAN! Strike its glowing cores!', 3.4)
      }
    }

    // Stage 3 -> Stage 4: Loki Drops Shield & Descends for Final Boss Fight!
    if (S.stage === 3 && S.leviathan) {
      if (S.leviathan.alive) {
        w.mark(S.leviathan.pos.clone().add(new V(0, 5, 0)), 'LEVIATHAN', 'main')
      } else {
        w.progress('stage3', 1)
        w.complete('stage3')
        S.stage = 4; S.wave = 5
        w.phase = 'STAGE 4 · LOKI BOSS FIGHT'
        w.reveal('stage4')
        if (!S.loki || !S.loki.alive) {
          S.loki = spawnLokiBoss(w, 0, 252, new V(0, 0, 255))
        }
        S.loki.invuln = false
        S.loki.pos.set(0, w.floor + 2, 252)
        S.loki.group.position.copy(S.loki.pos)
        w.boss = S.loki
        w.say('LOKI\'S SHIELD IS DOWN! Defeat the God of Mischief!', 3.4)
      }
    }

    // Stage 4: Loki Boss
    if (S.stage === 4 && S.loki) {
      if (S.loki.alive) {
        w.mark(S.loki.pos.clone().add(new V(0, 3.6, 0)), 'LOKI', 'main')
      } else {
        w.progress('stage4', 1)
        w.complete('stage4')
        w.boss = null
      }
    }

    // Update Mission 13 dedicated HUD
    w.hooks.updateMission13Hud?.({
      stageText: w.phase,
      waveText: `WAVE ${S.wave}`,
      teammates: S.aiSquad?.statusList() || []
    })
  },

  cleanup(w) {
    w.s?.aiSquad?.dispose?.()
    w.s?.portalArt?.dispose?.()
    w.s?.destruction?.dispose?.()
  },

  isComplete: w => !!w.obj('stage4')?.done
}
