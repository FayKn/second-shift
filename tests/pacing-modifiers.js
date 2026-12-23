'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const root = path.resolve(__dirname, '..')

function makeElement(tag, id = '') {
  const attrs = new Map()
  const classes = new Set()
  const children = []
  return {
    tagName: tag.toUpperCase(),
    id,
    className: '',
    textContent: '',
    value: '0',
    disabled: false,
    hidden: false,
    open: false,
    dataset: {},
    style: {
      transform: '',
      setProperty(k, v) {
        this[k] = v
      },
    },
    children,
    classList: {
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) classes.delete(c)
          else classes.add(c)
        } else if (force) classes.add(c)
        else classes.delete(c)
      },
      contains: (c) => classes.has(c),
    },
    setAttribute(k, v) {
      attrs.set(k, String(v))
    },
    getAttribute(k) {
      return attrs.get(k)
    },
    append(...nodes) {
      children.push(...nodes)
    },
    querySelector(sel) {
      if (sel === '.mod-pill') {
        for (const c of children) {
          for (const g of c.children || []) {
            if (g.className === 'mod-pill') return g
          }
        }
      }
      return null
    },
    showModal() {
      this.open = true
    },
    close() {
      this.open = false
    },
    focus() {},
  }
}

function makeChart(bpm, duration = 60, section = 'drop', energy = 0.85, density = 0.7) {
  const step = 60 / bpm
  const beats = []
  for (let t = 0; t < duration; t += step) {
    beats.push({
      time: Number(t.toFixed(5)),
      energy,
      bass: 0.7,
      treble: 0.6,
      onset: 0.8,
      density,
      section,
    })
  }
  const roles = ['Runner', 'Charger', 'Shooter', 'Heavy', 'Drone']
  const cues = []
  // Match real charts where cues land roughly every 2 beats (or every beat at <=130 BPM).
  const stride = bpm <= 130 ? 1 : 2
  for (let i = 4; i < beats.length - 2; i += stride) {
    cues.push({
      time: beats[i].time,
      type: roles[cues.length % roles.length],
      bearing: (cues.length % 2 ? 1 : -1) * (cues.length % 3 === 0 ? 1 : 2),
      depth: cues.length % 3,
    })
  }
  return {
    version: 1,
    duration,
    beats,
    cues,
    visuals: { accent: '#ed1639', lift: 1, pulse: 1 },
  }
}

