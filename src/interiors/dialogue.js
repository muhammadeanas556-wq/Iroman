// Contextual dialogue scripts & interactive UI for Avengers NPCs and Commander Nick Fury.
// Supports desktop ("PRESS E TO TALK") and mobile touch interaction buttons.

export const DIALOGUES = {
  tony: {
    name: 'Tony Stark / Iron Man',
    role: 'Avengers Tower · Executive Office',
    accent: '#4ae6ff',
    lines: [
      'Welcome to my office. Panoramic view of Manhattan, holographic Mark-85 telemetry, and the best espresso machine in the hemisphere.',
      'Between Victor Von Doom\'s city incursion and Loki teaming up with Ultron\'s drones, we\'ve upgraded every suit in the hangar — including Stormbreaker integration.',
      'Take the elevator down to Floor 3 if you want to check Bruce\'s lab, or head to Floor 4 to brief with Nick Fury before launching Mission 13.'
    ]
  },
  thor: {
    name: 'Thor Odinson',
    role: 'Avengers Tower · Observation Lounge',
    accent: '#63d8ff',
    lines: [
      'Ah, friend! The view from this Midgardian observation deck rivals the halls of Asgard.',
      'My brother Loki has opened a rift above the city once again. When you enter Age of Ultron, call upon my thunder — Mjolnir and Stormbreaker shall shatter his illusions!',
      'Keep your eyes on the skies. The Chitauri Leviathans strike hard, so aerial support is vital.'
    ]
  },
  cap: {
    name: 'Captain America',
    role: 'Avengers Tower · Training & Briefing',
    accent: '#4a9eff',
    lines: [
      'Good to see you on the training floor. Stay sharp — Ultron\'s robotic waves don\'t hesitate and neither can we.',
      'In Mission 13, whichever Avenger you lead, the other five will hold the line independently and cover your flanks.',
      'If you take point as me, use the Vibranium shield ricochet to clear clustered Ultron sentries before they surround the squad.'
    ]
  },
  hulk: {
    name: 'Bruce Banner / Hulk',
    role: 'Avengers Tower · Bio-Tech Laboratory',
    accent: '#4eff6e',
    lines: [
      'I\'ve been analyzing the rift energy signatures from the Invasion portal and Ultron\'s neural core.',
      'The heavy Ultron Juggernauts have reinforced plating — heavy kinetic impacts or Gamma Smash break right through them.',
      'Try not to wreck the lab consoles... the Other Guy gets enthusiastic when testing seismic shockwaves.'
    ]
  },
  widow: {
    name: 'Black Widow',
    role: 'Avengers Tower · Tactical Operations',
    accent: '#ff4f5e',
    lines: [
      'Perimeter sensors show hostile activity across the downtown avenues and around the Meridian Skyport.',
      'Loki uses teleportation and holographic decoys to bait reckless attacks. Shatter the decoys fast and keep pressure on the real scepter signature.',
      'My Widow\'s Bite shock gauntlets are calibrated to short-circuit Ultron drones on contact.'
    ]
  },
  hawkeye: {
    name: 'Hawkeye',
    role: 'Avengers Tower · Armory & Range',
    accent: '#b47aff',
    lines: [
      'Stocked up on explosive, electric, and split-volley trick arrows. You\'d be surprised how many Ultron robots one well-placed EMP arrow drops.',
      'From high vantage points I can tag five targets in a single volley. Watch the skyline when the Leviathan shows up — aim straight for its glowing dorsal cores.'
    ]
  },
  fury_tower: {
    name: 'Director Nick Fury',
    role: 'Avengers Tower · Command Office',
    accent: '#ffbe4f',
    lines: [
      'Welcome to Avengers Command. We have eyes on every sector of Manhattan from this console.',
      'Intel confirms Loki is commanding a fresh rift assault backed by Ultron\'s mechanical army. Assemble the team in Mission 13: Age of Ultron when you\'re ready.',
      'I\'ve also got command stations active aboard the Meridian Skyport in the air and at our Downtown Operations office. Check in wherever you deploy.'
    ]
  },
  fury_ship: {
    name: 'Director Nick Fury',
    role: 'Meridian Skyport · Airborne Command Bridge',
    accent: '#ffbe4f',
    lines: [
      'Glad you made it up to the flying deck. From this altitude, Meridian watches the entire skyline and the rift corridor.',
      'Hostile Leviathans and alien raiders have been probing our airspace. Keep the flight deck clear and intercept any capital warships approaching the city.',
      'You can drop straight off the flight deck back into Manhattan or return to Avengers Tower anytime.'
    ]
  },
  fury_city: {
    name: 'Director Nick Fury',
    role: 'Downtown City Operations · Field Command',
    accent: '#ffbe4f',
    lines: [
      'This street-level operations hub tracks ground-level monster incursions, street gangs, and civilian evacuations.',
      'City Patrol units report increased activity near the downtown avenues. Neutralize hostile squads and keep collateral damage under control.',
      'When you\'re ready for the main offensive, head back to Avengers Tower or launch Mission 13 from the mission board.'
    ]
  }
}

