'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const root = path.resolve(__dirname, '..')

function createElement(tag) {
  const attrs = new Map()
  const children = []
  return {
    tagName: tag.toUpperCase(),
    textContent: '',
    title: '',
    style: { transform: '' },
    children,
    onclick: null,
    setAttribute(k, v) {
      attrs.set(k, String(v))
    },
    getAttribute(k) {
      return attrs.get(k)
    },
    append(...nodes) {
      children.push(...nodes)
    },
  }
}

function makeHarness() {
  const dom = {
    '#instrument': createElement('div'),
    '#equipped': createElement('span'),
    '#loadout': createElement('div'),
    '#recovery': createElement('i'),
  }

  const sandbox = {
    console,
    Math,
    Float32Array,
    Int32Array,
    Uint16Array,
    Uint32Array,
    Uint8Array,
    ArrayBuffer,
    DataView,
    Object,
    Array,
    Map,
    Set,
    WeakMap,
    Promise,
    Error,
    TypeError,
    Number,
    String,
    Boolean,
    RegExp,
    Date,
    JSON,
    Symbol,
    Reflect,
    Proxy,
    Infinity,
    NaN,
    isNaN,
    isFinite,
    parseInt,
    parseFloat,
    document: {
      createElement,
    },
    $: (sel) => {
      if (!dom[sel]) dom[sel] = createElement('div')
      return dom[sel]
    },
  }
  sandbox.self = sandbox.window = sandbox.globalThis = sandbox

  vm.runInNewContext(fs.readFileSync(path.join(root, 'three.min.js'), 'utf8'), sandbox, {
    filename: 'three.min.js',
  })

  const T = sandbox.THREE
  const V = T.Vector3

  // Use the live collision and deck implementation without allocating a texture.
  const pillars = []
  Object.assign(sandbox, { T, V, pillars, bankHeight: 3.6 })
  const layouts = vm.runInNewContext(
    fs.readFileSync(path.join(root, 'courses.js'), 'utf8') +
      '\npaintDeck=()=>null; courses.map(spec=>({...spec,...buildDeck(spec)}))',
    sandbox,
    { filename: 'courses.js' },
  )
  let deck
  function switchMap(id) {
    deck = layouts[id]
    pillars.splice(0, pillars.length, ...deck.cover.map(([x, z]) => new V(x, 0, z)))
    sandbox.radius = deck.radius
  }
  switchMap(0)
  const groundAt = (x, z) => deck.sample(x, z)
  const ground = (pos) => groundAt(pos.x, pos.z)

  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(73, 16 / 9, 0.02, 180)
  camera.rotation.order = 'YXZ'
  scene.add(camera)

  function group(p, x = 0, y = 0, z = 0) {
    const g = new T.Group()
    p.add(g)
    g.position.set(x, y, z)
    return g
  }
  function mesh(p, geo, c, x, y, z, w, h, d) {
    const mat =
      typeof c === 'object' ? c : new T.MeshStandardMaterial({ color: c, flatShading: true })
    const o = new T.Mesh(geo, mat)
    p.add(o)
    o.position.set(x, y, z)
    o.scale.set(w, h, d)
    return o
  }

  const studio = vm.runInNewContext(
    fs.readFileSync(path.join(root, 'assets/models.js'), 'utf8') + '\nstudio',
  )
  function fromStudio(node) {
    const g = new T.Group()
    g.name = node.name
    g.applyMatrix4(new T.Matrix4().set(...node.matrix))
    for (const [vertices] of Object.values(node.parts)) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      g.add(new T.Mesh(geo))
    }
    for (const child of node.children) g.add(fromStudio(child))
    return g
  }

  const sounds = []
  const feedbacks = []
  const shattered = []
  let nowTime = 10
  let currentTier = 2

  const actors = []

  Object.assign(sandbox, {
    T,
    V,
    clamp: T.MathUtils.clamp,
    scene,
    camera,
    group,
    mesh,
    studio,
    fromStudio,
    pillars,
    groundAt,
    ground,
    actors,
    grounded: true,
    airChain: 0,
    airScore: 0,
    beatReady: (now) => now + 0.32,
    state: 'play',
    slideUntil: 0,
    lastShot: -10,
    kick: 0,
    kills: 0,
    beatHits: 0,
    points: 0,
    speedScore: 0,
    songTime: () => nowTime,
    grade: () => currentTier,
    sound: (f) => sounds.push(f),
    pluck: (freq, order) => sounds.push({ freq, order }),
    feedback: (m) => feedbacks.push(m),
    shatter: (n, t) => shattered.push([n, t]),
    remove: (n) => {
      const idx = actors.indexOf(n)
      if (idx >= 0) actors.splice(idx, 1)
    },
  })

  vm.runInNewContext(
    fs.readFileSync(path.join(root, 'weapons.js'), 'utf8') +
      '\n;globalThis.__api = { arsenal, weapon, equip, obstruction, inReach, inSlash, soundWaves, emitWave, emitSlash, animateWaves, shoot, poseWeapon, getSelected: () => selected, SLASH_RANGE, SLASH_ROLL, SLASH_SWING_DURATION, popups, resetCombo, dropCombo, updateCombo, comboTier, comboMultiplier, comboProgress, COMBO_THRESHOLDS, COMBO_MULTS, getCombo: () => ({ combo, maxCombo, comboPoints, maxComboMult, comboUntil, comboWindow, comboScore, weaponStreak, weaponStale, lastHitWasSwitch, lastHitWeapon }) };',
    sandbox,
    { filename: 'weapons.js' },
  )

  const api = sandbox.__api
  const types = {
    Runner: { hp: 2, r: 0.34, h: 1.94 },
    Charger: { hp: 3, r: 0.39, h: 2.08 },
    Shooter: { hp: 3, r: 0.36, h: 1.94 },
    Heavy: { hp: 6, r: 0.57, h: 2.44 },
    Drone: { hp: 2, r: 0.57, h: 0.78 },
  }

  function addEnemy(kind, x, z, customBottom = null) {
    const type = types[kind]
    const obj = new T.Group()
    obj.position.set(x, 0, z)
    const bottom = customBottom !== null ? customBottom : groundAt(x, z)
    const n = {
      name: kind,
      type,
      obj,
      hp: type.hp,
      born: nowTime - 0.5,
      hitAt: -1,
      bottom,
    }
    actors.push(n)
    return n
  }

  function setCamera(x, y, z, yaw = 0, pitch = 0) {
    camera.position.set(x, y, z)
    camera.rotation.set(pitch, yaw, 0)
    camera.updateMatrixWorld(true)
  }

  function resetState() {
    actors.length = 0
    sounds.length = 0
    feedbacks.length = 0
    shattered.length = 0
    sandbox.kills = 0
    sandbox.beatHits = 0
    sandbox.points = 0
    sandbox.speedScore = 0
    sandbox.airScore = 0
    sandbox.grounded = true
    sandbox.airChain = 0
    sandbox.lastShot = -10
    sandbox.slideUntil = 0
    sandbox.state = 'play'
    for (const g of api.arsenal) g.fired = -10
    api.resetCombo()
    api.animateWaves(Infinity)
    nowTime = 10
    currentTier = 2
  }

  return {
    T,
    V,
    sandbox,
    dom,
    scene,
    camera,
    pillars,
    groundAt,
    actors,
    sounds,
    feedbacks,
    shattered,
    api,
    addEnemy,
    setCamera,
    resetState,
    switchMap,
    setNow: (t) => {
      nowTime = t
    },
    setTier: (t) => {
      currentTier = t
    },
  }
}

