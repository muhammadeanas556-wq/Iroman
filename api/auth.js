import {
  setSecurityHeaders,
  validateOrigin,
  enforcePostJson,
  rateLimit,
  verifyOtpCode,
  createSessionToken,
  verifySessionRequest,
  buildSessionCookieHeader,
  getSessionTtlSec,
  checkOtpLockout,
  recordOtpFailure,
  clearOtpFailures,
  logSecurityEvent,
  getClientIp
} from './_security.js'

export default async function handler(req, res) {
  setSecurityHeaders(res)
  if (!validateOrigin(req, res)) return

  if (req.method === 'GET') {
    const session = verifySessionRequest(req)
    if (!session) return res.status(401).json({ authenticated: false })
    return res.status(200).json({ authenticated: true, exp: session.exp })
  }

  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', 0))
    return res.status(200).json({ ok: true })
  }

  if (!rateLimit(req, res, { bucket: 'otp-auth', limit: 20, windowMs: 60_000 })) return
  if (!checkOtpLockout(req, res)) return

  const body = enforcePostJson(req, res, 512)
  if (!body) return

  const code = typeof body.code === 'string' ? body.code.trim() : ''
  if (!verifyOtpCode(code)) {
    const locked = recordOtpFailure(req, res)
    if (locked) return
    return res.status(401).json({ ok: false, error: 'Invalid authorization code. Access denied.' })
  }

  clearOtpFailures(req)
  const ttlSec = getSessionTtlSec()
  const token = createSessionToken(ttlSec)
  // Short-lived (10 min) single-page-load grant for POST /api/gate so refresh/new-tab ALWAYS requires OTP
  // while slow connections have plenty of time to finish downloading all game chunks.
  const grant = createSessionToken(600)
  res.setHeader('Set-Cookie', buildSessionCookieHeader(req, token, ttlSec))
  logSecurityEvent('otp_authorized', { ip: getClientIp(req), ttlSec })
  return res.status(200).json({ ok: true, grant, expiresInSec: ttlSec })
}
