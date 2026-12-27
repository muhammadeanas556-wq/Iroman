import * as T from 'three'
import gsap from 'gsap'
import { runway } from './runway.js'

/**
 * Stark Tower Mechanical Launch Bay & Vertical Armour Deployment System.
 * Physically integrated into Stark Tower at (runway.x, runway.top, runway.spawnZ).
 * Sequences platform descent, mechanical lock release, blast doors, and launch handover via GSAP.
 */
export function createLaunchBay(scene) {
  const root = new T.Group()
  root.name = 'StarkTowerLaunchBay'
  const bx = runway.x
  const by = runway.top + 0.17
  const bz = runway.spawnZ
  root.position.set(bx, by, bz)
  scene.add(root)

  // Materials matching Stark Tower & runway.js PBR palette
  const hullMat = new T.MeshStandardMaterial({ color: 0x1a2636, metalness: 0.82, roughness: 0.34 })
  const steelMat = new T.MeshStandardMaterial({ color: 0x5c6d7e, metalness: 0.88, roughness: 0.28 })
  const darkMat = new T.MeshStandardMaterial({ color: 0x0b121c, metalness: 0.72, roughness: 0.45 })
  const goldMat = new T.MeshStandardMaterial({ color: 0xd09752, metalness: 0.9, roughness: 0.25 })
  const cyanStripMat = new T.MeshStandardMaterial({
    color: 0x53bbff,
    emissive: 0x53bbff,
    emissiveIntensity: 1.8,
    roughness: 0.2,
    metalness: 0.3,
  })
  const amberStripMat = new T.MeshStandardMaterial({
    color: 0xff9d28,
    emissive: 0xff9d28,
    emissiveIntensity: 1.4,
    roughness: 0.25,
    metalness: 0.3,
  })

  // 1. Recessed Launch Pit Ring & Deck Collar (around z = 0 local = spawnZ world)
  const collar = new T.Mesh(new T.RingGeometry(2.35, 3.35, 32), steelMat)
  collar.rotation.x = -Math.PI / 2
  collar.position.y = 0.025
  collar.receiveShadow = true
  root.add(collar)

  const glowRing = new T.Mesh(new T.RingGeometry(2.15, 2.34, 32), cyanStripMat)
  glowRing.rotation.x = -Math.PI / 2
  glowRing.position.y = 0.03
  root.add(glowRing)

  // 2. Vertical Elevator Guide Columns & Industrial Gantry Framing
  const colGeo = new T.BoxGeometry(0.45, 9.2, 0.45)
  const railGeo = new T.BoxGeometry(0.14, 9.0, 0.18)
  const stripGeo = new T.BoxGeometry(0.08, 8.2, 0.08)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new T.Mesh(colGeo, hullMat)
      col.position.set(sx * 3.8, 4.6, sz * 3.2)
      col.castShadow = true
      col.receiveShadow = true
      root.add(col)

      const rail = new T.Mesh(railGeo, steelMat)
      rail.position.set(sx * 3.45, 4.5, sz * 2.95)
      root.add(rail)

      const strip = new T.Mesh(stripGeo, cyanStripMat)
      strip.position.set(sx * 3.38, 4.5, sz * 2.86)
      root.add(strip)
    }

    // Side engineering stations / hydraulic manifolds
    const manifold = new T.Mesh(new T.BoxGeometry(1.1, 2.4, 7.6), darkMat)
    manifold.position.set(sx * 4.7, 1.2, 0)
    manifold.castShadow = true
    manifold.receiveShadow = true
    root.add(manifold)

    const trim = new T.Mesh(new T.BoxGeometry(0.12, 0.16, 7.4), goldMat)
    trim.position.set(sx * 4.12, 2.25, 0)
    root.add(trim)

    // Floor illuminated guide strips leading forward toward the launch exit (-Z)
    const floorStrip = new T.Mesh(new T.BoxGeometry(0.16, 0.03, 15.0), cyanStripMat)
    floorStrip.position.set(sx * 2.2, 0.02, -7.5)
    root.add(floorStrip)
  }

  // Overhead upper shaft housing (entry collar from upper Stark Tower)
  const upperCollar = new T.Mesh(new T.BoxGeometry(9.6, 1.1, 8.4), hullMat)
  upperCollar.position.set(0, 9.2, 0)
  root.add(upperCollar)

  // 3. Descending Vertical Armour Deployment Platform
  const platform = new T.Group()
  platform.position.set(0, 0, 0)
  root.add(platform)

  const padDisc = new T.Mesh(new T.CylinderGeometry(2.12, 2.25, 0.28, 24), steelMat)
  padDisc.position.y = -0.14
  padDisc.castShadow = true
  padDisc.receiveShadow = true
  platform.add(padDisc)

  const padCore = new T.Mesh(new T.CylinderGeometry(1.35, 1.35, 0.3, 24), darkMat)
  padCore.position.y = -0.13
  platform.add(padCore)

  const padRimGlow = new T.Mesh(new T.RingGeometry(1.38, 1.54, 24), cyanStripMat)
  padRimGlow.rotation.x = -Math.PI / 2
  padRimGlow.position.y = 0.025
  platform.add(padRimGlow)

  // Telescopic suspension arms connecting platform to upper carriage
  const strutGeo = new T.CylinderGeometry(0.11, 0.14, 9.2, 8)
  const struts = []
  for (const sx of [-1, 1]) {
    const strut = new T.Mesh(strutGeo, goldMat)
    strut.position.set(sx * 2.5, 4.6, 0)
    platform.add(strut)
    struts.push(strut)
  }

  // 4. Articulated Mechanical Locking Clamps (grip boots, pivot outward on release)
  const clamps = []
  const clampGeo = new T.BoxGeometry(0.28, 0.95, 0.42)
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4
    const pivot = new T.Group()
    pivot.position.set(Math.cos(angle) * 1.48, 0.02, Math.sin(angle) * 1.48)
    pivot.rotation.y = -angle
    const arm = new T.Mesh(clampGeo, steelMat)
    arm.position.set(-0.18, 0.45, 0)
    arm.rotation.z = 0.22
    pivot.add(arm)
    const tip = new T.Mesh(new T.BoxGeometry(0.16, 0.18, 0.26), amberStripMat)
    tip.position.set(-0.32, 0.88, 0)
    pivot.add(tip)
    platform.add(pivot)
    clamps.push(pivot)
  }

  // 5. Twin Mechanical Blast Doors at z = -10.5 (between bay and open launch corridor)
  const doorFrame = new T.Mesh(new T.BoxGeometry(11.2, 0.9, 0.9), hullMat)
  doorFrame.position.set(0, 8.3, -10.5)
  root.add(doorFrame)

  const doors = []
  const doorGeo = new T.BoxGeometry(5.1, 8.0, 0.55)
  const doorTrimGeo = new T.BoxGeometry(0.24, 7.2, 0.62)
  for (const sx of [-1, 1]) {
    const door = new T.Mesh(doorGeo, hullMat)
    door.position.set(sx * 2.56, 4.0, -10.5)
    door.castShadow = true
    door.receiveShadow = true
    const warning = new T.Mesh(doorTrimGeo, amberStripMat)
    warning.position.set(-sx * 2.32, 0, 0)
    door.add(warning)
    root.add(door)
    doors.push({ mesh: door, side: sx })
  }

  // 6. Bay Lighting (localized point lights, disabled on low tier)
  const bayLight = new T.PointLight(0x7cd4ff, 18, 22, 1.6)
  bayLight.position.set(0, 5.8, -1.5)
  root.add(bayLight)

  // Animation state
  const animState = {
    active: false,
    platformY: 0,
    clampOpen: 1,
    doorOpen: 1,
    warningPulse: 0,
  }
  let timeline = null

  function applyPose() {
    platform.position.y = animState.platformY
    const strutVis = animState.platformY > 0.05
    for (const s of struts) s.visible = strutVis
    for (const c of clamps) {
      // Closed (0) = tilted inward gripping boots; Open (1) = folded flat outward
      c.children[0].rotation.z = THREE_LERP(0.22, -1.15, animState.clampOpen)
    }
    for (const d of doors) {
      d.mesh.position.x = d.side * (2.56 + animState.doorOpen * 5.2)
    }
    const ready = animState.clampOpen > 0.8
    amberStripMat.emissiveIntensity = ready ? 0.35 : 1.1 + Math.sin(animState.warningPulse * 8) * 0.7
    cyanStripMat.emissiveIntensity = ready ? 2.1 : 1.0
  }

  function THREE_LERP(a, b, t) {
    return a + (b - a) * t
  }

  function resetOpen() {
    if (timeline) {
      timeline.kill()
      timeline = null
    }
    animState.active = false
    animState.platformY = 0
    animState.clampOpen = 1
    animState.doorOpen = 1
    applyPose()
  }

  /**
   * Plays the GSAP-sequenced vertical armour deployment & launch door opening.
   * @param {Object} callbacks - { onPlatformUpdate(yWorld), onLocksReleased(), onDoorsOpened(), onLaunchBoost() }
   */
  function playDeployment(callbacks = {}) {
    if (timeline) timeline.kill()
    animState.active = true
    animState.platformY = 7.4
    animState.clampOpen = 0
    animState.doorOpen = 0
    animState.warningPulse = 0
    applyPose()

    timeline = gsap.timeline({
      onUpdate: () => {
        applyPose()
        if (animState.active) callbacks.onPlatformUpdate?.(by + animState.platformY)
      },
      onComplete: () => {
        animState.platformY = 0
        animState.clampOpen = 1
        animState.doorOpen = 1
        applyPose()
        animState.active = false
        timeline = null
        callbacks.onLaunchBoost?.()
      },
    })

    // Phase 1: Vertical elevator descent from upper Stark Tower
    timeline.to(animState, {
      platformY: 0,
      warningPulse: 4,
      duration: 1.25,
      ease: 'power2.inOut',
    })
    // Phase 2: Mechanical lock clamps release
    timeline.to(animState, {
      clampOpen: 1,
      duration: 0.42,
      ease: 'back.out(1.4)',
      onStart: () => callbacks.onLocksReleased?.(),
    })
    // Phase 3: Blast doors slide open revealing launch corridor & city skyline
    timeline.to(animState, {
      doorOpen: 1,
      duration: 0.65,
      ease: 'power3.inOut',
      onStart: () => callbacks.onDoorsOpened?.(),
    })
  }

  function setQuality(tier) {
    bayLight.visible = tier !== 'low'
  }

  function update(dt) {
    if (!animState.active) {
      // Idle subtle cyan glow pulse
      cyanStripMat.emissiveIntensity = 1.6 + Math.sin(performance.now() * 0.002) * 0.25
    } else {
      animState.warningPulse += dt
    }
  }

  function dispose() {
    if (timeline) timeline.kill()
    scene.remove(root)
    root.traverse((o) => {
      if (o.isMesh) {
        o.geometry?.dispose()
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose())
        else o.material?.dispose()
      }
    })
  }

  resetOpen()

  return {
    root,
    get active() {
      return animState.active
    },
    get platformWorldY() {
      return by + animState.platformY
    },
    playDeployment,
    resetOpen,
    setQuality,
    update,
    dispose,
  }
}
