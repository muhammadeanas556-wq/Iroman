import * as T from 'three'
import { detectDeviceProfile } from './device-tier.js'

// Procedural, GPU-cached brushed-titanium micro-normal & roughness maps.
// Adds crisp metallic specular breakup to Iron Man armor with zero external texture downloads.
let cachedMaps = null

export function getArmorDetailMaps() {
  if (cachedMaps) return cachedMaps
  const size = 128
  const normData = new Uint8Array(size * size * 4)
  const roughData = new Uint8Array(size * size * 4)

  // Deterministic pseudo-random brushed-metal streaks + subtle micro-panel seams
  let seed = 1337
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const rowBias = new Float32Array(size)
  for (let y = 0; y < size; y++) rowBias[y] = (rand() - 0.5) * 0.65

  for (let y = 0; y < size; y++) {
    const seamY = (y === 0 || y === 64) ? 1 : 0
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4
      const streak = rowBias[y] + (rand() - 0.5) * 0.25
      const seamX = (x === 0 || x === 64) ? 1 : 0
      const nx = seamX ? 0.35 : streak * 0.14
      const ny = seamY ? 0.35 : streak * 0.08
      normData[idx] = Math.round(Math.max(0, Math.min(255, (nx * 0.5 + 0.5) * 255)))
      normData[idx + 1] = Math.round(Math.max(0, Math.min(255, (ny * 0.5 + 0.5) * 255)))
      normData[idx + 2] = 250
      normData[idx + 3] = 255

      const rough = Math.max(0.55, Math.min(1.0, 0.84 + streak * 0.16 + (seamX || seamY ? 0.12 : 0)))
      const rv = Math.round(rough * 255)
      roughData[idx] = rv
      roughData[idx + 1] = rv
      roughData[idx + 2] = rv
      roughData[idx + 3] = 255
    }
  }

  const profile = detectDeviceProfile()
  const aniso = profile.tier === 'low' || profile.isMobile ? 1 : 4

  const normalMap = new T.DataTexture(normData, size, size, T.RGBAFormat)
  normalMap.wrapS = normalMap.wrapT = T.RepeatWrapping
  normalMap.repeat.set(6, 6)
  normalMap.anisotropy = aniso
  normalMap.needsUpdate = true

  const roughnessMap = new T.DataTexture(roughData, size, size, T.RGBAFormat)
  roughnessMap.wrapS = roughnessMap.wrapT = T.RepeatWrapping
  roughnessMap.repeat.set(6, 6)
  roughnessMap.anisotropy = aniso
  roughnessMap.needsUpdate = true

  cachedMaps = { normalMap, roughnessMap }
  return cachedMaps
}

export function applyArmorPBR(mat, { envIntensity = 1.4, minMetalness = null, maxRoughness = null, normalStrength = 0.22 } = {}) {
  if (!mat || mat.isMeshBasicMaterial) return
  const profile = detectDeviceProfile()
  const isLow = profile.tier === 'low'

  if ('envMapIntensity' in mat) {
    mat.envMapIntensity = isLow ? Math.min(envIntensity, 1.15) : envIntensity
  }
  if (minMetalness != null && typeof mat.metalness === 'number') {
    mat.metalness = Math.max(mat.metalness, minMetalness)
  }
  if (maxRoughness != null && typeof mat.roughness === 'number') {
    mat.roughness = Math.min(mat.roughness, maxRoughness)
  }

  if (!isLow && (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial)) {
    const { normalMap, roughnessMap } = getArmorDetailMaps()
    if (!mat.normalMap) {
      mat.normalMap = normalMap
      mat.normalScale?.set?.(normalStrength, normalStrength)
    }
    if (!mat.roughnessMap) {
      mat.roughnessMap = roughnessMap
    }
    if (mat.isMeshPhysicalMaterial && profile.tier === 'high') {
      mat.clearcoat = Math.max(mat.clearcoat || 0, 0.42)
      mat.clearcoatRoughness = Math.min(mat.clearcoatRoughness ?? 0.22, 0.18)
    }
    mat.needsUpdate = true
  }
}
