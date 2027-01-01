import crypto from 'node:crypto'

// Shared security utilities for Vercel Serverless Functions.
// Prefixed with "_" so Vercel does not expose this module as a public HTTP endpoint.

const buckets = new Map()
const otpFailures = new Map()
const MAX_BUCKETS = 2000

const DEFAULT_OTP_SHA256 = '222ceffd47da43bb4ee1b638366f283db80a33e54a9192e1c405f821dcfd2385'
const FALLBACK_SESSION_SECRET = crypto
  .createHash('sha256')
  .update(`aegis-stark-session:${DEFAULT_OTP_SHA256}:${process.env.VERCEL_PROJECT_ID || 'local'}`)
  .digest('hex')

export const SESSION_COOKIE_NAME = 'aegis_session'
export const DEFAULT_SESSION_TTL_SEC = 8 * 60 * 60 // 8 hours

export function getSessionTtlSec() {
  const raw = Number(process.env.AEGIS_SESSION_TTL_SEC || 0)
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_SESSION_TTL_SEC
}

export function getSessionSecret() {
  return process.env.AEGIS_SESSION_SECRET || process.env.AEGIS_SIGNING_SECRET || FALLBACK_SESSION_SECRET
}

function getExpectedOtpHash() {
  const envHash = String(process.env.AEGIS_OTP_HASH || '').trim().toLowerCase()
  if (/^[a-f0-9]{64}$/.test(envHash)) return envHash
  const envOtp = String(process.env.AEGIS_ACCESS_OTP || '').trim()
  if (envOtp) return crypto.createHash('sha256').update(envOtp, 'utf8').digest('hex')
  return DEFAULT_OTP_SHA256
}

export function verifyOtpCode(submitted) {
  if (typeof submitted !== 'string' || !/^\d{6}$/.test(submitted)) return false
  const actualHash = crypto.createHash('sha256').update(submitted, 'utf8').digest('hex')
  const expectedHash = getExpectedOtpHash()
  const a = Buffer.from(actualHash, 'hex')
  const b = Buffer.from(expectedHash, 'hex')
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

export function parseCookies(req) {
  const raw = String(req?.headers?.cookie || '')
  const out = {}
  if (!raw) return out
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=')
    if (idx <= 0) continue
    const k = part.slice(0, idx).trim()
    const v = part.slice(idx + 1).trim()
    if (k) {
      try {
        out[k] = decodeURIComponent(v)
      } catch {
        out[k] = v
      }
    }
  }
  return out
}

export function createSessionToken(ttlSec = getSessionTtlSec()) {
  const now = Date.now()
  const payload = {
    sub: 'aegis-authorized',
    iat: now,
    exp: now + ttlSec * 1000,
    nonce: crypto.randomBytes(8).toString('hex')
  }
  return signPayload(payload, getSessionSecret())
}

export function verifySessionRequest(req) {
  const cookies = parseCookies(req)
  const token = cookies[SESSION_COOKIE_NAME]
  if (!token) return null
  const parsed = verifyPayload(token, getSessionSecret())
  if (!parsed || parsed.sub !== 'aegis-authorized') return null
  if (typeof parsed.exp !== 'number' || Date.now() >= parsed.exp) return null
  return parsed
}

export function requireGameSession(req, res) {
  const session = verifySessionRequest(req)
  if (session) return true
  logSecurityEvent('unauthorized_api_access', {
    ip: getClientIp(req),
    path: String(req.url || '').split('?')[0].slice(0, 80)
  })
  res.status(401).json({ error: 'Unauthorized: valid OTP session required' })
  return false
}

export function isHttpsRequest(req) {
  const proto = String(req?.headers?.['x-forwarded-proto'] || '').toLowerCase()
  return proto.includes('https') || !!req?.socket?.encrypted
}

