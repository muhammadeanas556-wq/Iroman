import { getAvengerById } from './roster.js'

let styled = false
function injectHudStyle() {
  if (styled || typeof document === 'undefined') return
  styled = true
  const s = document.createElement('style')
  s.id = 'aou-hud-style'
  s.textContent = `
#aouHud{position:fixed;inset:0;pointer-events:none;z-index:22;font-family:Type,"Segoe UI",sans-serif;color:#eef6ff}
#aouHud[hidden]{display:none}
.aou-hero-box{position:fixed;top:max(12px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);background:linear-gradient(135deg,#081526e8,#0f233ad8);border:1px solid #6bdcff55;border-radius:10px;padding:7px 14px;display:flex;align-items:center;gap:14px;box-shadow:0 8px 24px #0007}
.aou-hero-box strong{font-size:15px;letter-spacing:.06em;text-transform:uppercase;color:#fff}
.aou-hero-box small{display:block;font-size:10px;letter-spacing:.12em;text-transform:uppercase;color:#84e8ff}
.aou-stage-pill{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;padding:4px 9px;border-radius:6px;background:#4ee0ff24;border:1px solid #6fe6ff55;color:#dff8ff}
.aou-team{position:fixed;right:max(14px,env(safe-area-inset-right));top:116px;width:214px;background:#071322dc;border:1px solid #75caff38;border-radius:10px;padding:9px 11px;display:grid;gap:5px;font-size:11px}
.aou-team h4{margin:0 0 2px;font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#7be6ff}
.aou-mate{display:grid;grid-template-columns:1fr auto;gap:4px;align-items:center}
.aou-mate b{color:#eef7ff;font-weight:600}
.aou-mate span{color:#9ad8ff;font-size:10px}
.aou-mate i{grid-column:1/-1;height:3px;background:#1a3149;border-radius:99px;overflow:hidden;display:block}
.aou-mate i u{display:block;height:100%;background:linear-gradient(90deg,#3fe2ff,#79ffa8);transition:width .18s}
.aou-bar{position:fixed;bottom:max(18px,env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);display:flex;gap:8px;pointer-events:auto}
.aou-slot{min-width:96px;padding:7px 10px;border-radius:9px;border:1px solid #7cd4ff48;background:#081628e6;color:#eef6ff;text-align:center;cursor:pointer}
.aou-slot.ready{border-color:#78f0ffaa;box-shadow:0 0 12px #36d4ff33}
.aou-slot.cool{opacity:.66}
.aou-slot kbd{display:inline-block;font-size:9px;padding:1px 5px;border-radius:4px;background:#1d3b5c;color:#bceeff;margin-bottom:2px}
.aou-slot b{display:block;font-size:11px;letter-spacing:.04em;text-transform:uppercase}
.aou-slot span{display:block;font-size:10px;color:#8ee8ff}
@media(max-width:760px){.aou-team{display:none}.aou-slot{min-width:68px;padding:6px 6px}.aou-hero-box{padding:5px 10px;gap:8px}}
@media(orientation:landscape) and (max-height:540px){body.touch33 .aou-team{display:none}body.touch33 .aou-hero-box{top:max(6px,env(safe-area-inset-top));padding:3px 9px;gap:6px}body.touch33 .aou-hero-box strong{font-size:12px}body.touch33 .aou-hero-box small{font-size:8px}body.touch33 .aou-stage-pill{font-size:9px;padding:2px 6px}body.touch33 .aou-bar{bottom:max(6px,env(safe-area-inset-bottom));left:38%;gap:5px}body.touch33 .aou-slot{min-width:56px;padding:4px 5px}body.touch33 .aou-slot b{font-size:9px}body.touch33 .aou-slot span{font-size:8px}}
`
  document.head.appendChild(s)
}

export function createMission13Hud({ onTriggerSlot } = {}) {
  if (typeof document === 'undefined') {
    return { show: () => {}, hide: () => {}, update: () => {}, dispose: () => {} }
  }
  injectHudStyle()

  const root = document.createElement('div')
  root.id = 'aouHud'
  root.hidden = true
  root.innerHTML = `
    <div class="aou-hero-box">
      <div><small id="aouHudAlias">AVENGER</small><strong id="aouHudName">IRON MAN</strong></div>
      <div class="aou-stage-pill" id="aouHudStage">STAGE 1 · INVASION</div>
      <div class="aou-stage-pill" id="aouHudWave">WAVE 1</div>
    </div>
    <aside class="aou-team"><h4>Avengers Squad</h4><div id="aouTeamList"></div></aside>
    <div class="aou-bar" id="aouAbilityBar"></div>`
  document.body.appendChild(root)

  const aliasEl = root.querySelector('#aouHudAlias')
  const nameEl = root.querySelector('#aouHudName')
  const stageEl = root.querySelector('#aouHudStage')
  const waveEl = root.querySelector('#aouHudWave')
  const teamEl = root.querySelector('#aouTeamList')
  const barEl = root.querySelector('#aouAbilityBar')

  let slotEls = []
  let mateRows = new Map()

  function show(heroId) {
    const hero = getAvengerById(heroId)
    root.hidden = false
    aliasEl.textContent = `${hero.alias} · ${hero.canFly ? 'AERIAL' : 'TACTICAL'}`
    nameEl.textContent = hero.name
    nameEl.style.color = hero.accent
    barEl.innerHTML = ''
    slotEls = []
    // Render clickable / touch-friendly ability slots for the 3 special/tactical/ultimate powers + primary/secondary
    hero.abilities.forEach((ab, idx) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'aou-slot ready'
      btn.innerHTML = `<kbd>${ab.key}</kbd><b>${ab.name}</b><span>READY</span>`
      btn.onclick = e => { e.stopPropagation(); onTriggerSlot?.(idx) }
      barEl.appendChild(btn)
      slotEls.push(btn)
    })
    teamEl.innerHTML = ''
    mateRows.clear()
  }

  function hide() {
    root.hidden = true
  }

  function update({ stageText, waveText, cooldowns = [], rage = 0, teammates = [] }) {
    if (root.hidden) return
    if (stageText && stageEl.textContent !== stageText) stageEl.textContent = stageText
    if (waveText && waveEl.textContent !== waveText) waveEl.textContent = waveText

    for (let i = 0; i < slotEls.length; i++) {
      const cd = cooldowns[i] || 0
      const el = slotEls[i]
      const span = el.querySelector('span')
      if (cd > 0.05) {
        el.classList.remove('ready')
        el.classList.add('cool')
        span.textContent = cd.toFixed(1) + 's'
      } else {
        el.classList.add('ready')
        el.classList.remove('cool')
        span.textContent = (rage > 0 && i === 3) ? 'RAGE!' : 'READY'
      }
    }

    for (const m of teammates) {
      let row = mateRows.get(m.id)
      if (!row) {
        row = document.createElement('div')
        row.className = 'aou-mate'
        row.innerHTML = `<b>${m.name}</b><span></span><i><u></u></i>`
        teamEl.appendChild(row)
        mateRows.set(m.id, row)
      }
      row.children[1].textContent = m.status || 'ENGAGING'
      row.children[2].firstElementChild.style.width = `${Math.max(0, Math.min(100, (m.hp / m.maxHp) * 100)).toFixed(0)}%`
    }
  }

  function dispose() {
    root.remove()
  }

  return { show, hide, update, dispose }
}