const h = makeHarness()
const { T, V, api, dom, camera, scene, pillars, groundAt, actors, sounds, feedbacks } = h

// 1. Identity, model key, and weapon switching
assert.equal(api.arsenal.length, 3, 'arsenal should have 3 weapons')
assert.equal(api.arsenal[0].name, 'Echo')
assert.equal(api.arsenal[0].model, 'Pistol')
assert.equal(api.arsenal[1].name, 'Overdrive')
assert.equal(api.arsenal[1].model, 'Guitar')
assert.equal(api.arsenal[2].name, 'Sub Bass')
assert.equal(api.arsenal[2].model, 'Sub')
assert.equal(api.arsenal[1].mesh.name, 'Guitar', 'Overdrive should load Guitar model key')
assert.equal(dom['#loadout'].children.length, 3)
assert.equal(dom['#loadout'].children[1].textContent, '2   Overdrive')

api.equip(1)
assert.equal(api.getSelected(), 1)
assert.equal(api.arsenal[1].mesh.visible, true)
assert.equal(api.arsenal[0].mesh.visible, false)
assert.equal(api.arsenal[2].mesh.visible, false)
assert.equal(dom['#equipped'].textContent, '2   Overdrive')
assert.ok(dom['#instrument'].textContent.toLowerCase().includes('guitar'))
assert.equal(dom['#loadout'].children[1].getAttribute('aria-pressed'), 'true')

// 2. First-person and menu guitar framing (exact Guitar geometry bounds)
const guitarLandmarks = {
  headstock: new V(0, -0.37, 0),
  grip: new V(0, 0, 0),
  neckMid: new V(0, 0.16, 0.0425),
  bodyCenter: new V(0, 0.62, 0.0425),
  bodyBL: new V(-0.26, 0.33, 0.0425),
  bodyBR: new V(0.26, 0.33, 0.0425),
  bodyTL: new V(-0.26, 0.91, 0.0425),
  bodyTR: new V(0.26, 0.91, 0.0425),
}
const allGuitarVerts = []
api.arsenal[1].mesh.updateMatrixWorld(true)
api.arsenal[1].mesh.traverse((o) => {
  if (!o.isMesh) return
  const v = o.geometry.attributes.position
  for (let i = 0; i < v.count; i++)
    allGuitarVerts.push(new V().fromBufferAttribute(v, i).applyMatrix4(o.matrixWorld))
})
assert.ok(allGuitarVerts.length > 1000, 'Guitar export must have real geometry')

function projectGuitar(cam, wGroup) {
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld(true)
  wGroup.updateMatrixWorld(true)
  const projected = {}
  for (const [k, pt] of Object.entries(guitarLandmarks)) {
    const world = pt.clone().applyMatrix4(wGroup.matrixWorld)
    projected[k] = { world, ndc: world.clone().project(cam) }
  }
  const frontNormal = new V(0, 0, 1).applyQuaternion(wGroup.quaternion).normalize()
  const toCamera = projected.bodyCenter.world.clone().negate().normalize()
  const facingDot = frontNormal.dot(toCamera)
  let maxZ = -Infinity
  for (const pt of allGuitarVerts) {
    const world = pt.clone().applyMatrix4(wGroup.matrixWorld)
    if (world.z > maxZ) maxZ = world.z
  }
  return { projected, facingDot, maxZ }
}

