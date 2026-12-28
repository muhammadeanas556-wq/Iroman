import {
  setSecurityHeaders,
  validateOrigin,
  enforcePostJson,
  rateLimit,
  logSecurityEvent,
  getClientIp,
  requireGameSession
} from './_security.js'

// Hardened Vercel Serverless Proxy for Gemini AI Tactical Battle Director
// - Reads GEMINI_API_KEY strictly from Vercel Environment Variables (never exposed to browser)
// - Enforces same-origin CORS, strict JSON schema allowlist (prevents prompt injection),
//   per-IP rate limiting, request size limits, upstream timeout, and output validation.

const VALID_ORDERS = new Set(['FOCUS_TITAN', 'FLANK_SURROUND', 'PROTECT_PLAYER', 'AGGRESSIVE_PUSH'])
const VALID_STRATEGIES = new Set(['COORDINATED_SIEGE', 'PINCER_FLANK', 'TITAN_RAMPAGE', 'SWARM_PRESSURE'])

const clampInt = (v, lo, hi, fallback = lo) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n))) : fallback
}
const clampNum = (v, lo, hi, fallback = lo) => {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fallback
}

export default async function handler(req, res) {
  setSecurityHeaders(res)
  if (!validateOrigin(req, res)) return
  if (!requireGameSession(req, res)) return
  if (!rateLimit(req, res, { bucket: 'gemini-director', limit: 10, windowMs: 60_000 })) return

  const raw = enforcePostJson(req, res, 1024)
  if (!raw) return

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) return res.status(503).json({ error: 'Director unavailable' })

  // Allowlist & clamp ONLY numeric gameplay telemetry fields (blocks prompt injection)
  const safeSnap = {
    stage: clampInt(raw.stage, 1, 20, 1),
    giantsAlive: clampInt(raw.giantsAlive, 0, 50, 0),
    enemiesAlive: clampInt(raw.enemiesAlive, 0, 200, 0),
    alliesActive: clampInt(raw.alliesActive, 0, 20, 0),
    playerHpPct: Number(clampNum(raw.playerHpPct, 0, 1, 1).toFixed(2)),
    timeSec: clampInt(raw.timeSec, 0, 14400, 0)
  }

  const ctrl = new AbortController()
  const timeout = setTimeout(() => ctrl.abort(), 4000)

  try {
    const prompt = `You are the AI Tactical Battle Director for an Avengers 3D city war game. Battlefield state: ${JSON.stringify(safeSnap)}. Return ONLY compact JSON with: squadOrder ("FOCUS_TITAN"|"FLANK_SURROUND"|"PROTECT_PLAYER"|"AGGRESSIVE_PUSH"), monsterStrategy ("COORDINATED_SIEGE"|"PINCER_FLANK"|"TITAN_RAMPAGE"|"SWARM_PRESSURE"), difficultyScale (number 0.85..1.30), callout (short 6-10 word radio callout).`

    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 120, responseMimeType: 'application/json' }
        }),
        signal: ctrl.signal
      }
    )

    if (!r.ok) {
      logSecurityEvent('gemini_upstream_error', { ip: getClientIp(req), status: r.status })
      return res.status(502).json({ error: 'Director fallback active' })
    }

    const data = await r.json()
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}'
    const parsed = JSON.parse(text)

    // Strictly validate and sanitize LLM output before returning to client
    const squadOrder = VALID_ORDERS.has(parsed?.squadOrder) ? parsed.squadOrder : 'AGGRESSIVE_PUSH'
    const monsterStrategy = VALID_STRATEGIES.has(parsed?.monsterStrategy) ? parsed.monsterStrategy : 'COORDINATED_SIEGE'
    const difficultyScale = Number(clampNum(parsed?.difficultyScale, 0.85, 1.3, 1.0).toFixed(2))
    const callout = typeof parsed?.callout === 'string'
      ? parsed.callout.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 88)
      : null

    return res.status(200).json({ squadOrder, monsterStrategy, difficultyScale, callout })
  } catch {
    return res.status(500).json({ error: 'Director fallback active' })
  } finally {
    clearTimeout(timeout)
  }
}
