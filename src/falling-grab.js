import * as T from 'three'

const V = T.Vector3

/**
 * K-Key Falling-Object Grab & Release Controller.
 * Allows Iron Man to grab eligible falling building chunks, falling Helicarrier sections,
 * and airborne/tossed vehicles in mid-air using KeyK (single press: auto-approaches aimed target
 * and grabs automatically without holding K; press K again to release).
 */
export function createFallingGrab({ scene, pos, vel, eye, heading, blocks, carrier, city, notify, sound, fx, ensureFly }) {
  let held = null // { kind, mesh, part, body, a, car, radius, carryDist, releasedVel }
  let approaching = null
  let approachTime = 0
  const tmp = new V()
  const dirVec = new V()
  const targetPos = new V()
  const targetQuat = new T.Quaternion()
  const euler = new T.Euler()

  function collectCandidates() {
    const list = []
    if (blocks?.listFalling) {
      for (const item of blocks.listFalling()) {
        if (item?.mesh && item.mesh.visible && !item.part?.done && !item.part?.grabbed) {
          list.push(item)
        }
      }
    }
    const car = typeof carrier === 'function' ? carrier() : carrier
    if (car?.listFalling) {
      for (const item of car.listFalling()) {
        if (item?.mesh && item.mesh.visible && !item.grabbed && !item.body?.grabbed) {
          list.push(item)
        }
      }
    }
    if (city?.listAirborne) {
      for (const item of city.listAirborne()) {
        if (item && !item.grabbed) list.push(item)
      }
    }
    return list
  }

  function candidatePos(c, out) {
    if (c.mesh) return out.copy(c.mesh.position)
    return out.set(c.x || 0, c.y || 0, c.z || 0)
  }

  function findBestTarget(maxDist = 180) {
    const origin = eye()
    const candidates = collectCandidates()
    let best = null
    let bestScore = Infinity
    for (const c of candidates) {
      const p = candidatePos(c, tmp)
      const dist = origin.distanceTo(p)
      if (dist > maxDist || dist < 0.2) continue
      const dir = dirVec.copy(p).sub(origin).normalize()
      const cos = dir.dot(heading)
      // Prefer aimed targets up to maxDist, and always allow nearby falling objects within 95m
      if (cos < 0.10 && dist > 95) continue
      const aimPenalty = Math.max(0, 1 - cos) * 42
      const score = dist + aimPenalty
      if (score < bestScore) {
        bestScore = score
        best = c
      }
    }
    return best
  }

  function attachCandidate(cand) {
    if (!cand) return false
    if (cand.part) cand.part.grabbed = true
    if (cand.body) cand.body.grabbed = true
    cand.grabbed = true

    const rawRadius = Math.max(1.5, cand.radius || 2.2)
    const radius = Math.min(6.5, rawRadius)
    held = {
      ...cand,
      radius,
      carryDist: Math.min(26, 2.4 + rawRadius * 0.92),
    }
    approaching = null
    approachTime = 0
    sound?.combat?.('lift')
    fx?.flash?.(eye(), 0x7ef4ff, 1.6, 0.14)
    notify?.('Grabbed falling object  /  Press K to release', 1.8)
    return true
  }

  function grab() {
    if (held) return false
    const cand = findBestTarget(165)
    if (!cand) return false
    const dist = eye().distanceTo(candidatePos(cand, tmp))
    const reach = Math.max(8.5, (cand.radius || 2.0) + 5.5)
    if (dist <= reach) return attachCandidate(cand)

    // Single-press K auto-approach: fly Iron Man automatically to the aimed falling target and grab it!
    approaching = cand
    approachTime = 0
    ensureFly?.()
    sound?.click?.()
    fx?.flash?.(eye(), 0x7ef4ff, 1.1, 0.10)
    notify?.('Flying to catch falling object... (Press K to cancel)', 1.8)
    return true
  }

  function release(silent = false) {
    if (approaching) {
      approaching = null
      approachTime = 0
      if (!held) {
        if (!silent) notify?.('Grab cancelled', 0.9)
        return true
      }
    }
    if (!held) return false
    const item = held
    held = null
    item.grabbed = false
    if (item.part) {
      item.part.grabbed = false
      const m = item.mesh
      if (m && item.a) {
        item.part.offset.set(0, 0, 0)
        item.part.start.copy(m.position)
        item.part.velocity.copy(vel).addScaledVector(heading, 12)
        item.a.base = m.position.y
        item.a.contact = item.a.age
      }
    } else if (item.body) {
      item.body.grabbed = false
      item.body.resting = false
      item.body.strikeSpeed = 0
      item.body.vel.copy(vel).addScaledVector(heading, 14)
    } else if (item.mesh) {
      item.releasedVel = vel.clone().addScaledVector(heading, 14)
    }
    if (!silent) {
      sound?.combat?.('throw')
      notify?.('Released object', 0.9)
    }
    return true
  }

  function toggle() {
    if (held || approaching) return release(false)
    if (grab()) return true
    notify?.('No falling object within range', 1.1)
    return false
  }

  function update(dt, yaw = 0) {
    if (approaching) {
      approachTime += dt
      const m = approaching.mesh
      if ((m && (!m.parent || !m.visible)) || approaching.part?.done || approaching.body?.resting || approachTime > 4.5) {
        approaching = null
        approachTime = 0
        return
      }
      const p = candidatePos(approaching, tmp)
      const toTarget = dirVec.copy(p).sub(eye())
      const dist = toTarget.length()
      const reach = Math.max(7.5, (approaching.radius || 2.0) + 4.8)
      if (dist <= reach) {
        attachCandidate(approaching)
        return
      }
      ensureFly?.()
      toTarget.divideScalar(dist || 1)
      const chaseSpeed = Math.min(68, Math.max(34, dist * 2.4))
      vel.copy(toTarget).multiplyScalar(chaseSpeed)
      pos.addScaledVector(vel, dt)
      return
    }

    if (!held) return
    const m = held.mesh
    if (!m || !m.parent || held.part?.done) {
      release(true)
      return
    }
    targetPos.copy(eye()).addScaledVector(heading, held.carryDist)
    targetPos.y += 0.35
    const alpha = 1 - Math.exp(-dt * 18)
    m.position.lerp(targetPos, alpha)
    euler.set(0, yaw, 0, 'YXZ')
    targetQuat.setFromEuler(euler)
    m.quaternion.slerp(targetQuat, alpha)
    if (held.part) held.part.velocity.set(0, 0, 0)
    if (held.body) held.body.vel.set(0, 0, 0)
  }

  return {
    toggle,
    grab,
    release,
    update,
    get holding() {
      return !!held
    },
    get approaching() {
      return !!approaching
    },
    get heldItem() {
      return held
    },
  }
}