function makeHarness() {
  const storageMap = new Map()
  const localStorage = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
  }

  const dom = {
    '#difficulty': makeElement('div', 'difficulty'),
    '#loadoutHud': makeElement('div', 'loadoutHud'),
    '#sens': makeElement('input', 'sens'),
    '#offset': makeElement('input', 'offset'),
    '#modifiersPicker': makeElement('dialog', 'modifiersPicker'),
    '#modifiersGrid': makeElement('div', 'modifiersGrid'),
    '#chooseModifiers': makeElement('button', 'chooseModifiers'),
    '#modifiersSummary': makeElement('b', 'modifiersSummary'),
    '#modifiersStatus': makeElement('span', 'modifiersStatus'),
    '#resetModifiers': makeElement('button', 'resetModifiers'),
    '#closeModifiers': makeElement('button', 'closeModifiers'),
    '#modifiersDone': makeElement('button', 'modifiersDone'),
  }
  dom['#sens'].value = '100'
  dom['#offset'].value = '0'

  const document = {
    body: { classList: { toggle() {} } },
    pointerLockElement: null,
    hidden: false,
    addEventListener() {},
    exitPointerLock() {},
    querySelector: () => null,
    createElement: (tag) => makeElement(tag),
  }

  let clock = 0
  const feedbacks = []
  const sounds = []
  const tracks = [
    { name: 'Slow 120', bpm: 120, offset: 0, chart: makeChart(120, 40) },
    { name: 'Mid 200', bpm: 200, offset: 0, chart: makeChart(200, 40) },
    { name: 'Fast 270', bpm: 270, offset: 0, chart: makeChart(270, 40) },
    { name: 'Hyper 280', bpm: 280, offset: 0, chart: makeChart(280, 40) },
  ]

  const sandbox = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Map,
    Set,
    WeakMap,
    Float32Array,
    Int32Array,
    Uint8Array,
    Uint16Array,
    Uint32Array,
    JSON,
    Infinity,
    NaN,
    isNaN,
    isFinite,
    document,
    localStorage,
    $: (sel) => dom[sel] || null,
    tracks,
    index: 1,
    state: 'play',
    yaw: 0,
    pitch: 0,
    walk: 0,
    kick: 0,
    health: 6,
    points: 0,
    kills: 0,
    beatHits: 0,
    speedScore: 0,
    airScore: 0,
    lastShot: -10,
    hurtUntil: -1,
    nextSpawn: 0,
    keys: new Set(),
    actors: [],
    pillars: [],
    radius: 44,
    tau: Math.PI * 2,
    ink: 0x101827,
    glow: 0x00ffff,
    light: 0xffffff,
    canvas: { requestPointerLock() {} },
    songTime: () => clock,
    feedback: (msg) => feedbacks.push(msg),
    sound: (f) => sounds.push(f),
    replayAttack() {},
    pause() {},
    resume() {},
    shatter() {},
    castCue: (cue) => ({ role: cue.type, id: null }),
    staff: { members: [], animate() {}, model: () => new sandbox.T.Group() },
  }
  sandbox.self = sandbox.window = sandbox.globalThis = sandbox

  vm.runInNewContext(fs.readFileSync(path.join(root, 'three.min.js'), 'utf8'), sandbox, {
    filename: 'three.min.js',
  })
  const T = sandbox.THREE
  const V = T.Vector3
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(73, 16 / 9, 0.02, 180)
  camera.rotation.order = 'YXZ'
  scene.add(camera)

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

  Object.assign(sandbox, {
    T,
    V,
    scene,
    camera,
    studio,
    fromStudio,
    cube: new T.BoxGeometry(1, 1, 1),
    enemy: fromStudio(studio.models.Runner),
    solid: (c) => new T.MeshBasicMaterial({ color: c }),
    group(p, x = 0, y = 0, z = 0) {
      const g = new T.Group()
      p.add(g)
      g.position.set(x, y, z)
      return g
    },
    mesh(p, geo, c, x, y, z, w, h, d) {
      const mat = typeof c === 'object' ? c : new T.MeshBasicMaterial({ color: c })
      const o = new T.Mesh(geo, mat)
      p.add(o)
      o.position.set(x, y, z)
      o.scale.set(w, h, d)
      return o
    },
    box(p, c, x, y, z, w, h, d) {
      return sandbox.mesh(p, sandbox.cube, c, x, y, z, w, h, d)
    },
    gem(p, c, x, y, z, w, h, d) {
      return sandbox.mesh(p, sandbox.cube, c, x, y, z, w, h, d)
    },
    shadow() {},
    pose() {},
    player: new V(0, 0, 3),
    forward: new V(0, 0, -1),
    side: new V(1, 0, 0),
    groundAt: () => 0,
    ground: () => 0,
    moveBody(pos, delta) {
      pos.add(delta)
      return 0
    },
    distanceToBody: () => Infinity,
    remove(n) {
      const i = sandbox.actors.indexOf(n)
      if (i >= 0) sandbox.actors.splice(i, 1)
    },
  })

  for (const file of [
    'beat-audio.js',
    'timeline.js',
    'attacks.js',
    'modifiers.js',
    'controls.js',
    'enemies.js',
    'weapons.js',
  ]) {
    vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, {
      filename: file,
    })
  }

  // Wire grade() matching game.js (with alwaysPerfect support).
  vm.runInNewContext(
    `
    function gradeWindows(interval) { return timingWindows(interval, level.window) }
    function grade(t) {
      if (typeof hasModifier === 'function' && hasModifier('alwaysPerfect')) return 2
      const { delta, interval } = playhead(t)
      return timingTier(delta, interval, level.window)
    }
    globalThis.__api = {
      levels,
      getLevel: () => level,
      setLevel: (i) => { level = levels[i] },
      tempoBpm,
      tempoPace,
      enemyCap,
      spawnSpacing,
      schedule,
      spawn,
      advance,
      launch,
      hurt,
      hazards,
      arsenal,
      equip,
      shoot,
      weaponCadence,
      poseWeapon,
      dash,
      slide,
      jump,
      resetMotion,
      velocity,
      MODIFIER_DEFS,
      modifiers,
      hasModifier,
      activeModifiers,
      setModifier,
      resetModifiers,
      grade,
      setSpawnVars: (ns, nc, wi, sc) => { nextSpawn = ns; nextCue = nc; waveIndex = wi; spawnCredit = sc },
      getMouseFiring: () => mouseFiring,
      setMouseFiring: (v) => { mouseFiring = v },
      getLocked: () => locked,
      setLocked: (v) => { locked = v },
      getAirState: () => ({ grounded, airDash, airChain, slideUntil, dashReady, height, vertical }),
      setAirState: (s) => {
        if ('grounded' in s) grounded = s.grounded
        if ('airDash' in s) airDash = s.airDash
        if ('airChain' in s) airChain = s.airChain
        if ('slideUntil' in s) slideUntil = s.slideUntil
        if ('dashReady' in s) dashReady = s.dashReady
        if ('height' in s) height = s.height
        if ('vertical' in s) vertical = s.vertical
      },
      getInvulnerable: () => invulnerable,
      setInvulnerable: (v) => { invulnerable = v },
    }
    `,
    sandbox,
  )

  return {
    sandbox,
    dom,
    storageMap,
    feedbacks,
    sounds,
    api: sandbox.__api,
    setClock(t) {
      clock = t
    },
    clearRun() {
      sandbox.actors.length = 0
      sandbox.__api.hazards.length = 0
      sandbox.__api.setSpawnVars(0, 0, 0, 0)
      sandbox.lastShot = -10
      for (const g of sandbox.__api.arsenal) {
        g.fired = -10
        g.recovery = undefined
      }
      sandbox.__api.resetMotion()
      sandbox.player.set(0, 0, 3)
      sandbox.health = sandbox.__api.getLevel().hp
      feedbacks.length = 0
      sounds.length = 0
    },
  }
}

