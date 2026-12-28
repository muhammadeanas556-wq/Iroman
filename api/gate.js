import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import {
  setSecurityHeaders,
  verifySessionRequest,
  buildSessionCookieHeader
} from './_security.js'

const HERE = dirname(fileURLToPath(import.meta.url))
const GAME_HTML_PATH = join(HERE, '_game.html')
const GATE_HTML_PATH = join(HERE, '_gate.html')

let cachedGate = null
let cachedGame = null

async function loadHtml(filePath, isGame) {
  if (isGame && cachedGame) return cachedGame
  if (!isGame && cachedGate) return cachedGate
  const data = await readFile(filePath, 'utf8')
  if (isGame) cachedGame = data
  else cachedGate = data
  return data
}

export default async function handler(req, res) {
  setSecurityHeaders(res)
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private, max-age=0')
  res.setHeader('Pragma', 'no-cache')

  if (!['GET', 'HEAD'].includes(req.method || 'GET')) {
    res.status(405).end('Method Not Allowed')
    return
  }

  const url = new URL(req.url || '/', 'http://localhost')
  if (url.searchParams.get('logout') === '1') {
    res.setHeader('Set-Cookie', buildSessionCookieHeader(req, '', 0))
    const gateHtml = await loadHtml(GATE_HTML_PATH, false)
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(req.method === 'HEAD' ? undefined : gateHtml)
    return
  }

  const session = verifySessionRequest(req)
  if (!session) {
    try {
      const gateHtml = await loadHtml(GATE_HTML_PATH, false)
      res.statusCode = 200
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(req.method === 'HEAD' ? undefined : gateHtml)
    } catch {
      res.status(503).end('OTP Gate unavailable. Run npm run build.')
    }
    return
  }

  try {
    const gameHtml = await loadHtml(GAME_HTML_PATH, true)
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(req.method === 'HEAD' ? undefined : gameHtml)
  } catch {
    res.status(503).end('Game bundle unavailable. Run npm run build.')
  }
}
