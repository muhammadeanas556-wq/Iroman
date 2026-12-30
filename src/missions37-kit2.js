import * as T from 'three'
import * as K from './missions37-kit.js'
import { instance, plain, hasModel } from './missions37-assets.js'
import { createCharacterAnimator } from './char-animator.js'
import { createSubmarineMesh } from './submarine-mesh.js'
const V = T.Vector3
const { PI, sin, cos, atan2, hypot, min, max, abs, random } = Math
const clamp = (x, a, b) => max(a, min(x, b))
const wrap = a => atan2(sin(a), cos(a))
const turn = (a, b, r) => a + clamp(wrap(b - a), -r, r)
const rnd = (a, b) => a + (b - a) * random()
const aimFlat = (a, b) => atan2(b.x - a.x, b.z - a.z)

const unitBox = new T.BoxGeometry(1, 1, 1)
const unitCyl = new T.CylinderGeometry(1, 1, 1, 16)
const unitSphere = new T.SphereGeometry(1, 14, 10)
const unitCone = new T.ConeGeometry(1, 1, 12)
const unitTorus = new T.TorusGeometry(1, 0.08, 10, 32)

function base(w, type, o) {
  const g = new T.Group(); g.name = type
  const u = {
    type, team: 'enemy', alive: true, hp: o.hp, maxHp: o.hp, radius: o.radius, height: o.height,
    shape: 'cyl', pos: new V(), yaw: 0, group: g, id: w.nextId++, flash: 0, age: 0,
    armor: null, blastMul: 1, targetable: true, ...o
  }
  w.root.add(g); w.units.push(u)
  return u
}

// ---- Biome grounds & environmental structures ------------------------------------------
export function snowGround(w, sx, sz, cx = 0, cz = 0) {
  const m = new T.Mesh(unitBox, K.triMat('snowG', 0xdde8f2, 'sand', { scale: .08, rough: .88, metal: .04 }))
  m.scale.set(sx, 40, sz); m.position.set(cx, w.floor - 20, cz); m.receiveShadow = true; w.root.add(m)
  w.addSolid(cx - sx / 2, w.floor - 40, cz - sz / 2, cx + sx / 2, w.floor, cz + sz / 2, { walk: false, mesh: m, ground: true })
  return m
}

export function mountainGround(w, sx, sz, cx = 0, cz = 0) {
  const m = new T.Mesh(unitBox, K.triMat('alpineG', 0x677a58, 'sand', { scale: .09, rough: .95, metal: 0 }))
  m.scale.set(sx, 40, sz); m.position.set(cx, w.floor - 20, cz); m.receiveShadow = true; w.root.add(m)
  w.addSolid(cx - sx / 2, w.floor - 40, cz - sz / 2, cx + sx / 2, w.floor, cz + sz / 2, { walk: false, mesh: m, ground: true })
  return m
}

export function waterPlane(w, sx, sz, cx = 0, cz = 0, color = 0x164462) {
  const m = new T.Mesh(unitBox, K.mat('water_' + color, color, .22, .45, { transparent: true, opacity: .88 }))
  m.scale.set(sx, 2, sz); m.position.set(cx, w.floor - 1.05, cz); m.receiveShadow = true; w.root.add(m)
  return m
}

export function citadelGround(w, sx, sz, cx = 0, cz = 0) {
  const m = new T.Mesh(unitBox, K.triMat('obsidianG', 0x181c22, 'asphalt', { scale: .09, rough: .72, metal: .35 }))
  m.scale.set(sx, 40, sz); m.position.set(cx, w.floor - 20, cz); m.receiveShadow = true; w.root.add(m)
  w.addSolid(cx - sx / 2, w.floor - 40, cz - sz / 2, cx + sx / 2, w.floor, cz + sz / 2, { walk: false, mesh: m, ground: true })
  // Glowing emerald & molten arcane rings etched across the arena floor!
  const runeM = new T.MeshBasicMaterial({ color: 0x2cff82, transparent: true, opacity: .42, side: T.DoubleSide, depthWrite: false, toneMapped: false })
  const lavaM = new T.MeshBasicMaterial({ color: 0xff4e16, transparent: true, opacity: .55, side: T.DoubleSide, depthWrite: false, toneMapped: false })
  for (const r of [24, 52, 86]) {
    const ring = new T.Mesh(unitTorus, r === 52 ? lavaM : runeM)
    ring.rotation.x = PI / 2; ring.scale.set(r, r, .3); ring.position.set(cx, w.floor + .08, cz); w.root.add(ring)
  }
  return m
}

// ---- Destructible industrial facility using real supplied 3D GLB models (NO procedural boxes/cylinders!) ----
const FACTORY_MODELS = ['oilRig', 'secretLab', 'dockyard', 'prisonCompound', 'armyBase']
const _facBox = new T.Box3(), _facSize = new V(), _facCenter = new V()
export function factory(w, x, z, { name = 'Command Facility', hp = 260, model = null, yaw = 0, targetSpan = 22, onDeath = null } = {}) {
  const pickKey = model || FACTORY_MODELS.find(k => hasModel(k))
    ? (model && hasModel(model) ? model : FACTORY_MODELS.filter(k => hasModel(k))[(w.nextId || 0) % Math.max(1, FACTORY_MODELS.filter(k => hasModel(k)).length)])
    : null
  const u = base(w, 'factory', { w, hp, radius: 7.5, height: 12, shape: 'cyl', name, blocks: true, blastMul: .85 })
  u.pos.set(x, w.floor, z); u.group.position.copy(u.pos); u.group.rotation.y = yaw
  const mats = []
  let placed = false
  if (pickKey && hasModel(pickKey)) {
    const g = plain(pickKey)
    if (g) {
      // Normalize horizontal footprint to targetSpan so industrial GLBs never overlap roads/buildings
      _facBox.setFromObject(g)
      _facBox.getSize(_facSize)
      const maxHoriz = max(_facSize.x, _facSize.z, 0.1)
      const sc = clamp(targetSpan / maxHoriz, 0.08, 1.8)
      g.scale.setScalar(sc)
      g.updateMatrixWorld(true)
      _facBox.setFromObject(g)
      _facBox.getSize(_facSize)
      _facBox.getCenter(_facCenter)
      // Center on (x, z) and sit base flush on w.floor
      g.position.set(-_facCenter.x, -_facBox.min.y, -_facCenter.z)
      g.traverse(o => {
        if (!o.isMesh) return
        o.castShadow = true
        o.receiveShadow = true
        o.frustumCulled = true
        o.userData.sharedTemplateGeo = true
        if (o.material) {
          o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone()
          o.userData.clonedMats = true
          for (const m of [].concat(o.material)) {
            if (!m) continue
            if ('emissive' in m) { m.emissive = new T.Color(0xff6a1a); m.emissiveIntensity = 0 }
            mats.push(m)
          }
        }
      })
      u.group.add(g)
      u.model = g
      u.radius = clamp(max(_facSize.x, _facSize.z) * 0.42, 4.5, 10.5)
      u.height = clamp(_facSize.y, 6, 26)
      placed = true
    }
  }
  if (!placed) {
    // Fallback to the real supplied Invasion Server Relay structure (never ugly primitive cylinders!)
    const relay = K.createInvasionRelayRef ? K.createInvasionRelayRef(false) : null
    if (relay) {
      relay.mesh.scale.setScalar(0.55)
      u.group.add(relay.mesh)
      u.relay = relay
      u.radius = 4.8; u.height = 30
    } else {
      u.radius = 5.5; u.height = 10
    }
  }
  u.mats = mats
  u.update = dt => {
    if (!u.alive) return
    u.relay?.tick?.(w.time)
    if (u.flash > 0) {
      u.flash = max(0, u.flash - dt * 5)
      for (const m of mats) if (m.emissive) m.emissiveIntensity = u.flash * 1.15
    }
  }
  u.onDeath = () => {
    u.group.visible = false
    w.explode(new V(x, w.floor + min(8, u.height * 0.45), z), 16, 110, { source: 'factory', player: 22 })
    w.scorch(u.pos, max(7, u.radius * 1.1)); K.blaze(w, new V(x, w.floor + 1, z), { size: 1.5 })
    onDeath?.(u)
  }
  return u
}

