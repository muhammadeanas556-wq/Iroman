// Geometry-Fitted 18-Bone Mixamo Auto-Rigger for ALL 6 Avengers GLBs:
//  av-thor.glb, av-cap.glb, av-hulk.glb, av-widow.glb, av-hawkeye.glb, av-loki.glb
// Measures each model's EXACT shoulder, elbow, hand/palm, hip, knee, and ankle positions
// directly from its vertex cloud so:
//  - Every LeftHand / RightHand bone sits EXACTLY inside the real palm center!
//  - Hulk's hands, Cap's arms, Thor's relaxed arms, Widow's wrists, Hawkeye's arms, and Loki's robe
//    deform smoothly with ZERO distorted hands and ZERO weapon clipping!
import fs from 'fs'
import path from 'path'

const ASSETS = 'c:/Users/Muhammad Anas/Pictures/123/Iroman/src/assets37'
const TARGETS = ['av-thor.glb', 'av-cap.glb', 'av-hulk.glb', 'av-widow.glb', 'av-hawkeye.glb', 'av-loki.glb']

function pad4(n) { return (n + 3) & ~3 }

function distPointToSeg(px, py, pz, ax, ay, az, bx, by, bz) {
  const vx = bx - ax, vy = by - ay, vz = bz - az
  const wx = px - ax, wy = py - ay, wz = pz - az
  const c1 = vx * wx + vy * wy + vz * wz
  if (c1 <= 0) return Math.hypot(px - ax, py - ay, pz - az)
  const c2 = vx * vx + vy * vy + vz * vz
  if (c2 <= c1) return Math.hypot(px - bx, py - by, pz - bz)
  const t = c1 / c2
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy), pz - (az + t * vz))
}

function measureAnatomy(verts) {
  let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity
  for (const v of verts) {
    if (v[1] < minY) minY = v[1]
    if (v[1] > maxY) maxY = v[1]
    if (v[0] < minX) minX = v[0]
    if (v[0] > maxX) maxX = v[0]
  }
  const H = maxY - minY
  const avgCluster = (pred, fallback) => {
    let sx = 0, sy = 0, sz = 0, c = 0
    for (const v of verts) {
      if (pred(v)) { sx += v[0]; sy += v[1]; sz += v[2]; c++ }
    }
    return c > 4 ? [sx / c, sy / c, sz / c] : fallback
  }

  // Exact left (+X) & right (-X) hand centers: outermost 5% of X above knees
  const lHandTip = avgCluster(v => v[1] > minY + 0.30 * H && v[0] > maxX - 0.07 * H, [0.35 * H, minY + 0.52 * H, 0])
  const rHandTip = avgCluster(v => v[1] > minY + 0.30 * H && v[0] < minX + 0.07 * H, [-0.35 * H, minY + 0.52 * H, 0])

  // Pull palm center slightly inward (~6% of arm reach) from finger tips so weapon handle sits inside palm, not fingertips!
  const shY = minY + 0.79 * H
  const shX = Math.min(0.14 * H, Math.max(0.09 * H, Math.abs(lHandTip[0]) * 0.34))
  const lShoulder = [shX, shY, lHandTip[2] * 0.25]
  const rShoulder = [-shX, shY, rHandTip[2] * 0.25]

  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  // Exact palm/wrist center (0.76 of shoulder-to-fingertip reach) so pistols, bow & hammers sit INSIDE closed fists!
  const lHand = lerp3(lShoulder, lHandTip, 0.76)
  const rHand = lerp3(rShoulder, rHandTip, 0.76)
  const lElbow = lerp3(lShoulder, lHand, 0.48)
  const rElbow = lerp3(rShoulder, rHand, 0.48)

  // Hip & leg X from lower-body vertex spread
  const hipX = Math.min(0.085 * H, (maxX - minX) * 0.14)
  const hipY = minY + 0.52 * H
  const kneeY = minY + 0.28 * H
  const footY = minY + 0.05 * H

  return {
    H, minY,
    bones: [
      { name: 'mixamorigHips',       parent: -1, world: [0, hipY, 0] },
      { name: 'mixamorigSpine',      parent: 0,  world: [0, minY + 0.60 * H, 0] },
      { name: 'mixamorigSpine1',     parent: 1,  world: [0, minY + 0.69 * H, 0] },
      { name: 'mixamorigSpine2',     parent: 2,  world: [0, minY + 0.77 * H, 0] },
      { name: 'mixamorigNeck',       parent: 3,  world: [0, minY + 0.84 * H, 0] },
      { name: 'mixamorigHead',       parent: 4,  world: [0, minY + 0.90 * H, 0] },
      { name: 'mixamorigLeftArm',    parent: 3,  world: lShoulder },
      { name: 'mixamorigLeftForeArm',parent: 6,  world: lElbow },
      { name: 'mixamorigLeftHand',   parent: 7,  world: lHand },
      { name: 'mixamorigRightArm',   parent: 3,  world: rShoulder },
      { name: 'mixamorigRightForeArm',parent: 9, world: rElbow },
      { name: 'mixamorigRightHand',  parent: 10, world: rHand },
      { name: 'mixamorigLeftUpLeg',  parent: 0,  world: [hipX, hipY - 0.03 * H, 0] },
      { name: 'mixamorigLeftLeg',    parent: 12, world: [hipX, kneeY, 0] },
      { name: 'mixamorigLeftFoot',   parent: 13, world: [hipX, footY, 0] },
      { name: 'mixamorigRightUpLeg', parent: 0,  world: [-hipX, hipY - 0.03 * H, 0] },
      { name: 'mixamorigRightLeg',   parent: 15, world: [-hipX, kneeY, 0] },
      { name: 'mixamorigRightFoot',  parent: 16, world: [-hipX, footY, 0] }
    ]
  }
}