let uiStyled = false
function injectUIStyles() {
  if (uiStyled || typeof document === 'undefined') return
  uiStyled = true
  const s = document.createElement('style')
  s.id = 'int-ui-style'
  s.textContent = `
#intPrompt{position:fixed;bottom:112px;left:50%;transform:translateX(-50%);z-index:45;background:#071525ee;border:1px solid #6fe4ffaa;border-radius:10px;padding:9px 16px;color:#eef8ff;font:700 13px/1.2 Type,"Segoe UI",sans-serif;letter-spacing:.08em;text-transform:uppercase;display:flex;align-items:center;gap:10px;box-shadow:0 8px 26px #0008;cursor:pointer;pointer-events:auto}
#intPrompt[hidden]{display:none}
#intPrompt kbd{background:#5be2ff;color:#051320;padding:3px 7px;border-radius:5px;font-weight:800}
#intDialog{position:fixed;inset:0;z-index:115;display:grid;place-items:end center;padding:0 16px 34px;background:rgba(2,7,14,.42);pointer-events:auto}
#intDialog[hidden]{display:none}
.int-dbox{width:min(740px,95vw);background:linear-gradient(155deg,#0c1c30f8,#060f1cf8);border:1px solid #75d8ff66;border-top:3px solid var(--dacc,#5ee4ff);border-radius:14px;padding:18px 22px;color:#eef7ff;font-family:Type,"Segoe UI",sans-serif;box-shadow:0 20px 60px #000b;display:grid;gap:10px}
.int-dhead{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.int-dhead strong{font-size:20px;letter-spacing:.04em;text-transform:uppercase;color:var(--dacc,#6be6ff)}
.int-dhead small{font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:#9cc8e6}
.int-dtext{margin:0;font-size:15px;line-height:1.5;color:#e6f2fc;min-height:46px}
.int-dfoot{display:flex;justify-content:space-between;align-items:center;gap:10px}
.int-dfoot span{font-size:11px;color:#8bb4d4}
.int-dfoot div{display:flex;gap:8px}
.int-dbtn{padding:8px 16px;border-radius:8px;border:1px solid #82d4ff55;background:#132b44;color:#eef7ff;font:700 12px/1 Type,sans-serif;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.int-dbtn.primary{background:linear-gradient(120deg,#52e0ff,#2698ff);color:#04121f;border-color:#b2f3ff}
#elevPanel{position:fixed;right:24px;top:50%;transform:translateY(-50%);z-index:60;width:250px;background:linear-gradient(155deg,#0a192cf5,#050e1af5);border:1px solid #6be4ff66;border-radius:12px;padding:14px;color:#eef7ff;font-family:Type,"Segoe UI",sans-serif;box-shadow:0 16px 48px #000a;display:grid;gap:8px;pointer-events:auto}
#elevPanel[hidden]{display:none}
#elevPanel h4{margin:0;font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#6ce6ff;display:flex;justify-content:space-between}
#elevPanel button{text-align:left;padding:8px 10px;border-radius:8px;border:1px solid #75caff38;background:#10253cd8;color:#e8f5ff;font:600 12px/1.2 Type,sans-serif;cursor:pointer;display:flex;justify-content:space-between;align-items:center}
#elevPanel button:hover{background:#19395b;border-color:#88ebff}
#elevPanel button.cur{border-color:#68f0ff;background:#164164;color:#fff}
`
  document.head.appendChild(s)
}