const h = makeHarness()
const { sandbox, dom, api } = h

// 1. Tempo helpers behave monotonically from slow (120 BPM) to crazy fast (280+ BPM).
assert.equal(Math.round(api.tempoBpm(60 / 120)), 120)
assert.equal(Math.round(api.tempoBpm(60 / 280)), 280)
assert.ok(api.tempoPace(60 / 120) < 0.9, '120 BPM pace should breathe (< 0.9)')
assert.ok(Math.abs(api.tempoPace(60 / 180) - 1) < 1e-6, '180 BPM is 1.0x anchor')
assert.ok(api.tempoPace(60 / 280) > 1.2, '280 BPM pace should feel noticeably faster (> 1.2x)')

// 2. BPM-scaled enemy spawn patterns: higher BPM produces more spawns over the same wall time.
function countSpawns(trackIdx, levelIdx) {
  h.clearRun()
  sandbox.index = trackIdx
  api.setLevel(levelIdx)
  let total = 0
  const cues = sandbox.tracks[trackIdx].chart.cues
  for (const cue of cues) {
    api.schedule(cue.time + 0.001)
    total += sandbox.actors.length
    sandbox.actors.length = 0
  }
  return total
}

const norm120 = countSpawns(0, 1)
const norm200 = countSpawns(1, 1)
const norm280 = countSpawns(3, 1)
assert.ok(
  norm200 > norm120 * 1.4 && norm280 > norm200 * 1.35,
  `Normal spawns should ramp strongly with BPM: 120=${norm120}, 200=${norm200}, 280=${norm280}`,
)

// Difficulty levels clearly separate enemy spawn counts at the same BPM.
const easy200 = countSpawns(1, 0)
const hard200 = countSpawns(1, 2)
assert.ok(
  easy200 < norm200 && norm200 < hard200,
  `Difficulty should scale spawn volume: Easy=${easy200}, Normal=${norm200}, Hard=${hard200}`,
)

const easy280 = countSpawns(3, 0)
const hard280 = countSpawns(3, 2)
assert.ok(
  easy280 < norm280 && norm280 < hard280,
  `280 BPM difficulty scaling: Easy=${easy280}, Normal=${norm280}, Hard=${hard280}`,
)

// Opening cue ALWAYS spawns exactly 1 enemy (preserves opening sightline & smoke tests).
for (const trackIdx of [0, 1, 2, 3]) {
  for (const lvl of [0, 1, 2]) {
    h.clearRun()
    sandbox.index = trackIdx
    api.setLevel(lvl)
    const first = sandbox.tracks[trackIdx].chart.cues[0]
    api.schedule(first.time + 0.001)
    assert.equal(sandbox.actors.length, 1, `opening cue spawns 1 enemy (track ${trackIdx}, lvl ${lvl})`)
  }
}

// Enemy cap stays exact level.cap at <= 205 BPM and opens extra headroom at 270-280 BPM.
api.setLevel(2)
assert.equal(api.enemyCap({ interval: 60 / 120 }), 15)
assert.equal(api.enemyCap({ interval: 60 / 200 }), 15)
assert.ok(api.enemyCap({ interval: 60 / 280 }) > 15, '280 BPM adds arena cap headroom')

// 3. BPM-scaled rate of fire across all 3 weapons!
sandbox.index = 0 // 120 BPM
const echo120 = api.weaponCadence(api.arsenal[0], 0, 5)
const guitar120 = api.weaponCadence(api.arsenal[1], 1, 5)
const sub120 = api.weaponCadence(api.arsenal[2], 2, 5)

