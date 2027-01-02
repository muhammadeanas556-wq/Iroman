import * as T from 'three'
import { cloneM15Asset, fitM15Model } from './assets15.js'
import { buildHelicarrierInterior } from './interior15.js'
import { detectDeviceProfile } from '../device-tier.js'

const { sin, cos, max, min, abs, hypot } = Math
const V = T.Vector3

// Mission 15 airborne Helicarrier & Enterable Hangar environment.
// 100% REAL 3D GLB MODELS (supplied folder + existing AEGIS assets37 library).
// ZERO procedural replacement aircraft, carrier, engines, or hangars.
//
// Models used:
//   m15Carrier        (generic-unarmed-aircraft-carrier.glb) — Main carrier hull, deck, island, mast
//   m15StarshipHangar (starship-hangar-bay.glb)              — Real enterable hangar + Launch_Door + Control_Booth
//   m15FighterPad     (fighter-on-pad.glb)                   — Parked interceptors on deck pads
//   m15Booster        (landing-booster.glb, existing game)   — 3 real propulsion engine nacelles
//   m15CommsSat       (comms-satellite.glb, existing game)   — Radar / comms mast array
//   m15Bridge         (scifi-bridge-room-v2-lod0.glb)        — Optional bridge interior when streamed
export function createHelicarrierWorld(w) {
  const isMob = (() => {
    try { const p = detectDeviceProfile(); return !!(p.isMobile || p.tier === 'low') } catch { return false }
  })()

  const worldGroup = new T.Group()
  worldGroup.name = 'M15_HelicarrierWorld'
  w.root.add(worldGroup)

  const ox = w.origin.x
  const oz = w.origin.z
  const BASE_ALT = 220
  const DECK_OFFSET_Y = 20

  const carrierGroup = new T.Group()
  carrierGroup.name = 'M15_Helicarrier'
  carrierGroup.position.set(ox, BASE_ALT, oz)
  worldGroup.add(carrierGroup)

  let currentAlt = BASE_ALT
  let targetAlt = BASE_ALT
  let targetRoll = 0
  let targetPitch = 0
  let roll = 0
  let pitch = 0

  // --- 1. Main Aircraft Carrier Hull (REAL generic-unarmed-aircraft-carrier.glb) ---
  let carrierLength = 320
  let carrierWidth = 76
  const carrierModel = cloneM15Asset('m15Carrier', { cloneMaterials: true })
  if (carrierModel) {
    // Hide strictly marine parts so it reads as an airborne carrier
    const hideNames = /outer propeller|propeller|rudder|anchor/i
    carrierModel.scene.traverse(o => {
      if (o.name && hideNames.test(o.name)) o.visible = false
    })
    const sc = 320 / Math.max(carrierModel.size.x, carrierModel.size.z, 1)
    carrierModel.scene.scale.setScalar(sc)
    // Three.js GLTFLoader sanitizes spaces to underscores ("Flight deck" -> "Flight_deck").
    // Match flexibly and measure actual scaled Flight deck / markings top so Iron Man's boots are 0.00m flush!
    const deckEntry = Object.entries(carrierModel.nodes).find(([k]) => /^flight[ _]*deck[ _]*markings?$/i.test(k))
      || Object.entries(carrierModel.nodes).find(([k]) => /^flight[ _]*deck$/i.test(k))
    let deckTop = 30.8 * sc // Exact measured fallback from generic-unarmed-aircraft-carrier.glb
    if (deckEntry) {
      carrierModel.scene.updateMatrixWorld(true)
      const db = new T.Box3().setFromObject(deckEntry[1])
      if (Number.isFinite(db.max.y)) deckTop = db.max.y
    }
    const cx = carrierModel.center.x * sc
    const cz = carrierModel.center.z * sc
    carrierModel.scene.position.set(-cx, DECK_OFFSET_Y - deckTop, -cz)
    const pivot = new T.Group()
    pivot.rotation.y = Math.PI / 2
    pivot.add(carrierModel.scene)
    carrierGroup.add(pivot)
    carrierWidth = Math.min(carrierModel.size.x, carrierModel.size.z) * sc
    carrierLength = Math.max(carrierModel.size.x, carrierModel.size.z) * sc
  }

  // --- 2. Three Real Propulsion Engines mounted FLUSH under the hull (reactor-core.glb, zero floating SpaceX pads!) ---
  const turbines = []
  const turbineSpecs = [
    { id: 0, label: 'PORT ENGINE', pos: [-26, -15, -24], sabPos: [-30, DECK_OFFSET_Y + 0.2, -24] },
    { id: 1, label: 'STARBOARD ENGINE', pos: [26, -15, -24], sabPos: [30, DECK_OFFSET_Y + 0.2, -24] },
    { id: 2, label: 'STERN ENGINE', pos: [0, -15, 138], sabPos: [0, DECK_OFFSET_Y + 0.2, 146] }
  ]
  const washGeo = new T.ConeGeometry(7.5, 28, 12, 1, true)
  for (const spec of turbineSpecs) {
    const g = new T.Group()
    g.name = `M15_Engine_${spec.id}`
    g.position.set(spec.pos[0], spec.pos[1], spec.pos[2])

    const rClone = cloneM15Asset('m15ReactorProp', { cloneMaterials: true })
    if (rClone) {
      const fitted = fitM15Model(rClone, { height: 14, centerY: true })
      g.add(fitted.root)
    }
    const washMat = new T.MeshBasicMaterial({
      color: 0x3ec8ff, transparent: true, opacity: 0.22, side: T.DoubleSide,
      blending: T.AdditiveBlending, depthWrite: false, toneMapped: false
    })
    washMat.userData.clonedMats = true
    const wash = new T.Mesh(washGeo, washMat)
    wash.rotation.x = Math.PI
    wash.position.y = -20
    wash.visible = true
    g.add(wash)
    carrierGroup.add(g)

    turbines.push({
      id: spec.id,
      label: spec.label,
      group: g,
      washMat,
      wash,
      boosterMounted: !!rClone,
      localPos: new V(spec.pos[0], spec.pos[1], spec.pos[2]),
      sabPos: new V(spec.sabPos[0], spec.sabPos[1], spec.sabPos[2]),
      compromised: false,
      restored: false,
      damageSmokeT: 0
    })
  }

  // --- 3. Real Enterable Hangar Bay (starship-hangar-bay.glb) with REAL Launch_Door ---
  // Measured directly from GLB binary bounds:
  //   Starship_Hangar_Bay t=[0,4,0]
  //   Hangar_Hall:   X[-51.1,51.1]  Y[-4.0,16.5]  Z[-41.1,41.1]   (interior walking floor is at node Y=0, i.e. +4 above min.y!)
  //   Launch_Door:   X[-23.0,23.0]  Y[ 0.0,15.0]  Z[ 40.5,42.02]  (faces +Z raw -> rotate PI so it faces -Z toward bow & Command Deck!)
  //   Launch_Deck:   X[-26.3,26.3]  Y[-4.0, 1.14] Z[ 41.0,77.0]   (extends out from the front Launch_Door onto the flight deck!)
  const HANGAR_SC = 58 / 102.2 // ~0.5675 -> fits cleanly inside ~74m wide flight deck
  const HANGAR_CENTER_Z = 104
  const HANGAR_HALF_W = 51.1 * HANGAR_SC // ~29.0m
  const HANGAR_HALF_D = 41.1 * HANGAR_SC // ~23.3m (hall interior Z: 80.7 .. 127.3)
  const HANGAR_HEIGHT = 16.5 * HANGAR_SC // ~9.36m above interior walking floor
  const DOOR_HALF_W = 23.0 * HANGAR_SC   // ~13.05m
  const DOOR_HEIGHT = 15.0 * HANGAR_SC   // ~8.51m
  const DOOR_LOCAL_Z = HANGAR_CENTER_Z - 41.1 * HANGAR_SC // ~80.7m (faces straight forward down the runway!)
  let launchDoorMesh = null
  let launchDoorBaseY = 0
  let doorOpen = 0 // 0 = closed, 1 = fully open
  let doorTarget = 0
  let doorUnlocked = true

  const hangarClone = cloneM15Asset('m15StarshipHangar', { cloneMaterials: true })
  if (hangarClone) {
    // Rotate PI so Launch_Door faces -Z (forward down the flight deck toward Command Deck!)
    // Align the REAL interior walking floor (node local Y=0, which is world Y=+4 inside Starship_Hangar_Bay)
    // to sit FLUSH with DECK_OFFSET_Y (0.0m offset — ZERO sinking into the floor!).
    const hangarPivot = new T.Group()
    hangarPivot.name = 'M15_HangarPivot'
    hangarPivot.rotation.y = Math.PI
    hangarPivot.position.set(0, DECK_OFFSET_Y - 4.0 * HANGAR_SC + 0.02, HANGAR_CENTER_Z)
    hangarClone.scene.scale.setScalar(HANGAR_SC)
    hangarPivot.add(hangarClone.scene)
    carrierGroup.add(hangarPivot)

    // Subtle interior illumination so Hangar_Hall & parked ships are crisp and readable
    const hLight1 = new T.PointLight(0x9be2ff, 22, 65, 1.4)
    hLight1.position.set(0, DECK_OFFSET_Y + 7.5, HANGAR_CENTER_Z)
    const hLight2 = new T.PointLight(0xd9f0ff, 18, 55, 1.4)
    hLight2.position.set(0, DECK_OFFSET_Y + 7.5, DOOR_LOCAL_Z - 6)
    carrierGroup.add(hLight1, hLight2)

    // Locate the REAL Launch_Door mesh inside starship-hangar-bay.glb
    launchDoorMesh = hangarClone.nodes['Launch_Door'] || null
    if (launchDoorMesh) {
      launchDoorBaseY = launchDoorMesh.position.y
    }
  }

  // --- 4. Real Comms / Radar Array on Island Mast (existing comms-satellite.glb) ---
  let radarObj = null
  const satClone = cloneM15Asset('m15CommsSat', { cloneMaterials: true })
  if (satClone) {
    const fitted = fitM15Model(satClone, { length: 16, centerY: true })
    fitted.root.position.set(32, DECK_OFFSET_Y + 34, -22)
    carrierGroup.add(fitted.root)
    radarObj = fitted.root
  }

  // --- 5. Parked Aircraft on Flight Deck Pads (REAL fighter-on-pad.glb) ---
  const padSpots = [
    { x: -24, z: 24, yaw: 0.25 },
    { x: -24, z: -38, yaw: 0.2 }
  ]
  if (!isMob) padSpots.push({ x: 22, z: -86, yaw: -0.35 })
  for (const ps of padSpots) {
    const padClone = cloneM15Asset('m15FighterPad', { cloneMaterials: true })
    if (!padClone) break
    const fitted = fitM15Model(padClone, { length: 18, yaw: ps.yaw })
    fitted.root.position.set(ps.x, DECK_OFFSET_Y + 0.08, ps.z)
    carrierGroup.add(fitted.root)
  }

  // Attach streamed engine reactors, bridge & radar array as soon as they finish loading in background
  let bridgeAttached = false
  function tryAttachStreamedExtras() {
    for (const t of turbines) {
      if (!t.boosterMounted) {
        const b = cloneM15Asset('m15ReactorProp', { cloneMaterials: true })
        if (b) {
          const fitted = fitM15Model(b, { height: 14, centerY: true })
          t.group.add(fitted.root)
          t.wash.visible = true
          t.boosterMounted = true
        }
      }
    }
    if (!bridgeAttached) {
      const br = cloneM15Asset('m15Bridge', { cloneMaterials: true })
      if (br) {
        const fitted = fitM15Model(br, { length: 22, height: 8, yaw: -Math.PI / 2 })
        fitted.root.position.set(31, DECK_OFFSET_Y + 11, -22)
        carrierGroup.add(fitted.root)
        bridgeAttached = true
      }
    }
    if (!radarObj) {
      const s2 = cloneM15Asset('m15CommsSat', { cloneMaterials: true })
      if (s2) {
        const fitted = fitM15Model(s2, { length: 16, centerY: true })
        fitted.root.position.set(32, DECK_OFFSET_Y + 34, -22)
        carrierGroup.add(fitted.root)
        radarObj = fitted.root
      }
    }
  }

  // --- 6. Pacific Ocean Surface & Horizon Atmosphere ---
  const oceanGeo = new T.PlaneGeometry(5400, 5400, isMob ? 10 : 18, isMob ? 10 : 18).rotateX(-Math.PI / 2)
  const oceanMat = new T.MeshStandardMaterial({
    color: 0x0b3859,
    emissive: 0x031828,
    roughness: 0.28,
    metalness: 0.52
  })
  oceanMat.userData.clonedMats = true
  const ocean = new T.Mesh(oceanGeo, oceanMat)
  ocean.position.set(ox, 0, oz)
  worldGroup.add(ocean)

  // Subtle ambient cloud plane below carrier to communicate high airborne altitude
  const cloudGeo = new T.PlaneGeometry(4600, 4600).rotateX(-Math.PI / 2)
  const cloudMat = new T.MeshBasicMaterial({
    color: 0xdcebf7, transparent: true, opacity: 0.14, depthWrite: false
  })
  cloudMat.userData.clonedMats = true
  const cloudLayer = new T.Mesh(cloudGeo, cloudMat)
  cloudLayer.position.set(ox, 95, oz)
  worldGroup.add(cloudLayer)

  // ==========================================================================
  // PHASE 4: MULTI-PART ANTI-CLIPPING COLLISION ARCHITECTURE
  // NEVER a single huge box around the carrier! Every structural piece has its
  // own solid box synced to the carrier's live altitude.
  // ==========================================================================
  const dynamicSolids = []
  function addDynSolid(lx0, ly0, lz0, lx1, ly1, lz1, opts = {}) {
    const s = w.addSolid(ox + lx0, BASE_ALT + ly0, oz + lz0, ox + lx1, BASE_ALT + ly1, oz + lz1, opts)
    dynamicSolids.push({ solid: s, lx0, ly0, lz0, lx1, ly1, lz1, isDoor: !!opts.isDoor })
    return s
  }

  // 1. Flight deck landing & walking surface
  addDynSolid(-37.5, DECK_OFFSET_Y - 2.2, -162, 37.5, DECK_OFFSET_Y, 158, { walk: true, ground: true })
  // 2. Hollow exterior lower hull shell (blocks flying through hull from OUTSIDE while keeping Levels 1 & 2 open inside!)
  const HULL_Y0 = DECK_OFFSET_Y - 34
  const HULL_Y1 = DECK_OFFSET_Y - 2.2
  addDynSolid(-31, HULL_Y0, -158, -28, HULL_Y1, 158, { walk: true }) // Port outer hull wall
  addDynSolid(28, HULL_Y0, -158, 31, HULL_Y1, 158, { walk: true })   // Starboard outer hull wall
  addDynSolid(-31, HULL_Y0, -158, 31, HULL_Y1, -112, { walk: true }) // Bow bulkhead
  addDynSolid(-31, HULL_Y0, 115, 31, HULL_Y1, 158, { walk: true })   // Stern bulkhead
  addDynSolid(-31, HULL_Y0 - 2.5, -158, 31, HULL_Y0, 158, { walk: true, ground: true }) // Underside keel floor
  // 3. Island Command Tower solid & Mast solid
  addDynSolid(28, DECK_OFFSET_Y, -38, 37, DECK_OFFSET_Y + 20, -6, { walk: true })
  addDynSolid(28, DECK_OFFSET_Y + 20, -25, 37, DECK_OFFSET_Y + 35, -19, { walk: true })
  // 4. Three real propulsion engine nacelle colliders
  for (const t of turbines) {
    addDynSolid(t.localPos.x - 10, t.localPos.y - 14, t.localPos.z - 10, t.localPos.x + 10, t.localPos.y + 14, t.localPos.z + 10, { walk: true })
  }
  // 5. Enterable Hangar Bay walls (left, right, back, ceiling, front-left, front-right)
  const hZ0 = HANGAR_CENTER_Z - HANGAR_HALF_D // Front entrance plane (faces bow at -Z)
  const hZ1 = HANGAR_CENTER_Z + HANGAR_HALF_D // Rear closed wall (stern)
  const wallT = 2.4
  // Left wall
  addDynSolid(-HANGAR_HALF_W - wallT, DECK_OFFSET_Y, hZ0, -HANGAR_HALF_W, DECK_OFFSET_Y + HANGAR_HEIGHT, hZ1, { walk: true })
  // Right wall
  addDynSolid(HANGAR_HALF_W, DECK_OFFSET_Y, hZ0, HANGAR_HALF_W + wallT, DECK_OFFSET_Y + HANGAR_HEIGHT, hZ1, { walk: true })
  // Rear wall
  addDynSolid(-HANGAR_HALF_W - wallT, DECK_OFFSET_Y, hZ1, HANGAR_HALF_W + wallT, DECK_OFFSET_Y + HANGAR_HEIGHT, hZ1 + wallT, { walk: true })
  // Ceiling slab
  addDynSolid(-HANGAR_HALF_W - wallT, DECK_OFFSET_Y + HANGAR_HEIGHT, hZ0, HANGAR_HALF_W + wallT, DECK_OFFSET_Y + HANGAR_HEIGHT + 2.2, hZ1 + wallT, { walk: true })
  // Front wall LEFT of doorway
  addDynSolid(-HANGAR_HALF_W - wallT, DECK_OFFSET_Y, hZ0 - wallT, -DOOR_HALF_W, DECK_OFFSET_Y + HANGAR_HEIGHT, hZ0, { walk: true })
  // Front wall RIGHT of doorway
  addDynSolid(DOOR_HALF_W, DECK_OFFSET_Y, hZ0 - wallT, HANGAR_HALF_W + wallT, DECK_OFFSET_Y + HANGAR_HEIGHT, hZ0, { walk: true })
  // Front lintel ABOVE doorway
  addDynSolid(-DOOR_HALF_W, DECK_OFFSET_Y + DOOR_HEIGHT, hZ0 - wallT, DOOR_HALF_W, DECK_OFFSET_Y + HANGAR_HEIGHT, hZ0, { walk: true })
  // 6. Functional Launch_Door solid collider (blocks entry while closed; clears when open!)
  const doorSolid = addDynSolid(-DOOR_HALF_W, DECK_OFFSET_Y, hZ0 - 1.4, DOOR_HALF_W, DECK_OFFSET_Y + DOOR_HEIGHT, hZ0 + 0.6, { walk: true, isDoor: true })

  // Sync dynamic collider bounds to carrierGroup altitude
  function syncSolids(alt) {
    for (const d of dynamicSolids) {
      d.solid.min.y = alt + d.ly0
      d.solid.max.y = alt + d.ly1
      if (d.isDoor) {
        const open = doorOpen >= 0.72
        d.solid.walk = !open
        if (open) {
          d.solid.min.y = alt + d.ly0 + DOOR_HEIGHT
          d.solid.max.y = alt + d.ly1 + DOOR_HEIGHT
        }
      }
    }
  }

  const _tmpV = new V()
  function localToWorld(x, y, z, out = new V()) {
    out.set(x, y, z)
    return carrierGroup.localToWorld(out)
  }

  function setEngineCompromised(id, compromised) {
    const t = turbines[id]
    if (!t) return
    t.compromised = !!compromised
    t.restored = !compromised
    if (compromised) {
      t.washMat.color.setHex(0xff5a1f)
      t.washMat.opacity = 0.14
    } else {
      t.washMat.color.setHex(0x3ec8ff)
      t.washMat.opacity = 0.26
    }
  }

  function setDescentState(altOffset = 0, bankRoll = 0, nosePitch = 0) {
    targetAlt = BASE_ALT + altOffset
    targetRoll = bankRoll
    targetPitch = nosePitch
  }

  function setDoorUnlocked(v) {
    doorUnlocked = !!v
  }

  // Override w.groundAt so Tony stands solidly on both the flight deck and hangar Launch_Deck floor
  const origGroundAt = w.groundAt
  w.groundAt = (x, z) => {
    const dx = x - ox
    const dz = z - oz
    if (abs(dx) <= 37.5 && dz >= -162 && dz <= 158) {
      return currentAlt + DECK_OFFSET_Y
    }
    return 0
  }

  // Authoritative floor, ceiling, hull, wall & closed-door collision enforcement on REAL player pos & vel!
  // Returns { landed: boolean } so main.js can land Iron Man solidly on the flight deck & hangar floor.
  function enforcePlayerBounds(pos, vel) {
    if (!pos) return { landed: false }
    let didLand = false
    const deckY = currentAlt + DECK_OFFSET_Y
    const dxDeck = pos.x - ox
    const dzDeck = pos.z - oz
    const r = 1.25

    // 1. Flight deck & hangar Launch_Deck floor support (prevents EVER falling through the Helicarrier!)
    const overDeck = abs(dxDeck) <= 37.5 && dzDeck >= -162 && dzDeck <= 158
    if (overDeck && pos.y <= deckY + 0.12 && pos.y >= deckY - 4.2) {
      pos.y = deckY + 0.02
      if (vel && vel.y < 0) vel.y = 0
      didLand = true
    }

    // 2. Hangar interior ceiling & floor lock (cannot clip through roof or drop through floor inside hangar!)
    const inHangarXZ = abs(dxDeck) < HANGAR_HALF_W && dzDeck > hZ0 && dzDeck < hZ1
    if (inHangarXZ && pos.y >= deckY - 3.5 && pos.y <= deckY + HANGAR_HEIGHT + 1.5) {
      if (pos.y < deckY + 0.02) {
        pos.y = deckY + 0.02
        if (vel && vel.y < 0) vel.y = 0
        didLand = true
      } else if (pos.y > deckY + HANGAR_HEIGHT - 2.15) {
        pos.y = deckY + HANGAR_HEIGHT - 2.15
        if (vel && vel.y > 0) vel.y = 0
      }
    }

    // 3. Push player horizontally out of solid hull, island, engines, hangar walls, and CLOSED Launch_Door
    for (const d of dynamicSolids) {
      const s = d.solid
      if (!s.walk || s.ground) continue // Flight deck slab already handled above
      if (pos.y + 1.95 < s.min.y || pos.y > s.max.y) continue
      const cx = max(s.min.x, min(pos.x, s.max.x))
      const cz = max(s.min.z, min(pos.z, s.max.z))
      const dx = pos.x - cx
      const dz = pos.z - cz
      const d2 = dx * dx + dz * dz
      if (d2 >= r * r) continue
      if (d2 > 1e-6) {
        const dist = Math.sqrt(d2)
        const nx = dx / dist
        const nz = dz / dist
        const push = r - dist
        pos.x += nx * push
        pos.z += nz * push
        if (vel) {
          const vn = vel.x * nx + vel.z * nz
          if (vn < 0) { vel.x -= nx * vn; vel.z -= nz * vn }
        }
      } else {
        const l = abs(pos.x - s.min.x), rr = abs(s.max.x - pos.x)
        const t = abs(pos.z - s.min.z), b = abs(s.max.z - pos.z)
        const m = min(l, rr, t, b)
        if (m === l) { pos.x = s.min.x - r; if (vel && vel.x > 0) vel.x = 0 }
        else if (m === rr) { pos.x = s.max.x + r; if (vel && vel.x < 0) vel.x = 0 }
        else if (m === t) { pos.z = s.min.z - r; if (vel && vel.z > 0) vel.z = 0 }
        else { pos.z = s.max.z + r; if (vel && vel.z < 0) vel.z = 0 }
      }
    }

    // 4. Multi-level interior floors, ceilings, walls & closed sliding doors (Levels 2 & 1)
    if (interior) {
      const ir = interior.enforceInteriorBounds(pos, vel, currentAlt)
      if (ir?.landed) didLand = true
    }

    return { landed: didLand }
  }

  let interior = null

  function update(dt, time) {
    tryAttachStreamedExtras()

    // Smooth altitude descent / stabilization (no deck-shaking bob so standing/landing is rock-solid!)
    currentAlt += (targetAlt - currentAlt) * min(1, dt * 1.15)
    roll += (targetRoll - roll) * min(1, dt * 1.2)
    pitch += (targetPitch - pitch) * min(1, dt * 1.2)
    const liveAlt = currentAlt
    carrierGroup.position.set(ox, liveAlt, oz)
    carrierGroup.rotation.set(pitch, 0, roll)

    if (interior) interior.update(dt, w.player, w.hooks?.teleport)

    // Functional Launch_Door proximity check (opens automatically when player approaches the real doorway)
    const doorWorldX = ox
    const doorWorldZ = oz + hZ0
    const distToDoor = hypot(w.player.x - doorWorldX, w.player.z - doorWorldZ)
    const nearY = w.player.y >= liveAlt + DECK_OFFSET_Y - 2 && w.player.y <= liveAlt + DECK_OFFSET_Y + DOOR_HEIGHT + 6
    doorTarget = (doorUnlocked && distToDoor < 24 && nearY) ? 1 : 0
    doorOpen += (doorTarget - doorOpen) * min(1, dt * 2.2)

    if (launchDoorMesh) {
      // Smoothly lift the actual Launch_Door GLB mesh upward (unscaled local units: 15.0 = full height)
      launchDoorMesh.position.y = launchDoorBaseY + doorOpen * 14.5
    }

    syncSolids(liveAlt)

    // Compromised engine smoke cue
    for (const t of turbines) {
      if (t.compromised) {
        t.washMat.opacity = 0.08 + 0.1 * abs(sin(time * 12 + t.id))
        t.damageSmokeT -= dt
        if (t.damageSmokeT <= 0 && w.dust) {
          t.damageSmokeT = isMob ? 0.6 : 0.35
          localToWorld(t.localPos.x, t.localPos.y + 4, t.localPos.z, _tmpV)
          w.dust(_tmpV)
        }
      }
    }

    if (radarObj) radarObj.rotation.y += dt * 0.9
  }

  function restoreGround() {
    w.groundAt = origGroundAt
  }

  const carrierApi = {
    group: carrierGroup,
    worldGroup,
    turbines,
    baseAlt: BASE_ALT,
    deckOffsetY: DECK_OFFSET_Y,
    hangarEntrance: new V(ox, BASE_ALT + DECK_OFFSET_Y, oz + hZ0),
    hangarInterior: new V(ox, BASE_ALT + DECK_OFFSET_Y, oz + HANGAR_CENTER_Z),
    carrierLength,
    carrierWidth,
    doorSolid,
    get altitude() { return currentAlt },
    get deckY() { return currentAlt + DECK_OFFSET_Y },
    get doorOpen() { return doorOpen },
    get isDoorPassable() { return doorOpen >= 0.72 },
    localToWorld,
    setEngineCompromised,
    setDescentState,
    setDoorUnlocked,
    enforcePlayerBounds,
    update,
    restoreGround,
    get interior() { return interior }
  }
  interior = buildHelicarrierInterior(w, carrierApi)
  return carrierApi
}
