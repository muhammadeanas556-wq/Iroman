import * as T from 'three'
import { AVENGERS_ROSTER } from './roster.js'
import { loadAvengerAssets, cloneAvengerModel } from './assets.js'

let styleInjected = false
function injectStyles() {
  if (styleInjected || typeof document === 'undefined') return
  styleInjected = true
  const s = document.createElement('style')
  s.id = 'aou-select-style'
  s.textContent = `
#aouSelect{position:fixed;inset:0;z-index:120;display:grid;place-items:center;background:radial-gradient(circle at 50% 25%,rgba(14,28,52,.94),rgba(5,9,18,.98));color:#eef6ff;font-family:Type,"Segoe UI",sans-serif;padding:clamp(10px,2vw,24px);overflow:auto}
#aouSelect[hidden]{display:none}
.aou-wrap{width:min(1140px,96vw);background:linear-gradient(155deg,#0d1b2ef5,#060d18fa);border:1px solid #6cc4ff44;border-top:3px solid #6be4ff;border-radius:16px;padding:clamp(14px,2.2vw,26px);box-shadow:0 24px 80px #000c;display:grid;gap:16px}
.aou-head{display:flex;align-items:center;justify-content:space-between;gap:12px;border-bottom:1px solid #8bd4ff24;padding-bottom:12px}
.aou-head small{display:block;font-size:11px;letter-spacing:.2em;color:#6de6ff;text-transform:uppercase}
.aou-head h2{margin:2px 0 0;font-size:clamp(22px,3vw,34px);letter-spacing:.04em;text-transform:uppercase;font-family:Display,Impact,sans-serif}
.aou-body{display:grid;grid-template-columns:1.15fr .95fr;gap:18px;align-items:stretch}
.aou-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.aou-card{text-align:left;padding:12px 13px;border-radius:11px;border:1px solid #8acbff28;background:linear-gradient(145deg,#13263dcc,#091424e6);color:#eaf6ff;cursor:pointer;display:grid;gap:4px;transition:transform .12s,border-color .15s,background .15s}
.aou-card:hover{transform:translateY(-2px);border-color:#98e6ff88}
.aou-card[aria-selected=true]{border-color:var(--acc,#6be4ff);box-shadow:0 0 0 1px var(--acc,#6be4ff),0 8px 24px #0007;background:linear-gradient(145deg,#1b3859ee,#0c1c30f5)}
.aou-card strong{font-size:16px;letter-spacing:.03em;text-transform:uppercase;color:#fff;display:flex;justify-content:space-between;align-items:center}
.aou-card strong em{font-style:normal;font-size:10px;padding:2px 7px;border-radius:99px;background:#ffffff14;color:var(--acc,#7beaff);letter-spacing:.08em}
.aou-card span{font-size:12px;color:#b8d2ea;line-height:1.3}
.aou-detail{background:linear-gradient(160deg,#0f2238dd,#07111ff2);border:1px solid #82caff33;border-radius:12px;padding:14px;display:grid;grid-template-rows:220px auto 1fr auto;gap:10px}
.aou-stage{position:relative;border-radius:10px;overflow:hidden;background:radial-gradient(ellipse at 50% 65%,#1c3f63,#07111e 80%);border:1px solid #84d2ff26}
.aou-stage canvas{width:100%;height:100%;display:block}
.aou-stage-tag{position:absolute;left:10px;bottom:8px;font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#9de8ff;background:#040c18aa;padding:3px 8px;border-radius:5px}
.aou-meta h3{margin:0;font-size:22px;text-transform:uppercase;letter-spacing:.04em}
.aou-meta p{margin:4px 0 0;font-size:13px;color:#c7def2;line-height:1.38}
.aou-meta .aou-spec{margin-top:6px;font-size:12px;color:#ffd982}
.aou-abil{display:grid;gap:5px;font-size:12px;align-content:start}
.aou-abil div{display:grid;grid-template-columns:56px 104px 1fr;gap:6px;align-items:center;padding:4px 0;border-top:1px solid #9bd4ff1c}
.aou-abil kbd{background:#1a314a;border:1px solid #8bd4ff44;border-radius:4px;padding:2px 5px;font-size:10px;text-align:center;color:#dff6ff;font-weight:700}
.aou-abil b{color:#9aeaff;font-weight:600}
.aou-abil span{color:#cfe2f4}
.aou-foot{display:flex;justify-content:space-between;align-items:center;gap:12px;padding-top:4px}
.aou-btn{padding:11px 22px;border-radius:9px;border:1px solid #8ed4ff44;background:#122940;color:#eaf6ff;font:700 14px/1 Type,sans-serif;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.aou-btn:hover{background:#1c3d5e}
.aou-btn.primary{background:linear-gradient(120deg,#4ee0ff,#2698ff);color:#051320;border-color:#b2f3ff;box-shadow:0 6px 24px #33ccff44;flex:1}
.aou-btn.primary:hover{filter:brightness(1.08)}
@media(max-width:860px){.aou-body{grid-template-columns:1fr}.aou-detail{grid-template-rows:170px auto auto auto}}
`
  document.head.appendChild(s)
}

