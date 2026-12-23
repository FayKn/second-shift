'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const root = path.resolve(__dirname, '..')

function makeEnv({ bpm = 200, arenaRadius = 45, pillars = [], groundFn = null } = {}) {
  let clock = 0
  let beatInterval = 60 / bpm
  let gradeOverride = null
  const feedbacks = []
  const sounds = []
  const difficultyButtons = []

  const document = {
    addEventListener() {},
    body: { classList: { toggle() {} } },
    pointerLockElement: null,
    hidden: false,
    exitPointerLock() {},
    createElement(tag) {
      return {
        tagName: tag.toUpperCase(),
        textContent: '',
        attrs: {},
        setAttribute(k, v) {
          this.attrs[k] = String(v)
        },
      }
    },
  }

  const elements = {
    '#difficulty': {
      children: difficultyButtons,
      append(el) {
        difficultyButtons.push(el)
      },
    },
    '#sens': { value: '100' },
  }

  const sandbox = {
    Math,
    Number,
    Set,
    Array,
    Object,
    String,
    Boolean,
    Infinity,
    NaN,
    document,
    $: (sel) => elements[sel] || { textContent: '', value: '0', classList: { toggle() {} } },
    state: 'play',
    yaw: 0,
    pitch: 0,
    walk: 0,
    keys: new Set(),
    canvas: { requestPointerLock() {} },
    songTime: () => clock,
    pillars,
    index: 0,
    tracks: [{ chart: { beats: [] } }],
    timingOffset: () => 0,
    gradeWindows: (interval) => ({ closeSec: Math.min(0.09, 0.325 * interval) }),
    playhead: (t) => {
      const phase = t / beatInterval
      const nearest = Math.round(phase) * beatInterval
      return { interval: beatInterval, phase, delta: t - nearest }
    },
    feedback: (msg, dur) => feedbacks.push({ t: clock, msg, dur }),
    sound: (freq) => sounds.push({ t: clock, freq }),
    pause() {},
    resume() {},
    shoot() {},
    equip() {},
  }

  const ctx = vm.createContext(sandbox)
  const run = (code) => vm.runInContext(code, ctx)

  sandbox.grade = (t) => {
    if (gradeOverride !== null) return gradeOverride
    const { delta, interval } = sandbox.playhead(t)
    const err = Math.abs(delta)
    const win = run('level.window')
    const perfect = Math.min(0.045, 0.16 * interval) * win
    const close = Math.min(0.09, 0.325 * interval) * win
    if (err <= perfect) return 2
    if (err <= close) return 1
    return 0
  }

  vm.runInContext(fs.readFileSync(path.join(root, 'three.min.js'), 'utf8'), ctx, {
    filename: 'three.min.js',
  })

  const T = sandbox.THREE
  const V = T.Vector3
  sandbox.T = T
  sandbox.V = V
  sandbox.player = new V(0, 0, 0)
  sandbox.forward = new V(0, 0, -1)
  sandbox.side = new V(1, 0, 0)
  sandbox.camera = {
    position: new V(),
    rotation: {
      x: 0,
      y: 0,
      z: 0,
      set(x, y, z) {
        this.x = x
        this.y = y
        this.z = z
      },
    },
    fov: 73,
    updateProjectionMatrix() {},
  }

  sandbox.groundAt =
    groundFn ||
    ((x, z) => {
      const r = Math.hypot(x, z)
      if (r <= 14) return 0
      if (r < 24) return 2.4 * ((r - 14) / 10)
      if (r < 34) return 2.4
      const bank = Math.max(0, Math.min(1, (r - 34) / 10))
      return 2.4 + 4.2 * bank
    })
  sandbox.ground = (pos) => sandbox.groundAt(pos.x, pos.z)
  sandbox.radius = arenaRadius
  vm.runInContext(fs.readFileSync(path.join(root, 'courses.js'), 'utf8'), ctx, {
    filename: 'courses.js',
  })
  vm.runInContext(fs.readFileSync(path.join(root, 'controls.js'), 'utf8'), ctx, {
    filename: 'controls.js',
  })

  // Expose top-level let/const bindings from controls.js for convenient test inspection.
  const bindings = [
    'level',
    'height',
    'vertical',
    'dashUntil',
    'dashReady',
    'slideUntil',
    'slideReady',
    'invulnerable',
    'velocity',
    'grounded',
    'airDash',
    'jumpQueued',
    'airChain',
    'airSlideSpent',
    'airSlideReady',
    'airJumpReady',
    'maxAirChain',
    'maxSpeed',
    'cameraRoll',
  ]
  const sb = new Proxy(sandbox, {
    get(target, prop) {
      if (typeof prop === 'string' && bindings.includes(prop)) return run(prop)
      return target[prop]
    },
    set(target, prop, value) {
      if (typeof prop === 'string' && bindings.includes(prop)) {
        sandbox.__val = value
        run(`${prop} = __val`)
        return true
      }
      target[prop] = value
      return true
    },
  })

  function setTime(t) {
    clock = t
  }
  function step(duration, dt = 1 / 90) {
    let left = duration
    while (left > 1e-9) {
      const s = Math.min(left, dt)
      clock += s
      sandbox.movePlayer(s, clock)
      left -= s
    }
  }
  function nextBeat(minTime) {
    return Math.ceil((minTime - 1e-9) / beatInterval) * beatInterval
  }

  return {
    sb,
    V,
    feedbacks,
    sounds,
    get clock() {
      return clock
    },
    setTime,
    setBpm(b) {
      beatInterval = 60 / b
    },
    setGrade(g) {
      gradeOverride = g
    },
    step,
    nextBeat,
  }
}

