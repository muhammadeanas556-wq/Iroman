// Build-time GLB optimization utility using @gltf-transform/core & @gltf-transform/functions.
// Usage: node scripts/optimize-models.mjs <input.glb> <output.glb> [--mobile]
// Never runs in the browser bundle; optimizes geometry & animations for desktop and mobile.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, resample, quantize, weld } from '@gltf-transform/functions'

const args = process.argv.slice(2)
if (args.length < 2) {
  console.error('Usage: node scripts/optimize-models.mjs <input.glb> <output.glb> [--mobile]')
  process.exit(1)
}

const [inputPath, outputPath] = args
const mobile = args.includes('--mobile')

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(inputPath)

await doc.transform(
  dedup(),
  prune(),
  resample(),
  weld({ tolerance: mobile ? 0.002 : 0.0005 }),
  quantize()
)

await io.write(outputPath, doc)
console.log(`Optimized ${inputPath} -> ${outputPath} (${mobile ? 'mobile' : 'desktop'})`)
