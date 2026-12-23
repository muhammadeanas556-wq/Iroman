import * as T from 'three'
import { isFriendlyTarget } from './combat-balance.js'

const V = T.Vector3
const _pt = new V()
const _proj = new V()
const _delta = new V()

// Unified Explicit Enemy Target Selection & Lock-On HUD System.
// Works across Campaign Missions, City Patrol, Meridian Deck, Rift Invasion, and Mission 13 (Age of Ultron).
// Allows the player to explicitly select any visible enemy (e.g., Enemy 4 out of 5) and keeps that exact
// enemy locked until killed, cleared, or cycled — never silently swapping to a closer enemy.
export function createTargetLock({
  getMissions,
  incidents,
  getDeckFight,
  getInvasion,
  notify
}) {
  let selectedUnit = null
  let selectedSystem = null
  let lockedEntry = null
  let hudEl = null
  let labelEl = null
  let hpFillEl = null

  function ensureHud() {
    if (hudEl || typeof document === 'undefined') return
    const style = document.createElement('style')
    style.textContent = `
      #targetLockHud{
        position:fixed;left:0;top:0;pointer-events:none;z-index:26;
        transform:translate(-50%,-50%);display:none;
        will-change:transform;
      }
      #targetLockHud .tl-box{
        width:52px;height:52px;position:relative;margin:0 auto;
        animation:tlPulse 1.1s ease-in-out infinite;
      }
      #targetLockHud .tl-box::before,#targetLockHud .tl-box::after,
      #targetLockHud .tl-c1,#targetLockHud .tl-c2{
        content:'';position:absolute;width:12px;height:12px;
        border:2.5px solid #5ceeff;box-shadow:0 0 10px rgba(92,238,255,.85);
      }
      #targetLockHud .tl-box::before{top:0;left:0;border-right:0;border-bottom:0}
      #targetLockHud .tl-box::after{top:0;right:0;border-left:0;border-bottom:0}
      #targetLockHud .tl-c1{bottom:0;left:0;border-right:0;border-top:0}
      #targetLockHud .tl-c2{bottom:0;right:0;border-left:0;border-top:0}
      #targetLockHud .tl-dot{
        position:absolute;left:50%;top:50%;width:6px;height:6px;
        margin:-3px 0 0 -3px;border-radius:50%;background:#ffcf5a;
        box-shadow:0 0 8px #ffcf5a;
      }
      #targetLockHud .tl-tag{
        margin-top:6px;padding:3px 8px;border-radius:4px;
        background:rgba(6,16,28,.82);border:1px solid rgba(92,238,255,.55);
        color:#e8fbff;font:600 11px/1.25 system-ui,sans-serif;letter-spacing:.04em;
        white-space:nowrap;text-align:center;text-transform:uppercase;
        box-shadow:0 2px 10px rgba(0,0,0,.45);
      }
      #targetLockHud .tl-hp{
        margin-top:3px;height:3px;width:100%;background:rgba(255,255,255,.18);
        border-radius:2px;overflow:hidden;
      }
      #targetLockHud .tl-hp i{
        display:block;height:100%;background:linear-gradient(90deg,#ff6a3d,#ffd35c);
        width:100%;transition:width .12s linear;
      }
      @keyframes tlPulse{
        0%,100%{transform:scale(1)}
        50%{transform:scale(1.09)}
      }
    `
    document.head.appendChild(style)
    hudEl = document.createElement('div')
    hudEl.id = 'targetLockHud'
    hudEl.innerHTML =
      '<div class="tl-box"><i class="tl-c1"></i><i class="tl-c2"></i><i class="tl-dot"></i></div>' +
      '<div class="tl-tag"><span class="tl-lbl">TARGET</span><div class="tl-hp"><i></i></div></div>'
    labelEl = hudEl.querySelector('.tl-lbl')
    hpFillEl = hudEl.querySelector('.tl-hp i')
    document.body.appendChild(hudEl)
  }

  function unitCenter(unit, system, out = new V()) {
    if (!unit) return out.set(0, 0, 0)
    if (system === 'missions') {
      const p = unit.pos
      return out.set(p.x, p.y + (unit.height || 2) * 0.52, p.z)
    }
    if (system === 'incidents') {
      const p = unit.p
      return out.set(p.x, p.y + (unit.h || 1.15), p.z)
    }
    if (system === 'invasion') {
      const p = unit.pos
      const h = (unit.ground || unit.maxHp) ? (unit.height || 2) * 0.5 : 0
      return out.set(p.x, p.y + h, p.z)
    }
    if (system === 'deckFight') {
      const df = getDeckFight?.()
      if (df?.active && df.enemyWorldCenters) {
        for (const e of df.enemyWorldCenters()) {
          if (e.actor === unit) return out.copy(e.point)
        }
      }
    }
    const p = unit.pos || unit.p || unit.position
    if (p) return out.set(p.x, p.y + 1.2, p.z)
    return out.set(0, 0, 0)
  }

  function isUnitAlive(unit, system) {
    if (!unit) return false
    if (system === 'missions') {
      const m = getMissions?.()
      if (!m?.fighting || !m.world?.units?.includes(unit)) return false
      return !!(unit.alive && !unit.invuln && !isFriendlyTarget(unit, 'missions'))
    }
    if (system === 'incidents') {
      if (!incidents?.active) return false
      return !!(unit.used && unit.hp > 0 && unit.state !== 'escape' && !isFriendlyTarget(unit, 'incidents'))
    }
    if (system === 'invasion') {
      const inv = getInvasion?.()
      if (!inv?.active || inv.won) return false
      return !!(unit.hp > 0 && !unit.flight && !(unit.core && inv.shielded))
    }
    if (system === 'deckFight') {
      const df = getDeckFight?.()
      if (!df?.active || !df.enemyWorldCenters) return false
      return df.enemyWorldCenters().some(e => e.actor === unit)
    }
    return false
  }

  function unitLabel(unit, system) {
    if (unit.label) return String(unit.label)
    if (unit.name && typeof unit.name === 'string') return unit.name
    if (unit.role) return String(unit.role)
    if (unit.type) return String(unit.type).replace(/[-_]/g, ' ')
    if (unit.kind) return String(unit.kind)
    return system === 'deckFight' ? 'Hostile' : 'Enemy'
  }

  function unitHpPct(unit) {
    const cur = Math.max(0, Number(unit.hp ?? 100))
    const max = Math.max(1, Number(unit.maxHp ?? unit.maxHP ?? unit.baseHp ?? cur ?? 100))
    return Math.min(100, Math.round((cur / max) * 100))
  }

  function getAliveEnemies(origin, maxRange = 220) {
    const out = []
    const m = getMissions?.()
    if (m?.fighting && m.world?.units) {
      for (const u of m.world.units) {
        if (!u || !u.alive || u.invuln || isFriendlyTarget(u, 'missions')) continue
        const pt = unitCenter(u, 'missions', new V())
        const dist = origin ? pt.distanceTo(origin) : 0
        if (dist <= maxRange) out.push({ unit: u, system: 'missions', point: pt, distance: dist, label: unitLabel(u, 'missions') })
      }
    }
    if (incidents?.active && incidents.enemies) {
      for (const e of incidents.enemies) {
        if (!e || !e.used || e.hp <= 0 || e.state === 'escape' || isFriendlyTarget(e, 'incidents')) continue
        const pt = unitCenter(e, 'incidents', new V())
        const dist = origin ? pt.distanceTo(origin) : 0
        if (dist <= maxRange) out.push({ unit: e, system: 'incidents', point: pt, distance: dist, label: unitLabel(e, 'incidents') })
      }
    }
    const df = getDeckFight?.()
    if (df?.active && df.enemyWorldCenters) {
      for (const entry of df.enemyWorldCenters()) {
        const pt = entry.point.clone()
        const dist = origin ? pt.distanceTo(origin) : 0
        if (dist <= maxRange) out.push({ unit: entry.actor, system: 'deckFight', point: pt, distance: dist, label: unitLabel(entry.actor, 'deckFight') })
      }
    }
    const inv = getInvasion?.()
    if (inv?.active && !inv.won) {
      for (const list of [inv.units || [], inv.towers || []]) {
        for (const t of list) {
          if (!t || t.hp <= 0 || t.flight || (t.core && inv.shielded)) continue
          const pt = unitCenter(t, 'invasion', new V())
          const dist = origin ? pt.distanceTo(origin) : 0
          if (dist <= maxRange) out.push({ unit: t, system: 'invasion', point: pt, distance: dist, label: unitLabel(t, 'invasion') })
        }
      }
    }
    return out
  }

  function getSelected() {
    if (!selectedUnit || !isUnitAlive(selectedUnit, selectedSystem)) {
      selectedUnit = null
      selectedSystem = null
      lockedEntry = null
      return null
    }
    const pt = unitCenter(selectedUnit, selectedSystem, new V())
    lockedEntry = {
      unit: selectedUnit,
      system: selectedSystem,
      point: pt,
      label: unitLabel(selectedUnit, selectedSystem),
      hpPct: unitHpPct(selectedUnit),
      getPoint: (out = new V()) => unitCenter(selectedUnit, selectedSystem, out),
      isAlive: () => isUnitAlive(selectedUnit, selectedSystem)
    }
    return lockedEntry
  }

  function selectUnit(unit, system = null) {
    if (!unit) { clear(); return null }
    let sys = system
    if (!sys) {
      for (const candidate of ['missions', 'incidents', 'invasion', 'deckFight']) {
        if (isUnitAlive(unit, candidate)) { sys = candidate; break }
      }
    }
    if (!sys || !isUnitAlive(unit, sys)) return null
    selectedUnit = unit
    selectedSystem = sys
    const sel = getSelected()
    if (sel) notify?.('Target Locked  /  ' + sel.label.toUpperCase(), 1.1)
    return sel
  }

  // Sort visible enemies left-to-right across the screen (or by azimuth from forward) so cycling feels natural.
  function sortEnemiesForCycle(list, camera, origin, forward) {
    const scored = list.map(item => {
      let screenX = 0
      let inFront = true
      if (camera) {
        _proj.copy(item.point).project(camera)
        inFront = _proj.z >= -1 && _proj.z <= 1
        screenX = inFront ? _proj.x : 10 + item.distance * 0.01
      } else if (origin && forward) {
        _delta.subVectors(item.point, origin).normalize()
        screenX = _delta.x * (-forward.z) - _delta.z * (-forward.x)
      }
      return { item, inFront, screenX }
    })
    scored.sort((a, b) => {
      if (a.inFront !== b.inFront) return a.inFront ? -1 : 1
      if (Math.abs(a.screenX - b.screenX) > 0.04) return a.screenX - b.screenX
      return a.item.distance - b.item.distance
    })
    return scored.map(s => s.item)
  }

  function selectStep(step, camera, origin, forward) {
    const raw = getAliveEnemies(origin, 220)
    if (!raw.length) {
      clear()
      notify?.('No hostile targets in range', 0.9)
      return null
    }
    const list = sortEnemiesForCycle(raw, camera, origin, forward)
    const idx = list.findIndex(e => e.unit === selectedUnit)
    let nextIdx
    if (idx === -1) {
      // Pick the enemy closest to the center reticle first
      let bestIdx = 0, bestCenter = Infinity
      for (let i = 0; i < list.length; i++) {
        if (camera) {
          _proj.copy(list[i].point).project(camera)
          if (_proj.z <= 1) {
            const c = Math.hypot(_proj.x, _proj.y)
            if (c < bestCenter) { bestCenter = c; bestIdx = i }
          }
        }
      }
      nextIdx = bestIdx
    } else {
      nextIdx = (idx + step + list.length) % list.length
    }
    const picked = list[nextIdx]
    return selectUnit(picked.unit, picked.system)
  }

  function selectNearestReticle(camera, origin, forward) {
    const raw = getAliveEnemies(origin, 220)
    if (!raw.length) { clear(); return null }
    let best = null, bestScore = Infinity
    for (const item of raw) {
      if (camera) {
        _proj.copy(item.point).project(camera)
        if (_proj.z > 1) continue
        const reticleDist = Math.hypot(_proj.x, _proj.y)
        const score = reticleDist * 100 + item.distance * 0.15
        if (score < bestScore) { bestScore = score; best = item }
      } else if (item.distance < bestScore) {
        bestScore = item.distance; best = item
      }
    }
    return best ? selectUnit(best.unit, best.system) : selectStep(1, camera, origin, forward)
  }

  function clear() {
    selectedUnit = null
    selectedSystem = null
    lockedEntry = null
    if (hudEl) hudEl.style.display = 'none'
  }

  function update(camera, origin, activePlay = true) {
    ensureHud()
    if (!hudEl) return
    if (!activePlay) {
      hudEl.style.display = 'none'
      return
    }
    const sel = getSelected()
    if (!sel) {
      hudEl.style.display = 'none'
      return
    }
    const dist = origin ? sel.point.distanceTo(origin) : 0
    if (dist > 260) {
      clear()
      return
    }
    _proj.copy(sel.point).project(camera)
    if (_proj.z > 1 || _proj.z < -1) {
      hudEl.style.display = 'none'
      return
    }
    const x = (_proj.x * 0.5 + 0.5) * window.innerWidth
    const y = (-_proj.y * 0.5 + 0.5) * window.innerHeight
    hudEl.style.display = 'block'
    hudEl.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-50%)`
    labelEl.textContent = `${sel.label} · ${Math.round(dist)}m`
    hpFillEl.style.width = `${sel.hpPct}%`
  }

  return {
    getSelected,
    getAliveEnemies,
    selectUnit,
    selectNext: (camera, origin, forward) => selectStep(1, camera, origin, forward),
    selectPrev: (camera, origin, forward) => selectStep(-1, camera, origin, forward),
    selectNearestReticle,
    clear,
    update,
    get active() { return !!getSelected() }
  }
}