// Menu pose check across 16:9 and 4:3
for (const aspect of [16 / 9, 4 / 3]) {
  camera.fov = 60
  camera.aspect = aspect
  camera.setViewOffset(1000 * aspect, 1000, -180 * aspect, 0, 1000 * aspect, 1000)
  camera.position.set(0, 0, 0)
  camera.rotation.set(0, 0, 0)
  api.poseWeapon(0, true)
  const { projected, facingDot, maxZ } = projectGuitar(camera, api.weapon)
  assert.ok(maxZ < -0.1, `menu guitar too close to near plane: ${maxZ}`)
  assert.ok(facingDot > 0.85, `menu guitar front face should face viewer, got ${facingDot}`)
  for (const [k, { ndc }] of Object.entries(projected)) {
    assert.ok(
      ndc.x > 0.3 && ndc.x < 1.0,
      `menu guitar ${k} X out of right-side frame (${aspect.toFixed(2)}): ${ndc.x}`,
    )
    assert.ok(
      ndc.y > -0.8 && ndc.y < 0.15,
      `menu guitar ${k} Y out of menu showcase band: ${ndc.y}`,
    )
  }
}

// First-person idle pose check across aspects and high-speed FOV
camera.clearViewOffset()
for (const fov of [73, 86]) {
  for (const aspect of [16 / 9, 4 / 3, 1.0]) {
    camera.fov = fov
    camera.aspect = aspect
    camera.position.set(0, 0, 0)
    camera.rotation.set(0, 0, 0)
    api.poseWeapon(10, false)
    const { projected, facingDot, maxZ } = projectGuitar(camera, api.weapon)
    assert.ok(maxZ < -0.15, `FP guitar clips near plane: ${maxZ}`)
    assert.ok(facingDot > 0.85, `FP guitar body/strings must face viewer, got ${facingDot}`)
    const bodyXs = ['bodyBL', 'bodyBR', 'bodyTL', 'bodyTR'].map((k) => projected[k].ndc.x)
    const bodyYs = ['bodyBL', 'bodyBR', 'bodyTL', 'bodyTR'].map((k) => projected[k].ndc.y)
    assert.ok(
      Math.min(...bodyXs) > 0.12 && Math.max(...bodyXs) < 0.96,
      `FP guitar body should sit on right side clear of crosshair (fov=${fov}, asp=${aspect}): ${bodyXs}`,
    )
    assert.ok(
      Math.min(...bodyYs) > -0.85 && Math.max(...bodyYs) < 0.25,
      `FP guitar body should be clearly visible vertically: ${bodyYs}`,
    )
    assert.ok(
      projected.neckMid.ndc.y > -0.95 && projected.neckMid.ndc.x > 0.1,
      `FP guitar neck should be visible below body`,
    )
  }
}
camera.fov = 73
camera.aspect = 16 / 9
camera.updateProjectionMatrix()

// 3. Basic melee reach, arc, yaw, pitch, and alternating swings
h.resetState()
api.equip(1)
h.setCamera(0, 1.6, 3, 0, 0)
const behind = h.addEnemy('Runner', 0, 4.8)
const sideMissed = h.addEnemy('Runner', 3.0, 3.0)
const heavyFront = h.addEnemy('Heavy', 0, 0)
const diagFront = h.addEnemy('Runner', 1.8, 1.0)
const airReachTarget = h.addEnemy('Runner', 0, -2.0) // 5.0 m center, 4.66 m surface -> inside 5.5 m reach
const outOfReach = h.addEnemy('Runner', 0, -3.2) // 6.2 m center, 5.86 m surface -> outside 5.5 m reach
h.setTier(2)
api.shoot()
assert.equal(
  h.sandbox.kills,
  3,
  'Perfect guitar slash should kill Heavy, diag Runner, and 5 m Runner',
)
assert.equal(h.sandbox.beatHits, 1, 'One on-beat hit recorded per swing')
assert.ok(actors.includes(behind), 'Must not hit enemy behind player')
assert.ok(actors.includes(sideMissed), 'Must not hit enemy 90 deg to the side')
assert.ok(actors.includes(outOfReach), 'Must not hit enemy beyond 5.5 m reach')
assert.ok(
  !actors.includes(heavyFront) && !actors.includes(diagFront) && !actors.includes(airReachTarget),
)

// Visual trail check for Swing 1 (+1, high-right -> low-left)
assert.equal(api.soundWaves.length, 1, 'Slash should emit visual trail')
const swing1 = api.soundWaves[0]
assert.equal(swing1.slash, true)
assert.equal(swing1.dir, 1)
assert.ok(swing1.roll > 0.2, 'Swing 1 should roll diagonally')
const trailDir1 = new V(1, 0, 0).applyQuaternion(swing1.ring.quaternion)
assert.ok(
  trailDir1.distanceTo(camera.getWorldDirection(new V())) < 1e-5,
  'Swing 1 trail must follow aimed ray',
)
assert.equal(swing1.wake.material.depthTest, true, 'Trail wake should depth-test')
assert.equal(swing1.wake.material.depthWrite, false, 'Trail wake should not write depth')
assert.equal(swing1.edge.material.depthTest, true, 'Trail edge should depth-test')
assert.equal(swing1.edge.material.depthWrite, false, 'Trail edge should not write depth')

const startRot1 = swing1.sweep.rotation.z
api.animateWaves(10.08)
const midRot1 = swing1.sweep.rotation.z
api.animateWaves(10.16)
const lateRot1 = swing1.sweep.rotation.z
assert.ok(midRot1 > startRot1 && lateRot1 > midRot1, 'Swing 1 trail should sweep right-to-left')

// Leading tip alignment between wake and edge geometries (no detached floating rim)
const wakePos = swing1.wake.geometry.attributes.position
const edgePos = swing1.edge.geometry.attributes.position
const wakeTip = new V().fromBufferAttribute(wakePos, wakePos.count - 1)
const edgeTip = new V().fromBufferAttribute(edgePos, edgePos.count - 1)
assert.ok(
  wakeTip.distanceTo(edgeTip) < 0.02,
  `Slash wake and edge leading tips should stay aligned, gap=${wakeTip.distanceTo(edgeTip)}`,
)