sandbox.index = 3 // 280 BPM
const echo280 = api.weaponCadence(api.arsenal[0], 0, 5)
const guitar280 = api.weaponCadence(api.arsenal[1], 1, 5)
const sub280 = api.weaponCadence(api.arsenal[2], 2, 5)

assert.ok(echo280.baseDelay < echo120.baseDelay * 0.7, 'Echo fires faster at 280 BPM')
assert.ok(guitar280.baseDelay < guitar120.baseDelay * 0.7, 'Overdrive swings faster at 280 BPM')
assert.ok(sub280.baseDelay < sub120.baseDelay * 0.6, 'Sub Bass reloads faster at 280 BPM')

// Sub Bass at 270 BPM still stays on cooldown 1 beat later (smoke.py invariant) and is ready by beat +2!
h.clearRun()
sandbox.index = 2 // 270 BPM
api.setLevel(1)
api.equip(2)
const beat270 = 60 / 270
h.setClock(beat270 * 12)
api.shoot()
const subFired = sandbox.lastShot
h.setClock(beat270 * 13)
api.shoot()
assert.equal(sandbox.lastShot, subFired, 'Sub Bass stays on cooldown 1 beat later at 270 BPM')
h.setClock(beat270 * 14)
api.shoot()
assert.ok(sandbox.lastShot > subFired, 'Sub Bass fires cleanly every 2 beats at 270 BPM')

// 4. Enemy movement, attack readiness, and bolt speed scale with BPM and difficulty.
function sampleBoltSpeed(trackIdx, levelIdx) {
  h.clearRun()
  sandbox.index = trackIdx
  api.setLevel(levelIdx)
  h.setClock(2)
  const shooter = api.spawn([0, 0, 0], 2, 0, 'Shooter')
  api.launch(shooter, 2)
  return api.hazards[0].dir.length()
}
assert.ok(
  sampleBoltSpeed(3, 1) > sampleBoltSpeed(0, 1) * 1.18,
  'Bolts travel faster at 280 BPM than 120 BPM',
)
assert.ok(
  sampleBoltSpeed(1, 2) > sampleBoltSpeed(1, 0) * 1.4,
  'Bolts travel faster on Hard than Easy',
)

// 5. Modifiers menu defaults, persistence, UI updates, and reset.
assert.equal(api.activeModifiers().length, 0, 'Base state has zero active modifiers')
assert.equal(dom['#modifiersSummary'].textContent, 'Standard')
assert.equal(dom['#modifiersGrid'].children.length, api.MODIFIER_DEFS.length)
assert.equal(dom['#resetModifiers'].disabled, true)

// Open modal, toggle a modifier, verify UI + localStorage persistence.
dom['#chooseModifiers'].onclick()
assert.equal(dom['#modifiersPicker'].open, true)
dom['#modifiersGrid'].children[0].onclick() // infiniteHealth
assert.equal(api.hasModifier('infiniteHealth'), true)
assert.equal(dom['#modifiersSummary'].textContent, '1 active')
assert.equal(dom['#chooseModifiers'].classList.contains('has-mods'), true)
assert.equal(dom['#resetModifiers'].disabled, false)
assert.ok(JSON.parse(h.storageMap.get('second-shift.modifiers.v1')).infiniteHealth === true)

// 5a. Infinite Health modifier prevents HP loss.
h.clearRun()
api.setLevel(2) // Hard: 4 HP
sandbox.health = 4
api.setInvulnerable(0)
api.hurt(new sandbox.V(0, 0, 0), 5, 'BOLT')
assert.equal(sandbox.health, 4, 'Infinite Health prevents HP loss')
assert.ok(h.feedbacks.at(-1).includes('∞ HP'))

api.setModifier('infiniteHealth', false)
api.setInvulnerable(0)
api.hurt(new sandbox.V(0, 0, 0), 6, 'BOLT')
assert.equal(sandbox.health, 3, 'Turning off Infinite Health restores normal damage')

// 5b. Instant Reload removes weapon recovery delays (even Sub Bass!).
api.setModifier('instantReload', true)
h.clearRun()
sandbox.index = 0 // 120 BPM (normal Sub Bass delay ~0.88s)
api.equip(2)
h.setClock(4.0)
api.shoot()
const firstSub = sandbox.lastShot
h.setClock(4.08) // only 80ms later!
api.shoot()
assert.ok(sandbox.lastShot > firstSub, 'Instant Reload lets Sub Bass refire within 80ms')

