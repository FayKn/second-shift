const beacon = solid(0x12dce5)
const crystal = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.52 })
const spire = new T.Object3D()
const columnGeo = new T.CylinderGeometry(1, 1, 1, 12)
const courseCache = []
let arena, radius, pillars, shardsAbove, sky, hand, fins, skyline
let bankHeight = 3.6
function groundAt(x, z) {
  return arena.sample(x, z)
}
function ground(pos) {
  return groundAt(pos.x, pos.z)
}
function band(p, r, w, c, y) {
  const ring = mesh(p, new T.RingGeometry(r - w, r, 192), c, 0, y, 0, 1, 1, 1)
  ring.rotation.x = -Math.PI / 2
  return ring
}

function buildCourse(spec) {
  const root = new T.Group(),
    buildings = group(root)
  const { floor, sample } = buildDeck(spec)
  root.add(floor)
  const pillars = [],
    shardsAbove = [],
    fins = [],
    spireRest = []
  const yard = spec === courses[1],
    night = spec === courses[2],
    radius = spec.radius
  const sky = fromStudio(studio.models.Clock)
  const clockDistance = radius + 23
  sky.position.set(0, 0.246 * clockDistance, -clockDistance)
  sky.scale.setScalar(clockDistance / 54)
  root.add(sky)
  const hand = sky.getObjectByName('Seconds')
  const waveBand = band(root, 1, 0.04, beacon, 0.018)
  const skyline = new T.InstancedMesh(stone, new T.MeshStandardMaterial({ flatShading: true }), 60)
  skyline.frustumCulled = false
  skyline.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(skyline)
  const panel = night ? 0x1b2451 : yard ? 0xffdfb8 : white
  const deep = night ? 0x131638 : yard ? 0xb55a45 : 0x84b9d1
  const trim = night ? solid(0x9ca5fd) : yard ? 0x472537 : ink
  const halo = night ? solid(0xff85ed) : yard ? 0xff6008 : 0x93d9ed

  for (let i = 0; i < 60; i++) {
    const a = (i * tau) / 60
    const axis = group(buildings)
    axis.rotation.y = a
    const h = 10 + ((i * 17) % 19)
    const dist = radius + 10 + ((i * 7) % 16)
    if (i > 2 && i < 58) {
      const wall = night ? 0x282356 : yard ? 0xe99373 : 0xb5deec
      box(axis, i % 3 ? wall : panel, 0, h / 2 - 5, -dist, 4.2, h, 4)
      box(axis, deep, 0, h / 2 - 5, 2.03 - dist, 0.27, h, 0.1)
      if (night) {
        for (let j = 0; j < 7; j++) {
          box(axis, (j + i) % 7 ? trim : halo, 0.35, h - 7 - j * 0.99, 2.06 - dist, 2.6, 0.19, 0.04)
        }
        box(axis, trim, 0, h - 4, -dist, 0.16, 3, 0.16)
      }
      if (yard) {
        for (let j = 0; j < 4; j++) box(axis, deep, 0, h - 6 - j * 1.1, 2.1 - dist, 4.2, 0.3, 0.2)
      }
    }
    const distance = dist + 8
    spireRest.push(new V(-distance * Math.sin(a), 12 + ((i * 13) % 14), -distance * Math.cos(a)))
    skyline.setColorAt(i, new T.Color(night ? (i % 4 ? 0xd087ff : 0x50eefa) : i % 4 ? white : ink))
    if (i % 5 !== 0) continue
    for (const s of [-1, 1]) {
      const fin = group(axis, s * 3.1, 0, -radius - 3.4)
      fins.push(fin)
      fin.rotation.z = -s * (yard ? 0.08 : 0.18)
      box(fin, panel, 0, 2, 0, 1.05, 18, 1.6)
      box(fin, trim, 0, 9.28, 0, 1.07, 0.23, 1.63)
      box(fin, beacon, 0, 7, 0.81, 0.19, 3.45, 0.03)
    }
    // The gantries and neon gates sit clear of the playable boundary.
    if (yard && i % 10 === 5) {
      const crane = group(axis, 0, 0, -radius - 8)
      for (const s of [-1, 1]) {
        box(crane, deep, s * 7, 6, 0, 1.5, 26, 2)
        box(crane, trim, s * 7, 12, 1, 1.51, 0.85, 0.15)
        box(crane, white, s * 7, 14, 1, 1.51, 0.85, 0.15)
      }
      box(crane, deep, 0, 18, 0, 23, 1.4, 2.6)
      box(crane, trim, 0, 17.1, 0, 24, 0.34, 2)
      for (let j = -5; j <= 5; j++)
        box(crane, halo, j * 1.9, 18, 1.31, 1, 1.4, 0.15).rotation.z = -0.48
      for (const s of [-1, 1]) box(crane, ink, 1 + s * 2.7, 14, 0, 0.1, 6, 0.1)
      box(crane, trim, 1, 10.6, 0, 6.2, 2.6, 2.6)
      for (let j = -3; j <= 3; j++) box(crane, halo, 1 + j * 0.82, 10.6, 1.31, 0.2, 2.34, 0.1)
    } else if (night && i % 10 === 5) {
      for (const size of [10, 12]) {
        const gate = mesh(
          axis,
          new T.RingGeometry(size - 0.33, size, 6),
          size === 10 ? halo : trim,
          0,
          11,
          -radius - 8,
          1,
          1,
          1,
        )
        gate.rotation.z = 0.52
      }
    }
  }
  for (const [x, z] of spec.cover) {
    const g = group(buildings, x, sample(x, z), z)
    pillars.push(new V(x, 0, z))
    for (const [w, y, h, c] of [
      [1.13, 0.14, 0.28, ink],
      [1, 0.34, 0.12, beacon],
      [1, 1.31, 1.84, panel],
      [1, 2.27, 0.08, trim],
      [1, 2.44, 0.26, panel],
    ])
      mesh(g, columnGeo, c, 0, y, 0, w, h, w)
    shardsAbove.push(gem(g, crystal, 0, 3.66, 0, 0.33, 0.79, 0.33))
    for (let j = 0; j < 4; j++) {
      const stripe = group(g)
      stripe.rotation.y = (j * tau) / 4
      box(stripe, trim, 0, 1.79, 1, 0.065, 0.75, 0.035)
      if (yard) box(stripe, deep, 0, 1.13, 1, 0.52, 0.52, 0.035).rotation.z = 0.785
      if (night) box(stripe, halo, 0, 1, 1, 0.29, 0.45, 0.035)
    }
  }
  batchScenery(buildings, fins, shardsAbove)
  return {
    spec,
    root,
    radius,
    sky,
    hand,
    pillars,
    shardsAbove,
    fins,
    skyline,
    spireRest,
    waveBand,
    floor,
    sample,
  }
}

