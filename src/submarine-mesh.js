import * as T from 'three'

/**
 * Engineered 3D Mechanical Submarine / Underwater Exploration Vehicle.
 * Replaces primitive box placeholders with a hydrodynamic lathe pressure hull,
 * conning tower, articulated dive planes, vertical rudder, ducted 5-blade propeller,
 * floodlights, sonar dome, and optional deck weapon turret.
 */
export function createSubmarineMesh({
  scale = 1,
  withTurret = false,
  hullColor = 0x1c2836,
  trimColor = 0x3b4d5e,
  accentColor = 0x26c6da,
} = {}) {
  const group = new T.Group()
  group.name = 'SubmarineVehicle'

  const hullMat = new T.MeshStandardMaterial({
    color: hullColor,
    roughness: 0.36,
    metalness: 0.78,
    emissive: 0xff6a1a,
    emissiveIntensity: 0,
  })
  const trimMat = new T.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.32,
    metalness: 0.84,
  })
  const darkMat = new T.MeshStandardMaterial({
    color: 0x0d141c,
    roughness: 0.5,
    metalness: 0.68,
  })
  const brassMat = new T.MeshStandardMaterial({
    color: 0xc59b45,
    roughness: 0.28,
    metalness: 0.9,
  })
  const glowMat = new T.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 1.6,
    roughness: 0.2,
  })
  const warnMat = new T.MeshStandardMaterial({
    color: 0xff8c24,
    emissive: 0xff6a1a,
    emissiveIntensity: 1.2,
    roughness: 0.25,
  })

  // 1. Hydrodynamic Teardrop Pressure Hull (LatheGeometry rotated to align +Z bow / -Z stern)
  const profile = [
    new T.Vector2(0.0, 21.0),
    new T.Vector2(1.4, 20.6),
    new T.Vector2(3.1, 19.4),
    new T.Vector2(4.4, 17.2),
    new T.Vector2(5.1, 13.5),
    new T.Vector2(5.2, 4.0),
    new T.Vector2(4.9, -4.0),
    new T.Vector2(4.0, -10.5),
    new T.Vector2(2.6, -15.5),
    new T.Vector2(1.2, -19.2),
    new T.Vector2(0.5, -20.5),
    new T.Vector2(0.0, -20.5),
  ]
  const hullGeo = new T.LatheGeometry(profile, 24)
  hullGeo.rotateX(Math.PI / 2)
  hullGeo.scale(1.08, 0.86, 1.0)
  const hull = new T.Mesh(hullGeo, hullMat)
  hull.position.y = 3.6
  hull.castShadow = true
  hull.receiveShadow = true
  group.add(hull)

  // Raised hull rib bands & port/starboard ballast fairings
  for (const zBand of [-8, 0, 8, 14]) {
    const band = new T.Mesh(new T.TorusGeometry(4.85, 0.16, 8, 24), trimMat)
    band.scale.set(1.08, 0.86, 1.0)
    band.position.set(0, 3.6, zBand)
    group.add(band)
  }

  for (const sx of [-1, 1]) {
    const ballast = new T.Mesh(new T.BoxGeometry(1.1, 1.4, 22.0), darkMat)
    ballast.position.set(sx * 5.2, 2.5, 1.0)
    group.add(ballast)

    // Side floodlight pods
    const pod = new T.Mesh(new T.CylinderGeometry(0.42, 0.52, 1.4, 12), trimMat)
    pod.rotation.x = Math.PI / 2
    pod.position.set(sx * 3.8, 3.5, 17.6)
    group.add(pod)

    const lens = new T.Mesh(new T.CircleGeometry(0.36, 12), glowMat)
    lens.position.set(sx * 3.8, 3.5, 18.32)
    group.add(lens)
  }

  // Forward sonar dome
  const sonar = new T.Mesh(new T.SphereGeometry(1.25, 16, 12), darkMat)
  sonar.scale.set(1, 0.8, 0.7)
  sonar.position.set(0, 2.9, 20.6)
  group.add(sonar)

  // 2. Streamlined Conning Tower (Sail), Bridge Viewport & Periscope Mast
  const sailShape = new T.Shape()
  sailShape.moveTo(-4.8, 0)
  sailShape.lineTo(4.2, 0)
  sailShape.lineTo(2.8, 5.2)
  sailShape.lineTo(-3.8, 5.2)
  sailShape.closePath()
  const sailGeo = new T.ExtrudeGeometry(sailShape, { depth: 2.2, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.25, bevelSegments: 2 })
  sailGeo.rotateY(Math.PI / 2)
  sailGeo.translate(-1.1, 7.2, -1.0)
  const sail = new T.Mesh(sailGeo, hullMat)
  sail.castShadow = true
  group.add(sail)

  // Bridge viewport strip
  const bridgeGlass = new T.Mesh(new T.BoxGeometry(1.9, 0.55, 0.6), glowMat)
  bridgeGlass.position.set(0, 11.1, 2.6)
  group.add(bridgeGlass)

  // Periscope & radar masts
  const periscope = new T.Mesh(new T.CylinderGeometry(0.16, 0.2, 3.2, 10), trimMat)
  periscope.position.set(0, 13.8, 0.5)
  group.add(periscope)
  const mastCap = new T.Mesh(new T.BoxGeometry(0.26, 0.28, 0.65), glowMat)
  mastCap.position.set(0, 15.3, 0.75)
  group.add(mastCap)

  const beacon = new T.Mesh(new T.SphereGeometry(0.22, 8, 8), warnMat)
  beacon.position.set(0, 12.7, -2.5)
  group.add(beacon)

  // 3. Articulated Bow & Stern Dive Planes + Vertical Rudder
  const bowPlanes = new T.Group()
  bowPlanes.position.set(0, 9.6, 0.2)
  for (const sx of [-1, 1]) {
    const plane = new T.Mesh(new T.BoxGeometry(2.6, 0.18, 1.4), trimMat)
    plane.position.set(sx * 2.1, 0, 0)
    bowPlanes.add(plane)
  }
  group.add(bowPlanes)

  const sternPlanes = new T.Group()
  sternPlanes.position.set(0, 3.6, -17.5)
  for (const sx of [-1, 1]) {
    const plane = new T.Mesh(new T.BoxGeometry(3.2, 0.22, 1.8), trimMat)
    plane.position.set(sx * 2.4, 0, 0)
    sternPlanes.add(plane)
  }
  group.add(sternPlanes)

  const rudder = new T.Mesh(new T.BoxGeometry(0.24, 5.2, 2.2), trimMat)
  rudder.position.set(0, 3.6, -18.2)
  group.add(rudder)

  // 4. Shrouded 5-Blade Ducted Propeller
  const shroud = new T.Mesh(new T.CylinderGeometry(1.75, 1.9, 1.4, 20, 1, true), darkMat)
  shroud.rotation.x = Math.PI / 2
  shroud.position.set(0, 3.6, -20.4)
  group.add(shroud)

  const propeller = new T.Group()
  propeller.position.set(0, 3.6, -20.4)
  const hub = new T.Mesh(new T.ConeGeometry(0.45, 1.4, 12), brassMat)
  hub.rotation.x = -Math.PI / 2
  propeller.add(hub)
  const bladeGeo = new T.BoxGeometry(0.32, 1.45, 0.08)
  for (let i = 0; i < 5; i++) {
    const bPivot = new T.Group()
    bPivot.rotation.z = (i * Math.PI * 2) / 5
    const blade = new T.Mesh(bladeGeo, brassMat)
    blade.position.y = 0.85
    blade.rotation.y = 0.45
    bPivot.add(blade)
    propeller.add(bPivot)
  }
  group.add(propeller)

  // 5. Optional Deck Weapon Turret (for Mission 8 Leviathan Submarine Boss)
  let gun = null
  if (withTurret) {
    gun = new T.Group()
    gun.position.set(0, 7.2, 9.5)
    const mount = new T.Mesh(new T.CylinderGeometry(1.5, 1.9, 1.5, 14), trimMat)
    gun.add(mount)
    const barrel = new T.Mesh(new T.CylinderGeometry(0.38, 0.48, 6.2, 12), darkMat)
    barrel.rotation.x = Math.PI / 2
    barrel.position.set(0, 0.45, 3.0)
    gun.add(barrel)
    const muzzle = new T.Mesh(new T.CylinderGeometry(0.46, 0.46, 0.5, 12), warnMat)
    muzzle.rotation.x = Math.PI / 2
    muzzle.position.set(0, 0.45, 6.1)
    gun.add(muzzle)
    group.add(gun)
  }

  if (scale !== 1) group.scale.setScalar(scale)

  function update(dt, { speed = 8, turnRate = 0, diveRate = 0, flash = 0 } = {}) {
    propeller.rotation.z += dt * (4.0 + Math.abs(speed) * 0.65)
    hullMat.emissiveIntensity = flash * 1.3
    bowPlanes.rotation.x = T.MathUtils.clamp(diveRate * 0.35, -0.45, 0.45)
    sternPlanes.rotation.x = -bowPlanes.rotation.x * 0.8
    rudder.rotation.y = T.MathUtils.clamp(-turnRate * 0.45, -0.5, 0.5)
  }

  return { group, hullMat, gun, propeller, bowPlanes, sternPlanes, rudder, update }
}
