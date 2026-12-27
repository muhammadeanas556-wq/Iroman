import * as T from 'three'
import {
  BatchedRenderer,
  ParticleSystem,
  PointEmitter,
  SphereEmitter,
  ConeEmitter,
  ConstantValue,
  IntervalValue,
  ConstantColor,
  ColorRange,
  ColorOverLife,
  SizeOverLife,
  PiecewiseBezier,
  Bezier,
  ApplyForce,
  RenderMode
} from 'three.quarks'
import { detectDeviceProfile } from './device-tier.js'

// Hardware-scaled Three.quarks VFX layer (repulsor blasts, thrusters, fire, smoke, sparks, explosions).
// Uses a single BatchedRenderer draw call and automatically disables heavy emitters on low/mobile devices.
export function createQuarksFx(scene, softTex) {
  const hw = detectDeviceProfile()
  const isLowOrMob = hw.tier === 'low' || hw.isMobile
  const batch = new BatchedRenderer()
  batch.frustumCulled = false
  scene.add(batch)

  const matAdditive = new T.MeshBasicMaterial({
    map: softTex,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    toneMapped: false
  })
  const matSmoke = new T.MeshBasicMaterial({
    map: softTex,
    transparent: true,
    depthWrite: false,
    blending: T.NormalBlending
  })

  const activeSystems = []
  let enabled = !isLowOrMob
  let qualityScale = hw.tier === 'ultra' ? 1.0 : hw.tier === 'high' ? 0.75 : 0.45

  function registerSystem(sys) {
    batch.addSystem(sys)
    scene.add(sys.emitter)
    activeSystems.push(sys)
    return sys
  }

  function spawnBurst(sys, pos, count) {
    if (!sys || count <= 0) return
    batch.visible = true
    for (const ch of batch.children) ch.visible = true
    sys.emitter.position.copy(pos)
    sys.emitter.updateMatrixWorld(true)
    sys.normalMatrix.getNormalMatrix(sys.emitter.matrixWorld)
    sys.spawn(count, sys.emissionState, sys.emitter.matrixWorld)
  }

  // 1. Pooled One-Shot Repulsor / Spark Burst System
  const sparkBurst = registerSystem(new ParticleSystem({
    duration: 1.0,
    looping: true,
    startLife: new IntervalValue(0.18, 0.42),
    startSpeed: new IntervalValue(7, 22),
    startSize: new IntervalValue(0.12, 0.34),
    startColor: new ConstantColor(new T.Vector4(0.55, 0.92, 1.0, 1.0)),
    worldSpace: true,
    maxParticle: isLowOrMob ? 24 : 140,
    emissionOverTime: new ConstantValue(0),
    emissionBursts: [],
    shape: new SphereEmitter({ radius: 0.22, thickness: 1, arc: Math.PI * 2 }),
    material: matAdditive,
    renderMode: RenderMode.StretchedBillBoard,
    speedFactor: 0.14,
    uTileCount: 1,
    vTileCount: 1,
    behaviors: [
      new ApplyForce(new T.Vector3(0, -18, 0), new ConstantValue(1)),
      new ColorOverLife(new ColorRange(new T.Vector4(0.75, 0.96, 1, 1), new T.Vector4(0.15, 0.55, 1, 0))),
      new SizeOverLife(new PiecewiseBezier([[new Bezier(1, 0.85, 0.4, 0), 0]]))
    ]
  }))

  // 2. Pooled Explosion Fireball & Smoke System
  const fireBurst = registerSystem(new ParticleSystem({
    duration: 1.0,
    looping: true,
    startLife: new IntervalValue(0.28, 0.65),
    startSpeed: new IntervalValue(4, 15),
    startSize: new IntervalValue(0.9, 2.4),
    startColor: new ConstantColor(new T.Vector4(1.0, 0.68, 0.24, 0.95)),
    worldSpace: true,
    maxParticle: isLowOrMob ? 16 : 96,
    emissionOverTime: new ConstantValue(0),
    shape: new SphereEmitter({ radius: 0.45, thickness: 1, arc: Math.PI * 2 }),
    material: matAdditive,
    renderMode: RenderMode.BillBoard,
    behaviors: [
      new ApplyForce(new T.Vector3(0, 6, 0), new ConstantValue(1)),
      new ColorOverLife(new ColorRange(new T.Vector4(1, 0.78, 0.35, 1), new T.Vector4(0.9, 0.18, 0.04, 0))),
      new SizeOverLife(new PiecewiseBezier([[new Bezier(0.4, 1.0, 1.2, 0.1), 0]]))
    ]
  }))

  const smokeBurst = registerSystem(new ParticleSystem({
    duration: 1.4,
    looping: true,
    startLife: new IntervalValue(0.75, 1.4),
    startSpeed: new IntervalValue(2.5, 7.5),
    startSize: new IntervalValue(1.4, 3.6),
    startColor: new ConstantColor(new T.Vector4(0.24, 0.22, 0.21, 0.55)),
    worldSpace: true,
    maxParticle: isLowOrMob ? 12 : 64,
    emissionOverTime: new ConstantValue(0),
    shape: new SphereEmitter({ radius: 0.55, thickness: 1, arc: Math.PI * 2 }),
    material: matSmoke,
    renderMode: RenderMode.BillBoard,
    behaviors: [
      new ApplyForce(new T.Vector3(0, 4.5, 0), new ConstantValue(1)),
      new ColorOverLife(new ColorRange(new T.Vector4(0.28, 0.25, 0.24, 0.55), new T.Vector4(0.18, 0.17, 0.17, 0))),
      new SizeOverLife(new PiecewiseBezier([[new Bezier(0.5, 0.9, 1.35, 1.6), 0]]))
    ]
  }))

  // 3. Thruster Spark / Plasma Plume System (boot & palm exhaust)
  const thrusterPlume = registerSystem(new ParticleSystem({
    duration: 1.0,
    looping: true,
    startLife: new IntervalValue(0.10, 0.22),
    startSpeed: new IntervalValue(3, 9),
    startSize: new IntervalValue(0.10, 0.24),
    startColor: new ConstantColor(new T.Vector4(0.45, 0.88, 1.0, 0.9)),
    worldSpace: true,
    maxParticle: isLowOrMob ? 16 : 96,
    emissionOverTime: new ConstantValue(0),
    shape: new ConeEmitter({ radius: 0.09, arc: Math.PI * 2, thickness: 1, angle: 0.35 }),
    material: matAdditive,
    renderMode: RenderMode.StretchedBillBoard,
    speedFactor: 0.08,
    behaviors: [
      new ColorOverLife(new ColorRange(new T.Vector4(0.65, 0.95, 1.0, 0.95), new T.Vector4(0.2, 0.6, 1.0, 0))),
      new SizeOverLife(new PiecewiseBezier([[new Bezier(1, 0.65, 0.2, 0), 0]]))
    ]
  }))

  const tmpPos = new T.Vector3()
  let thrusterCooldown = 0

  function emitRepulsor(pos, colorHex = 0x5aefff) {
    if (!enabled) return
    const c = new T.Color(colorHex)
    sparkBurst.startColor = new ConstantColor(new T.Vector4(c.r, c.g, c.b, 1))
    spawnBurst(sparkBurst, pos, Math.max(4, Math.round(14 * qualityScale)))
  }

  function emitImpact(pos, scale = 1, continuous = false) {
    if (!enabled) return
    const countScale = continuous ? 0.35 : 1.0
    sparkBurst.startColor = new ConstantColor(new T.Vector4(1.0, 0.62, 0.22, 1))
    spawnBurst(sparkBurst, pos, Math.max(3, Math.round(18 * scale * countScale * qualityScale)))

    if (!continuous && scale >= 0.75) {
      spawnBurst(fireBurst, pos, Math.max(2, Math.round(8 * scale * qualityScale)))
      spawnBurst(smokeBurst, pos, Math.max(2, Math.round(6 * scale * qualityScale)))
    }
  }

  function emitExplosion(pos, radius = 4) {
    if (!enabled) return
    const s = Math.min(2.2, Math.max(0.6, radius * 0.2))
    spawnBurst(fireBurst, pos, Math.max(4, Math.round(16 * s * qualityScale)))
    spawnBurst(smokeBurst, pos, Math.max(3, Math.round(10 * s * qualityScale)))
    sparkBurst.startColor = new ConstantColor(new T.Vector4(1.0, 0.72, 0.28, 1))
    spawnBurst(sparkBurst, pos, Math.max(6, Math.round(24 * s * qualityScale)))
  }

  function updateThrusters(feet, thrust, dt) {
    if (!enabled || thrust < 0.25 || !feet?.length) return
    thrusterCooldown -= dt
    if (thrusterCooldown > 0) return
    thrusterCooldown = qualityScale >= 0.9 ? 0.025 : 0.045
    const n = Math.max(1, Math.round(2 * qualityScale))
    for (const foot of feet) {
      foot.getWorldPosition(tmpPos)
      spawnBurst(thrusterPlume, tmpPos, n)
    }
  }

  function setQuality(level) {
    const mob = hw.isMobile
    if (level === 'low' || mob) {
      enabled = false
      qualityScale = 0
    } else if (level === 'medium') {
      enabled = true
      qualityScale = 0.45
    } else if (level === 'high') {
      enabled = true
      qualityScale = 0.75
    } else {
      enabled = true
      qualityScale = 1.0
    }
  }

  function clear() {
    batch.visible = false
    for (const ch of batch.children) ch.visible = false
    for (const sys of activeSystems) {
      sys.restart()
    }
  }

  function update(dt) {
    if (!enabled) return
    batch.update(dt)
  }

  function dispose() {
    for (const sys of activeSystems) {
      batch.deleteSystem(sys)
      scene.remove(sys.emitter)
    }
    scene.remove(batch)
    matAdditive.dispose()
    matSmoke.dispose()
  }

  return {
    emitRepulsor,
    emitImpact,
    emitExplosion,
    updateThrusters,
    setQuality,
    clear,
    update,
    dispose
  }
}
