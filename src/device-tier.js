// Intelligent cross-device hardware detection & performance profile system.
// Categorizes laptops, desktops, tablets, and mobile phones into three hardware
// profiles (Low-End, Mid-Range, High-End) while preserving manual Low/Medium/High/Ultra presets.

const LOW_END_GPU_RE = /Intel.*(?:HD Graphics(?:\s*(?:Family|2\d{3}|3\d{3}|4\d{3}|5\d{3}|5[123]0|6[12]0))?|UHD Graphics\s*6[012]\d|GMA)|0x00000A16|0x0000041|0x0000161|Mali-(?:4\d\d|T\d+|G31|G51|G52|G57\s*MC[12])|Adreno\s*\(TM\)\s*(?:[2345]\d\d|61[025689])|PowerVR|VideoCore|SwiftShader|llvmpipe|Software|Microsoft Basic Render/i

const HIGH_END_GPU_RE = /(?:NVIDIA|GeForce)\s*(?:RTX\s*[2345]\d\d\d|GTX\s*(?:10[78]0|1660|980))|Radeon\s*RX\s*(?:5[7]\d\d|6[6789]\d\d|7[6789]\d\d|8[6789]\d\d|90\d\d)|Radeon\s*780M|Apple\s*M[1234]\s*(?:Pro|Max|Ultra)|Apple\s*M[234]\b|Intel.*Arc\s*(?:A[57]\d\d|B\d\d\d|Graphics)|Adreno\s*\(TM\)\s*(?:7[45]\d|8\d\d)/i

const MID_RANGE_GPU_RE = /Iris|Intel.*Arc|GeForce\s*(?:MX\d+|GTX\s*(?:7\d\d|9[567]0|10[56]0|1650))|Radeon\s*(?:Vega|Graphics|[678]\d0M|RX\s*(?:4\d\d|5[5689]0|6[45]\d\d))|Apple\s*(?:M[12]\b|A1[45678]|GPU)|Adreno\s*\(TM\)\s*(?:6[3456789]\d|7[123]\d)|Mali-G(?:7[678]|610|710|715|720)/i

export const PERFORMANCE_PROFILES = {
  low: {
    tier: 'low',
    label: 'Low-End Device',
    recommendedPreset: 'low',
    maxAnisotropy: 1,
    maxPixelBudgetDesktop: 640000,
    maxPixelBudgetMobile: 480000,
    maxDprDesktop: 1.0,
    maxDprMobile: 1.0,
    trafficMaxDist: 105,
    crowdRadius: 38,
    debrisActiveCap: 180,
    reflectionFar: 0,
    stormbreakerLodBias: 2
  },
  mid: {
    tier: 'mid',
    label: 'Mid-Range Device',
    recommendedPreset: 'medium',
    maxAnisotropy: 4,
    maxPixelBudgetDesktop: 2073600,
    maxPixelBudgetMobile: 1200000,
    maxDprDesktop: 1.5,
    maxDprMobile: 1.5,
    trafficMaxDist: 240,
    crowdRadius: 78,
    debrisActiveCap: 700,
    reflectionFar: 750,
    stormbreakerLodBias: 1
  },
  high: {
    tier: 'high',
    label: 'High-End Device',
    recommendedPreset: 'ultra',
    maxAnisotropy: 8,
    maxPixelBudgetDesktop: 5184000,
    maxPixelBudgetMobile: 1650000,
    maxDprDesktop: 2.0,
    maxDprMobile: 1.75,
    trafficMaxDist: 380,
    crowdRadius: 105,
    debrisActiveCap: 1600,
    reflectionFar: 1350,
    stormbreakerLodBias: 0
  }
}

export const PRESET_RENDER_BUDGETS = {
  low: {
    anisotropy: 1,
    trafficMaxDist: 115,
    trafficLod0: 26,
    trafficLod1: 58,
    crowdRadius: 42,
    debrisCap: 220,
    reflectionFar: 0,
    cloudSteps: 0,
    aoSamples: 0,
    sharpen: 0.34,
    stormbreakerLod: 2,
    adaptiveFloor: 58
  },
  medium: {
    anisotropy: 4,
    trafficMaxDist: 220,
    trafficLod0: 34,
    trafficLod1: 78,
    crowdRadius: 75,
    debrisCap: 600,
    reflectionFar: 600,
    cloudSteps: 0,
    aoSamples: 0,
    sharpen: 0.30,
    stormbreakerLod: 1,
    adaptiveFloor: 62
  },
  high: {
    anisotropy: 4,
    trafficMaxDist: 320,
    trafficLod0: 42,
    trafficLod1: 96,
    crowdRadius: 100,
    debrisCap: 1200,
    reflectionFar: 1100,
    cloudSteps: 10,
    aoSamples: 0,
    sharpen: 0.24,
    stormbreakerLod: 0,
    adaptiveFloor: 68
  },
  ultra: {
    anisotropy: 8,
    trafficMaxDist: 400,
    trafficLod0: 48,
    trafficLod1: 115,
    crowdRadius: 115,
    debrisCap: 1800,
    reflectionFar: 1450,
    cloudSteps: 14,
    aoSamples: 4,
    sharpen: 0.22,
    stormbreakerLod: 0,
    adaptiveFloor: 74
  }
}