// 5c. Full Auto + Instant Reload continuous cadence vs Full Auto off.
api.setModifier('fullAuto', true)
h.setClock(4.15)
api.shoot(true)
assert.equal(sandbox.lastShot, 4.15, 'Full Auto fires smoothly when held')
api.setModifier('instantReload', false)
api.setModifier('fullAuto', false)

// 5d. Always Perfect forces grade() === 2 even right between beats!
sandbox.index = 0 // 120 BPM (beat = 0.5s; 0.25s is dead off-beat)
assert.equal(api.grade(5.25), 0, 'Off-beat without Always Perfect grades 0')
api.setModifier('alwaysPerfect', true)
assert.equal(api.grade(5.25), 2, 'Always Perfect forces grade 2 off-beat')
api.setModifier('alwaysPerfect', false)

// 5e. Infinite Air removes air-chain cap and dash lockouts.
api.setModifier('infiniteAir', true)
h.clearRun()
sandbox.index = 1
h.setClock(2.15) // off-beat
api.setAirState({ grounded: false, height: 3, airChain: 12, airDash: true, slideUntil: 0, dashReady: 0 })
api.velocity.set(0, 0, -20)
api.dash()
assert.equal(api.getAirState().airDash, false, 'Infinite Air never locks out airDash')
assert.equal(api.jump(2.15), true, 'Infinite Air allows unlimited air jumps past maxAirChain')
assert.equal(api.getAirState().airChain, 13)
api.setModifier('infiniteAir', false)

// 5f. Swarm Overdrive raises cap and multiplies spawns.
api.setLevel(1)
const baseCap200 = api.enemyCap({ interval: 60 / 200 })
const baseCount200 = countSpawns(1, 1)
api.setModifier('swarmMode', true)
assert.ok(api.enemyCap({ interval: 60 / 200 }) > baseCap200 * 1.4, 'Swarm Overdrive raises cap')
assert.ok(countSpawns(1, 1) > baseCount200 * 1.5, 'Swarm Overdrive dramatically boosts wave spawns')

// 6. Enemy spawning is completely deterministic across runs for identical song + settings.
function recordSpawnSequence(trackIdx, levelIdx, swarm = false) {
  api.setModifier('swarmMode', swarm)
  h.clearRun()
  sandbox.index = trackIdx
  api.setLevel(levelIdx)
  const seq = []
  const cues = sandbox.tracks[trackIdx].chart.cues
  for (const cue of cues) {
    api.schedule(cue.time + 0.001)
    for (const a of sandbox.actors) {
      seq.push({
        time: cue.time,
        name: a.name,
        id: a.id,
        x: Number(a.obj.position.x.toFixed(4)),
        z: Number(a.obj.position.z.toFixed(4)),
        turn: a.turn,
      })
    }
    sandbox.actors.length = 0
  }
  api.setModifier('swarmMode', false)
  return seq
}

for (const [trackIdx, levelIdx, swarm] of [
  [0, 0, false],
  [1, 1, false],
  [3, 2, false],
  [2, 2, true],
]) {
  const runA = recordSpawnSequence(trackIdx, levelIdx, swarm)
  const runB = recordSpawnSequence(trackIdx, levelIdx, swarm)
  assert.ok(runA.length > 10, `expected substantial spawns for track ${trackIdx}`)
  assert.deepEqual(runA, runB, `spawns must be identical across runs (track ${trackIdx}, lvl ${levelIdx}, swarm=${swarm})`)
}

// Reset modifiers returns cleanly to Standard.
dom['#resetModifiers'].onclick()
assert.equal(api.activeModifiers().length, 0)
assert.equal(dom['#modifiersSummary'].textContent, 'Standard')
assert.equal(dom['#chooseModifiers'].classList.contains('has-mods'), false)
dom['#modifiersDone'].onclick()
assert.equal(dom['#modifiersPicker'].open, false)

console.log('BPM pacing, difficulty scaling, and custom modifiers tests passed:', {
  spawnsNormal: { bpm120: norm120, bpm200: norm200, bpm280: norm280 },
  spawns200ByDiff: { easy: easy200, normal: norm200, hard: hard200 },
  spawns280ByDiff: { easy: easy280, normal: norm280, hard: hard280 },
  fireDelays120vs280: {
    echo: [Number(echo120.baseDelay.toFixed(3)), Number(echo280.baseDelay.toFixed(3))],
    overdrive: [Number(guitar120.baseDelay.toFixed(3)), Number(guitar280.baseDelay.toFixed(3))],
    subBass: [Number(sub120.baseDelay.toFixed(3)), Number(sub280.baseDelay.toFixed(3))],
  },
})
