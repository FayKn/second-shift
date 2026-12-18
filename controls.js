const levels = [
  { name: 'Easy', hp: 8, cap: 7, window: 1.15, speed: 0.82, warning: 4, interval: 1.6 },
  { name: 'Normal', hp: 6, cap: 11, window: 1, speed: 1, warning: 3, interval: 1.03 },
  { name: 'Hard', hp: 4, cap: 15, window: 0.82, speed: 1.24, warning: 2, interval: 0.72 },
]
let level = levels[1]
for (const opt of levels) {
  const button = document.createElement('button')
  button.textContent = opt.name
  button.setAttribute('aria-pressed', opt === level)
  button.onclick = () => {
    level = opt
    for (const el of $('#difficulty').children) el.setAttribute('aria-pressed', el === button)
  }
  $('#difficulty').append(button)
}
const clamp = T.MathUtils.clamp
let locked = false,
  held = false,
  height = 0,
  vertical = 0,
  dashUntil = 0,
  dashReady = 0,
  slideUntil = 0,
  slideReady = 0,
  invulnerable = 0
const velocity = new V()
let lastLanding = -1
function resetMotion() {
  grounded = true
  airDash = false
  jumpQueued = slideStarted = lastLanding = -1
  lastGround = 0
  velocity.set(0, 0, 0)
  height = vertical = dashReady = dashUntil = slideUntil = slideReady = invulnerable = 0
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
  camera.rotation.set(pitch, yaw, 0)
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  side.set(Math.cos(yaw), 0, -Math.sin(yaw))
}
function pointer(e) {
  if (state !== 'play' || !locked) return
  const sens = (0.00235 * Number($('#sens').value)) / 100
  look(clamp(e.movementX, -100, 100) * sens, clamp(e.movementY, -100, 100) * sens)
}
onmousemove = pointer
oncontextmenu = (e) => {
  if (state === 'play') e.preventDefault()
}
onpointerdown = (e) => {
  if (state !== 'play') return
  if (!locked) {
    capture()
    return
  }
  if (e.button === 0) {
    held = true
    shoot()
  }
  if (e.button === 2) dash()
}
onpointerup = (e) => {
  if (e.button === 0) held = false
}
onpointercancel = () => (held = false)
onkeydown = (e) => {
  if (e.code === 'Escape' && !e.repeat) {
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
    if (e.code === 'KeyL' && !locked) {
      capture()
    }
  }
}
onkeyup = (e) => keys.delete(e.code)
onblur = () => pause()
document.onvisibilitychange = () => {
  if (document.hidden) pause()
}
function wish() {
  return forward
    .clone()
    .multiplyScalar(+keys.has('KeyW') - keys.has('KeyS'))
    .addScaledVector(side, +keys.has('KeyD') - keys.has('KeyA'))
    .normalize()
}
let grounded = true,
  slideStarted = -1,
  airDash = false,
  lastGround = 0,
  jumpQueued = -1
function boost(speed) {
  const dir = wish()
  velocity.copy(dir.lengthSq() ? dir : forward).multiplyScalar(speed)
}
function dash() {
  const now = songTime()
  if (now < dashReady || (!grounded && airDash)) return
  const sync = grade(now) > 0
  const link = grounded && now < slideUntil && now - slideStarted <= 0.2
  const speed = velocity.length()
  if (!grounded) airDash = true
  dashUntil = now + (link ? 0.225 : 0.17)
  invulnerable = Math.max(invulnerable, now + 0.17)
  dashReady = now + (sync ? 0.67 : 1.22)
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
  if (!grounded || now < slideReady || now < dashUntil) return
  slideStarted = now
  slideUntil = now + 0.58
  slideReady = now + 0.76
  if (velocity.length() < 13) boost(13)
}
function jump(now) {
  if (!grounded && now - lastGround > 0.09) return false
  grounded = false
  jumpQueued = lastGround = -1
  const sliding = now < slideUntil
  if (sliding) {
    velocity.multiplyScalar(1.075).clampLength(0, 48)
    if (now < dashUntil) feedback('SLIDE JUMP', 0.38)
  }
  // Redirect part of a fast uphill run into the jump. Limit launch energy
  // on the steepest banks so the entire arena stays in view.
  const up = groundAt(player.x + velocity.x * 0.025, player.z + velocity.z * 0.025) - ground(player)
  const slopeSpeed = Math.max(0, up / 0.025)
  if (slopeSpeed > 12) velocity.multiplyScalar(12 / slopeSpeed)
  vertical = 8.1 + Math.min(12, slopeSpeed)
  slideUntil = dashUntil = 0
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
  velocity.clampLength(0, 48)
}
function movePlayer(dt, now) {
  const key = (code) => Number(keys.has(code))
  look(
    (key('ArrowRight') - key('ArrowLeft')) * 2.3 * dt,
    (key('ArrowDown') - key('ArrowUp')) * 1.6 * dt,
  )
  const sliding = now < slideUntil
  if (now >= dashUntil) {
    if (!grounded) airMove(dt, wish())
    else if (sliding) {
      const steer = wish(),
        speed = velocity.length()
      velocity.addScaledVector(steer, dt * speed * 1.5).setLength(speed * Math.exp(-dt * 0.94))
    } else if (now - lastLanding > 0.088 || velocity.length() < 11) {
      velocity.lerp(wish().multiplyScalar(7.6), 1 - Math.exp(-dt * 16))
    }
  }
  const old = player.clone()
  const floor = moveBody(player, velocity.clone().multiplyScalar(dt), 0.38, height)
  if (grounded && height - floor > 0.75) grounded = false
  if (dt > 1e-8)
    velocity
      .copy(player)
      .sub(old)
      .multiplyScalar(1 / dt)
  walk += player.distanceTo(old) * 1.95
  if (sliding && velocity.length() < 1) slideUntil = 0
  if (!grounded) {
    vertical -= 21 * dt
    height += vertical * dt
    if (height < floor || (height === floor && vertical <= 0)) {
      grounded = true
      lastLanding = now
      airDash = false
    }
  }
  if (grounded) {
    lastGround = now
    height = floor
    vertical = 0
    if (now <= jumpQueued) jump(now)
  }
  camera.position.copy(player)
  camera.position.y =
    (sliding ? 0.78 : 1.57) + Math.max(height, floor) + (grounded ? 0.022 * Math.sin(walk) : 0)
  const fov = 73 + Math.min(13, Math.max(0, velocity.length() - 9) * 0.39)
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 12))
  camera.updateProjectionMatrix()
}