export function missileSilo(w, x, z, { name = 'Launch Silo', hp = 160, launchTime = 300, onLaunch = null } = {}) {
  const u = base(w, 'silo', { w, hp, radius: 5, height: 18, blocks: true, blastMul: 1.1, name, timer: launchTime, launched: false })
  u.pos.set(x, w.floor, z); u.group.position.copy(u.pos)
  const rocket = new T.Group(); u.group.add(rocket); u.rocket = rocket
  if (hasModel('landingBooster')) {
    const sc = plain('landingBooster')
    if (sc) {
      const box = new T.Box3().setFromObject(sc), sz = box.getSize(new V())
      sc.scale.setScalar(18 / max(sz.y, 0.1))
      sc.updateMatrixWorld(true)
      const b2 = new T.Box3().setFromObject(sc), c2 = b2.getCenter(new V())
      sc.position.set(-c2.x, -b2.min.y, -c2.z)
      sc.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.sharedTemplateGeo = true } })
      rocket.add(sc)
    }
  } else {
    K.C(K.palette.conc(), 4.6, 3.4, 0, 1.7, 0, u.group)
    K.C(K.palette.steel(), 1.35, 14, 0, 7, 0, rocket)
    K.part(unitCone, K.palette.red(), 1.4, 3.6, 1.4, 0, 15.8, 0, rocket)
  }
  K.S(K.palette.hot(), 1.1, 0, .8, 0, rocket)
  u.update = dt => {
    if (!u.alive || u.launched) return
    if (w.dormant) return
    u.timer -= dt
    if (u.timer < 25) rocket.position.y = max(0, (25 - u.timer) * .35)
    if (u.timer <= 0) {
      u.launched = true; u.group.visible = false; onLaunch?.(u)
    }
  }
  u.onDeath = () => {
    u.group.visible = false
    w.explode(new V(x, w.floor + 6, z), 18, 140, { source: 'silo', player: 26 })
    w.scorch(u.pos, 8); K.blaze(w, new V(x, w.floor + 1, z), { size: 1.6 })
  }
  return u
}

const ANTENNA_KEYS = ['commsSatellite', 'spaceTelescope', 'landingBooster']
export function reactor(w, x, y, z, { name = 'Power Core', hp = 120, color = 0x4ce8ff, radius = 4.2, height = 8, modelKey = null } = {}) {
  const u = base(w, 'reactor', { w, hp, radius, height, blocks: true, blastMul: 1.25, name })
  u.pos.set(x, w.floor + y, z); u.group.position.copy(u.pos)
  const flashMats = []
  let usedGlb = false
  const chosen = (modelKey && hasModel(modelKey)) ? modelKey : ANTENNA_KEYS.filter(k => hasModel(k))[(u.id || 0) % max(1, ANTENNA_KEYS.filter(k => hasModel(k)).length)]
  if (chosen && hasModel(chosen)) {
    const sc = plain(chosen)
    if (sc) {
      const box = new T.Box3().setFromObject(sc), sz = box.getSize(new V())
      const s = max(height, radius * 1.8) / max(sz.x, sz.y, sz.z, 0.1)
      sc.scale.setScalar(s)
      sc.updateMatrixWorld(true)
      const b2 = new T.Box3().setFromObject(sc), c2 = b2.getCenter(new V())
      sc.position.set(-c2.x, -b2.min.y, -c2.z)
      sc.traverse(o => {
        if (!o.isMesh) return
        o.castShadow = false; o.receiveShadow = true; o.userData.sharedTemplateGeo = true
        if (o.material) {
          o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone()
          o.userData.clonedMats = true
          for (const m of [].concat(o.material)) {
            if (m && 'emissive' in m) { m.emissive = new T.Color(color); m.emissiveIntensity = 0.2; flashMats.push(m) }
          }
        }
      })
      u.group.add(sc)
      usedGlb = true
    }
  }
  const coreM = new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.8, roughness: .2, metalness: .5 })
  if (!usedGlb) {
    K.C(K.palette.steel(), radius * .9, 1.4, 0, .7, 0, u.group)
    K.C(coreM, radius * .55, height * .72, 0, height * .46, 0, u.group)
    K.C(K.palette.steel(), radius * .85, 1.1, 0, height * .88, 0, u.group)
  }
  const ring = new T.Mesh(unitTorus, new T.MeshBasicMaterial({ color, toneMapped: false }))
  ring.scale.setScalar(radius * .85); ring.position.y = height * .48; ring.rotation.x = PI / 2; u.group.add(ring)
  u.ring = ring; u.coreM = coreM; u.flashMats = flashMats
  u.update = dt => {
    if (!u.alive) return
    ring.rotation.z += dt * 1.8
    const pulse = 0.25 + 0.15 * sin(w.time * 6 + u.id) + (u.flash || 0) * 2
    coreM.emissiveIntensity = 1.4 + .6 * sin(w.time * 6 + u.id) + (u.flash || 0) * 2
    for (const m of flashMats) m.emissiveIntensity = pulse
    u.flash = max(0, u.flash - dt * 5)
  }
  u.onDeath = () => {
    u.group.visible = false
    w.explode(new V(u.pos.x, u.pos.y + height * .5, u.pos.z), 15, 110, { source: 'reactor', player: 22 })
    K.blaze(w, u.pos.clone(), { size: 1.4 })
  }
  return u
}

export function jammer(w, x, z, { name = 'Energy-Field Generator', hp = 200, range = 68 } = {}) {
  const u = reactor(w, x, 0, z, { name, hp, color: 0xb04cff, radius: 3.4, height: 9 })
  u.type = 'jammer'; u.range = range
  const dome = new T.Mesh(unitSphere, new T.MeshBasicMaterial({ color: 0xa64dff, transparent: true, opacity: .12, side: T.DoubleSide, depthWrite: false, wireframe: true }))
  dome.scale.setScalar(range); u.group.add(dome); u.dome = dome
  return u
}

export function teslaGate(w, x, y, z, { r = 11 } = {}) {
  const g = new T.Group(); g.position.set(x, w.floor + y, z); w.root.add(g)
  const m = new T.MeshBasicMaterial({ color: 0x3cf0ff, transparent: true, opacity: .88, toneMapped: false })
  const tor = new T.Mesh(unitTorus, m); tor.scale.setScalar(r); g.add(tor)
  for (const s of [-1, 1]) K.C(K.palette.steel(), .7, y + 2, s * r, -y / 2, 0, g)
  const gate = { pos: new V(x, w.floor + y, z), r, group: g, cool: 0 }
  w.effects.push({ group: g, update(dt, t) {
    gate.cool = max(0, gate.cool - dt)
    tor.rotation.z += dt * 1.6
    m.opacity = gate.cool > 0 ? .25 : .7 + .25 * sin(t * 7)
  }})
  return gate
}

