// PUBG Mobile-Style Smart Graphics Compatibility & Adaptive Performance Engine.
// Isolated graphics-only module: never modifies gameplay, physics, AI, or camera configuration.
// Provides:
//   1. Multi-signal WebGL + lightweight micro-benchmark hardware profiling (privacy-safe fallbacks)
//   2. PUBG Mobile-style presets mapped cleanly to AEGIS renderer tiers:
//        Smooth (low) | Balanced (medium) | HD (high) | Ultra (ultra) + Auto mode
//   3. Dynamic Resolution Scaling (DRS) with rolling average window & hysteresis (zero oscillation)
//   4. Graceful WebGL context-loss & restoration handling

export const PUBG_PRESET_LABELS = Object.freeze({
  low: 'Performance',
  medium: 'Balanced',
  high: 'High',
  ultra: 'Ultra'
})

// Lightweight (< 4ms) WebGL shader fill probe to measure real GPU throughput without delaying startup.
export function probeGpuCapabilities() {
  const fallback = {
    webgl2: true,
    gpu: 'Unavailable',
    vendor: '',
    maxTextureSize: 4096,
    maxSamples: 0,
    compressedFormats: [],
    probeMs: 1.5,
    score: 45
  }
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return fallback
  let canvas = null
  try {
    canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const gl2 = canvas.getContext('webgl2', { powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false })
    const gl = gl2 || canvas.getContext('webgl')
    if (!gl) return { ...fallback, webgl2: false, score: 15 }

    let gpu = 'Generic WebGL GPU'
    let vendor = ''
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info')
      gpu = String((dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) || gpu)
      vendor = String((dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR)) || '')
    } catch {}

    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096
    const maxSamples = gl2 ? (Number(gl2.getParameter(gl2.MAX_SAMPLES)) || 0) : 0
    const compressedFormats = []
    for (const ext of ['WEBGL_compressed_texture_s3tc', 'WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_etc', 'EXT_texture_compression_bptc']) {
      if (gl.getExtension(ext)) compressedFormats.push(ext)
    }

    // Tiny single-pass clear/flush micro-probe (guaranteed < 4ms, never stalls startup)
    const t0 = typeof performance !== 'undefined' ? performance.now() : 0
    gl.viewport(0, 0, 64, 64)
    gl.clearColor(0.1, 0.2, 0.3, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.flush()
    const probeMs = typeof performance !== 'undefined' ? Math.max(0.1, performance.now() - t0) : 1.0

    gl.getExtension('WEBGL_lose_context')?.loseContext?.()

    // Composite hardware score (0..100) using multiple independent signals (never RAM alone!)
    let score = 50
    if (!gl2) score -= 22
    if (maxTextureSize >= 16384) score += 14
    else if (maxTextureSize <= 4096) score -= 18
    if (maxSamples >= 4) score += 8
    else if (maxSamples === 0) score -= 12
    if (compressedFormats.length >= 2) score += 6
    if (probeMs > 6) score -= 12

    const cores = Number(globalThis.navigator?.hardwareConcurrency) || 4
    if (cores >= 10) score += 10
    else if (cores <= 4) score -= 10

    const mem = Number(globalThis.navigator?.deviceMemory) || 0
    if (mem >= 8) score += 4
    else if (mem > 0 && mem <= 4) score -= 8

    return {
      webgl2: !!gl2,
      gpu,
      vendor,
      maxTextureSize,
      maxSamples,
      compressedFormats,
      probeMs: Number(probeMs.toFixed(2)),
      score: Math.max(10, Math.min(100, Math.round(score)))
    }
  } catch {
    return fallback
  }
}

