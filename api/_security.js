import crypto from 'node:crypto'

// Shared security utilities for Vercel Serverless Functions.
// Prefixed with "_" so Vercel does not expose this module as a public HTTP endpoint.

const buckets = new Map()
const MAX_BUCKETS = 2000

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
