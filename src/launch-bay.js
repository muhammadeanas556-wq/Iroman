import * as T from 'three'
import gsap from 'gsap'
import { runway } from './runway.js'

/**
 * Stark Tower Iron Man Engineering Laboratory & Staged Launch Bay.
 * Physically integrated inside Stark Tower at (runway.x, runway.top, runway.spawnZ).
 * Before Enter is pressed, the player stands inside an enclosed, detailed engineering lab
 * (with side armour displays, worktables, computers, and closed blast doors hiding the launch tunnel).
 * Pressing Enter activates the articulated support arms, opens the blast doors, and launches
 * Iron Man smoothly through the angular launch corridor into playable flight.
 */
export function createLaunchBay(scene, hero = null) {
  const root = new T.Group()
  root.name = 'StarkTowerIronManLab'
  const bx = runway.x
  const by = runway.top + 0.17
  const bz = runway.spawnZ
  root.position.set(bx, by, bz)
  scene.add(root)

  // Shared PBR Materials
  const wallMat = new T.MeshStandardMaterial({ color: 0x16202e, metalness: 0.78, roughness: 0.36 })
  const floorMat = new T.MeshStandardMaterial({ color: 0x121a26, metalness: 0.84, roughness: 0.26 })
  const steelMat = new T.MeshStandardMaterial({ color: 0x5c6d7e, metalness: 0.88, roughness: 0.26 })
  const darkMat = new T.MeshStandardMaterial({ color: 0x0b111a, metalness: 0.74, roughness: 0.42 })
  const goldMat = new T.MeshStandardMaterial({ color: 0xd09752, metalness: 0.9, roughness: 0.24 })
  const glassMat = new T.MeshStandardMaterial({
    color: 0x74c8e8,
    transparent: true,
    opacity: 0.16,
    roughness: 0.08,
    metalness: 0.15,
    depthWrite: false,
  })
  const cyanStripMat = new T.MeshStandardMaterial({
    color: 0x53bbff,
    emissive: 0x53bbff,
    emissiveIntensity: 1.7,
    roughness: 0.2,
    metalness: 0.3,
  })
  const amberStripMat = new T.MeshStandardMaterial({
    color: 0xff9d28,
    emissive: 0xff9d28,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.3,
  })

  // Procedural Technical Screen CanvasTexture (shared across lab monitors)
  function createScreenTex(title, accent = '#53bbff') {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 160
    const g = c.getContext('2d')
    g.fillStyle = '#071320'
    g.fillRect(0, 0, 256, 160)
    g.strokeStyle = accent
    g.lineWidth = 3
    g.strokeRect(4, 4, 248, 152)
    g.fillStyle = accent
    g.font = 'bold 16px monospace'
    g.fillText(title, 14, 26)
    g.strokeStyle = 'rgba(83,187,255,0.45)'
    g.lineWidth = 1.5
    g.beginPath()
    g.arc(64, 92, 34, 0, Math.PI * 2)
    g.arc(64, 92, 20, 0, Math.PI * 2)
    g.stroke()
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i % 2 ? accent : 'rgba(180,235,255,0.65)'
      g.fillRect(114, 52 + i * 18, 55 + ((i * 37) % 65), 8)
    }
    const tx = new T.CanvasTexture(c)
    tx.colorSpace = T.SRGBColorSpace
    return tx
  }
  const screenTexA = createScreenTex('MARK DIAGNOSTICS', '#53bbff')
  const screenTexB = createScreenTex('ARC TELEMETRY', '#7ef4ff')
  const screenMatA = new T.MeshBasicMaterial({ map: screenTexA })
  const screenMatB = new T.MeshBasicMaterial({ map: screenTexB })

  // 1. Enclosed Laboratory Architecture (Floor, Side Walls, Rear Wall, Ceiling)
  const labFloor = new T.Mesh(new T.BoxGeometry(11.6, 0.24, 19.5), floorMat)
  labFloor.position.set(0, -0.12, -1.2)
  labFloor.receiveShadow = true
  root.add(labFloor)

  const ceiling = new T.Mesh(new T.BoxGeometry(11.8, 0.4, 20.0), darkMat)
  ceiling.position.set(0, 8.35, -1.2)
  root.add(ceiling)

  // Overhead ceiling light ribs
  for (let z = -8; z <= 6; z += 3.5) {
    const beam = new T.Mesh(new T.BoxGeometry(11.2, 0.26, 0.36), steelMat)
    beam.position.set(0, 8.02, z)
    root.add(beam)
    const strip = new T.Mesh(new T.BoxGeometry(8.6, 0.06, 0.14), cyanStripMat)
    strip.position.set(0, 7.88, z)
    root.add(strip)
  }

  // Side walls & structural columns
  for (const sx of [-1, 1]) {
    const wall = new T.Mesh(new T.BoxGeometry(0.35, 8.3, 19.8), wallMat)
    wall.position.set(sx * 5.75, 4.15, -1.2)
    wall.receiveShadow = true
    root.add(wall)

    for (let z = -8; z <= 6; z += 3.5) {
      const col = new T.Mesh(new T.BoxGeometry(0.42, 8.2, 0.42), steelMat)
      col.position.set(sx * 5.45, 4.1, z)
      root.add(col)
    }

    // Floor & wall blue-white guide strips
    const floorGuide = new T.Mesh(new T.BoxGeometry(0.14, 0.025, 16.5), cyanStripMat)
    floorGuide.position.set(sx * 2.15, 0.015, -1.8)
    root.add(floorGuide)
  }

  // Rear lab wall with entrance door frame (behind player at +Z)
  const rearWall = new T.Mesh(new T.BoxGeometry(11.6, 8.3, 0.4), wallMat)
  rearWall.position.set(0, 4.15, 8.6)
  root.add(rearWall)
  const entryDoor = new T.Mesh(new T.BoxGeometry(2.8, 3.6, 0.18), darkMat)
  entryDoor.position.set(0, 1.8, 8.36)
  root.add(entryDoor)
  const entryFrame = new T.Mesh(new T.BoxGeometry(3.15, 3.8, 0.12), steelMat)
  entryFrame.position.set(0, 1.9, 8.32)
  root.add(entryFrame)

  // 2. Central Launch Preparation Pad (flush with floor — no exposed vertical pipe!)
  const padBase = new T.Mesh(new T.CylinderGeometry(2.05, 2.2, 0.12, 32), steelMat)
  padBase.position.set(0, 0.04, 0)
  padBase.receiveShadow = true
  root.add(padBase)

  const padRing = new T.Mesh(new T.RingGeometry(1.72, 1.92, 32), cyanStripMat)
  padRing.rotation.x = -Math.PI / 2
  padRing.position.set(0, 0.105, 0)
  root.add(padRing)

  const platform = new T.Group()
  platform.position.set(0, 0, 0)
  root.add(platform)

  const padDisc = new T.Mesh(new T.CylinderGeometry(1.68, 1.72, 0.08, 32), darkMat)
  padDisc.position.y = 0.05
  padDisc.receiveShadow = true
  platform.add(padDisc)

  // 3. Articulated Mechanical Support Arms (connected multi-jointed machinery)
  const supportArms = []
  for (const sx of [-1, 1]) {
    const base = new T.Group()
    base.position.set(sx * 2.35, 0, -0.3)
    root.add(base)

    const pedestal = new T.Mesh(new T.CylinderGeometry(0.24, 0.34, 0.65, 12), steelMat)
    pedestal.position.y = 0.32
    base.add(pedestal)

    const shoulderPivot = new T.Group()
    shoulderPivot.position.y = 0.62
    base.add(shoulderPivot)

    const lowerBoom = new T.Mesh(new T.BoxGeometry(0.22, 1.15, 0.24), darkMat)
    lowerBoom.position.y = 0.56
    shoulderPivot.add(lowerBoom)

    const jointTrim = new T.Mesh(new T.CylinderGeometry(0.16, 0.16, 0.28, 12), goldMat)
    jointTrim.rotation.x = Math.PI / 2
    jointTrim.position.y = 1.12
    shoulderPivot.add(jointTrim)

    const elbowPivot = new T.Group()
    elbowPivot.position.y = 1.12
    shoulderPivot.add(elbowPivot)

    const upperBoom = new T.Mesh(new T.BoxGeometry(0.16, 0.88, 0.18), steelMat)
    upperBoom.position.y = 0.42
    elbowPivot.add(upperBoom)

    const clampHead = new T.Mesh(new T.BoxGeometry(0.32, 0.18, 0.28), amberStripMat)
    clampHead.position.y = 0.88
    elbowPivot.add(clampHead)

    supportArms.push({ side: sx, shoulder: shoulderPivot, elbow: elbowPivot })
  }

  // 4. Side Armour Display Compartments (4 illuminated glass bays with real GLB suit statues)
  const displaySlots = [
    { x: -4.75, z: -3.4, ry: Math.PI / 2, slot: 27, label: 'MK-85' },
    { x: -4.75, z: 2.2, ry: Math.PI / 2, slot: 29, label: 'MK-46' },
    { x: 4.75, z: -3.4, ry: -Math.PI / 2, slot: 33, label: 'MK-01' },
    { x: 4.75, z: 2.2, ry: -Math.PI / 2, slot: 34, label: 'WAR MACHINE' },
  ]
  const displayHolders = []
  for (const d of displaySlots) {
    const bay = new T.Group()
    bay.position.set(d.x, 0, d.z)
    bay.rotation.y = d.ry
    root.add(bay)

    const plinth = new T.Mesh(new T.CylinderGeometry(0.76, 0.86, 0.2, 20), steelMat)
    plinth.position.y = 0.1
    bay.add(plinth)

    const plinthGlow = new T.Mesh(new T.RingGeometry(0.62, 0.72, 20), cyanStripMat)
    plinthGlow.rotation.x = -Math.PI / 2
    plinthGlow.position.y = 0.205
    bay.add(plinthGlow)

    const backPanel = new T.Mesh(new T.BoxGeometry(1.5, 2.75, 0.12), darkMat)
    backPanel.position.set(0, 1.48, -0.58)
    bay.add(backPanel)

    const glassCase = new T.Mesh(new T.BoxGeometry(1.42, 2.55, 1.1), glassMat)
    glassCase.position.set(0, 1.48, 0)
    bay.add(glassCase)

    const topCap = new T.Mesh(new T.BoxGeometry(1.56, 0.14, 1.24), steelMat)
    topCap.position.set(0, 2.82, 0)
    bay.add(topCap)

    const suitMount = new T.Group()
    suitMount.position.set(0, 0.2, 0)
    // statue() GLBs natively face -Z; rotate 180° so every lab display suit faces outward into the workshop
    suitMount.rotation.y = Math.PI
    bay.add(suitMount)
    displayHolders.push({ mount: suitMount, slot: d.slot, mounted: false })
  }

  // 5. Worktables, Computer Workstations & Engineering Equipment
  const stations = [
    { x: -4.45, z: 5.5, ry: Math.PI / 2, tex: screenMatA },
    { x: 4.45, z: 5.5, ry: -Math.PI / 2, tex: screenMatB },
    { x: -4.45, z: -6.8, ry: Math.PI / 2, tex: screenMatB },
    { x: 4.45, z: -6.8, ry: -Math.PI / 2, tex: screenMatA },
  ]
  for (const st of stations) {
    const desk = new T.Group()
    desk.position.set(st.x, 0, st.z)
    desk.rotation.y = st.ry
    root.add(desk)

    const top = new T.Mesh(new T.BoxGeometry(2.1, 0.08, 0.92), steelMat)
    top.position.y = 0.88
    desk.add(top)
    for (const lx of [-0.9, 0.9]) {
      const leg = new T.Mesh(new T.BoxGeometry(0.1, 0.86, 0.78), darkMat)
      leg.position.set(lx, 0.43, 0)
      desk.add(leg)
    }

    // Angled computer monitor & holographic technical display
    const stand = new T.Mesh(new T.BoxGeometry(0.12, 0.34, 0.1), darkMat)
    stand.position.set(-0.35, 1.08, -0.22)
    desk.add(stand)
    const monitor = new T.Mesh(new T.BoxGeometry(0.95, 0.56, 0.04), st.tex)
    monitor.position.set(-0.35, 1.32, -0.18)
    monitor.rotation.x = -0.12
    desk.add(monitor)

    // Tool chest & mechanical parts on table
    const toolbox = new T.Mesh(new T.BoxGeometry(0.46, 0.22, 0.32), goldMat)
    toolbox.position.set(0.55, 1.03, 0.05)
    desk.add(toolbox)
  }

  // 5b. Wall-Mounted Digital Blueprint & Diagnostics Screens + Holographic Core
  const wallScreenTex = createScreenTex('SUIT SCHEMATICS // MK-85', '#53bbff')
  const wallScreenMat = new T.MeshBasicMaterial({ map: wallScreenTex })
  for (const sx of [-1, 1]) {
    const frame = new T.Mesh(new T.BoxGeometry(0.12, 2.25, 3.85), steelMat)
    frame.position.set(sx * 5.52, 3.45, -1.0)
    root.add(frame)
    const display = new T.Mesh(new T.BoxGeometry(0.06, 2.02, 3.6), wallScreenMat)
    display.position.set(sx * 5.44, 3.45, -1.0)
    root.add(display)
  }
  const labHolo = new T.Mesh(
    new T.IcosahedronGeometry(0.42, 1),
    new T.MeshBasicMaterial({ color: 0x5be8ff, wireframe: true, transparent: true, opacity: 0.55, toneMapped: false })
  )
  labHolo.position.set(-4.15, 1.68, 5.5)
  root.add(labHolo)

  // 6. Twin Mechanical Blast Doors at z = -10.5 (completely hides launch corridor until Enter!)
  const doorHeader = new T.Mesh(new T.BoxGeometry(11.6, 1.1, 0.9), wallMat)
  doorHeader.position.set(0, 7.9, -10.5)
  root.add(doorHeader)

  const doors = []
  const doorGeo = new T.BoxGeometry(5.55, 7.6, 0.58)
  const doorTrimGeo = new T.BoxGeometry(0.24, 6.8, 0.64)
  for (const sx of [-1, 1]) {
    const door = new T.Mesh(doorGeo, wallMat)
    door.position.set(sx * 2.78, 3.8, -10.5)
    door.castShadow = true
    door.receiveShadow = true
    const seam = new T.Mesh(doorTrimGeo, amberStripMat)
    seam.position.set(-sx * 2.55, 0, 0)
    door.add(seam)
    root.add(door)
    doors.push({ mesh: door, side: sx })
  }

  // 7. Restrained Blue-White Laboratory Lighting (disabled on low tier)
  const labLight = new T.PointLight(0x8cd8ff, 16, 24, 1.5)
  labLight.position.set(0, 6.2, 0)
  root.add(labLight)

  // State: doors CLOSED (0) in the lab until Enter is pressed!
  const animState = {
    active: false,
    platformY: 0,
    armEngage: 0,
    doorOpen: 0,
    warningPulse: 0,
  }
  let timeline = null

  function applyPose() {
    platform.position.y = animState.platformY
    for (const a of supportArms) {
      // At rest (0): arms parked upright/outward; engaged (1): pivot inward toward launch pad
      a.shoulder.rotation.z = a.side * (0.28 - animState.armEngage * 0.42)
      a.elbow.rotation.z = a.side * (-0.55 + animState.armEngage * 0.35)
    }
    for (const d of doors) {
      d.mesh.position.x = d.side * (2.78 + animState.doorOpen * 5.4)
    }
    amberStripMat.emissiveIntensity = animState.active ? 1.0 + Math.sin(animState.warningPulse * 8) * 0.6 : 0.45
    cyanStripMat.emissiveIntensity = animState.doorOpen > 0.7 ? 2.1 : 1.55
  }

  function resetOpen() {
    if (timeline) {
      timeline.kill()
      timeline = null
    }
    animState.active = false
    animState.platformY = 0
    animState.armEngage = 0
    animState.doorOpen = 0 // Keep launch doors closed so the lab room is enclosed before Enter!
    applyPose()
  }

  function playDeployment(callbacks = {}) {
    if (timeline || animState.active) return
    animState.active = true
    animState.platformY = 0
    animState.armEngage = 0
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
        animState.armEngage = 0
        animState.doorOpen = 1
        applyPose()
        animState.active = false
        timeline = null
        callbacks.onLaunchBoost?.()
      },
    })

    // Stage 4a: Support arms engage & release launch locks
    timeline.to(animState, {
      armEngage: 1,
      warningPulse: 2.5,
      duration: 0.65,
      ease: 'power2.inOut',
    })
    timeline.to(animState, {
      armEngage: 0,
      duration: 0.45,
      ease: 'power2.out',
      onStart: () => callbacks.onLocksReleased?.(),
    })
    // Stage 4b: Mechanical blast doors slide open revealing the launch corridor
    timeline.to(animState, {
      doorOpen: 1,
      warningPulse: 5,
      duration: 0.85,
      ease: 'power3.inOut',
      onStart: () => callbacks.onDoorsOpened?.(),
    })
  }

  function mountSideDisplaySuits() {
    if (!hero?.mark85?.statue) return
    for (const h of displayHolders) {
      if (h.mounted) continue
      const built = hero.mark85.statue(h.slot)
      if (built) {
        h.mount.add(built)
        h.mounted = true
      }
    }
  }

  function setQuality(tier) {
    labLight.visible = tier !== 'low'
  }

  function update(dt) {
    if (animState.active) {
      animState.warningPulse += dt
    } else {
      mountSideDisplaySuits()
      labHolo.rotation.y += dt * 0.9
      cyanStripMat.emissiveIntensity = 1.45 + Math.sin(performance.now() * 0.002) * 0.2
    }
  }

  function dispose() {
    if (timeline) timeline.kill()
    scene.remove(root)
    screenTexA.dispose()
    screenTexB.dispose()
    wallScreenTex.dispose()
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
    get doorOpen() {
      return animState.doorOpen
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
