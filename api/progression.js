import crypto from 'node:crypto'
import {
  setSecurityHeaders,
  validateOrigin,
  enforcePostJson,
  rateLimit,
  logSecurityEvent,
  getClientIp,
  signPayload,
  verifyPayload,
  requireGameSession
} from './_security.js'

// Authoritative Mission Registry order (must match src/missions37.js)
export const MISSION_ORDER = Object.freeze([
  'escape',
  'arsenal',
  'factories',
  'compound',
  'fortress',
  'arctic',
  'destroyer',
  'defense',
  'rescue',
  'island',
  'tether',
  'showdown',
  'age_of_ultron',
  'war_of_destruction'
])

const MISSION_SET = new Set(MISSION_ORDER)
const ALLOWED_CHEAT_CODES = new Set(['mrnobody12'])

function getSigningSecret() {
  // Set AEGIS_SIGNING_SECRET in Vercel Environment Variables (32+ random bytes).
  return process.env.AEGIS_SIGNING_SECRET || ''
}

function defaultState() {
  return { unlocked: 1, completed: [], cheatUnlocked: false }
}

function sanitizeState(raw) {
  const completed = []
  if (Array.isArray(raw?.completed)) {
    for (const id of raw.completed) {
      if (typeof id === 'string' && MISSION_SET.has(id) && !completed.includes(id)) {
        completed.push(id)
      }
    }
  }
  let unlocked = 1
  for (let i = 0; i < MISSION_ORDER.length; i++) {
    if (completed.includes(MISSION_ORDER[i])) {
      unlocked = Math.max(unlocked, Math.min(MISSION_ORDER.length, i + 2))
    }
  }
  const cheatUnlocked = Boolean(raw?.cheatUnlocked)
  if (cheatUnlocked) unlocked = MISSION_ORDER.length
  return { unlocked, completed, cheatUnlocked }
}

function isUnlockedInState(state, missionId) {
  const idx = MISSION_ORDER.indexOf(missionId)
  if (idx < 0) return false
  if (state.cheatUnlocked) return true
  if (idx === 0) return true
  return idx < state.unlocked || state.completed.includes(MISSION_ORDER[idx - 1])
}

export default async function handler(req, res) {
  setSecurityHeaders(res)
  if (!validateOrigin(req, res)) return
  if (!requireGameSession(req, res)) return
  const body = enforcePostJson(req, res, 2048)
  if (!body) return

  const action = typeof body.action === 'string' ? body.action.trim() : ''
  const secret = getSigningSecret()
  const ip = getClientIp(req)

  if (action === 'cheat') {
    if (!rateLimit(req, res, { bucket: 'cheat', limit: 10, windowMs: 5 * 60_000 })) return

    const rawCode = typeof body.code === 'string' ? body.code.trim() : ''
    // Reject malformed, overly long, or script-like inputs immediately
    if (!rawCode || rawCode.length > 32 || !/^[a-z0-9_-]+$/i.test(rawCode)) {
      logSecurityEvent('malformed_cheat_input', { ip, len: rawCode.length })
      return res.status(400).json({ ok: false, error: 'Invalid cheat code format' })
    }

    const normalized = rawCode.toLowerCase()
    if (!ALLOWED_CHEAT_CODES.has(normalized)) {
      logSecurityEvent('invalid_cheat_attempt', { ip })
      return res.status(403).json({ ok: false, error: 'Invalid cheat code' })
    }

    const prev = secret && body.token ? verifyPayload(body.token, secret) : null
    const base = sanitizeState(prev || defaultState())
    const nextState = {
      unlocked: MISSION_ORDER.length,
      completed: base.completed,
      cheatUnlocked: true,
      iat: Date.now(),
      nonce: crypto.randomBytes(8).toString('hex')
    }
    const token = secret ? signPayload(nextState, secret) : null
    return res.status(200).json({ ok: true, state: sanitizeState(nextState), token, signed: Boolean(token) })
  }

  if (action === 'complete') {
    if (!rateLimit(req, res, { bucket: 'complete', limit: 20, windowMs: 60_000 })) return

    const missionId = typeof body.missionId === 'string' ? body.missionId.trim() : ''
    if (!MISSION_SET.has(missionId)) {
      logSecurityEvent('invalid_mission_id', { ip, missionId: missionId.slice(0, 40) })
      return res.status(400).json({ ok: false, error: 'Unknown mission ID' })
    }

    // Validate gameplay telemetry sanity bounds (rejects impossible forged values)
    const durationSec = Number(body.durationSec)
    const kills = Number(body.kills ?? 0)
    const damageTaken = Number(body.damageTaken ?? 0)
    const playerHp = Number(body.playerHp ?? 100)
    if (
      !Number.isFinite(durationSec) || durationSec < 5 || durationSec > 14400 ||
      !Number.isFinite(kills) || kills < 0 || kills > 5000 ||
      !Number.isFinite(damageTaken) || damageTaken < 0 || damageTaken > 100000 ||
      !Number.isFinite(playerHp) || playerHp < 0 || playerHp > 100
    ) {
      logSecurityEvent('suspicious_completion_stats', { ip, missionId, durationSec, kills, playerHp })
      return res.status(400).json({ ok: false, error: 'Invalid mission completion telemetry' })
    }

    const verified = secret && body.token ? verifyPayload(body.token, secret) : null
    if (secret && body.token && !verified) {
      logSecurityEvent('tampered_progression_token', { ip, missionId })
      return res.status(403).json({ ok: false, error: 'Invalid progression signature' })
    }

    const state = sanitizeState(verified || defaultState())
    if (!isUnlockedInState(state, missionId)) {
      logSecurityEvent('unauthorized_mission_complete', { ip, missionId, unlocked: state.unlocked })
      return res.status(403).json({ ok: false, error: 'Mission is locked' })
    }

    const idx = MISSION_ORDER.indexOf(missionId)
    if (!state.completed.includes(missionId)) state.completed.push(missionId)
    state.unlocked = Math.max(state.unlocked, Math.min(MISSION_ORDER.length, idx + 2))

    const payload = {
      ...state,
      iat: Date.now(),
      nonce: crypto.randomBytes(8).toString('hex')
    }
    const token = secret ? signPayload(payload, secret) : null
    return res.status(200).json({ ok: true, state, token, signed: Boolean(token) })
  }

  if (action === 'verify') {
    if (!rateLimit(req, res, { bucket: 'verify', limit: 30, windowMs: 60_000 })) return
    if (!secret) return res.status(200).json({ ok: true, signed: false, state: null })
    const verified = verifyPayload(body.token, secret)
    if (!verified) {
      logSecurityEvent('invalid_token_verify', { ip })
      return res.status(403).json({ ok: false, error: 'Invalid progression signature' })
    }
    return res.status(200).json({ ok: true, signed: true, state: sanitizeState(verified) })
  }

  logSecurityEvent('unknown_progression_action', { ip, action: action.slice(0, 32) })
  return res.status(400).json({ ok: false, error: 'Unsupported action' })
}