// Combined yaw + pitch trail alignment across arbitrary 3D look angles
for (const [testYaw, testPitch] of [
  [0, 0],
  [1.1, 0.65],
  [-1.7, -0.8],
  [2.6, 0.9],
]) {
  h.setCamera(0, 2.5, 0, testYaw, testPitch)
  const entry = api.emitSlash(
    camera.position,
    camera.quaternion,
    0xffbc2b,
    api.SLASH_RANGE,
    10,
    1,
    2,
  )
  const expectedDir = camera.getWorldDirection(new V())
  const actualDir = new V(1, 0, 0).applyQuaternion(entry.ring.quaternion)
  assert.ok(
    actualDir.distanceTo(expectedDir) < 1e-5,
    `Trail aim mismatch at yaw=${testYaw}, pitch=${testPitch}`,
  )
}
h.resetState()
api.equip(1)
h.setCamera(0, 1.6, 3, 0, 0)
api.shoot()
const s1Entry = api.soundWaves[0]

// Guitar animation check for Swing 1 vs Swing 2
camera.position.set(0, 0, 0)
camera.rotation.set(0, 0, 0)
api.poseWeapon(10 + 0.09 * api.SLASH_SWING_DURATION, false)
const s1Wind = projectGuitar(camera, api.weapon).projected.bodyCenter.ndc.clone()
api.poseWeapon(10 + 0.44 * api.SLASH_SWING_DURATION, false)
const s1Follow = projectGuitar(camera, api.weapon).projected.bodyCenter.ndc.clone()
assert.ok(
  s1Wind.x > 0.4 && s1Follow.x < -0.1 && s1Follow.y < s1Wind.y - 0.3,
  `Swing 1 should animate diagonally high-right -> low-left: wind=${s1Wind.toArray()} follow=${s1Follow.toArray()}`,
)

// Slide roll tilts guitar cleanly during slide
h.sandbox.slideUntil = 12
api.poseWeapon(11.0, false)
const slideRotZ = api.weapon.rotation.z
h.sandbox.slideUntil = 0
api.poseWeapon(11.0, false)
const idleRotZ = api.weapon.rotation.z
assert.ok(slideRotZ < idleRotZ - 0.2, 'Guitar should tilt with slide roll')

// Cooldown click must NOT fire or flip alternating direction
h.setNow(10.2)
const prevShot = h.sandbox.lastShot
api.shoot()
assert.equal(h.sandbox.lastShot, prevShot, 'Click during 0.32 s cooldown must be ignored')
assert.equal(api.soundWaves.length, 1, 'Blocked click must not emit second trail')

// Swing 2 (-1, high-left -> low-right) after cooldown
h.setNow(10.35)
h.setCamera(0, 1.6, 3, 0.7, 0.45) // yaw AND pitch!
api.shoot()
const swing2 = api.soundWaves[api.soundWaves.length - 1]
assert.equal(swing2.dir, -1, 'Second swing must alternate direction')
assert.equal(swing2.roll, -s1Entry.roll, 'Second swing must have opposite diagonal roll')
const trailDir2 = new V(1, 0, 0).applyQuaternion(swing2.ring.quaternion)
assert.ok(
  trailDir2.distanceTo(camera.getWorldDirection(new V())) < 1e-5,
  'Trail must follow aimed 3D camera yaw AND pitch',
)
const startRot2 = swing2.sweep.rotation.z
api.animateWaves(10.43)
const midRot2 = swing2.sweep.rotation.z
assert.ok(midRot2 < startRot2, 'Swing 2 trail should sweep opposite direction (left-to-right)')

// Check Swing 2 weapon animation goes high-left -> low-right and never clips near plane
camera.position.set(0, 0, 0)
camera.rotation.set(0, 0, 0)
api.poseWeapon(10.35 + 0.09 * api.SLASH_SWING_DURATION, false)
const s2Wind = projectGuitar(camera, api.weapon).projected.bodyCenter.ndc.clone()
api.poseWeapon(10.35 + 0.44 * api.SLASH_SWING_DURATION, false)
const s2Follow = projectGuitar(camera, api.weapon).projected.bodyCenter.ndc.clone()
assert.ok(
  s2Wind.x < 0 && s2Follow.x > 0.3 && s2Follow.y < s2Wind.y - 0.15,
  `Swing 2 should animate diagonally high-left -> low-right: wind=${s2Wind.toArray()} follow=${s2Follow.toArray()}`,
)
for (const dir of [1, -1]) {
  h.resetState()
  api.equip(1)
  api.shoot()
  if (dir === -1) {
    h.setNow(10.35)
    api.shoot()
  }
  for (const sliding of [false, true]) {
    h.sandbox.slideUntil = sliding ? 12 : 0
    for (let i = 0; i <= 20; i++) {
      api.poseWeapon(h.sandbox.lastShot + (i / 20) * api.SLASH_SWING_DURATION, false)
      assert.ok(projectGuitar(camera, api.weapon).maxZ < -0.15, 'No clipping during a swing')
    }
  }
}

// 4. 3D Yaw + Pitch aiming and forgiving airborne vertical sweep
h.resetState()
api.equip(1)

// 4a. Yaw left (-X)
h.setCamera(0, 1.6, 0, Math.PI / 2, 0)
const leftTarget = h.addEnemy('Runner', -3.5, 0)
const frontMissed = h.addEnemy('Runner', 0, -3.5)
assert.equal(api.inSlash(leftTarget, camera.position, camera.quaternion), true, 'Yaw left hits -X')
assert.equal(
  api.inSlash(frontMissed, camera.position, camera.quaternion),
  false,
  'Yaw left misses -Z',
)

