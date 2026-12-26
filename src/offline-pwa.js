// Progressive Web App (PWA) & Complete Offline Asset Cache Controller.
// Isolated offline/install layer: zero impact on gameplay, physics, AI, suits, or missions.
// Works on Windows/macOS desktop Chrome/Edge, Android Chrome, and iOS/iPadOS Safari.

export function initOfflinePwa() {
  const proto = globalThis.location?.protocol
  const isHttp = proto === 'http:' || proto === 'https:'
  const btn = typeof document !== 'undefined' ? document.getElementById('offlineBtn') : null
  const label = btn?.querySelector('span')
  let deferredInstall = null
  let cachedCount = 0
  let totalCount = 0
  let offlineReady = false
  let swReg = null

  function setUi(text, title, ready = false, offline = false) {
    if (!btn) return
    btn.hidden = false
    if (label) label.textContent = text
    btn.title = title
    btn.setAttribute('aria-label', title)
    btn.dataset.state = offline ? 'offline' : ready ? 'ready' : 'syncing'
  }

  function refreshStatus() {
    const isOffline = globalThis.navigator && globalThis.navigator.onLine === false
    if (isOffline) {
      setUi('Offline', 'Playing in Offline Mode — local missions, AI & saves active', offlineReady, true)
      return
    }
    if (deferredInstall) {
      setUi('Install', offlineReady ? 'Install MR NOBODY for standalone offline play (100% cached)' : 'Install MR NOBODY as an app', offlineReady, false)
      return
    }
    if (offlineReady) {
      setUi('Offline Ready', `All ${totalCount || ''} game assets cached for offline play`, true, false)
    } else if (totalCount > 0 && cachedCount > 0 && cachedCount < totalCount) {
      const pct = Math.min(99, Math.round((cachedCount / totalCount) * 100))
      setUi(`Sync ${pct}%`, `Downloading offline game assets (${cachedCount}/${totalCount})`, false, false)
    } else {
      setUi('Offline', 'Click to download all assets for full offline play (core app already cached)', false, false)
    }
  }

  if (!isHttp) {
    if (btn) btn.hidden = true
    return {
      isOfflineReady: () => true,
      triggerInstall: async () => false,
      verifyCache: async () => ({ ready: true, cached: 0, total: 0 })
    }
  }

  window.addEventListener('online', refreshStatus)
  window.addEventListener('offline', refreshStatus)

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredInstall = e
    refreshStatus()
  })

  window.addEventListener('appinstalled', () => {
    deferredInstall = null
    refreshStatus()
  })

  async function triggerInstall() {
    if (!deferredInstall) return false
    try {
      deferredInstall.prompt()
      const choice = await deferredInstall.userChoice
      if (choice?.outcome === 'accepted') deferredInstall = null
      refreshStatus()
      return choice?.outcome === 'accepted'
    } catch {
      return false
    }
  }

  async function precacheFromManifest() {
    if (!('caches' in window)) return { ready: false, cached: 0, total: 0 }
    try {
      const res = await fetch('./offline-manifest.json', { cache: 'no-store' })
      if (!res.ok) return { ready: false, cached: 0, total: 0 }
      const manifest = await res.json()
      const cacheName = `mr-nobody-offline-${manifest.version}`
      const files = Array.isArray(manifest.files) ? manifest.files : []
      totalCount = files.length
      const cache = await caches.open(cacheName)

      // Check already-cached files first
      const missing = []
      cachedCount = 0
      for (const url of files) {
        const hit = await cache.match(url)
        if (hit) cachedCount++
        else missing.push(url)
      }
      offlineReady = missing.length === 0 && totalCount > 0
      refreshStatus()

      if (missing.length > 0 && navigator.onLine !== false) {
        // Download missing assets 1 at a time on mobile (2 on desktop) with generous yields so iPhone/laptop NEVER freezes or OOMs!
        const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '')
        const BATCH = isMobile ? 1 : 2
        for (let i = 0; i < missing.length; i += BATCH) {
          const slice = missing.slice(i, i + BATCH)
          await Promise.all(slice.map(async (url) => {
            try {
              const r = await fetch(url, { credentials: 'same-origin' })
              if (r && r.ok) {
                await cache.put(url, r.clone())
                cachedCount++
              }
            } catch {}
          }))
          refreshStatus()
          await new Promise(r => setTimeout(r, isMobile ? 160 : 90))
        }
        offlineReady = cachedCount >= totalCount
        refreshStatus()
      }

      // Clean up any stale offline caches from older builds once new cache is complete
      if (offlineReady) {
        const keys = await caches.keys()
        await Promise.all(keys.filter(k => k.startsWith('mr-nobody-offline-') && k !== cacheName).map(k => caches.delete(k)))
      }
      return { ready: offlineReady, cached: cachedCount, total: totalCount, version: manifest.version }
    } catch {
      refreshStatus()
      return { ready: offlineReady, cached: cachedCount, total: totalCount }
    }
  }

  if (btn) {
    btn.addEventListener('click', async () => {
      if (deferredInstall) {
        await triggerInstall()
      } else if (!offlineReady && navigator.onLine !== false) {
        await precacheFromManifest()
      }
    })
  }

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { scope: './' })
      .then((reg) => {
        swReg = reg
        // IMPORTANT: Do NOT auto-download 60 heavy GLBs (~150 MB) at startup!
        // Core app shell is cached by sw.js install, GLBs cache automatically on-demand when played,
        // and clicking #offlineBtn triggers full bulk offline download safely on user request.
        refreshStatus()
      })
      .catch(() => {
        refreshStatus()
      })
  }

  refreshStatus()
  return {
    isOfflineReady: () => offlineReady,
    triggerInstall,
    verifyCache: precacheFromManifest,
    getStatus: () => ({ offlineReady, cachedCount, totalCount, online: navigator.onLine !== false, hasSw: !!swReg })
  }
}