// ---- Friendly Naval Destroyer, Nuclear Plant & Power Stations --------------------------
export function friendlyShip(w, x, z, { name = 'Allied Destroyer', hp = 1400 } = {}) {
  const u = base(w, 'ship', { w, team: 'ally', hp, radius: 22, height: 16, shape: 'box', name, blocks: true, targetable: false })
  u.pos.set(x, w.floor, z); u.group.position.copy(u.pos)
  K.B(K.mat('navy', 0x4c5a68, .5, .55), 14, 5, 48, 0, 2.2, 0, u.group)
  K.B(K.mat('navyTop', 0x627384, .45, .55), 9, 8, 16, 0, 8.5, -4, u.group)
  K.C(K.palette.steel(), .4, 10, 0, 15, -4, u.group)
  K.B(K.mat('allyBeacon', 0x5cf0ff, .2, 0, { emissive: 0x5cf0ff, emissiveIntensity: 2 }), 2, 1.2, 2, 0, 20, -4, u.group)
  u.min = new V(x - 7, w.floor, z - 24); u.max = new V(x + 7, w.floor + 14, z + 24)
  u.solid = w.addSolid(u.min.x, w.floor, u.min.z, u.max.x, u.max.y, u.max.z, { walk: true, owner: u })
  u.onHit = () => { if (w.time - (u.warnT || -9) > 4) { u.warnT = w.time; w.say(name + ' taking damage (' + Math.max(0, Math.round(100 * u.hp / u.maxHp)) + '%)', 2.2) } }
  u.onDeath = () => { w.explode(new V(x, w.floor + 6, z), 24, 0, { source: 'ship', player: 0 }); K.blaze(w, new V(x, w.floor + 4, z), { size: 2.5 }) }
  return u
}

export function nuclearPlant(w, x, z, { name = 'Nuclear Reactor Plant', hp = 1500 } = {}) {
  const u = base(w, 'plant', { w, team: 'ally', hp, radius: 20, height: 26, shape: 'box', name, blocks: true, targetable: false })
  u.pos.set(x, w.floor, z); u.group.position.copy(u.pos)
  K.C(K.palette.conc(), 11, 22, -16, 11, -8, u.group)
  K.C(K.palette.conc(), 11, 22, 16, 11, -8, u.group)
  K.S(K.palette.conc(), 13, 0, 6, 8, u.group)
  const bM = new T.MeshStandardMaterial({ color: 0x5cf0ff, emissive: 0x4ce8ff, emissiveIntensity: 1.4 })
  K.B(bM, 26, 1.2, 26, 0, 14, 4, u.group)
  u.min = new V(x - 24, w.floor, z - 18); u.max = new V(x + 24, w.floor + 22, z + 20)
  u.solid = w.addSolid(u.min.x, w.floor, u.min.z, u.max.x, u.max.y, u.max.z, { walk: true, owner: u })
  u.onHit = () => { if (w.time - (u.warnT || -9) > 4) { u.warnT = w.time; w.say(name + ' integrity ' + Math.max(0, Math.round(100 * u.hp / u.maxHp)) + '%', 2.2) } }
  u.onDeath = () => { w.explode(new V(x, w.floor + 12, z), 28, 0, { source: 'plant', player: 0 }); K.blaze(w, new V(x, w.floor + 6, z), { size: 3 }) }
  return u
}

export function powerStation(w, x, z, { name = 'City Power Station', hp = 450 } = {}) {
  const u = base(w, 'power', { w, team: 'ally', hp, radius: 7, height: 10, shape: 'box', name, blocks: true, targetable: false })
  u.pos.set(x, w.floor, z); u.group.position.copy(u.pos)
  K.B(K.palette.steel(), 12, 6, 12, 0, 3, 0, u.group)
  const gM = new T.MeshStandardMaterial({ color: 0x4ce8ff, emissive: 0x4ce8ff, emissiveIntensity: 1.6 })
  for (const sx of [-3.5, 3.5]) K.C(gM, 1.1, 8, sx, 6, 0, u.group)
  u.min = new V(x - 6, w.floor, z - 6); u.max = new V(x + 6, w.floor + 10, z + 6)
  u.solid = w.addSolid(u.min.x, w.floor, u.min.z, u.max.x, u.max.y, u.max.z, { walk: true, owner: u })
  u.onDeath = () => { w.explode(new V(x, w.floor + 4, z), 14, 0, { source: 'power', player: 0 }); K.blaze(w, new V(x, w.floor + 2, z), { size: 1.6 }) }
  return u
}

// ---- Flying Enemy Battlesuits & Fighter Jets -------------------------------------------
export function battlesuit(w, x, y, z, { name = 'Enemy Battlesuit', hp = 175, speed = 20, color = 0x3b4e3c } = {}) {
  const u = base(w, 'battlesuit', { w, hp, radius: 4.8, height: 8.3, blocks: false, targetable: true, name, speed, rest: rnd(.6, 1.5), bob: rnd(0, 6) })
  u.pos.set(x, w.floor + y, z); u.group.position.copy(u.pos)
  const m = new T.MeshStandardMaterial({ color, roughness: .35, metalness: .72, emissive: 0xff6a2a, emissiveIntensity: 0 })
  const bodyG = new T.Group(); bodyG.scale.setScalar(3.2); u.group.add(bodyG)
  K.B(m, 1.1, 1.3, .75, 0, 1.5, 0, bodyG)
  K.S(m, .38, 0, 2.35, 0, bodyG)
  K.B(K.palette.lamp(), .45, .14, .2, 0, 2.38, .35, bodyG)
  for (const s of [-1, 1]) {
    K.B(m, .42, 1.1, .42, s * .8, 1.45, .1, bodyG)
    K.B(m, .45, 1.1, .45, s * .32, .55, 0, bodyG)
    K.C(K.palette.hot(), .22, .5, s * .32, -.15, 0, bodyG)
  }
  u.update = dt => {
    if (!u.alive) return
    u.age += dt; u.flash = max(0, u.flash - dt * 5); m.emissiveIntensity = u.flash * 1.4
    if (w.dormant) return
    const tgt = w.chest()
    const goal = tgt.clone().add(new V(sin(w.time * 1.1 + u.bob) * 24, 9 + sin(w.time * 2 + u.bob) * 4, cos(w.time * 1.1 + u.bob) * 24))
    const d = goal.sub(u.pos), l = d.length()
    if (l > 1) u.pos.addScaledVector(d.multiplyScalar(1 / l), min(l, u.speed * dt))
    u.pos.y = max(w.floor + 5, u.pos.y)
    u.yaw = turn(u.yaw, aimFlat(u.pos, tgt), dt * 4)
    u.group.position.copy(u.pos); u.group.rotation.y = u.yaw
    u.rest -= dt
    if (u.rest <= 0 && u.pos.distanceTo(tgt) < 110) {
      u.rest = rnd(1.0, 1.8)
      const o = u.pos.clone().add(new V(sin(u.yaw) * 3.8, 4.8, cos(u.yaw) * 3.8))
      w.fireBolt(o, tgt.clone().sub(o).normalize(), { speed: 68, dmg: 7, owner: u, color: 0xff6230, life: 2.2 })
      w.hooks.sound?.combat('hostile')
    }
  }
  u.onDeath = () => { w.explode(u.pos.clone().add(new V(0, 1.3, 0)), 9, 45, { source: 'battlesuit', player: 14 }); u.group.visible = false }
  return u
}

