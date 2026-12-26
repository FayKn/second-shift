const beacon = finishes['IT pulse']
const crystal = new T.MeshStandardMaterial({ flatShading: true, roughness: 0.52 })
const spire = new T.Object3D()
const columnGeo = new T.CylinderGeometry(1, 1, 1, 12)
const courseCache = []
let _accentKey = ''
const _accentColor = new T.Color('#12dce5')
let arena, radius, pillars, pillarHeights, shardsAbove, fins, skyline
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
  const waveBand = band(root, 1, 0.04, beacon, 0.018)
  const skyline = new T.InstancedMesh(stone, new T.MeshStandardMaterial({ flatShading: true }), 60)
  skyline.frustumCulled = false
  skyline.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(skyline)
  const panel = night ? 0x1b2451 : yard ? 0xffdfb8 : white
  const deep = night ? 0x131638 : yard ? 0xb55a45 : 0x84b9d1
  const trim = night ? solid(0x9ca5fd) : yard ? 0x472537 : ink
  const halo = night ? solid(0xff85ed) : yard ? 0xff6008 : 0x93d9ed
  const matOf = (c) =>
    typeof c == 'object'
      ? c
      : (mats[c] ??= new T.MeshStandardMaterial({ color: c, flatShading: true }))
  const finPartSpecs = [
    [matOf(panel), 0, 2, 0, 1.05, 18, 1.6],
    [matOf(trim), 0, 9.28, 0, 1.07, 0.23, 1.63],
    [matOf(beacon), 0, 7, 0.81, 0.19, 3.45, 0.03],
  ]
  const finMeshes = finPartSpecs.map(([mat]) => {
    const inst = new T.InstancedMesh(cube, mat, 24)
    inst.frustumCulled = false
    inst.matrixAutoUpdate = false
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(inst)
    return inst
  })
  const finBaseY = finMeshes.map(() => new Float32Array(24))
  const finAxisTmp = new T.Group(),
    finTmp = new T.Group(),
    finBoxTmp = new T.Object3D()
  finAxisTmp.add(finTmp)
  finTmp.add(finBoxTmp)
  let finIdx = 0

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
    finAxisTmp.rotation.y = a
    for (const s of [-1, 1]) {
      finTmp.position.set(s * 3.1, 0, -radius - 9.5)
      finTmp.rotation.set(0, 0, -s * (yard ? 0.08 : 0.18))
      for (let p = 0; p < finPartSpecs.length; p++) {
        const [, bx, by, bz, bw, bh, bd] = finPartSpecs[p]
        finBoxTmp.position.set(bx, by, bz)
        finBoxTmp.scale.set(bw, bh, bd)
        finAxisTmp.updateMatrixWorld(true)
        finMeshes[p].setMatrixAt(finIdx, finBoxTmp.matrixWorld)
        finBaseY[p][finIdx] = finBoxTmp.matrixWorld.elements[13]
      }
      fins.push({ position: new V(0, 0, 0) })
      finIdx++
    }
    // The gantries and neon gates sit clear of the playable boundary.
    if (yard && i % 10 === 5) {
      const crane = group(axis, 0, 0, -radius - 11)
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
          -radius - 11,
          1,
          1,
          1,
        )
        gate.rotation.z = 0.52
      }
    }
  }
  const office = furnishOffice(buildings, spec)
  const shardMesh = new T.InstancedMesh(stone, crystal, spec.cover.length)
  shardMesh.frustumCulled = false
  shardMesh.matrixAutoUpdate = false
  shardMesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(shardMesh)
  for (const [x, z] of spec.cover) {
    const baseY = sample(x, z)
    const g = group(buildings, x, baseY, z)
    pillars.push(new V(x, 0, z))
    const rotY = Math.atan2(-x, -z)
    g.rotation.y = rotY
    g.add(office.cabinet.clone())
    shardsAbove.push({
      baseX: x,
      baseY,
      baseZ: z,
      baseRotY: rotY,
      position: new V(0, 3.66, 0),
      scale: new V(0.33, 0.79, 0.33),
      rotation: { y: 0 },
    })
  }
  const pHeights = new Float32Array(pillars.length)
  for (let i = 0; i < pillars.length; i++) pHeights[i] = sample(pillars[i].x, pillars[i].z)
  batchScenery(buildings)
  buildings.matrixAutoUpdate = false
  buildings.updateMatrix()
  root.matrixAutoUpdate = false
  root.updateMatrix()
  return {
    spec,
    office,
    root,
    radius,
    pillars,
    pillarHeights: pHeights,
    shardsAbove,
    shardMesh,
    fins,
    finMeshes,
    finBaseY,
    skyline,
    spireRest,
    motion: {},
    waveBand,
    floor,
    sample,
  }
}

