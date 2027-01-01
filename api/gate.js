import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  setSecurityHeaders,
  validateOrigin,
  enforcePostJson,
  verifySessionRequest,
  verifyPayload,
  getSessionSecret,
  logSecurityEvent,
  getClientIp
} from './_security.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const GAME_HTML_PATH = join(HERE, '_game.html')
const GATE_HTML_PATH = join(HERE, '_gate.html')
const CHUNK_SIZE = 2000 * 1024 // ~1.95 MiB per chunk (fast first chunk, safely under Vercel 4.5 MB limit even after JSON escaping)

let cachedGate = null
let cachedGame = null
let cachedGameChunks = null

async function loadHtml(filePath, isGame) {
  if (isGame && cachedGame) return cachedGame
  if (!isGame && cachedGate) return cachedGate
  const data = await readFile(filePath, 'utf8')
  if (isGame) {
    cachedGame = data
    cachedGameChunks = null
  } else {
    cachedGate = data
  }
  return data
}

function getGameChunks(gameHtml) {
  if (cachedGameChunks) return cachedGameChunks
  const totalParts = Math.max(1, Math.ceil(gameHtml.length / CHUNK_SIZE))
  const parts = new Array(totalParts)
  for (let i = 0; i < totalParts; i++) {
    const start = i * CHUNK_SIZE
    parts[i] = gameHtml.slice(start, start + CHUNK_SIZE)
  }
  cachedGameChunks = parts
  return parts
}

export default async function handler(req, res) {
  setSecurityHeaders(res)
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0')
  res.setHeader('Pragma', 'no-cache')

  // POST /api/gate: deliver game HTML chunks ONLY when BOTH the HttpOnly session cookie
  // AND a fresh short-lived (30s) per-verification grant token are valid.
  if (req.method === 'POST') {
    if (!validateOrigin(req, res)) return
    const session = verifySessionRequest(req)
    const body = enforcePostJson(req, res, 2048)
    if (!body) return
    const grantToken = typeof body.grant === 'string' ? body.grant : ''
    const grant = verifyPayload(grantToken, getSessionSecret())
    const grantValid = !!(
      grant &&
      grant.sub === 'aegis-authorized' &&
      typeof grant.exp === 'number' &&
      Date.now() < grant.exp
    )
    if (!session || !grantValid) {
      const reason = !session ? 'missing_or_invalid_session_cookie' : 'missing_or_expired_grant'
      logSecurityEvent('unauthorized_gate_post', {
        ip: getClientIp(req),
        reason,
        hasCookieHeader: !!req.headers?.cookie,
        hasGrant: !!grantToken
      })
      return res.status(401).json({
        error: !session
          ? 'Unauthorized: Session cookie missing or expired (check cookies / HTTPS)'
          : 'Unauthorized: Verification grant expired. Please try again.'
      })
    }
    try {
      const gameHtml = await loadHtml(GAME_HTML_PATH, true)
      if (Number.isInteger(body.part) && body.part >= 0) {
        const chunks = getGameChunks(gameHtml)
        const totalParts = chunks.length
        if (body.part >= totalParts) {
          return res.status(400).json({ error: 'Invalid part index' })
        }
        const chunk = chunks[body.part]
        if (body.raw === true) {
          res.statusCode = 200
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.setHeader('X-Gate-Part', String(body.part))
          res.setHeader('X-Gate-Total-Parts', String(totalParts))
          res.end(chunk)
          return
        }
        return res.status(200).json({ ok: true, part: body.part, totalParts, chunk })
      }
      res.statusCode = 200
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(gameHtml)
    } catch (e) {
      logSecurityEvent('gate_bundle_error', { message: e?.code || e?.name || 'read_error' })
      res.status(503).json({ error: 'Game bundle unavailable. Run npm run build.' })
    }
    return
  }

  if (!['GET', 'HEAD'].includes(req.method || 'GET')) {
    res.status(405).end('Method Not Allowed')
    return
  }

  // EVERY GET page load (initial load, F5 refresh, new tab, browser reopen, direct route)
  // ALWAYS serves ONLY the JARVIS OTP screen — never the game bundle!
  try {
    const gateHtml = await loadHtml(GATE_HTML_PATH, false)
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(req.method === 'HEAD' ? undefined : gateHtml)
  } catch {
    res.status(503).end('OTP Gate unavailable. Run npm run build.')
  }
}
