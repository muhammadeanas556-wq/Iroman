import * as T from 'three'
import { cloneM15Asset, fitM15Model } from './assets15.js'
import { detectDeviceProfile } from '../device-tier.js'

const { sin, cos, max, min, abs } = Math
const V = T.Vector3

// Mission 15 airborne Helicarrier & Pacific Ocean environment.
// Uses the real downloaded m15-carrier.glb, m15-hangar.glb, m15-bridge.glb, and m15-fighter-pad.glb,
// augmented with 3 massive original propulsion turbine engines, underside mechanical superstructure,
// radar mast array, aviation beacons, animated ocean surface, and cloud deck.
export function createHelicarrierWorld(w) {
  const isMob = (() => {
    try { const p = detectDeviceProfile(); return !!(p.isMobile || p.tier === 'low') } catch { return false }
  })()

  const worldGroup = new T.Group()
  worldGroup.name = 'M15_HelicarrierWorld'
  w.root.add(worldGroup)

  const ox = w.origin.x
  const oz = w.origin.z
  const BASE_ALT = 220 // Airborne cruising altitude above Pacific Ocean (y = 0)
  const DECK_OFFSET_Y = 20 // Local height of walkable flight deck relative to carrierGroup

  // Carrier transform group (moves vertically during engine sabotage / reactor overload)
  const carrierGroup = new T.Group()
  carrierGroup.name = 'M15_Helicarrier'
  carrierGroup.position.set(ox, BASE_ALT, oz)
  worldGroup.add(carrierGroup)

  // State for altitude descent & stabilization
  let currentAlt = BASE_ALT
  let targetAlt = BASE_ALT
  let targetRoll = 0
  let targetPitch = 0
  let roll = 0
  let pitch = 0

  // --- Shared PBR materials (reused to minimize draw calls) ---
  const darkMetal = new T.MeshStandardMaterial({ color: 0x262e39, metalness: 0.78, roughness: 0.38 })
  const armorSteel = new T.MeshStandardMaterial({ color: 0x3a4452, metalness: 0.72, roughness: 0.42 })
  const trimSteel = new T.MeshStandardMaterial({ color: 0x566272, metalness: 0.65, roughness: 0.45 })
  const hazardMat = new T.MeshStandardMaterial({ color: 0xd99b26, metalness: 0.35, roughness: 0.55 })
  const beaconRedMat = new T.MeshBasicMaterial({ color: 0xff2b2b, toneMapped: false })
  const beaconCyanMat = new T.MeshBasicMaterial({ color: 0x3ee4ff, toneMapped: false })
  const runwayGlowMat = new T.MeshBasicMaterial({ color: 0x8be9ff, toneMapped: false, transparent: true, opacity: 0.85 })
  darkMetal.userData.clonedMats = true
  armorSteel.userData.clonedMats = true
  trimSteel.userData.clonedMats = true
  hazardMat.userData.clonedMats = true

  // --- 1. Main Aircraft Carrier Hull (real downloaded GLB) ---
  let carrierLength = 320
  let carrierWidth = 76
  let deckLocalY = DECK_OFFSET_Y
  const carrierModel = cloneM15Asset('m15Carrier', { cloneMaterials: true })
  if (carrierModel) {
    // Hide strictly marine parts so it unmistakably reads as a futuristic airborne carrier
    const hideNames = /outer propeller|propeller|rudder|anchor/i
    carrierModel.scene.traverse(o => {
      if (o.name && hideNames.test(o.name)) o.visible = false
    })
    // Fit carrier to ~320m length; raw X is ~330m so scale ~0.97
    const sc = 320 / Math.max(carrierModel.size.x, carrierModel.size.z, 1)
    carrierModel.scene.scale.setScalar(sc)
    // Measure flight deck height before parenting
    let deckTop = 20
    const deckNode = carrierModel.nodes['Flight deck']
    if (deckNode) {
      carrierModel.scene.updateMatrixWorld(true)
      const db = new T.Box3().setFromObject(deckNode)
      deckTop = db.max.y
    } else {
      deckTop = carrierModel.box.max.y * sc * 0.38
    }
    // Center horizontally and align flight deck top at DECK_OFFSET_Y
    const cx = carrierModel.center.x * sc
    const cz = carrierModel.center.z * sc
    carrierModel.scene.position.set(-cx, DECK_OFFSET_Y - deckTop, -cz)
    // Rotate +90° around Y so carrier runs along Z axis (stern at +Z, bow at -Z)
    const pivot = new T.Group()
    pivot.rotation.y = Math.PI / 2
    pivot.add(carrierModel.scene)
    carrierGroup.add(pivot)
    carrierWidth = Math.min(carrierModel.size.x, carrierModel.size.z) * sc
    carrierLength = Math.max(carrierModel.size.x, carrierModel.size.z) * sc
  } else {
    // Safe geometric fallback only if GLB fails to load
    const hull = new T.Mesh(new T.BoxGeometry(68, 22, 300), armorSteel)
    hull.position.y = DECK_OFFSET_Y - 11
    carrierGroup.add(hull)
  }
  deckLocalY = DECK_OFFSET_Y

  // --- 2. Underside Mechanical Superstructure (makes the belly richly detailed in aerial flight) ---
  const bellyGroup = new T.Group()
  bellyGroup.name = 'M15_BellySuperstructure'
  const keelSpine = new T.Mesh(new T.BoxGeometry(24, 14, 240), darkMetal)
  keelSpine.position.set(0, -8, 0)
  bellyGroup.add(keelSpine)

  const ribGeo = new T.BoxGeometry(58, 5, 6)
  for (let z = -96; z <= 96; z += 32) {
    const rib = new T.Mesh(ribGeo, armorSteel)
    rib.position.set(0, -5, z)
    bellyGroup.add(rib)
  }
  // Ventral reactor bay housing & armored conduits
  const ventralCore = new T.Mesh(new T.CylinderGeometry(11, 14, 12, 12), darkMetal)
  ventralCore.position.set(0, -17, -12)
  const coreGlow = new T.Mesh(
    new T.RingGeometry(5.5, 9.5, 16).rotateX(Math.PI / 2),
    beaconCyanMat
  )
  coreGlow.position.set(0, -23.1, -12)
  bellyGroup.add(ventralCore, coreGlow)

  // Longitudinal power conduits linking belly core to the 3 turbines
  const conduitGeo = new T.CylinderGeometry(1.1, 1.1, 180, 6).rotateX(Math.PI / 2)
  for (const x of [-16, 16]) {
    const pipe = new T.Mesh(conduitGeo, trimSteel)
    pipe.position.set(x, -12.5, 8)
    bellyGroup.add(pipe)
  }
  // Ventral cargo bay frame
  const bellyBay = new T.Mesh(new T.BoxGeometry(36, 9, 54), armorSteel)
  bellyBay.position.set(0, -14.5, 62)
  const bayLight = new T.Mesh(new T.PlaneGeometry(24, 42).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: 0x1c4f66, side: T.DoubleSide }))
  bayLight.position.set(0, -19.1, 62)
  bellyGroup.add(bellyBay, bayLight)
  carrierGroup.add(bellyGroup)

  // --- 3. Three Massive Futuristic Propulsion Turbine Engines (Sabotage Targets!) ---
  const turbines = []
  const turbineSpecs = [
    { id: 0, label: 'PORT TURBINE', pos: [-54, -2, -18], armX: -32 },
    { id: 1, label: 'STARBOARD TURBINE', pos: [54, -2, -18], armX: 32 },
    { id: 2, label: 'STERN TURBINE', pos: [0, -14, 134], armX: 0 }
  ]
  const shroudGeo = new T.CylinderGeometry(18, 20, 14, 20, 1, true)
  const outerRingGeo = new T.TorusGeometry(19, 2.2, 8, 24).rotateX(Math.PI / 2)
  const bladeGeo = new T.BoxGeometry(34, 0.7, 3.6)
  const hubGeo = new T.CylinderGeometry(4.2, 5.4, 10, 12)
  const washGeo = new T.ConeGeometry(16, 62, 16, 1, true)

  for (const spec of turbineSpecs) {
    const g = new T.Group()
    g.name = `M15_Turbine_${spec.id}`
    g.position.set(spec.pos[0], spec.pos[1], spec.pos[2])

    const shroudMat = new T.MeshStandardMaterial({
      color: 0x2c3643, metalness: 0.82, roughness: 0.3, side: T.DoubleSide
    })
    shroudMat.userData.clonedMats = true
    const shroud = new T.Mesh(shroudGeo, shroudMat)
    const upperRing = new T.Mesh(outerRingGeo, armorSteel)
    upperRing.position.y = 6.5
    const lowerRing = new T.Mesh(outerRingGeo, hazardMat)
    lowerRing.position.y = -6.5
    const hub = new T.Mesh(hubGeo, trimSteel)

    const rotor = new T.Group()
    rotor.position.y = 1.5
    for (let i = 0; i < 6; i++) {
      const b = new T.Mesh(bladeGeo, darkMetal)
      b.rotation.y = (i * Math.PI) / 6
      rotor.add(b)
    }

    const glowRingMat = new T.MeshBasicMaterial({
      color: 0x45e8ff, transparent: true, opacity: 0.9, side: T.DoubleSide, toneMapped: false
    })
    glowRingMat.userData.clonedMats = true
    const glowRing = new T.Mesh(new T.RingGeometry(12.5, 16.5, 22).rotateX(Math.PI / 2), glowRingMat)
    glowRing.position.y = -5.5

    const washMat = new T.MeshBasicMaterial({
      color: 0x3ec8ff, transparent: true, opacity: 0.2, side: T.DoubleSide,
      blending: T.AdditiveBlending, depthWrite: false, toneMapped: false
    })
    washMat.userData.clonedMats = true
    const wash = new T.Mesh(washGeo, washMat)
    wash.rotation.x = Math.PI
    wash.position.y = -36

    g.add(shroud, upperRing, lowerRing, hub, rotor, glowRing, wash)
    carrierGroup.add(g)

    // Armored support pylon connecting nacelle to the carrier hull
    const pylon = new T.Mesh(
      spec.id < 2 ? new T.BoxGeometry(28, 7, 16) : new T.BoxGeometry(22, 10, 44),
      armorSteel
    )
    if (spec.id < 2) pylon.position.set(spec.armX, 0, spec.pos[2])
    else pylon.position.set(0, -10, 106)
    carrierGroup.add(pylon)

    turbines.push({
      id: spec.id,
      label: spec.label,
      group: g,
      rotor,
      glowRingMat,
      washMat,
      wash,
      localPos: new V(spec.pos[0], spec.pos[1], spec.pos[2]),
      compromised: false,
      restored: false,
      spinSpeed: 8.5,
      damageSmokeT: 0
    })
  }

  // --- 4. Hangar Bay Interior (real m15-hangar.glb mounted aft of the flight deck) ---
  const hangarClone = cloneM15Asset('m15Hangar', { cloneMaterials: true })
  if (hangarClone) {
    const fitted = fitM15Model(hangarClone, { length: 42, height: 14, yaw: Math.PI })
    fitted.root.position.set(0, DECK_OFFSET_Y, 108)
    carrierGroup.add(fitted.root)
  }

  // --- 5. Command Bridge Room (real m15-bridge.glb integrated at the island) ---
  const bridgeClone = cloneM15Asset('m15Bridge', { cloneMaterials: true })
  if (bridgeClone) {
    const fitted = fitM15Model(bridgeClone, { length: 24, height: 9, yaw: -Math.PI / 2 })
    fitted.root.position.set(27, DECK_OFFSET_Y + 12, 12)
    carrierGroup.add(fitted.root)
  }

  // --- 6. Parked Aircraft on Pads (real m15-fighter-pad.glb along flight deck lanes) ---
  const padSpots = [
    { x: -24, z: 74, yaw: 0.25 },
    { x: -24, z: 32, yaw: 0.2 }
  ]
  if (!isMob) padSpots.push({ x: 22, z: -84, yaw: -0.35 })
  for (const ps of padSpots) {
    const padClone = cloneM15Asset('m15FighterPad', { cloneMaterials: true })
    if (!padClone) break
    const fitted = fitM15Model(padClone, { length: 18, yaw: ps.yaw })
    fitted.root.position.set(ps.x, DECK_OFFSET_Y + 0.08, ps.z)
    carrierGroup.add(fitted.root)
  }

  // --- 7. Radar Dish, Antenna Mast & Flight Deck Runway Strip Lights ---
  const radarDish = new T.Group()
  radarDish.position.set(28, DECK_OFFSET_Y + 38, 12)
  const dishBar = new T.Mesh(new T.BoxGeometry(11, 1.4, 1.2), trimSteel)
  const dishFin = new T.Mesh(new T.BoxGeometry(0.8, 3.2, 1.6), armorSteel)
  dishFin.position.y = -1.8
  const topBeacon = new T.Mesh(new T.SphereGeometry(0.85, 8, 8), beaconRedMat)
  topBeacon.position.y = 2.6
  radarDish.add(dishBar, dishFin, topBeacon)
  carrierGroup.add(radarDish)

  // Subtle glowing runway guide lights down the center & edges of the flight deck
  const lightGeo = new T.BoxGeometry(0.9, 0.22, 4.5)
  for (let z = -132; z <= 92; z += 28) {
    const lC = new T.Mesh(lightGeo, runwayGlowMat)
    lC.position.set(0, DECK_OFFSET_Y + 0.12, z)
    carrierGroup.add(lC)
    const lL = new T.Mesh(lightGeo, beaconCyanMat)
    lL.position.set(-28, DECK_OFFSET_Y + 0.12, z)
    carrierGroup.add(lL)
    const lR = new T.Mesh(lightGeo, beaconRedMat)
    lR.position.set(28, DECK_OFFSET_Y + 0.12, z)
    carrierGroup.add(lR)
  }

  // --- 8. Pacific Ocean Surface & Low Altitude Cloud Layer (makes skyborne height unmistakable!) ---
  const oceanGeo = new T.PlaneGeometry(5200, 5200, isMob ? 12 : 24, isMob ? 12 : 24).rotateX(-Math.PI / 2)
  const oceanMat = new T.MeshStandardMaterial({
    color: 0x0b3859,
    emissive: 0x031828,
    roughness: 0.26,
    metalness: 0.55
  })
  oceanMat.userData.clonedMats = true
  const ocean = new T.Mesh(oceanGeo, oceanMat)
  ocean.position.set(ox, 0, oz)
  worldGroup.add(ocean)

  // Lightweight drifting cloud banks below and flanking the carrier
  const clouds = []
  const cloudGeo = new T.SphereGeometry(1, isMob ? 6 : 8, isMob ? 5 : 6)
  const cloudMat = new T.MeshBasicMaterial({
    color: 0xdcebf7, transparent: true, opacity: 0.28, depthWrite: false
  })
  cloudMat.userData.clonedMats = true
  const cloudCount = isMob ? 14 : 26
  for (let i = 0; i < cloudCount; i++) {
    const c = new T.Mesh(cloudGeo, cloudMat)
    const ang = (i / cloudCount) * Math.PI * 2 + (i % 3) * 0.4
    const rad = 180 + (i % 5) * 140
    const sx = 65 + (i % 4) * 32
    c.scale.set(sx, 12 + (i % 3) * 6, sx * (0.65 + (i % 2) * 0.3))
    c.position.set(ox + cos(ang) * rad, 85 + (i % 4) * 28, oz + sin(ang) * rad)
    worldGroup.add(c)
    clouds.push({ mesh: c, speed: 4 + (i % 5) * 2.2 })
  }

  // Register solid walkable flight deck slab in w.solids (updated dynamically when carrier descends)
  const deckSolid = w.addSolid(
    ox - 36, BASE_ALT + DECK_OFFSET_Y - 12, oz - 154,
    ox + 36, BASE_ALT + DECK_OFFSET_Y, oz + 148,
    { walk: true, ground: true }
  )

  // Helper: convert local carrier coordinate to world coordinate
  const _tmpV = new V()
  function localToWorld(x, y, z, out = new V()) {
    out.set(x, y, z)
    return carrierGroup.localToWorld(out)
  }

  // Set engine sabotage visual state
  function setEngineCompromised(id, compromised) {
    const t = turbines[id]
    if (!t) return
    t.compromised = !!compromised
    t.restored = !compromised
    if (compromised) {
      t.glowRingMat.color.setHex(0xff5222)
      t.washMat.color.setHex(0xff5c1f)
      t.washMat.opacity = 0.08
      t.spinSpeed = 1.6
    } else {
      t.glowRingMat.color.setHex(0x45e8ff)
      t.washMat.color.setHex(0x3ec8ff)
      t.washMat.opacity = 0.22
      t.spinSpeed = 8.5
    }
  }

  function setDescentState(altOffset = 0, bankRoll = 0, nosePitch = 0) {
    targetAlt = BASE_ALT + altOffset
    targetRoll = bankRoll
    targetPitch = nosePitch
  }

  // Override w.groundAt cleanly for Mission 15 so Tony and ground units stand on the actual flight deck!
  const origGroundAt = w.groundAt
  w.groundAt = (x, z) => {
    const dx = x - ox
    const dz = z - oz
    if (abs(dx) <= 37 && dz >= -156 && dz <= 150) {
      return currentAlt + deckLocalY
    }
    return 0 // Ocean surface
  }

  function update(dt, time) {
    // Smooth altitude descent / stabilization
    currentAlt += (targetAlt - currentAlt) * min(1, dt * 1.15)
    roll += (targetRoll - roll) * min(1, dt * 1.2)
    pitch += (targetPitch - pitch) * min(1, dt * 1.2)
    const bob = sin(time * 0.65) * 1.4
    carrierGroup.position.set(ox, currentAlt + bob, oz)
    carrierGroup.rotation.set(pitch + sin(time * 0.35) * 0.008, 0, roll + cos(time * 0.42) * 0.008)

    // Keep solid deck collider locked to actual flight deck height
    const deckY = currentAlt + bob + deckLocalY
    deckSolid.min.y = deckY - 14
    deckSolid.max.y = deckY

    // Spin turbine blades & animate compromised engine smoke
    for (const t of turbines) {
      t.rotor.rotation.y += t.spinSpeed * dt
      if (t.compromised) {
        const flicker = 0.55 + 0.45 * sin(time * 14 + t.id * 2)
        t.glowRingMat.opacity = flicker
        t.damageSmokeT -= dt
        if (t.damageSmokeT <= 0 && w.dust) {
          t.damageSmokeT = isMob ? 0.55 : 0.32
          localToWorld(t.localPos.x, t.localPos.y + 4, t.localPos.z, _tmpV)
          w.dust(_tmpV)
        }
      } else {
        t.glowRingMat.opacity = 0.85 + 0.1 * sin(time * 4 + t.id)
      }
    }

    // Rotate radar dish
    radarDish.rotation.y += dt * 1.35

    // Blinking aviation beacons
    const blink = sin(time * 3.8) > 0.25
    beaconRedMat.color.setHex(blink ? 0xff2b2b : 0x5c1111)

    // Gentle cloud drift beneath carrier
    for (const c of clouds) {
      c.mesh.position.z += c.speed * dt
      if (c.mesh.position.z > oz + 900) c.mesh.position.z = oz - 900
    }
  }

  function restoreGround() {
    w.groundAt = origGroundAt
  }

  return {
    group: carrierGroup,
    worldGroup,
    turbines,
    baseAlt: BASE_ALT,
    deckOffsetY: DECK_OFFSET_Y,
    carrierLength,
    carrierWidth,
    get altitude() { return currentAlt },
    get deckY() { return currentAlt + deckLocalY },
    localToWorld,
    setEngineCompromised,
    setDescentState,
    update,
    restoreGround
  }
}
