import * as T from 'three'
import { runway } from '../runway.js'
import { cloneAvengerModel, hasAvengerModel } from '../age-of-ultron/assets.js'

const V = T.Vector3

// Avengers Tower (converted from the existing Aegis Tower at X = -156, Z = 144, W = 48, D = 52):
// - Giant illuminated 3D Avengers "A" Emblem mounted on the tower exterior
// - Ground-floor Main Entrance (X = -156, Z = 170) with automatic sliding glass doors (physical walk-in!)
// - 5 fully furnished, interconnected floors linked by a working moving elevator:
//     Floor 1 (Y =  0m): Reception Lobby, Security Scanners, Giant Avengers Logo Wall & Central Atrium
//     Floor 2 (Y = 24m): Training Arena, Medical/Recovery Bay & Armory (Captain America, Black Widow, Hawkeye)
//     Floor 3 (Y = 48m): Technology Lab, Bruce Banner Bio-Lab & Computer Control Room (Hulk / Bruce Banner)
//     Floor 4 (Y = 72m): Avengers Penthouse Lounge, Meeting Room, Observation Deck & Nick Fury's Command Office (Thor, Nick Fury)
//     Floor 5 (Y = 96m): Tony Stark's Main Executive Office, Holographic Displays & Panoramic City View (Tony Stark)

export const TOWER_FLOORS = [
  { index: 0, y: -14, short: 'B1', name: 'Underground Hangar & Launch' },
  { index: 1, y: 0,   short: 'F1', name: 'Reception Lobby & Atrium' },
  { index: 2, y: 24,  short: 'F2', name: 'Training, Med & Armory' },
  { index: 3, y: 48,  short: 'F3', name: 'Tech & Banner Labs' },
  { index: 4, y: 72,  short: 'F4', name: 'Lounge & Fury Command' },
  { index: 5, y: 96,  short: 'F5', name: "Tony Stark's Office" }
]

const CX = runway.x // -156
const CZ = runway.z // 144
const HALF_W = 21.5
const HALF_D = 23.5
const DOOR_Z = CZ + HALF_D // 167.5 (aligned flush with exterior Z = 170 portico)

function makeAvengersLogo(scale = 1, emissive = 0x5be8ff) {
  const g = new T.Group()
  const mat = new T.MeshStandardMaterial({
    color: 0xd8f4ff,
    emissive,
    emissiveIntensity: 1.65,
    metalness: 0.75,
    roughness: 0.2,
    toneMapped: false
  })
  const ring = new T.Mesh(new T.TorusGeometry(2.3 * scale, 0.24 * scale, 10, 32), mat)
  g.add(ring)
  const leftLeg = new T.Mesh(new T.BoxGeometry(0.45 * scale, 4.9 * scale, 0.35 * scale), mat)
  leftLeg.position.set(-0.75 * scale, 0.1 * scale, 0)
  leftLeg.rotation.z = -0.32
  g.add(leftLeg)
  const rightLeg = new T.Mesh(new T.BoxGeometry(0.45 * scale, 4.4 * scale, 0.35 * scale), mat)
  rightLeg.position.set(0.75 * scale, -0.1 * scale, 0)
  rightLeg.rotation.z = 0.08
  g.add(rightLeg)
  const cross = new T.Mesh(new T.BoxGeometry(2.1 * scale, 0.4 * scale, 0.35 * scale), mat)
  cross.position.set(0.05 * scale, -0.55 * scale, 0)
  g.add(cross)
  return g
}

