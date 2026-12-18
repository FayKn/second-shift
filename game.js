let state = 'menu',
  index = 0,
  points,
  kills,
  beatHits,
  speedScore,
  health,
  previous,
  nextSpawn
let yaw = 0,
  pitch = 0,
  kick = 0,
  lastShot,
  feedbackUntil,
  hurtUntil,
  walk = 0
const keys = new Set(),
  actors = [],
  player = new V(),
  forward = new V(),
  side = new V()
const music = new Audio(),
  canvas = renderer.domElement,
  beatDisplay = $('#beats').getContext('2d')
const songTime = mediaClock(music)
let playbackRequest = 0
function pauseMusic() {
  playbackRequest++
  music.pause()
}
async function playMusic() {
  const request = ++playbackRequest
  try {
    await music.play()
  } catch {
    // Switching tracks, stopping a preview, or pausing cancels pending play.
    if (request !== playbackRequest) return
    if (state === 'play') stop('AUDIO ERROR')
    else {
      $('#listen').textContent = '▷ Preview'
      $('#libraryStatus').textContent = 'Cannot play this audio. Try another track.'
    }
  }
}
music.volume = 0.71
$('#volume').oninput = (e) => (music.volume = e.target.value / 100)
camera.rotation.order = 'YXZ'
function resize() {
  const w = innerWidth,
    h = innerHeight
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
  renderer.setSize(w, h)
  camera.fov = state == 'menu' ? 60 : 73
  camera.setViewOffset(w, h, state == 'menu' ? -0.18 * w : 0, 0, w, h)
}
onresize = resize
resize()
loadLibrary()
$('#full').onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen()
document.onfullscreenchange = () =>
  ($('#full').textContent = document.fullscreenElement ? 'Exit fullscreen' : '⛶ Fullscreen')