let cachedProfile = null

function probeWebGL() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return { gpu: 'Headless', vendor: '', maxTextureSize: 8192, maxSamples: 4, webgl2: true }
  }
  let probeCanvas = null
  try {
    probeCanvas = document.createElement('canvas')
    if (!probeCanvas || typeof probeCanvas.getContext !== 'function') {
      return { gpu: 'Unknown', vendor: '', maxTextureSize: 8192, maxSamples: 4, webgl2: true }
    }
    probeCanvas.width = 1
    probeCanvas.height = 1
    const gl2 = probeCanvas.getContext('webgl2', { powerPreference: 'high-performance', failIfMajorPerformanceCaveat: false })
    const gl = gl2 || probeCanvas.getContext('webgl')
    if (!gl) return { gpu: 'Unavailable', vendor: '', maxTextureSize: 4096, maxSamples: 0, webgl2: false }

    const dbg = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || 'Generic GPU')
    const vendor = String(dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR) || '')
    const maxTextureSize = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096
    const maxSamples = gl2 ? (Number(gl2.getParameter(gl2.MAX_SAMPLES)) || 0) : 0
    gl.getExtension('WEBGL_lose_context')?.loseContext?.()
    return { gpu, vendor, maxTextureSize, maxSamples, webgl2: !!gl2 }
  } catch {
    return { gpu: 'Generic GPU', vendor: '', maxTextureSize: 4096, maxSamples: 0, webgl2: true }
  }
}

export function classifyHardware({
  gpu = '',
  cores = 8,
  memoryGB = 8,
  isMobile = false,
  webgl2 = true,
  maxTextureSize = 8192,
  maxSamples = 4
} = {}) {
  let tier = 'mid'

  if (!webgl2 || maxTextureSize < 4096 || LOW_END_GPU_RE.test(gpu)) {
    tier = 'low'
  } else if (HIGH_END_GPU_RE.test(gpu)) {
    tier = 'high'
  } else if (MID_RANGE_GPU_RE.test(gpu)) {
    tier = 'mid'
  } else if (isMobile) {
    if (cores <= 4 || (memoryGB && memoryGB <= 4)) tier = 'low'
    else if (cores >= 8 && (!memoryGB || memoryGB >= 8) && maxSamples >= 4 && maxTextureSize >= 16384) tier = 'mid'
    else tier = 'mid'
  } else {
    if (cores <= 4 || (memoryGB && memoryGB <= 4)) tier = 'low'
    else if (cores >= 10 && (!memoryGB || memoryGB >= 12) && maxTextureSize >= 16384) tier = 'high'
    else tier = 'mid'
  }

  // Mobile thermal & battery protection: even flagship phones default to 'high' rather than
  // desktop 'ultra' 100% 4x MSAA planar dual-reflection passes to prevent overheating, while
  // still allowing manual Ultra override in Settings.
  const base = PERFORMANCE_PROFILES[tier]
  const recommendedPreset = (isMobile && tier === 'high') ? 'high' : base.recommendedPreset

  return {
    ...base,
    recommendedPreset,
    gpu: gpu || 'Generic GPU',
    cores,
    memoryGB,
    isMobile,
    webgl2,
    maxTextureSize,
    maxSamples
  }
}

export function detectDeviceProfile(force = false) {
  if (cachedProfile && !force) return cachedProfile
  const nav = globalThis.navigator || {}
  const coarse = !!globalThis.matchMedia?.('(pointer:coarse)')?.matches
  const noHover = !globalThis.matchMedia?.('(hover:hover)')?.matches
  const isMobile = coarse || ((nav.maxTouchPoints || 0) > 0 && noHover) || /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '')
  const cores = Number(nav.hardwareConcurrency) || (isMobile ? 6 : 8)
  const memoryGB = Number(nav.deviceMemory) || 0
  const glInfo = probeWebGL()

  cachedProfile = classifyHardware({
    gpu: glInfo.gpu,
    cores,
    memoryGB,
    isMobile,
    webgl2: glInfo.webgl2,
    maxTextureSize: glInfo.maxTextureSize,
    maxSamples: glInfo.maxSamples
  })
  return cachedProfile
}

export function getPresetBudget(preset = 'ultra') {
  return PRESET_RENDER_BUDGETS[preset] || PRESET_RENDER_BUDGETS.ultra
}
