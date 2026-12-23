import * as T from 'three'
import { createAvengersTower } from './tower-interior.js'
import { createInteractionUI } from './dialogue.js'
import { loadAvengerAssets, cloneAvengerModel, hasAvengerModel } from '../age-of-ultron/assets.js'

const V = T.Vector3

// Coordinates ALL explorable interiors & Commander Nick Fury offices across the world:
// 1. Avengers Tower (5 floors, working elevator, Tony Stark's office, all Avengers NPCs, Nick Fury Command Office)
// 2. Meridian Skyport Airborne Command Office ("on the ship fly in air") — Nick Fury's bridge office mounted on carrier.root!
// 3. Downtown City Operations Office (36, 0, 290) — Nick Fury's field command office with automatic doors & tactical displays
// 4. Midtown Commercial Plaza (-36, 0, 290) — Explorable furnished lobby with automatic glass doors
export function createWorldInteriors(scene, { carrier, getIronManClone, sound, notify }) {
  const tower = createAvengersTower(scene, { getIronManClone })
  const ui = createInteractionUI({
    onFloorSelect: idx => {
      tower.selectFloor(idx)
      notify?.(`Avengers Lift · Floor ${idx + 1}: ${tower.floors[idx].name}`, 1.6)
    }
  })

  // Shared materials for secondary explorable offices & buildings
  const wallMat = new T.MeshStandardMaterial({ color: 0x1b293a, metalness: 0.4, roughness: 0.45 })
  const floorMat = new T.MeshStandardMaterial({ color: 0x121d2b, metalness: 0.5, roughness: 0.28 })
  const deskMat = new T.MeshStandardMaterial({ color: 0x0e1622, metalness: 0.65, roughness: 0.26 })
  const glassMat = new T.MeshStandardMaterial({ color: 0x5db0e6, transparent: true, opacity: 0.3, roughness: 0.08 })
  const screenMat = new T.MeshBasicMaterial({ color: 0x52dcff, toneMapped: false })
  const holoMat = new T.MeshBasicMaterial({ color: 0x4ee8ff, transparent: true, opacity: 0.55, wireframe: true, toneMapped: false })

  const box = (parent, mat, x, y, z, w, h, d) => {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }

  // Helper to build a furnished Command Office / Explorable Interior room with automatic sliding door
  function makeCommandOffice(parent, { name, x, y, z, w = 12, d = 11, dialogueKey = null, isShip = false }) {
    const g = new T.Group()
    g.name = name
    g.position.set(x, y, z)
    parent.add(g)

    box(g, floorMat, 0, 0.08, 0, w, 0.16, d)
    box(g, wallMat, 0, 4.4, 0, w, 0.22, d)
    box(g, screenMat, 0, 4.24, 0, w * 0.5, 0.08, 0.35)
    box(g, glassMat, -w / 2, 2.2, 0, 0.2, 4.2, d)
    box(g, glassMat, w / 2, 2.2, 0, 0.2, 4.2, d)
    box(g, wallMat, 0, 2.2, -d / 2, w, 4.2, 0.22)
    // Front wall with 3.8m automatic sliding door opening
    box(g, glassMat, -(w / 2 + 1.9) / 2, 2.2, d / 2, (w - 3.8) / 2, 4.2, 0.2)
    box(g, glassMat, (w / 2 + 1.9) / 2, 2.2, d / 2, (w - 3.8) / 2, 4.2, 0.2)
    const dL = box(g, glassMat, -0.95, 2.1, d / 2, 1.9, 4.0, 0.12)
    const dR = box(g, glassMat, 0.95, 2.1, d / 2, 1.9, 4.0, 0.12)

    // Executive desk, tactical screens & holographic city map
    box(g, deskMat, 0, 0.55, -1.6, 4.2, 1.1, 1.8)
    box(g, screenMat, 0, 2.2, -d / 2 + 0.25, 5.6, 1.7, 0.1)
    const holo = new T.Mesh(new T.CylinderGeometry(0.95, 0.95, 0.24, 16), holoMat)
    holo.position.set(0, 1.45, -1.6)
    g.add(holo)

    return {
      group: g, dL, dR, holo, w, d, x, y, z, dialogueKey, isShip,
      doorSlide: 0, npc: null, npcBuilt: false
    }
  }

  // 1. NICK FURY'S AIRBORNE COMMAND OFFICE aboard the Meridian Flying Ship!
  const shipOffice = carrier?.root
    ? makeCommandOffice(carrier.root, { name: 'MeridianFuryOffice', x: 0, y: 0.05, z: -26, w: 12, d: 10, dialogueKey: 'fury_ship', isShip: true })
    : null

  // 2. DOWNTOWN CITY OPERATIONS OFFICE (Nick Fury) near street spawn!
  const cityFuryOffice = makeCommandOffice(scene, { name: 'CityOpsFuryOffice', x: 18, y: 0, z: 304, w: 12, d: 11, dialogueKey: 'fury_city', isShip: false })

  // 3. MIDTOWN COMMERCIAL PLAZA LOBBY (Explorable City Building)
  const plazaOffice = makeCommandOffice(scene, { name: 'MidtownPlazaInterior', x: -18, y: 0, z: 304, w: 13, d: 12, dialogueKey: null, isShip: false })

  const offices = [shipOffice, cityFuryOffice, plazaOffice].filter(Boolean)

  let assetsRequested = false
  function requestModelsOnce() {
    if (assetsRequested) return
    assetsRequested = true
    loadAvengerAssets(['fury', 'thor', 'cap', 'hulk', 'widow', 'hawkeye'])
  }

  function ensureOfficeNpc(off) {
    if (!off.dialogueKey || off.npcBuilt) return
    if (typeof document !== 'undefined' && !hasAvengerModel('fury')) return
    off.npcBuilt = true
    const built = cloneAvengerModel('fury')
    const g = new T.Group()
    g.name = 'NPC_' + off.dialogueKey
    if (built?.scene) {
      g.add(built.scene)
    } else {
      const m = new T.Mesh(new T.CapsuleGeometry(0.32, 1.15, 6, 10), new T.MeshStandardMaterial({ color: 0x222a36 }))
      m.position.y = 0.92
      g.add(m)
    }
    g.position.set(0, 0.16, -3.1)
    off.group.add(g)
    off.npc = g
  }

  let activePromptNpc = null
  let lastElevShow = false
  const tmpW = new V()

  function update(dt, playerPos, time) {
    // Lazily warm character models when player approaches any HQ or flying ship
    if (!assetsRequested) {
      if (tower.inEntranceZone(playerPos) || tower.isInsideBounds(playerPos) || playerPos.y > 160 || playerPos.distanceTo(new V(34, 0, 294)) < 55) {
        requestModelsOnce()
      }
    }

    const tState = tower.update(dt, playerPos, time, sound)
    let nearestNpc = tState.nearestNpc ? { dialogue: tState.nearestNpc.dialogue, label: `Talk to ${tState.nearestNpc.id.replace('_tower', '').toUpperCase()}` } : null

    // Update Meridian Flying Ship office & City explorable offices
    for (const off of offices) {
      const worldCenter = off.isShip && carrier?.world
        ? carrier.world(tmpW.set(off.x, off.y, off.z))
        : tmpW.set(off.x, off.y, off.z)
      const dist = playerPos.distanceTo(worldCenter)
      off.group.visible = off.isShip ? true : dist < 95
      if (!off.group.visible) continue

      off.holo.rotation.y += dt * 0.9
      ensureOfficeNpc(off)

      const nearDoor = dist < off.d * 0.85
      off.doorSlide += ((nearDoor ? 1 : 0) - off.doorSlide) * Math.min(1, dt * 6)
      off.dL.position.x = -0.95 - off.doorSlide * 1.4
      off.dR.position.x = 0.95 + off.doorSlide * 1.4

      if (off.dialogueKey && dist < 5.5) {
        nearestNpc = { dialogue: off.dialogueKey, label: 'Talk to Nick Fury' }
      }
    }

    // Elevator UI panel when standing inside Avengers Tower lift cabin
    if (tState.inElevator) {
      ui.showElevator(tower.floors, tState.elevFloor, tState.elevTarget)
      lastElevShow = true
    } else if (lastElevShow) {
      ui.hideElevator()
      lastElevShow = false
    }

    // Interaction Prompt ("PRESS E TO TALK" + mobile tap button)
    if (nearestNpc && !ui.dialogueOpen) {
      activePromptNpc = nearestNpc
      ui.showPrompt(nearestNpc.label, 'E', () => ui.openDialogue(nearestNpc.dialogue))
    } else {
      activePromptNpc = null
      ui.hidePrompt()
    }

    return { insideTower: tState.inside, inElevator: tState.inElevator }
  }

  function handleKey(code) {
    if (ui.dialogueOpen) {
      if (code === 'Escape') { ui.closeDialogue(); return true }
      if (code === 'KeyE' || code === 'Enter' || code === 'Space') { ui.nextLine(); return true }
      return false
    }
    if (ui.elevatorOpen && /^Digit[1-5]$/.test(code)) {
      const idx = Number(code.slice(-1)) - 1
      tower.selectFloor(idx)
      notify?.(`Avengers Lift · Floor ${idx + 1}: ${tower.floors[idx].name}`, 1.6)
      return true
    }
    if (code === 'KeyE' && activePromptNpc) {
      ui.openDialogue(activePromptNpc.dialogue)
      return true
    }
    return false
  }

  function bypassBuildingCollision(p) {
    if (tower.inEntranceZone(p) || tower.isInsideBounds(p)) return true
    for (const off of offices) {
      if (off.isShip) continue
      if (Math.abs(p.x - off.x) < off.w * 0.65 && Math.abs(p.z - off.z) < off.d * 0.75 && p.y < 6) return true
    }
    return false
  }

  function floorAt(p) {
    const tf = tower.floorAt(p)
    if (tf !== null) return tf
    for (const off of offices) {
      if (off.isShip) continue
      if (Math.abs(p.x - off.x) < off.w * 0.55 && Math.abs(p.z - off.z) < off.d * 0.55 && p.y < 5.5) return off.y + 0.16
    }
    return null
  }

  return {
    tower,
    ui,
    update,
    handleKey,
    bypassBuildingCollision,
    floorAt,
    get officeCount() { return offices.length }
  }
}
