// GTA Vice City-Style Real-Time Circular Minimap (PC & Mobile Landscape Responsive)
// Renders actual city avenues (104m grid), real land/water coastline, Stark Tower,
// player direction arrow, distinguishable Giant / Flying / Normal enemy markers,
// clamped boundary directional indicators for distant enemies, and live distance readout!

const { sin, cos, hypot, atan2, min, max, PI, floor, round } = Math

export function createMinimap({ ground, getEnemies } = {}) {
  if (typeof document === 'undefined') {
    return { update() {}, setVisible() {}, dispose() {} }
  }

  // Inject self-contained responsive CSS (PC bottom-left above meters; Mobile compact safe-area non-overlapping!)
  if (!document.getElementById('aegis-minimap-css')) {
    const st = document.createElement('style')
    st.id = 'aegis-minimap-css'
    st.textContent = `
      #aegisMinimap {
        position: fixed;
        left: max(22px, env(safe-area-inset-left, 0px));
        bottom: max(136px, calc(126px + env(safe-area-inset-bottom, 0px)));
        z-index: 26;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        pointer-events: none;
        user-select: none;
        -webkit-user-select: none;
        transition: opacity .22s ease;
      }
      #aegisMinimap[hidden] { display: none !important; }
      body[data-mode="pause"] #aegisMinimap,
      body[data-mode="home"] #aegisMinimap { display: none !important; }
      #aegisMinimap .mm-ring {
        position: relative;
        width: 152px;
        height: 152px;
        border-radius: 50%;
        padding: 3px;
        background: radial-gradient(circle at 30% 25%, rgba(126, 240, 255, .42), rgba(14, 24, 38, .92) 68%, rgba(255, 189, 82, .38));
        box-shadow: 0 0 0 2px rgba(126, 240, 255, .32), 0 8px 24px rgba(0, 0, 0, .62), inset 0 0 18px rgba(0, 0, 0, .75);
      }
      #aegisMinimap canvas {
        width: 100%;
        height: 100%;
        border-radius: 50%;
        display: block;
        background: #0a1826;
      }
      #aegisMinimap .mm-info {
        display: flex;
        align-items: center;
        gap: 7px;
        padding: 3px 10px;
        border-radius: 999px;
        background: rgba(6, 13, 24, .82);
        border: 1px solid rgba(137, 232, 255, .28);
        font: 700 10.5px/1.2 'Type', system-ui, -apple-system, sans-serif;
        letter-spacing: .09em;
        text-transform: uppercase;
        color: #e8f7ff;
        text-shadow: 0 1px 2px rgba(0,0,0,.8);
        white-space: nowrap;
      }
      #aegisMinimap .mm-info b { color: #ff5642; font-weight: 800; }
      #aegisMinimap .mm-info[data-kind="giant"] b { color: #ffbd52; }
      #aegisMinimap .mm-info[data-kind="clear"] b { color: #6ef2a8; }
      #aegisMinimap .mm-cnt { color: rgba(210, 236, 255, .72); font-weight: 600; font-size: 9.5px; }

      /* Mobile & narrow/touch landscape adaptation: compact & safely clear of virtual joystick + fire buttons */
      @media (max-width: 960px), (pointer: coarse) {
        #aegisMinimap {
          left: max(12px, env(safe-area-inset-left, 0px));
          top: max(54px, calc(48px + env(safe-area-inset-top, 0px)));
          bottom: auto;
          gap: 4px;
        }
        #aegisMinimap .mm-ring {
          width: 102px;
          height: 102px;
          padding: 2px;
        }
        #aegisMinimap .mm-info {
          padding: 2px 7px;
          font-size: 9px;
        }
        #aegisMinimap .mm-cnt { display: none; }
      }
      @media (max-height: 440px) and (pointer: coarse) {
        #aegisMinimap .mm-ring { width: 88px; height: 88px; }
      }
    `
    document.head.appendChild(st)
  }

  const wrap = document.createElement('div')
  wrap.id = 'aegisMinimap'
  wrap.hidden = true
  wrap.innerHTML = `<div class="mm-ring"><canvas width="180" height="180"></canvas></div><div class="mm-info" data-kind="clear"><b>CLEAR</b><span class="mm-cnt">0 HOSTILES</span></div>`
  document.body.appendChild(wrap)

  const cv = wrap.querySelector('canvas')
  const ctx = cv.getContext('2d')
  const infoEl = wrap.querySelector('.mm-info')
  const infoText = infoEl.querySelector('b')
  const cntText = infoEl.querySelector('.mm-cnt')

  const SIZE = 180
  const HALF = SIZE * 0.5
  const RAD = HALF - 6
  const WORLD_RANGE = 230 // meters visible from center to radar edge
  const SCALE = RAD / WORLD_RANGE
  const AVE_STEP = 104 // real city avenue spacing from city.js!

  let acc = 0
  let lastInfo = ''
  let lastCnt = ''
  let lastKind = 'clear'

  function setVisible(on) {
    wrap.hidden = !on
  }

  function update(dt, px, pz, yaw) {
    if (wrap.hidden || !ctx) return
    acc += dt
    if (acc < 0.05) return // Smooth 20 Hz updates (<0.15ms cost)
    acc = 0

    // Heading-up rotation: camera forward is (-sin(yaw), -cos(yaw)) in Three.js world space.
    // Transform world delta (dx, dz) into screen radar coords where UP = -Y on canvas:
    //   forward component = -dx*sin(yaw) - dz*cos(yaw)
    //   right   component =  dx*cos(yaw) - dz*sin(yaw)
    const sy = sin(yaw), cy = cos(yaw)

    ctx.clearRect(0, 0, SIZE, SIZE)
    ctx.save()
    ctx.beginPath()
    ctx.arc(HALF, HALF, RAD, 0, PI * 2)
    ctx.clip()

    // 1. Dark oceanic background (classic GTA Vice City sea-blue radar base)
    ctx.fillStyle = '#0a1f33'
    ctx.fillRect(0, 0, SIZE, SIZE)

    // 2. Sample real terrain land vs water & city blocks in rotated radar space
    const stepM = 36
    const cells = 7
    ctx.fillStyle = '#1b2b3a'
    for (let ix = -cells; ix <= cells; ix++) {
      for (let iz = -cells; iz <= cells; iz++) {
        const wx = floor(px / stepM + ix) * stepM + stepM * 0.5
        const wz = floor(pz / stepM + iz) * stepM + stepM * 0.5
        const isWater = ground ? (ground(wx, wz) <= -4.8) : false
        if (isWater) continue
        const dx = wx - px, dz = wz - pz
        const rx = (dx * cy - dz * sy) * SCALE
        const ry = (dx * sy + dz * cy) * SCALE
        if (rx * rx + ry * ry > (RAD + 24) * (RAD + 24)) continue
        const s = stepM * SCALE + 1.5
        ctx.fillRect(HALF + rx - s * 0.5, HALF + ry - s * 0.5, s, s)
      }
    }

    // 3. Draw actual city street grid (avenues on multiples of 104m from city.js!)
    ctx.strokeStyle = 'rgba(130, 178, 214, 0.36)'
    ctx.lineWidth = 2.2
    const minAx = floor((px - WORLD_RANGE - AVE_STEP) / AVE_STEP) * AVE_STEP
    const maxAx = px + WORLD_RANGE + AVE_STEP
    const minAz = floor((pz - WORLD_RANGE - AVE_STEP) / AVE_STEP) * AVE_STEP
    const maxAz = pz + WORLD_RANGE + AVE_STEP

    ctx.beginPath()
    // Vertical avenues (constant X = ax)
    for (let ax = minAx; ax <= maxAx; ax += AVE_STEP) {
      const dx0 = ax - px, dz0 = minAz - pz
      const dx1 = ax - px, dz1 = maxAz - pz
      ctx.moveTo(HALF + (dx0 * cy - dz0 * sy) * SCALE, HALF + (dx0 * sy + dz0 * cy) * SCALE)
      ctx.lineTo(HALF + (dx1 * cy - dz1 * sy) * SCALE, HALF + (dx1 * sy + dz1 * cy) * SCALE)
    }
    // Horizontal cross-streets (constant Z = az)
    for (let az = minAz; az <= maxAz; az += AVE_STEP) {
      const dx0 = minAx - px, dz0 = az - pz
      const dx1 = maxAx - px, dz1 = az - pz
      ctx.moveTo(HALF + (dx0 * cy - dz0 * sy) * SCALE, HALF + (dx0 * sy + dz0 * cy) * SCALE)
      ctx.lineTo(HALF + (dx1 * cy - dz1 * sy) * SCALE, HALF + (dx1 * sy + dz1 * cy) * SCALE)
    }
    ctx.stroke()

    // 4. Stark Tower landmark at (0, 0)
    const tdx = -px, tdz = -pz
    const trx = (tdx * cy - tdz * sy) * SCALE
    const try_ = (tdx * sy + tdz * cy) * SCALE
    if (trx * trx + try_ * try_ < RAD * RAD) {
      ctx.fillStyle = '#5eeeff'
      ctx.beginPath()
      ctx.arc(HALF + trx, HALF + try_, 3.5, 0, PI * 2)
      ctx.fill()
    }

    // Subtle range rings
    ctx.strokeStyle = 'rgba(137, 232, 255, 0.14)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(HALF, HALF, RAD * 0.5, 0, PI * 2)
    ctx.stroke()

    // 5. Real-time Enemy Markers (Normal / Giant / Flying + Boundary Directional Pointers!)
    const enemies = getEnemies ? getEnemies() : []
    let nearestDist = Infinity
    let nearestKind = 'enemy'
    let count = 0

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i]
      if (!e || !e.pos) continue
      count++
      const dx = e.pos.x - px
      const dz = e.pos.z - pz
      const worldDist = hypot(dx, dz)
      if (worldDist < nearestDist) {
        nearestDist = worldDist
        nearestKind = e.giant ? 'giant' : e.flying ? 'flying' : 'enemy'
      }

      let rx = (dx * cy - dz * sy) * SCALE
      let ry = (dx * sy + dz * cy) * SCALE
      const rLen = hypot(rx, ry)
      const clamped = rLen > RAD - 6
      if (clamped && rLen > 0.001) {
        const k = (RAD - 6) / rLen
        rx *= k
        ry *= k
      }

      const sx = HALF + rx
      const sy2 = HALF + ry

      if (clamped) {
        // Directional boundary indicator wedge pointing toward distant enemy!
        const ang = atan2(ry, rx)
        ctx.save()
        ctx.translate(sx, sy2)
        ctx.rotate(ang)
        ctx.fillStyle = e.giant ? '#ffbd52' : e.flying ? '#ff8a38' : '#ff3a3a'
        ctx.beginPath()
        ctx.moveTo(5, 0)
        ctx.lineTo(-4, -3.5)
        ctx.lineTo(-4, 3.5)
        ctx.closePath()
        ctx.fill()
        ctx.restore()
      } else if (e.giant) {
        // Giant / Boss Enemy: bright gold-red pulsing diamond
        ctx.save()
        ctx.translate(sx, sy2)
        ctx.fillStyle = 'rgba(255, 70, 42, 0.35)'
        ctx.beginPath()
        ctx.arc(0, 0, 8.5, 0, PI * 2)
        ctx.fill()
        ctx.rotate(PI * 0.25)
        ctx.fillStyle = '#ff3828'
        ctx.strokeStyle = '#ffdf78'
        ctx.lineWidth = 1.6
        ctx.fillRect(-4.5, -4.5, 9, 9)
        ctx.strokeRect(-4.5, -4.5, 9, 9)
        ctx.restore()
      } else if (e.flying) {
        // Flying Enemy: bright orange-red upward chevron/triangle
        ctx.fillStyle = '#ff7e28'
        ctx.strokeStyle = '#fff3d6'
        ctx.lineWidth = 1.2
        ctx.beginPath()
        ctx.moveTo(sx, sy2 - 5)
        ctx.lineTo(sx + 4.5, sy2 + 4)
        ctx.lineTo(sx - 4.5, sy2 + 4)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
      } else {
        // Standard Enemy: classic Vice City crimson blip
        ctx.fillStyle = '#ff2e2e'
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 1.1
        ctx.beginPath()
        ctx.arc(sx, sy2, 3.6, 0, PI * 2)
        ctx.fill()
        ctx.stroke()
      }
    }

    // 6. Centered Player Arrow (pointing straight ahead!)
    ctx.fillStyle = '#ffffff'
    ctx.strokeStyle = '#082032'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(HALF, HALF - 8)
    ctx.lineTo(HALF + 5.8, HALF + 6.5)
    ctx.lineTo(HALF, HALF + 3)
    ctx.lineTo(HALF - 5.8, HALF + 6.5)
    ctx.closePath()
    ctx.fill()
    ctx.stroke()

    ctx.restore()

    // 7. Rotating North ('N') Indicator on the circular bezel (classic GTA Vice City!)
    // World North is -Z (dx=0, dz=-1) -> radar (rx = sy, ry = -cy)
    const nAng = atan2(-cy, sy)
    const nx = HALF + cos(nAng) * (RAD - 1)
    const ny = HALF + sin(nAng) * (RAD - 1)
    ctx.fillStyle = '#081420'
    ctx.strokeStyle = '#89e8ff'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(nx, ny, 8.5, 0, PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#89e8ff'
    ctx.font = 'bold 10px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('N', nx, ny + 0.5)

    // 8. Update live nearest-enemy distance readout (only mutate DOM when text changes)
    const nextKind = count === 0 ? 'clear' : nearestKind
    const nextInfo = count === 0
      ? 'CLEAR'
      : `${nearestKind === 'giant' ? 'GIANT' : nearestKind === 'flying' ? 'FLYING' : 'ENEMY'} · ${round(nearestDist)} M`
    const nextCnt = `${count} ${count === 1 ? 'HOSTILE' : 'HOSTILES'}`
    if (nextKind !== lastKind) { infoEl.dataset.kind = nextKind; lastKind = nextKind }
    if (nextInfo !== lastInfo) { infoText.textContent = nextInfo; lastInfo = nextInfo }
    if (nextCnt !== lastCnt) { cntText.textContent = nextCnt; lastCnt = nextCnt }
  }

  function dispose() {
    wrap.remove()
  }

  return { update, setVisible, dispose }
}
