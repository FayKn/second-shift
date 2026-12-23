let state = 'menu',
  index = 0,
  points,
  displayScore = 0,
  kills,
  beatHits,
  speedScore,
  airScore,
  health,
  previous,
  nextSpawn
let yaw = 0,
  pitch = 0,
  kick = 0,
  lastShot,
  feedbackUntil,
  hurtUntil,
  scoreBumpUntil = -1,
  scoreBumpAir = false,
  comboBumpUntil = -1,
  comboLevelUntil = -1,
  displayComboFill = 0,
  hitmarkUntil = -1,
  hitmarkKill = false,
  hitmarkAir = false,
  airKillUntil = -1,
  airBadgePopUntil = -1,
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
  } catch (error) {
    // Switching tracks, stopping a preview, or pausing cancels pending play.
    if (request !== playbackRequest) return
    if (state === 'play') stop('AUDIO ERROR')
    else previewFailed(error)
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
// A picked string loses a little treble on each trip around the delay line.
// Cache the six pitches so a fast chain only schedules playback.
const strings = new Map()
function pluck(freq, order) {
  let note = strings.get(freq)
  if (!note) {
    const rate = ac.sampleRate,
      delay = Math.round(rate / freq - 0.5)
    note = ac.createBuffer(1, Math.round(rate * 0.23), rate)
    const data = note.getChannelData(0)
    for (let i = 0; i <= delay; i++) {
      const a = (2 * Math.PI * i) / (delay + 0.5)
      data[i] =
        Math.sin(a) + 0.34 * Math.sin(3 * a) + 0.16 * Math.sin(5 * a) + 0.38 * (Math.random() - 0.5)
    }
    for (let i = delay + 1; i < data.length; i++) {
      data[i] = 0.494 * (data[i - delay] + data[i - delay - 1])
    }
    // Soft amp saturation, a short pick attack and a palm-muted release.
    for (let i = 0; i < data.length; i++) {
      const t = i / rate
      const env = Math.min(1, t / 0.0015, (0.23 - t) / 0.015) * Math.exp(-12 * t)
      data[i] = 0.085 * Math.tanh(2.6 * data[i]) * env
    }
    strings.set(freq, note)
  }
  const voice = ac.createBufferSource()
  voice.buffer = note
  voice.connect(ac.destination)
  voice.start(ac.currentTime + 0.004 * order)
}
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
function playTone(type, startFreq, endFreq, duration, peakGain, delay = 0) {
  if (!ac) return
  const t0 = ac.currentTime + delay
  const o = ac.createOscillator(),
    v = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(startFreq, t0)
  o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration)
  v.gain.setValueAtTime(0.0001, t0)
  v.gain.linearRampToValueAtTime(peakGain, t0 + 0.006)
  v.gain.exponentialRampToValueAtTime(0.0008, t0 + duration)
  o.connect(v).connect(ac.destination)
  o.start(t0)
  o.stop(t0 + duration + 0.01)
}
function onCombatHit(info) {
  scoreBumpUntil = info.now + (info.kills || info.airborne ? 0.2 : 0.12)
  scoreBumpAir = info.airborne
  comboBumpUntil = info.now + 0.17
  if (info.tieredUp) comboLevelUntil = info.now + 0.3
  hitmarkUntil = info.now + (info.kills ? 0.22 : 0.13)
  hitmarkKill = info.kills > 0
  hitmarkAir = info.airborne
  if (info.airborne) airBadgePopUntil = info.now + 0.24
  if (info.kills && info.airborne) airKillUntil = info.now + 0.22
  if (!ac) return
  const semi = Math.pow(2, Math.min(14, Math.max(0, info.combo - 1)) / 12)
  if (info.combo >= 2) {
    playTone('triangle', 440 * semi, 440 * semi * 1.03, 0.09, 0.1, 0)
  }
  if (info.tieredUp) {
    const base = [440, 523.25, 659.25, 783.99][info.comboTier] || 659.25
    playTone('triangle', base, base * 1.25, 0.16, 0.14, 0.01)
    playTone('sine', base * 1.5, base * 2, 0.22, 0.12, 0.05)
  }
  if (info.switched) {
    playTone('sine', 660 * Math.min(1.5, semi), 990 * Math.min(1.5, semi), 0.085, 0.09, 0.012)
  }
  if (info.airborne) {
    playTone('sine', 880, 1480, 0.13, 0.11, 0.008)
  }
  if (info.kills > 0) {
    // Low punch + bright harmonic confirm chime so kills feel unmistakable.
    playTone('sine', 165, 38, 0.16, 0.34, 0)
    const root = (info.airborne ? 587.33 : 523.25) * Math.min(1.42, 0.94 + info.combo * 0.03)
    playTone('triangle', root, root * 1.01, 0.16, 0.13, 0.015)
    playTone('sine', root * 1.5, root * 1.52, 0.2, 0.11, 0.04)
    if (info.airborne || info.tier === 2) {
      playTone('sine', root * 2, root * 2.04, 0.22, 0.09, 0.065)
    }
  }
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
    capture()
  } else if (document.pointerLockElement) document.exitPointerLock()
  if (menu) {
    camera.position.set(0, 0.96, 0.16)
    camera.rotation.set(0, 0, 0)
  }
}
function clearActors() {
  while (actors.length) remove(actors.at(-1))
  for (const h of hazards) {
    if (h.wave) h.obj.geometry.dispose()
    h.obj.removeFromParent()
  }
  hazards.length = 0
  for (const ring of killRings) ring.born = undefined
  animateWaves(Infinity)
}
function start() {
  ac ??= new AudioContext()
  ac.resume()
  clearActors()
  resetCombo()
  clearPopups()
  shards.forEach((s) => (s.born = undefined))
  nextSpawn =
    points =
    displayScore =
    kills =
    beatHits =
    speedScore =
    airScore =
    previous =
    yaw =
    pitch =
    kick =
    walk =
      0
  hurtUntil =
    lastShot =
    scoreBumpUntil =
    comboBumpUntil =
    comboLevelUntil =
    hitmarkUntil =
    airKillUntil =
    airBadgePopUntil =
      -1
  displayComboFill = 0
  for (const gun of arsenal) gun.fired = -10
  resetMotion()
  nextCue = waveIndex = 0
  castDeck = []
  health = level.hp
  player.set(0, 0, 3)
  music.currentTime = 0
  mode('play')
  playMusic()
  feedback('AIR ×3 SCORE   /   CHAIN COMBOS & SWITCH WEAPONS   /   PERFECT ×3 DMG', 2.6)
  update(0)
}
$('#play').onclick = start
function stop(title, pause = false) {
  pauseMusic()
  mode(pause ? 'pause' : 'end')
  $('#overlay h2').textContent = title
  $('#overlay p').textContent =
    arena.spec.name +
    '　 /　 ' +
    level.name +
    '　 /　 ' +
    tracks[index].name +
    '　 /　 ' +
    points +
    ' PTS　 /　 ' +
    kills +
    ' KILLS'
  $('#breakdown').textContent =
    beatHits +
    ' ON BEAT　 +' +
    speedScore +
    ' SPEED　 +' +
    airScore +
    ' AIR　 MAX ' +
    maxComboMult +
    '× COMBO'
  $('#again').textContent = pause ? 'RESUME' : 'RETRY'
}
function resume() {
  mode('play')
  playMusic()
}
$('#again').onclick = () => (state === 'pause' ? resume() : start())
$('#back').onclick = () => {
  clearActors()
  mode('menu')
  select(index)
}
function pause() {
  if (state === 'play') stop('PAUSED', true)
}
music.onended = () => (state === 'play' ? stop('SHIFT COMPLETE') : startPreview())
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
const shardMatAir = solid(0x14f7ff),
  shardMatGold = solid(0xffd23f),
  shardMatRed = solid(0xff1b3d)