const JET_FALLBACKS = ['multiroleFighter', 'crescentShip', 'scoutSaucer', 'stealthJet', 'vtolJet']
export function enemyJet(w, x, y, z, { name = 'Stealth Fighter Jet', hp = 80, center, radius = 140, alt = 56, phase = 0, modelKey = 'multiroleFighter' } = {}) {
  const safeAlt = max(alt, 48)
  const u = base(w, 'jet', { w, hp, radius: 4.8, height: 3.2, blocks: false, targetable: true, name, center: center.clone(), radius0: radius, alt: safeAlt, angle: phase, rest: rnd(1, 2) })
  u.pos.set(x, w.floor + max(y, safeAlt), z); u.group.position.copy(u.pos)
  const hull = new T.Group(); u.group.add(hull)
  const chosenKey = hasModel(modelKey) ? modelKey : JET_FALLBACKS.find(k => hasModel(k))
  if (chosenKey) {
    const sc = plain(chosenKey)
    const box = new T.Box3().setFromObject(sc)
    const sz = box.getSize(new T.Vector3())
    const s = 15.0 / max(sz.x, sz.z, 0.01)
    sc.scale.setScalar(s)
    sc.updateMatrixWorld(true)
    const box2 = new T.Box3().setFromObject(sc)
    sc.position.set(-(box2.min.x + box2.max.x) * 0.5, -box2.min.y, -(box2.min.z + box2.max.z) * 0.5)
    sc.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.userData.sharedTemplateGeo = true } })
    hull.add(sc)
  }
  K.C(K.palette.hot(), .42, 1.5, 0, 1.2, -6.5, hull).rotation.x = PI / 2
  u.update = dt => {
    if (!u.alive) return
    u.age += dt; u.angle += dt * .34
    const nx = u.center.x + cos(u.angle) * u.radius0, nz = u.center.z + sin(u.angle) * u.radius0
    const ny = w.floor + u.alt + sin(w.time * 1.1 + phase) * 6
    u.yaw = atan2(nx - u.pos.x, nz - u.pos.z)
    u.pos.set(nx, ny, nz); u.group.position.copy(u.pos); u.group.rotation.y = u.yaw
    hull.rotation.z = -.28
    if (w.dormant) return
    u.rest -= dt
    if (u.rest <= 0 && u.pos.distanceTo(w.player) < 180) {
      u.rest = rnd(1.5, 2.5)
      const o = u.pos.clone().add(new V(sin(u.yaw) * 4, 0, cos(u.yaw) * 4))
      w.fireBolt(o, w.chest().sub(o).normalize(), { speed: 88, dmg: 8, owner: u, color: 0xff5a22, life: 2.4 })
      w.hooks.fx?.flash(o, 0xff7a2a, 2.2, .08)
    }
  }
  u.onDeath = () => { w.explode(u.pos.clone(), 14, 55, { source: 'jet', player: 14 }); u.group.visible = false }
  return u
}

// ---- Mission 5 Boss: Moving Airborne Spaceship (real supplied battle-cruiser.glb + antenna terminals!) ----
export function flyingFortress(w, x, y, z, { name = 'Aegis-Breaker Capital Ship', hp = 1200, targetZ, speed = 2.8, onReach = null } = {}) {
  const u = base(w, 'fortress', { w, hp, radius: 22, height: 18, blocks: false, targetable: true, boss: true, name, phase: 1, speed, targetZ, onReach, rest: 1.5, weakPoints: [] })
  u.pos.set(x, w.floor + y, z); u.group.position.copy(u.pos)
  const hullM = new T.MeshStandardMaterial({ color: 0x2f353d, roughness: .42, metalness: .72, emissive: 0xff6a2a, emissiveIntensity: 0 })
  const shipMats = []
  const shipKey = hasModel('battleCruiser') ? 'battleCruiser' : (hasModel('cargoHauler') ? 'cargoHauler' : (hasModel('crescentShip') ? 'crescentShip' : null))
  if (shipKey) {
    const sc = plain(shipKey)
    if (sc) {
      const box = new T.Box3().setFromObject(sc), sz = box.getSize(new V())
      const s = 82 / max(sz.x, sz.z, 0.1)
      sc.scale.setScalar(s)
      sc.updateMatrixWorld(true)
      const b2 = new T.Box3().setFromObject(sc), c2 = b2.getCenter(new V())
      sc.position.set(-c2.x, -b2.min.y, -c2.z)
      sc.traverse(o => {
        if (!o.isMesh) return
        o.castShadow = false; o.receiveShadow = true; o.userData.sharedTemplateGeo = true
        if (o.material) {
          o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone()
          o.userData.clonedMats = true
          for (const m of [].concat(o.material)) {
            if (m && 'emissive' in m) { m.emissive = new T.Color(0xff6a2a); m.emissiveIntensity = 0; shipMats.push(m) }
          }
        }
      })
      u.group.add(sc)
    }
  } else {
    K.B(hullM, 34, 9, 54, 0, 5, 0, u.group)
    K.B(K.palette.steel(), 56, 2.2, 18, 0, 6.2, -2, u.group)
    K.B(K.palette.dark(), 14, 6, 16, 0, 12, -10, u.group)
  }
  // Six attached antenna/server terminals (fast-to-destroy 45 HP, varied real GLB models!)
  const offsets = [
    [-20, 11, 6, 'Port Comms Antenna', 'commsSatellite'],
    [20, 11, 6, 'Starboard Comms Antenna', 'commsSatellite'],
    [-9, 14, 15, 'Upper Sensor Dish L', 'spaceTelescope'],
    [9, 14, 15, 'Upper Sensor Dish R', 'spaceTelescope'],
    [-8, 3.5, -14, 'Aft Server Node L', 'landingBooster'],
    [8, 3.5, -14, 'Aft Server Node R', 'landingBooster']
  ]
  for (const [ox, oy, oz, wpName, mk] of offsets) {
    const wp = reactor(w, x + ox, y + oy, z + oz, { name: wpName, hp: 45, color: 0xff6a1a, radius: 3.4, height: 6.2, modelKey: mk })
    wp.type = 'fortress_wp'; wp.blastMul = 1.6; wp.offset = new V(ox, oy, oz)
    wp.onDeath = () => {
      wp.group.visible = false
      w.explode(wp.pos.clone(), 12, 60, { source: 'wp', player: 14 })
      w.hurtUnit(u, 130, { source: 'wp' })
      w.say(wpName + ' destroyed!', 2.0)
    }
    u.weakPoints.push(wp)
  }
  u.armor = () => {
    const up = u.weakPoints.filter(p => p.alive).length
    return up > 0 ? .35 : 1.5
  }
  u.update = dt => {
    if (!u.alive) return
    u.age += dt; u.flash = max(0, u.flash - dt * 5); hullM.emissiveIntensity = u.flash * 1.1
    for (const m of shipMats) m.emissiveIntensity = u.flash * 1.0
    if (w.dormant) return
    u.pos.z += u.speed * dt
    u.group.position.copy(u.pos)
    for (const wp of u.weakPoints) {
      if (!wp.alive) continue
      wp.pos.set(u.pos.x + wp.offset.x, u.pos.y + wp.offset.y, u.pos.z + wp.offset.z)
      wp.group.position.copy(wp.pos)
    }
    const left = u.weakPoints.filter(p => p.alive).length
    u.phase = left === 0 ? 3 : left <= 3 ? 2 : 1
    if (u.pos.z >= u.targetZ) { u.onReach?.(u); return }
    u.rest -= dt
    if (u.rest <= 0 && u.pos.distanceTo(w.player) < 220) {
      u.rest = u.phase === 3 ? .9 : 1.4
      const o = u.pos.clone().add(new V(rnd(-14, 14), rnd(0, 10), rnd(-10, 18)))
      w.fireBolt(o, w.chest().sub(o).normalize(), { speed: 64, dmg: 9, owner: u, color: 0xff5a22, life: 3.4 })
    }
  }
  u.onDeath = () => {
    for (const wp of u.weakPoints) if (wp.alive) { wp.alive = false; wp.group.visible = false }
    w.explode(u.pos.clone().add(new V(0, 5, 0)), 30, 120, { source: 'fortress', player: 24 })
    w.explode(u.pos.clone().add(new V(12, 4, -10)), 22, 80, { source: 'fortress', delay: .25, player: 12 })
    u.group.visible = false
  }
  return u
}