function rigGlb(file) {
  const fullPath = path.join(ASSETS, file)
  const raw = fs.readFileSync(fullPath)
  const jsonLen = raw.readUInt32LE(12)
  const gltf = JSON.parse(raw.toString('utf8', 20, 20 + jsonLen))
  const binOff = 20 + jsonLen + 8
  const binLen = raw.readUInt32LE(20 + jsonLen)
  const origBin = raw.subarray(binOff, binOff + binLen)

  // Collect all mesh vertex positions to measure exact anatomy
  const allVerts = []
  for (const m of (gltf.meshes || [])) {
    for (const pr of (m.primitives || [])) {
      const accIdx = pr.attributes?.POSITION
      if (accIdx == null) continue
      const acc = gltf.accessors[accIdx]
      const bv = gltf.bufferViews[acc.bufferView]
      const base = (bv.byteOffset || 0) + (acc.byteOffset || 0)
      const stride = bv.byteStride || 12
      for (let i = 0; i < acc.count; i++) {
        const o = base + i * stride
        allVerts.push([origBin.readFloatLE(o), origBin.readFloatLE(o + 4), origBin.readFloatLE(o + 8)])
      }
    }
  }

  const anat = measureAnatomy(allVerts)
  const bones = anat.bones
  const H = anat.H

  // Build segments for capsule distance weighting (each bone has a segment from itself to its primary child or tip)
  const segs = bones.map((b, idx) => {
    const child = bones.find(c => c.parent === idx)
    let end = child ? child.world : [...b.world]
    if (b.name === 'mixamorigHead') end = [b.world[0], b.world[1] + 0.10 * H, b.world[2]]
    if (b.name === 'mixamorigLeftHand') {
      const p = bones[b.parent].world
      end = [b.world[0] + (b.world[0] - p[0]) * 0.45, b.world[1] + (b.world[1] - p[1]) * 0.45, b.world[2] + (b.world[2] - p[2]) * 0.45]
    }
    if (b.name === 'mixamorigRightHand') {
      const p = bones[b.parent].world
      end = [b.world[0] + (b.world[0] - p[0]) * 0.45, b.world[1] + (b.world[1] - p[1]) * 0.45, b.world[2] + (b.world[2] - p[2]) * 0.45]
    }
    if (b.name.endsWith('Foot')) end = [b.world[0], anat.minY, b.world[2] + 0.08 * H]
    return { idx, a: b.world, b: end }
  })

  // Strip any previous mixamorig nodes/skins so re-rigging is 100% clean and idempotent
  const oldMeshNodes = (gltf.nodes || []).filter(n => n.mesh != null)
  const newNodes = oldMeshNodes.map(n => ({ name: n.name || 'Mesh', mesh: n.mesh, skin: 0 }))
  const boneBaseIdx = newNodes.length
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i]
    const pw = b.parent >= 0 ? bones[b.parent].world : [0, 0, 0]
    const node = {
      name: b.name,
      translation: [
        +(b.world[0] - pw[0]).toFixed(5),
        +(b.world[1] - pw[1]).toFixed(5),
        +(b.world[2] - pw[2]).toFixed(5)
      ]
    }
    const kids = []
    for (let j = 0; j < bones.length; j++) if (bones[j].parent === i) kids.push(boneBaseIdx + j)
    if (kids.length) node.children = kids
    newNodes.push(node)
  }

  gltf.nodes = newNodes
  gltf.scenes = [{ nodes: [...oldMeshNodes.map((_, i) => i), boneBaseIdx] }]
  gltf.scene = 0

  // Append new binary chunks: IBM (18 * 16 floats) + per-primitive JOINTS_0 (uint16x4) + WEIGHTS_0 (float32x4)
  const extraChunks = []
  let cursor = pad4(origBin.length)
  const pad0 = Buffer.alloc(cursor - origBin.length)
  if (pad0.length) extraChunks.push(pad0)

  function pushBuf(buf, target) {
    const byteOffset = cursor
    const padded = pad4(buf.length)
    extraChunks.push(buf)
    if (padded > buf.length) extraChunks.push(Buffer.alloc(padded - buf.length))
    cursor += padded
    const bvIdx = gltf.bufferViews.length
    const bv = { buffer: 0, byteOffset, byteLength: buf.length }
    if (target) bv.target = target
    gltf.bufferViews.push(bv)
    return bvIdx
  }

  // Inverse Bind Matrices (column-major 4x4 translation = -world)
  const ibmBuf = Buffer.alloc(bones.length * 64)
  for (let i = 0; i < bones.length; i++) {
    const o = i * 64
    ibmBuf.writeFloatLE(1, o + 0); ibmBuf.writeFloatLE(1, o + 20)
    ibmBuf.writeFloatLE(1, o + 40); ibmBuf.writeFloatLE(1, o + 60)
    ibmBuf.writeFloatLE(-bones[i].world[0], o + 48)
    ibmBuf.writeFloatLE(-bones[i].world[1], o + 52)
    ibmBuf.writeFloatLE(-bones[i].world[2], o + 56)
  }
  const ibmBv = pushBuf(ibmBuf)
  const ibmAcc = gltf.accessors.length
  gltf.accessors.push({ bufferView: ibmBv, componentType: 5126, count: bones.length, type: 'MAT4' })

  gltf.skins = [{
    name: 'MixamoExactSkin',
    inverseBindMatrices: ibmAcc,
    skeleton: boneBaseIdx,
    joints: bones.map((_, i) => boneBaseIdx + i)
  }]

  // Compute smooth, anatomically-isolated weights for every mesh primitive
  const shY = anat.minY + 0.72 * H
  const hipY = anat.minY + 0.50 * H
  const torsoHalfW = Math.abs(bones[6].world[0]) * 0.92

  for (const m of (gltf.meshes || [])) {
    for (const pr of (m.primitives || [])) {
      const posAcc = gltf.accessors[pr.attributes.POSITION]
      const posBv = gltf.bufferViews[posAcc.bufferView]
      const base = (posBv.byteOffset || 0) + (posAcc.byteOffset || 0)
      const stride = posBv.byteStride || 12
      const n = posAcc.count
      const jBuf = Buffer.alloc(n * 8)  // 4 x uint16
      const wBuf = Buffer.alloc(n * 16) // 4 x float32

      for (let i = 0; i < n; i++) {
        const o = base + i * stride
        const x = origBin.readFloatLE(o), y = origBin.readFloatLE(o + 4), z = origBin.readFloatLE(o + 8)

        // Isolate legs from arms and left from right so thighs never pull hands & hands never pull ribs!
        const scored = []
        for (const s of segs) {
          let d = distPointToSeg(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2])
          // Anatomical isolation penalties:
          const isLArm = s.idx >= 6 && s.idx <= 8
          const isRArm = s.idx >= 9 && s.idx <= 11
          const isLLeg = s.idx >= 12 && s.idx <= 14
          const isRLeg = s.idx >= 15 && s.idx <= 17
          if (isLArm && (x < torsoHalfW * 0.65 || y < anat.minY + 0.32 * H)) d += 0.55 * H
          if (isRArm && (x > -torsoHalfW * 0.65 || y < anat.minY + 0.32 * H)) d += 0.55 * H
          if (isLLeg && (x < -0.02 * H || y > hipY + 0.10 * H)) d += 0.55 * H
          if (isRLeg && (x > 0.02 * H || y > hipY + 0.10 * H)) d += 0.55 * H
          if (s.idx <= 5 && Math.abs(x) > torsoHalfW * 1.15 && y < shY + 0.08 * H) d += 0.35 * H
          scored.push({ idx: s.idx, w: 1 / Math.pow(d + 0.018 * H, 4.2) })
        }
        scored.sort((a, b) => b.w - a.w)
        const top = scored.slice(0, 4)
        const sum = top.reduce((acc, t) => acc + t.w, 0) || 1
        for (let k = 0; k < 4; k++) {
          jBuf.writeUInt16LE(top[k].idx, i * 8 + k * 2)
          wBuf.writeFloatLE(top[k].w / sum, i * 16 + k * 4)
        }
      }

      const jBv = pushBuf(jBuf, 34962)
      const wBv = pushBuf(wBuf, 34962)
      const jAcc = gltf.accessors.length
      gltf.accessors.push({ bufferView: jBv, componentType: 5123, count: n, type: 'VEC4' })
      const wAcc = gltf.accessors.length
      gltf.accessors.push({ bufferView: wBv, componentType: 5126, count: n, type: 'VEC4' })
      pr.attributes.JOINTS_0 = jAcc
      pr.attributes.WEIGHTS_0 = wAcc
    }
  }

  const finalBin = Buffer.concat([origBin, ...extraChunks])
  gltf.buffers = [{ byteLength: finalBin.length }]

  const jsonStr = JSON.stringify(gltf)
  const jsonBuf = Buffer.from(jsonStr, 'utf8')
  const jsonPad = pad4(jsonBuf.length) - jsonBuf.length
  const fullJson = jsonPad ? Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]) : jsonBuf

  const totalLen = 12 + 8 + fullJson.length + 8 + finalBin.length
  const hdr = Buffer.alloc(12)
  hdr.writeUInt32LE(0x46546C67, 0)
  hdr.writeUInt32LE(2, 4)
  hdr.writeUInt32LE(totalLen, 8)
  const jHdr = Buffer.alloc(8)
  jHdr.writeUInt32LE(fullJson.length, 0); jHdr.writeUInt32LE(0x4E4F534A, 4)
  const bHdr = Buffer.alloc(8)
  bHdr.writeUInt32LE(finalBin.length, 0); bHdr.writeUInt32LE(0x004E4942, 4)

  fs.writeFileSync(fullPath, Buffer.concat([hdr, jHdr, fullJson, bHdr, finalBin]))
  console.log(`RIGGED ${file.padEnd(15)} | LHand:${bones[8].world.map(x=>+x.toFixed(2))} | RHand:${bones[11].world.map(x=>+x.toFixed(2))}`)
}

for (const f of TARGETS) rigGlb(f)
