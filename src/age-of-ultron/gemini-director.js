// Intelligent Gemini AI Tactical Battle Director (Zero-Lag, Low-Frequency, Cached, Secure)
// Coordinates:
//  - Giant Monster strategies & attack aggression
//  - AI Avengers squad teamwork orders (FOCUS_TITAN, FLANK_SURROUND, PROTECT_PLAYER, AGGRESSIVE_PUSH)
//  - Dynamic difficulty & power balancing (0.85..1.35)
//  - Dynamic battlefield radio callouts
// Never sends per-frame requests (12s cooldown + async non-blocking + instant deterministic local fallback).

export function createGeminiDirector({ onCallout } = {}) {
  let timer = 4.0 // First tactical assessment 4s into battle, then every 12s
  let inflight = false
  let lastDecision = {
    squadOrder: 'FOCUS_TITAN',
    monsterStrategy: 'COORDINATED_SIEGE',
    difficultyScale: 1.0,
    focusTitan: true,
    callout: null,
    source: 'local'
  }

  function localTacticalBrain(snap) {
    const { giantsAlive, enemiesAlive, playerHpPct, stage } = snap
    let squadOrder = 'AGGRESSIVE_PUSH'
    let monsterStrategy = 'COORDINATED_SIEGE'
    let difficultyScale = 1.0
    let callout = null

    if (playerHpPct < 0.42) {
      squadOrder = 'PROTECT_PLAYER'
      difficultyScale = 0.88
      callout = 'AVENGERS TACTICAL: Squad converging to cover you!'
    } else if (giantsAlive >= 4) {
      squadOrder = 'FOCUS_TITAN'
      monsterStrategy = 'TITAN_RAMPAGE'
      difficultyScale = 1.08 + stage * 0.04
      callout = `AVENGERS TACTICAL: ${giantsAlive} Giant Titans active — focus fire on the Colossus!`
    } else if (enemiesAlive > 12) {
      squadOrder = 'FLANK_SURROUND'
      monsterStrategy = 'PINCER_FLANK'
      difficultyScale = 1.05
      callout = 'AVENGERS TACTICAL: Flanking enemy perimeter across Manhattan!'
    } else {
      squadOrder = 'AGGRESSIVE_PUSH'
      monsterStrategy = 'SWARM_PRESSURE'
      difficultyScale = Math.min(1.25, 1.0 + stage * 0.06)
    }

    return {
      squadOrder,
      monsterStrategy,
      difficultyScale,
      focusTitan: giantsAlive > 0,
      callout,
      source: 'local'
    }
  }

  async function requestGeminiDecision(snap) {
    if (inflight) return
    inflight = true
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
    const killer = ctrl ? setTimeout(() => ctrl.abort(), 2800) : null

    try {
      // 1. Prefer secure Vercel server-side proxy (/api/gemini-director using process.env.GEMINI_API_KEY)
      let data = null
      const res = await fetch('/api/gemini-director', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(snap),
        signal: ctrl?.signal
      }).catch(() => null)

      if (res && res.ok) {
        data = await res.json().catch(() => null)
      } else {
        // 2. Optional runtime user-supplied key in localStorage/window (never hardcoded in source!)
        const runtimeKey = (typeof window !== 'undefined' && (window.__GEMINI_API_KEY || localStorage?.getItem('aegis_gemini_key'))) || null
        if (runtimeKey) {
          const prompt = `You are the AI Battle Director for an Avengers 3D action game. Snapshot: ${JSON.stringify(snap)}. Return ONLY valid JSON with keys: squadOrder (FOCUS_TITAN|FLANK_SURROUND|PROTECT_PLAYER|AGGRESSIVE_PUSH), monsterStrategy (COORDINATED_SIEGE|PINCER_FLANK|TITAN_RAMPAGE|SWARM_PRESSURE), difficultyScale (0.85..1.30), callout (short 6-10 word tactical radio update).`
          const gRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(runtimeKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.4, maxOutputTokens: 120, responseMimeType: 'application/json' }
            }),
            signal: ctrl?.signal
          }).catch(() => null)
          if (gRes && gRes.ok) {
            const j = await gRes.json().catch(() => null)
            const txt = j?.candidates?.[0]?.content?.parts?.[0]?.text
            if (txt) data = JSON.parse(txt)
          }
        }
      }

      if (data && data.squadOrder && data.monsterStrategy) {
        lastDecision = {
          squadOrder: data.squadOrder,
          monsterStrategy: data.monsterStrategy,
          difficultyScale: Math.max(0.85, Math.min(1.35, Number(data.difficultyScale) || 1.0)),
          focusTitan: data.squadOrder === 'FOCUS_TITAN' || snap.giantsAlive > 0,
          callout: typeof data.callout === 'string' ? data.callout.slice(0, 88) : null,
          source: 'gemini'
        }
      } else {
        lastDecision = localTacticalBrain(snap)
      }
      if (lastDecision.callout) onCallout?.(lastDecision.callout)
    } catch {
      lastDecision = localTacticalBrain(snap)
    } finally {
      if (killer) clearTimeout(killer)
      inflight = false
    }
  }

  function update(dt, w, stage = 1) {
    timer -= dt
    if (timer > 0) return lastDecision
    timer = 12.0 // Low-frequency tactical cycle: max 1 request every 12 seconds!
    const enemies = (w.units || []).filter(u => u.alive && u.team !== 'ally')
    const giantsAlive = enemies.filter(u => u.giant).length
    const snap = {
      stage,
      giantsAlive,
      enemiesAlive: enemies.length,
      alliesActive: (w.allyUnits || []).length,
      playerHpPct: 1.0,
      timeSec: Math.round(w.time || 0)
    }
    // Apply instant local decision immediately while async Gemini check refreshes in background
    lastDecision = localTacticalBrain(snap)
    if (typeof fetch === 'function') requestGeminiDecision(snap)
    return lastDecision
  }

  return {
    update,
    get directive() { return lastDecision }
  }
}
