// Client-side Anti-Cheat, Input Validation & Progression Integrity Helpers
// NOTE: Client-side checks raise the bar against casual tampering (e.g. DevTools localStorage edits),
// while authoritative validation & HMAC-SHA256 signing live in /api/progression on Vercel.

export const ALLOWED_CHEAT_CODES = Object.freeze(['mrnobody12'])
const CHEAT_SET = new Set(ALLOWED_CHEAT_CODES)
const SEAL_PEPPER = 'aegis-m37-v2-integrity-9f3c'

const securityEvents = []
const MAX_EVENTS = 60

// Rate limiting state for invalid cheat attempts (non-punitive temporary cooldown)
let failedAttempts = []
let cooldownUntil = 0

export function recordSecurityEvent(type, detail = {}) {
  const entry = { ts: Date.now(), type, ...detail }
  securityEvents.push(entry)
  if (securityEvents.length > MAX_EVENTS) securityEvents.shift()
}

export function getSecurityEvents() {
  return securityEvents.slice()
}

function fnv1a(str) {
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i)
    h1 ^= c
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= (c + i) & 0xff
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'))
}

function canonicalBest(best, validIds) {
  const out = Object.create(null)
  if (!best || typeof best !== 'object') return {}
  const keys = Object.keys(best).sort()
  for (const k of keys) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue
    if (validIds && !validIds.has(k)) continue
    const rec = best[k]
    if (!rec || typeof rec !== 'object') continue
    const time = Number(rec.time)
    const side = Number(rec.side)
    if (!Number.isFinite(time) || time < 0 || time > 86400) continue
    out[k] = { time: Math.round(time * 100) / 100, side: Number.isFinite(side) ? Math.max(0, Math.min(20, Math.round(side))) : 0 }
  }
  return { ...out }
}

export function computeProgressSeal(data) {
  const payload = JSON.stringify({
    u: data.unlocked | 0,
    c: Array.isArray(data.completed) ? data.completed : [],
    x: Boolean(data.cheatUnlocked),
    b: data.best || {}
  })
  return fnv1a(`${SEAL_PEPPER}|${payload}`)
}

export function sanitizeAndVerifySavedProgress(raw, missionOrder) {
  const validIds = new Set(missionOrder)
  const fresh = () => ({ unlocked: 1, completed: [], cheatUnlocked: false, best: {}, token: null })
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fresh()

  // Extract and sanitize candidate fields
  const best = canonicalBest(raw.best, validIds)
  const completed = []
  if (Array.isArray(raw.completed)) {
    for (const id of raw.completed) {
      if (typeof id === 'string' && validIds.has(id) && !completed.includes(id)) {
        completed.push(id)
      }
    }
  }
  for (const id of Object.keys(best)) {
    if (validIds.has(id) && !completed.includes(id)) completed.push(id)
  }

  // Enforce sequential integrity for non-cheat saves: cannot skip ahead of completed missions
  let sequentialUnlocked = 1
  for (let i = 0; i < missionOrder.length; i++) {
    if (completed.includes(missionOrder[i])) {
      sequentialUnlocked = Math.max(sequentialUnlocked, Math.min(missionOrder.length, i + 2))
    } else {
      break
    }
  }

  const cheatUnlocked = Boolean(raw.cheatUnlocked)
  const rawUnlocked = Number.isFinite(raw.unlocked) ? Math.max(1, Math.min(missionOrder.length, raw.unlocked | 0)) : 1

  // Version 2 sealed save verification
  if (raw.v === 2) {
    const candidate = { unlocked: rawUnlocked, completed, cheatUnlocked, best }
    const expectedSeal = computeProgressSeal(candidate)
    if (typeof raw.seal !== 'string' || raw.seal !== expectedSeal) {
      recordSecurityEvent('tampered_local_progress', { reason: 'seal_mismatch' })
      return fresh()
    }
    if (!cheatUnlocked && rawUnlocked > sequentialUnlocked) {
      recordSecurityEvent('tampered_local_progress', { reason: 'non_sequential_unlock' })
      return fresh()
    }
    return {
      unlocked: cheatUnlocked ? missionOrder.length : sequentialUnlocked,
      completed,
      cheatUnlocked,
      best,
      token: typeof raw.token === 'string' && raw.token.length <= 4096 ? raw.token : null
    }
  }

  // Legacy pre-v2 save migration: accept ONLY strictly consistent sequential non-cheat progress
  // Reject forged legacy saves (e.g. unlocked: 14 with 0 completed missions or forged cheatUnlocked: true)
  if (cheatUnlocked || rawUnlocked > sequentialUnlocked) {
    recordSecurityEvent('tampered_local_progress', { reason: 'forged_unsealed_save' })
    return fresh()
  }
  return {
    unlocked: sequentialUnlocked,
    completed,
    cheatUnlocked: false,
    best,
    token: null
  }
}

