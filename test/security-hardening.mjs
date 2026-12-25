import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import progressionHandler, { MISSION_ORDER } from '../api/progression.js'
import geminiHandler from '../api/gemini-director.js'
import { _resetRateLimitsForTest, verifyPayload } from '../api/_security.js'
import {
  sanitizeAndVerifySavedProgress,
  serializeSealedProgress,
  validateCheatAttempt,
  resetCheatCooldownForTest
} from '../src/security.js'

function mockRes() {
  const headers = {}
  const res = {
    statusCode: 200,
    body: null,
    headers,
    setHeader(k, v) { headers[k.toLowerCase()] = v },
    status(code) { this.statusCode = code; return this },
    json(obj) { this.body = obj; return this },
    end() { return this }
  }
  return res
}

function mockReq({ method = 'POST', headers = {}, body = {}, ip = '203.0.113.10' } = {}) {
  return {
    method,
    headers: {
      host: 'aegis.vercel.app',
      'content-type': 'application/json',
      'x-forwarded-for': ip,
      ...headers
    },
    body
  }
}

process.env.AEGIS_SIGNING_SECRET = 'test-only-signing-secret-32-bytes-minimum-value'

// 1. Unknown cheat codes & JS injection payloads rejected (client + server)
{
  resetCheatCooldownForTest()
  _resetRateLimitsForTest()
  const badCodes = ['<script>alert(1)</script>', 'javascript:void(0)', 'eval(1)', 'admin', 'unlockall', 'mrnobody13']
  for (const code of badCodes) {
    resetCheatCooldownForTest()
    const clientRes = validateCheatAttempt(code)
    assert.equal(clientRes.ok, false, `Client must reject bad cheat: ${code}`)

    const res = mockRes()
    await progressionHandler(mockReq({ body: { action: 'cheat', code }, ip: '198.51.100.1' }), res)
    assert.ok(res.statusCode === 400 || res.statusCode === 403, `Server must reject bad cheat: ${code} (got ${res.statusCode})`)
    assert.equal(res.body?.ok, false)
  }
  console.log('PASS 1: Unknown cheat codes & JS injection payloads rejected (client + server)')
}

// 2. Existing legitimate cheat code (mrnobody12) still works + returns signed HMAC token
{
  resetCheatCooldownForTest()
  _resetRateLimitsForTest()
  const c = validateCheatAttempt('mrnobody12')
  assert.equal(c.ok, true, 'Client accepts mrnobody12')

  const res = mockRes()
  await progressionHandler(mockReq({ body: { action: 'cheat', code: 'mrnobody12' }, ip: '198.51.100.2' }), res)
  assert.equal(res.statusCode, 200, 'Server accepts mrnobody12')
  assert.equal(res.body.ok, true)
  assert.equal(res.body.signed, true)
  assert.equal(res.body.state.cheatUnlocked, true)
  assert.equal(res.body.state.unlocked, MISSION_ORDER.length)
  assert.ok(verifyPayload(res.body.token, process.env.AEGIS_SIGNING_SECRET), 'Returned HMAC token verifies')
  console.log('PASS 2: Legitimate cheat code mrnobody12 works on client & server with HMAC signature')
}

// 3. localStorage tampering detection (forged unlock, tampered seal, forged cheatUnlocked)
{
  // Forged unsealed save claiming unlocked: 14
  const t1 = sanitizeAndVerifySavedProgress({ unlocked: 14, completed: [], cheatUnlocked: false }, MISSION_ORDER)
  assert.equal(t1.unlocked, 1, 'Forged unsealed unlocked:14 rejected and reset to 1')

  // Forged unsealed save claiming cheatUnlocked: true
  const t2 = sanitizeAndVerifySavedProgress({ unlocked: 14, cheatUnlocked: true, completed: [] }, MISSION_ORDER)
  assert.equal(t2.cheatUnlocked, false, 'Forged unsealed cheatUnlocked:true rejected')
  assert.equal(t2.unlocked, 1, 'Forged cheatUnlocked reset to 1')

  // Tampered v2 sealed save (player edits unlocked from 2 -> 14 without valid seal)
  const legit = serializeSealedProgress({ unlocked: 2, completed: ['escape'], cheatUnlocked: false, best: { escape: { time: 42, side: 1 } } }, MISSION_ORDER)
  const verifiedLegit = sanitizeAndVerifySavedProgress(legit, MISSION_ORDER)
  assert.equal(verifiedLegit.unlocked, 2, 'Valid sealed save loads properly')

  const tampered = { ...legit, unlocked: 14, cheatUnlocked: true }
  const afterTamper = sanitizeAndVerifySavedProgress(tampered, MISSION_ORDER)
  assert.equal(afterTamper.unlocked, 1, 'Tampered v2 sealed save rejected and reset to 1')
  assert.equal(afterTamper.cheatUnlocked, false, 'Tampered v2 cheatUnlocked rejected')
  console.log('PASS 3: localStorage tampering & forged progression saves rejected')
}

// 4. Unauthorized cross-origin API requests, wrong methods, and oversized payloads rejected
{
  _resetRateLimitsForTest()
  const rCors = mockRes()
  await progressionHandler(mockReq({ headers: { origin: 'https://evil-attacker.example' }, body: { action: 'cheat', code: 'mrnobody12' } }), rCors)
  assert.equal(rCors.statusCode, 403, 'Cross-origin request rejected with 403')

  const rGet = mockRes()
  await geminiHandler(mockReq({ method: 'GET' }), rGet)
  assert.equal(rGet.statusCode, 405, 'GET method rejected with 405')

  const rBig = mockRes()
  await geminiHandler(mockReq({ body: { stage: 1, junk: 'A'.repeat(2000) } }), rBig)
  assert.equal(rBig.statusCode, 413, 'Oversized payload rejected with 413')
  console.log('PASS 4: Unauthorized CORS origins, invalid methods, and oversized payloads rejected')
}