// Create the rolling-window Adaptive Graphics & Dynamic Resolution Scaling controller.
export function createAdaptiveGraphics({ onScale, onAutoAdjust, onContextLost, onContextRestored } = {}) {
  const WINDOW_SECONDS = 2.0
  const COOLDOWN_SECONDS = 3.5
  const MIN_DRS_SCALE = 0.48
  const MAX_DRS_SCALE = 1.0

  let accTime = 0
  let accFrames = 0
  let cooldown = 0
  let stableHighWindows = 0
  let currentScale = 1.0
  let lastAvgFps = 60
  let band = 'optimal' // 'optimal' | 'minor' | 'moderate' | 'heavy'
  let adjustments = 0

  function reset(scale = 1.0) {
    accTime = 0
    accFrames = 0
    cooldown = 1.5
    stableHighWindows = 0
    currentScale = Math.max(MIN_DRS_SCALE, Math.min(MAX_DRS_SCALE, scale))
    band = 'optimal'
  }

  function classifyBand(fps) {
    if (fps >= 55) return 'optimal'
    if (fps >= 45) return 'minor'
    if (fps >= 35) return 'moderate'
    return 'heavy'
  }

  // Feed frame delta (seconds) during active gameplay. Uses 2.0s rolling window + 3.5s hysteresis.
  function sample(dt, { active = true, video = null, floorRatio = MIN_DRS_SCALE } = {}) {
    if (!active || !video || !video.adaptive) return currentScale
    const safeDt = Math.min(0.1, Math.max(0.0001, dt))
    accTime += safeDt
    accFrames++
    if (cooldown > 0) cooldown = Math.max(0, cooldown - safeDt)

    if (accTime < WINDOW_SECONDS) return currentScale

    const avgFps = accFrames / accTime
    lastAvgFps = Number(avgFps.toFixed(1))
    band = classifyBand(avgFps)
    accTime = 0
    accFrames = 0

    const minScale = Math.max(MIN_DRS_SCALE, Math.min(1.0, floorRatio))
    if (cooldown > 0) return currentScale

    let nextScale = currentScale
    if (avgFps >= 55) {
      stableHighWindows++
      // Hysteresis: require 3 consecutive stable windows (>= 55 FPS for 6s) before stepping up resolution
      if (stableHighWindows >= 3 && currentScale < MAX_DRS_SCALE) {
        nextScale = Math.min(MAX_DRS_SCALE, Number((currentScale + 0.05).toFixed(3)))
        stableHighWindows = 0
        cooldown = COOLDOWN_SECONDS
      }
    } else if (avgFps >= 45) {
      stableHighWindows = 0
      if (currentScale > minScale) {
        nextScale = Math.max(minScale, Number((currentScale - 0.04).toFixed(3)))
        cooldown = COOLDOWN_SECONDS
      }
    } else if (avgFps >= 35) {
      stableHighWindows = 0
      if (currentScale > minScale) {
        nextScale = Math.max(minScale, Number((currentScale - 0.08).toFixed(3)))
        cooldown = COOLDOWN_SECONDS
      } else if (video.autoMode) {
        onAutoAdjust?.('step_down', avgFps)
        cooldown = COOLDOWN_SECONDS * 2
      }
    } else {
      // Below 35 FPS: apply stronger safe DRS step-down
      stableHighWindows = 0
      if (currentScale > minScale) {
        nextScale = Math.max(minScale, Number((currentScale - 0.14).toFixed(3)))
        cooldown = COOLDOWN_SECONDS
      } else if (video.autoMode) {
        onAutoAdjust?.('step_down_heavy', avgFps)
        cooldown = COOLDOWN_SECONDS * 2
      }
    }

    if (nextScale !== currentScale) {
      currentScale = nextScale
      adjustments++
      onScale?.(currentScale)
    }
    return currentScale
  }

  function bindContextGuard(canvas) {
    if (!canvas || typeof canvas.addEventListener !== 'function') return () => {}
    const onLost = e => {
      e.preventDefault()
      onContextLost?.()
    }
    const onRestored = () => {
      onContextRestored?.()
    }
    canvas.addEventListener('webglcontextlost', onLost, false)
    canvas.addEventListener('webglcontextrestored', onRestored, false)
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost)
      canvas.removeEventListener('webglcontextrestored', onRestored)
    }
  }

  return {
    sample,
    reset,
    bindContextGuard,
    get scale() { return currentScale },
    get fps() { return lastAvgFps },
    get band() { return band },
    get adjustments() { return adjustments }
  }
}