export function serializeSealedProgress(progress, missionOrder) {
  const validIds = new Set(missionOrder)
  const best = canonicalBest(progress.best, validIds)
  const completed = (Array.isArray(progress.completed) ? progress.completed : []).filter(id => validIds.has(id))
  const cheatUnlocked = Boolean(progress.cheatUnlocked)
  const unlocked = Math.max(1, Math.min(missionOrder.length, progress.unlocked | 0))
  const core = { unlocked, completed, cheatUnlocked, best }
  return {
    v: 2,
    ...core,
    seal: computeProgressSeal(core),
    ...(progress.token ? { token: progress.token } : {})
  }
}

export function getCheatCooldownSec() {
  const rem = cooldownUntil - Date.now()
  return rem > 0 ? Math.ceil(rem / 1000) : 0
}

export function validateCheatAttempt(raw) {
  const now = Date.now()
  if (now < cooldownUntil) {
    return { ok: false, reason: 'cooldown', waitSec: Math.ceil((cooldownUntil - now) / 1000) }
  }
  if (typeof raw !== 'string') {
    recordSecurityEvent('invalid_cheat_type')
    return { ok: false, reason: 'invalid' }
  }
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 32 || !/^[a-z0-9_-]+$/i.test(trimmed)) {
    recordSecurityEvent('malformed_cheat_input', { len: trimmed.length })
    registerFailedCheat(now)
    return { ok: false, reason: 'malformed' }
  }
  const normalized = trimmed.toLowerCase()
  if (!CHEAT_SET.has(normalized)) {
    recordSecurityEvent('invalid_cheat_attempt')
    registerFailedCheat(now)
    return { ok: false, reason: 'invalid' }
  }
  // Valid cheat code clears failure window
  failedAttempts = []
  cooldownUntil = 0
  return { ok: true, code: normalized }
}

function registerFailedCheat(now) {
  failedAttempts = failedAttempts.filter(t => now - t < 60_000)
  failedAttempts.push(now)
  if (failedAttempts.length >= 5) {
    cooldownUntil = now + 15_000
    failedAttempts = []
    recordSecurityEvent('cheat_cooldown_triggered')
  }
}

export function resetCheatCooldownForTest() {
  failedAttempts = []
  cooldownUntil = 0
}

function canUseBackendApi() {
  const proto = globalThis.location?.protocol
  const online = globalThis.navigator ? globalThis.navigator.onLine !== false : true
  return online && typeof fetch === 'function' && (proto === 'http:' || proto === 'https:')
}

export async function syncCheatWithBackend(code, token) {
  if (!canUseBackendApi()) return null
  try {
    const res = await fetch('/api/progression', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'cheat', code, token: token || undefined })
    })
    if (!res.ok) return null
    return await res.json().catch(() => null)
  } catch {
    return null
  }
}

export async function syncCompletionWithBackend({ missionId, durationSec, kills, damageTaken, playerHp = 100, token }) {
  if (!canUseBackendApi()) return null
  try {
    const res = await fetch('/api/progression', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'complete',
        missionId,
        durationSec: Math.round(Number(durationSec) || 0),
        kills: Math.max(0, Math.round(Number(kills) || 0)),
        damageTaken: Math.max(0, Math.round(Number(damageTaken) || 0)),
        playerHp: Math.max(0, Math.min(100, Math.round(Number(playerHp) || 100))),
        token: token || undefined
      })
    })
    if (!res.ok) return null
    return await res.json().catch(() => null)
  } catch {
    return null
  }
}