// 4b. High overhead Drone: miss level/down, hit when pitched up
h.resetState()
const highDrone = h.addEnemy('Drone', 0, 2.2, 4.2) // 0.8 m ahead, 2.6 m above eyes
h.setCamera(0, 1.6, 3, 0, 0)
assert.equal(
  api.inSlash(highDrone, camera.position, camera.quaternion),
  false,
  'Level slash misses high overhead drone',
)
h.setCamera(0, 1.6, 3, 0, -0.5)
assert.equal(
  api.inSlash(highDrone, camera.position, camera.quaternion),
  false,
  'Downward slash misses high overhead drone',
)
h.setCamera(0, 1.6, 3, 0, 1.1)
assert.equal(
  api.inSlash(highDrone, camera.position, camera.quaternion),
  true,
  'Upward pitched slash hits high overhead drone',
)

// 4c. Ground target missed when aiming steep UP into the sky
const groundRunner = h.addEnemy('Runner', 0, -1)
h.setCamera(0, 1.6, 3, 0, 1.15)
assert.equal(
  api.inSlash(groundRunner, camera.position, camera.quaternion),
  false,
  'Skyward aim misses ground runner',
)

// 4d. High-speed air play above ground target: forgiving downward sweep + direct downward pitch
h.resetState()
const belowForward = h.addEnemy('Runner', 0, 0)
h.setCamera(0, 4.8, 2.8, 0, -0.75)
assert.equal(
  api.inSlash(belowForward, camera.position, camera.quaternion),
  true,
  'Air downward pitch hits ground runner',
)
h.setCamera(0, 4.8, 2.8, 0, -0.25)
assert.equal(
  api.inSlash(belowForward, camera.position, camera.quaternion),
  true,
  'Air fly-by forgiving vertical sweep hits ground runner',
)
h.setCamera(0, 4.8, 2.8, 0, 0.55)
assert.equal(
  api.inSlash(belowForward, camera.position, camera.quaternion),
  false,
  'Air upward pitch misses ground runner below',
)

// Directly beneath airborne player: miss level, hit steep downward pitch
const directlyBelow = h.addEnemy('Runner', 0, 2.8)
h.setCamera(0, 4.6, 2.8, 0, 0)
assert.equal(
  api.inSlash(directlyBelow, camera.position, camera.quaternion),
  false,
  'Level aim misses enemy directly underneath',
)
h.setCamera(0, 4.6, 2.8, 0, -1.25)
assert.equal(
  api.inSlash(directlyBelow, camera.position, camera.quaternion),
  true,
  'Steep downward pitch hits enemy underneath',
)

// Drone overlapping horizontal radius slightly ahead
const overlapDrone = h.addEnemy('Drone', 0, 2.5, 3.25)
h.setCamera(0, 1.6, 3.0, 0, 0)
assert.equal(
  api.inSlash(overlapDrone, camera.position, camera.quaternion),
  false,
  'Level aim misses overhead overlapping drone',
)
h.setCamera(0, 1.6, 3.0, 0, 1.1)
assert.equal(
  api.inSlash(overlapDrone, camera.position, camera.quaternion),
  true,
  'Upward pitch hits overhead overlapping drone',
)

// 4e. Air-slide camera roll preserves aimed 3D slash direction and hit detection
h.resetState()
const rolledTarget = h.addEnemy('Runner', 0, -1.5)
camera.position.set(0, 3.4, 2.0)
camera.rotation.set(-0.42, 0, 0.22)
camera.updateMatrixWorld(true)
assert.equal(
  api.inSlash(rolledTarget, camera.position, camera.quaternion),
  true,
  'Air-slide rolled camera hits aimed target',
)
const rolledTrail = api.emitSlash(
  camera.position,
  camera.quaternion,
  0xffbc2b,
  api.SLASH_RANGE,
  10,
  1,
  2,
)
assert.ok(
  new V(1, 0, 0)
    .applyQuaternion(rolledTrail.ring.quaternion)
    .distanceTo(camera.getWorldDirection(new V())) < 1e-5,
  'Air-slide rolled camera slash trail still follows exact aimed direction',
)
api.animateWaves(Infinity)

// 5. Occlusion: pillars AND terrain ramps
h.resetState()
api.equip(1)
const wall = pillars[0] // at r=6.4 (flat center, ground=0, top=2.57)
const hiddenRunner = h.addEnemy('Runner', wall.x, wall.z - 1.6)
const hiddenHeavy = h.addEnemy('Heavy', wall.x, wall.z - 1.8)
h.setCamera(wall.x, 1.5, wall.z + 1.6, 0, 0)
assert.equal(
  api.inSlash(hiddenRunner, camera.position, camera.quaternion),
  false,
  'Must not slash Runner through pillar',
)
assert.equal(
  api.inSlash(hiddenHeavy, camera.position, camera.quaternion),
  false,
  'Must not slash Heavy through pillar',
)
assert.equal(api.inReach(hiddenRunner, camera.position, 5), false, 'inReach pillar cover preserved')
assert.equal(
  api.inReach(hiddenRunner, camera.position, 4, new V(0, 0, -1)),
  false,
  'inReach directional pillar cover preserved',
)

// Drone hovering ABOVE pillar: blocked when line of sight passes through pillar, hit when elevated above pillar cap
const droneOverPillar = h.addEnemy('Drone', wall.x, wall.z - 1.5, 3.0)
h.setCamera(wall.x, 0.9, wall.z + 1.8, 0, 0.65)
assert.equal(
  api.inSlash(droneOverPillar, camera.position, camera.quaternion),
  false,
  'Must not slash drone through pillar body',
)
h.setCamera(wall.x, 3.2, wall.z + 1.8, 0, 0.05)
assert.equal(
  api.inSlash(droneOverPillar, camera.position, camera.quaternion),
  true,
  'Elevated slash clears pillar cap to hit drone',
)