function setCourse(id) {
  if (!Number.isInteger(id) || !courses[id]) id = 0
  arena?.root.removeFromParent()
  arena = courseCache[id] ??= buildCourse(courses[id])
  ;({ radius, pillars, pillarHeights, shardsAbove, fins, skyline } = arena)
  scene.add(arena.root)
  scene.background.set(arena.spec.sky)
  scene.fog.color.set(arena.spec.fog)
  scene.fog.density = arena.spec.density
  document.body?.style.setProperty('--map-accent', arena.spec.accent)
  moveArena(0)
  $('#courseName').textContent = arena.spec.name
  $('#coursePhoto').src = 'assets/map' + id + '.jpg'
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
  const treble = info ? info.treble + (timing.next.treble - info.treble) * phase : 0.5
  const power = info?.energy ?? 0.5
  const decay = timing && timing.phase >= 0 ? (1 - phase) ** 3 : 0
  const pulse = decay * (info?.onset ?? 1) * (info?.visuals?.pulse ?? style?.pulse ?? 1)
  // Hold a larger silhouette on sustained bass. Kicks can land anywhere,
  // while the beat accent stays visible even under a continuous bass line.
  const gain = info?.visuals?.bass ?? style?.bass ?? 1
  const bass = (timing?.bassLevel ?? 0) * gain
  const impact = Math.min(1.5, Math.max((timing?.bassHit ?? 0) * gain, bass * decay * 1.2))
  arena.office.sync(beats, pulse, impact)
  const swell = 0.48 * bass + 0.9 * impact
  const lift = style?.lift ?? 1
  const liftNow = info?.visuals?.lift ?? lift
  const liftNext = timing?.next.visuals?.lift ?? lift
  const accentHex = info?.visuals?.accent ?? style?.accent ?? '#12dce5'
  if (accentHex !== _accentKey) {
    _accentKey = accentHex
    _accentColor.set(accentHex)
  }
  beacon.color.copy(_accentColor)
  crystal.color.copy(beacon.color).multiplyScalar(0.55)
  crystal.emissive.copy(beacon.color).multiplyScalar(0.12 + impact * 0.45)
  skyline.material.emissive.copy(beacon.color).multiplyScalar(0.16 * swell)
  beacon.color.multiplyScalar(0.52 + treble * 0.62 + 0.4 * pulse + 0.6 * impact)
  bankHeight = 3.6 - 0.82 * (liftNow + (liftNext - liftNow) * phase) * Math.cos((beats * tau) / 8)
  arena.floor.morphTargetInfluences[0] = bankHeight / 6
  // The menu and paused scenes still animate the character, but often have
  // identical scenery. Keep each course's instance buffers until they change.
  const { motion, spireRest, waveBand, finMeshes, finBaseY, shardMesh } = arena
  const sameBass = motion.bass === bass && motion.impact === impact
  if (sameBass && motion.beats === beats && motion.power === power && motion.pulse === pulse) return
  motion.beats = beats
  motion.power = power
  motion.pulse = pulse
  motion.bass = bass
  motion.impact = impact
  const size = 1 + 6.85 * ((beats / 2) % 1)
  waveBand.scale.set(size, size, 1)
  const finBeat = (beats * tau) / 8
  const finAmp = 1 + power * 0.65
  const finKick = 0.6 * pulse + 0.95 * impact + 0.3 * bass
  const fm0 = finMeshes[0].instanceMatrix.array,
    fm1 = finMeshes[1].instanceMatrix.array,
    fm2 = finMeshes[2].instanceMatrix.array
  const fb0 = finBaseY[0],
    fb1 = finBaseY[1],
    fb2 = finBaseY[2]
  for (let i = 0; i < fins.length; i++) {
    const y = finAmp * Math.sin(finBeat + i * 0.55) + (i & 1 ? 0.9 : 1.55) * finKick
    fins[i].position.y = y
    const off = i * 16 + 13
    fm0[off] = fb0[i] + y
    fm1[off] = fb1[i] + y
    fm2[off] = fb2[i] + y
  }
  finMeshes[0].instanceMatrix.needsUpdate = true
  finMeshes[1].instanceMatrix.needsUpdate = true
  finMeshes[2].instanceMatrix.needsUpdate = true

  const shardW = 0.33 * (1 + swell)
  const shardH = 0.79 + 0.43 * swell
  const shardBaseLift = 2.98 + shardH + 0.32 * pulse
  const shardPhase = (beats * tau) / 4
  const sm = shardMesh.instanceMatrix.array
  for (let i = 0; i < shardsAbove.length; i++) {
    const shard = shardsAbove[i]
    const sy = shardBaseLift + 0.24 * Math.cos(i + shardPhase)
    const ry = beats * 0.36 + i
    shard.scale.set(shardW, shardH, shardW)
    shard.position.y = sy
    shard.rotation.y = ry
    const a = shard.baseRotY + ry
    const ca = Math.cos(a) * shardW,
      sa = Math.sin(a) * shardW
    const o = i * 16
    sm[o] = ca
    sm[o + 1] = 0
    sm[o + 2] = -sa
    sm[o + 3] = 0
    sm[o + 4] = 0
    sm[o + 5] = shardH
    sm[o + 6] = 0
    sm[o + 7] = 0
    sm[o + 8] = sa
    sm[o + 9] = 0
    sm[o + 10] = ca
    sm[o + 11] = 0
    sm[o + 12] = shard.baseX
    sm[o + 13] = shard.baseY + sy
    sm[o + 14] = shard.baseZ
    sm[o + 15] = 1
  }
  shardMesh.instanceMatrix.needsUpdate = true

  // Only bass and impact affect the skyline transforms.
  if (sameBass) return
  const skyLen = spireRest.length
  const skyKick = 1.7 * impact + 0.55 * bass
  for (let i = 0; i < skyLen; i++) {
    const pos = spireRest[i]
    const a = (i * tau) / skyLen
    const size = 1 + swell * (i & 3 ? 0.65 : 1.1)
    spire.position.set(pos.x, pos.y + (i & 1 ? skyKick : -skyKick), pos.z)
    spire.rotation.set(0, a, a + 0.2 * swell, 'YXZ')
    spire.scale.set(0.46 * size, 1.64 * size, 0.55 * size)
    spire.updateMatrix()
    skyline.setMatrixAt(i, spire.matrix)
  }
  skyline.instanceMatrix.needsUpdate = true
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
const debrisCount = 43
const debrisMesh = new T.InstancedMesh(
  stone,
  new T.MeshStandardMaterial({ flatShading: true }),
  debrisCount,
)
debrisMesh.frustumCulled = false
debrisMesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
scene.add(debrisMesh)
const debrisData = Array.from({ length: debrisCount }, (_, i) => {
  const d = {
    x: (Math.random() - 0.5) * 8,
    y: Math.random() * 5,
    z: -3 - Math.random() * 8,
    rx: Math.random() * 6,
    ry: Math.random() * 6,
    sx: 0.027,
    sy: 0.03,
    sz: 0.05 + Math.random() * 0.17,
  }
  debrisMesh.setColorAt(i, new T.Color(i % 3 ? red : ink))
  return d
})
const debris = [debrisMesh]
function animateDebris() {
  for (let i = 0; i < debrisData.length; i++) {
    const d = debrisData[i]
    d.ry += 0.004
    spire.position.set(d.x, d.y, d.z)
    spire.rotation.set(d.rx, d.ry, 0, 'XYZ')
    spire.scale.set(d.sx, d.sy, d.sz)
    spire.updateMatrix()
    debrisMesh.setMatrixAt(i, spire.matrix)
  }
  debrisMesh.instanceMatrix.needsUpdate = true
}
animateDebris()

// Batch rigid architecture and prune empty wrapper groups so the scene graph stays compact.
function batchScenery(buildings) {
  const batches = new Map()
  buildings.updateMatrixWorld(true)
  buildings.traverse((o) => {
    if (!o.isMesh) return
    const id = o.geometry.uuid + o.material.uuid
    if (!batches.has(id)) batches.set(id, [])
    batches.get(id).push(o)
  })
  for (const items of batches.values()) {
    if (items.length < 2) {
      items[0].matrixAutoUpdate = false
      continue
    }
    const batch = new T.InstancedMesh(items[0].geometry, items[0].material, items.length)
    batch.matrixAutoUpdate = false
    items.forEach((item, i) => {
      batch.setMatrixAt(i, item.matrixWorld)
      item.removeFromParent()
    })
    batch.updateMatrix()
    buildings.add(batch)
  }
  function prune(node) {
    for (let i = node.children.length - 1; i >= 0; i--) {
      const child = node.children[i]
      if (!child.isMesh) {
        prune(child)
        if (child.children.length === 0) node.remove(child)
        else child.matrixAutoUpdate = false
      }
    }
  }
  prune(buildings)
}