// ---- Mission 7 & 9 Boss: Heavy Armored Rival ("Cobalt Titan") --------------------------
export function rivalBoss(w, x, y, z, { name = 'Cobalt Titan', hp = 1050, center, radius = 65, stations = null, beamSource = null } = {}) {
  const u = base(w, 'rival', {
    w, hp, radius: 2.2, height: 3.4, blocks: false, targetable: true, boss: true, name,
    center: center.clone(), orbitR: radius, angle: 0, phase: 1, act: 'fight', actT: 2.5,
    fireT: 0, stations, beamSource, rechargeAt: null, recharged: 0
  })
  u.pos.set(x, w.floor + y, z); u.group.position.copy(u.pos)
  const armorM = new T.MeshStandardMaterial({ color: 0x265c42, roughness: .28, metalness: .82, emissive: 0x3cff8a, emissiveIntensity: .15 })
  const coreM = new T.MeshStandardMaterial({ color: 0x4dff9e, emissive: 0x2eff80, emissiveIntensity: 2.2 })
  K.B(armorM, 1.7, 1.7, 1.1, 0, 2.0, 0, u.group)
  K.S(coreM, .38, 0, 2.1, .6, u.group)
  K.S(armorM, .52, 0, 3.15, 0, u.group)
  K.B(coreM, .55, .14, .22, 0, 3.18, .48, u.group)
  for (const s of [-1, 1]) {
    K.B(armorM, .65, 1.5, .65, s * 1.25, 1.9, .1, u.group)
    K.B(armorM, .65, 1.4, .65, s * .48, .7, 0, u.group)
    K.C(coreM, .32, .65, s * .48, -.2, 0, u.group)
  }
  u.onHit = () => {
    u.anim?.hit(false)
    const f = u.hp / u.maxHp
    if (u.phase === 1 && f < .65) { u.phase = 2; w.say(name + ' overcharging armor!', 2.4) }
    else if (u.phase === 2 && f < .32) { u.phase = 3; w.say(name + ' critical  /  Full overdrive!', 2.4) }
  }
  u.update = dt => {
    if (!u.alive) return
    u.age += dt; u.flash = max(0, u.flash - dt * 5); armorM.emissiveIntensity = .15 + u.flash * 1.8
    if (w.dormant) return
    const tgt = w.chest()
    u.actT -= dt
    // Mission 9 special mechanic: periodically retreats to a live city power station to recharge!
    if (u.stations && u.act === 'fight' && u.hp < u.maxHp * .82 && u.actT <= 0 && u.recharged < 4) {
      const live = u.stations.filter(s => s.alive)
      if (live.length) {
        u.rechargeAt = live[u.recharged % live.length]
        u.recharged++; u.act = 'recharge'; u.actT = 5.5
        w.say(name + ' retreating to ' + u.rechargeAt.name + ' to recharge!', 2.8)
      }
    }
    if (u.act === 'recharge' && u.rechargeAt?.alive) {
      const goal = u.rechargeAt.pos.clone().add(new V(0, 12, 0))
      const d = goal.sub(u.pos), l = d.length()
      if (l > 2.5) u.pos.addScaledVector(d.multiplyScalar(1 / l), min(l, 34 * dt))
      else u.hp = min(u.maxHp, u.hp + 26 * dt)
      if (u.actT <= 0) { u.act = 'fight'; u.actT = 9 }
    } else if (u.act === 'charge') {
      if (u.actT <= 0) {
        const o = u.pos.clone().add(new V(0, 2.1, 0))
        w.fireBolt(o, tgt.clone().sub(o).normalize(), { speed: 62, dmg: 0, owner: u, source: u.beamSource, color: 0x3cff8a, shell: true, life: 3, blast: { r: 9, dmg: 85, player: 24 } })
        w.hooks.sound?.impact?.(true)
        u.act = 'fight'; u.actT = 4.5
      }
    } else {
      u.angle += dt * (u.phase === 3 ? .95 : .65)
      const gx = u.center.x + cos(u.angle) * u.orbitR, gz = u.center.z + sin(u.angle) * u.orbitR
      const gy = w.floor + 16 + sin(w.time * 1.8) * 7
      const d = new V(gx - u.pos.x, gy - u.pos.y, gz - u.pos.z), l = d.length()
      if (l > 1) u.pos.addScaledVector(d.multiplyScalar(1 / l), min(l, 26 * dt))
      u.fireT -= dt
      if (u.fireT <= 0 && u.pos.distanceTo(tgt) < 155) {
        u.fireT = u.phase === 3 ? .25 : .42
        const o = u.pos.clone().add(new V(sin(u.yaw) * 1.4, 2.1, cos(u.yaw) * 1.4))
        w.fireBolt(o, tgt.clone().sub(o).normalize(), { speed: 74, dmg: 7, owner: u, color: 0x3cff8a, life: 2.5 })
        w.hooks.sound?.combat('hostile')
      }
      if (u.actT <= 0 && !u.stations) { u.act = 'charge'; u.actT = 1.3; w.hooks.sound?.combat('charge') }
    }
    u.yaw = turn(u.yaw, aimFlat(u.pos, tgt), dt * 5)
    u.group.position.copy(u.pos); u.group.rotation.y = u.yaw
  }
  u.onDeath = () => { w.explode(u.pos.clone().add(new V(0, 2, 0)), 15, 90, { source: 'rival', player: 22 }); u.group.visible = false }
  return u
}

// ---- Mission 8 Boss: Experimental Submarine ("Leviathan") ------------------------------
export function submarineBoss(w, x, z, { name = 'Leviathan Submarine', hp = 1150, ship = null } = {}) {
  const u = base(w, 'submarine', { w, hp, radius: 10, height: 9, blocks: true, targetable: true, boss: true, name, ship, phase: 1, act: 'fire', actT: 2.5, fireT: 0 })
  u.pos.set(x, w.floor, z); u.group.position.copy(u.pos)
  const subModel = createSubmarineMesh({ withTurret: true, hullColor: 0x1c2836, accentColor: 0xff6a1a })
  u.group.add(subModel.group)
  const gun = subModel.gun
  u.gun = gun
  u.update = dt => {
    if (!u.alive) return
    u.age += dt; u.flash = max(0, u.flash - dt * 5)
    subModel.update(dt, { speed: 12, flash: u.flash })
    if (w.dormant) return
    const f = u.hp / u.maxHp
    u.phase = f < .35 ? 3 : f < .7 ? 2 : 1
    const tgt = (u.ship?.alive && u.pos.distanceTo(w.player) > 130) ? u.ship.pos.clone().add(new V(0, 5, 0)) : w.chest()
    gun.rotation.y = turn(gun.rotation.y, aimFlat(u.pos, tgt), dt * 2.2)
    u.fireT -= dt
    if (u.fireT <= 0) {
      u.fireT = u.phase === 3 ? 1.1 : 1.8
      const o = u.pos.clone().add(new V(0, 8.2, 9.5))
      w.fireBolt(o, tgt.clone().sub(o).normalize(), { speed: 58, dmg: 0, owner: u, color: 0xff6a1a, shell: true, life: 3.5, blast: { r: 8, dmg: 55, player: 24 } })
      w.hooks.sound?.impact?.(true)
    }
  }
  u.onDeath = () => { w.explode(u.pos.clone().add(new V(0, 5, 0)), 22, 110, { source: 'sub', player: 24 }); u.group.visible = false }
  return u
}

