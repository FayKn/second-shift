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
  scorePopUntil = -1,
  scorePopText = '',
  comboBumpUntil = -1,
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
  beatDisplay = $('#beats').getContext('2d'),
  popupCanvas = $('#popups'),
  popupCtx = popupCanvas?.getContext('2d')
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
    h = innerHeight,
    dpr = Math.min(devicePixelRatio, 1.75)
  renderer.setPixelRatio(dpr)
  renderer.setSize(w, h)
  if (popupCanvas) {
    popupCanvas.width = Math.max(1, Math.round(w * dpr))
    popupCanvas.height = Math.max(1, Math.round(h * dpr))
  }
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
  scorePopUntil = info.now + 0.85
  scorePopText =
    '+' +
    info.points +
    (info.airborne ? '  AIR ×3' : info.switched ? '  SWITCH' : info.kills ? '  KILL' : '')
  comboBumpUntil = info.now + 0.17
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
    scorePopUntil =
    comboBumpUntil =
    hitmarkUntil =
    airKillUntil =
    airBadgePopUntil =
      -1
  scorePopText = ''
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
    ' AIR　 ' +
    maxCombo +
    ' MAX COMBO'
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
const popupView = new V(),
  popupWorld = new V(),
  popupRight = new V()
function drawPopupBadge(ctx, cx, cy, r, p) {
  ctx.save()
  ctx.translate(cx, cy)
  // Dark outer rim + soft drop shadow
  ctx.beginPath()
  ctx.arc(2.5, 3, r + 2.5, 0, tau)
  ctx.fillStyle = '#090e1acc'
  ctx.fill()

  ctx.beginPath()
  ctx.arc(0, 0, r, 0, tau)
  ctx.fillStyle = p.killed
    ? p.airborne
      ? '#00d9f5'
      : '#ff1b3d'
    : p.airborne
      ? '#00d9f5'
      : p.tier === 2
        ? '#ff2248'
        : '#ffbc2b'
  ctx.fill()
  ctx.lineWidth = Math.max(2.5, r * 0.22)
  ctx.strokeStyle = '#0c1220'
  ctx.stroke()

  ctx.strokeStyle = p.killed && p.airborne ? '#0c1220' : '#0c1220'
  ctx.lineWidth = Math.max(2.2, r * 0.2)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  if (p.airborne && !p.killed) {
    // Crisp upward double chevron for AIR x3
    ctx.moveTo(-r * 0.42, r * 0.16)
    ctx.lineTo(0, -r * 0.34)
    ctx.lineTo(r * 0.42, r * 0.16)
    ctx.moveTo(-r * 0.26, r * 0.44)
    ctx.lineTo(0, r * 0.14)
    ctx.lineTo(r * 0.26, r * 0.44)
  } else {
    // Sharp pulse/heartbeat wave inside the badge (matching the iconic rhythm pulse emblem)
    ctx.moveTo(-r * 0.62, r * 0.06)
    ctx.lineTo(-r * 0.24, -r * 0.36)
    ctx.lineTo(r * 0.04, r * 0.34)
    ctx.lineTo(r * 0.3, -r * 0.28)
    ctx.lineTo(r * 0.62, r * 0.06)
  }
  ctx.stroke()
  ctx.restore()
}
function drawPopups(now) {
  if (!popupCtx || !popupCanvas) return
  const dpr = popupCanvas.width / Math.max(1, innerWidth)
  const w = innerWidth,
    h = innerHeight
  popupCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
  popupCtx.clearRect(0, 0, w, h)
  if (state !== 'play' || !popups.length) return
  camera.updateMatrixWorld()
  popupRight.set(1, 0, 0).applyQuaternion(camera.quaternion)
  const basePx = Math.max(42, h * 0.068)
  for (let i = popups.length - 1; i >= 0; i--) {
    const p = popups[i]
    const age = now - p.born
    if (age < 0 || age >= p.duration) {
      popups.splice(i, 1)
      continue
    }
    const frac = age / p.duration
    const easeOut = 1 - (1 - frac) ** 3
    popupWorld.copy(p.pos)
    popupWorld.y += p.vy * easeOut
    popupWorld.addScaledVector(popupRight, p.vx * easeOut * 0.48)
    popupView.copy(popupWorld).applyMatrix4(camera.matrixWorldInverse)
    if (popupView.z >= -0.25) continue
    popupWorld.project(camera)
    const sx = (popupWorld.x * 0.5 + 0.5) * w
    let sy = (-popupWorld.y * 0.5 + 0.5) * h
    if (sx < -160 || sx > w + 160 || sy < -160 || sy > h + 160) continue
    sy = Math.max(58, Math.min(h - 36, sy))

    let popScale
    if (age < 0.09) {
      const k = age / 0.09
      popScale = 0.38 + (p.killed ? 1.08 : 0.88) * (1 - (1 - k) ** 2)
    } else if (age < 0.21) {
      const k = (age - 0.09) / 0.12
      const peak = p.killed ? 1.46 : 1.26
      popScale = peak + (1 - peak) * k
    } else if (frac > 0.72) {
      popScale = 1 - 0.14 * ((frac - 0.72) / 0.28)
    } else {
      popScale = 1
    }
    const alpha = frac > 0.7 ? clamp((1 - frac) / 0.3, 0, 1) : 1
    const dist = Math.max(2.6, -popupView.z)
    const distScale = clamp(15 / dist, 0.72, 1.52)
    const magBoost = p.points >= 2500 ? 1.26 : p.points >= 1000 ? 1.15 : p.points >= 500 ? 1.06 : 1
    const roleBoost = (p.killed ? 1.32 : 1) * (p.airborne ? 1.14 : 1)
    const fontSize = Math.round(basePx * distScale * magBoost * roleBoost)

    popupCtx.save()
    popupCtx.translate(sx, sy)
    popupCtx.scale(popScale, popScale)
    popupCtx.globalAlpha = alpha

    // Crisp radial impact speed-lines on kills for instant visual punch.
    if (p.killed && age < 0.26) {
      const bf = age / 0.26
      const rays = p.airborne ? 10 : 7
      popupCtx.save()
      popupCtx.globalAlpha = alpha * (1 - bf) * 0.9
      popupCtx.strokeStyle = p.airborne ? '#19f9ff' : '#ffd23f'
      popupCtx.lineWidth = Math.max(2.5, fontSize * 0.055)
      popupCtx.lineCap = 'round'
      for (let r = 0; r < rays; r++) {
        const a = (r * tau) / rays + p.tilt * 2
        const r0 = fontSize * (0.42 + bf * 0.35)
        const r1 = fontSize * (0.72 + bf * 0.75)
        popupCtx.beginPath()
        popupCtx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0 * 0.72)
        popupCtx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1 * 0.72)
        popupCtx.stroke()
      }
      popupCtx.restore()
    }

    const numText = String(p.points)
    popupCtx.font = `900 italic ${fontSize}px fast, Arial, sans-serif`
    popupCtx.textAlign = 'center'
    popupCtx.textBaseline = 'middle'
    const numW = popupCtx.measureText(numText).width
    const hasBadge = p.killed || p.airborne || p.tier === 2 || p.switched
    const badgeR = fontSize * 0.27
    const textShift = hasBadge ? -badgeR * 0.72 : 0

    // Big stylized slanted numeral with heavy outline & hard shadow
    popupCtx.save()
    popupCtx.translate(textShift, 0)
    popupCtx.transform(1, p.tilt * 0.28, -0.22, 1, 0, 0)
    popupCtx.lineJoin = 'round'
    popupCtx.lineWidth = Math.max(6, fontSize * 0.145)
    popupCtx.strokeStyle = '#090e1add'
    popupCtx.strokeText(numText, 4, 5)
    popupCtx.strokeStyle = '#0c1220'
    popupCtx.strokeText(numText, 0, 0)
    const grad = popupCtx.createLinearGradient(0, -fontSize * 0.5, 0, fontSize * 0.5)
    if (p.killed && p.airborne) {
      grad.addColorStop(0, '#fff7ad')
      grad.addColorStop(0.55, '#19f9ff')
      grad.addColorStop(1, '#00b8e6')
    } else if (p.killed) {
      grad.addColorStop(0, '#ffe66d')
      grad.addColorStop(0.5, '#ff3556')
      grad.addColorStop(1, '#d90429')
    } else if (p.airborne) {
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(1, '#19f9ff')
    } else if (p.tier === 2) {
      grad.addColorStop(0, '#fff2a6')
      grad.addColorStop(1, '#ff3355')
    } else if (p.tier === 1) {
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(1, '#2ceeff')
    } else {
      grad.addColorStop(0, '#ffffff')
      grad.addColorStop(1, '#d9eef5')
    }
    popupCtx.fillStyle = grad
    popupCtx.fillText(numText, 0, 0)
    popupCtx.restore()

    if (hasBadge) {
      drawPopupBadge(popupCtx, textShift + numW * 0.5 + badgeR + fontSize * 0.14, -fontSize * 0.04, badgeR, p)
    }

    // Crisp sub-tag pill showing AIR x3 / KILL / -DMG / SWITCH
    const tags = []
    if (p.airborne) tags.push('AIR ×' + p.airMult)
    if (p.killed) tags.push('KILL')
    else tags.push('−' + p.dmg + ' DMG')
    if (p.switched) tags.push('SWITCH')
    else if (p.tier === 2 && !p.airborne && !p.killed) tags.push('PERFECT')
    if (tags.length) {
      const tagStr = tags.join('  •  ')
      const tagPx = Math.max(13, Math.round(fontSize * 0.27))
      popupCtx.save()
      popupCtx.translate(0, fontSize * 0.52)
      popupCtx.transform(1, 0, -0.18, 1, 0, 0)
      popupCtx.font = `900 ${tagPx}px fast, Arial, sans-serif`
      const tw = popupCtx.measureText(tagStr).width + tagPx * 0.9
      const th = tagPx * 1.18
      popupCtx.fillStyle = p.airborne ? '#082032e6' : p.killed ? '#180c14e6' : '#101827d9'
      popupCtx.fillRect(-tw / 2, -th / 2, tw, th)
      if (p.airborne || p.killed) {
        popupCtx.strokeStyle = p.airborne ? '#19f9ff' : '#ff2248'
        popupCtx.lineWidth = 1.6
        popupCtx.strokeRect(-tw / 2, -th / 2, tw, th)
      }
      popupCtx.fillStyle = p.airborne ? '#7dfcff' : p.killed ? '#ffd23f' : '#ffffff'
      popupCtx.fillText(tagStr, 0, 1)
      popupCtx.restore()
    }

    popupCtx.restore()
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
  const scorePopEl = $('#scorePop')
  if (scorePopEl) {
    const showPop = now < scorePopUntil && !!scorePopText
    scorePopEl.textContent = showPop ? scorePopText : ''
    scorePopEl.classList.toggle('show', showPop)
    scorePopEl.classList.toggle('air', showPop && scoreBumpAir)
  }
  const comboEl = $('#combo')
  const comboMultEl = $('#comboMult')
  const comboRowEl = $('#comboRow')
  const comboMeterEl = $('#comboMeter')
  const comboFillEl = $('#comboFill')
  const comboTagEl = $('#comboTag')
  const killsEl = $('#kills')
  if (combo > 0) {
    const mult = weaponStale
      ? Math.round((1 + (comboMultiplier(combo) - 1) * 0.5) * 10) / 10
      : comboMultiplier(combo)
    const rank = comboRank(combo)
    comboEl.textContent = combo + '× COMBO'
    comboEl.classList.toggle('hot', combo >= 6 && !weaponStale)
    if (comboMultEl) {
      comboMultEl.textContent =
        '×' + mult.toFixed(1) + (rank ? '  ' + rank : '')
      comboMultEl.classList.toggle('hot', combo >= 6 && !weaponStale)
      comboMultEl.classList.toggle('stale', weaponStale)
    }
    const frac = clamp((comboUntil - now) / Math.max(0.01, comboWindow), 0, 1)
    if (comboMeterEl) comboMeterEl.classList.add('active')
    if (comboFillEl) {
      comboFillEl.style.transform = 'scaleX(' + frac + ')'
      comboFillEl.classList.toggle('low', frac < 0.3)
      comboFillEl.classList.toggle('stale', weaponStale)
    }
    if (comboTagEl) {
      comboTagEl.textContent = weaponStale
        ? 'STALE  •  SWAP WEAPON'
        : lastHitWasSwitch
          ? 'SWITCH  +25%'
          : ''
      comboTagEl.classList.toggle('switch', lastHitWasSwitch && !weaponStale)
      comboTagEl.classList.toggle('stale', weaponStale)
    }
  } else {
    comboEl.textContent = ''
    comboEl.classList.remove('hot')
    if (comboMultEl) {
      comboMultEl.textContent = ''
      comboMultEl.classList.remove('hot', 'stale')
    }
    if (comboMeterEl) comboMeterEl.classList.remove('active')
    if (comboTagEl) {
      comboTagEl.textContent = ''
      comboTagEl.classList.remove('switch', 'stale')
    }
  }
  if (comboRowEl) comboRowEl.classList.toggle('bump', now < comboBumpUntil)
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
  renderer.render(scene, camera)
  drawPopups(t)
})
