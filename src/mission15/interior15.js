import * as T from 'three'
import { cloneM15Asset, fitM15Model } from './assets15.js'

const { min, max, abs, hypot } = Math
const V = T.Vector3

// Complete 3-level explorable Helicarrier interior built strictly from real CC0 GLBs
// (sci-fi-props-asset-pack, CC0 1.0) fitted cleanly inside the 320m x 76m exterior carrier.
//
// Every single floor, ceiling, exterior bulkhead, room partition wall, doorway frame,
// pillar, and closed sliding-door registers its own exact box in `w.solids` so:
//   - Iron Man cannot fall through any floor or clip through any wall/ceiling/hull.
//   - Repulsors, missiles, enemy fire & target-lock LOS are blocked by solid walls/closed doors.
//   - Enemies remain contained inside their designated chambers.
export function buildHelicarrierInterior(w, carrier) {
  const ox = w.origin.x
  const oz = w.origin.z
  const baseAlt = carrier.baseAlt

  // Relative deck heights (synced to carrier.baseAlt = 220)
  //   Level 3 (Flight Deck & Hangar): deckOffsetY = +20 -> world Y = 240
  //   Level 2 (Main Interior Deck):   L2_OFFSET   = +4  -> world Y = 224  (10m clear ceiling)
  //   Level 1 (Engineering/Reactor):  L1_OFFSET   = -12 -> world Y = 208  (12m clear ceiling)
  const L3_OFF = carrier.deckOffsetY
  const L2_OFF = L3_OFF - 16
  const L1_OFF = L2_OFF - 16
  const L2_H = 10.5
  const L1_H = 12.0

  const root = new T.Group()
  root.name = 'M15_HelicarrierInterior'
  carrier.group.add(root)

  const level2Group = new T.Group()
  level2Group.name = 'M15_Level2_MainDeck'
  root.add(level2Group)

  const level1Group = new T.Group()
  level1Group.name = 'M15_Level1_Engineering'
  root.add(level1Group)

  const solids = [] // { solid, lx0, ly0, lz0, lx1, ly1, lz1, isDoor, isFloor, isCeiling }
  const floors = [] // { lx0, lx1, lz0, lz1, ly }
  const ceilings = [] // { lx0, lx1, lz0, lz1, ly }
  const doors = [] // { id, name, mesh, basePos, axis, slideDist, lx, ly, lz, open, target, unlocked, solidEntry }
  const rooms = {}

  function addBoxCollider(lx0, ly0, lz0, lx1, ly1, lz1, opts = {}) {
    const s = w.addSolid(
      ox + min(lx0, lx1), baseAlt + min(ly0, ly1), oz + min(lz0, lz1),
      ox + max(lx0, lx1), baseAlt + max(ly0, ly1), oz + max(lz0, lz1),
      { walk: opts.walk !== false, ground: !!opts.ground }
    )
    const entry = {
      solid: s,
      lx0: min(lx0, lx1), ly0: min(ly0, ly1), lz0: min(lz0, lz1),
      lx1: max(lx0, lx1), ly1: max(ly0, ly1), lz1: max(lz0, lz1),
      isDoor: !!opts.isDoor,
      isFloor: !!opts.isFloor,
      isCeiling: !!opts.isCeiling
    }
    solids.push(entry)
    return entry
  }

  function addFloor(lx0, lx1, lz0, lz1, ly) {
    floors.push({ lx0: min(lx0, lx1), lx1: max(lx0, lx1), lz0: min(lz0, lz1), lz1: max(lz0, lz1), ly })
    addBoxCollider(lx0, ly - 1.4, lz0, lx1, ly, lz1, { walk: true, ground: true, isFloor: true })
  }

  function addCeiling(lx0, lx1, lz0, lz1, ly) {
    ceilings.push({ lx0: min(lx0, lx1), lx1: max(lx0, lx1), lz0: min(lz0, lz1), lz1: max(lz0, lz1), ly })
    addBoxCollider(lx0, ly, lz0, lx1, ly + 1.4, lz1, { walk: true, isCeiling: true })
  }

  function placeProp(parent, key, lx, ly, lz, opts = {}) {
    const c = cloneM15Asset(key, { cloneMaterials: true })
    if (!c) return null
    const fitted = fitM15Model(c, {
      height: opts.height ?? null,
      length: opts.length ?? null,
      centerY: !!opts.centerY,
      yaw: opts.yaw ?? 0
    })
    fitted.root.position.set(lx, ly, lz)
    parent.add(fitted.root)
    return fitted
  }

  // Real architectural shell panel (for interior rooms whose GLB props sit inside)
  // NOTE: Uses corridor-section.glb / tech-pillar.glb as visible architecture; colliders are invisible physics boxes.
  function addRoomLight(parent, lx, ly, lz, color = 0x7fd8ff, intensity = 12, distance = 42) {
    const pt = new T.PointLight(color, intensity, distance, 1.5)
    pt.position.set(lx, ly, lz)
    parent.add(pt)
    return pt
  }

  function addSlidingDoor(parent, id, name, lx, ly, lz, yaw = 0, unlocked = true) {
    const wHalf = 4.6
    const h = 7.4
    const fitted = placeProp(parent, 'm15Door', lx, ly, lz, { height: h, yaw })
    // Collider oriented by yaw (0 = blocks Z passage, ±PI/2 = blocks X passage)
    const alongX = abs(Math.sin(yaw)) < 0.7
    const entry = alongX
      ? addBoxCollider(lx - wHalf, ly, lz - 1.1, lx + wHalf, ly + h, lz + 1.1, { isDoor: true })
      : addBoxCollider(lx - 1.1, ly, lz - wHalf, lx + 1.1, ly + h, lz + wHalf, { isDoor: true })
    const d = {
      id, name,
      mesh: fitted?.root || null,
      baseY: ly,
      lx, ly, lz,
      open: 0,
      target: 0,
      unlocked,
      solidEntry: entry
    }
    doors.push(d)
    return d
  }

  // Helper: register a room box with its world bounds for monster containment + triggers
  function defineRoom(id, label, lx0, lx1, lz0, lz1, ly, lh, level) {
    rooms[id] = {
      id, label, level,
      lx0, lx1, lz0, lz1, ly, lh,
      bounds: {
        x0: ox + lx0 + 1.6,
        x1: ox + lx1 - 1.6,
        z0: oz + lz0 + 1.6,
        z1: oz + lz1 - 1.6,
        y: baseAlt + ly,
        h: lh
      },
      center: new V(ox + (lx0 + lx1) * 0.5, baseAlt + ly, oz + (lz0 + lz1) * 0.5),
      triggered: false
    }
    return rooms[id]
  }

  // Helper: build a wall with an optional doorway opening (never lets player clip through wall frame!)
  function addWallZ(lx, ly, lz0, lz1, lh, doorZ = null, doorHalf = 4.6) {
    const t = 1.4
    if (doorZ == null) {
      addBoxCollider(lx - t * 0.5, ly, lz0, lx + t * 0.5, ly + lh, lz1)
    } else {
      if (doorZ - doorHalf > lz0) addBoxCollider(lx - t * 0.5, ly, lz0, lx + t * 0.5, ly + lh, doorZ - doorHalf)
      if (doorZ + doorHalf < lz1) addBoxCollider(lx - t * 0.5, ly, doorZ + doorHalf, lx + t * 0.5, ly + lh, lz1)
      // Doorway lintel above opening
      addBoxCollider(lx - t * 0.5, ly + 7.4, doorZ - doorHalf, lx + t * 0.5, ly + lh, doorZ + doorHalf)
    }
  }
  function addWallX(lz, ly, lx0, lx1, lh, doorX = null, doorHalf = 4.6) {
    const t = 1.4
    if (doorX == null) {
      addBoxCollider(lx0, ly, lz - t * 0.5, lx1, ly + lh, lz + t * 0.5)
    } else {
      if (doorX - doorHalf > lx0) addBoxCollider(lx0, ly, lz - t * 0.5, doorX - doorHalf, ly + lh, lz + t * 0.5)
      if (doorX + doorHalf < lx1) addBoxCollider(doorX + doorHalf, ly, lz - t * 0.5, lx1, ly + lh, lz + t * 0.5)
      addBoxCollider(doorX - doorHalf, ly + 7.4, lz - t * 0.5, doorX + doorHalf, ly + lh, lz + t * 0.5)
    }
  }

  // ==========================================================================
  // LEVEL 2 — MAIN INTERIOR DECK (Y = baseAlt + 4 = 224, inside hull)
  // ==========================================================================
  // Central Spine Corridor: X ∈ [-10, +10], Z ∈ [-18, +114]
  addFloor(-10, 10, -18, 114, L2_OFF)
  addCeiling(-10, 10, -18, 114, L2_OFF + L2_H)
  // Tile REAL corridor-section.glb segments down the spine
  for (let z = -10; z <= 106; z += 14.5) {
    placeProp(level2Group, 'm15Corridor', 0, L2_OFF, z, { height: L2_H, length: 16 })
  }
  addRoomLight(level2Group, 0, L2_OFF + 8, 86, 0x7fd8ff, 14, 48)
  addRoomLight(level2Group, 0, L2_OFF + 8, 30, 0x7fd8ff, 14, 48)
  defineRoom('l2_spine', 'MAIN SPINE CORRIDOR', -10, 10, -18, 114, L2_OFF, L2_H, 2)

  // Shaft pad connecting Level 3 Hangar rear-left <-> Level 2 Spine aft
  placeProp(level2Group, 'm15Pad', 0, L2_OFF + 0.08, 104, { length: 9 })

  // Port Wing: Security & Storage Room (X: -28..-10, Z: 48..88)
  addFloor(-28, -10, 48, 88, L2_OFF)
  addCeiling(-28, -10, 48, 88, L2_OFF + L2_H)
  addWallZ(-28, L2_OFF, 48, 88, L2_H)
  addWallX(48, L2_OFF, -28, -10, L2_H)
  addWallX(88, L2_OFF, -28, -10, L2_H)
  addWallZ(-10, L2_OFF, 48, 88, L2_H, 68)
  addSlidingDoor(level2Group, 'd_security', 'SECURITY WING', -10, L2_OFF, 68, Math.PI / 2, true)
  placeProp(level2Group, 'm15Server', -24, L2_OFF, 56, { height: 5.0 })
  placeProp(level2Group, 'm15Server', -24, L2_OFF, 64, { height: 5.0 })
  placeProp(level2Group, 'm15Locker', -24, L2_OFF, 78, { height: 4.4 })
  placeProp(level2Group, 'm15Crate', -18, L2_OFF, 82, { height: 2.2 })
  placeProp(level2Group, 'm15Terminal', -16, L2_OFF, 54, { height: 3.2, yaw: Math.PI })
  addRoomLight(level2Group, -19, L2_OFF + 8, 68, 0x55d8ff, 12, 34)
  defineRoom('l2_security', 'SECURITY & STORAGE', -28, -10, 48, 88, L2_OFF, L2_H, 2)

  // Starboard Wing: Monster Containment Chamber A (X: +10..+28, Z: 48..88)
  addFloor(10, 28, 48, 88, L2_OFF)
  addCeiling(10, 28, 48, 88, L2_OFF + L2_H)
  addWallZ(28, L2_OFF, 48, 88, L2_H)
  addWallX(48, L2_OFF, 10, 28, L2_H)
  addWallX(88, L2_OFF, 10, 28, L2_H)
  addWallZ(10, L2_OFF, 48, 88, L2_H, 68)
  addSlidingDoor(level2Group, 'd_contain_a', 'CONTAINMENT A', 10, L2_OFF, 68, Math.PI / 2, true)
  placeProp(level2Group, 'm15CryoPod', 23, L2_OFF, 58, { height: 5.2, yaw: -Math.PI / 2 })
  placeProp(level2Group, 'm15CryoPod', 23, L2_OFF, 76, { height: 5.2, yaw: -Math.PI / 2 })
  addRoomLight(level2Group, 19, L2_OFF + 8, 68, 0xff5a38, 12, 34)
  defineRoom('l2_contain_a', 'CONTAINMENT CHAMBER A', 10, 28, 48, 88, L2_OFF, L2_H, 2)

  // Port Mid: Monster Containment Chamber B (X: -28..-10, Z: 4..44)
  addFloor(-28, -10, 4, 44, L2_OFF)
  addCeiling(-28, -10, 4, 44, L2_OFF + L2_H)
  addWallZ(-28, L2_OFF, 4, 44, L2_H)
  addWallX(4, L2_OFF, -28, -10, L2_H)
  addWallX(44, L2_OFF, -28, -10, L2_H)
  addWallZ(-10, L2_OFF, 4, 44, L2_H, 24)
  addSlidingDoor(level2Group, 'd_contain_b', 'CONTAINMENT B', -10, L2_OFF, 24, Math.PI / 2, true)
  placeProp(level2Group, 'm15CryoPod', -23, L2_OFF, 14, { height: 5.2, yaw: Math.PI / 2 })
  placeProp(level2Group, 'm15CryoPod', -23, L2_OFF, 34, { height: 5.2, yaw: Math.PI / 2 })
  addRoomLight(level2Group, -19, L2_OFF + 8, 24, 0xff8a2e, 12, 34)
  defineRoom('l2_contain_b', 'CONTAINMENT CHAMBER B', -28, -10, 4, 44, L2_OFF, L2_H, 2)

  // Starboard Mid: Monster Containment Chamber C (X: +10..+28, Z: 4..44)
  addFloor(10, 28, 4, 44, L2_OFF)
  addCeiling(10, 28, 4, 44, L2_OFF + L2_H)
  addWallZ(28, L2_OFF, 4, 44, L2_H)
  addWallX(4, L2_OFF, 10, 28, L2_H)
  addWallX(44, L2_OFF, 10, 28, L2_H)
  addWallZ(10, L2_OFF, 4, 44, L2_H, 24)
  addSlidingDoor(level2Group, 'd_contain_c', 'CONTAINMENT C', 10, L2_OFF, 24, Math.PI / 2, true)
  placeProp(level2Group, 'm15CryoPod', 23, L2_OFF, 14, { height: 5.2, yaw: -Math.PI / 2 })
  placeProp(level2Group, 'm15CryoPod', 23, L2_OFF, 34, { height: 5.2, yaw: -Math.PI / 2 })
  addRoomLight(level2Group, 19, L2_OFF + 8, 24, 0xff3b52, 12, 34)
  defineRoom('l2_contain_c', 'CONTAINMENT CHAMBER C', 10, 28, 4, 44, L2_OFF, L2_H, 2)

  // Spine wall segments between doorways (keeps corridor sealed!)
  addWallZ(-10, L2_OFF, -18, 4, L2_H)
  addWallZ(10, L2_OFF, -18, 4, L2_H)
  addWallZ(-10, L2_OFF, 88, 114, L2_H)
  addWallZ(10, L2_OFF, 88, 114, L2_H)
  addWallX(114, L2_OFF, -10, 10, L2_H)

  // Forward Large Monster Combat Arena (X: -28..+28, Z: -98..-18, ceiling 12.5m)
  const ARENA_H = 12.5
  addFloor(-28, 28, -98, -18, L2_OFF)
  addCeiling(-28, 28, -98, -18, L2_OFF + ARENA_H)
  addWallZ(-28, L2_OFF, -98, -18, ARENA_H)
  addWallZ(28, L2_OFF, -98, -18, ARENA_H)
  addWallX(-98, L2_OFF, -28, 28, ARENA_H)
  addWallX(-18, L2_OFF, -28, 28, ARENA_H, 0)
  addSlidingDoor(level2Group, 'd_arena', 'COMBAT ARENA', 0, L2_OFF, -18, 0, true)
  for (const [px, pz] of [[-16, -40], [16, -40], [-16, -72], [16, -72]]) {
    placeProp(level2Group, 'm15Pillar', px, L2_OFF, pz, { height: ARENA_H - 0.5 })
    addBoxCollider(px - 2.2, L2_OFF, pz - 2.2, px + 2.2, L2_OFF + ARENA_H, pz + 2.2)
  }
  placeProp(level2Group, 'm15Pad', 0, L2_OFF + 0.08, -88, { length: 10 })
  addRoomLight(level2Group, 0, L2_OFF + 10, -58, 0xffaa55, 22, 70)
  defineRoom('l2_arena', 'MONSTER COMBAT ARENA', -28, 28, -98, -18, L2_OFF, ARENA_H, 2)

  // ==========================================================================
  // LEVEL 1 — ENGINEERING, REACTOR & BOSS VAULT (Y = baseAlt - 12 = 208)
  // ==========================================================================
  addFloor(-28, 28, -110, 96, L1_OFF)
  addCeiling(-28, 28, -110, 96, L1_OFF + L1_H)
  addWallZ(-28, L1_OFF, -110, 96, L1_H)
  addWallZ(28, L1_OFF, -110, 96, L1_H)
  addWallX(-110, L1_OFF, -28, 28, L1_H)
  addWallX(96, L1_OFF, -28, 28, L1_H)
  // Partition wall between Engineering/Reactor (Z: -24..+96) and Boss Vault (Z: -110..-24)
  addWallX(-24, L1_OFF, -28, 28, L1_H, 0)
  addSlidingDoor(level1Group, 'd_boss_vault', 'FINAL BOSS VAULT', 0, L1_OFF, -24, 0, true)

  // Centerpiece real reactor-core.glb & generators
  placeProp(level1Group, 'm15ReactorProp', 0, L1_OFF, 36, { height: 10.5 })
  addBoxCollider(-4.5, L1_OFF, 31.5, 4.5, L1_OFF + 10.5, 40.5)
  placeProp(level1Group, 'm15Generator', -20, L1_OFF, 52, { height: 5.2, yaw: Math.PI / 2 })
  placeProp(level1Group, 'm15Generator', 20, L1_OFF, 52, { height: 5.2, yaw: -Math.PI / 2 })
  placeProp(level1Group, 'm15Barrel', -18, L1_OFF, 22, { height: 2.1 })
  placeProp(level1Group, 'm15Barrel', 18, L1_OFF, 22, { height: 2.1 })
  placeProp(level1Group, 'm15Cargo', -18, L1_OFF, 74, { height: 2.8 })
  placeProp(level1Group, 'm15Cargo', 18, L1_OFF, 74, { height: 2.8 })
  placeProp(level1Group, 'm15Pad', 0, L1_OFF + 0.08, -88, { length: 10 })
  addRoomLight(level1Group, 0, L1_OFF + 10, 36, 0x3ee4ff, 22, 72)
  addRoomLight(level1Group, 0, L1_OFF + 10, -68, 0xff4632, 22, 72)

  defineRoom('l1_engineering', 'ENGINEERING & REACTOR', -28, 28, -24, 96, L1_OFF, L1_H, 1)
  defineRoom('l1_boss_vault', 'FINAL BOSS VAULT', -28, 28, -110, -24, L1_OFF, L1_H, 1)

  // Command Bridge interior props inside the Island room (Level 3)
  placeProp(root, 'm15CmdTable', 32, L3_OFF + 11.2, -22, { height: 2.0 })
  placeProp(root, 'm15Holo', 32, L3_OFF + 13.2, -22, { height: 1.4 })
  placeProp(root, 'm15Terminal', 31, L3_OFF + 11.2, -16, { height: 2.4, yaw: Math.PI })
  // Hangar access lift pad to descend to Level 2 Spine
  placeProp(root, 'm15Pad', 0, L3_OFF + 0.12, 118, { length: 10 })

  // Sync dynamic collider elevations with Helicarrier live altitude
  function syncAltitude(liveAlt) {
    for (const s of solids) {
      s.solid.min.y = liveAlt + s.ly0
      s.solid.max.y = liveAlt + s.ly1
    }
    for (const d of doors) {
      const open = d.open >= 0.72
      d.solidEntry.solid.walk = !open
      // Lift collider box completely out of ray/LOS/projectile path while door is open!
      // Restores exact frame bounds when closed so w.los(), ray(), bolts & target lock respect doors.
      if (open) {
        d.solidEntry.solid.min.y = liveAlt + d.ly + 7.4
        d.solidEntry.solid.max.y = liveAlt + d.ly + 14.8
      }
    }
  }

  // Smooth vertical lift pads linking Level 3 <-> Level 2 <-> Level 1 (with real visible pads)
  let liftCooldown = 0
  function checkLifts(dt, playerPos, teleportFn) {
    liftCooldown = max(0, liftCooldown - dt)
    if (liftCooldown > 0 || !teleportFn) return
    const liveAlt = carrier.altitude
    const links = [
      // Level 3 Hangar <-> Level 2 Spine
      { x: ox, y: liveAlt + L3_OFF, z: oz + 118, tx: ox, ty: liveAlt + L2_OFF + 0.2, tz: oz + 104, yaw: Math.PI, msg: 'DECK 2 · MAIN INTERIOR' },
      { x: ox, y: liveAlt + L2_OFF, z: oz + 104, tx: ox, ty: liveAlt + L3_OFF + 0.2, tz: oz + 118, yaw: Math.PI, msg: 'DECK 3 · HANGAR BAY' },
      // Level 2 Arena <-> Level 1 Engineering/Boss Vault
      { x: ox, y: liveAlt + L2_OFF, z: oz - 88, tx: ox, ty: liveAlt + L1_OFF + 0.2, tz: oz - 88, yaw: 0, msg: 'DECK 1 · ENGINEERING & VAULT' },
      { x: ox, y: liveAlt + L1_OFF, z: oz - 88, tx: ox, ty: liveAlt + L2_OFF + 0.2, tz: oz - 88, yaw: Math.PI, msg: 'DECK 2 · COMBAT ARENA' }
    ]
    for (const l of links) {
      if (hypot(playerPos.x - l.x, playerPos.z - l.z) < 5.0 && abs(playerPos.y - l.y) < 3.5) {
        liftCooldown = 2.6
        teleportFn(new V(l.tx, l.ty, l.tz), l.yaw)
        w.say?.(l.msg, 2.0)
        return
      }
    }
  }

  // Enforce multi-level interior floors, ceilings, walls & closed doors on REAL player pos & vel
  function enforceInteriorBounds(pos, vel, liveAlt) {
    let landed = false
    const lx = pos.x - ox
    const lz = pos.z - oz
    const r = 1.25

    // Floor support across Level 2 & Level 1 slabs
    for (const f of floors) {
      const fy = liveAlt + f.ly
      if (lx >= f.lx0 - 0.5 && lx <= f.lx1 + 0.5 && lz >= f.lz0 - 0.5 && lz <= f.lz1 + 0.5) {
        if (pos.y <= fy + 0.14 && pos.y >= fy - 3.6) {
          pos.y = fy + 0.02
          if (vel && vel.y < 0) vel.y = 0
          landed = true
        }
      }
    }
    // Ceiling clamp across Level 2 & Level 1 slabs
    for (const c of ceilings) {
      const cy = liveAlt + c.ly
      if (lx >= c.lx0 && lx <= c.lx1 && lz >= c.lz0 && lz <= c.lz1) {
        if (pos.y > cy - 2.1 && pos.y < cy + 1.5) {
          pos.y = cy - 2.1
          if (vel && vel.y > 0) vel.y = 0
        }
      }
    }
    // Horizontal push-back for all interior walls, pillars & closed doors
    for (const e of solids) {
      const s = e.solid
      if (!s.walk || e.isFloor || e.isCeiling) continue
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
    return { landed }
  }

  function getActiveRoom(pos) {
    const liveAlt = carrier.altitude
    for (const r of Object.values(rooms)) {
      const y0 = liveAlt + r.ly - 1
      const y1 = liveAlt + r.ly + r.lh + 1
      if (pos.x >= r.bounds.x0 - 2 && pos.x <= r.bounds.x1 + 2 &&
          pos.z >= r.bounds.z0 - 2 && pos.z <= r.bounds.z1 + 2 &&
          pos.y >= y0 && pos.y <= y1) {
        return r
      }
    }
    return null
  }

  function update(dt, playerPos, teleportFn) {
    const liveAlt = carrier.altitude
    // Update all interior sliding doors (open when player approaches doorway)
    for (const d of doors) {
      const dwx = ox + d.lx
      const dwz = oz + d.lz
      const dwy = liveAlt + d.ly
      const dist = hypot(playerPos.x - dwx, playerPos.z - dwz)
      const nearY = abs(playerPos.y - dwy) < 8.5
      d.target = (d.unlocked && dist < 13.5 && nearY) ? 1 : 0
      d.open += (d.target - d.open) * min(1, dt * 3.0)
      if (d.mesh) d.mesh.position.y = d.baseY + d.open * 7.2
    }
    syncAltitude(liveAlt)
    checkLifts(dt, playerPos, teleportFn)
  }

  return {
    root,
    rooms,
    doors,
    solids,
    floors,
    ceilings,
    L3_OFF,
    L2_OFF,
    L1_OFF,
    update,
    syncAltitude,
    enforceInteriorBounds,
    getActiveRoom
  }
}