export function createAvengerSelect({ onStart, onCancel, getIronManModel }) {
  if (typeof document === 'undefined') {
    return { open: () => {}, close: () => {}, get isOpen() { return false }, get selected() { return 'ironman' } }
  }
  injectStyles()

  const root = document.createElement('section')
  root.id = 'aouSelect'
  root.hidden = true
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-label', 'Mission 13 Character Selection')
  root.innerHTML = `
    <div class="aou-wrap">
      <div class="aou-head">
        <div>
          <small>Mission 13 · Avengers Crossover</small>
          <h2>Age of Ultron — Select Your Avenger</h2>
        </div>
        <button type="button" class="aou-btn" id="aouBack">Back</button>
      </div>
      <div class="aou-body">
        <div class="aou-grid" role="listbox" aria-label="Playable Avengers"></div>
        <div class="aou-detail">
          <div class="aou-stage"><canvas id="aouPreview" width="420" height="220"></canvas><span class="aou-stage-tag" id="aouStageTag">3D Model</span></div>
          <div class="aou-meta"><h3 id="aouName"></h3><p id="aouPowers"></p><p class="aou-spec" id="aouSpecial"></p></div>
          <div class="aou-abil" id="aouAbil"></div>
          <div class="aou-foot">
            <button type="button" class="aou-btn primary" id="aouStart">Start Mission</button>
          </div>
        </div>
      </div>
    </div>`
  document.body.appendChild(root)

  const grid = root.querySelector('.aou-grid')
  const nameEl = root.querySelector('#aouName')
  const powersEl = root.querySelector('#aouPowers')
  const specEl = root.querySelector('#aouSpecial')
  const abilEl = root.querySelector('#aouAbil')
  const tagEl = root.querySelector('#aouStageTag')
  const startBtn = root.querySelector('#aouStart')
  const backBtn = root.querySelector('#aouBack')
  const canvas = root.querySelector('#aouPreview')

  let selectedId = 'ironman'
  let openFlag = false
  let rafId = 0
  let renderer = null, pScene = null, pCamera = null, pivot = null

  function ensurePreview() {
    if (renderer) return
    try {
      renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
      renderer.setSize(420, 220, false)
      pScene = new T.Scene()
      pCamera = new T.PerspectiveCamera(34, 420 / 220, 0.1, 40)
      pCamera.position.set(0, 1.35, 3.6)
      pCamera.lookAt(0, 1.0, 0)
      pScene.add(new T.HemisphereLight(0xdaf0ff, 0x1b2b44, 1.5))
      const key = new T.DirectionalLight(0xfff4e8, 2.2)
      key.position.set(2.5, 4.0, 3.2)
      pScene.add(key)
      const rim = new T.DirectionalLight(0x5ae2ff, 1.6)
      rim.position.set(-2.5, 2.5, -2.5)
      pScene.add(rim)
      pivot = new T.Group()
      pScene.add(pivot)
      // Pedestal disc
      const pad = new T.Mesh(
        new T.CylinderGeometry(0.85, 0.95, 0.08, 24),
        new T.MeshStandardMaterial({ color: 0x13263d, metalness: 0.7, roughness: 0.3 })
      )
      pad.position.y = -0.04
      pScene.add(pad)
    } catch {
      renderer = null
    }
  }

  function showModel(hero) {
    if (!pivot) return
    pivot.clear()
    let model = null
    if (hero.id === 'ironman') {
      model = getIronManModel?.() || null
    } else if (hero.modelKey) {
      model = cloneAvengerModel(hero.modelKey)?.scene || null
    }
    if (model) {
      const box = new T.Box3().setFromObject(model)
      const sz = box.getSize(new T.Vector3())
      const c = box.getCenter(new T.Vector3())
      const s = sz.y > 0.05 ? 1.82 / sz.y : 1
      model.scale.multiplyScalar(s)
      model.position.set(-c.x * s, -box.min.y * s, -c.z * s)
      pivot.add(model)
      tagEl.textContent = `${hero.name} · ${hero.combatStyle}`
    } else {
      const standIn = new T.Mesh(
        new T.CapsuleGeometry(0.32, 1.1, 6, 12),
        new T.MeshStandardMaterial({ color: hero.hex, metalness: 0.55, roughness: 0.35 })
      )
      standIn.position.y = 0.92
      pivot.add(standIn)
      tagEl.textContent = `Loading ${hero.name} 3D model...`
    }
  }

  function animatePreview() {
    if (!openFlag) return
    if (renderer && pScene && pCamera && pivot) {
      pivot.rotation.y += 0.014
      renderer.render(pScene, pCamera)
    }
    rafId = requestAnimationFrame(animatePreview)
  }

  const cards = new Map()
  for (const h of AVENGERS_ROSTER) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'aou-card'
    btn.style.setProperty('--acc', h.accent)
    btn.dataset.hero = h.id
    btn.setAttribute('role', 'option')
    btn.innerHTML = `<strong>${h.name}<em>${h.canFly ? 'FLIGHT' : 'GROUND'}</em></strong><span>${h.combatStyle}</span>`
    btn.onclick = () => select(h.id)
    grid.appendChild(btn)
    cards.set(h.id, btn)
  }

  function select(id) {
    const hero = AVENGERS_ROSTER.find(h => h.id === id) || AVENGERS_ROSTER[0]
    selectedId = hero.id
    for (const [k, el] of cards) el.setAttribute('aria-selected', String(k === selectedId))
    nameEl.textContent = `${hero.name} — ${hero.alias}`
    powersEl.textContent = hero.powers
    specEl.textContent = `Special: ${hero.specialAttack}`
    const moveRows = [
      { key: 'WASD', name: 'Move', desc: 'Sprint with Shift' },
      { key: 'SPACE', name: hero.canFly ? 'Fly / Ascend' : hero.id === 'hulk' ? 'Gamma Super-Jump' : 'Acrobatic Jump', desc: hero.canFly ? 'Flight & aerial combat (F toggles hover)' : 'High-power leap across streets' }
    ]
    const abilRows = hero.abilities.map(a => ({
      ...a,
      key: a.key === '3 / X' && hero.id !== 'ironman' ? '3 / R / X' : a.key
    }))
    abilEl.innerHTML = [...moveRows, ...abilRows].map(a => `<div><kbd>${a.key}</kbd><b>${a.name}</b><span>${a.desc}</span></div>`).join('')
    startBtn.textContent = `Start Mission as ${hero.name}`
    if (!isMobileDev) showModel(hero)
  }

  startBtn.onclick = () => {
    const chosen = selectedId
    close()
    onStart?.(chosen)
  }
  backBtn.onclick = () => {
    close()
    onCancel?.()
  }

  const isMobileDev = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') || (navigator.maxTouchPoints > 1 && typeof innerWidth === 'number' && innerWidth < 1024))

  async function open() {
    openFlag = true
    root.hidden = false
    if (!isMobileDev) {
      ensurePreview()
    } else if (tagEl) {
      tagEl.textContent = 'Mobile Optimized — Tap Start'
    }
    select(selectedId)
    cancelAnimationFrame(rafId)
    if (!isMobileDev) {
      rafId = requestAnimationFrame(animatePreview)
      // Desktop only: preload 3D previews lazily; on Mobile we load ONLY the chosen hero on Start to prevent iOS/Android OOM crashes!
      await loadAvengerAssets(['thor', 'cap', 'hulk', 'widow', 'hawkeye', 'loki'])
      if (openFlag) showModel(AVENGERS_ROSTER.find(h => h.id === selectedId) || AVENGERS_ROSTER[0])
    }
  }

  function close() {
    openFlag = false
    root.hidden = true
    cancelAnimationFrame(rafId)
    if (pivot) pivot.clear()
  }

  return {
    open,
    close,
    select,
    get isOpen() { return openFlag },
    get selected() { return selectedId }
  }
}
