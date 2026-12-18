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
const maxHealth = 6,
  beatWindow = 0.09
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
  const menu = s === 'menu'
  $('#menu').hidden = $('#tools').hidden = !menu
  hero.visible = menu
  debris.forEach((o) => (o.visible = menu))
  $('#game').hidden = s !== 'play'
  $('#overlay').hidden = menu || s === 'play'
  document.body.className = s === 'play' ? 'active' : ''
  if (s === 'play') {
    canvas.requestPointerLock?.()?.catch(() => {})
  } else if (document.pointerLockElement) document.exitPointerLock()
  if (menu) {
    camera.position.set(0, 0.96, 0.16)
    camera.rotation.set(0, 0, 0)
  }
}
function clearActors() {
  for (const n of actors) n.obj.removeFromParent()
  actors.length = 0
}
function start() {
  ac ??= new AudioContext()
  ac.resume()
  clearActors()
  shards.forEach((s) => (s.born = undefined))
  beat = 60 / tracks[index].bpm
  nextSpawn = points = kills = beatHits = speedScore = previous = yaw = pitch = kick = walk = 0
  hurtUntil = lastShot = -1
  health = maxHealth
  player.set(0, 0, 3)
  music.currentTime = 0
  music.play()
  mode('play')
  feedback('ON BEAT  ×2 DAMAGE  /  ×3 SCORE     •     QUICK KILLS  UP TO +200', 3.5)
  update(0)
}
$('#play').onclick = start
function stop(title, pause = false) {
  music.pause()
  mode(pause ? 'pause' : 'end')
  $('h2').textContent = title
  $('#overlay p').textContent =
    tracks[index].name + '　 /　 ' + points + ' PTS　 /　 ' + kills + ' KILLS'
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
onkeydown = (e) => {
  if (e.code === 'Escape' && !e.repeat) {
    if (state === 'play') pause()
    else if (state === 'pause') resume()
  } else if (state === 'play') {
    keys.add(e.code)
    if (e.code === 'Space' && !e.repeat) {
      e.preventDefault()
      shoot()
    }
  }
}
onkeyup = (e) => keys.delete(e.code)
onblur = pause
document.onvisibilitychange = () => {
  if (document.hidden) pause()
}
document.onpointerlockchange = () => {
  if (!document.pointerLockElement) pause()
}
music.onended = () => (state === 'play' ? stop('SHIFT COMPLETE') : select(index))
function look(dx, dy) {
  yaw -= dx
  pitch = T.MathUtils.clamp(pitch - dy, -1.27, 1.23)
  camera.rotation.set(pitch, yaw, 0)
}
onmousemove = (e) => {
  if (state === 'play' && (document.pointerLockElement || e.buttons & 2))
    look(e.movementX * 0.00235, e.movementY * 0.00235)
}
oncontextmenu = (e) => {
  if (state === 'play') e.preventDefault()
}
onpointerdown = (e) => {
  if (state === 'play' && e.button === 0) shoot()
}
function feedback(msg, duration = 0.51) {
  $('#feedback').textContent = msg
  feedbackUntil = music.currentTime + duration
}
const deltaBeat = (t) => t - Math.round(t / beat) * beat
const onBeat = (t) => Math.abs(deltaBeat(t)) <= beatWindow
const shards = Array.from({ length: 24 }, () => gem(scene, red, 0, 0, 0, 0, 0, 0))
function shatter(n, now) {
  for (const shard of shards) {
    shard.origin = n.obj.position.clone()
    shard.origin.y = 0.97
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
function distanceToBody(origin, dir, center, r, h) {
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
    const y0 = -origin.y / dir.y,
      y1 = (h - origin.y) / dir.y
    near = Math.max(near, Math.min(y0, y1))
    far = Math.min(far, Math.max(y0, y1))
  } else if (origin.y > h || origin.y < 0) return Infinity
  return near <= far ? near : Infinity
}
function shoot() {
  const now = music.currentTime
  if (now - lastShot < 0.118) return
  lastShot = now
  kick = 1
  const ray = camera.getWorldDirection(new V())
  let target,
    range = Infinity
  for (const pillar of pillars)
    range = Math.min(range, distanceToBody(camera.position, ray, pillar, 1, 2.57))
  for (const n of actors) {
    const hit = distanceToBody(camera.position, ray, n.obj.position, 0.34, 1.94)
    if (hit < range) {
      range = hit
      target = n
    }
  }
  if (!target) {
    sound(118)
    return
  }
  const synced = onBeat(now)
  const damage = synced ? 2 : 1,
    base = synced ? 300 : 100
  target.hp -= damage
  target.hitAt = now
  if (synced) beatHits++
  points += base
  sound(synced ? 920 : 370)
  let msg = (synced ? 'ON BEAT  ×2 DMG' : 'HIT') + '  +' + base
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
function movePlayer(dt) {
  const key = (code) => Number(keys.has(code))
  look(
    (key('ArrowRight') - key('ArrowLeft')) * dt * 2.3,
    (key('ArrowDown') - key('ArrowUp')) * dt * 1.6,
  )
  forward.set(-Math.sin(yaw), 0, -Math.cos(yaw))
  side.set(Math.cos(yaw), 0, -Math.sin(yaw))
  const delta = forward
    .clone()
    .multiplyScalar(key('KeyW') - key('KeyS'))
    .addScaledVector(side, key('KeyD') - key('KeyA'))
  delta.normalize().multiplyScalar(dt * (key('ShiftLeft') || key('ShiftRight') ? 8.6 : 5.7))
  moveBody(player, delta, 0.38)
  walk += delta.length() * 1.95
  camera.position.copy(player)
  camera.position.y = 1.57 + 0.026 * Math.sin(walk)
}
function spawn(event, now, serial) {
  const [, bearing, depth] = event
  const obj = group(scene)
  // Keep early spawns in view. Later waves also close from the flanks.
  const spread = serial < 4 ? 0.19 : serial % 4 === 0 ? 1.02 : 0.32
  const angle = serial === 0 ? 0 : -bearing * spread
  const pos = obj.position
  let best = -Infinity
  for (let j = 0; j < 20; j++) {
    const a = angle + (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.34
    const candidate = player
      .clone()
      .addScaledVector(forward, Math.cos(a) * (9 + depth * 1.6))
      .addScaledVector(side, Math.sin(a) * (9 + depth * 1.6))
    candidate.clampLength(0, radius - 1)
    const dist = candidate.distanceTo(player)
    if (dist < 6 || pillars.some((p) => candidate.distanceTo(p) < 1.65)) continue
    const dir = candidate.clone().sub(player).normalize()
    if (pillars.some((p) => distanceToBody(camera.position, dir, p, 1.05, 2.57) < dist)) continue
    const spacing = actors.reduce(
      (min, n) => Math.min(min, n.obj.position.distanceTo(candidate)),
      4,
    )
    const quality = spacing - j * 0.42
    if (quality > best) {
      pos.copy(candidate)
      best = quality
    }
    if (spacing >= 3) break
  }
  if (best === -Infinity) return
  const body = enemy.clone()
  obj.add(body)
  shadow(obj, 0.47, 0.29)
  const marker = group(obj, 0, 2.1, 0)
  box(marker, ink, 0, 0, 0, 0.65, 0.092, 0.03)
  const hpBar = box(marker, glow, 0, 0, 0.019, 0.59, 0.049, 0.01)
  actors.push({
    obj,
    body,
    hpBar,
    born: now,
    hp: 2,
    hitAt: -1,
    phase: serial * 2,
    turn: serial % 2 ? 1 : -1,
  })
}
function advance(n, dt, now) {
  const pos = n.obj.position
  const direction = player.clone().sub(pos)
  const dist = direction.length()
  if (dist < 1.17) {
    health--
    hurtUntil = now + 0.34
    feedback('CONTACT   −1 HP')
    sound(75)
    remove(n)
    return
  }
  direction.normalize()
  // Steer around cover on a stable side, and separate nearby runners.
  for (const pillar of pillars) {
    const offset = pillar.clone().sub(pos)
    const along = offset.dot(direction)
    if (along < 0 || along > 3 || along > dist) continue
    const cross = direction.x * offset.z - direction.z * offset.x
    if (Math.abs(cross) < 1.55) {
      const sign = Math.abs(cross) < 0.01 ? n.turn : Math.sign(cross)
      direction.addScaledVector(new V(direction.z, 0, -direction.x), sign * 2.3)
    }
  }
  for (const other of actors) {
    if (n === other) continue
    const gap = pos.clone().sub(other.obj.position)
    if (gap.lengthSq() < 1.15) direction.add(gap.normalize().multiplyScalar(0.84))
  }
  const step = dt * (2.15 + 0.35 * index + Math.min(1.35, (now - n.born) * 0.19))
  moveBody(pos, direction.setLength(step), 0.33)
  n.phase += step * 3.65
  n.obj.rotation.y = Math.atan2(player.x - pos.x, player.z - pos.z)
  pose(n.body, Math.sin(n.phase) * 0.85, 0.13 - Math.max(0, 0.15 - (now - n.hitAt)) * 2.6)
  n.hpBar.scale.x = (0.59 * n.hp) / 2
  n.hpBar.position.x = n.hp === 1 ? -0.1475 : 0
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
  for (const n of actors) mark(n.obj.position, 7, '#ff3150')
  dot(0, 0, 6, 'white')
  ctx.restore()
}
function update(now) {
  const dt = Math.max(0, now - previous)
  previous = now
  movePlayer(Math.min(0.1, dt))
  const events = tracks[index].events
  while (nextSpawn < events.length && events[nextSpawn][0] * beat <= now) {
    const event = events[nextSpawn]
    // Every second beat is a spawn cue. Extra syncopated cues add pressure in the last section.
    if (actors.length < 12 && (event[0] % 2 === 0 || event[0] >= 96)) spawn(event, now, nextSpawn)
    nextSpawn++
  }
  for (const n of [...actors]) advance(n, Math.min(0.15, dt), now)
  if (health <= 0) {
    stop('SHIFT FAILED')
    return
  }
  if (now > feedbackUntil) $('#feedback').textContent = ''
  $('#health').textContent = '▰'.repeat(health) + '▱'.repeat(maxHealth - health)
  $('#time').textContent = Math.max(0, Math.ceil(128 * beat - now)) + 's'
  $('#score').textContent = String(points).padStart(6, '0')
  $('#combo').textContent = kills + ' KILLS'
  $('#bar').style.width = Math.min(100, (now / (128 * beat)) * 100) + '%'
  $('#game').classList.toggle('sync', onBeat(now))
  $('#game').classList.toggle('hurt', now < hurtUntil)
  $('#pulse').style.setProperty('--gap', (1 - ((now / beat) % 1)) * 13 + 'vh')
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
  weapon.rotation.set(0.13 + kick * 0.32, 0.19, -0.12)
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