export function createInteractionUI({ onFloorSelect } = {}) {
  if (typeof document === 'undefined') {
    return {
      showPrompt: () => {},
      hidePrompt: () => {},
      openDialogue: () => {},
      closeDialogue: () => {},
      showElevator: () => {},
      hideElevator: () => {},
      get dialogueOpen() { return false },
      get elevatorOpen() { return false }
    }
  }
  injectUIStyles()

  const promptBtn = document.createElement('button')
  promptBtn.id = 'intPrompt'
  promptBtn.type = 'button'
  promptBtn.hidden = true
  document.body.appendChild(promptBtn)

  const dlg = document.createElement('div')
  dlg.id = 'intDialog'
  dlg.hidden = true
  dlg.innerHTML = `
    <div class="int-dbox">
      <div class="int-dhead"><strong id="intDName"></strong><small id="intDRole"></small></div>
      <p class="int-dtext" id="intDText"></p>
      <div class="int-dfoot">
        <span id="intDStep">1 / 3</span>
        <div>
          <button type="button" class="int-dbtn" id="intDClose">Close</button>
          <button type="button" class="int-dbtn primary" id="intDNext">Continue</button>
        </div>
      </div>
    </div>`
  document.body.appendChild(dlg)

  const elev = document.createElement('aside')
  elev.id = 'elevPanel'
  elev.hidden = true
  document.body.appendChild(elev)

  const dBox = dlg.querySelector('.int-dbox')
  const dName = dlg.querySelector('#intDName')
  const dRole = dlg.querySelector('#intDRole')
  const dText = dlg.querySelector('#intDText')
  const dStep = dlg.querySelector('#intDStep')
  const dNext = dlg.querySelector('#intDNext')
  const dClose = dlg.querySelector('#intDClose')

  let currentNpc = null
  let lineIdx = 0
  let promptAction = null

  promptBtn.onclick = e => {
    e.stopPropagation()
    promptAction?.()
  }

  function showPrompt(label, keyHint = 'E', action = null) {
    promptAction = action
    promptBtn.innerHTML = `<kbd>${keyHint}</kbd><span>${label}</span>`
    promptBtn.hidden = false
  }
  function hidePrompt() {
    promptBtn.hidden = true
    promptAction = null
  }

  function renderLine() {
    if (!currentNpc) return
    dName.textContent = currentNpc.name
    dRole.textContent = currentNpc.role
    dBox.style.setProperty('--dacc', currentNpc.accent || '#5ee4ff')
    dText.textContent = currentNpc.lines[lineIdx] || ''
    dStep.textContent = `${lineIdx + 1} / ${currentNpc.lines.length}`
    dNext.textContent = lineIdx < currentNpc.lines.length - 1 ? 'Continue' : 'Finish'
  }

  function openDialogue(dialogueKey) {
    const data = DIALOGUES[dialogueKey]
    if (!data) return
    currentNpc = data
    lineIdx = 0
    renderLine()
    dlg.hidden = false
    hidePrompt()
    if (document.pointerLockElement) document.exitPointerLock?.()
  }

  function nextLine() {
    if (!currentNpc) return
    if (lineIdx < currentNpc.lines.length - 1) {
      lineIdx++
      renderLine()
    } else {
      closeDialogue()
    }
  }

  function closeDialogue() {
    currentNpc = null
    dlg.hidden = true
  }

  dNext.onclick = e => { e.stopPropagation(); nextLine() }
  dClose.onclick = e => { e.stopPropagation(); closeDialogue() }

  function showElevator(floors, currentFloor, movingTo = -1) {
    elev.hidden = false
    const status = movingTo >= 0 ? `MOVING TO F${movingTo + 1}` : `FLOOR ${currentFloor + 1}`
    elev.innerHTML = `<h4><span>Avengers Lift</span><span>${status}</span></h4>`
    floors.forEach((f, idx) => {
      const b = document.createElement('button')
      b.type = 'button'
      if (idx === currentFloor) b.className = 'cur'
      b.innerHTML = `<span>${f.short} — ${f.name}</span><kbd>${idx + 1}</kbd>`
      b.onclick = e => { e.stopPropagation(); onFloorSelect?.(idx) }
      elev.appendChild(b)
    })
  }

  function hideElevator() {
    elev.hidden = true
  }

  return {
    showPrompt,
    hidePrompt,
    openDialogue,
    nextLine,
    closeDialogue,
    showElevator,
    hideElevator,
    get dialogueOpen() { return !dlg.hidden },
    get elevatorOpen() { return !elev.hidden }
  }
}