// 5. Impossible gameplay stats & locked mission completion rejected by authoritative server
{
  _resetRateLimitsForTest()
  // Impossible player HP (9999)
  const rHp = mockRes()
  await progressionHandler(mockReq({ body: { action: 'complete', missionId: 'escape', durationSec: 90, kills: 10, playerHp: 9999 } }), rHp)
  assert.equal(rHp.statusCode, 400, 'Impossible playerHp rejected')

  // Impossible speedrun duration (1s)
  const rDur = mockRes()
  await progressionHandler(mockReq({ body: { action: 'complete', missionId: 'escape', durationSec: 1, kills: 10, playerHp: 100 } }), rDur)
  assert.equal(rDur.statusCode, 400, 'Impossible durationSec rejected')

  // Skipping ahead to locked Mission 14 without completing prior missions
  const rSkip = mockRes()
  await progressionHandler(mockReq({ body: { action: 'complete', missionId: 'war_of_destruction', durationSec: 120, kills: 25, playerHp: 85 } }), rSkip)
  assert.equal(rSkip.statusCode, 403, 'Completing locked Mission 14 rejected with 403')

  // Valid Mission 1 completion succeeds and unlocks Mission 2
  const rOk = mockRes()
  await progressionHandler(mockReq({ body: { action: 'complete', missionId: 'escape', durationSec: 115, kills: 18, damageTaken: 35, playerHp: 65 } }), rOk)
  assert.equal(rOk.statusCode, 200, 'Valid Mission 1 completion accepted')
  assert.equal(rOk.body.state.unlocked, 2, 'Mission 2 unlocked by authoritative server')
  assert.ok(rOk.body.token, 'Signed progression token issued')

  // Tampered HMAC token rejected
  const rBadTok = mockRes()
  await progressionHandler(mockReq({ body: { action: 'verify', token: rOk.body.token + 'tampered' } }), rBadTok)
  assert.equal(rBadTok.statusCode, 403, 'Tampered HMAC token rejected with 403')
  console.log('PASS 5: Invalid HP/duration/locked mission claims & tampered tokens rejected')
}

// 6. API rate limiting & client cheat cooldown
{
  _resetRateLimitsForTest()
  let hit429 = false
  for (let i = 0; i < 15; i++) {
    const r = mockRes()
    await progressionHandler(mockReq({ body: { action: 'cheat', code: 'wrong' }, ip: '198.51.100.99' }), r)
    if (r.statusCode === 429) { hit429 = true; assert.ok(r.headers['retry-after']); break }
  }
  assert.equal(hit429, true, 'Server rate limiting triggers HTTP 429 on repeated invalid cheat attempts')

  resetCheatCooldownForTest()
  for (let i = 0; i < 5; i++) validateCheatAttempt('wrongcode')
  const throttled = validateCheatAttempt('mrnobody12')
  assert.equal(throttled.ok, false, 'Client cooldown temporarily blocks after 5 failed attempts')
  assert.equal(throttled.reason, 'cooldown')
  resetCheatCooldownForTest()
  console.log('PASS 6: Server rate limiting (429) & client cheat cooldown verified')
}

// 7. Production bundle inspection: no secrets, no source maps, no debug globals
{
  const distHtml = readFileSync(resolve('dist/AEGIS.html'), 'utf8')
  assert.equal(/sourceMappingURL/i.test(distHtml), false, 'Production AEGIS.html has no sourceMappingURL')
  assert.equal(/window\.__GEMINI_API_KEY|aegis_gemini_key|generativelanguage\.googleapis\.com/i.test(distHtml), false, 'No client-side Gemini API key fallback in production bundle')
  assert.equal(/["'`]AIza[0-9A-Za-z_-]{35}["'`]/.test(distHtml), false, 'No hardcoded Google API keys in production bundle')
  assert.equal(/window\.pilot\s*=/.test(distHtml), false, 'No window.pilot debug global in production bundle')
  assert.equal(/window\.__AEGIS_TELEMETRY\s*=/.test(distHtml), false, 'No window.__AEGIS_TELEMETRY debug global in production bundle')

  const distFiles = readdirSync(resolve('dist'))
  assert.equal(distFiles.some(f => f.endsWith('.map')), false, 'No .map source map files in dist/')

  // Verify vercel.json has required security headers
  const vercelCfg = JSON.parse(readFileSync(resolve('vercel.json'), 'utf8'))
  const globalHeaders = vercelCfg.headers.find(h => h.source === '/(.*)')?.headers || []
  const keys = new Set(globalHeaders.map(h => h.key.toLowerCase()))
  for (const reqHeader of ['strict-transport-security', 'x-content-type-options', 'referrer-policy', 'content-security-policy', 'x-frame-options']) {
    assert.ok(keys.has(reqHeader), `vercel.json includes ${reqHeader}`)
  }
  console.log('PASS 7: Production bundle clean (no secrets, no source maps, no debug globals) & vercel.json hardened')
}

console.log('ALL SECURITY HARDENING TESTS PASSED!')