const crestExposed = h.addEnemy('Runner', 0, -14.8)
h.setCamera(0, groundAt(0, -10) + 0.78, -10, 0, 0.28)
assert.ok(
  api.inSlash(crestExposed, camera.position, camera.quaternion),
  'Slash across exposed crest',
)

for (let id = 0; id < 3; id++) {
  h.resetState()
  h.switchMap(id)
  const heavy = h.addEnemy('Heavy', 0, 0)
  for (const [y, z, pitch] of [
    [2.54, 0, 0],
    [2.54, -0.2, 0],
    [3, 0, -0.35],
  ]) {
    h.setCamera(0, y, z, 0, pitch)
    assert.ok(api.inSlash(heavy, camera.position, camera.quaternion), 'Rim during overhead flyby')
  }
  const p = pillars[0]
  h.setCamera(p.x, 1.6, p.z + 2, -Math.atan2(2.4, 3.8))
  const peek = h.addEnemy('Heavy', p.x + 2, p.z - 1.8)
  assert.ok(api.inSlash(peek, camera.position, camera.quaternion), 'Exposed shoulder at crosshair')
  peek.obj.position.x = p.x
  assert.ok(!api.inSlash(peek, camera.position, camera.quaternion), 'Full cover still works')
  const start = camera.position.clone()
  const stroke = api.emitSlash(start, camera.quaternion, 0xffbc2b, api.SLASH_RANGE, 10, 1, 2)
  const rotation = stroke.ring.quaternion.clone()
  const offset = stroke.ring.position.clone().sub(start)
  camera.position.add(new V(0, -0.5, -8))
  camera.rotation.y += 0.4
  api.animateWaves(10.18)
  assert.ok(
    stroke.ring.position.clone().sub(camera.position).distanceTo(offset) < 1e-6,
    'Arc travels with player',
  )
  assert.ok(
    stroke.ring.quaternion.equals(rotation),
    'Mouse look does not drag the attack direction',
  )
}
// A low drone on the far face of a Night Shift launch ramp is fully occluded.
const terrainHidden = h.addEnemy('Drone', 0, -34.2, groundAt(0, -34.2))
h.setCamera(0, groundAt(0, -29) + 0.78, -29, 0, 0)
assert.ok(!api.inSlash(terrainHidden, camera.position, camera.quaternion), 'Ramp occlusion')
h.switchMap(0)

// 6. Consistent on-beat bonuses (tier 0 / 1 / 2) and audio chords
for (const [tier, dmg, pts, label, minNotes] of [
  [0, 2, 100, 'HIT', 2],
  [1, 4, 200, 'CLOSE  ×2 DMG', 3],
  [2, 6, 350, 'PERFECT  ×3 DMG', 3],
]) {
  h.resetState()
  api.equip(1)
  h.setCamera(0, 1.6, 3, 0, 0)
  const tank = h.addEnemy('Heavy', 0, 0)
  h.setTier(tier)
  api.shoot()
  assert.equal(tank.hp, 6 - dmg, `tier ${tier} should deal ${dmg} damage`)
  assert.equal(h.sandbox.beatHits, tier ? 1 : 0, `tier ${tier} beatHits`)
  assert.ok(h.sandbox.points >= pts, `tier ${tier} points >= ${pts}`)
  assert.ok(feedbacks[0].startsWith(label), `tier ${tier} feedback prefix: ${feedbacks[0]}`)
  // Sounds include swing chord (2 off-beat, 3 on-beat) + 1 hit confirm sound
  assert.equal(sounds.length, minNotes + 1, `tier ${tier} sound count`)
  const root = sounds[0].freq
  assert.ok(root === 164.81 || root === 196)
  assert.deepEqual(
    sounds.slice(0, -1),
    [root, root * 1.5, root * 2].slice(0, minNotes).map((freq, order) => ({ freq, order })),
  )
}

// 7. Visual trail cleanup on expiration and animateWaves(Infinity)
h.resetState()
api.equip(1)
h.setCamera(0, 1.6, 3, 0, 0)
const sceneChildrenBefore = scene.children.length
api.shoot()
assert.equal(api.soundWaves.length, 1)
assert.equal(scene.children.length, sceneChildrenBefore + 1)
api.animateWaves(10.5) // past max duration 0.25
assert.equal(api.soundWaves.length, 0, 'Expired slash trail should be removed')
assert.equal(scene.children.length, sceneChildrenBefore, 'Scene should have no leaked slash nodes')

// Reset via animateWaves(Infinity) also resets alternating swing to +1
h.setNow(11.0)
api.shoot()
assert.equal(api.soundWaves[0].dir, -1)
api.animateWaves(Infinity)
assert.equal(api.soundWaves.length, 0)
h.setNow(11.5)
api.shoot()
assert.equal(
  api.soundWaves[0].dir,
  1,
  'animateWaves(Infinity) should reset swing alternation to +1',
)

// 8. Regression: Echo (pistol), Sub Bass, and cooldown preservation on weapon switch
h.resetState()
api.equip(0)
h.setCamera(0, 1.6, 3, 0, 0)
const pistolTarget = h.addEnemy('Heavy', 0, -5)
h.setTier(2)
api.shoot()
assert.equal(pistolTarget.hp, 3, 'Echo perfect shot deals 3 damage')
assert.equal(api.soundWaves.length, 1, 'Echo emits muzzle ring')
assert.equal(api.soundWaves[0].slash, undefined, 'Echo ring is not a guitar slash')

