const levels = [
  {
    id: 'easy',
    name: 'Easy',
    hp: 8,
    cap: 7,
    window: 1.15,
    speed: 0.82,
    warning: 4,
    interval: 1.6,
    spawnBeats: 4.6,
    packChance: 0,
    attackPace: 0.82,
  },
  {
    id: 'normal',
    name: 'Normal',
    hp: 6,
    cap: 11,
    window: 1,
    speed: 1,
    warning: 3,
    interval: 1.03,
    spawnBeats: 2.55,
    packChance: 0.35,
    attackPace: 1,
  },
  {
    id: 'hard',
    name: 'Hard',
    hp: 4,
    cap: 15,
    window: 0.82,
    speed: 1.24,
    warning: 2,
    interval: 0.72,
    spawnBeats: 1.85,
    packChance: 0.72,
    attackPace: 1.24,
  },
]
function modActive(id) {
  return typeof hasModifier === 'function' && hasModifier(id)
}
let level = levels[1]
for (const opt of levels) {
  const button = document.createElement('button')
  button.textContent = opt.name
  button.setAttribute('data-difficulty', opt.id)
  button.setAttribute('aria-pressed', opt === level)
  button.onclick = () => {
    level = opt
    for (const el of $('#difficulty').children) el.setAttribute('aria-pressed', el === button)
  }
  $('#difficulty').append(button)
}
const clamp = T.MathUtils.clamp
const maxSpeed = 48,
  airSlideStart = 13.5,
  airSlideStall = 11.5,
  maxAirChain = 6,
  airSoftCeiling = 4.5,
  airHardCeiling = 7.5
let locked = false,
  mouseFiring = false,
  height = 0,
  vertical = 0,
  dashUntil = 0,
  dashReady = 0,
  slideUntil = 0,
  slideReady = 0,
  invulnerable = 0
const velocity = new V()
let lastLanding = -1,
  lastAirJump = -10,
  airChain = 0,
  airSlideSpent = false,
  airSlideReady = 0,
  airJumpReady = 0,
  cameraRoll = 0
function resetMotion() {
  grounded = true
  mouseFiring = false
  airDash = airSlideSpent = false
  jumpQueued = slideStarted = lastLanding = -1
  lastAirJump = -10
  lastGround = airChain = 0
  velocity.set(0, 0, 0)
  height =
    vertical =
    dashReady =
    dashUntil =
    slideUntil =
    slideReady =
    airSlideReady =
    airJumpReady =
    invulnerable =
    cameraRoll =
      0
  camera.rotation.z = 0
}
function capture() {
  try {
    canvas.requestPointerLock?.()?.catch(() => {})
  } catch {}
}
document.onpointerlockchange = () => {
  const wasLocked = locked
  locked = document.pointerLockElement === canvas
  document.body.classList.toggle('locked', locked)
  if (locked) {
    if (state !== 'play') document.exitPointerLock()
  } else if (wasLocked) pause()
}
function look(dx, dy) {
  yaw -= dx
  pitch = clamp(pitch - dy, -1.27, 1.23)
  camera.rotation.set(pitch, yaw, cameraRoll)
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  side.set(Math.cos(yaw), 0, -Math.sin(yaw))
}
let _sensEl,
  _sensStr = '',
  _sensVal = 0.00235
