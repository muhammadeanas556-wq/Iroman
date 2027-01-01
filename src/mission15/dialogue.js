// Cinematic story dialogue & subtitle overlay for Mission 15: CAGE MATCH – HELICARRIER ASSAULT.
// Isolated DOM layer (#m15Comms) with zero impact on existing HUD or Missions 1-14.

const STYLE_ID = 'm15-dialogue-style'

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const s = document.createElement('style')
  s.id = STYLE_ID
  s.textContent = `
#m15Comms{position:fixed;left:50%;bottom:max(22px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:48;width:min(640px,92vw);pointer-events:none;font-family:Type,"Segoe UI",sans-serif;transition:opacity .22s}
#m15Comms[hidden]{display:none}
#m15Comms .m15-card{pointer-events:auto;background:linear-gradient(135deg,rgba(6,14,26,.94),rgba(14,26,42,.9));border:1px solid rgba(72,216,255,.48);border-left:4px solid #48d8ff;border-radius:10px;padding:12px 16px;box-shadow:0 14px 40px rgba(0,0,0,.65);color:#eef6ff}
#m15Comms .m15-card[data-who="TONY STARK"]{border-left-color:#ffb84d;border-color:rgba(255,184,77,.48)}
#m15Comms .m15-card[data-who="ALERT"]{border-left-color:#ff3d3d;border-color:rgba(255,61,61,.62);background:linear-gradient(135deg,rgba(32,8,12,.95),rgba(16,10,20,.92))}
#m15Comms .m15-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:5px}
#m15Comms .m15-who{font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#6de6ff}
#m15Comms .m15-card[data-who="TONY STARK"] .m15-who{color:#ffd073}
#m15Comms .m15-card[data-who="ALERT"] .m15-who{color:#ff5c5c}
#m15Comms .m15-skip{pointer-events:auto;cursor:pointer;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.26);color:#d7eeff;border-radius:5px;padding:3px 9px;font:700 10px/1.2 Type,sans-serif;letter-spacing:.1em;text-transform:uppercase}
#m15Comms .m15-skip:hover{border-color:#6de6ff;color:#fff}
#m15Comms .m15-text{margin:0;font-size:14px;line-height:1.42;color:#f3f9ff}
@media(orientation:landscape) and (max-height:540px){#m15Comms{bottom:max(8px,env(safe-area-inset-bottom));width:min(460px,62vw)}#m15Comms .m15-card{padding:7px 12px}#m15Comms .m15-text{font-size:12px}}
`
  document.head.appendChild(s)
}

