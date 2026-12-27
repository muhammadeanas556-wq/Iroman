import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { detectDeviceProfile } from './device-tier.js'

const V = T.Vector3
const { sin, cos, atan2, hypot, min, max, random, PI } = Math

// Lightweight underwater environment, kelp, rocks, light shafts, bubbles, and schooling fish.
// Remains hidden (zero draw calls) until the player or camera enters water.
export function createUnderwaterWorld(scene) {
  const hw = detectDeviceProfile()
  const isLowOrMob = hw.tier === 'low' || hw.isMobile
  const FISH_COUNT = isLowOrMob ? 24 : hw.tier === 'medium' ? 56 : 96
  const ROCK_COUNT = isLowOrMob ? 24 : 48
  const KELP_COUNT = isLowOrMob ? 36 : 80
  const BUBBLE_COUNT = isLowOrMob ? 36 : 84

  const group = new T.Group()
  group.name = 'UnderwaterWorld'
  group.visible = false
  scene.add(group)

  // 1. Seafloor terrain patch (moves in 16m grid steps beneath the player in water)
  const floorGeo = new T.PlaneGeometry(180, 180, 28, 28).rotateX(-PI / 2)
  const fp = floorGeo.attributes.position
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), z = fp.getZ(i)
    fp.setY(i, sin(x * 0.09) * 0.45 + cos(z * 0.11) * 0.38)
  }
  floorGeo.computeVertexNormals()
  const floorMat = new T.MeshStandardMaterial({
    color: 0x16323c,
    roughness: 0.92,
    metalness: 0.06
  })
  const floorMesh = new T.Mesh(floorGeo, floorMat)
  floorMesh.receiveShadow = !isLowOrMob
  group.add(floorMesh)

  // 2. Underwater Rocks (Instanced)
  const rockGeo = new T.DodecahedronGeometry(1, 0)
  const rockMat = new T.MeshStandardMaterial({ color: 0x253e49, roughness: 0.88, flatShading: true })
  const rocks = new T.InstancedMesh(rockGeo, rockMat, ROCK_COUNT)
  rocks.frustumCulled = false
  const rockOffsets = Array.from({ length: ROCK_COUNT }, (_, i) => {
    const a = (i / ROCK_COUNT) * PI * 2 * 3.7
    const r = 6 + (i % 13) * 4.5
    return { dx: cos(a) * r, dz: sin(a) * r, s: 0.65 + (i % 5) * 0.48, ry: i * 1.1 }
  })
  group.add(rocks)

  // 3. Aquatic Kelp / Seaweed (Instanced, gently swaying)
  const kelpGeo = new T.ConeGeometry(0.14, 2.8, 5).translate(0, 1.4, 0)
  const kelpMat = new T.MeshStandardMaterial({ color: 0x1d6b52, roughness: 0.78 })
  const kelps = new T.InstancedMesh(kelpGeo, kelpMat, KELP_COUNT)
  kelps.frustumCulled = false
  const kelpOffsets = Array.from({ length: KELP_COUNT }, (_, i) => {
    const a = (i / KELP_COUNT) * PI * 2 * 5.3
    const r = 4 + (i % 17) * 3.4
    return { dx: cos(a) * r, dz: sin(a) * r, h: 0.75 + (i % 4) * 0.45, ph: i * 0.7 }
  })
  group.add(kelps)

  // 4. Underwater Sunlight Shafts (God-rays entering from the surface)
  const rayGeo = new T.ConeGeometry(3.2, 11.5, 10, 1, true)
  const rayMat = new T.MeshBasicMaterial({
    color: 0x6ce8ff,
    transparent: true,
    opacity: isLowOrMob ? 0.06 : 0.09,
    blending: T.AdditiveBlending,
    depthWrite: false,
    side: T.DoubleSide
  })
  const lightRays = []
  for (let i = 0; i < (isLowOrMob ? 3 : 6); i++) {
    const m = new T.Mesh(rayGeo, rayMat)
    m.rotation.z = 0.16
    group.add(m)
    lightRays.push({ mesh: m, ox: (i - 2.5) * 14, oz: ((i * 19) % 28) - 14 })
  }

  // 5. Schooling 3D Fish (streamlined body + tail fin merged once)
  const bodyG = new T.SphereGeometry(0.16, 8, 6)
  bodyG.scale(0.55, 0.75, 1.85)
  const tailG = new T.ConeGeometry(0.14, 0.28, 4)
  tailG.rotateX(PI / 2)
  tailG.translate(0, 0, -0.34)
  const fishGeo = mergeGeometries([bodyG, tailG])
  bodyG.dispose(); tailG.dispose()
  const fishMat = new T.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.35,
    metalness: 0.25
  })
  const fishMesh = new T.InstancedMesh(fishGeo, fishMat, FISH_COUNT)
  fishMesh.frustumCulled = false
  const fishColors = [0x6de8ff, 0xffb35c, 0x7affb2, 0xd8f3ff, 0xff7e6b]
  const tmpCol = new T.Color()
  const fish = Array.from({ length: FISH_COUNT }, (_, i) => {
    fishMesh.setColorAt(i, tmpCol.setHex(fishColors[i % fishColors.length]))
    const a = (i / FISH_COUNT) * PI * 2 * 3
    const r = 5 + (i % 9) * 3.5
    return {
      pos: new V(cos(a) * r, -8 - (i % 6) * 1.1, sin(a) * r),
      vel: new V(cos(a + 1.5), 0, sin(a + 1.5)).multiplyScalar(2.4 + (i % 4) * 0.4),
      yaw: a + 1.5,
      school: i % 4,
      speed: 2.2 + (i % 5) * 0.45,
      phase: i * 0.9
    }
  })
  if (fishMesh.instanceColor) fishMesh.instanceColor.needsUpdate = true
  group.add(fishMesh)

  // 6. Rising Bubble Particles
  const bubblePos = new Float32Array(BUBBLE_COUNT * 3)
  const bubbleData = Array.from({ length: BUBBLE_COUNT }, () => ({
    x: 0, y: -999, z: 0, vy: 0, life: 0
  }))
  const bubbleGeo = new T.BufferGeometry()
  bubbleGeo.setAttribute('position', new T.BufferAttribute(bubblePos, 3))
  const bubbleMat = new T.PointsMaterial({
    color: 0xbcf6ff,
    size: 0.16,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  })
  const bubbles = new T.Points(bubbleGeo, bubbleMat)
  bubbles.frustumCulled = false
  group.add(bubbles)

  const dummy = new T.Object3D()
  const toPlayer = new V()
  const savedFogColor = new T.Color()
  let savedFogDensity = 0.00138
  let fogCaptured = false
  let fogActive = false
  let lastGridX = 99999, lastGridZ = 99999
  let bubbleCursor = 0
  let initialized = false

  function spawnBubbles(origin, count = 4) {
    for (let i = 0; i < count; i++) {
      const b = bubbleData[bubbleCursor++ % BUBBLE_COUNT]
      b.x = origin.x + (random() - 0.5) * 0.7
      b.y = origin.y + 0.4 + random() * 0.7
      b.z = origin.z + (random() - 0.5) * 0.7
      b.vy = 1.6 + random() * 1.8
      b.life = 1.2 + random() * 1.1
    }
  }

  function update(dt, playerPos, cameraPos, waterLevel, inWater, playerSpeed, time) {
    const subCam = inWater && cameraPos.y < waterLevel + 0.05
    const subPlayer = inWater && playerPos.y < waterLevel + 1.2

    // Smooth underwater fog tint when camera dives below water surface
    if (!fogCaptured && scene.fog) {
      savedFogColor.copy(scene.fog.color)
      savedFogDensity = scene.fog.density
      fogCaptured = true
    }
    if (scene.fog && fogCaptured) {
      if (subCam) {
        fogActive = true
        scene.fog.color.setHex(0x093c54)
        scene.fog.density = 0.028
      } else if (fogActive) {
        fogActive = false
        scene.fog.color.copy(savedFogColor)
        scene.fog.density = savedFogDensity
      }
    }

    group.visible = subCam || subPlayer
    if (!group.visible) return

    const seaFloor = waterLevel - 11.5
    const gx = Math.round(playerPos.x / 16) * 16
    const gz = Math.round(playerPos.z / 16) * 16

    if (!initialized || gx !== lastGridX || gz !== lastGridZ) {
      lastGridX = gx; lastGridZ = gz
      floorMesh.position.set(gx, seaFloor, gz)
      for (let i = 0; i < ROCK_COUNT; i++) {
        const ro = rockOffsets[i]
        dummy.position.set(gx + ro.dx, seaFloor + ro.s * 0.35, gz + ro.dz)
        dummy.rotation.set(0.1 * i, ro.ry, 0.05 * i)
        dummy.scale.set(ro.s * 1.25, ro.s * 0.72, ro.s)
        dummy.updateMatrix()
        rocks.setMatrixAt(i, dummy.matrix)
      }
      rocks.instanceMatrix.needsUpdate = true

      for (const lr of lightRays) {
        lr.mesh.position.set(gx + lr.ox, waterLevel - 5.6, gz + lr.oz)
      }

      if (!initialized) {
        initialized = true
        for (let i = 0; i < FISH_COUNT; i++) {
          const f = fish[i]
          f.pos.x = gx + (random() - 0.5) * 44
          f.pos.z = gz + (random() - 0.5) * 44
          f.pos.y = seaFloor + 1.4 + random() * 8.2
        }
      }
    }

    // Sway kelp softly
    for (let i = 0; i < KELP_COUNT; i++) {
      const k = kelpOffsets[i]
      dummy.position.set(gx + k.dx, seaFloor, gz + k.dz)
      dummy.rotation.set(sin(time * 1.6 + k.ph) * 0.14, k.ph, cos(time * 1.3 + k.ph) * 0.14)
      dummy.scale.set(1, k.h, 1)
      dummy.updateMatrix()
      kelps.setMatrixAt(i, dummy.matrix)
    }
    kelps.instanceMatrix.needsUpdate = true

    // Update schooling fish + player avoidance
    for (let i = 0; i < FISH_COUNT; i++) {
      const f = fish[i]
      toPlayer.subVectors(f.pos, playerPos)
      const pd = toPlayer.length()
      const fleeing = pd < 10.5 && pd > 0.01
      if (fleeing) {
        toPlayer.multiplyScalar(1 / pd)
        f.vel.lerp(toPlayer.multiplyScalar(f.speed * 2.4), min(1, dt * 6.5))
      } else {
        // Gentle school wander & tether within 36m of water zone center
        const wander = sin(time * 0.8 + f.phase) * 0.9
        const dx = gx - f.pos.x, dz = gz - f.pos.z
        const distHome = hypot(dx, dz)
        const targetYaw = distHome > 34 ? atan2(dx, dz) : f.yaw + wander * dt
        const wantVx = sin(targetYaw) * f.speed
        const wantVz = cos(targetYaw) * f.speed
        const wantVy = sin(time * 1.1 + f.phase) * 0.35
        f.vel.x += (wantVx - f.vel.x) * min(1, dt * 2.2)
        f.vel.z += (wantVz - f.vel.z) * min(1, dt * 2.2)
        f.vel.y += (wantVy - f.vel.y) * min(1, dt * 2.2)
      }

      f.pos.addScaledVector(f.vel, dt)
      f.pos.y = max(seaFloor + 0.7, min(waterLevel - 0.6, f.pos.y))
      if (f.vel.x * f.vel.x + f.vel.z * f.vel.z > 0.01) {
        f.yaw = atan2(f.vel.x, f.vel.z)
      }

      const wag = sin(time * (fleeing ? 16 : 9) + f.phase) * 0.18
      dummy.position.copy(f.pos)
      dummy.rotation.set(0, f.yaw + wag, 0)
      dummy.scale.setScalar(0.9 + (i % 3) * 0.22)
      dummy.updateMatrix()
      fishMesh.setMatrixAt(i, dummy.matrix)
    }
    fishMesh.instanceMatrix.needsUpdate = true

    // Emit bubbles when Iron Man moves underwater
    if (subPlayer && playerSpeed > 1.2 && random() < min(0.85, playerSpeed * 0.08)) {
      spawnBubbles(playerPos, playerSpeed > 10 ? 3 : 1)
    }
    for (let i = 0; i < BUBBLE_COUNT; i++) {
      const b = bubbleData[i]
      if (b.life > 0) {
        b.life -= dt
        b.y += b.vy * dt
        b.x += sin(time * 4 + i) * 0.25 * dt
        if (b.y >= waterLevel) b.life = 0
        bubblePos[i * 3] = b.x
        bubblePos[i * 3 + 1] = b.y
        bubblePos[i * 3 + 2] = b.z
      } else {
        bubblePos[i * 3 + 1] = -9999
      }
    }
    bubbleGeo.attributes.position.needsUpdate = true
  }

  function dispose() {
    group.removeFromParent()
    floorGeo.dispose(); floorMat.dispose()
    rockGeo.dispose(); rockMat.dispose()
    kelpGeo.dispose(); kelpMat.dispose()
    rayGeo.dispose(); rayMat.dispose()
    fishGeo.dispose(); fishMat.dispose()
    bubbleGeo.dispose(); bubbleMat.dispose()
  }

  return { update, spawnBubbles, dispose, get seaFloorOffset() { return -11.5 } }
}
