// Interactive Stark Lab Suit, Weapon & Upgrade Customization System.
// Persists user loadout in localStorage and exposes live gameplay multipliers
// for Armor, Energy, Weapon Damage, Flight Performance, Defense, and Weapon Modes.

const STORAGE_KEY = 'aegis.customization.v1'

export const WEAPON_LOADOUTS = {
  repulsor: [
    { id: 'standard', name: 'Standard Pulse', desc: 'Balanced arc-repulsor bolts' },
    { id: 'rapid', name: 'Rapid Burst', desc: '+28% fire rate, rapid twin bolts' },
    { id: 'heavy', name: 'Heavy Cannon', desc: '+30% impact damage & knockback' }
  ],
  shoulder: [
    { id: 'auto', name: 'Suit Default', desc: 'Uses suit native shoulder ordnance' },
    { id: 'missiles', name: 'Micro-Missiles', desc: 'Homing cluster micro-missiles' },
    { id: 'laser', name: 'Precision Laser', desc: 'Sustained high-heat beam' },
    { id: 'rotary', name: 'Rotary Cannon', desc: 'High-rate ballistic suppression' }
  ],
  arm: [
    { id: 'unibeam', name: 'Chest Unibeam', desc: 'Overcharged chest arc beam' },
    { id: 'shockwave', name: 'Kinetic Slam', desc: 'Radial concussive shockwave' },
    { id: 'shield', name: 'Nano Shield', desc: 'Enhanced frontal energy barrier' }
  ]
}

export const UPGRADE_DEFS = [
  { key: 'armor', name: 'Armor Strength', max: 5, desc: '+12% damage mitigation per level' },
  { key: 'energy', name: 'Energy Capacity', max: 5, desc: '+12% arc recharge rate per level' },
  { key: 'weapon', name: 'Weapon Damage', max: 5, desc: '+12% repulsor & laser damage per level' },
  { key: 'flight', name: 'Flight Performance', max: 5, desc: '+8% thruster speed & boost per level' },
  { key: 'defense', name: 'Defense Systems', max: 5, desc: '+10% shield & guard stability per level' }
]

