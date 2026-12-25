import * as T from 'three'

// Native Free Flight waterfront city districts (Brickell Miami & Midtown Manhattan).
// Uses the EXACT same lot schema & createBuildings() factory as the original city so
// EVERY building has 100% identical models, PBR glass/stone/brick textures, collision,
// voxelized laser/repulsor carving, Stormbreaker damage, leaning gravity collapse,
// falling debris, rubble bedding, fire/smoke, and street ground physics!
export const FREEFLIGHT_DISTRICTS = [
  {
    id: 'brickell_miami',
    name: 'Brickell Miami',
    bounds: [-1610, -470, -1010, 190], // [x0, z0, x1, z1]
    center: [-1310, 0, -140],
    cols: [-1520, -1416, -1312, -1208, -1104],
    rows: [-372, -268, -164, -60, 44, 136],
    styles: [0, 3, 4, 1, 0, 3], // Bright coastal glass & modern waterfront towers
    minFloors: 8,
    maxFloors: 42,
    seedBase: 41001
  },
  {
    id: 'midtown_manhattan',
    name: 'Midtown Manhattan',
    bounds: [1010, -510, 1670, 210],
    center: [1340, 0, -150],
    cols: [1104, 1208, 1312, 1416, 1520, 1608],
    rows: [-412, -308, -204, -100, 4, 108],
    styles: [0, 3, 4, 2, 1, 5], // Dense Midtown glass supertalls + classic stone/brick blocks
    minFloors: 10,
    maxFloors: 48,
    seedBase: 72007
  }
]

function prng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

// Generate native createBuildings() lots for both new cities (zero overlap with original city!).
export function generateDistrictLots(startId = 1000) {
  const lots = []
  let nextId = startId
  for (const d of FREEFLIGHT_DISTRICTS) {
    const rand = prng(d.seedBase)
    const cx = d.center[0], cz = d.center[2]
    for (let ci = 0; ci < d.cols.length; ci++) {
      for (let ri = 0; ri < d.rows.length; ri++) {
        // Leave central waterfront plaza / open avenue intersection clear
        if (ci === 2 && ri === 2) continue
        const bx = d.cols[ci]
        const bz = d.rows[ri]
        // Split each city block into 2 realistic buildings separated by a mid-block alley
        const splitX = (ci + ri) % 2 === 0
        const subs = splitX
          ? [{ ox: -20, oz: 0, w: 34, d: 72 }, { ox: 20, oz: 0, w: 34, d: 72 }]
          : [{ ox: 0, oz: -20, w: 72, d: 34 }, { ox: 0, oz: 20, w: 72, d: 34 }]
        for (const sub of subs) {
          const x = bx + sub.ox
          const z = bz + sub.oz
          const distFromCore = Math.hypot(x - cx, z - cz)
          const coreBoost = Math.max(0, 1 - distFromCore / 360)
          const w = Math.max(18, Math.round((sub.w - 4 - rand() * 5) / 2) * 2)
          const dep = Math.max(18, Math.round((sub.d - 4 - rand() * 5) / 2) * 2)
          const rawFloors = d.minFloors + Math.floor((rand() * 0.65 + coreBoost * 0.6) * (d.maxFloors - d.minFloors))
          const floors = Math.max(d.minFloors, Math.min(d.maxFloors, rawFloors))
          const style = d.styles[Math.floor(rand() * d.styles.length)]
          lots.push({
            id: nextId++,
            x,
            z,
            w,
            d: dep,
            floors,
            style,
            seed: Math.floor(rand() * 2147483646) + 1,
            district: d.id
          })
        }
      }
    }
  }
  return lots
}

// Lightweight asphalt street grid, seawall foundation & lane markings for both new waterfront cities.
export function createFreeFlightDistricts(scene) {
  const root = new T.Group()
  root.name = 'FreeFlightDistrictGrounds'
  scene.add(root)

  const asphaltMat = new T.MeshStandardMaterial({ color: 0x262b33, roughness: 0.92, metalness: 0.06 })
  const sidewalkMat = new T.MeshStandardMaterial({ color: 0x6c727a, roughness: 0.88, metalness: 0.04 })
  const seawallMat = new T.MeshStandardMaterial({ color: 0x3b414a, roughness: 0.9, metalness: 0.08 })
  const stripeMat = new T.MeshBasicMaterial({ color: 0xd8a832 })

  for (const d of FREEFLIGHT_DISTRICTS) {
    const [x0, z0, x1, z1] = d.bounds
    const W = x1 - x0, D = z1 - z0
    const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5
    const grp = new T.Group()
    grp.name = d.id + '_ground'
    root.add(grp)

    // Solid waterfront island foundation + asphalt surface at exact y = 0
    const island = new T.Mesh(new T.BoxGeometry(W, 5.6, D), seawallMat)
    island.position.set(cx, -2.82, cz)
    island.receiveShadow = true
    grp.add(island)

    const road = new T.Mesh(new T.PlaneGeometry(W - 8, D - 8), asphaltMat)
    road.rotation.x = -Math.PI / 2
    road.position.set(cx, -0.01, cz)
    road.receiveShadow = true
    grp.add(road)

    // Raised concrete sidewalks under each city block
    const blockGeo = new T.BoxGeometry(82, 0.24, 82)
    for (const bx of d.cols) {
      for (const bz of d.rows) {
        const pad = new T.Mesh(blockGeo, sidewalkMat)
        pad.position.set(bx, 0.02, bz)
        pad.receiveShadow = true
        grp.add(pad)
      }
    }

    // Crisp yellow avenue center lines along streets between blocks
    const aveGeoZ = new T.PlaneGeometry(0.45, D - 24)
    for (let i = 0; i < d.cols.length - 1; i++) {
      const mx = (d.cols[i] + d.cols[i + 1]) * 0.5
      const line = new T.Mesh(aveGeoZ, stripeMat)
      line.rotation.x = -Math.PI / 2
      line.position.set(mx, 0.015, cz)
      grp.add(line)
    }
    const aveGeoX = new T.PlaneGeometry(W - 24, 0.45)
    for (let i = 0; i < d.rows.length - 1; i++) {
      const mz = (d.rows[i] + d.rows[i + 1]) * 0.5
      const line = new T.Mesh(aveGeoX, stripeMat)
      line.rotation.x = -Math.PI / 2
      line.position.set(cx, 0.015, mz)
      grp.add(line)
    }
  }

  function isLand(x, z) {
    for (const d of FREEFLIGHT_DISTRICTS) {
      const [x0, z0, x1, z1] = d.bounds
      if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return true
    }
    return false
  }

  return {
    root,
    districts: FREEFLIGHT_DISTRICTS,
    isLand,
    update() {},
    ray() { return null },
    damage() { return 0 },
    reset() {}
  }
}
