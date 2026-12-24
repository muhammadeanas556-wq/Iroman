// Geometry-Fitted 18-Bone Mixamo Auto-Rigger for all 13 Humanoid Sculpted Monster GLBs!
// Gives every humanoid monster (Doomreaver, Forest Golem, Ironvex, Umbraxon, Auric, Void Nemesis,
// Aetherion, Protector, Nyxarion, Hellforged, Malgorath, Rhaum, Ignaroth) REAL animated legs, knees,
// shoulders, arms, weapon swing & torso movement — ZERO rigid statue sliding!
import fs from 'fs'
import path from 'path'

const ASSETS = 'c:/Users/Muhammad Anas/Pictures/123/Iroman/src/assets37'
const TARGETS = [
  'mon-doomreaver.glb', 'mon-forest-golem.glb', 'mon-ironvex.glb', 'mon-umbraxon.glb',
  'mon-auric.glb', 'mon-void.glb', 'mon-aetherion.glb', 'mon-protector.glb',
  'mon-nyxarion.glb', 'mon-hellforged.glb', 'mon-malgorath.glb', 'mon-rhaum.glb', 'mon-ignaroth.glb'
]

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

function rigMonster(file) {
  const fullPath = path.join(ASSETS, file)
  if (!fs.existsSync(fullPath)) return
  const raw = fs.readFileSync(fullPath)
  const jsonLen = raw.readUInt32LE(12)
  const gltf = JSON.parse(raw.toString('utf8', 20, 20 + jsonLen))
  const binOff = 20 + jsonLen + 8
  const binLen = raw.readUInt32LE(20 + jsonLen)
  const origBin = raw.subarray(binOff, binOff + binLen)

  // Measure bounds from POSITION accessors
  let minY = Infinity, maxY = -Infinity, minX = Infinity, maxX = -Infinity
  for (const m of (gltf.meshes || [])) for (const pr of (m.primitives || [])) {
    const acc = gltf.accessors[pr.attributes?.POSITION]
    if (!acc?.min || !acc?.max) continue
    if (acc.min[1] < minY) minY = acc.min[1]
    if (acc.max[1] > maxY) maxY = acc.max[1]
    if (acc.min[0] < minX) minX = acc.min[0]
    if (acc.max[0] > maxX) maxX = acc.max[0]
  }
  const H = maxY - minY
  if (!isFinite(H) || H < 0.2) return

  const shY = minY + 0.76 * H
  const shX = Math.min(0.22 * H, (maxX - minX) * 0.24)
  const handX = Math.min(0.42 * H, (maxX - minX) * 0.42)
  const elbowX = (shX + handX) * 0.5
  const elbowY = minY + 0.62 * H
  const handY = minY + 0.48 * H
  const hipX = Math.min(0.11 * H, (maxX - minX) * 0.14)
  const hipY = minY + 0.50 * H
  const kneeY = minY + 0.26 * H
  const footY = minY + 0.04 * H

  const bones = [
    { name: 'mixamorigHips',        parent: -1, world: [0, hipY, 0] },
    { name: 'mixamorigSpine',       parent: 0,  world: [0, minY + 0.59 * H, 0] },
    { name: 'mixamorigSpine1',      parent: 1,  world: [0, minY + 0.68 * H, 0] },
    { name: 'mixamorigSpine2',      parent: 2,  world: [0, shY, 0] },
    { name: 'mixamorigNeck',        parent: 3,  world: [0, minY + 0.84 * H, 0] },
    { name: 'mixamorigHead',        parent: 4,  world: [0, minY + 0.90 * H, 0] },
    { name: 'mixamorigLeftArm',     parent: 3,  world: [shX, shY, 0] },
    { name: 'mixamorigLeftForeArm', parent: 6,  world: [elbowX, elbowY, 0] },
    { name: 'mixamorigLeftHand',    parent: 7,  world: [handX, handY, 0] },
    { name: 'mixamorigRightArm',    parent: 3,  world: [-shX, shY, 0] },
    { name: 'mixamorigRightForeArm',parent: 9,  world: [-elbowX, elbowY, 0] },
    { name: 'mixamorigRightHand',   parent: 10, world: [-handX, handY, 0] },
    { name: 'mixamorigLeftUpLeg',   parent: 0,  world: [hipX, hipY - 0.03 * H, 0] },
    { name: 'mixamorigLeftLeg',     parent: 12, world: [hipX, kneeY, 0] },
    { name: 'mixamorigLeftFoot',    parent: 13, world: [hipX, footY, 0] },
    { name: 'mixamorigRightUpLeg',  parent: 0,  world: [-hipX, hipY - 0.03 * H, 0] },
    { name: 'mixamorigRightLeg',    parent: 15, world: [-hipX, kneeY, 0] },
    { name: 'mixamorigRightFoot',   parent: 16, world: [-hipX, footY, 0] }
  ]

  const segs = bones.map((b, idx) => {
    const child = bones.find(c => c.parent === idx)
    let end = child ? child.world : [...b.world]
    if (b.name === 'mixamorigHead') end = [0, maxY, 0]
    if (b.name === 'mixamorigLeftHand') end = [handX + 0.12 * H, handY - 0.08 * H, 0]
    if (b.name === 'mixamorigRightHand') end = [-handX - 0.12 * H, handY - 0.08 * H, 0]
    if (b.name.endsWith('Foot')) end = [b.world[0], minY, 0.06 * H]
    return { idx, a: b.world, b: end }
  })

  const oldMeshNodes = (gltf.nodes || []).filter(n => n.mesh != null)
  const newNodes = oldMeshNodes.map(n => ({ name: n.name || 'MonsterMesh', mesh: n.mesh, skin: 0 }))
  const boneBase = newNodes.length
  for (let i = 0; i < bones.length; i++) {
    const b = bones[i], pw = b.parent >= 0 ? bones[b.parent].world : [0, 0, 0]
    const node = { name: b.name, translation: [+(b.world[0]-pw[0]).toFixed(5), +(b.world[1]-pw[1]).toFixed(5), +(b.world[2]-pw[2]).toFixed(5)] }
    const kids = []; for (let j = 0; j < bones.length; j++) if (bones[j].parent === i) kids.push(boneBase + j)
    if (kids.length) node.children = kids
    newNodes.push(node)
  }
  gltf.nodes = newNodes
  gltf.scenes = [{ nodes: [...oldMeshNodes.map((_, i) => i), boneBase] }]
  gltf.scene = 0

  const extra = []
  let cursor = pad4(origBin.length)
  if (cursor > origBin.length) extra.push(Buffer.alloc(cursor - origBin.length))
  function pushBuf(buf, target) {
    const byteOffset = cursor, padded = pad4(buf.length)
    extra.push(buf)
    if (padded > buf.length) extra.push(Buffer.alloc(padded - buf.length))
    cursor += padded
    const bvIdx = gltf.bufferViews.length
    const bv = { buffer: 0, byteOffset, byteLength: buf.length }
    if (target) bv.target = target
    gltf.bufferViews.push(bv)
    return bvIdx
  }

  const ibmBuf = Buffer.alloc(bones.length * 64)
  for (let i = 0; i < bones.length; i++) {
    const o = i * 64
    ibmBuf.writeFloatLE(1, o); ibmBuf.writeFloatLE(1, o+20); ibmBuf.writeFloatLE(1, o+40); ibmBuf.writeFloatLE(1, o+60)
    ibmBuf.writeFloatLE(-bones[i].world[0], o+48); ibmBuf.writeFloatLE(-bones[i].world[1], o+52); ibmBuf.writeFloatLE(-bones[i].world[2], o+56)
  }
  const ibmBv = pushBuf(ibmBuf)
  const ibmAcc = gltf.accessors.length
  gltf.accessors.push({ bufferView: ibmBv, componentType: 5126, count: bones.length, type: 'MAT4' })
  gltf.skins = [{ name: 'MonsterSkin', inverseBindMatrices: ibmAcc, skeleton: boneBase, joints: bones.map((_, i) => boneBase + i) }]

  const torsoW = shX * 0.9
  for (const m of (gltf.meshes || [])) for (const pr of (m.primitives || [])) {
    const posAcc = gltf.accessors[pr.attributes.POSITION]
    const posBv = gltf.bufferViews[posAcc.bufferView]
    const base = (posBv.byteOffset || 0) + (posAcc.byteOffset || 0)
    const stride = posBv.byteStride || 12
    const n = posAcc.count
    const jBuf = Buffer.alloc(n * 8), wBuf = Buffer.alloc(n * 16)
    for (let i = 0; i < n; i++) {
      const o = base + i * stride
      const x = origBin.readFloatLE(o), y = origBin.readFloatLE(o+4), z = origBin.readFloatLE(o+8)
      const scored = []
      for (const s of segs) {
        let d = distPointToSeg(x, y, z, s.a[0], s.a[1], s.a[2], s.b[0], s.b[1], s.b[2])
        if (s.idx >= 6 && s.idx <= 8 && (x < torsoW * 0.6 || y < minY + 0.30 * H)) d += 0.55 * H
        if (s.idx >= 9 && s.idx <= 11 && (x > -torsoW * 0.6 || y < minY + 0.30 * H)) d += 0.55 * H
        if (s.idx >= 12 && s.idx <= 14 && (x < -0.02 * H || y > hipY + 0.08 * H)) d += 0.55 * H
        if (s.idx >= 15 && s.idx <= 17 && (x > 0.02 * H || y > hipY + 0.08 * H)) d += 0.55 * H
        scored.push({ idx: s.idx, w: 1 / Math.pow(d + 0.02 * H, 4.0) })
      }
      scored.sort((a, b) => b.w - a.w)
      const top = scored.slice(0, 4)
      const sum = top.reduce((a, t) => a + t.w, 0) || 1
      for (let k = 0; k < 4; k++) {
        jBuf.writeUInt16LE(top[k].idx, i * 8 + k * 2)
        wBuf.writeFloatLE(top[k].w / sum, i * 16 + k * 4)
      }
    }
    const jBv = pushBuf(jBuf, 34962), wBv = pushBuf(wBuf, 34962)
    const jAcc = gltf.accessors.length; gltf.accessors.push({ bufferView: jBv, componentType: 5123, count: n, type: 'VEC4' })
    const wAcc = gltf.accessors.length; gltf.accessors.push({ bufferView: wBv, componentType: 5126, count: n, type: 'VEC4' })
    pr.attributes.JOINTS_0 = jAcc; pr.attributes.WEIGHTS_0 = wAcc
  }

  // Compact unreferenced bufferViews
  const finalBinRaw = Buffer.concat([origBin, ...extra])
  const usedAcc = new Set()
  for (const m of (gltf.meshes || [])) for (const pr of (m.primitives || [])) {
    if (pr.indices != null) usedAcc.add(pr.indices)
    for (const v of Object.values(pr.attributes || {})) usedAcc.add(v)
  }
  for (const s of (gltf.skins || [])) if (s.inverseBindMatrices != null) usedAcc.add(s.inverseBindMatrices)
  const usedBV = new Set()
  for (const ai of usedAcc) if (gltf.accessors[ai]?.bufferView != null) usedBV.add(gltf.accessors[ai].bufferView)
  for (const img of (gltf.images || [])) if (img.bufferView != null) usedBV.add(img.bufferView)
  const bvMap = new Map(), newBVs = [], chunks = []
  let c2 = 0
  for (const oldIdx of [...usedBV].sort((a,b)=>a-b)) {
    const bv = gltf.bufferViews[oldIdx]
    const slice = finalBinRaw.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)
    bvMap.set(oldIdx, newBVs.length)
    newBVs.push({ ...bv, buffer: 0, byteOffset: c2, byteLength: slice.length })
    chunks.push(slice)
    const pad = pad4(slice.length) - slice.length
    if (pad) chunks.push(Buffer.alloc(pad))
    c2 += pad4(slice.length)
  }
  for (const ai of usedAcc) if (gltf.accessors[ai]?.bufferView != null) gltf.accessors[ai].bufferView = bvMap.get(gltf.accessors[ai].bufferView)
  for (const img of (gltf.images || [])) if (img.bufferView != null) img.bufferView = bvMap.get(img.bufferView)
  gltf.bufferViews = newBVs
  const finalBin = Buffer.concat(chunks)
  gltf.buffers = [{ byteLength: finalBin.length }]

  const jBuf = Buffer.from(JSON.stringify(gltf), 'utf8')
  const jPad = pad4(jBuf.length) - jBuf.length
  const fullJ = jPad ? Buffer.concat([jBuf, Buffer.alloc(jPad, 0x20)]) : jBuf
  const hdr = Buffer.alloc(12)
  hdr.writeUInt32LE(0x46546C67, 0); hdr.writeUInt32LE(2, 4); hdr.writeUInt32LE(12 + 8 + fullJ.length + 8 + finalBin.length, 8)
  const jH = Buffer.alloc(8); jH.writeUInt32LE(fullJ.length, 0); jH.writeUInt32LE(0x4E4F534A, 4)
  const bH = Buffer.alloc(8); bH.writeUInt32LE(finalBin.length, 0); bH.writeUInt32LE(0x004E4942, 4)
  fs.writeFileSync(fullPath, Buffer.concat([hdr, jH, fullJ, bH, finalBin]))
  console.log(`RIGGED ${file.padEnd(22)} ${(finalBin.length/1024).toFixed(0)}KB`)
}

for (const f of TARGETS) rigMonster(f)
