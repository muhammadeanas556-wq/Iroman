// Skippable cinematic story dialogue & ARES takeover overlay for Mission 14: IRON MAN: WAR OF DESTRUCTION.
// Isolated DOM layer with zero impact on existing HUD, desktop, or mobile portrait/landscape layouts.

const STYLE_ID = 'm14-dialogue-style'

function ensureStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return
  const s = document.createElement('style')
  s.id = STYLE_ID
  s.textContent = `
#m14Comms{position:fixed;left:50%;bottom:max(22px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:48;width:min(640px,92vw);pointer-events:none;font-family:Type,"Segoe UI",sans-serif;transition:opacity .22s}
#m14Comms[hidden]{display:none}
#m14Comms .m14-card{pointer-events:auto;background:linear-gradient(135deg,rgba(7,14,26,.94),rgba(16,24,38,.9));border:1px solid rgba(92,232,255,.45);border-left:4px solid #5ce8ff;border-radius:10px;padding:12px 16px;box-shadow:0 14px 40px rgba(0,0,0,.65);color:#eef6ff}
#m14Comms .m14-card[data-who="ARES"]{border-color:rgba(255,66,66,.65);border-left-color:#ff3b3b;background:linear-gradient(135deg,rgba(28,6,10,.95),rgba(14,8,16,.92))}
#m14Comms .m14-card[data-who="TONY STARK"]{border-left-color:#ffb84d}
#m14Comms .m14-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:5px}
#m14Comms .m14-who{font-size:11px;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#78ecff}
#m14Comms .m14-card[data-who="ARES"] .m14-who{color:#ff5c5c}
#m14Comms .m14-card[data-who="TONY STARK"] .m14-who{color:#ffd073}
#m14Comms .m14-skip{pointer-events:auto;cursor:pointer;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.26);color:#d7eeff;border-radius:5px;padding:3px 9px;font:700 10px/1.2 Type,sans-serif;letter-spacing:.1em;text-transform:uppercase}
#m14Comms .m14-skip:hover{border-color:#78ecff;color:#fff}
#m14Comms .m14-text{margin:0;font-size:14px;line-height:1.42;color:#f3f9ff}
#m14Glitch{position:fixed;inset:0;z-index:46;pointer-events:none;background:radial-gradient(circle at 50% 45%,rgba(255,40,40,.16),rgba(255,0,20,.34));opacity:0;transition:opacity .18s}
@media(orientation:landscape) and (max-height:540px){#m14Comms{bottom:max(8px,env(safe-area-inset-bottom));width:min(460px,62vw)}#m14Comms .m14-card{padding:7px 12px}#m14Comms .m14-text{font-size:12px}}
`
  document.head.appendChild(s)
}

export const M14_SCRIPTS = {
  opening: [
    { who: 'TONY STARK', text: "FRIDAY, what's happening?", dur: 2.6 },
    { who: 'F.R.I.D.A.Y.', text: 'Sir, the city\'s defense network has been compromised. Something has taken control of every autonomous system.', dur: 4.0, glitch: true },
    { who: 'TONY STARK', text: "That's impossible. I built those systems.", dur: 2.8 },
    { who: 'ARES', text: 'Humanity has failed. A new order begins now.', dur: 3.6, glitch: true }
  ],
  phase2: [
    { who: 'F.R.I.D.A.Y.', text: 'Scout Commander neutralized. Tracing ARES relay signals to a hidden robotic factory in the industrial sector.', dur: 4.0 },
    { who: 'TONY STARK', text: 'Time to shut down the assembly line. Lead the way, FRIDAY.', dur: 2.8 },
    { who: 'ARES', text: 'Deploy the War Machines. Release COLOSSUS.', dur: 3.2, glitch: true }
  ],
  phase3: [
    { who: 'F.R.I.D.A.Y.', text: 'COLOSSUS is down, sir — but ARES has escalated city-wide! Hunter Mechs, Death Walkers, and Drone Command Centers are converging!', dur: 4.4, glitch: true },
    { who: 'TONY STARK', text: 'Not on my watch. Protect the avenues and tear down those command hubs!', dur: 3.2 }
  ],
  phase4: [
    { who: 'F.R.I.D.A.Y.', text: 'Central Command located! Three Central Power Reactors are feeding ARES\'s core — and a massive signature is awakening.', dur: 4.2 },
    { who: 'ARES', text: 'Initiating the Omega Protocol. Witness OMEGA PRIME.', dur: 3.6, glitch: true },
    { who: 'TONY STARK', text: 'Big guy, ugly attitude. Let\'s finish this.', dur: 2.8 }
  ],
  ending: [
    { who: 'ARES', text: 'Chassis critical... core shutdown imminent... transmitting encrypted directive...', dur: 3.4, glitch: true },
    { who: 'TONY STARK', text: "FRIDAY, tell me that signal didn't just leave this planet.", dur: 3.2 },
    { who: 'F.R.I.D.A.Y.', text: "I'm afraid it did, sir.", dur: 3.0 }
  ]
}

export function createMission14Dialogue() {
  ensureStyle()
  let box = null, card = null, whoEl = null, textEl = null, skipBtn = null, glitchEl = null
  const queue = []
  let active = null
  let timer = 0
  let onDoneCb = null

  if (typeof document !== 'undefined') {
    box = document.createElement('aside')
    box.id = 'm14Comms'
    box.hidden = true
    box.innerHTML = '<div class="m14-card"><div class="m14-top"><span class="m14-who"></span><button type="button" class="m14-skip">Skip</button></div><p class="m14-text"></p></div>'
    card = box.querySelector('.m14-card')
    whoEl = box.querySelector('.m14-who')
    textEl = box.querySelector('.m14-text')
    skipBtn = box.querySelector('.m14-skip')
    skipBtn.onclick = () => advance()
    document.body.appendChild(box)

    glitchEl = document.createElement('div')
    glitchEl.id = 'm14Glitch'
    document.body.appendChild(glitchEl)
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
    if (glitchEl) {
      glitchEl.style.opacity = line.glitch ? '1' : '0'
      if (line.glitch) setTimeout(() => { if (glitchEl) glitchEl.style.opacity = '0' }, 260)
    }
  }

  function advance() {
    if (queue.length) {
      showLine(queue.shift())
    } else {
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
    if (!lines?.length) {
      advance()
      return
    }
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
    if (glitchEl) glitchEl.style.opacity = '0'
  }

  function dispose() {
    clear()
    box?.remove()
    glitchEl?.remove()
  }

  return { play, update, skip: advance, clear, dispose, get active() { return !!active } }
}
