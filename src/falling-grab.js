import * as T from 'three'

const V = T.Vector3

/**
 * K-Key Falling-Object Grab & Release Controller.
 * Allows Iron Man to grab eligible falling building chunks, falling Helicarrier sections,
 * and airborne/tossed vehicles in mid-air using KeyK, carry them smoothly in flight,
 * and release them with restored gravity/momentum when KeyK is pressed again.
 */
export function createFallingGrab({ scene, pos, vel, eye, heading, blocks, carrier, city, notify, sound, fx }) {
  let held = null // { kind, mesh, part, a, car, radius, grabOffset, releasedVel }
  const tmp = new V()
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
    if (carrier?.listFalling) {
      for (const item of carrier.listFalling()) {
        if (item?.mesh && item.mesh.visible && !item.grabbed) {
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

  function findNearest(maxDist = 36) {
    const origin = eye()
    const candidates = collectCandidates()
    let best = null
    let bestScore = Infinity
    for (const c of candidates) {
      const p = c.mesh ? c.mesh.position : tmp.set(c.x, c.y, c.z)
      const dist = origin.distanceTo(p)
      if (dist > maxDist || dist < 0.5) continue
      const dir = tmp.copy(p).sub(origin).normalize()
      const cos = dir.dot(heading)
      if (cos < 0.15) continue
      const score = dist + (1 - cos) * 18
      if (score < bestScore) {
        bestScore = score
        best = c
      }
    }
    return best
  }

  function grab() {
    if (held) return false
    const cand = findNearest(38)
    if (!cand) return false

    if (cand.part) cand.part.grabbed = true
    cand.grabbed = true

    const radius = Math.min(4.2, Math.max(1.4, cand.radius || 2.0))
    held = {
      ...cand,
      radius,
      carryDist: 2.2 + radius * 0.75,
    }
    sound?.combat?.('lift')
    fx?.flash?.(eye(), 0x7ef4ff, 1.4, 0.12)
    notify?.('Grabbed falling object  /  Press K to release', 1.8)
    return true
  }

  function release(silent = false) {
    if (!held) return false
    const item = held
    held = null
    item.grabbed = false
    if (item.part) {
      item.part.grabbed = false
      // Restore physics fall from current carried world position
      const m = item.mesh
      if (m && item.a) {
        item.part.offset.set(0, 0, 0)
        item.part.start.copy(m.position)
        item.part.velocity.copy(vel).addScaledVector(heading, 12)
        item.a.base = m.position.y
        item.a.contact = item.a.age
      }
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
    if (held) return release(false)
    if (grab()) return true
    notify?.('No falling object within range', 1.1)
    return false
  }

  function update(dt, yaw = 0) {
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
    if (held.part) {
      held.part.velocity.set(0, 0, 0)
    }
  }

  return {
    toggle,
    grab,
    release,
    update,
    get holding() {
      return !!held
    },
    get heldItem() {
      return held
    },
  }
}