export function createAvengersTower(scene, { getIronManClone }) {
  const exteriorRoot = new T.Group()
  exteriorRoot.name = 'AvengersTowerExterior'
  scene.add(exteriorRoot)

  const interiorRoot = new T.Group()
  interiorRoot.name = 'AvengersTowerInterior'
  interiorRoot.visible = false
  scene.add(interiorRoot)

  // Shared PBR materials for crisp futuristic Avengers Tower aesthetic + low draw overhead
  const floorMat = new T.MeshStandardMaterial({ color: 0x162233, metalness: 0.45, roughness: 0.25 })
  const wallMat = new T.MeshStandardMaterial({ color: 0x1e2d40, metalness: 0.35, roughness: 0.45 })
  const trimMat = new T.MeshStandardMaterial({ color: 0x4b627a, metalness: 0.8, roughness: 0.28 })
  const glassMat = new T.MeshStandardMaterial({ color: 0x62b4e8, transparent: true, opacity: 0.28, metalness: 0.15, roughness: 0.08 })
  const darkDeskMat = new T.MeshStandardMaterial({ color: 0x0f1824, metalness: 0.65, roughness: 0.28 })
  const warmCouchMat = new T.MeshStandardMaterial({ color: 0x4a352c, metalness: 0.1, roughness: 0.78 })
  const holoMat = new T.MeshBasicMaterial({ color: 0x4ee8ff, transparent: true, opacity: 0.52, wireframe: true, toneMapped: false })
  const screenMat = new T.MeshBasicMaterial({ color: 0x56dcff, toneMapped: false })
  const warmLightMat = new T.MeshBasicMaterial({ color: 0xffd796, toneMapped: false })
  const greenHoloMat = new T.MeshBasicMaterial({ color: 0x48ff8c, transparent: true, opacity: 0.55, wireframe: true, toneMapped: false })

  const box = (parent, mat, x, y, z, w, h, d) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }

  // 1. EXTERIOR: Iconic Giant Glowing Avengers "A" Logo high on the facade + Ground-Level Entrance Portico & Automatic Doors!
  const skyLogo = makeAvengersLogo(4.2, 0x5ee8ff)
  skyLogo.position.set(CX, 152, CZ + 26.8)
  exteriorRoot.add(skyLogo)

  // Street-level glass portico & automatic sliding entrance doors at Z = CZ + 26 (170)
  box(exteriorRoot, trimMat, CX, 5.2, CZ + 26.6, 12.5, 0.5, 4.2)
  box(exteriorRoot, screenMat, CX, 4.92, CZ + 28.5, 9.6, 0.14, 0.12)
  const entranceLogo = makeAvengersLogo(0.75, 0x5ee8ff)
  entranceLogo.position.set(CX, 7.6, CZ + 27.6)
  exteriorRoot.add(entranceLogo)

  const doorLeft = box(exteriorRoot, glassMat, CX - 2.1, 2.5, CZ + 26.2, 4.1, 4.9, 0.16)
  const doorRight = box(exteriorRoot, glassMat, CX + 2.1, 2.5, CZ + 26.2, 4.1, 4.9, 0.16)
  box(exteriorRoot, trimMat, CX - 4.4, 2.5, CZ + 26.2, 0.45, 5.0, 0.45)
  box(exteriorRoot, trimMat, CX + 4.4, 2.5, CZ + 26.2, 0.45, 5.0, 0.45)

  // 2. INTERIOR COLLISION SOLIDS & ROOMS
  const colliders = [] // { minX, maxX, minY, maxY, minZ, maxZ, floorIdx }
  const addSolid = (minX, minY, minZ, maxX, maxY, maxZ, floorIdx = -1) => {
    colliders.push({ minX, minY, minZ, maxX, maxY, maxZ, floorIdx })
  }

  const holoSpinners = []
  const npcDefs = []

  // Build all 5 floors with distinct architectural layout, furniture, lighting & NPCs!
  for (const fl of TOWER_FLOORS) {
    const fy = fl.y
    const fg = new T.Group()
    fg.name = 'TowerFloor_' + fl.short
    interiorRoot.add(fg)

    // Floor slab & ceiling slab
    box(fg, floorMat, CX, fy - 0.18, CZ, HALF_W * 2, 0.36, HALF_D * 2)
    box(fg, wallMat, CX, fy + 6.4, CZ, HALF_W * 2, 0.36, HALF_D * 2)
    // Ceiling light strips
    for (const lx of [-11, 0, 11]) {
      box(fg, fl.index === 3 || fl.index === 4 ? warmLightMat : screenMat, CX + lx, fy + 6.18, CZ, 1.2, 0.08, 30)
    }

    // Perimeter glass/metallic walls (leave open entrance doorway on Floor 1 at +Z!)
    box(fg, glassMat, CX - HALF_W, fy + 3.1, CZ, 0.4, 6.2, HALF_D * 2)
    box(fg, glassMat, CX + HALF_W, fy + 3.1, CZ, 0.4, 6.2, HALF_D * 2)
    box(fg, wallMat, CX, fy + 3.1, CZ - HALF_D, HALF_W * 2, 6.2, 0.4)
    // Floor 1 (y === 0) south wall with wide 8.4m central doorway to street!
    if (fl.y === 0) {
      box(fg, glassMat, CX - 13.0, fy + 3.1, CZ + HALF_D, 17.0, 6.2, 0.4)
      box(fg, glassMat, CX + 13.0, fy + 3.1, CZ + HALF_D, 17.0, 6.2, 0.4)
    } else {
      box(fg, glassMat, CX, fy + 3.1, CZ + HALF_D, HALF_W * 2, 6.2, 0.4)
    }

    // Perimeter collision walls
    addSolid(CX - HALF_W - 0.5, fy, CZ - HALF_D, CX - HALF_W + 0.3, fy + 6.4, CZ + HALF_D, fl.index)
    addSolid(CX + HALF_W - 0.3, fy, CZ - HALF_D, CX + HALF_W + 0.5, fy + 6.4, CZ + HALF_D, fl.index)
    addSolid(CX - HALF_W, fy, CZ - HALF_D - 0.5, CX + HALF_W, fy + 6.4, CZ - HALF_D + 0.3, fl.index)
    if (fl.y === 0) {
      addSolid(CX - HALF_W, fy, CZ + HALF_D - 0.3, CX - 4.3, fy + 6.4, CZ + HALF_D + 0.5, fl.index)
      addSolid(CX + 4.3, fy, CZ + HALF_D - 0.3, CX + HALF_W, fy + 6.4, CZ + HALF_D + 0.5, fl.index)
    } else {
      addSolid(CX - HALF_W, fy, CZ + HALF_D - 0.3, CX + HALF_W, fy + 6.4, CZ + HALF_D + 0.5, fl.index)
    }

    // Elevator shaft frame at rear-center (X = CX, Z = CZ - 16.5)
    box(fg, trimMat, CX - 3.0, fy + 3.0, CZ - 16.5, 0.35, 6.0, 5.2)
    box(fg, trimMat, CX + 3.0, fy + 3.0, CZ - 16.5, 0.35, 6.0, 5.2)
    box(fg, wallMat, CX, fy + 3.0, CZ - 19.0, 6.2, 6.0, 0.35)
    box(fg, screenMat, CX, fy + 4.8, CZ - 13.9, 2.2, 0.32, 0.12)

    // Floor-specific interior furnishings & landmarks:
    if (fl.y === -14) {
      // B1 UNDERGROUND HANGAR & LAUNCH ACCESS BAY
      box(fg, screenMat, CX, fy + 0.08, CZ + 2, 10, 0.06, 0.25)
      box(fg, screenMat, CX, fy + 0.08, CZ - 4, 10, 0.06, 0.25)
      for (const sx of [-11, 11]) {
        box(fg, darkDeskMat, CX + sx, fy + 0.55, CZ + 2, 4.2, 1.1, 2.2)
        box(fg, screenMat, CX + sx, fy + 2.2, CZ - 2, 3.8, 1.8, 0.12)
      }
      const bayHolo = new T.Mesh(new T.TorusGeometry(1.4, 0.14, 10, 28), holoMat)
      bayHolo.position.set(CX, fy + 2.1, CZ + 2)
      fg.add(bayHolo); holoSpinners.push(bayHolo)
    } else if (fl.y === 0) {
      // FLOOR 1: Main Reception Lobby, Security Scanners, Giant Avengers Logo Wall & Central Atrium
      const wallLogo = makeAvengersLogo(1.55, 0x5be8ff)
      wallLogo.position.set(CX, fy + 3.6, CZ - 12.2)
      fg.add(wallLogo)
      // Reception desk
      box(fg, darkDeskMat, CX, fy + 0.65, CZ + 8, 7.6, 1.3, 1.8)
      box(fg, screenMat, CX, fy + 1.45, CZ + 7.5, 2.6, 0.55, 0.08)
      addSolid(CX - 3.8, fy, CZ + 7.1, CX + 3.8, fy + 1.5, CZ + 8.9, 0)
      // Security scanner arches
      for (const sx of [-5.5, 5.5]) {
        box(fg, trimMat, CX + sx, fy + 1.7, CZ + 16.5, 0.28, 3.4, 1.1)
        box(fg, screenMat, CX + sx, fy + 3.3, CZ + 16.5, 0.14, 0.18, 1.1)
      }
      // Lobby lounge seating
      for (const side of [-13.5, 13.5]) {
        box(fg, warmCouchMat, CX + side, fy + 0.45, CZ + 2, 2.4, 0.9, 6.5)
        box(fg, darkDeskMat, CX + side * 0.72, fy + 0.35, CZ + 2, 1.6, 0.7, 3.6)
      }
    } else if (fl.y === 24) {
      // FLOOR 2: Training Arena, Medical & Recovery Bay, Armory (Cap, Black Widow, Hawkeye)
      // Sparring mat
      box(fg, new T.MeshStandardMaterial({ color: 0x1c3554, roughness: 0.75 }), CX - 8, fy + 0.08, CZ + 4, 12, 0.16, 12)
      // Medical recovery pods on right
      for (const mz of [-4, 2, 8]) {
        box(fg, trimMat, CX + 13, fy + 0.55, CZ + mz, 3.4, 1.1, 1.8)
        box(fg, glassMat, CX + 13, fy + 1.35, CZ + mz, 3.0, 0.7, 1.4)
      }
      // Armory & tactical screens
      box(fg, darkDeskMat, CX + 12, fy + 1.1, CZ - 10, 6.5, 2.2, 1.2)
      box(fg, screenMat, CX + 12, fy + 2.6, CZ - 10, 5.4, 1.4, 0.1)
      npcDefs.push(
        { id: 'cap', modelKey: 'cap', dialogue: 'cap', pos: new V(CX - 8, fy, CZ + 5), yaw: 0.4 },
        { id: 'widow', modelKey: 'widow', dialogue: 'widow', pos: new V(CX + 10, fy, CZ - 6), yaw: -0.9 },
        { id: 'hawkeye', modelKey: 'hawkeye', dialogue: 'hawkeye', pos: new V(CX + 11, fy, CZ + 9), yaw: -2.1 }
      )
    } else if (fl.y === 48) {
      // FLOOR 3: Technology Laboratory, Bruce Banner Bio-Lab & Computer Control Room (Hulk / Bruce Banner)
      // Central holographic lab table
      box(fg, darkDeskMat, CX, fy + 0.55, CZ + 2, 6.4, 1.1, 3.4)
      const holo = new T.Mesh(new T.IcosahedronGeometry(1.15, 1), greenHoloMat)
      holo.position.set(CX, fy + 2.35, CZ + 2)
      fg.add(holo); holoSpinners.push(holo)
      // Glass lab partitions & server racks
      for (const sx of [-13, 13]) {
        box(fg, darkDeskMat, CX + sx, fy + 1.3, CZ - 2, 2.6, 2.6, 11)
        box(fg, screenMat, CX + sx - Math.sign(sx) * 1.35, fy + 1.7, CZ - 2, 0.1, 1.5, 9.5)
      }
      npcDefs.push({ id: 'hulk', modelKey: 'hulk', dialogue: 'hulk', pos: new V(CX - 5.5, fy, CZ + 4.5), yaw: 0.7 })
    } else if (fl.y === 72) {
      // FLOOR 4: Avengers Penthouse Lounge, Meeting Room, Observation Deck & Nick Fury's Command Office (Thor, Nick Fury)
      // Penthouse Lounge (left)
      box(fg, warmCouchMat, CX - 11, fy + 0.45, CZ + 8, 7.5, 0.9, 2.2)
      box(fg, warmCouchMat, CX - 14, fy + 0.45, CZ + 3, 2.2, 0.9, 6.5)
      box(fg, darkDeskMat, CX - 10, fy + 0.4, CZ + 3, 3.6, 0.8, 2.4)
      // Meeting holographic table (center)
      box(fg, darkDeskMat, CX, fy + 0.5, CZ + 1, 5.2, 1.0, 5.2)
      const globe = new T.Mesh(new T.SphereGeometry(1.25, 14, 10), holoMat)
      globe.position.set(CX, fy + 2.25, CZ + 1)
      fg.add(globe); holoSpinners.push(globe)
      // Nick Fury's Glass-Walled Command Office (right wing)
      box(fg, glassMat, CX + 7.5, fy + 3.1, CZ + 1, 0.24, 6.2, 14)
      box(fg, darkDeskMat, CX + 14.5, fy + 0.55, CZ + 2, 4.2, 1.1, 2.2)
      box(fg, screenMat, CX + 16.8, fy + 2.2, CZ + 2, 0.12, 2.2, 6.5)
      const tacMap = new T.Mesh(new T.CylinderGeometry(1.1, 1.1, 0.25, 16), holoMat)
      tacMap.position.set(CX + 14.5, fy + 1.45, CZ + 2)
      fg.add(tacMap); holoSpinners.push(tacMap)
      npcDefs.push(
        { id: 'thor', modelKey: 'thor', dialogue: 'thor', pos: new V(CX - 10, fy, CZ + 11), yaw: 0.2 },
        { id: 'fury_tower', modelKey: 'fury', dialogue: 'fury_tower', pos: new V(CX + 14.5, fy, CZ - 1.2), yaw: 0 }
      )
    } else if (fl.y === 96) {
      // FLOOR 5: Tony Stark's Main Executive Office & Panoramic City View!
      box(fg, darkDeskMat, CX, fy + 0.55, CZ + 6, 6.8, 1.1, 2.6)
      box(fg, screenMat, CX, fy + 1.65, CZ + 6.4, 4.4, 0.85, 0.08)
      const starkHolo = new T.Mesh(new T.TorusKnotGeometry(0.85, 0.22, 48, 8), holoMat)
      starkHolo.position.set(CX, fy + 2.75, CZ + 2)
      fg.add(starkHolo); holoSpinners.push(starkHolo)
      // Executive seating & tech displays
      box(fg, warmCouchMat, CX - 12, fy + 0.45, CZ + 4, 2.4, 0.9, 8.2)
      box(fg, warmCouchMat, CX + 12, fy + 0.45, CZ + 4, 2.4, 0.9, 8.2)
      const officeLogo = makeAvengersLogo(1.1, 0x5be8ff)
      officeLogo.position.set(CX, fy + 3.4, CZ - 12)
      fg.add(officeLogo)
      npcDefs.push({ id: 'tony', modelKey: 'ironman', dialogue: 'tony', pos: new V(CX, fy, CZ + 3.2), yaw: 0 })
    }
  }

  // 3. WORKING MOVING ELEVATOR CABIN (rides smoothly between Y = 0, 24, 48, 72, 96!)
  const elevCabin = new T.Group()
  elevCabin.name = 'AvengersElevatorCabin'
  box(elevCabin, floorMat, 0, -0.1, 0, 5.4, 0.2, 4.8)
  box(elevCabin, trimMat, 0, 4.2, 0, 5.4, 0.2, 4.8)
  box(elevCabin, warmLightMat, 0, 4.06, 0, 3.2, 0.08, 2.6)
  box(elevCabin, glassMat, -2.6, 2.1, 0, 0.16, 4.2, 4.8)
  box(elevCabin, glassMat, 2.6, 2.1, 0, 0.16, 4.2, 4.8)
  box(elevCabin, wallMat, 0, 2.1, -2.35, 5.4, 4.2, 0.16)
  const elevDoorL = box(elevCabin, glassMat, -1.25, 2.1, 2.35, 2.5, 4.1, 0.14)
  const elevDoorR = box(elevCabin, glassMat, 1.25, 2.1, 2.35, 2.5, 4.1, 0.14)
  elevCabin.position.set(CX, 0, CZ - 16.5)
  interiorRoot.add(elevCabin)

  // Elevator state machine (starts at F1 = index 1, y = 0)
  let elevFloor = 1
  let elevTarget = -1
  let elevY = 0
  let elevDoorOpen = 1 // 1 = open, 0 = closed
  let elevPhase = 'idle' // 'idle' | 'closing' | 'moving' | 'opening'
  let doorSlide = 0

  // Instantiate all 7 Tower NPCs immediately so interaction works with zero delay,
  // upgrading each NPC to its real GLB model as soon as loaded.
  const npcs = npcDefs.map(def => {
    const g = new T.Group()
    g.name = 'NPC_' + def.id
    const placeholder = new T.Mesh(
      new T.CapsuleGeometry(0.32, 1.15, 6, 10),
      new T.MeshStandardMaterial({ color: 0x4ae6ff, metalness: 0.45, roughness: 0.4 })
    )
    placeholder.position.y = 0.92
    g.add(placeholder)
    g.position.copy(def.pos)
    g.rotation.y = def.yaw
    interiorRoot.add(g)
    return { ...def, group: g, model: placeholder, upgraded: false }
  })

  function ensureNpcs() {
    for (const n of npcs) {
      if (n.upgraded) continue
      let real = null
      if (n.modelKey === 'ironman') real = getIronManClone?.() || null
      else if (n.modelKey && hasAvengerModel(n.modelKey)) real = cloneAvengerModel(n.modelKey)?.scene || null
      if (real) {
        n.group.clear()
        n.group.add(real)
        n.model = real
        n.upgraded = true
      }
    }
  }

  function isInsideBounds(p) {
    return (
      p.x >= CX - HALF_W - 1 && p.x <= CX + HALF_W + 1 &&
      p.z >= CZ - HALF_D - 1 && p.z <= CZ + HALF_D + 3.5 &&
      p.y >= -16 && p.y <= 106
    )
  }

  function inEntranceZone(p) {
    return Math.abs(p.x - CX) < 5.5 && Math.abs(p.z - (CZ + 26.2)) < 7.5 && p.y < 8
  }

  function inElevatorCabin(p) {
    return Math.abs(p.x - CX) < 2.6 && Math.abs(p.z - (CZ - 16.5)) < 2.4 && Math.abs(p.y - elevY) < 3.0
  }

  function selectFloor(idx) {
    if (idx < 0 || idx >= TOWER_FLOORS.length || idx === elevFloor) return
    elevTarget = idx
    elevPhase = 'closing'
  }

  function update(dt, playerPos, time, sound) {
    // 1. Automatic sliding entrance doors (open smoothly as player approaches!)
    const nearDoor = inEntranceZone(playerPos)
    const wantDoor = nearDoor ? 1 : 0
    doorSlide += (wantDoor - doorSlide) * Math.min(1, dt * 6.5)
    doorLeft.position.x = CX - 2.1 - doorSlide * 2.2
    doorRight.position.x = CX + 2.1 + doorSlide * 2.2

    // 2. Lazy distance streaming: render interior only when near or inside Avengers Tower!
    const distSq = (playerPos.x - CX) ** 2 + (playerPos.z - CZ) ** 2
    const active = distSq < 88 * 88 && playerPos.y < 140
    interiorRoot.visible = active
    if (!active) return { inside: false, inElevator: false, nearestNpc: null }

    ensureNpcs()

    // Rotate holograms & subtle NPC breathing/idle motion
    for (const h of holoSpinners) h.rotation.y += dt * 0.85
    for (let i = 0; i < npcs.length; i++) {
      npcs[i].model.position.y = Math.sin(time * 2.1 + i) * 0.025
    }

    // 3. Working Elevator motion & door animation
    const riding = inElevatorCabin(playerPos)
    if (elevPhase === 'closing') {
      elevDoorOpen = Math.max(0, elevDoorOpen - dt * 2.2)
      if (elevDoorOpen <= 0) {
        elevPhase = 'moving'
        sound?.click?.()
      }
    } else if (elevPhase === 'moving' && elevTarget >= 0) {
      const destY = TOWER_FLOORS[elevTarget].y
      const diff = destY - elevY
      const step = Math.sign(diff) * Math.min(Math.abs(diff), 18 * dt)
      elevY += step
      if (riding) playerPos.y = elevY + 0.03
      if (Math.abs(destY - elevY) < 0.05) {
        elevY = destY
        elevFloor = elevTarget
        elevTarget = -1
        elevPhase = 'opening'
        sound?.click?.()
      }
    } else if (elevPhase === 'opening') {
      elevDoorOpen = Math.min(1, elevDoorOpen + dt * 2.2)
      if (elevDoorOpen >= 1) elevPhase = 'idle'
    }

    elevCabin.position.y = elevY
    elevDoorL.position.x = -1.25 - elevDoorOpen * 1.15
    elevDoorR.position.x = 1.25 + elevDoorOpen * 1.15

    const inside = isInsideBounds(playerPos)
    // Snap player cleanly onto active floor slab / elevator floor so they never fall through!
    if (inside) {
      if (riding) {
        if (playerPos.y < elevY + 0.02) playerPos.y = elevY + 0.02
      } else {
        const fl = TOWER_FLOORS.find(f => playerPos.y >= f.y - 0.8 && playerPos.y <= f.y + 6.4)
        if (fl && playerPos.y < fl.y + 0.02) playerPos.y = fl.y + 0.02
      }
      // Simple horizontal wall containment inside tower bounds (allowing doorway exit at Floor 1 +Z)
      const onF1Doorway = playerPos.y < 6.2 && Math.abs(playerPos.x - CX) < 3.9 && playerPos.z > CZ + HALF_D - 1.5
      if (!onF1Doorway) {
        playerPos.x = Math.max(CX - HALF_W + 0.65, Math.min(CX + HALF_W - 0.65, playerPos.x))
        playerPos.z = Math.max(CZ - HALF_D + 0.65, Math.min(CZ + HALF_D - 0.65, playerPos.z))
      }
    }

    // Find closest interactable Avenger / Nick Fury NPC within 4.2 m on same floor
    let nearestNpc = null, bestD = 4.2
    for (const n of npcs) {
      if (Math.abs(n.pos.y - playerPos.y) > 3.0) continue
      const d = Math.hypot(n.pos.x - playerPos.x, n.pos.z - playerPos.z)
      if (d < bestD) { bestD = d; nearestNpc = n }
    }

    return {
      inside,
      inElevator: riding,
      elevFloor,
      elevTarget,
      nearestNpc
    }
  }

  function floorAt(p) {
    if (!isInsideBounds(p)) return null
    if (inElevatorCabin(p)) return elevY
    for (let i = TOWER_FLOORS.length - 1; i >= 0; i--) {
      const fy = TOWER_FLOORS[i].y
      if (p.y >= fy - 1.2 && p.y <= fy + 6.4) return fy
    }
    return 0
  }

  return {
    update,
    selectFloor,
    isInsideBounds,
    inEntranceZone,
    floorAt,
    floors: TOWER_FLOORS,
    get elevFloor() { return elevFloor },
    get elevY() { return elevY },
    get npcCount() { return npcDefs.length }
  }
}