function pointer(e) {
  if (state !== 'play' || !locked) return
  if (!_sensEl) _sensEl = $('#sens')
  const raw = _sensEl ? _sensEl.value : '100'
  if (raw !== _sensStr) {
    _sensStr = raw
    _sensVal = (0.00235 * Number(raw)) / 100
  }
  look(clamp(e.movementX, -100, 100) * _sensVal, clamp(e.movementY, -100, 100) * _sensVal)
}
onmousemove = pointer
oncontextmenu = (e) => {
  if (state === 'play') e.preventDefault()
}
// Mouse events fire for each button even when the other button is held.
onmousedown = (e) => {
  if (state !== 'play') return
  if (!locked) {
    capture()
    return
  }
  if (e.button === 0) {
    mouseFiring = true
    shoot()
  }
  if (e.button === 2) dash()
}
onmouseup = (e) => {
  if (e.button === 0) mouseFiring = false
}
function cycleWeapon(step) {
  equip((selected + step + arsenal.length) % arsenal.length)
}
function browsingPlayers() {
  return state === 'menu' && !$('#menu').inert && !document.querySelector('dialog[open]')
}
let lastWheel = -Infinity
document.addEventListener(
  'wheel',
  (e) => {
    if (!e.deltaY || e.ctrlKey) return
    const playing = state === 'play'
    if (!playing && !(browsingPlayers() && e.target.closest?.('#playerPicker'))) return
    e.preventDefault()
    // Keep individual wheel notches. A stream of variable pixel deltas
    // (including the momentum tail of a trackpad flick) is one gesture.
    const elapsed = e.timeStamp - lastWheel
    lastWheel = e.timeStamp
    const step = Math.abs(e.deltaY)
    const notch = e.deltaMode !== 0 || step === 100 || step === 120
    if (!notch && elapsed < 90) return
    if (playing) cycleWeapon(Math.sign(e.deltaY))
    else casting.cycle(Math.sign(e.deltaY))
  },
  { passive: false },
)
onkeydown = (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
    const step = e.code === 'ArrowLeft' ? -1 : 1
    if (state === 'play') {
      e.preventDefault()
      if (!e.repeat) cycleWeapon(step)
    } else if (browsingPlayers() && !e.target?.matches?.('input, textarea, select')) {
      e.preventDefault()
      if (!e.repeat) casting.cycle(step)
    }
    return
  }
  if (e.code === 'Escape' && !e.repeat) {
    if (document.querySelector?.('dialog[open]')) return
    if (state === 'play') pause()
    else if (state === 'pause') resume()
  } else if (state === 'play') {
    keys.add(e.code)
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
    if (e.repeat) return
    if (/^Digit[123]$/.test(e.code)) equip(Number(e.code.slice(-1)) - 1)
    if (e.code === 'Space' && !jump(songTime())) jumpQueued = songTime() + 0.12
    if (['ShiftLeft', 'ShiftRight', 'KeyC'].includes(e.code)) slide()
    if (e.code === 'KeyE') dash()
    if (e.code === 'KeyF' && typeof triggerFlourish === 'function') triggerFlourish(songTime(), false)
    if (e.code === 'KeyZ' || e.key?.toLowerCase() === 'z') skipSilence()
    if (e.code === 'KeyL' && !locked) {
      capture()
    }
  }
}
onkeyup = (e) => keys.delete(e.code)
onblur = () => {
  mouseFiring = false
  pause()
}
document.onvisibilitychange = () => {
  if (document.hidden) pause()
}
const _wish = new V(),
  _moveOld = new V(),
  _moveDelta = new V(),
  _moveTarget = new V()
function wish(out = new V()) {
  const f = +keys.has('KeyW') - keys.has('KeyS')
  const s = +keys.has('KeyD') - keys.has('KeyA')
  out.set(forward.x * f + side.x * s, 0, forward.z * f + side.z * s)
  const lenSq = out.x * out.x + out.z * out.z
  if (lenSq > 0) {
    const inv = 1 / Math.sqrt(lenSq)
    out.x *= inv
    out.z *= inv
  }
  return out
}
let grounded = true,
  slideStarted = -1,
  airDash = false,
  lastGround = 0,
  jumpQueued = -1