// ---- Mission 7 & 11: Giant Siege Cannon ------------------------------------------------
export function giantCannon(w, x, z, { name = 'Colossus Energy Cannon', hp = 900, shielded = true, chargeTime = 180, onFire = null } = {}) {
  const u = base(w, 'cannon', { w, hp, radius: 11, height: 18, blocks: true, targetable: true, name, shielded, timer: chargeTime, fired: false })
  u.pos.set(x, w.floor, z); u.group.position.copy(u.pos)
  K.C(K.palette.conc(), 11, 5, 0, 2.5, 0, u.group)
  const barrel = new T.Group(); barrel.position.set(0, 7, 0); u.group.add(barrel)
  K.B(K.palette.steel(), 8, 6, 12, 0, 2, 0, barrel)
  K.C(K.palette.dark(), 2.1, 24, 0, 6, 10, barrel).rotation.x = PI / 3
  const glow = K.S(K.palette.hot(), 2.6, 0, 12, 19, barrel)
  const shieldMesh = new T.Mesh(unitSphere, new T.MeshBasicMaterial({ color: 0x3cf0ff, transparent: true, opacity: .22, wireframe: true }))
  shieldMesh.scale.setScalar(15); shieldMesh.position.y = 8; u.group.add(shieldMesh); u.shieldMesh = shieldMesh
  u.armor = (info) => {
    if (info?.source === 'commander_beam') return 2.8
    return u.shielded ? .08 : 1.15
  }
  u.update = dt => {
    if (!u.alive || u.fired) return
    shieldMesh.visible = !!u.shielded
    shieldMesh.rotation.y += dt * .8
    if (w.dormant) return
    u.timer -= dt
    barrel.rotation.y += dt * .25
    if (u.timer <= 0) { u.fired = true; onFire?.(u) }
  }
  u.onDeath = () => {
    u.group.visible = false
    w.explode(new V(x, w.floor + 9, z), 26, 140, { source: 'cannon', player: 28 })
    K.blaze(w, new V(x, w.floor + 3, z), { size: 2.5 })
  }
  return u
}

// ---- Real 3D Animated Fire & Ice Dragons (fire-dragon.glb / ice-dragon.glb) ------------
export function dragon(w, x, y, z, { kind = 'fire', name = null, hp = 320, center, radius = 78, alt = 32, phase = 0 } = {}) {
  const isIce = kind === 'ice'
  const label = name || (isIce ? 'Frostfire Ice Dragon' : 'Doomfire Dragon')
  const u = base(w, 'dragon', { w, hp, radius: 12.0, height: 10.2, flying: true, blocks: false, targetable: true, name: label, kind, center: center.clone(), orbitR: radius, alt, angle: phase, rest: rnd(1.2, 2.0) })
  u.pos.set(x, w.floor + y, z); u.group.position.copy(u.pos)

  const modelKey = isIce ? 'iceDragon' : 'fireDragon'
  const inst = hasModel(modelKey) ? instance(modelKey) : null
  let wings = null, tail = null, scaleM = null
  if (inst) {
    const m = inst.scene
    m.scale.setScalar(4.8)
    u.group.add(m); u.model = m; u.mats = inst.mats
    const mixer = new T.AnimationMixer(m), acts = {}
    for (const c of inst.clips || []) {
      const a = mixer.clipAction(c); acts[c.name] = a
    }
    u.mixer = mixer; u.acts = acts
    const fly = acts.Fly || acts.Idle || Object.values(acts)[0]
    if (fly) { fly.play(); mixer.update(rnd(0, 2)) }
  } else {
    // Procedural fallback for headless Node tests only
    scaleM = new T.MeshStandardMaterial({ color: isIce ? 0x264866 : 0x1c1418, roughness: .42, metalness: .65, emissive: isIce ? 0x4ce8ff : 0xff3b0a, emissiveIntensity: .25 })
    const wingM = new T.MeshStandardMaterial({ color: isIce ? 0x3b7aa8 : 0x3a1014, roughness: .55, metalness: .25, emissive: isIce ? 0x4ce8ff : 0xff5a18, emissiveIntensity: .45, side: T.DoubleSide })
    const fireM = new T.MeshBasicMaterial({ color: isIce ? 0x70f4ff : 0xff8a1a, toneMapped: false })
    K.B(scaleM, 2.8, 2.2, 8.8, 0, 1.8, 0, u.group)
    K.B(scaleM, 1.5, 1.5, 4.4, 0, 2.8, 5.4, u.group)
    K.B(scaleM, 2.1, 1.5, 3.0, 0, 3.1, 8.2, u.group)
    tail = new T.Group(); tail.position.set(0, 1.8, -4.4); u.group.add(tail)
    K.B(scaleM, 1.3, 1.1, 6.5, 0, 0, -3.2, tail)
    wings = [-1, 1].map(s => {
      const wg = new T.Group(); wg.position.set(s * 1.4, 2.4, 1.2); u.group.add(wg)
      K.B(wingM, 12.5, .14, 5.8, s * 6.0, -.1, -2.5, wg)
      return { g: wg, s }
    })
  }
  const breathColor = isIce ? 0x4ce8ff : 0xff5a12
  u.update = dt => {
    if (!u.alive) return
    u.age += dt; u.flash = max(0, u.flash - dt * 5)
    if (u.mixer) u.mixer.update(dt)
    if (u.mats) for (const m of u.mats) if (m.emissive) m.emissiveIntensity = u.flash * 1.6
    if (scaleM) scaleM.emissiveIntensity = .25 + u.flash * 1.8
    if (wings) for (const wg of wings) wg.g.rotation.z = wg.s * (.25 + .55 * sin(w.time * 5.5))
    if (tail) tail.rotation.y = sin(w.time * 4.5) * .35
    if (w.dormant) return
    const tgt = w.chest()
    // Active 3D pursuit of Iron Man (tracks upward, downward, forward, backward across the city!)
    u.angle += dt * .58
    const orbitDist = clamp(u.pos.distanceTo(tgt) * 0.45, 24, 54)
    const gx = tgt.x + cos(u.angle) * orbitDist, gz = tgt.z + sin(u.angle) * orbitDist
    const floorY = w.groundAt ? w.groundAt(u.pos.x, u.pos.z) : w.floor
    const gy = max(floorY + 12, tgt.y + 10 + sin(w.time * 1.6 + phase) * 6)
    const d = new V(gx - u.pos.x, gy - u.pos.y, gz - u.pos.z), l = d.length()
    if (l > .5) u.pos.addScaledVector(d.multiplyScalar(1 / l), min(l, 34 * dt))
    u.yaw = turn(u.yaw, aimFlat(u.pos, tgt), dt * 4.2)
    u.group.position.copy(u.pos); u.group.rotation.y = u.yaw
    u.rest -= dt
    if (u.rest <= 0 && u.pos.distanceTo(tgt) < 190) {
      u.rest = rnd(1.4, 2.2)
      const mouth = u.pos.clone().add(new V(sin(u.yaw) * 14.0, 5.2, cos(u.yaw) * 14.0))
      const dir = tgt.clone().sub(mouth).normalize()
      w.fireBolt(mouth, dir, { speed: 54, dmg: 0, owner: u, color: breathColor, shell: true, life: 3.4, blast: { r: 6.5, dmg: 38, player: 18 } })
      w.hooks.fx?.flash(mouth, breathColor, 4.4, .16); w.hooks.sound?.impact?.(true)
    }
  }
  u.onDeath = () => {
    w.explode(u.pos.clone().add(new V(0, 2, 0)), 18, 95, { source: 'dragon', player: 16 })
    w.say(label + ' slain!', 2.4)
    u.group.visible = false
  }
  return u
}

