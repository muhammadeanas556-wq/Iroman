import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import authHandler from '../api/auth.js'
import gateHandler from '../api/gate.js'
import progressionHandler from '../api/progression.js'
import directorHandler from '../api/gemini-director.js'
import { verifySessionRequest } from '../api/_security.js'

const DIST_DIR = fileURLToPath(new URL('../dist', import.meta.url))
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.glb': 'model/gltf-binary',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
}

function enhanceRes(res) {
  res.status = code => { res.statusCode = code; return res }
  res.json = data => {
    const body = JSON.stringify(data)
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(body)
    return res
  }
  return res
}

function readBody(req) {
  return new Promise(resolve => {
    if (req.method === 'GET' || req.method === 'HEAD') return resolve('')
    let raw = ''
    req.on('data', c => { raw += c; if (raw.length > 65536) req.destroy() })
    req.on('end', () => resolve(raw))
    req.on('error', () => resolve(''))
  })
}

export function createAegisServer() {
  return createServer(async (req, res) => {
    enhanceRes(res)
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0])

    if (urlPath === '/api/auth') {
      req.body = await readBody(req)
      return authHandler(req, res)
    }
    if (urlPath === '/api/progression') {
      req.body = await readBody(req)
      return progressionHandler(req, res)
    }
    if (urlPath === '/api/gemini-director') {
      req.body = await readBody(req)
      return directorHandler(req, res)
    }
    if (urlPath.startsWith('/assets/') || urlPath === '/sw.js' || urlPath === '/manifest.webmanifest' || urlPath === '/offline-manifest.json') {
      const rel = normalize(urlPath.replace(/^\/+/, ''))
      const fp = join(DIST_DIR, rel)
      if (!fp.startsWith(DIST_DIR)) return res.writeHead(403).end()
      try {
        const data = await readFile(fp)
        res.writeHead(200, { 'Content-Type': MIME[extname(fp)] || 'application/octet-stream' })
        return res.end(req.method === 'HEAD' ? undefined : data)
      } catch {
        return res.writeHead(404).end('Not found')
      }
    }
    if (urlPath === '/lab' || urlPath === '/Motion%20Lab.html') {
      if (!verifySessionRequest(req)) return gateHandler(req, res)
      try {
        const data = await readFile(join(DIST_DIR, 'Motion Lab.html'))
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        return res.end(req.method === 'HEAD' ? undefined : data)
      } catch {
        return res.writeHead(404).end('Not found')
      }
    }
    // Protect /, /AEGIS.html, /free-roam, /missions, /hangar, and all SPA routes via server-side gate
    return gateHandler(req, res)
  })
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]
if (isMain) {
  const port = Number(process.env.PORT || 4173)
  createAegisServer().listen(port, '127.0.0.1', () => {
    console.log(`AEGIS OTP-Protected Server: http://127.0.0.1:${port}/`)
  })
}