function boost(speed) {
  const dir = wish(_wish)
  velocity.copy(dir.lengthSq() ? dir : forward).multiplyScalar(speed)
}
// A late hit followed by an early one must fit into the timing windows.
// Air jumps and guitar strikes can chain every beat. Air dashes recharge
// over two beats at high tempos and one beat at slower tempos.
function beatReady(now, tier, quick = false) {
  const { phase, interval, delta } = playhead(now)
  const beats = tracks[index].chart.beats
  const gap = quick || interval >= 0.46 ? 1 : 2
  const slot = Math.round(phase) + gap
  const target = beats[slot]
  const at = target ? target.time + timingOffset() : now - delta + gap * interval
  const window = gradeWindows(
    target && beats[slot - 1] ? target.time - beats[slot - 1].time : interval,
  )
  const limit = quick ? 0.28 : tier === 2 ? 0.46 : 0.56
  return clamp(
    at - window.closeSec - (tier === 2 ? 0.018 : 0),
    now + (quick ? 0.1 : 0.24),
    now + limit,
  )
}
function supportHeight(x, z, feet) {
  let floor = groundAt(x, z)
  const limSq = (1.07 + 0.38) ** 2
  const pHeights = typeof pillarHeights !== 'undefined' ? pillarHeights : null
  for (let i = 0; i < pillars.length; i++) {
    const p = pillars[i]
    const dx = x - p.x,
      dz = z - p.z
    if (dx * dx + dz * dz >= limSq) continue
    const cap = (pHeights ? pHeights[i] : ground(p)) + 2.57
    if (feet >= cap - 0.001 && cap > floor) floor = cap
  }
  return floor
}
// Check the same interval buffered by Space, including rising ramps and caps.
function landingSoon() {
  for (let i = 1; i <= 4; i++) {
    const dt = i * 0.029
    const floor = supportHeight(player.x + velocity.x * dt, player.z + velocity.z * dt, height)
    if (height + vertical * dt - 1.6 * dt * dt <= floor) return true
  }
  return false
}
function canAirSlide(now = songTime()) {
  const infAir = modActive('infiniteAir')
  return (
    !grounded &&
    now >= slideUntil &&
    (infAir || (now >= airSlideReady && !airSlideSpent)) &&
    velocity.length() >= (infAir ? 6 : airSlideStart)
  )
}
function motionLabel(now = songTime()) {
  if (grounded) return now < slideUntil ? '  /  SLIDE' : ''
  const infAir = modActive('infiniteAir')
  if (now < slideUntil) {
    if (!infAir && airChain >= maxAirChain) return '  /  AIR SLIDE MAX'
    return airChain ? '  /  AIR SLIDE ×' + airChain : '  /  AIR SLIDE'
  }
  if (canAirSlide(now)) {
    return airChain ? '  /  AIR ×' + airChain + '  /  SHIFT SLIDE' : '  /  AIR  /  SHIFT SLIDE'
  }
  return airChain ? '  /  AIR ×' + airChain : '  /  AIR'
}
function dash() {
  const now = songTime()
  const infAir = modActive('infiniteAir')
  if (now < dashReady || (!grounded && airDash && !infAir)) return
  if (!grounded) lastGround = -1
  const tier = grade(now)
  const sync = tier > 0
  const link = grounded && now < slideUntil && now - slideStarted <= 0.2
  const airSlide = !grounded && now < slideUntil
  const speed = velocity.length()
  const beatInterval = playhead(now).interval
  const syncDashCd = clamp(beatInterval * 2, 0.32, 0.67)
  if (airSlide) {
    // On-beat dashes during an air slide renew airtime and speed up to the chain cap.
    const quickLink = now - slideStarted <= 0.22
    const canChain = infAir || (sync && airChain < maxAirChain)
    if (canChain) airChain++
    const maxed = !infAir && airChain >= maxAirChain
    airDash = !infAir && (!canChain || maxed)
    dashUntil = now + (sync ? 0.2 : 0.17)
    invulnerable = Math.max(invulnerable, now + 0.19)
    dashReady = infAir ? now + 0.16 : sync ? beatReady(now, tier) : now + 1.22
    if (canChain) {
      const span = clamp(beatInterval * 2.15, tier === 2 ? 0.96 : 0.86, 1.15)
      slideUntil = now + span
    } else {
      slideUntil = Math.max(slideUntil, now + 0.42)
    }
    const bonus = (sync ? (tier === 2 ? 9 : 6) : 4) + (quickLink ? 2 : 0)
    boost(Math.min(maxSpeed, Math.max(sync ? 33 : 29, speed + bonus)))
    const clearance = height - supportHeight(player.x, player.z, height)
    if (canChain) {
      vertical = Math.max(
        vertical,
        infAir || clearance < airSoftCeiling ? (tier === 2 ? 2.4 : 1.6) : -0.8,
      )
    } else {
      vertical = Math.max(vertical, -2.4)
    }
    feedback(
      canChain
        ? (tier === 2 ? 'PERFECT' : 'BEAT') +
            ' AIR DASH ×' +
            airChain +
            (maxed ? '  /  TOUCH DOWN' : '')
        : 'AIR SLIDE DASH',
      0.42,
    )
    sound(sync ? (tier === 2 ? 780 : 660) : 225)
    return
  }
  if (!grounded) airDash = !infAir
  dashUntil = now + (link ? 0.225 : 0.17)
  invulnerable = Math.max(invulnerable, now + 0.17)
  dashReady = infAir ? now + 0.18 : now + (sync ? syncDashCd : 1.22)
  if (link) {
    // A dash during the first fifth of a second of a slide can be jump-cancelled.
    slideUntil = now + 0.44
    boost(Math.min(47, Math.max(34, speed + 9) + (sync ? 4 : 0)))
    feedback(sync ? 'BEAT SLIDE DASH' : 'SLIDE DASH', 0.42)
  } else {
    slideUntil = 0
    boost(Math.min(38, Math.max(25, speed)))
    if (sync) feedback('BEAT DASH   /   FAST RECHARGE', 0.34)
  }
  sound(sync ? 660 : 225)
}
function slide() {
  const now = songTime()
  const infAir = modActive('infiniteAir')
  if (grounded) {
    if (now < slideReady || now < dashUntil) return
    slideStarted = now
    slideUntil = now + 0.58
    slideReady = now + 0.76
    if (velocity.length() < 16) boost(16)
    return
  }
  if (!canAirSlide(now)) return
  lastGround = -1
  const speed = velocity.length()
  const tier = grade(now)
  const sync = tier > 0
  const canRenew = infAir || (sync && airChain < maxAirChain)
  if (airDash && canRenew) {
    // Catching an ordinary air dash on beat transitions into the air chain.
    airChain++
    airDash = !infAir && airChain >= maxAirChain
    dashReady = infAir ? now + 0.16 : Math.min(dashReady, beatReady(now, tier))
  }
  slideStarted = now
  airSlideSpent = !infAir
  airSlideReady = infAir ? now + 0.1 : now + 0.25
  const span = canRenew
    ? clamp(playhead(now).interval * 2.1, tier === 2 ? 0.92 : 0.82, 1.1)
    : clamp(playhead(now).interval * 1.15, 0.7, 1.15)
  slideUntil = now + span
  dashUntil = Math.min(dashUntil, now)
  if (canRenew) velocity.setLength(Math.min(maxSpeed, speed + (tier === 2 ? 3.5 : 2)))
  if (vertical < 0) vertical = Math.max(vertical, canRenew ? (tier === 2 ? -0.9 : -1.4) : -2.2)
  feedback(
    canRenew
      ? (tier === 2 ? 'PERFECT AIR SLIDE' : 'BEAT AIR SLIDE') +
          (airChain
            ? ' ×' + airChain + (!infAir && airChain >= maxAirChain ? '  /  TOUCH DOWN' : '')
            : '   /   BEAT DASH OR JUMP')
      : !infAir && airChain >= maxAirChain
        ? 'AIR SLIDE MAX'
        : 'AIR SLIDE   /   BEAT DASH OR JUMP',
    0.38,
  )
  sound(canRenew ? (tier === 2 ? 620 : 520) : 310)
}
function jump(now) {
  const infAir = modActive('infiniteAir')
  if (grounded || now - lastGround <= 0.09) {
    grounded = false
    jumpQueued = lastGround = -1
    airChain = 0
    airSlideSpent = false
    airJumpReady = 0
    airSlideReady = now + 0.12
    const sliding = now < slideUntil
    if (sliding) {
      velocity.multiplyScalar(1.075).clampLength(0, maxSpeed)
      if (now < dashUntil) feedback('SLIDE JUMP', 0.38)
    }
    // Redirect part of a fast uphill run into the jump. Limit launch energy
    // on the steepest banks so the entire arena stays in view.
    const up =
      groundAt(player.x + velocity.x * 0.025, player.z + velocity.z * 0.025) - ground(player)
    const slopeSpeed = height - ground(player) > 0.5 ? 0 : Math.max(0, up / 0.025)
    if (slopeSpeed > 12) velocity.multiplyScalar(12 / slopeSpeed)
    vertical = 8.1 + Math.min(12, slopeSpeed)
    slideUntil = dashUntil = 0
    return true
  }
  // An on-beat jump renews the next air slide and dash.
  const floor = supportHeight(player.x, player.z, height)
  if (landingSoon()) return false
  if (!infAir && (now >= slideUntil || airChain >= maxAirChain || now < airJumpReady)) return false
  if (infAir && now < airJumpReady) return false
  const tier = grade(now)
  if (!tier && !infAir) return false
  airChain++
  lastAirJump = now
  const maxed = !infAir && airChain >= maxAirChain
  jumpQueued = lastGround = -1
  const speed = velocity.length()
  const mult = tier === 2 ? 1.075 : 1.045
  const targetSpeed = clamp(Math.max(speed * mult, airSlideStart + 3.5), 0, maxSpeed)
  const dir = wish()
  if (dir.lengthSq() && speed > 1) {
    velocity.addScaledVector(dir, speed * 0.25).setLength(targetSpeed)
  } else if (speed > 1e-4) {
    velocity.setLength(targetSpeed)
  }
  const clearance = Math.max(0, height - floor)
  const ceilingFactor = infAir
    ? 1
    : clamp((airHardCeiling - clearance) / (airHardCeiling - airSoftCeiling), 0, 1)
  const fatigue = infAir ? 1 : Math.max(0.45, 1 - (airChain - 1) * 0.09)
  const lift = (tier === 2 ? 7.2 : 6.2) * fatigue * ceilingFactor
  vertical = lift > 0 ? Math.max(vertical, lift) : Math.max(vertical, -1)
  slideUntil = dashUntil = 0
  airSlideSpent = false
  airSlideReady = infAir ? now + 0.08 : now + 0.14
  airJumpReady = infAir ? now + 0.15 : beatReady(now, tier, true)
  if (airDash) dashReady = infAir ? now + 0.12 : Math.min(dashReady, beatReady(now, tier))
  airDash = maxed
  feedback(
    (tier === 2 ? 'PERFECT' : tier === 1 ? 'BEAT' : 'AIR') +
      ' AIR JUMP ×' +
      airChain +
      (maxed ? '  /  TOUCH DOWN' : ''),
    0.4,
  )
  sound(tier === 2 ? 840 : 700)
  return true
}
function airMove(dt, dir) {
  if (!dir.lengthSq()) return
  // Only accelerate along the requested direction. A perpendicular strafe
  // adds speed, while holding forward keeps the momentum from takeoff.
  const gain = Math.min(11 - velocity.dot(dir), dt * 39)
  if (gain > 0) velocity.addScaledVector(dir, gain)
  const speed = velocity.length()
  if (speed > 4 && velocity.dot(dir) > 0) {
    velocity.addScaledVector(dir, dt * speed * 1.65).setLength(speed)
  }
  velocity.clampLength(0, maxSpeed)
}
function brakeWeight(align) {
  return clamp((-align - 0.6) / 0.35, 0, 1)
}
function airSlideMove(dt, steer) {
  const speed = velocity.length()
  if (speed < 1e-4) return
  const align = steer.lengthSq() ? velocity.dot(steer) / speed : 0
  const brake = brakeWeight(align)
  if (steer.lengthSq()) {
    velocity.addScaledVector(steer, dt * speed * 2.55)
  }
  const lateral = steer.lengthSq() ? Math.sqrt(Math.max(0, 1 - align * align)) : 0
  const fatigue = Math.min(1, airChain / maxAirChain)
  const drag = 0.34 - 0.1 * lateral + 0.12 * fatigue + 2.86 * brake
  const nextSpeed = Math.min(maxSpeed, speed * Math.exp(-dt * drag))
  if (velocity.lengthSq() > 1e-8) velocity.setLength(nextSpeed)
}
let _lastFov = -1
function movePlayer(dt, now, renderVisuals = true) {
  const pitchInput = +keys.has('ArrowDown') - keys.has('ArrowUp')
  if (pitchInput) look(0, pitchInput * 1.6 * dt)
  const sliding = now < slideUntil
  const steer = wish(_wish)
  if (now >= dashUntil) {
    if (!grounded) {
      if (sliding) airSlideMove(dt, steer)
      else airMove(dt, steer)
    } else if (sliding) {
      const speed = velocity.length()
      velocity.addScaledVector(steer, dt * speed * 1.5).setLength(speed * Math.exp(-dt * 0.94))
    } else if (now - lastLanding > 0.088 || velocity.length() < 11) {
      _moveTarget.copy(steer).multiplyScalar(7.6)
      velocity.lerp(_moveTarget, 1 - Math.exp(-dt * 16))
    }
  }
  _moveOld.copy(player)
  _moveDelta.copy(velocity).multiplyScalar(dt)
  const floor = moveBody(player, _moveDelta, 0.38, height)
  if (dt > 1e-8) {
    const invDt = 1 / dt
    velocity.set((player.x - _moveOld.x) * invDt, 0, (player.z - _moveOld.z) * invDt)
  }
  // Walk off caps, or leave a fast falling slope at a consistent speed
  // regardless of the frame rate.
  if (grounded && (height - floor > 0.75 || (sliding && dt > 0 && height - floor > dt * 14))) {
    grounded = false
    if (sliding && velocity.length() >= airSlideStart) {
      airSlideSpent = true
      slideUntil = Math.max(slideUntil, now + 0.65)
    } else if (sliding) {
      slideUntil = 0
    }
  }
  walk += player.distanceTo(_moveOld) * 1.95
  if (now < slideUntil && velocity.length() < (grounded ? 1 : airSlideStall)) slideUntil = 0
  const slidingNow = now < slideUntil
  if (!grounded) {
    if (slidingNow && vertical <= 0) {
      const speed = velocity.length()
      const speedFrac = clamp((speed - airSlideStall) / (38 - airSlideStall), 0, 1)
      const tired = Math.min(1, airChain / maxAirChain)
      const brake = brakeWeight(velocity.dot(steer) / speed)
      const gGlide = 14.8 - 11.6 * speedFrac + 3.8 * tired + 11 * brake
      const maxSink = -(1.45 + 2.35 * tired + (1 - speedFrac) * 6.5 + 6 * brake)
      if (vertical < maxSink) {
        vertical += (maxSink - vertical) * (1 - Math.exp(-dt * 10))
      } else {
        vertical = Math.max(maxSink, vertical - gGlide * dt)
      }
    } else {
      vertical -= 21 * dt
    }
    height += vertical * dt
    if (height < floor || (height === floor && vertical <= 0)) {
      grounded = true
      lastLanding = now
      airDash = false
      airChain = 0
      airSlideSpent = false
      airSlideReady = 0
      airJumpReady = 0
      if (now < slideUntil) {
        // Carry an active air slide into a brief ground slide so jump queue and slide-dash chain cleanly.
        slideStarted = now
        slideUntil = Math.min(slideUntil, now + 0.32)
        slideReady = Math.max(slideReady, now + 0.45)
      }
    }
  }
  if (grounded) {
    lastGround = now
    height = floor
    vertical = 0
    if (now <= jumpQueued) jump(now)
  }
  const cameraSliding = now < slideUntil
  const speed = velocity.length()
  const targetRoll =
    !grounded && cameraSliding
      ? (0.065 * (velocity.z * steer.x - velocity.x * steer.z)) / Math.max(1, speed)
      : 0
  cameraRoll += (targetRoll - cameraRoll) * (1 - Math.exp(-dt * 12))
  camera.rotation.set(pitch, yaw, cameraRoll)
  camera.position.set(
    player.x,
    (cameraSliding ? 0.78 : 1.57) +
      Math.max(height, floor) +
      (grounded ? 0.022 * Math.sin(walk) : 0),
    player.z,
  )
  const fov = 73 + Math.min(13, Math.max(0, speed - 9) * 0.39)
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 12))
  if (renderVisuals && Math.abs(camera.fov - _lastFov) > 1e-4) {
    _lastFov = camera.fov
    camera.updateProjectionMatrix()
  }
}
