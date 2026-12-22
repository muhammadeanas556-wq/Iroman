// Intelligent cross-device hardware detection & performance profile system.
// Categorizes laptops, desktops, tablets, and mobile phones into three hardware
// profiles (Low-End, Mid-Range, High-End) while preserving manual Low/Medium/High/Ultra presets.

const LOW_END_GPU_RE = /Intel.*(?:HD Graphics(?:\s*(?:Family|2\d{3}|3\d{3}|4\d{3}|5\d{3}|5[123]0|6[12]0))?|UHD Graphics\s*6[012]\d|GMA)|0x00000A16|0x0000041|0x0000161|Mali-(?:4\d\d|T\d+|G31|G51|G52|G57\s*MC[12])|Adreno\s*\(TM\)\s*(?:[2345]\d\d|61[025689])|PowerVR|VideoCore|SwiftShader|llvmpipe|Software|Microsoft Basic Render/i

const HIGH_END_GPU_RE = /(?:NVIDIA|GeForce)\s*(?:RTX\s*[2345]\d\d\d|GTX\s*(?:10[78]0|1660|980))|Radeon\s*RX\s*(?:5[7]\d\d|6[6789]\d\d|7[6789]\d\d|90\d\d)|Apple\s*M[1234]\s*(?:Pro|Max|Ultra)|Apple\s*M[34]\b|Adreno\s*\(TM\)\s*(?:7[45]\d|8\d\d)/i

const MID_RANGE_GPU_RE = /Iris|Intel.*Arc|GeForce\s*(?:MX\d+|GTX\s*(?:7\d\d|9[567]0|10[56]0|1650))|Radeon\s*(?:Vega|Graphics|[678]\d0M|RX\s*(?:4\d\d|5[5689]0|6[45]\d\d))|Apple\s*(?:M[12]\b|A1[45678]|GPU)|Adreno\s*\(TM\)\s*(?:6[3456789]\d|7[123]\d)|Mali-G(?:7[678]|610|710|715|720)/i

export const PERFORMANCE_PROFILES = {
  low: {
    tier: 'low',
    label: 'Low-End Device',
    recommendedPreset: 'low',
    maxAnisotropy: 2,
    maxPixelBudgetDesktop: 1650000,
    maxPixelBudgetMobile: 1150000,
    maxDprDesktop: 1.35,
    maxDprMobile: 1.4,
    trafficMaxDist: 235,
    crowdRadius: 88,
    debrisActiveCap: 700,
    reflectionFar: 750,
    stormbreakerLodBias: 2
  },
  mid: {
    tier: 'mid',
    label: 'Mid-Range Device',
    recommendedPreset: 'medium',
    maxAnisotropy: 4,
    maxPixelBudgetDesktop: 3200000,
    maxPixelBudgetMobile: 1650000,
    maxDprDesktop: 1.75,
    maxDprMobile: 1.65,
    trafficMaxDist: 380,
    crowdRadius: 125,
    debrisActiveCap: 1650,
    reflectionFar: 1350,
    stormbreakerLodBias: 1
  },
  high: {
    tier: 'high',
    label: 'High-End Device',
    recommendedPreset: 'ultra',
    maxAnisotropy: 8,
    maxPixelBudgetDesktop: 8294400,
    maxPixelBudgetMobile: 2250000,
    maxDprDesktop: 2.0,
    maxDprMobile: 2.0,
    trafficMaxDist: 560,
    crowdRadius: 155,
    debrisActiveCap: 3300,
    reflectionFar: 2200,
    stormbreakerLodBias: 0
  }
}

export const PRESET_RENDER_BUDGETS = {
  low: {
    anisotropy: 2,
    trafficMaxDist: 230,
    trafficLod0: 32,
    trafficLod1: 72,
    crowdRadius: 86,
    debrisCap: 720,
    reflectionFar: 700,
    cloudSteps: 0,
    aoSamples: 0,
    sharpen: 0.34,
    stormbreakerLod: 2,
    adaptiveFloor: 62
  },
  medium: {
    anisotropy: 4,
    trafficMaxDist: 340,
    trafficLod0: 40,
    trafficLod1: 92,
    crowdRadius: 118,
    debrisCap: 1400,
    reflectionFar: 1100,
    cloudSteps: 12,
    aoSamples: 0,
    sharpen: 0.30,
    stormbreakerLod: 1,
    adaptiveFloor: 65
  },
  high: {
    anisotropy: 8,
    trafficMaxDist: 470,
    trafficLod0: 48,
    trafficLod1: 112,
    crowdRadius: 142,
    debrisCap: 2400,
    reflectionFar: 1650,
    cloudSteps: 16,
    aoSamples: 4,
    sharpen: 0.24,
    stormbreakerLod: 0,
    adaptiveFloor: 72
  },
  ultra: {
    anisotropy: 8,
    trafficMaxDist: 580,
    trafficLod0: 58,
    trafficLod1: 135,
    crowdRadius: 155,
    debrisCap: 3300,
    reflectionFar: 2250,
    cloudSteps: 20,
    aoSamples: 6,
    sharpen: 0.22,
    stormbreakerLod: 0,
    adaptiveFloor: 78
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