function setCourse(id) {
  if (!Number.isInteger(id) || !courses[id]) id = 0
  arena?.root.removeFromParent()
  arena = courseCache[id] ??= buildCourse(courses[id])
  ;({ radius, pillars, shardsAbove, sky, hand, fins, skyline } = arena)
  scene.add(arena.root)
  scene.background.set(arena.spec.sky)
  scene.fog.color.set(arena.spec.fog)
  scene.fog.density = arena.spec.density
  moveArena(0)
  $('#courseName').textContent = arena.spec.name
  $('#courseNumber').textContent = 'Arena  0' + (id + 1) + ' / 03'
  for (const [i, b] of [...$('#courses').children].entries())
    b.setAttribute('aria-pressed', String(i === id))
}

const mapPicker = $('#mapPicker')
for (const [id, spec] of courses.entries()) {
  const btn = document.createElement('button')
  btn.innerHTML =
    '<img alt="" src="assets/map' +
    id +
    '.jpg"><span>0' +
    (id + 1) +
    '  /  ' +
    spec.location +
    '</span>' +
    '<strong>' +
    spec.name +
    '</strong><b>' +
    spec.radius * 2 +
    ' m</b><p>' +
    spec.tip +
    '</p>'
  btn.onclick = () => {
    setCourse(id)
    try {
      localStorage.setItem('second-shift.arena', id)
    } catch {}
    mapPicker.close()
  }
  $('#courses').append(btn)
}
$('#chooseMap').onclick = () => {
  mapPicker.showModal()
  $('#courses [aria-pressed=true]').focus()
}
$('#closeMaps').onclick = () => mapPicker.close()
let initialCourse = 0
try {
  initialCourse = Number(localStorage.getItem('second-shift.arena'))
} catch {}
setCourse(initialCourse)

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
  arena.floor.morphTargetInfluences[0] = bankHeight / 6
  const { spireRest, waveBand } = arena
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

// Batch rigid architecture while keeping the animated fins and crystals free.
function batchScenery(buildings, fins, shardsAbove) {
  const batches = new Map()
  buildings.updateMatrixWorld(true)
  buildings.traverse((o) => {
    if (!o.isMesh || fins.includes(o.parent) || shardsAbove.includes(o)) return
    const id = o.geometry.uuid + o.material.uuid
    if (!batches.has(id)) batches.set(id, [])
    batches.get(id).push(o)
  })
  for (const items of batches.values()) {
    if (items.length < 2) continue
    const batch = new T.InstancedMesh(items[0].geometry, items[0].material, items.length)
    items.forEach((item, i) => {
      batch.setMatrixAt(i, item.matrixWorld)
      item.removeFromParent()
    })
    buildings.add(batch)
  }
}
