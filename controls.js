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
const velocity = new V(),
  aim = new T.Vector2()
function resetMotion() {
  velocity.set(0, 0, 0)
  height = vertical = dashReady = dashUntil = slideUntil = slideReady = invulnerable = 0
}
function centerAim() {
  aim.set(0, 0)
  $('#cross').style.left = $('#cross').style.top = '50%'
}
function capture() {
  centerAim()
  if ($('#mouseMode').value === 'cursor') return
  try {
    canvas.requestPointerLock?.()?.catch(() => {})
  } catch {}
}
document.onpointerlockchange = () => {
  const wasLocked = locked
  locked = document.pointerLockElement === canvas
  if (locked) {
    centerAim()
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
  if (state !== 'play') return
  if (locked) {
    const sens = (0.00235 * Number($('#sens').value)) / 100
    look(clamp(e.movementX, -100, 100) * sens, clamp(e.movementY, -100, 100) * sens)
  } else {
    aim.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2)
    $('#cross').style.left = e.clientX + 'px'
    $('#cross').style.top = e.clientY + 'px'
  }
}
onmousemove = pointer
oncontextmenu = (e) => {
  if (state === 'play') e.preventDefault()
}
onpointerdown = (e) => {
  if (state !== 'play') return
  if (!locked) pointer(e)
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
    if (e.code === 'Space' && height <= 0.001) {
      vertical = 8.1
      slideUntil = 0
    }
    if (['ShiftLeft', 'ShiftRight', 'KeyC'].includes(e.code)) slide()
    if (e.code === 'KeyE') dash()
    if (e.code === 'KeyL' && !locked) {
      $('#mouseMode').value = 'lock'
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
function boost(speed) {
  const dir = wish()
  velocity.copy(dir.lengthSq() ? dir : forward).multiplyScalar(speed)
}
function dash() {
  const now = music.currentTime
  if (now < dashReady) return
  const sync = grade(now) > 0
  dashUntil = now + 0.185
  invulnerable = Math.max(invulnerable, dashUntil)
  dashReady = now + (sync ? 0.67 : 1.22)
  slideUntil = 0
  boost(25)
  sound(sync ? 660 : 225)
  if (sync) feedback('BEAT DASH   /   FAST RECHARGE', 0.34)
}
function slide() {
  const now = music.currentTime
  if (height > 0.001 || now < slideReady || now < dashUntil) return
  slideUntil = now + 0.58
  slideReady = now + 0.89
  boost(13)
}
function movePlayer(dt, now) {
  const key = (code) => Number(keys.has(code))
  const edge = (v) => (!locked ? Math.sign(v) * Math.max(0, Math.abs(v) - 0.78) * 13 : 0)
  look(
    (edge(aim.x) + (key('ArrowRight') - key('ArrowLeft')) * 2.3) * dt,
    (-edge(aim.y) + (key('ArrowDown') - key('ArrowUp')) * 1.6) * dt,
  )
  const sliding = now < slideUntil
  if (now >= dashUntil) {
    if (sliding) velocity.multiplyScalar(Math.exp(-dt * 0.99))
    else velocity.lerp(wish().multiplyScalar(7.6), 1 - Math.exp(-dt * (height > 0 ? 3 : 16)))
  }
  vertical -= 21 * dt
  height = Math.max(0, height + vertical * dt)
  if (height === 0) vertical = 0
  const old = player.clone()
  moveBody(player, velocity.clone().multiplyScalar(dt), 0.38)
  // Preserve tangential speed when glancing off a column or the outer rim.
  if (dt > 1e-8)
    velocity
      .copy(player)
      .sub(old)
      .multiplyScalar(1 / dt)
  walk += player.distanceTo(old) * 1.95
  camera.position.copy(player)
  camera.position.y = (sliding ? 0.78 : 1.57) + height + 0.022 * Math.sin(walk)
  const fov = 73 + (now < dashUntil ? 8 : sliding ? 4 : 0)
  camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 14))
  camera.updateProjectionMatrix()
}