export const M15_SCRIPTS = {
  opening: [
    { who: 'F.R.I.D.A.Y.', text: "Sir, we're receiving an emergency signal from an unidentified military aircraft carrier. Its communication network has gone offline.", dur: 4.2 },
    { who: 'TONY STARK', text: 'Where is it?', dur: 2.0 },
    { who: 'F.R.I.D.A.Y.', text: 'Over the Pacific Ocean. Multiple hostile aircraft detected. The carrier is losing altitude.', dur: 3.8 },
    { who: 'TONY STARK', text: "Get the armor ready. We're going in.", dur: 2.6 }
  ],
  firstWave: [
    { who: 'F.R.I.D.A.Y.', text: 'Hostile interceptors and drone formations inbound! Protect the carrier and keep them off the command deck.', dur: 4.0 },
    { who: 'TONY STARK', text: 'Copy that. Weapons hot — clearing the skies.', dur: 2.6 }
  ],
  breach: [
    { who: 'F.R.I.D.A.Y.', text: 'Sir, hostile units have breached the flight deck.', dur: 3.0 },
    { who: 'TONY STARK', text: "They're not trying to destroy this thing. They're trying to take control of it.", dur: 3.6 },
    { who: 'F.R.I.D.A.Y.', text: 'Enemy dropship descending on the forward deck! Destroy the deployment craft and clear the hostiles.', dur: 3.8 }
  ],
  engineFailure: [
    { who: 'ALERT', text: 'Warning! Three propulsion systems are compromised. The Helicarrier is losing altitude.', dur: 4.2 },
    { who: 'TONY STARK', text: 'Show me the sabotage devices. Going underneath!', dur: 2.8 }
  ],
  enginesRestored: [
    { who: 'F.R.I.D.A.Y.', text: 'All three propulsion turbines are back online. Altitude stabilizing — return to the flight deck!', dur: 3.8 }
  ],
  bossIntro: [
    { who: 'ALERT', text: 'Heavy contact! An experimental combat mech is deploying from a second dropship!', dur: 3.8 },
    { who: 'TONY STARK', text: "Of course there's a big one. Scan for weak points, FRIDAY.", dur: 3.2 }
  ],
  bossPhase2: [
    { who: 'F.R.I.D.A.Y.', text: 'The commander is deploying escort drones! Stay mobile.', dur: 3.2 }
  ],
  bossPhase3: [
    { who: 'F.R.I.D.A.Y.', text: 'Armor integrity breached! Its central reactor core is exposed — focus fire on the chest core!', dur: 3.8 }
  ],
  finalCageMatch: [
    { who: 'ALERT', text: 'Sir, the enemy reactor is reaching critical levels! The carrier is losing altitude again!', dur: 4.0 },
    { who: 'TONY STARK', text: "Then let's finish this.", dur: 2.2 }
  ],
  ending: [
    { who: 'F.R.I.D.A.Y.', text: 'Helicarrier stabilization confirmed.', dur: 3.0 },
    { who: 'TONY STARK', text: 'Next time, remind me to stay out of flying aircraft carriers.', dur: 3.4 }
  ]
}

export function createMission15Dialogue() {
  ensureStyle()
  let box = null, card = null, whoEl = null, textEl = null, skipBtn = null
  const queue = []
  let active = null
  let timer = 0
  let onDoneCb = null

  if (typeof document !== 'undefined') {
    box = document.createElement('aside')
    box.id = 'm15Comms'
    box.hidden = true
    box.innerHTML = '<div class="m15-card"><div class="m15-top"><span class="m15-who"></span><button type="button" class="m15-skip">Skip</button></div><p class="m15-text"></p></div>'
    card = box.querySelector('.m15-card')
    whoEl = box.querySelector('.m15-who')
    textEl = box.querySelector('.m15-text')
    skipBtn = box.querySelector('.m15-skip')
    skipBtn.onclick = () => advance()
    document.body.appendChild(box)
  }

  function speak(line) {
    if (typeof window === 'undefined' || !window.speechSynthesis) return
    try {
      window.speechSynthesis.cancel()
      const ut = new SpeechSynthesisUtterance(line.text)
      ut.rate = 1.03
      ut.pitch = line.who === 'TONY STARK' ? 0.9 : 1.02
      ut.volume = 0.72
      window.speechSynthesis.speak(ut)
    } catch {}
  }

  function showLine(line) {
    active = line
    timer = line.dur || 3.2
    if (box) {
      box.hidden = false
      card.dataset.who = line.who
      whoEl.textContent = line.who
      textEl.textContent = line.text
    }
    speak(line)
  }

  function advance() {
    if (queue.length) showLine(queue.shift())
    else {
      active = null
      if (box) box.hidden = true
      const cb = onDoneCb
      onDoneCb = null
      cb?.()
    }
  }

  function play(lines, onDone = null) {
    queue.length = 0
    onDoneCb = onDone
    if (!lines?.length) { advance(); return }
    for (const l of lines) queue.push(l)
    showLine(queue.shift())
  }

  function update(dt) {
    if (!active) return
    timer -= dt
    if (timer <= 0) advance()
  }

  function clear() {
    queue.length = 0
    active = null
    onDoneCb = null
    if (box) box.hidden = true
    try { window.speechSynthesis?.cancel?.() } catch {}
  }

  function dispose() {
    clear()
    box?.remove()
  }

  return { play, update, skip: advance, clear, dispose, get active() { return !!active } }
}
