import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { gzip } from 'node:zlib'
import { promisify } from 'node:util'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import authHandler from '../api/auth.js'
import gateHandler from '../api/gate.js'
import progressionHandler from '../api/progression.js'
import directorHandler from '../api/gemini-director.js'
import { verifySessionRequest } from '../api/_security.js'

const gzipAsync = promisify(gzip)

const DIST_DIR = fileURLToPath(new URL('../dist', import.meta.url))
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
}

function enhanceRes(req, res) {
  const acceptsGzip = /\bgzip\b/i.test(String(req.headers?.['accept-encoding'] || ''))
  const origEnd = res.end.bind(res)
  res.status = code => { res.statusCode = code; return res }
  res.json = data => {
    const body = JSON.stringify(data)
    res.setHeader('Content-Type', 'application/json; charset=utf-8')
    res.end(body)
    return res
  }
  res.end = (chunk, encoding, cb) => {
    if (
      acceptsGzip &&
      !res.headersSent &&
      res.statusCode === 200 &&
      chunk &&
      chunk.length > 4096 &&
      !res.getHeader('Content-Encoding')
    ) {
      const ct = String(res.getHeader('Content-Type') || '').toLowerCase()
      if (ct.includes('text/') || ct.includes('json') || ct.includes('javascript')) {
        gzipAsync(chunk).then(compressed => {
          if (!res.headersSent) {
            res.setHeader('Content-Encoding', 'gzip')
            res.setHeader('Vary', 'Accept-Encoding')
          }
          origEnd(compressed, cb)
        }).catch(() => origEnd(chunk, encoding, cb))
        return res
      }
    }
    return origEnd(chunk, encoding, cb)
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
    enhanceRes(req, res)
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
    if (urlPath === '/api/gate') {
      req.body = await readBody(req)
      return gateHandler(req, res)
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
      return gateHandler(req, res)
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