// 1. Existing movement, slide-dash, air-strafe, and ordinary one-off air dash limit.
{
  const env = makeEnv({ bpm: 200 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.3) // exact beat

  // Ground slide lowers camera under 1m for bolt ducking.
  sb.slide()
  env.step(0.01)
  assert.ok(sb.camera.position.y < 1, 'ground slide should lower camera below 1m')
  assert.equal(sb.motionLabel(env.clock), '  /  SLIDE', 'ground slide motion label')

  // Ground slide-dash + slide-jump carry momentum into air.
  sb.resetMotion()
  sb.player.set(0, 0, 6)
  env.setTime(0.6)
  sb.slide()
  sb.dash()
  assert.ok(sb.velocity.length() >= 34, 'slide-dash speed >= 34')
  assert.ok(sb.dashReady - 0.6 < 0.7, 'on-beat dash recharge < 0.7s')
  assert.equal(sb.jump(0.6), true, 'slide jump executes')
  env.step(0.15)
  assert.ok(sb.height > 0.5 && sb.velocity.length() > 33, 'slide jump carries momentum')
  assert.equal(sb.velocity.y, 0, 'velocity remains horizontal')

  // Ordinary air strafe still adds lateral velocity.
  sb.keys.add('KeyD')
  const vx = sb.velocity.x
  env.step(0.1)
  assert.ok(sb.velocity.x > vx, 'ordinary air strafe works')
  sb.keys.clear()

  // Ordinary air dash when NOT air sliding preserves strictly one air dash per jump (even on-beat!).
  env.setTime(env.nextBeat(env.clock))
  sb.dashReady = 0
  sb.dash()
  assert.equal(sb.airDash, true, 'ordinary air dash sets airDash=true')
  sb.dashReady = 0
  sb.dash()
  assert.equal(sb.dashReady, 0, 'ordinary air dash blocks second dash until landing')
}

// 2. Anti-hover: slow walk jump cannot initiate air slide; label does not hint shift slide.
{
  const env = makeEnv({ bpm: 200 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.3)
  sb.keys.add('KeyW')
  env.step(0.5) // accelerate to walk speed (~7.6 m/s)
  assert.ok(sb.velocity.length() < 8.5, 'normal walk speed stays near 7.6 m/s')
  sb.jump(env.clock)
  env.step(0.2)
  assert.equal(sb.motionLabel(env.clock), '  /  AIR', 'slow air does not advertise air slide')
  sb.slide()
  assert.ok(env.clock >= sb.slideUntil, 'cannot start air slide below minimum speed')
}

// 3. Midair initiation after slide-jump is NOT blocked by ground slide cooldown; sustained glide + carving + low profile.
{
  const env = makeEnv({ bpm: 200, groundFn: () => 0 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.3)
  sb.slide()
  sb.dash()
  sb.jump(env.clock)
  env.step(0.32) // near jump apex, well before ground slideReady (0.3 + 0.76 = 1.06)!
  assert.equal(
    sb.motionLabel(env.clock),
    '  /  AIR  /  SHIFT SLIDE',
    'fast air advertises shift slide in motion label',
  )
  env.setGrade(0) // test off-beat initiation
  sb.slide()
  assert.ok(env.clock < sb.slideUntil, 'midair slide initiates even before ground slideReady')
  assert.equal(sb.motionLabel(env.clock), '  /  AIR SLIDE', 'active air slide label')
  const hStart = sb.height

  // Carve right while air sliding and compare airtime & curve.
  sb.keys.add('KeyD')
  const headingBefore = Math.atan2(sb.velocity.x, -sb.velocity.z)
  env.step(0.35)
  const headingAfter = Math.atan2(sb.velocity.x, -sb.velocity.z)
  assert.ok(headingAfter > headingBefore + 0.35, 'air slide carves responsively with WASD')
  assert.ok(sb.camera.rotation.z < -0.02, 'camera banks smoothly into right carve')
  assert.ok(
    sb.camera.position.y - sb.height < 0.85,
    'air slide keeps low projectile-ducking profile',
  )
  assert.ok(!sb.grounded, 'fast air slide sustains airtime')
  assert.ok(sb.height < hStart + 0.25, 'air slide does not gain cheap upward height')

  // Air-braking with S drops speed and exits/stalls slide for diving behind cover.
  sb.keys.clear()
  // Align backward key against current velocity by looking along velocity first.
  const velYaw = Math.atan2(-sb.velocity.x, -sb.velocity.z)
  sb.look(sb.yaw - velYaw, 0)
  sb.keys.add('KeyS')
  const speedBeforeBrake = sb.velocity.length()
  env.step(0.25)
  assert.ok(
    sb.velocity.length() < speedBeforeBrake * 0.65,
    'holding opposite direction air-brakes rapidly',
  )
}

// 4. Midair initiation from standing jump + ordinary air dash -> on-beat Shift enters chain and renews airDash.
{
  const env = makeEnv({ bpm: 200 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.15) // off-beat
  sb.jump(env.clock)
  env.step(0.15) // clock = 0.30 (on-beat)
  sb.dash() // ordinary air dash (25 m/s) -> airDash = true
  assert.equal(sb.airDash, true, 'ordinary air dash sets airDash')
  assert.ok(sb.velocity.length() >= 25, 'air dash gives speed above airSlideStart')
  env.step(0.3) // clock = 0.60 (next beat!)
  sb.slide() // beat air slide catches the momentum and renews airDash!
  assert.ok(env.clock < sb.slideUntil, 'midair slide initiates after air dash')
  assert.equal(sb.airDash, false, 'on-beat air slide renews airDash into chain')
  assert.equal(sb.motionLabel(env.clock), '  /  AIR SLIDE ×1', 'motion label tracks chain count')
}

// 5. Full high-level airborne rhythm chain across 90..270 BPM + hard chain cap + altitude ceiling.
for (const bpm of [90, 120, 200, 230, 270]) {
  const env = makeEnv({ bpm, arenaRadius: 48, groundFn: () => 0 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  sb.player.set(24, 0, 0)
  env.setTime(env.nextBeat(0.5))

  // Opener: ground slide-dash -> slide-jump
  sb.slide()
  sb.dash()
  sb.jump(env.clock)
  const takeoffTime = env.clock
  let maxClearance = 0
  let totalDist = 0
  let prevPos = sb.player.clone()
  let chainsExecuted = 0

  // Realistic high-skill player: catch apex into air slide, orbit inside 48m arena,
  // and choose Beat Air-Jump when low or Beat Air-Slide Dash when cruising.
  sb.keys.add('KeyW')
  while (!sb.grounded && env.clock - takeoffTime < 12) {
    const s = 1 / 90
    sb.look(-1.55 * s, 0)
    env.step(s, s)
    totalDist += sb.player.distanceTo(prevPos)
    prevPos.copy(sb.player)
    maxClearance = Math.max(maxClearance, sb.height - sb.ground(sb.player))
    if (sb.grounded) break
    if (sb.canAirSlide(env.clock) && sb.vertical <= 0.5) sb.slide()
    if (sb.grade(env.clock) === 2 && env.clock < sb.slideUntil) {
      if (sb.height < 1.8 && sb.airChain < sb.maxAirChain && env.clock >= sb.airJumpReady) {
        if (sb.jump(env.clock)) chainsExecuted++
      } else if (!sb.airDash && env.clock >= sb.dashReady) {
        const before = sb.airChain
        sb.dash()
        if (sb.airChain > before) chainsExecuted++
      } else if (sb.airChain < sb.maxAirChain && env.clock >= sb.airJumpReady) {
        if (sb.jump(env.clock)) chainsExecuted++
      }
    }
  }

  const airtime = env.clock - takeoffTime
  assert.equal(
    chainsExecuted,
    sb.maxAirChain,
    `${bpm} BPM should reach full chain cap (${sb.maxAirChain})`,
  )
  assert.ok(
    airtime >= 2.6,
    `${bpm} BPM sustained high-skill airtime >= 2.6s (got ${airtime.toFixed(2)}s)`,
  )
  assert.ok(totalDist >= 110, `${bpm} BPM covered >= 110m airborne (got ${totalDist.toFixed(1)}m)`)
  assert.ok(
    maxClearance < 8.0,
    `${bpm} BPM must respect altitude ceiling (< 8.0m, got ${maxClearance.toFixed(2)}m)`,
  )
}

// 5b. Beat Air-Slide Dash alone cannot climb infinitely (net altitude decreases across dashes).
{
  const env = makeEnv({ bpm: 200, arenaRadius: 50, groundFn: () => 0 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  sb.player.set(24, 0, 0)
  env.setTime(0.3)
  sb.grounded = false
  sb.height = 3.0
  sb.velocity.set(0, 0, -40)
  sb.slide()
  const startH = sb.height
  let peakH = sb.height
  sb.keys.add('KeyW')
  for (let i = 0; i < 400 && !sb.grounded; i++) {
    const s = 1 / 90
    sb.look(-1.55 * s, 0)
    env.step(s, s)
    peakH = Math.max(peakH, sb.height)
    if (
      sb.grade(env.clock) === 2 &&
      !sb.airDash &&
      env.clock >= sb.dashReady &&
      env.clock < sb.slideUntil
    ) {
      sb.dash()
    }
  }
  assert.ok(
    peakH <= startH + 0.35,
    `dash-only chain must not climb (start ${startH}, peak ${peakH.toFixed(2)})`,
  )
  assert.ok(sb.height < startH - 0.5, 'dash-only chain still loses net altitude')
}

// 5c. Multi-cycle predominantly airborne loop via jumpQueued touch-and-go resets.
{
  const env = makeEnv({ bpm: 200, arenaRadius: 48, groundFn: () => 0 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  sb.player.set(24, 0, 0)
  env.setTime(0.3)
  sb.slide()
  sb.dash()
  sb.jump(env.clock)
  sb.keys.add('KeyW')
  let airTime = 0,
    totalTime = 0,
    touchdowns = 0
  let wasAir = true
  while (totalTime < 9.0) {
    const s = 1 / 90
    sb.look(-1.55 * s, 0)
    // Queue landing jump just before touching down after chain maxes.
    if (!sb.grounded && sb.airChain >= sb.maxAirChain && sb.height < 0.35 && sb.vertical < 0) {
      sb.onkeydown({ code: 'Space', preventDefault() {} })
    }
    env.step(s, s)
    totalTime += s
    if (!sb.grounded) airTime += s
    if (wasAir && sb.airChain === 0 && sb.vertical > 7) touchdowns++
    wasAir = !sb.grounded
    if (!sb.grounded) {
      if (sb.canAirSlide(env.clock) && sb.vertical <= 0.5) sb.slide()
      if (sb.grade(env.clock) === 2 && env.clock < sb.slideUntil) {
        if (sb.height < 1.8 && sb.airChain < sb.maxAirChain && env.clock >= sb.airJumpReady) {
          sb.jump(env.clock)
        } else if (!sb.airDash && env.clock >= sb.dashReady) {
          sb.dash()
        } else if (sb.airChain < sb.maxAirChain && env.clock >= sb.airJumpReady) {
          sb.jump(env.clock)
        }
      }
    }
  }
  assert.ok(touchdowns >= 2, `expected >= 2 seamless touch-and-go resets (got ${touchdowns})`)
  assert.ok(
    airTime / totalTime >= 0.9,
    `high-skill play should be predominantly airborne (>= 90%, got ${((100 * airTime) / totalTime).toFixed(1)}%)`,
  )
}

// 6. Strict anti-infinite-height stress test (repeated Beat Air-Jumps cannot climb into the sky).
{
  const env = makeEnv({ bpm: 200, arenaRadius: 50, groundFn: () => 0 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.3)
  sb.height = 6.8
  sb.grounded = false
  sb.velocity.set(0, 0, -40)
  sb.vertical = 0
  sb.slide() // enter air slide at 6.8m clearance
  env.setTime(0.6) // next beat
  const before = sb.height
  assert.equal(sb.jump(env.clock), true, 'beat air jump executes below hard ceiling')
  const apexRise = sb.vertical > 0 ? (sb.vertical * sb.vertical) / (2 * 21) : 0
  assert.ok(before + apexRise < 7.8, 'soft/hard ceiling caps upward rise')

  // At >= 7.5m clearance, beat air jump gives zero upward lift.
  sb.resetMotion()
  sb.height = 8.0
  sb.grounded = false
  sb.velocity.set(0, 0, -40)
  sb.vertical = -2
  env.setTime(0.3)
  sb.slide()
  env.setTime(0.6)
  assert.equal(sb.jump(env.clock), true, 'beat air jump still chains horizontally at high altitude')
  assert.ok(sb.vertical <= 0, 'beat air jump never climbs above hard ceiling')
}

// 7. Chain exhaustion cannot be bypassed until touchdown; touchdown + jumpQueued resets & launches off bank.
{
  const env = makeEnv({ bpm: 200, arenaRadius: 50 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.3)
  sb.grounded = false
  sb.height = 2.5
  sb.velocity.set(0, 0, -40)
  sb.airChain = sb.maxAirChain
  sb.airDash = true
  sb.slide()
  assert.equal(sb.motionLabel(env.clock), '  /  AIR SLIDE MAX', 'max chain label')
  assert.equal(sb.airDash, true, 'beat slide cannot renew airDash past maxAirChain')
  sb.dashReady = 0
  sb.dash()
  assert.equal(sb.dashReady, 0, 'beat dash blocked when maxAirChain exhausted')
  assert.equal(sb.jump(env.clock), false, 'beat air jump blocked when maxAirChain exhausted')

  // Descending toward uphill bank with jumpQueued seamlessly resets chain and bank-launches!
  sb.player.set(0, 0, -35) // on outer bank slope (r=35..44 rises steeply)
  sb.height = sb.ground(sb.player) + 0.12
  sb.vertical = -3.0
  sb.jumpQueued = env.clock + 0.12
  env.step(0.08)
  assert.equal(sb.grounded, false, 'jumpQueued fires immediately on touchdown')
  assert.equal(sb.airChain, 0, 'touchdown resets airChain')
  assert.equal(sb.airDash, false, 'touchdown resets airDash')
  assert.ok(sb.vertical > 10, `bank ramp launch boosts vertical (${sb.vertical.toFixed(2)})`)
}

// 8. Off-beat Space during air slide near ground queues landing jump instead of eating input.
{
  const env = makeEnv({ bpm: 200, groundFn: () => 0 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.45) // off-beat
  sb.grounded = false
  sb.height = 0.2
  sb.vertical = -3
  sb.velocity.set(0, 0, -35)
  sb.slide()
  assert.equal(sb.jump(env.clock), false, 'off-beat Space returns false so onkeydown queues jump')
  sb.jumpQueued = env.clock + 0.12
  env.step(0.1)
  assert.equal(sb.grounded, false, 'queued slide-jump launches on floor contact')
  assert.ok(sb.velocity.length() > 35, 'queued landing slide-jump preserves/boosts momentum')
}

// 9. Cover pillar collision stalls air slide; sliding fast off pillar cap continues into air slide.
{
  const pillar = new (makeEnv().V)(0, 0, -10)
  const env = makeEnv({ bpm: 200, pillars: [pillar], groundFn: () => 0 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.3)
  sb.player.set(0, 0, -8)
  sb.height = 1.0
  sb.grounded = false
  sb.velocity.set(0, 0, -35)
  sb.slide()
  assert.ok(env.clock < sb.slideUntil, 'air slide active before pillar impact')
  env.step(0.12)
  assert.ok(env.clock >= sb.slideUntil, 'head-on pillar collision stalls air slide')
  assert.ok(sb.player.z > -8.6, 'pillar retains solid cover blocking')

  // Sliding fast off a pillar cap automatically carries into air slide!
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.6)
  sb.player.set(0, 0, -10)
  sb.height = 2.57
  sb.grounded = true
  sb.velocity.set(0, 0, -25)
  sb.slide()
  env.step(0.12)
  assert.equal(sb.grounded, false, 'sliding off pillar cap becomes airborne')
  assert.ok(env.clock < sb.slideUntil, 'fast ledge slide continues into air slide')
}

// 10. Off-beat air-slide dash does not grant infinite renewals.
{
  const env = makeEnv({ bpm: 200, groundFn: () => 0 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.45) // off-beat
  sb.grounded = false
  sb.height = 2.5
  sb.velocity.set(0, 0, -30)
  sb.slide()
  assert.equal(sb.airDash, false)
  sb.dash() // off-beat air-slide dash
  assert.equal(sb.airDash, true, 'off-beat air-slide dash spends airDash')
  assert.equal(sb.airChain, 0, 'off-beat air-slide dash does not increment airChain')
  assert.ok(sb.dashReady - 0.45 > 1.1, 'off-beat air-slide dash has full 1.22s recharge')
  sb.dashReady = 0
  sb.dash()
  assert.equal(sb.dashReady, 0, 'cannot dash again off-beat after spending airDash')
}

// 11. Projectile ducking profile & invulnerability i-frames during air slide / air-slide dash.
{
  const env = makeEnv({ bpm: 200, groundFn: () => 0 })
  const { sb } = env
  sb.resetMotion()
  sb.look(0, 0)
  env.setTime(0.3)
  sb.grounded = false
  sb.height = 2.0
  sb.velocity.set(0, 0, -35)
  env.step(0.01)
  const standingTop = sb.camera.position.y + 0.27
  sb.slide()
  env.step(0.01)
  const airSlideTop = sb.camera.position.y + 0.27
  const boltY = sb.height + 1.4
  assert.ok(boltY < standingTop, 'bolt at height+1.4 would hit standing airborne hitbox')
  assert.ok(boltY > airSlideTop, 'air slide shrinks vertical hurtbox so bolt clears overhead')

  // Air-slide dash grants projectile i-frames.
  sb.dash()
  assert.ok(sb.invulnerable >= env.clock + 0.18, 'air-slide dash grants invulnerability frames')
}

// 12. Skill tier differentiation: Perfect beats Close, Close beats Off-beat.
{
  function runTier(tier) {
    const env = makeEnv({ bpm: 200, groundFn: () => 0 })
    const { sb } = env
    sb.resetMotion()
    sb.look(0, 0)
    env.setTime(1.0)
    env.setGrade(tier)
    sb.grounded = false
    sb.height = 2.0
    sb.velocity.set(0, 0, -24)
    sb.slide()
    const speedAfterSlide = sb.velocity.length()
    sb.dash()
    const dashSpeed = sb.velocity.length()
    const dashCd = sb.dashReady - 1.0
    const slideSpan = sb.slideUntil - 1.0
    return { speedAfterSlide, dashSpeed, dashCd, slideSpan, airDash: sb.airDash }
  }
  const perfect = runTier(2)
  const close = runTier(1)
  const off = runTier(0)
  assert.ok(
    perfect.speedAfterSlide > close.speedAfterSlide,
    'Perfect air slide carries more speed than Close',
  )
  assert.ok(
    perfect.dashSpeed > close.dashSpeed && close.dashSpeed > off.dashSpeed,
    'dash speed scales with timing tier',
  )
  assert.ok(
    perfect.dashCd < close.dashCd && close.dashCd < off.dashCd,
    'dash cooldown rewards sharper timing',
  )
  assert.ok(
    perfect.slideSpan > close.slideSpan && close.slideSpan > off.slideSpan,
    'airtime renewal scales with timing',
  )
  assert.equal(perfect.airDash, false)
  assert.equal(close.airDash, false)
  assert.equal(off.airDash, true)
}

// Valid late-to-early input pairs must not be eaten by a wall clock.
for (const [bpm, late, early, count] of [
  [230, 0.025, 0.02, 2],
  [120, 0.025, 0.02, 1],
  [200, 0.055, 0, 2],
]) {
  const env = makeEnv({ bpm, groundFn: () => 0 }),
    { sb } = env
  const beat = 60 / bpm
  sb.grounded = false
  sb.height = 3
  sb.velocity.set(0, 0, -34)
  env.setTime(beat * 3 + late)
  sb.slide()
  sb.dash()
  assert.equal(sb.airChain, 1)
  env.setTime(beat * (3 + count) - early)
  sb.dash()
  assert.equal(sb.airChain, 2, 'beat dash on ' + bpm)
}

{
  const env = makeEnv(),
    { sb } = env
  sb.grounded = false
  sb.height = 2
  env.setTime(0.15)
  sb.dash()
  env.setTime(0.3)
  sb.slide()
  assert.ok(sb.dashReady < sb.slideUntil, 'caught air dash recharges during slide')
  env.setTime(0.6)
  assert.ok(sb.jump(0.6))
  env.setTime(0.8)
  sb.slide()
  assert.ok(sb.jump(0.9), 'jump again on consecutive 200 BPM beat')
}

{
  const env = makeEnv({ bpm: 60, groundFn: () => 0 }),
    { sb } = env
  sb.grounded = false
  sb.height = 2
  sb.velocity.set(0, 0, -40)
  env.setTime(0.15)
  sb.slide()
  assert.ok(sb.slideUntil > 1, 'off-beat entry can reach next slow beat')
  sb.keys.add('KeyW')
  sb.look((-125 * Math.PI) / 180, 0)
  env.step(0.15)
  assert.ok(
    Math.abs(sb.velocity.x) > 7 && sb.velocity.length() > 31,
    'mouse carve stays responsive',
  )
  assert.ok(Math.abs(sb.cameraRoll) > 0.01, 'carving with W banks camera')
}

{
  const env = makeEnv({ groundFn: () => 0 }),
    { sb, V } = env
  sb.pillars.push(new V(0, 0, 0))
  sb.grounded = false
  sb.height = 2.72
  sb.vertical = -3
  sb.velocity.set(0, 0, -19)
  sb.player.set(0, 0, 0.7)
  sb.slideUntil = 2
  sb.airChain = 3
  env.setTime(0.6)
  sb.onkeydown({ code: 'Space', preventDefault() {} })
  assert.equal(sb.airChain, 3, 'jump at pillar cap defers to landing')
  env.step(0.06)
  assert.ok(sb.airChain === 0 && sb.vertical > 7 && sb.height >= 2.57, 'buffer launches from cover')
}

{
  const env = makeEnv({ groundFn: (x, z) => Math.max(0, -z) }),
    { sb } = env
  sb.grounded = false
  sb.height = 0.35
  sb.vertical = -0.5
  sb.velocity.set(0, 0, -38)
  sb.slideUntil = 2
  sb.airChain = 2
  env.setTime(0.6)
  sb.onkeydown({ code: 'Space', preventDefault() {} })
  env.step(0.05)
  assert.ok(!sb.grounded && sb.vertical > 10 && !sb.airChain, 'ramp launches on buffered Space')
}

console.log('Air slide regression tests passed')