const shards = Array.from({ length: 72 }, () => gem(scene, shardMatRed, 0, 0, 0, 0, 0, 0))
let shardCursor = 0
const killRingGeo = new T.RingGeometry(0.76, 1, 32)
const killRings = Array.from({ length: 10 }, () => {
  const m = new T.MeshBasicMaterial({
    color: 0xff2248,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
    fog: false,
  })
  const r = mesh(scene, killRingGeo, m, 0, 0, 0, 0.1, 0.1, 1)
  r.visible = false
  return r
})
let killRingCursor = 0
function shatter(n, now, airborne = false) {
  const count = airborne ? 24 : 18
  const centerY = n.bottom + n.type.h * 0.55
  for (let i = 0; i < count; i++) {
    const shard = shards[shardCursor]
    shardCursor = (shardCursor + 1) % shards.length
    shard.material = airborne
      ? i % 3 === 0
        ? shardMatGold
        : shardMatAir
      : i % 4 === 0
        ? shardMatGold
        : n.type.signal || shardMatRed
    shard.origin = n.obj.position.clone()
    shard.origin.y = centerY
    const speed = airborne ? 7.4 : 5.8
    shard.velocity = new V(
      Math.random() - 0.5,
      Math.random() - 0.22,
      Math.random() - 0.5,
    ).multiplyScalar(speed)
    shard.born = now
    shard.life = airborne ? 0.48 : 0.4
  }
  const ring = killRings[killRingCursor]
  killRingCursor = (killRingCursor + 1) % killRings.length
  ring.position.set(n.obj.position.x, centerY, n.obj.position.z)
  ring.quaternion.copy(camera.quaternion)
  ring.material.color.set(airborne ? 0x14f7ff : n.type.color || 0xff2248)
  ring.born = now
  ring.maxScale = airborne ? 2.8 : 2.0
}
const popupRight = new V()
function drawBadgeOnCanvas(ctx, cx, cy, r, p) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.beginPath()
  ctx.arc(3, 4, r + 3, 0, tau)
  ctx.fillStyle = '#090e1ad8'
  ctx.fill()

  ctx.beginPath()
  ctx.arc(0, 0, r, 0, tau)
  ctx.fillStyle = p.airborne ? '#00d9f5' : '#ff1b3d'
  ctx.fill()
  ctx.lineWidth = Math.max(4, r * 0.2)
  ctx.strokeStyle = '#0c1220'
  ctx.stroke()

  ctx.strokeStyle = '#0c1220'
  ctx.lineWidth = Math.max(3.5, r * 0.19)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-r * 0.6, r * 0.06)
  ctx.lineTo(-r * 0.23, -r * 0.35)
  ctx.lineTo(r * 0.04, r * 0.33)
  ctx.lineTo(r * 0.3, -r * 0.28)
  ctx.lineTo(r * 0.6, r * 0.06)
  ctx.stroke()
  ctx.restore()
}
function createPopupSprite(p) {
  const cvs = document.createElement('canvas')
  const ctx = cvs.getContext?.('2d')
  if (!ctx) return null
  const w = p.killed ? 512 : 256
  const h = p.killed ? 256 : 128
  cvs.width = w
  cvs.height = h
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  ctx.translate(w * 0.5, h * 0.46)

  if (p.killed) {
    const numText = String(p.score)
    let fontSize = numText.length >= 5 ? 116 : numText.length === 4 ? 132 : 148
    ctx.font = `900 italic ${fontSize}px fast, Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const numW = ctx.measureText(numText).width
    const badgeR = fontSize * 0.27
    const textShift = -badgeR * 0.72

    // Crisp starburst accents behind kill score
    const rays = p.airborne ? 8 : 6
    ctx.save()
    ctx.strokeStyle = p.airborne ? '#19f9ffaa' : '#ffd23faa'
    ctx.lineWidth = 6
    ctx.lineCap = 'round'
    for (let r = 0; r < rays; r++) {
      const a = (r * tau) / rays + p.tilt
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * 95, Math.sin(a) * 58)
      ctx.lineTo(Math.cos(a) * 145, Math.sin(a) * 86)
      ctx.stroke()
    }
    ctx.restore()

    ctx.save()
    ctx.translate(textShift, 0)
    ctx.transform(1, p.tilt * 0.25, -0.22, 1, 0, 0)
    ctx.lineJoin = 'round'
    ctx.lineWidth = Math.max(12, fontSize * 0.145)
    ctx.strokeStyle = '#090e1ae6'
    ctx.strokeText(numText, 7, 8)
    ctx.strokeStyle = '#0c1220'
    ctx.strokeText(numText, 0, 0)
    const grad = ctx.createLinearGradient(0, -fontSize * 0.5, 0, fontSize * 0.5)
    if (p.airborne) {
      grad.addColorStop(0, '#fff7ad')
      grad.addColorStop(0.55, '#19f9ff')
      grad.addColorStop(1, '#00b8e6')
    } else {
      grad.addColorStop(0, '#ffe66d')
      grad.addColorStop(0.5, '#ff3556')
      grad.addColorStop(1, '#d90429')
    }
    ctx.fillStyle = grad
    ctx.fillText(numText, 0, 0)
    ctx.restore()

    drawBadgeOnCanvas(ctx, textShift + numW * 0.5 + badgeR + 18, -4, badgeR, p)

    const tags = []
    if (p.airborne) tags.push('AIR ×' + p.airMult)
    if (p.switched) tags.push('SWITCH')
    if (tags.length) {
      const tagStr = tags.join('  •  ')
      ctx.save()
      ctx.translate(0, fontSize * 0.52)
      ctx.transform(1, 0, -0.18, 1, 0, 0)
      ctx.font = '900 34px fast, Arial, sans-serif'
      const tw = ctx.measureText(tagStr).width + 34
      const th = 42
      ctx.fillStyle = p.airborne ? '#082032ee' : '#180c14ee'
      ctx.fillRect(-tw / 2, -th / 2, tw, th)
      ctx.strokeStyle = p.airborne ? '#19f9ff' : '#ff2248'
      ctx.lineWidth = 3
      ctx.strokeRect(-tw / 2, -th / 2, tw, th)
      ctx.fillStyle = p.airborne ? '#7dfcff' : '#ffd23f'
      ctx.fillText(tagStr, 0, 2)
      ctx.restore()
    }
  } else {
    // Compact crisp 3D damage tick above enemy head on non-lethal hits
    const dmgText = '−' + p.dmg
    const fontSize = 72
    ctx.font = `900 italic ${fontSize}px fast, Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.transform(1, p.tilt * 0.2, -0.2, 1, 0, 0)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 11
    ctx.strokeStyle = '#0c1220'
    ctx.strokeText(dmgText, 0, 0)
    ctx.fillStyle = p.airborne ? '#4ef3ff' : p.tier === 2 ? '#ff4d6d' : p.tier === 1 ? '#7af8ff' : '#ffffff'
    ctx.fillText(dmgText, 0, 0)
  }

  ctx.restore()
  const tex = new T.CanvasTexture(cvs)
  tex.minFilter = T.LinearFilter
  tex.magFilter = T.LinearFilter
  tex.generateMipmaps = false
  const mat = new T.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    fog: false,
  })
  const sprite = new T.Sprite(mat)
  sprite.position.copy(p.pos)
  scene.add(sprite)
  return sprite
}
function disposePopupSprite(p) {
  if (!p?.sprite) return
  p.sprite.removeFromParent()
  p.sprite.material.map?.dispose()
  p.sprite.material.dispose()
  p.sprite = null
}
function onSpawnPopup(p) {
  p.sprite = createPopupSprite(p)
  p.baseW = p.killed ? (p.airborne ? 3.2 : 2.65) : 1.15
  p.baseH = p.baseW * 0.5
}
function onRemovePopup(p) {
  disposePopupSprite(p)
}
function onClearPopups() {
  for (const p of popups) disposePopupSprite(p)
}
function animateWorldPopups(now) {
  if (!popups.length) return
  popupRight.set(1, 0, 0).applyQuaternion(camera.quaternion)
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i]
    const age = now - p.born
    if (state !== 'play' || age < 0 || age >= p.duration) {
      disposePopupSprite(p)
      popups.splice(i, 1)
      continue
    }
    const sprite = p.sprite
    if (!sprite) continue
    const frac = age / p.duration
    const easeOut = 1 - (1 - frac) ** 3
    sprite.position.copy(p.pos)
    sprite.position.y += p.vy * easeOut
    sprite.position.addScaledVector(popupRight, p.vx * easeOut * 0.45)

    let popScale
    if (age < 0.09) {
      const k = age / 0.09
      popScale = 0.3 + (p.killed ? 1.12 : 0.85) * (1 - (1 - k) ** 2)
    } else if (age < 0.21) {
      const k = (age - 0.09) / 0.12
      const peak = p.killed ? 1.42 : 1.15
      popScale = peak + (1 - peak) * k
    } else if (frac > 0.72) {
      popScale = 1 - 0.16 * ((frac - 0.72) / 0.28)
    } else {
      popScale = 1
    }
    const dist = sprite.position.distanceTo(camera.position)
    const distFactor = clamp(dist / 10, 0.78, 2.35)
    const magBoost = p.killed ? (p.score >= 2500 ? 1.24 : p.score >= 1000 ? 1.12 : 1) : 1
    const s = distFactor * magBoost * popScale
    sprite.scale.set(p.baseW * s, p.baseH * s, 1)
    sprite.material.opacity = frac > 0.68 ? clamp((1 - frac) / 0.32, 0, 1) : 1
  }
}
function remove(n) {
  n.path?.dispose()
  n.swipe?.geometry.dispose()
  n.obj.removeFromParent()
  actors.splice(actors.indexOf(n), 1)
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
  if (health <= 0) {
    stop('SHIFT FAILED')
    return
  }
  updateCombo(now)
  if (displayScore < points) {
    displayScore += (points - displayScore) * Math.min(1, Math.max(0.18, dt * 18))
    if (points - displayScore < 2) displayScore = points
  } else {
    displayScore = points
  }
  if (now > feedbackUntil) $('#feedback').textContent = ''
  $('#health').textContent = '▰'.repeat(health) + '▱'.repeat(level.hp - health)
  $('#time').textContent = Math.max(0, Math.ceil(tracks[index].chart.duration - now)) + 's'
  const scoreEl = $('#score')
  scoreEl.textContent = String(Math.round(displayScore)).padStart(6, '0')
  const scoreBumping = now < scoreBumpUntil
  scoreEl.classList.toggle('bump', scoreBumping && !scoreBumpAir)
  scoreEl.classList.toggle('air-bump', scoreBumping && scoreBumpAir)
  const cTier = comboTier(comboPoints)
  const cMult = comboMultiplier(comboPoints)
  const targetFill = comboProgress(comboPoints)
  displayComboFill += (targetFill - displayComboFill) * Math.min(1, Math.max(0.2, dt * 16))
  if (Math.abs(targetFill - displayComboFill) < 0.004) displayComboFill = targetFill
  const wheelEl = $('#comboWheel')
  const arcEl = $('#comboArc')
  const decayEl = $('#comboDecay')
  $('#combo').textContent = cMult + '×'
  if (wheelEl) {
    wheelEl.classList.toggle('tier-1', cTier === 1)
    wheelEl.classList.toggle('tier-2', cTier === 2)
    wheelEl.classList.toggle('tier-3', cTier === 3)
    wheelEl.classList.toggle('stale', weaponStale && comboPoints > 0)
    wheelEl.classList.toggle('bump', now < comboBumpUntil && now >= comboLevelUntil)
    wheelEl.classList.toggle('levelup', now < comboLevelUntil)
  }
  if (arcEl) {
    arcEl.style.strokeDashoffset = (301.59 * (1 - displayComboFill)).toFixed(2)
  }
  if (decayEl) {
    const decayFrac =
      comboPoints > 0 ? clamp((comboUntil - now) / Math.max(0.01, comboWindow), 0, 1) : 0
    decayEl.style.strokeDashoffset = (245.04 * (1 - decayFrac)).toFixed(2)
    decayEl.classList.toggle('low', comboPoints > 0 && decayFrac < 0.3)
  }
  const killsEl = $('#kills')
  if (killsEl) killsEl.textContent = kills + ' KILLS'
  const airBadgeEl = $('#airBadge')
  if (airBadgeEl) {
    airBadgeEl.classList.toggle('active', !grounded)
    airBadgeEl.classList.toggle('pop', now < airBadgePopUntil)
  }
  const hitmarkEl = $('#hitmark')
  if (hitmarkEl) {
    const showHm = now < hitmarkUntil
    hitmarkEl.classList.toggle('show', showHm && !hitmarkKill)
    hitmarkEl.classList.toggle('kill', showHm && hitmarkKill)
    hitmarkEl.classList.toggle('air', showHm && hitmarkAir)
  }
  $('#bar').style.width = Math.min(100, (now / tracks[index].chart.duration) * 100) + '%'
  const tier = grade(now),
    timing = playhead(now)
  $('#game').classList.toggle('sync', tier === 1)
  $('#game').classList.toggle('perfect', tier === 2)
  $('#game').classList.toggle('hurt', now < hurtUntil)
  $('#game').classList.toggle('airkill', now < airKillUntil)
  $('#cross').style.setProperty(
    '--ring',
    10 + Math.min(0.5, Math.abs(timing.delta / timing.interval)) * 36 + 'px',
  )
  $('#speed').textContent = Math.round(velocity.length()) + ' M/S' + motionLabel(now)
  const renew = airChain < maxAirChain && (canAirSlide(now) || now < slideUntil)
  $('#dash').textContent =
    !grounded && airDash
      ? renew
        ? now < slideUntil
          ? 'JUMP ON BEAT'
          : 'SLIDE ON BEAT'
        : 'LAND TO RECHARGE'
      : now >= dashReady
        ? 'DASH READY'
        : 'DASH  ' + (dashReady - now).toFixed(1) + 's'
  $('#dash').classList.toggle('ready', now >= dashReady && (grounded || !airDash))
  $('#mode').textContent = locked ? '' : 'CLICK OR PRESS L TO CAPTURE MOUSE'
  $('#cross').style.transform = 'translate(-50%,-50%) scale(' + (1 + 0.34 * kick) + ')'
  drawBeats(beatDisplay, tracks[index].chart, now - timingOffset(), tier, timing)
}
const showTempo = phoneDisplay(arsenal[0].mesh)
mode('menu')
renderer.setAnimationLoop((ms) => {
  if (previewCrew(ms)) return
  const menu = state === 'menu',
    now = songTime(),
    t = menu ? ms * 0.001 : now
  const preview = pulseEditor()
  const chart = preview ? draft.chart : tracks[index].chart
  const timing = preview ?? (menu && music.paused ? null : playhead(now))
  if (!preview) moveArena(Math.max(0, timing?.phase ?? 0), timing, chart.visuals)
  if (selected === 0) showTempo(chart, timing?.phase ?? 0)
  if (state === 'play') update(t)
  if (menu) debris.forEach((o) => (o.rotation.y += 0.004))
  kick = menu ? 0 : Math.max(0, 1 - (t - lastShot) * 7)
  poseWeapon(t, menu)
  animateWaves(t)
  for (const shard of shards) {
    const age = t - shard.born
    const life = shard.life || 0.36
    shard.visible = state === 'play' && age >= 0 && age < life
    if (!shard.visible) continue
    shard.position.copy(shard.origin).addScaledVector(shard.velocity, age)
    shard.position.y -= age * age * 6.5
    shard.rotation.set(age * 13, age * 10, shard.velocity.x)
    shard.scale.set(0.11, 0.21, 0.08).multiplyScalar(1 - age / life)
  }
  for (const ring of killRings) {
    const age = t - ring.born
    const life = 0.26
    ring.visible = state === 'play' && age >= 0 && age < life
    if (!ring.visible) continue
    const frac = age / life
    const s = 0.2 + ring.maxScale * (1 - (1 - frac) ** 3)
    ring.scale.set(s, s, 1)
    ring.material.opacity = (1 - frac) ** 1.3
  }
  animateWorldPopups(t)
  renderer.render(scene, camera)
})