// Sub Bass multi-hit + cooldown preservation across equip(0) -> equip(2)
h.resetState()
api.equip(2)
h.setCamera(0, 1.6, 3, 0, 0)
const subDirect = h.addEnemy('Heavy', 0, -1)
const subSplash = h.addEnemy('Shooter', 2, -1)
const subSafe = h.addEnemy('Runner', 6, -1)
h.setTier(2)
api.shoot()
assert.equal(h.sandbox.kills, 2, 'Sub Bass kills direct Heavy and splash Shooter')
assert.deepEqual(actors, [subSafe], 'Sub Bass leaves distant enemy alive')
const subFired = h.sandbox.lastShot
api.equip(0)
api.equip(2)
h.setNow(10.4) // < 0.78 s Sub Bass delay
api.shoot()
assert.equal(h.sandbox.lastShot, subFired, 'Switching away and back preserves Sub Bass cooldown')

// Switching to Overdrive after firing Echo obeys global 0.118 s spacing and never auto-fires
h.resetState()
api.equip(0)
h.setCamera(0, 1.6, 3, 0, 0)
api.shoot()
const echoShot = h.sandbox.lastShot
api.equip(1)
assert.equal(h.sandbox.lastShot, echoShot, 'Switching to Overdrive must never auto-fire')
h.setNow(10.05) // < 0.118 global spacing
api.shoot()
assert.equal(h.sandbox.lastShot, echoShot, 'Global 0.118 s spacing applies across weapon switch')
h.setNow(10.15) // >= 0.118 and Overdrive own cooldown clear
api.shoot()
assert.equal(h.sandbox.lastShot, 10.15, 'Overdrive fires cleanly once global spacing elapses')

// Calling poseWeapon and animateWaves repeatedly never triggers another attack (semi-auto)
for (let dt = 0.05; dt <= 1.2; dt += 0.05) {
  api.poseWeapon(10.15 + dt, false)
  api.animateWaves(10.15 + dt)
}
assert.equal(h.sandbox.lastShot, 10.15, 'No automatic repeat fire without click')

// 9. 3x air score booster (hits & kills, with and without air slide) across all weapons and tiers
for (let id = 0; id < 3; id++) {
  for (let tier = 0; tier <= 2; tier++) {
    // Grounded baseline
    h.resetState()
    h.setTier(tier)
    api.equip(id)
    h.setCamera(0, 1.6, 3)
    h.addEnemy('Heavy', 0, 0)
    api.shoot()
    const groundPts = h.sandbox.points
    assert.equal(h.sandbox.airScore, 0, `grounded hit earns 0 airScore (weapon ${id}, tier ${tier})`)

    // Airborne (without air slide): exact 3x score booster!
    h.resetState()
    h.setTier(tier)
    api.equip(id)
    h.setCamera(0, 3.2, 3, 0, -0.5)
    h.addEnemy('Heavy', 0, 0)
    Object.assign(h.sandbox, { grounded: false, airChain: 0, slideUntil: 0 })
    api.shoot()
    assert.equal(
      h.sandbox.points,
      groundPts * 3,
      `airborne hit/kill earns exact 3x score (weapon ${id}, tier ${tier})`,
    )
    assert.equal(
      h.sandbox.airScore,
      groundPts * 2,
      `airScore tracks the extra 2x airborne boost (weapon ${id}, tier ${tier})`,
    )
    assert.ok(feedbacks[0].includes('AIR ×3'), 'airborne feedback calls out AIR ×3')

    // Airborne during air slide with chain: 3x booster + air-slide chain bonus
    h.resetState()
    h.setTier(tier)
    api.equip(id)
    h.setCamera(0, 3.2, 3, 0, -0.5)
    h.addEnemy('Heavy', 0, 0)
    Object.assign(h.sandbox, { grounded: false, airChain: 3, slideUntil: 11 })
    api.shoot()
    const expectedSlideBonus = (50 + 25 * 3) * (tier + 1)
    assert.equal(
      h.sandbox.points,
      groundPts * 3 + expectedSlideBonus,
      `air slide adds chain bonus on top of 3x air boost (weapon ${id}, tier ${tier})`,
    )
    assert.equal(h.sandbox.airScore, groundPts * 2 + expectedSlideBonus)
  }
}

// 10. 3D world-space combat popups: damage ticks on hit, per-enemy score above head on kill
{
  h.resetState()
  api.equip(0)
  h.setCamera(0, 1.6, 3)
  const heavy = h.addEnemy('Heavy', 0, -2)
  h.setTier(0) // 1 damage (non-lethal on 6 HP Heavy)
  api.shoot()
  assert.equal(api.popups.length, 1, 'non-lethal hit spawns a 3D damage popup')
  const dmgPop = api.popups[0]
  assert.equal(dmgPop.killed, false)
  assert.equal(dmgPop.dmg, 1)
  assert.equal(dmgPop.score, 0, 'non-lethal hit does not show enemy score until kill')
  assert.ok(dmgPop.pos.y > heavy.bottom + heavy.type.h, 'popup floats above enemy head')

  // Airborne lethal kill spawns big 3D kill score popup showing full per-enemy score
  h.setNow(10.5)
  api.equip(1)
  h.setTier(2) // 6 damage kills Heavy (5 HP remaining)
  h.sandbox.grounded = false
  api.shoot()
  assert.equal(api.popups.length, 2, 'kill adds a 3D kill score popup')
  const killPop = api.popups[1]
  assert.equal(killPop.killed, true)
  assert.equal(killPop.airborne, true)
  assert.equal(killPop.airMult, 3)
  assert.equal(killPop.switched, true)
  assert.equal(
    killPop.score,
    dmgPop.points + killPop.points,
    'kill popup shows total per-enemy score earned across hits + kill',
  )
  assert.ok(killPop.duration > dmgPop.duration, 'kill popup lingers longer than damage tick')
  assert.ok(killPop.score > 2000, 'airborne switch kill popup shows huge score')
  assert.ok(!feedbacks[1].includes('+' + killPop.points), '2D feedback does not duplicate per-enemy score')

  // Multi-target slash spawns an individual kill score popup above each killed enemy
  h.resetState()
  api.equip(1)
  h.setCamera(0, 1.6, 3)
  h.addEnemy('Runner', -0.8, 0)
  h.addEnemy('Runner', 0.8, 0)
  h.setTier(2)
  api.shoot()
  assert.equal(api.popups.length, 2, 'multi-target kill spawns one 3D score popup per enemy')
  assert.ok(api.popups.every((p) => p.killed && p.score > 0))
  api.animateWaves(Infinity)
  assert.equal(api.popups.length, 0, 'animateWaves(Infinity) clears popups cleanly')
}