let ac
function sound(freq) {
  const o = ac.createOscillator(),
    v = ac.createGain()
  o.type = 'triangle'
  o.frequency.value = freq
  o.frequency.exponentialRampToValueAtTime(45, ac.currentTime + 0.11)
  v.gain.value = 0.32
  v.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.15)
  o.connect(v).connect(ac.destination)
  o.start()
  o.stop(ac.currentTime + 0.16)
}
function mode(s) {
  state = s
  resize()
  keys.clear()
  held = false
  const menu = s === 'menu'
  $('#menu').hidden = $('#tools').hidden = !menu
  hero.visible = menu
  debris.forEach((o) => (o.visible = menu))
  $('#game').hidden = s !== 'play'
  $('#overlay').hidden = menu || s === 'play'
  document.body.className = s === 'play' ? 'active' : ''
  if (s === 'play') {
    capture()
  } else if (document.pointerLockElement) document.exitPointerLock()
  if (menu) {
    camera.position.set(0, 0.96, 0.16)
    camera.rotation.set(0, 0, 0)
  }
}
function clearActors() {
  for (const n of actors) n.obj.removeFromParent()
  actors.length = 0
  for (const h of hazards) {
    if (h.wave) h.obj.geometry.dispose()
    h.obj.removeFromParent()
  }
  hazards.length = 0
  animateWaves(Infinity)
}
function start() {
  ac ??= new AudioContext()
  ac.resume()
  clearActors()
  shards.forEach((s) => (s.born = undefined))
  nextSpawn = points = kills = beatHits = speedScore = previous = yaw = pitch = kick = walk = 0
  hurtUntil = lastShot = -1
  for (const gun of arsenal) gun.fired = -10
  resetMotion()
  nextCue = waveIndex = 0
  health = level.hp
  player.set(0, 0, 3)
  music.currentTime = 0
  mode('play')
  playMusic()
  feedback('PERFECT  ×3 DMG     /     CLOSE  ×2 DMG     /     RIGHT CLICK  DASH', 2.2)
  update(0)
}
$('#play').onclick = start
function stop(title, pause = false) {
  pauseMusic()
  mode(pause ? 'pause' : 'end')
  $('#overlay h2').textContent = title
  $('#overlay p').textContent =
    level.name +
    '　 /　 ' +
    tracks[index].name +
    '　 /　 ' +
    points +
    ' PTS　 /　 ' +
    kills +
    ' KILLS'
  $('#breakdown').textContent = beatHits + ' ON BEAT　 +' + speedScore + ' SPEED BONUS'
  $('#again').textContent = pause ? 'RESUME' : 'RETRY'
}
function resume() {
  mode('play')
  playMusic()
}
$('#again').onclick = () => (state === 'pause' ? resume() : start())
$('#back').onclick = () => {
  clearActors()
  select(index)
  mode('menu')
}
function pause() {
  if (state === 'play') stop('PAUSED', true)
}
music.onended = () => (state === 'play' ? stop('SHIFT COMPLETE') : select(index))
function feedback(msg, duration = 0.51) {
  $('#feedback').textContent = msg
  feedbackUntil = songTime() + duration
}
function gradeWindows(interval) {
  return {
    perfectSec: Math.min(0.045, 0.16 * interval) * level.window,
    closeSec: Math.min(0.09, 0.325 * interval) * level.window,
  }
}
function grade(t) {
  const { delta, interval } = playhead(t)
  const error = Math.abs(delta)
  const { perfectSec, closeSec } = gradeWindows(interval)
  if (error <= perfectSec) return 2
  if (error <= closeSec) return 1
  return 0
}
const shards = Array.from({ length: 24 }, () => gem(scene, red, 0, 0, 0, 0, 0, 0))
function shatter(n, now) {
  for (const shard of shards) {
    shard.origin = n.obj.position.clone()
    shard.origin.y = n.bottom + n.type.h * 0.5
    shard.velocity = new V(
      Math.random() - 0.5,
      Math.random() - 0.36,
      Math.random() - 0.5,
    ).multiplyScalar(5)
    shard.born = now
  }
}
function remove(n) {
  n.obj.removeFromParent()
  actors.splice(actors.indexOf(n), 1)
}
// First intersection of a ray with a vertical cylinder, including its flat ends.
function distanceToBody(origin, dir, center, r, h, bottom = 0) {
  const x = origin.x - center.x,
    z = origin.z - center.z
  const a = dir.x ** 2 + dir.z ** 2,
    b = x * dir.x + z * dir.z
  if (a < 1e-12) {
    if (x * x + z * z > r * r) return Infinity
    if (origin.y < bottom) return dir.y > 0 ? (bottom - origin.y) / dir.y : Infinity
    if (origin.y > bottom + h) return dir.y < 0 ? (bottom + h - origin.y) / dir.y : Infinity
    return 0
  }
  const disc = b * b - a * (x * x + z * z - r * r)
  if (disc < 0) return Infinity
  const root = Math.sqrt(disc)
  let near = Math.max(0, (-b - root) / a),
    far = (-b + root) / a
  if (dir.y !== 0) {
    const y0 = (bottom - origin.y) / dir.y,
      y1 = (bottom + h - origin.y) / dir.y
    near = Math.max(near, Math.min(y0, y1))
    far = Math.min(far, Math.max(y0, y1))
  } else if (origin.y > bottom + h || origin.y < bottom) return Infinity
  return near <= far ? near : Infinity
}
function moveBody(pos, delta, r, feet = 0) {
  pos.add(delta)
  pos.y = 0
  let support = 0
  for (const pillar of pillars) {
    const offset = pos.clone().sub(pillar)
    if (offset.lengthSq() >= (1.07 + r) ** 2) continue
    const cap = ground(pillar) + 2.57
    if (feet >= cap - 0.001) {
      support = cap
      continue
    }
    if (!offset.lengthSq()) offset.x = 1
    pos.copy(pillar).add(offset.setLength(1.07 + r))
  }
  pos.clampLength(0, radius - r)
  return Math.max(support, ground(pos))
}
function update(now) {
  const dt = Math.max(0, now - previous)
  previous = now
  // Substep movement so charges and bolts cannot skip the player at low frame rates.
  let left = Math.min(dt, 0.35)
  do {
    const step = Math.min(left, 1 / 90),
      clock = now - left + step
    movePlayer(step, clock)
    schedule(clock)
    const rhythm = playhead(clock)
    for (const n of [...actors]) advance(n, step, clock, rhythm)
    updateHazards(step, clock)
    left -= step
  } while (left > 1e-8 && health > 0)
  if (held && now - lastShot > 0.18) shoot()
  if (health <= 0) {
    stop('SHIFT FAILED')
    return
  }
  if (now > feedbackUntil) $('#feedback').textContent = ''
  $('#health').textContent = '▰'.repeat(health) + '▱'.repeat(level.hp - health)
  $('#time').textContent = Math.max(0, Math.ceil(tracks[index].chart.duration - now)) + 's'
  $('#score').textContent = String(points).padStart(6, '0')
  $('#combo').textContent = kills + ' KILLS'
  $('#bar').style.width = Math.min(100, (now / tracks[index].chart.duration) * 100) + '%'
  const tier = grade(now),
    timing = playhead(now)
  $('#game').classList.toggle('sync', tier === 1)
  $('#game').classList.toggle('perfect', tier === 2)
  $('#game').classList.toggle('hurt', now < hurtUntil)
  $('#cross').style.setProperty(
    '--ring',
    10 + Math.min(0.5, Math.abs(timing.delta / timing.interval)) * 36 + 'px',
  )
  $('#speed').textContent =
    Math.round(velocity.length()) +
    ' M/S' +
    (!grounded ? '  /  AIR' : now < slideUntil ? '  /  SLIDE' : '')
  $('#dash').textContent =
    !grounded && airDash
      ? 'LAND TO RECHARGE'
      : now >= dashReady
        ? 'DASH READY'
        : 'DASH  ' + (dashReady - now).toFixed(1) + 's'
  $('#dash').classList.toggle('ready', now >= dashReady && (grounded || !airDash))
  $('#mode').textContent = locked ? '' : 'CLICK OR PRESS L TO CAPTURE MOUSE'
  $('#cross').style.transform = 'translate(-50%,-50%) scale(' + (1 + 0.34 * kick) + ')'
  drawBeats(beatDisplay, tracks[index].chart, now - timingOffset(), tier, timing)
}
mode('menu')
renderer.setAnimationLoop((ms) => {
  const menu = state === 'menu',
    now = songTime(),
    t = menu ? ms * 0.001 : now
  if (!pulseEditor()) {
    const timing = menu && music.paused ? null : playhead(now)
    moveArena(Math.max(0, timing?.phase ?? 0), timing, tracks[index].chart.visuals)
  }
  if (state === 'play') update(t)
  sky.position.x = menu ? -15 : 0
  hand.rotation.z = (-t * Math.PI) / 30
  if (menu) debris.forEach((o) => (o.rotation.y += 0.004))
  kick = menu ? 0 : Math.max(0, 1 - (t - lastShot) * 7)
  poseWeapon(t, menu)
  animateWaves(t)
  for (const shard of shards) {
    const age = t - shard.born
    shard.visible = state === 'play' && age >= 0 && age < 0.34
    if (!shard.visible) continue
    shard.position.copy(shard.origin).addScaledVector(shard.velocity, age)
    shard.position.y -= age * age * 6
    shard.rotation.set(age * 12, age * 9, shard.velocity.x)
    shard.scale.set(0.09, 0.18, 0.07).multiplyScalar(1 - age / 0.34)
  }
  renderer.render(scene, camera)
})
