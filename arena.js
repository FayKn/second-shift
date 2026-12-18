const sky = fromStudio(studio.models.Clock)
sky.position.set(0, 11, -54)
scene.add(sky)
const hand = sky.getObjectByName('Seconds')

// The inside of the dial is flat. Two concentric ramps lead to an elevated
// circuit and four higher banks. Use the same height field for shots and feet.
const radius = 28,
  tau = 2 * Math.PI
const slate = 0x789bb3,
  pale = 0xaccddd,
  beacon = solid(0x12dce5)
const pillars = [],
  shardsAbove = [],
  fins = [],
  bankMeshes = []
const terrace = 2.35
let bankHeight = 3.6
function rise(r, lo, hi) {
  return Math.max(0, Math.min(1, (r - lo) / (hi - lo)))
}
function bankFactor(angle) {
  return rise(Math.abs(Math.cos(angle * 2)), 0.24, 0.84)
}
function groundAt(x, z) {
  const r = Math.hypot(x, z)
  if (r <= 8) return 0
  if (r < 18) return terrace * rise(r, 8, 14)
  return terrace + bankHeight * rise(r, 18, 24) * bankFactor(Math.atan2(z, x))
}
function ground(pos) {
  return groundAt(pos.x, pos.z)
}
function band(p, r, w, c, y) {
  const ring = mesh(p, new T.RingGeometry(r - w, r, 192), c, 0, y, 0, 1, 1, 1)
  ring.rotation.x = -Math.PI / 2
  return ring
}
function lane(inner, outer, color, raised = false, offset = 0) {
  const points = [],
    indices = []
  for (let i = 0; i <= 192; i++) {
    const a = (i * tau) / 192
    for (const r of [inner, outer]) {
      const x = r * Math.cos(a),
        z = r * Math.sin(a)
      const y = raised ? rise(r, 18, 24) * bankFactor(a) : groundAt(x, z)
      points.push(x, y, z)
    }
    const j = i * 2
    if (i) indices.push(j - 2, j, j - 1, j, j + 1, j - 1)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const part = mesh(
    scene,
    geo,
    color,
    0,
    offset + (raised ? terrace : 0),
    0,
    1,
    raised ? bankHeight : 1,
    1,
  )
  if (raised) bankMeshes.push(part)
}
lane(0, 8, white)
lane(8, 14, 0xc0e2f0)
lane(14, 18, white)
lane(18, 24, 0xb7dbe9, true)
lane(24, radius + 0.6, white, true)
for (const r of [8.14, 9, 13.2, 14, 17.92, 18.3, 23.99, 24.3, 27.8]) {
  const raised = r > 18
  lane(r - 0.095, r, r === 14 || r === 23.99 ? ink : slate, raised, 0.018)
}
lane(28, 28.28, glow, true, 0.017)
for (const r of [3.7, 4, 7.9]) band(scene, r, 0.045, slate, 0.003)
band(scene, 4.27, 0.21, ink, 0.006)
band(scene, 1.25, 0.04, glow, 0.003)
const waveBand = band(scene, 1, 0.04, beacon, 0.018)
const crystal = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.52 })
const skyline = new T.InstancedMesh(stone, new T.MeshStandardMaterial({ flatShading: true }), 60)
const spire = new T.Object3D()
const spireRest = []
skyline.frustumCulled = false
skyline.instanceMatrix.setUsage(T.DynamicDrawUsage)
for (let i = 0; i < 60; i++) {
  const a = (i * tau) / 60
  const axis = group(scene)
  axis.rotation.y = a
  const main = i % 5 === 0
  box(
    axis,
    main ? ink : slate,
    0,
    terrace + 0.01,
    -16.8,
    main ? 0.19 : 0.075,
    0.012,
    main ? 1.36 : 0.6,
  )
  // Lane dividers and two rows of launch arrows along the inner slope.
  if (i % 2 === 0) {
    box(axis, slate, 0, terrace / 2 + 0.018, -11, 0.034, 0.014, Math.hypot(6, terrace)).rotation.x =
      Math.atan2(terrace, 6)
  }
  if (main) {
    box(axis, pale, 0, 0.001, -6, 0.032, 0.002, 3.8)
    box(axis, glow, 0, 0.009, -4.88, 0.124, 0.015, 0.52)
    const slope = group(axis, 0, terrace / 2, -11)
    slope.rotation.x = Math.atan2(terrace, 6)
    for (const s of [-1, 1]) {
      for (const z of [-1.4, -0.78]) {
        box(slope, glow, s * 0.45, 0.036, z, 1.04, 0.024, 0.185).rotation.y = -s * 0.48
      }
      const fin = group(axis, s * 3.1, 0, -31)
      fins.push(fin)
      fin.rotation.z = -s * 0.18
      box(fin, white, 0, 2, 0, 1.05, 18, 1.6)
      box(fin, ink, 0, 9.28, 0, 1.07, 0.23, 1.63)
      box(fin, beacon, 0, 7, 0.81, 0.19, 3.45, 0.03)
    }
  }
  const h = 7 + ((i * 17) % 19)
  const dist = 37 + ((i * 7) % 16)
  if (i > 2 && i < 58) {
    box(axis, i % 3 ? 0xb5deec : white, 0, h / 2 - 5, -dist, 3.8, h, 4)
    box(axis, 0x84b9d1, 0, h / 2 - 5, 2.02 - dist, 0.27, h, 0.1)
  }
  const distance = dist + 8
  spireRest.push(new V(-distance * Math.sin(a), 9 + ((i * 13) % 14), -distance * Math.cos(a)))
  skyline.setColorAt(i, new T.Color(i % 4 ? white : ink))
}
// Keep the playable outer banks on a smooth eight-beat cycle. The skyline
// and floating crystals accent individual kicks without shaking the camera.
function moveArena(beats, timing, style) {
  const phase = beats - Math.floor(beats)
  const info = timing?.current
  const blend = (key) => (info ? info[key] + (timing.next[key] - info[key]) * phase : 0.5)
  const power = info?.energy ?? 0.5
  const decay = timing && timing.phase >= 0 ? (1 - phase) ** 3 : 0
  const pulse = decay * (info?.onset ?? 1) * (info?.visuals?.pulse ?? style?.pulse ?? 1)
  // Hold a larger silhouette on sustained bass. Kicks can land anywhere,
  // while the beat accent stays visible even under a continuous bass line.
  const gain = info?.visuals?.bass ?? style?.bass ?? 1
  const bass = (timing?.bassLevel ?? 0) * gain
  const impact = Math.min(1.5, Math.max((timing?.bassHit ?? 0) * gain, bass * decay * 1.2))
  const swell = 0.48 * bass + 0.9 * impact
  const lift = style?.lift ?? 1
  const liftNow = info?.visuals?.lift ?? lift
  const liftNext = timing?.next.visuals?.lift ?? lift
  beacon.color.set(info?.visuals?.accent ?? style?.accent ?? '#12dce5')
  crystal.color.copy(beacon.color).multiplyScalar(0.55)
  crystal.emissive.copy(beacon.color).multiplyScalar(0.12 + impact * 0.45)
  skyline.material.emissive.copy(beacon.color).multiplyScalar(0.16 * swell)
  beacon.color.multiplyScalar(0.52 + blend('treble') * 0.62 + 0.4 * pulse + 0.6 * impact)
  bankHeight = 3.6 - 0.82 * (liftNow + (liftNext - liftNow) * phase) * Math.cos((beats * tau) / 8)
  for (const lane of bankMeshes) lane.scale.y = bankHeight
  fins.forEach((fin, i) => {
    fin.position.y =
      (1 + power * 0.65) * Math.sin((beats * tau) / 8 + i * 0.55) +
      (i % 2 ? 0.9 : 1.55) * (0.6 * pulse + 0.95 * impact + 0.3 * bass)
  })
  shardsAbove.forEach((shard, i) => {
    const width = 0.33 * (1 + swell)
    const height = 0.79 + 0.43 * swell
    shard.scale.set(width, height, width)
    // Raise the center as the crystal grows to clear the solid pillar cap.
    shard.position.y = 2.98 + height + 0.32 * pulse + 0.24 * Math.cos(i + (beats * tau) / 4)
    shard.rotation.y = beats * 0.36 + i
  })
  // Animate the entire skyline in a single draw call.
  spireRest.forEach((pos, i) => {
    const a = (i * tau) / spireRest.length
    const size = 1 + swell * (i % 4 ? 0.65 : 1.1)
    spire.position.copy(pos)
    spire.position.y += (i % 2 ? 1 : -1) * (1.7 * impact + 0.55 * bass)
    spire.rotation.set(0, a, a + 0.2 * swell, 'YXZ')
    spire.scale.set(0.46 * size, 1.64 * size, 0.55 * size)
    spire.updateMatrix()
    skyline.setMatrixAt(i, spire.matrix)
  })
  skyline.instanceMatrix.needsUpdate = true
  const size = 1 + 6.85 * ((beats / 2) % 1)
  waveBand.scale.set(size, size, 1)
}
// Low-poly pylons have circular collision volumes for both actors and bullets.
const columnGeo = new T.CylinderGeometry(1, 1, 1, 12)
for (let i = 0; i < 12; i++) {
  const a = ((i + 0.5) * tau) / 12,
    r = i % 2 ? 16 : 6.4
  const g = group(scene, r * Math.sin(a), 0, -r * Math.cos(a))
  g.position.y = ground(g.position)
  pillars.push(new V(g.position.x, 0, g.position.z))
  band(g, 1.76, 0.05, slate, 0.009)
  for (const [w, y, h, c] of [
    [1.13, 0.14, 0.28, ink],
    [1, 0.34, 0.12, beacon],
    [1, 1.31, 1.84, white],
    [1, 2.27, 0.08, ink],
    [1, 2.44, 0.26, white],
  ]) {
    mesh(g, columnGeo, c, 0, y, 0, w, h, w)
  }
  const shard = gem(g, crystal, 0, 3.66, 0, 0.33, 0.79, 0.33)
  shardsAbove.push(shard)
  shard.rotation.y = a
  for (let j = 0; j < 4; j++) {
    const stripe = group(g)
    stripe.rotation.y = (j * tau) / 4
    box(stripe, ink, 0, 1.79, 1, 0.065, 0.75, 0.035)
  }
}
const shadowMat = new T.MeshBasicMaterial({
  color: 0x416898,
  transparent: true,
  opacity: 0.36,
  depthWrite: false,
})
const disk = new T.CircleGeometry(1, 24)
function shadow(parent, w, d) {
  const o = mesh(parent, disk, shadowMat, 0.14, 0.024, -0.1, w, d, 1)
  o.rotation.x = -Math.PI / 2
  return o
}
shadow(hero, 0.56, 0.27)
const debris = Array.from({ length: 43 }, (_, i) => {
  const f = gem(
    scene,
    i % 3 ? red : ink,
    (Math.random() - 0.5) * 8,
    Math.random() * 5,
    -3 - Math.random() * 8,
    0.027,
    0.03,
    0.05 + Math.random() * 0.17,
  )
  f.rotation.set(Math.random() * 6, Math.random() * 6, 0)
  return f
})

// Batch the static architecture by material and geometry. Keep collision anchors
// in world coordinates and the animated clock and character in their own groups.
function batchScenery() {
  const batches = new Map()
  scene.updateMatrixWorld(true)
  for (const root of scene.children) {
    if (
      bankMeshes.includes(root) ||
      root === waveBand ||
      root === hero ||
      root === camera ||
      root === sky ||
      debris.includes(root)
    )
      continue
    root.traverse((o) => {
      if (!o.isMesh || fins.includes(o.parent) || shardsAbove.includes(o)) return
      const id = o.geometry.uuid + o.material.uuid
      if (!batches.has(id)) batches.set(id, [])
      batches.get(id).push(o)
    })
  }
  for (const items of batches.values()) {
    if (items.length < 2) continue
    const batch = new T.InstancedMesh(items[0].geometry, items[0].material, items.length)
    items.forEach((item, i) => {
      batch.setMatrixAt(i, item.matrixWorld)
      item.removeFromParent()
    })
    scene.add(batch)
  }
}
batchScenery()
scene.add(skyline)