export function createCustomizationSystem({ roster, getSuitSlot, onSelectSuit, onInspectTransform, sound, notify }) {
  const defaults = {
    repulsor: 'standard',
    shoulder: 'auto',
    arm: 'unibeam',
    upgrades: { armor: 1, energy: 1, weapon: 1, flight: 1, defense: 1 }
  }

  let state = structuredClone(defaults)
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.repulsor === 'string') state.repulsor = parsed.repulsor
        if (typeof parsed.shoulder === 'string') state.shoulder = parsed.shoulder
        if (typeof parsed.arm === 'string') state.arm = parsed.arm
        if (parsed.upgrades && typeof parsed.upgrades === 'object') {
          for (const u of UPGRADE_DEFS) {
            const v = Number(parsed.upgrades[u.key])
            if (Number.isFinite(v)) state.upgrades[u.key] = Math.max(1, Math.min(u.max, Math.round(v)))
          }
        }
      }
    }
  } catch {}

  function save() {
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {}
  }

  function getMultipliers() {
    const u = state.upgrades
    const repBonus = state.repulsor === 'heavy' ? 1.30 : state.repulsor === 'rapid' ? 0.92 : 1.0
    const rateScale = state.repulsor === 'rapid' ? 0.74 : state.repulsor === 'heavy' ? 1.18 : 1.0
    return {
      armorScale: 1 + (u.armor - 1) * 0.12,
      energyRegen: 1 + (u.energy - 1) * 0.12,
      weaponDamage: (1 + (u.weapon - 1) * 0.12) * repBonus,
      fireDelayScale: rateScale,
      flightSpeed: 1 + (u.flight - 1) * 0.08,
      defenseScale: 1 + (u.defense - 1) * 0.10,
      repulsorMode: state.repulsor,
      shoulderMode: state.shoulder,
      armMode: state.arm
    }
  }

  let panel = null
  let isOpen = false
  let previewYaw = 0
  let previewZoom = 1

  function buildPanel() {
    if (panel || typeof document === 'undefined') return
    panel = document.createElement('aside')
    panel.id = 'customLabPanel'
    panel.className = 'custom-lab-panel'
    panel.setAttribute('aria-label', 'Stark Lab Suit Customization')
    panel.hidden = true
    document.body.appendChild(panel)
    render()
  }

  function render() {
    if (!panel) return
    const curSlot = getSuitSlot?.() ?? 0
    const curSuit = roster.find(s => s.slot === curSlot) || roster[0]
    const mult = getMultipliers()

    panel.innerHTML = `
      <div class="clab-head">
        <div>
          <div class="clab-kicker">STARK WORKSHOP // LAB WORKSTATION</div>
          <h2 class="clab-title">${curSuit?.title || 'IRON MAN'}</h2>
        </div>
        <button type="button" class="clab-close" id="clabClose" aria-label="Close Customization">✕</button>
      </div>
      <div class="clab-section">
        <div class="clab-label">3D SUIT SELECTION & INSPECTION</div>
        <div class="clab-suits">
          ${roster.map(s => `<button type="button" class="clab-chip ${s.slot === curSlot ? 'active' : ''}" data-suit="${s.slot}">${s.title}</button>`).join('')}
        </div>
        <div class="clab-view-row">
          <button type="button" class="clab-mini" id="clabRotL">⟲ Rotate</button>
          <button type="button" class="clab-mini" id="clabRotR">Rotate ⟳</button>
          <button type="button" class="clab-mini" id="clabZoomOut">− Zoom</button>
          <button type="button" class="clab-mini" id="clabZoomIn">+ Zoom</button>
        </div>
      </div>
      <div class="clab-section">
        <div class="clab-label">WEAPON CONFIGURATION</div>
        <div class="clab-wrow">
          <span>Repulsor</span>
          <select id="clabRepulsor" class="clab-select">
            ${WEAPON_LOADOUTS.repulsor.map(w => `<option value="${w.id}" ${state.repulsor === w.id ? 'selected' : ''}>${w.name}</option>`).join('')}
          </select>
        </div>
        <div class="clab-wrow">
          <span>Shoulder</span>
          <select id="clabShoulder" class="clab-select">
            ${WEAPON_LOADOUTS.shoulder.map(w => `<option value="${w.id}" ${state.shoulder === w.id ? 'selected' : ''}>${w.name}</option>`).join('')}
          </select>
        </div>
        <div class="clab-wrow">
          <span>Arm System</span>
          <select id="clabArm" class="clab-select">
            ${WEAPON_LOADOUTS.arm.map(w => `<option value="${w.id}" ${state.arm === w.id ? 'selected' : ''}>${w.name}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="clab-section">
        <div class="clab-label">SUIT UPGRADES (LIVE GAMEPLAY STATS)</div>
        ${UPGRADE_DEFS.map(u => {
          const lv = state.upgrades[u.key] || 1
          return `
            <div class="clab-urow">
              <div>
                <div class="clab-uname">${u.name} <strong>LV ${lv}/${u.max}</strong></div>
                <div class="clab-udesc">${u.desc}</div>
              </div>
              <div class="clab-ubtns">
                <button type="button" class="clab-step" data-up="${u.key}" data-dir="-1" ${lv <= 1 ? 'disabled' : ''}>−</button>
                <button type="button" class="clab-step" data-up="${u.key}" data-dir="1" ${lv >= u.max ? 'disabled' : ''}>+</button>
              </div>
            </div>
          `
        }).join('')}
        <div class="clab-stats">
          <span>Armor ×${mult.armorScale.toFixed(2)}</span>
          <span>Energy ×${mult.energyRegen.toFixed(2)}</span>
          <span>Damage ×${mult.weaponDamage.toFixed(2)}</span>
          <span>Flight ×${mult.flightSpeed.toFixed(2)}</span>
        </div>
      </div>
    `

    panel.querySelector('#clabClose').onclick = () => close()
    panel.querySelectorAll('[data-suit]').forEach(b => {
      b.onclick = () => {
        const slot = Number(b.dataset.suit)
        onSelectSuit?.(slot)
        sound?.click?.()
        render()
      }
    })
    panel.querySelector('#clabRotL').onclick = () => {
      previewYaw -= 0.55
      onInspectTransform?.(previewYaw, previewZoom)
      sound?.click?.()
    }
    panel.querySelector('#clabRotR').onclick = () => {
      previewYaw += 0.55
      onInspectTransform?.(previewYaw, previewZoom)
      sound?.click?.()
    }
    panel.querySelector('#clabZoomOut').onclick = () => {
      previewZoom = Math.max(0.7, +(previewZoom - 0.15).toFixed(2))
      onInspectTransform?.(previewYaw, previewZoom)
      sound?.click?.()
    }
    panel.querySelector('#clabZoomIn').onclick = () => {
      previewZoom = Math.min(1.45, +(previewZoom + 0.15).toFixed(2))
      onInspectTransform?.(previewYaw, previewZoom)
      sound?.click?.()
    }
    panel.querySelector('#clabRepulsor').onchange = e => {
      state.repulsor = e.target.value
      save()
      sound?.click?.()
      notify?.(`Repulsor set: ${e.target.selectedOptions[0].text}`, 1.4)
      render()
    }
    panel.querySelector('#clabShoulder').onchange = e => {
      state.shoulder = e.target.value
      save()
      sound?.click?.()
      notify?.(`Shoulder Weapon: ${e.target.selectedOptions[0].text}`, 1.4)
      render()
    }
    panel.querySelector('#clabArm').onchange = e => {
      state.arm = e.target.value
      save()
      sound?.click?.()
      notify?.(`Arm System: ${e.target.selectedOptions[0].text}`, 1.4)
      render()
    }
    panel.querySelectorAll('[data-up]').forEach(b => {
      b.onclick = () => {
        const key = b.dataset.up
        const dir = Number(b.dataset.dir)
        const def = UPGRADE_DEFS.find(x => x.key === key)
        if (!def) return
        const next = Math.max(1, Math.min(def.max, (state.upgrades[key] || 1) + dir))
        state.upgrades[key] = next
        save()
        sound?.click?.()
        render()
      }
    })
  }

  function open() {
    buildPanel()
    isOpen = true
    panel.hidden = false
    render()
  }

  function close() {
    if (!panel) return
    isOpen = false
    panel.hidden = true
    previewYaw = 0
    previewZoom = 1
    onInspectTransform?.(0, 1)
  }

  function toggle() {
    if (isOpen) close()
    else open()
    return isOpen
  }

  return {
    open,
    close,
    toggle,
    render,
    get openState() { return isOpen },
    getMultipliers,
    get state() { return state }
  }
}