// 11. Combo wheel thresholds (300 / 800 / 1500 up to 3x max), anti-clump, staleness & switching
{
  assert.deepEqual([...api.COMBO_THRESHOLDS], [300, 800, 1500])
  assert.deepEqual([...api.COMBO_MULTS], [1, 1.5, 2, 3])
  assert.equal(api.comboMultiplier(0), 1)
  assert.equal(api.comboMultiplier(299), 1)
  assert.equal(api.comboMultiplier(300), 1.5)
  assert.equal(api.comboMultiplier(799), 1.5)
  assert.equal(api.comboMultiplier(800), 2)
  assert.equal(api.comboMultiplier(1499), 2)
  assert.equal(api.comboMultiplier(1500), 3)
  assert.equal(api.comboMultiplier(99999), 3, 'combo multiplier caps at 3x max')
  assert.equal(api.comboProgress(150), 0.5)
  assert.equal(api.comboProgress(550), 0.5)
  assert.equal(api.comboProgress(1150), 0.5)
  assert.equal(api.comboProgress(1500), 1)

  // Anti-clump: blasting 3 bunched Runners in 1 shot only feeds 1 enemy's raw credit to the combo wheel
  h.resetState()
  api.equip(2)
  h.setCamera(0, 1.6, 3)
  h.addEnemy('Runner', 0, -1)
  h.addEnemy('Runner', 1, -1)
  h.addEnemy('Runner', -1, -1)
  h.setTier(2)
  api.shoot()
  assert.equal(h.sandbox.kills, 3)
  assert.ok(
    api.getCombo().comboPoints < 800,
    `clumping 3 enemies in 1 shot feeds 1 enemy credit (<800, got ${api.getCombo().comboPoints})`,
  )
  assert.equal(api.comboMultiplier(), 1.5, 'single clump blast reaches 1.5x, not instant 3x')

  // Gradual hits climb wheel through 300 -> 800 -> 1500; 4th consecutive same-gun hit goes stale
  h.resetState()
  api.equip(0)
  h.setCamera(0, 1.6, 3)
  const tank = h.addEnemy('Heavy', 0, -2)
  tank.hp = 40
  h.setTier(0) // 100 raw per hit
  for (let i = 0; i < 4; i++) {
    h.setNow(10 + i * 0.4)
    api.shoot()
  }
  // 3 normal hits (300 pts) + 1 stale hit (+50 pts) = 350 comboPoints (crossed 300 => 1.5x)
  assert.equal(api.getCombo().comboPoints, 350, '4th consecutive same-gun hit halves wheel fill')
  assert.equal(api.getCombo().weaponStale, true, '4th consecutive same-gun hit marks weapon stale')
  assert.equal(api.comboMultiplier(), 1.5)

  // Weapon switch clears staleness and boosts both score and wheel fill by 1.25x
  h.setNow(11.6)
  api.equip(1)
  h.setTier(2) // 350 raw -> x1.5 combo * x1.25 switch = 656 score; wheel += round(350*1.25) = 438 => 788
  const beforeSwitch = h.sandbox.points
  api.shoot()
  assert.equal(h.sandbox.points - beforeSwitch, Math.round(350 * 1.5 * 1.25))
  assert.equal(api.getCombo().weaponStale, false)
  assert.equal(api.getCombo().comboPoints, 350 + Math.round(350 * 1.25))

  // Switch again across 800 -> 2x, then across 1500 -> 3x max!
  h.setNow(12.2)
  api.equip(0)
  h.setTier(2) // wheel += 438 => 1226 (>= 800 => 2x)
  api.shoot()
  assert.equal(api.comboMultiplier(), 2, 'crossing 800 pts upgrades wheel to 2x')

  h.setNow(12.8)
  api.equip(1)
  h.setTier(2) // wheel += 438 => 1664 (>= 1500 => 3x max)
  api.shoot()
  assert.equal(api.comboMultiplier(), 3, 'crossing 1500 pts upgrades wheel to 3x max')
  assert.equal(api.getCombo().maxComboMult, 3)

  // Next hit at 3x max receives exact 3x combo multiplier!
  h.setNow(13.4)
  h.setTier(0) // 100 raw * 3x combo (same gun, streak 2) = 300 pts
  const beforeMax = h.sandbox.points
  api.shoot()
  assert.equal(h.sandbox.points - beforeMax, 300, 'max 3x combo wheel triples hit score')

  // Timer expiry drops combo wheel back to 1x while preserving maxComboMult
  api.updateCombo(api.getCombo().comboUntil + 0.05)
  assert.equal(api.getCombo().comboPoints, 0, 'combo wheel resets after decay timer')
  assert.equal(api.comboMultiplier(), 1)
  assert.equal(api.getCombo().maxComboMult, 3, 'maxComboMult persists after decay')

  // Taking damage (dropCombo) resets combo wheel back to 1x
  h.setNow(20)
  h.setTier(2)
  api.shoot()
  assert.ok(api.getCombo().comboPoints >= 300)
  api.dropCombo()
  assert.equal(api.getCombo().comboPoints, 0)
  assert.equal(api.comboMultiplier(), 1)
}

console.log('Slash, air 3x boost, combo wheel, and 3D popup regression tests passed')