// ---- FINAL BOSS: VICTOR VON DOOM (100 HP, Enlarged 4.2m + Full Procedural Animation!) --
export function victorVonDoom(w, x, z, { center, roam = 165, hp = 100, onPhase = null, onSummon = null } = {}) {
  const u = base(w, 'doom', {
    w, hp, maxHp: hp, radius: 4.8, height: 9.6, blocks: false, targetable: true, boss: true,
    name: 'VICTOR VON DOOM', center: center.clone(), roam, phase: 1, act: 'stalk', actT: 2.4,
    shieldOn: false, shieldT: 0, fireT: 0, beamTarget: new V(), stunT: 0, hovered: 0, onPhase, onSummon,
    doomBones: {}, doomRest: {},
    bossLabel() { return 'VICTOR VON DOOM  —  ' + Math.max(0, Math.ceil(this.hp)) + ' / ' + this.maxHp + ' HP' }
  })
  u.pos.set(x, w.groundAt ? w.groundAt(x, z) : w.floor, z); u.group.position.copy(u.pos)

  // Mount Victor Von Doom (doom.glb), enlarged to giant 9.5m tall for clear visibility & targeting!
  const inst = hasModel('doom') ? instance('doom') : null
  if (inst) {
    const m = inst.scene
    m.updateMatrixWorld(true)
    const box = new T.Box3().setFromObject(m), sz = new V()
    box.getSize(sz)
    const sc = sz.y > 0.05 ? 9.5 / sz.y : 2.95
    m.scale.setScalar(sc)
    m.position.y = -box.min.y * sc
    u.group.add(m); u.model = m; u.mats = inst.mats
    m.traverse(o => {
      if (o.isBone) {
        const k = o.name.replace(/^mixamorig:?/, '').replace(/_\d+$/, '')
        if (!u.doomBones[k]) { u.doomBones[k] = o; u.doomRest[k] = o.quaternion.clone() }
      }
    })
  } else {
    const armor = K.mat('doomArmor', 0x6c757e, .3, .85)
    const cloak = K.mat('doomCloak', 0x0e4d28, .85, .05)
    const glow = new T.MeshBasicMaterial({ color: 0x35ff84, toneMapped: false })
    K.B(cloak, 2.3, 3.6, 1.5, 0, 1.8, -.2, u.group)
    K.B(armor, 1.6, 1.8, 1.1, 0, 2.4, .15, u.group)
    K.S(armor, .52, 0, 3.7, .15, u.group)
    K.B(glow, .55, .14, .18, 0, 3.75, .65, u.group)
  }
  u.anim = createCharacterAnimator(u.group, u.model, { role: 'doom', forwardSign: 1, height: 9.5 })

  // Mystic Aura of Haazareth (emerald energy dome) + glowing rune halo + Doom Beam laser!
  const auraM = new T.MeshBasicMaterial({ color: 0x2cff7a, transparent: true, opacity: .24, wireframe: true, depthWrite: false, toneMapped: false })
  const aura = new T.Mesh(unitSphere, auraM); aura.scale.setScalar(9.0); aura.position.y = 4.8; aura.visible = false; u.group.add(aura); u.aura = aura
  const haloM = new T.MeshBasicMaterial({ color: 0x32ff82, transparent: true, opacity: .7, side: T.DoubleSide, depthWrite: false, toneMapped: false })
  const halo = new T.Mesh(unitTorus, haloM); halo.rotation.x = PI / 2; halo.scale.setScalar(7.0); halo.position.y = .15; u.group.add(halo); u.halo = halo
  const beamM = new T.MeshBasicMaterial({ color: 0x4cff84, transparent: true, opacity: .88, toneMapped: false, depthWrite: false })
  const beamMesh = new T.Mesh(unitBox, beamM); beamMesh.visible = false; w.root.add(beamMesh); u.beamMesh = beamMesh

  // Balanced Mystic Titanium Armor tuned for 100 HP (challenging yet fair and fun to beat!)
  u.armor = () => {
    if (u.shieldOn) {
      if (w.time - (u.shNote || -9) > 3.5) { u.shNote = w.time; w.say('Doom\'s Mystic Shield reduces damage!', 1.6) }
      return 0.16
    }
    return u.stunT > 0 ? 1.0 : 0.45
  }

  u.onHit = () => {
    u.anim?.hit(false)
    const f = u.hp / u.maxHp
    if (u.phase === 1 && f < .66) {
      u.phase = 2; u.shieldOn = true; u.shieldT = 6; u.act = 'shield'; u.actT = 2.5
      w.say('PHASE 2  /  Victor Von Doom raises the Aura of Haazareth & summons minions!', 3.4)
      u.onPhase?.(2, u); u.onSummon?.(2, u)
    } else if (u.phase === 2 && f < .34) {
      u.phase = 3; u.shieldOn = true; u.shieldT = 6.5; u.act = 'teleport'; u.actT = 1.0
      w.say('FINAL PHASE  /  Doom unleashes full Sorcery & Latverian Tech!', 3.4)
      u.onPhase?.(3, u); u.onSummon?.(3, u)
    }
  }

  u.update = dt => {
    if (!u.alive) return
    u.age += dt; u.flash = max(0, u.flash - dt * 6)
    if (u.mats) for (const m of u.mats) if (m.emissive) m.emissiveIntensity = u.flash * 1.4
    u.stunT = max(0, u.stunT - dt)
    if (u.shieldOn) {
      u.shieldT -= dt
      if (u.shieldT <= 0) { u.shieldOn = false; w.say('Doom\'s Mystic Shield drops  /  Strike now!', 2.0) }
    }
    aura.visible = u.shieldOn
    aura.rotation.y += dt * 1.8; aura.rotation.x += dt * .7
    halo.rotation.z += dt * 2.2
    beamMesh.visible = false
    if (w.dormant) return

    const tgt = w.chest(), dist = hypot(tgt.x - u.pos.x, tgt.z - u.pos.z)
    const face = aimFlat(u.pos, tgt)
    u.yaw = turn(u.yaw, face, dt * 4.5)
    const wantAlt = u.phase >= 2 ? 12 + sin(w.time * 1.5) * 4 : (u.act === 'beam_charge' ? 8 : 2 + sin(w.time * 2) * 1.2)
    u.pos.y += (w.floor + wantAlt - u.pos.y) * min(1, dt * 3)

    if (u.act === 'beam_charge' || u.act === 'beam_fire' || u.act === 'eldritch_salvo' || u.act === 'shock_nova') {
      if ((u._lastAct || '') !== u.act) u.anim?.trigger('cast', 0.65, 'both')
    }
    u._lastAct = u.act
    u.anim?.update(dt, {
      alive: u.alive,
      speed: u.act === 'stalk' ? 11 : 0,
      flying: u.phase >= 2 || u.act === 'beam_charge',
      yaw: u.yaw
    })

    u.actT -= dt
    if (u.act === 'stalk') {
      // Strafe/hover around player firing Eldritch Mystic Bolts + Gauntlet Plasma!
      const moveAngle = face + (sin(w.time * .7) >= 0 ? 1.15 : -1.15)
      const spd = dist > 38 ? 16 : dist < 16 ? -10 : 10
      u.pos.x += sin(dist > 38 ? face : moveAngle) * spd * dt
      u.pos.z += cos(dist > 38 ? face : moveAngle) * spd * dt
      u.fireT -= dt
      if (u.fireT <= 0) {
        u.fireT = u.phase === 3 ? .26 : .42
        const o = u.pos.clone().add(new V(sin(u.yaw) * 1.5, 2.3, cos(u.yaw) * 1.5))
        const dir = tgt.clone().sub(o).normalize()
        const mystic = random() < .55
        w.fireBolt(o, dir, { speed: mystic ? 64 : 80, dmg: mystic ? 10 : 8, owner: u, color: mystic ? 0x32ff7e : 0xffd24c, life: 2.8 })
        w.hooks.fx?.flash(o, mystic ? 0x32ff7e : 0xffd24c, 1.8, .08); w.hooks.sound?.combat('hostile')
      }
      if (u.actT <= 0) {
        // Choose next iconic Doom power!
        const r = random()
        if (dist < 18 && r < .45) { u.act = 'shock_nova'; u.actT = 1.1; w.say('Doom charging Arc Lightning Shock Nova!', 1.8); w.hooks.sound?.combat('charge') }
        else if (r < .35) { u.act = 'beam_charge'; u.actT = 1.6; u.beamTarget.copy(tgt); w.say('Doom charging Fusion Beam  /  Take cover!', 2.0); w.hooks.sound?.combat('charge') }
        else if (r < .65) { u.act = 'teleport'; u.actT = .55; w.hooks.fx?.flash(u.pos.clone().add(new V(0, 2, 0)), 0x2cff7a, 6, .25) }
        else if (!u.shieldOn && r < .85) { u.shieldOn = true; u.shieldT = 4.5; u.act = 'eldritch_salvo'; u.actT = 1.8; w.say('Aura of Haazareth active!', 1.8) }
        else { u.act = 'eldritch_salvo'; u.actT = 1.6 }
      }
    } else if (u.act === 'teleport') {
      if (u.actT <= 0) {
        const ang = random() * PI * 2, rad = rnd(26, 56)
        u.pos.x = u.center.x + cos(ang) * rad; u.pos.z = u.center.z + sin(ang) * rad
        w.hooks.fx?.flash(u.pos.clone().add(new V(0, 2, 0)), 0x2cff7a, 8, .3); w.hooks.fx?.wave(u.pos.clone(), 12)
        u.act = 'eldritch_salvo'; u.actT = 1.5
      }
    } else if (u.act === 'eldritch_salvo') {
      // Fan of 5 explosive Eldritch Mystic Orbs!
      if (u.actT <= 0) {
        const o = u.pos.clone().add(new V(0, 2.4, 0))
        for (let i = -2; i <= 2; i++) {
          const dir = tgt.clone().sub(o).normalize()
          dir.applyAxisAngle(new V(0, 1, 0), i * .16)
          w.fireBolt(o, dir, { speed: 48, dmg: 0, owner: u, color: 0x2cff7a, shell: true, life: 3.4, blast: { r: 6, dmg: 44, player: 18 } })
        }
        w.hooks.sound?.impact?.(true)
        u.act = 'stalk'; u.actT = u.phase === 3 ? 2.4 : 3.4
      }
    } else if (u.act === 'shock_nova') {
      if (u.actT <= 0) {
        const c = u.pos.clone().add(new V(0, 1.8, 0))
        w.hooks.fx?.wave(c, 22); w.hooks.fx?.flash(c, 0x5cf0ff, 9, .35); w.hooks.sound?.impact?.(true)
        if (c.distanceTo(tgt) < 22) {
          const loss = w.hooks.hurt?.(26, tgt.clone().sub(c).normalize())
          if (loss) w.stats.damage += loss
        }
        u.act = 'stalk'; u.actT = 2.8
      }
    } else if (u.act === 'beam_charge') {
      // Track player for first half, then lock so player can dodge behind cover!
      if (u.actT > .65) u.beamTarget.lerp(tgt, min(1, dt * 6))
      const o = u.pos.clone().add(new V(sin(u.yaw) * 1.4, 2.3, cos(u.yaw) * 1.4))
      const l = o.distanceTo(u.beamTarget)
      beamMesh.visible = true; beamM.color.setHex(0x88ff99); beamM.opacity = .45
      beamMesh.scale.set(.18, .18, l); beamMesh.position.copy(o).lerp(u.beamTarget, .5); beamMesh.lookAt(u.beamTarget)
      if (u.actT <= 0) { u.act = 'beam_fire'; u.actT = .95; w.hooks.sound?.impact?.(true) }
    } else if (u.act === 'beam_fire') {
      const o = u.pos.clone().add(new V(sin(u.yaw) * 1.4, 2.3, cos(u.yaw) * 1.4))
      const dir = u.beamTarget.clone().sub(o).normalize()
      const hit = w.los(o, tgt)
      const end = u.beamTarget.clone()
      const l = o.distanceTo(end)
      beamMesh.visible = true; beamM.color.setHex(0x2cff6a); beamM.opacity = .95
      beamMesh.scale.set(.75, .75, l); beamMesh.position.copy(o).lerp(end, .5); beamMesh.lookAt(end)
      u.fireT -= dt
      if (u.fireT <= 0) {
        u.fireT = .15
        if (hit && tgt.distanceTo(end) < 6.5) {
          const loss = w.hooks.hurt?.(12, dir); if (loss) w.stats.damage += loss
        }
        w.hooks.fx?.flash(end, 0x2cff6a, 4, .12)
      }
      if (u.actT <= 0) {
        u.act = 'stagger'; u.stunT = 2.6; u.actT = 2.6
        w.say('Doom overheated  /  Armor exposed — attack now!', 2.2)
      }
    } else if (u.act === 'stagger' || u.act === 'shield') {
      if (u.actT <= 0) { u.act = 'stalk'; u.actT = 3.0 }
    }

    // Keep inside arena/city battle zone
    u.pos.x = clamp(u.pos.x, u.center.x - u.roam, u.center.x + u.roam)
    u.pos.z = clamp(u.pos.z, u.center.z - u.roam, u.center.z + u.roam)
    u.group.position.copy(u.pos); u.group.rotation.y = u.yaw
  }

  u.onDeath = () => {
    beamMesh.visible = false; aura.visible = false
    const c = u.pos.clone().add(new V(0, 2, 0))
    w.explode(c, 22, 0, { source: 'doom', player: 0 })
    w.explode(c.clone().add(new V(0, 3, 0)), 16, 0, { source: 'doom', delay: .3, player: 0 })
    u.group.visible = false
  }
  return u
}
