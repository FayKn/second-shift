let state = 'menu',
  index = 0,
  beat = 1,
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
  radar = $('#radar').getContext('2d')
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
function select(i) {
  index = i
  music.src = 'assets/' + i + '.mp3'
  $('#listen').textContent = '▷ Preview'
  document.querySelectorAll('.row').forEach((el, j) => el.classList.toggle('selected', i == j))
}
tracks.forEach(({ name, bpm }, i) => {
  const btn = document.createElement('button')
  btn.className = 'row'
  btn.innerHTML = '<span>0' + (i + 1) + '</span><b>' + name + '</b><small>' + bpm + ' BPM</small>'
  btn.onclick = () => select(i)
  $('#list').append(btn)
})
select(0)
$('#listen').onclick = () => {
  if (music.paused) {
    const track = tracks[index]
    const drop = track.sections.find((section) => section[1] === 'drop')
    music.currentTime = drop ? (drop[0] * 60) / track.bpm : 0
    music.play()
    $('#listen').textContent = 'Ⅱ Stop'
  } else select(index)
}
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
  for (const h of hazards) h.obj.removeFromParent()
  hazards.length = 0
}
function start() {
  ac ??= new AudioContext()
  ac.resume()
  clearActors()
  shards.forEach((s) => (s.born = undefined))
  beat = 60 / tracks[index].bpm
  nextSpawn = points = kills = beatHits = speedScore = previous = yaw = pitch = kick = walk = 0
  hurtUntil = lastShot = -1
  resetMotion()
  nextCue = waveIndex = 0
  health = level.hp
  player.set(0, 0, 3)
  music.currentTime = 0
  music.play()
  mode('play')
  feedback('PERFECT  ×3 DMG     /     CLOSE  ×2 DMG     /     RIGHT CLICK  DASH', 2.2)
  update(0)
}
$('#play').onclick = start
function stop(title, pause = false) {
  music.pause()
  mode(pause ? 'pause' : 'end')
  $('h2').textContent = title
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
  music.play()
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
  feedbackUntil = music.currentTime + duration
}
// LAME's raw stream has a short encoder lead-in. Offset is adjustable on pause.
function deltaBeat(t) {
  const time = t - 0.025 - Number($('#offset').value) / 1000
  return time - Math.round(time / beat) * beat
}
function grade(t) {
  const error = Math.abs(deltaBeat(t))
  if (error <= Math.min(0.045, 0.16 * beat) * level.window) return 2
  if (error <= Math.min(0.09, 0.325 * beat) * level.window) return 1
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
function shoot() {
  const now = music.currentTime
  if (now - lastShot < 0.118) return
  lastShot = now
  kick = 1
  camera.updateMatrixWorld()
  const ray = new V(aim.x, aim.y, 0.5).unproject(camera).sub(camera.position).normalize()
  let target,
    range = Infinity
  for (const pillar of pillars)
    range = Math.min(range, distanceToBody(camera.position, ray, pillar, 1, 2.57))
  for (const n of actors) {
    const hit = distanceToBody(camera.position, ray, n.obj.position, n.type.r, n.type.h, n.bottom)
    if (hit < range) {
      range = hit
      target = n
    }
  }
  if (!target) {
    sound(118)
    return
  }
  const tier = grade(now),
    damage = tier + 1,
    base = [100, 200, 350][tier]
  target.hp -= damage
  target.hitAt = now
  if (tier) beatHits++
  points += base
  sound([275, 590, 950][tier])
  let msg = ['HIT', 'CLOSE  ×2 DMG', 'PERFECT  ×3 DMG'][tier] + '  +' + base
  if (target.hp <= 0) {
    const speed = Math.max(0, Math.round(200 * (1 - (now - target.born) / 3)))
    points += speed
    speedScore += speed
    kills++
    if (speed) msg += '   /   SPEED +' + speed
    shatter(target, now)
    remove(target)
  }
  feedback(msg)
}
function moveBody(pos, delta, r) {
  pos.add(delta)
  for (const pillar of pillars) {
    const offset = pos.clone().sub(pillar)
    if (offset.lengthSq() < (1.07 + r) ** 2) pos.copy(pillar).add(offset.setLength(1.07 + r))
  }
  pos.clampLength(0, radius - r)
}
function drawRadar() {
  const ctx = radar
  ctx.clearRect(0, 0, 240, 240)
  ctx.save()
  ctx.translate(120, 120)
  function dot(x, y, r, fill) {
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fillStyle = fill
    ctx.fill()
  }
  dot(0, 0, 118, '#101827df')
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.arc(0, 0, 116, -Math.PI / 2 - camera.aspect * 0.53, -Math.PI / 2 + camera.aspect * 0.53)
  ctx.fillStyle = '#b9ffff33'
  ctx.fill()
  function mark(pos, r, fill) {
    const v = pos.clone().sub(player).multiplyScalar(5.35).clampLength(0, 107)
    dot(v.dot(side), -v.dot(forward), r, fill)
  }
  for (const p of pillars) mark(p, 6, '#7f98ae')
  for (const n of actors) mark(n.obj.position, n.name === 'Heavy' ? 10 : 7, n.type.color)
  for (const h of hazards) if (!h.wave) mark(h.obj.position, 3, 'white')
  dot(0, 0, 6, 'white')
  ctx.restore()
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
    for (const n of [...actors]) advance(n, step, clock)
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
  $('#time').textContent = Math.max(0, Math.ceil(tracks[index].beats * beat - now)) + 's'
  $('#score').textContent = String(points).padStart(6, '0')
  $('#combo').textContent = kills + ' KILLS'
  $('#bar').style.width = Math.min(100, (now / (tracks[index].beats * beat)) * 100) + '%'
  const tier = grade(now)
  $('#game').classList.toggle('sync', tier === 1)
  $('#game').classList.toggle('perfect', tier === 2)
  $('#game').classList.toggle('hurt', now < hurtUntil)
  $('#cross').style.setProperty('--ring', 10 + Math.abs(deltaBeat(now) / beat) * 36 + 'px')
  $('#dash').textContent =
    now >= dashReady ? 'DASH READY' : 'DASH  ' + (dashReady - now).toFixed(1) + 's'
  $('#dash').classList.toggle('ready', now >= dashReady)
  $('#mode').textContent = locked ? '' : 'CURSOR AIM    /    L TO CAPTURE MOUSE'
  $('#cross').style.transform = 'translate(-50%,-50%) scale(' + (1 + 0.34 * kick) + ')'
  drawRadar()
}
mode('menu')
renderer.setAnimationLoop((ms) => {
  const menu = state === 'menu',
    t = menu ? ms * 0.001 : music.currentTime
  if (state === 'play') update(t)
  sky.position.x = menu ? -9 : 0
  hand.rotation.z = (-t * Math.PI) / 30
  if (menu) debris.forEach((o) => (o.rotation.y += 0.004))
  kick = menu ? 0 : Math.max(0, 1 - (t - lastShot) * 7)
  weapon.position.set(
    menu ? 0.235 : Math.min(0.24, (0.19 * camera.aspect) / 1.6),
    -0.19 + 0.003 * Math.sin(t * 4) + kick * 0.024,
    -0.36 + kick * 0.04,
  )
  weapon.rotation.set(
    0.13 + kick * 0.32 + (menu ? 0 : aim.y * 0.42),
    0.19 - (menu ? 0 : aim.x * 0.55),
    -0.12 - (state === 'play' && t < slideUntil ? 0.48 : 0),
  )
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