export function buildSessionCookieHeader(req, token, maxAgeSec = getSessionTtlSec()) {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`
  ]
  if (isHttpsRequest(req)) parts.push('Secure')
  return parts.join('; ')
}

export function checkOtpLockout(req, res, { maxAttempts = 5, windowMs = 15 * 60_000, lockMs = 5 * 60_000 } = {}) {
  const now = Date.now()
  const ip = getClientIp(req)
  const rec = otpFailures.get(ip)
  if (!rec) return true
  if (rec.lockedUntil && now < rec.lockedUntil) {
    const retrySec = Math.max(1, Math.ceil((rec.lockedUntil - now) / 1000))
    res.setHeader('Retry-After', String(retrySec))
    logSecurityEvent('otp_locked_request', { ip, retrySec })
    res.status(429).json({
      error: `Too many failed attempts. Access temporarily locked for ${retrySec}s.`
    })
    return false
  }
  if (now - rec.firstAt >= windowMs || (rec.lockedUntil && now >= rec.lockedUntil)) {
    otpFailures.delete(ip)
  }
  return true
}

export function recordOtpFailure(req, res, { maxAttempts = 5, windowMs = 15 * 60_000, lockMs = 5 * 60_000 } = {}) {
  const now = Date.now()
  const ip = getClientIp(req)
  if (otpFailures.size > MAX_BUCKETS) {
    for (const [k, v] of otpFailures) {
      if (now - v.firstAt >= windowMs && (!v.lockedUntil || now >= v.lockedUntil)) otpFailures.delete(k)
    }
  }
  let rec = otpFailures.get(ip)
  if (!rec || now - rec.firstAt >= windowMs) {
    rec = { count: 0, firstAt: now, lockedUntil: 0 }
    otpFailures.set(ip, rec)
  }
  rec.count++
  if (rec.count >= maxAttempts) {
    rec.lockedUntil = now + lockMs
    const retrySec = Math.ceil(lockMs / 1000)
    res.setHeader('Retry-After', String(retrySec))
    logSecurityEvent('otp_lockout', { ip, attempts: rec.count, lockSec: retrySec })
    res.status(429).json({
      error: `Too many failed attempts. Access temporarily locked for ${retrySec}s.`
    })
    return true
  }
  logSecurityEvent('otp_failed_attempt', { ip, attempts: rec.count })
  return false
}

export function clearOtpFailures(req) {
  otpFailures.delete(getClientIp(req))
}

export function _resetOtpLockoutsForTest() {
  otpFailures.clear()
}

export function setSecurityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Cache-Control', 'no-store, max-age=0')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()')
}

export function getClientIp(req) {
  const fwd = req.headers?.['x-forwarded-for']
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim().slice(0, 64)
  const real = req.headers?.['x-real-ip']
  if (typeof real === 'string' && real.length) return real.trim().slice(0, 64)
  return req.socket?.remoteAddress || 'unknown'
}

export function validateOrigin(req, res) {
  const origin = req.headers?.origin
  const host = req.headers?.host
  if (!origin) return true // Same-origin non-CORS or server-to-server call

  let originHost = ''
  try {
    originHost = new URL(origin).host
  } catch {
    logSecurityEvent('invalid_origin', { ip: getClientIp(req), origin: String(origin).slice(0, 120) })
    res.status(403).json({ error: 'Forbidden origin' })
    return false
  }

  const extraAllowed = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)

  const isSameHost = host && originHost.toLowerCase() === host.toLowerCase()
  const isLocalDev = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(originHost)
  const isExplicitlyAllowed = extraAllowed.includes(origin) || extraAllowed.includes(originHost)

  if (isSameHost || isLocalDev || isExplicitlyAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    res.setHeader('Vary', 'Origin')
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    return true
  }

  logSecurityEvent('blocked_cors_origin', { ip: getClientIp(req), origin: origin.slice(0, 120) })
  res.status(403).json({ error: 'Origin not allowed' })
  return false
}

export function enforcePostJson(req, res, maxBytes = 4096) {
  if (req.method === 'OPTIONS') {
    res.status(204).end()
    return null
  }
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return null
  }
  const ct = String(req.headers?.['content-type'] || '')
  if (!ct.toLowerCase().includes('application/json')) {
    res.status(415).json({ error: 'Content-Type must be application/json' })
    return null
  }
  const cl = Number(req.headers?.['content-length'] || 0)
  if (Number.isFinite(cl) && cl > maxBytes) {
    logSecurityEvent('payload_too_large', { ip: getClientIp(req), bytes: cl })
    res.status(413).json({ error: 'Payload too large' })
    return null
  }
  let body = req.body
  if (typeof body === 'string') {
    if (Buffer.byteLength(body, 'utf8') > maxBytes) {
      res.status(413).json({ error: 'Payload too large' })
      return null
    }
    try {
      body = JSON.parse(body)
    } catch {
      res.status(400).json({ error: 'Invalid JSON payload' })
      return null
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    res.status(400).json({ error: 'Invalid request body' })
    return null
  }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > maxBytes) {
    res.status(413).json({ error: 'Payload too large' })
    return null
  }
  return body
}

export function rateLimit(req, res, { bucket = 'api', limit = 15, windowMs = 60_000 } = {}) {
  const now = Date.now()
  const ip = getClientIp(req)
  const key = `${bucket}:${ip}`

  if (buckets.size > MAX_BUCKETS) {
    for (const [k, v] of buckets) {
      if (now - v.start >= windowMs) buckets.delete(k)
    }
  }

  let rec = buckets.get(key)
  if (!rec || now - rec.start >= windowMs) {
    rec = { count: 0, start: now }
    buckets.set(key, rec)
  }
  rec.count++
  const remaining = Math.max(0, limit - rec.count)
  const resetSec = Math.ceil((rec.start + windowMs - now) / 1000)

  res.setHeader('X-RateLimit-Limit', String(limit))
  res.setHeader('X-RateLimit-Remaining', String(remaining))
  res.setHeader('X-RateLimit-Reset', String(Math.max(1, resetSec)))

  if (rec.count > limit) {
    res.setHeader('Retry-After', String(Math.max(1, resetSec)))
    logSecurityEvent('rate_limit_exceeded', { bucket, ip, count: rec.count })
    res.status(429).json({ error: 'Too many requests. Please slow down.' })
    return false
  }
  return true
}

export function logSecurityEvent(event, meta = {}) {
  // Structured security audit log; never log secrets, API keys, or raw passwords.
  const safe = {}
  for (const [k, v] of Object.entries(meta)) {
    if (/secret|key|pass|token|auth/i.test(k)) continue
    safe[k] = typeof v === 'string' ? v.slice(0, 160) : v
  }
  console.warn(JSON.stringify({
    level: 'security',
    ts: new Date().toISOString(),
    event,
    ...safe
  }))
}

export function signPayload(payload, secret) {
  if (!secret) return null
  const data = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const sig = crypto.createHmac('sha256', secret).update(data).digest('base64url')
  return `${data}.${sig}`
}

export function verifyPayload(token, secret) {
  if (!secret || typeof token !== 'string') return null
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [data, sig] = parts
  if (!data || !sig || data.length > 4096 || sig.length > 128) return null
  const expected = crypto.createHmac('sha256', secret).update(data).digest('base64url')
  const a = Buffer.from(sig, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function _resetRateLimitsForTest() {
  buckets.clear()
}
