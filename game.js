let state = 'menu',
  index = -1,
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
  walk = 0
const keys = new Set(),
  actors = [],
  player = new V(),
  forward = new V(0, 0, -1),
  side = new V(1, 0, 0)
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
const SETTINGS_STORAGE = 'second-shift.settings.v1'
const DEFAULT_SETTINGS = {
  volume: 71,
  sfxVolume: 80,
  sens: 100,
  offset: 0,
  showFps: false,
}
let sfxVolume = DEFAULT_SETTINGS.sfxVolume / 100
let showFps = DEFAULT_SETTINGS.showFps
let fpsFrames = 0
let fpsAnchor = 0
music.volume = DEFAULT_SETTINGS.volume / 100

function readSettingsInputs() {
  const vol = clamp(Math.round(Number($('#volume').value) || 0), 0, 100)
  const sfx = clamp(Math.round(Number($('#sfxVolume').value) || 0), 0, 100)
  const sens = clamp(Math.round(Number($('#sens').value) || DEFAULT_SETTINGS.sens), 25, 220)
  const rawOffset = Number($('#offset').value)
  const offset = Number.isFinite(rawOffset) ? clamp(Math.round(rawOffset), -150, 150) : 0
  const fps = Boolean($('#showFps').checked)
  return { volume: vol, sfxVolume: sfx, sens, offset, showFps: fps }
}
function applySettings({ save = false } = {}) {
  const cfg = readSettingsInputs()
  music.volume = cfg.volume / 100
  if (typeof osuPreview !== 'undefined') osuPreview.volume = music.volume
  sfxVolume = cfg.sfxVolume / 100
  showFps = cfg.showFps
  $('#volumeValue').textContent = cfg.volume + '%'
  $('#sfxVolumeValue').textContent = cfg.sfxVolume + '%'
  $('#sensValue').textContent = cfg.sens + '%'
  $('#offsetRange').value = String(cfg.offset)
  const fpsEl = $('#fpsCounter')
  if (fpsEl) {
    fpsEl.hidden = !showFps
    if (!showFps) {
      fpsFrames = 0
      fpsAnchor = 0
    }
  }
  const togglePill = $('#settingsDialog .toggle-pill')
  if (togglePill) togglePill.textContent = showFps ? 'ON' : 'OFF'
  if (save) {
    try {
      localStorage.setItem(SETTINGS_STORAGE, JSON.stringify(cfg))
    } catch {}
  }
}
function loadSettings() {
  let saved = null
  try {
    saved = JSON.parse(localStorage.getItem(SETTINGS_STORAGE))
  } catch {}
  const cfg = {
    volume:
      typeof saved?.volume === 'number' && Number.isFinite(saved.volume)
        ? clamp(Math.round(saved.volume), 0, 100)
        : DEFAULT_SETTINGS.volume,
    sfxVolume:
      typeof saved?.sfxVolume === 'number' && Number.isFinite(saved.sfxVolume)
        ? clamp(Math.round(saved.sfxVolume), 0, 100)
        : DEFAULT_SETTINGS.sfxVolume,
    sens:
      typeof saved?.sens === 'number' && Number.isFinite(saved.sens)
        ? clamp(Math.round(saved.sens), 25, 220)
        : DEFAULT_SETTINGS.sens,
    offset:
      typeof saved?.offset === 'number' && Number.isFinite(saved.offset)
        ? clamp(Math.round(saved.offset), -150, 150)
        : DEFAULT_SETTINGS.offset,
    showFps: typeof saved?.showFps === 'boolean' ? saved.showFps : DEFAULT_SETTINGS.showFps,
  }
  $('#volume').value = String(cfg.volume)
  $('#sfxVolume').value = String(cfg.sfxVolume)
  $('#sens').value = String(cfg.sens)
  $('#offset').value = String(cfg.offset)
  $('#offsetRange').value = String(cfg.offset)
  $('#showFps').checked = cfg.showFps
  applySettings()
}
function openSettingsModal() {
  applySettings()
  const dialog = $('#settingsDialog')
  if (!dialog.open) dialog.showModal()
  $('#closeSettings')?.focus()
}
$('#volume').oninput = () => applySettings({ save: true })
$('#sfxVolume').oninput = () => applySettings({ save: true })
$('#sens').oninput = () => applySettings({ save: true })
$('#offset').oninput = () => applySettings({ save: true })
$('#offset').onchange = () => {
  const raw = Number($('#offset').value)
  $('#offset').value = String(Number.isFinite(raw) ? clamp(Math.round(raw), -150, 150) : 0)
  applySettings({ save: true })
}
$('#offsetRange').oninput = (e) => {
  $('#offset').value = e.target.value
  applySettings({ save: true })
}
$('#showFps').onchange = () => applySettings({ save: true })
$('#openSettings').onclick = openSettingsModal
$('#pauseSettings').onclick = openSettingsModal
$('#closeSettings').onclick = () => $('#settingsDialog').close()
$('#settingsDone').onclick = () => $('#settingsDialog').close()
$('#resetSettings').onclick = () => {
  $('#volume').value = String(DEFAULT_SETTINGS.volume)
  $('#sfxVolume').value = String(DEFAULT_SETTINGS.sfxVolume)
  $('#sens').value = String(DEFAULT_SETTINGS.sens)
  $('#offset').value = String(DEFAULT_SETTINGS.offset)
  $('#offsetRange').value = String(DEFAULT_SETTINGS.offset)
  $('#showFps').checked = DEFAULT_SETTINGS.showFps
  applySettings({ save: true })
}
loadSettings()
camera.rotation.order = 'YXZ'
const renderSize = new T.Vector2()
function resize() {
  const w = innerWidth,
    h = innerHeight,
    ratio = Math.min(devicePixelRatio, 1.75)
  // Mode changes need new framing even when the drawing buffer still fits.
  if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
  if (renderSize.x !== w || renderSize.y !== h) {
    renderer.setSize(w, h)
    renderSize.set(w, h)
  }
  const menu = state === 'menu'
  const stage = state === 'pause' || state === 'end'
  camera.fov = menu ? 60 : stage ? 56 : 73
  if (menu) {
    camera.setViewOffset(
      w,
      h,
      -(w <= h ? 0.24 : 0.05) * w,
      (w <= h ? 0.2 : 0.04) * h,
      w,
      h,
    )
  } else if (stage) {
    // Frame the full-body character on the left half beside the pause/end card.
    camera.setViewOffset(
      w,
      h,
      w <= h ? 0 : 0.22 * w,
      w <= h ? -0.12 * h : 0.03 * h,
      w,
      h,
    )
  } else {
    camera.setViewOffset(w, h, 0, 0, w, h)
  }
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
function replayAttack(now, weaponIndex) {
  if (!beatBuffer || !ac || sfxVolume === 0 || music.muted) return
  const { delta } = playhead(now)
  // The song offset moves the grid within the recording. Device latency
  // changes input grading only and must never move the sampled transient.
  const beat = Math.max(0, now - delta - (timingOffset() - (tracks[index]?.offset ?? 0)))
  return weaponAudio(
    ac,
    ac.destination,
    beatBuffer,
    beat,
    weaponIndex,
    ac.currentTime,
    delta,
    sfxVolume,
  )
}
function sound(freq) {
  if (!ac || sfxVolume === 0 || music.muted) return
  const o = ac.createOscillator(),
    v = ac.createGain()
  o.type = 'triangle'
  o.frequency.value = freq
  o.frequency.exponentialRampToValueAtTime(45, ac.currentTime + 0.11)
  v.gain.value = 0.32 * sfxVolume
  v.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.15)
  o.connect(v).connect(ac.destination)
  o.start()
  o.stop(ac.currentTime + 0.16)
}
function onCombatHit(info) {
  scoreBumpUntil = info.now + (info.kills || info.airborne ? 0.2 : 0.12)
  scoreBumpAir = info.airborne
  comboBumpUntil = info.now + 0.17
  if (info.tieredUp) comboLevelUntil = info.now + 0.3
  hitmarkUntil = info.now + (info.kills ? 0.22 : 0.13)
  hitmarkKill = info.kills > 0
  hitmarkAir = info.airborne
  if (info.kills && info.airborne) airKillUntil = info.now + 0.22
  if (ac && sfxVolume > 0 && !music.muted) combatAudio(ac, ac.destination, ac.currentTime, sfxVolume, info)
}
let overlayMood = 'pause',
  overlaySince = 0
function mode(s) {
  state = s
  resize()
  keys.clear()
  mouseFiring = false
  const menu = s === 'menu'
  const keepHud = s === 'pause' || s === 'end'
  $('#menu').hidden = $('#tools').hidden = !menu
  hero.visible = menu || keepHud
  weapon.visible = s === 'play'
  if (typeof playerLegsGroup !== 'undefined') playerLegsGroup.visible = false
  debris.forEach((o) => (o.visible = menu))
  $('#game').hidden = !keepHud && s !== 'play'
  $('#game').classList.toggle('overlay-hud', keepHud)
  if (s !== 'play') $('#skipPrompt').hidden = true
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
  for (const h of hazards) releaseHazard(h)
  hazards.length = 0
  disposeEnemyPools()
  syncEnemyInstances()
  for (const ring of killRings) {
    ring.born = undefined
    ring.visible = false
  }
  animateWaves(Infinity)
}
function start() {
  if (!tracks[index]) return
  casting.forSong(tracks[index])
  if (typeof warmWeaponHands === 'function') warmWeaponHands()
  if (hires.length && typeof staff?.warm === 'function') staff.warm(hires.map((m) => m.id))
  ac ??= new AudioContext()
  ac.resume()
  clearActors()
  resetCombo()
  clearPopups()
  resetHudCache()
  shards.forEach((s) => (s.born = undefined))
  shardInst.count = 0
  shardInst.visible = false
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
      -1
  displayComboFill = 0
  for (const gun of arsenal) {
    gun.fired = -10
    gun.recovery = undefined
  }
  if (typeof cancelFlourish === 'function') cancelFlourish()
  resetMotion()
  nextCue = waveIndex = spawnCredit = 0
  castDeck = []
  health = level.hp
  const modHudEl = $('#modHud')
  if (modHudEl) {
    const active = typeof activeModifiers === 'function' ? activeModifiers() : []
    modHudEl.replaceChildren(
      ...active.map((m) => {
        const tag = document.createElement('span')
        tag.textContent = m.badge
        return tag
      }),
    )
    modHudEl.hidden = active.length === 0
  }
  player.set(0, 0, 3)
  look(0, 0)
  music.currentTime = 0
  mode('play')
  playMusic()
  feedback('AIR ×3 SCORE   /   CHAIN COMBOS & SWITCH WEAPONS   /   PERFECT ×3 DMG', 2.6)
  const startTiming = playhead(0)
  moveArena(Math.max(0, startTiming.phase), startTiming, tracks[index].chart.visuals)
  update(0, startTiming)
}
$('#play').onclick = start
function stop(title, pause = false) {
  pauseMusic()
  overlayMood = pause ? 'pause' : title === 'SHIFT COMPLETE' ? 'victory' : 'fail'
  overlaySince = performance.now() * 0.001
  $('#overlay').dataset.mood = overlayMood
  if (typeof cancelFlourish === 'function') cancelFlourish()
  mode(pause ? 'pause' : 'end')
  displayScore = points || 0
  const scoreEl = $('#score')
  if (scoreEl) {
    scoreEl.textContent = String(Math.round(displayScore)).padStart(6, '0')
    scoreEl.classList.remove('bump', 'air-bump')
  }
  const killsEl = $('#kills')
  if (killsEl) killsEl.textContent = (kills || 0) + ' KILLS'
  resetHudCache()
  $('#overlay h2').textContent = title
  $('#overlayArena').textContent = arena.spec.name
  $('#overlayTrack').textContent = tracks[index].name
  const diffEl = $('#overlayDiff')
  diffEl.textContent = level.name
  diffEl.setAttribute('data-difficulty', level.id)
  const activeMods = typeof activeModifiers === 'function' ? activeModifiers() : []
  $('#breakdown').textContent =
    beatHits +
    ' ON BEAT　 +' +
    speedScore +
    ' SPEED　 +' +
    airScore +
    ' AIR　 MAX ' +
    maxComboMult +
    '× COMBO' +
    (activeMods.length ? '　 /　 MODS: ' + activeMods.map((m) => m.badge).join(' · ') : '')
  $('#again').textContent = pause ? 'RESUME' : 'RETRY'
}
function resume() {
  if (ac?.state === 'suspended') ac.resume()
  mode('play')
  movePlayer(0, songTime())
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
function activeSkip(now) {
  if (state !== 'play') return null
  const chart = tracks[index]?.chart
  if (!chart) return null
  const offset = timingOffset()
  const win = skipWindowAt(chart, now - offset)
  if (!win) return null
  // Never interrupt active combat during mid-song or outro silence.
  if ((win.start > 0.5 || win.outro) && (actors.length || hazards.length)) return null
  const target = Math.min(chart.duration - 0.05, Math.max(0, win.target + offset))
  if (target <= now + 0.4) return null
  return { ...win, target }
}
function skipSilence() {
  const now = songTime()
  const skip = activeSkip(now)
  if (!skip) return false
  const delta = skip.target - now
  if (comboPoints > 0) comboUntil += delta
  previous = skip.target
  music.currentTime = skip.target
  const chartTime = skip.target - timingOffset()
  const cues = tracks[index].chart.cues
  while (nextSpawn < cues.length && cues[nextSpawn].time < chartTime) nextSpawn++
  nextCue = Math.min(nextCue, chartTime)
  $('#skipPrompt').hidden = true
  $('#feedback').textContent = 'SKIPPED'
  feedbackUntil = skip.target + 0.55
  return true
}
function gradeWindows(interval) {
  return timingWindows(interval, level.window)
}
function grade(t, timing = playhead(t)) {
  if (typeof hasModifier === 'function' && hasModifier('alwaysPerfect')) return 2
  return timingTier(timing.delta, timing.interval, level.window)
}
const SHARD_COUNT = 72
const shardColorAir = new T.Color(0x14f7ff),
  shardColorGold = new T.Color(0xffd23f),
  shardColorRed = new T.Color(0xff1b3d)
const shardInst = new T.InstancedMesh(
  stone,
  new T.MeshBasicMaterial({ fog: false }),
  SHARD_COUNT,
)
shardInst.count = 0
shardInst.visible = false
shardInst.frustumCulled = false
shardInst.matrixAutoUpdate = false
shardInst.instanceMatrix.setUsage(T.DynamicDrawUsage)
scene.add(shardInst)
const shards = Array.from({ length: SHARD_COUNT }, () => ({
  origin: new V(),
  velocity: new V(),
  color: shardColorRed,
  born: undefined,
  life: 0.4,
}))
const _shardTmp = new T.Object3D()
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
  const px = n.obj.position.x,
    pz = n.obj.position.z
  const speed = airborne ? 7.4 : 5.8
  const life = airborne ? 0.48 : 0.4
  const baseColor = n.type.colorObj || shardColorRed
  for (let i = 0; i < count; i++) {
    const shard = shards[shardCursor]
    shardCursor = (shardCursor + 1) % SHARD_COUNT
    shard.color = airborne
      ? i % 3 === 0
        ? shardColorGold
        : shardColorAir
      : i % 4 === 0
        ? shardColorGold
        : baseColor
    shard.origin.set(px, centerY, pz)
    shard.velocity.set(
      (Math.random() - 0.5) * speed,
      (Math.random() - 0.22) * speed,
      (Math.random() - 0.5) * speed,
    )
    shard.born = now
    shard.life = life
  }
  const ring = killRings[killRingCursor]
  killRingCursor = (killRingCursor + 1) % killRings.length
  ring.position.set(px, centerY, pz)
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
// Pool popup sprites and reuse an LRU cache of rendered CanvasTextures so
// hits and multi-kills never churn GPU textures or re-rasterize identical scores.
const POPUP_TEX_CACHE_LIMIT = 48
const _popupTexCache = new Map()
const _popupSpritePool = []
const _popupCanvasPool = { kill: [], hit: [] }
function paintPopupCanvas(slot, p) {
  const { cvs, ctx } = slot
  const w = cvs.width,
    h = cvs.height
  ctx.clearRect(0, 0, w, h)
  ctx.save()
  ctx.translate(w * 0.5, h * 0.46)

  if (p.killed) {
    const numText = String(p.points)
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
      const a = (r * tau) / rays - 0.14
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * 95, Math.sin(a) * 58)
      ctx.lineTo(Math.cos(a) * 145, Math.sin(a) * 86)
      ctx.stroke()
    }
    ctx.restore()

    ctx.save()
    ctx.translate(textShift, 0)
    ctx.transform(1, -0.035, -0.22, 1, 0, 0)
    ctx.lineJoin = 'round'
    ctx.lineWidth = Math.max(12, fontSize * 0.145)
    ctx.strokeStyle = '#090e1ae6'
    ctx.strokeText(numText, 7, 8)
    ctx.strokeStyle = '#0c1220'
    ctx.strokeText(numText, 0, 0)
    const grad = p.airborne ? slot.gradAir : slot.gradKill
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
    // Crisp white 3D point number above enemy head when dealing damage
    const ptsText = String(p.points)
    const fontSize = ptsText.length >= 4 ? 94 : 112
    ctx.font = `900 italic ${fontSize}px fast, Arial, sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.transform(1, -0.031, -0.2, 1, 0, 0)
    ctx.lineJoin = 'round'
    ctx.lineWidth = Math.max(10, fontSize * 0.14)
    ctx.strokeStyle = '#090e1ae6'
    ctx.strokeText(ptsText, 5, 6)
    ctx.strokeStyle = '#0c1220'
    ctx.strokeText(ptsText, 0, 0)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(ptsText, 0, 0)
  }

  ctx.restore()
  slot.tex.needsUpdate = true
}
function acquirePopupTexSlot(p) {
  const kind = p.killed ? 'kill' : 'hit'
  const key = p.killed
    ? '1|' + p.points + '|' + (p.airborne ? p.airMult : 0) + '|' + (p.switched ? 1 : 0)
    : '0|' + p.points
  let slot = _popupTexCache.get(key)
  if (slot) {
    // Refresh LRU order.
    _popupTexCache.delete(key)
    _popupTexCache.set(key, slot)
    slot.refs++
    return slot
  }
  // Evict oldest unreferenced cached entry when over limit and reuse its canvas/texture.
  if (_popupTexCache.size >= POPUP_TEX_CACHE_LIMIT) {
    for (const [oldKey, oldSlot] of _popupTexCache) {
      if (oldSlot.refs === 0) {
        _popupTexCache.delete(oldKey)
        _popupCanvasPool[oldSlot.kind].push(oldSlot)
        if (_popupTexCache.size < POPUP_TEX_CACHE_LIMIT) break
      }
    }
  }
  slot = _popupCanvasPool[kind].pop()
  if (!slot) {
    const cvs = document.createElement('canvas')
    const ctx = cvs.getContext?.('2d')
    if (!ctx) return null
    cvs.width = p.killed ? 512 : 384
    cvs.height = p.killed ? 256 : 192
    const tex = new T.CanvasTexture(cvs)
    tex.minFilter = T.LinearFilter
    tex.magFilter = T.LinearFilter
    tex.generateMipmaps = false
    slot = { cvs, ctx, tex, kind, key: '', refs: 0 }
    if (p.killed) {
      const gradAir = ctx.createLinearGradient(0, -68, 0, 68)
      gradAir.addColorStop(0, '#fff7ad')
      gradAir.addColorStop(0.55, '#19f9ff')
      gradAir.addColorStop(1, '#00b8e6')
      const gradKill = ctx.createLinearGradient(0, -68, 0, 68)
      gradKill.addColorStop(0, '#ffe66d')
      gradKill.addColorStop(0.5, '#ff3556')
      gradKill.addColorStop(1, '#d90429')
      slot.gradAir = gradAir
      slot.gradKill = gradKill
    }
  }
  slot.key = key
  slot.refs = 1
  paintPopupCanvas(slot, p)
  _popupTexCache.set(key, slot)
  return slot
}
function createPopupSprite(p) {
  const slot = acquirePopupTexSlot(p)
  if (!slot) return null
  p._texSlot = slot
  let sprite = _popupSpritePool.pop()
  if (sprite) {
    sprite.material.map = slot.tex
    sprite.material.opacity = 1
    sprite.material.rotation = -(p.tilt + 0.14) * 0.25
    sprite.visible = true
  } else {
    const mat = new T.SpriteMaterial({
      map: slot.tex,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      fog: false,
    })
    mat.rotation = -(p.tilt + 0.14) * 0.25
    sprite = new T.Sprite(mat)
    scene.add(sprite)
  }
  sprite.position.copy(p.pos)
  return sprite
}
function disposePopupSprite(p) {
  if (!p?.sprite) return
  p.sprite.visible = false
  _popupSpritePool.push(p.sprite)
  p.sprite = null
  if (p._texSlot) {
    p._texSlot.refs = Math.max(0, p._texSlot.refs - 1)
    p._texSlot = null
  }
}
function onSpawnPopup(p) {
  p.sprite = createPopupSprite(p)
  p.baseW = p.killed ? (p.airborne ? 3.2 : 2.65) : 1.85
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
const hud = {
  feedback: $('#feedback'),
  health: $('#health'),
  time: $('#time'),
  score: $('#score'),
  comboWheel: $('#comboWheel'),
  comboArc: $('#comboArc'),
  comboDecay: $('#comboDecay'),
  combo: $('#combo'),
  kills: $('#kills'),
  hitmark: $('#hitmark'),
  bar: $('#bar'),
  game: $('#game'),
  cross: $('#cross'),
  speed: $('#speed'),
  skipPrompt: $('#skipPrompt'),
  mode: $('#mode'),
  fps: $('#fpsCounter'),
}
const hudPrev = {
  feedback: '',
  health: '',
  infHp: null,
  time: '',
  score: '',
  scoreBump: null,
  scoreAirBump: null,
  combo: '',
  cTier: -1,
  stale: null,
  comboBump: null,
  comboLvl: null,
  arcOffset: '',
  decayOffset: '',
  decayLow: null,
  kills: -1,
  hmShow: null,
  hmKill: null,
  hmAir: null,
  barScale: -1,
  sync: null,
  perfect: null,
  hurt: null,
  airkill: null,
  ring: '',
  speed: '',
  motionTag: '',
  motionTagUntil: -1,
  skipHidden: null,
  mode: null,
  crossScale: -1,
  played: '',
}
function resetHudCache() {
  hudPrev.feedback = ''
  hudPrev.health = ''
  hudPrev.infHp = null
  hudPrev.time = ''
  hudPrev.score = ''
  hudPrev.scoreBump = null
  hudPrev.scoreAirBump = null
  hudPrev.combo = ''
  hudPrev.cTier = -1
  hudPrev.stale = null
  hudPrev.comboBump = null
  hudPrev.comboLvl = null
  hudPrev.arcOffset = ''
  hudPrev.decayOffset = ''
  hudPrev.decayLow = null
  hudPrev.kills = -1
  hudPrev.hmShow = null
  hudPrev.hmKill = null
  hudPrev.hmAir = null
  hudPrev.barScale = -1
  hudPrev.sync = null
  hudPrev.perfect = null
  hudPrev.hurt = null
  hudPrev.airkill = null
  hudPrev.ring = ''
  hudPrev.speed = ''
  hudPrev.motionTag = ''
  hudPrev.motionTagUntil = -1
  hudPrev.skipHidden = null
  hudPrev.mode = null
  hudPrev.crossScale = -1
}
function remove(n) {
  releaseEnemyExtras(n)
  n.obj.removeFromParent()
  const i = actors.indexOf(n)
  if (i >= 0) actors.splice(i, 1)
}
function update(now, frameTiming = null) {
  const dt = Math.max(0, now - previous)
  previous = now
  // Substep movement so charges and bolts cannot skip the player at low frame rates.
  let left = Math.min(dt, 0.35)
  let lastRhythm = null
  do {
    const step = Math.min(left, 1 / 90),
      clock = now - left + step
    left -= step
    const finalStep = left <= 1e-8
    movePlayer(step, clock, finalStep)
    schedule(clock)
    const rhythm = finalStep && frameTiming ? frameTiming : playhead(clock)
    lastRhythm = rhythm
    for (let i = 0; i < actors.length; i++) advance(actors[i], step, clock, rhythm, finalStep)
    updateHazards(step, clock, finalStep)
  } while (left > 1e-8 && health > 0)
  if (health <= 0 && !(typeof hasModifier === 'function' && hasModifier('infiniteHealth'))) {
    stop('SHIFT FAILED')
    return
  }
  if (mouseFiring && locked && typeof hasModifier === 'function' && hasModifier('fullAuto')) {
    shoot(true)
  }
  updateCombo(now)
  if (displayScore < points) {
    displayScore += (points - displayScore) * Math.min(1, Math.max(0.18, dt * 18))
    if (points - displayScore < 2) displayScore = points
  } else {
    displayScore = points
  }
  if (now > feedbackUntil && hud.feedback.textContent !== '') hud.feedback.textContent = ''
  const infHp = typeof hasModifier === 'function' && hasModifier('infiniteHealth')
  const hpText = infHp ? '∞ HP' : '▰'.repeat(health) + '▱'.repeat(level.hp - health)
  if (hpText !== hudPrev.health) {
    hudPrev.health = hpText
    hud.health.textContent = hpText
  }
  if (infHp !== hudPrev.infHp) {
    hudPrev.infHp = infHp
    hud.health.classList.toggle('infinite', infHp)
  }
  const chart = tracks[index].chart
  const timeText = Math.max(0, Math.ceil(chart.duration - now)) + 's'
  if (timeText !== hudPrev.time) {
    hudPrev.time = timeText
    hud.time.textContent = timeText
  }
  const scoreText = String(Math.round(displayScore)).padStart(6, '0')
  if (scoreText !== hudPrev.score) {
    hudPrev.score = scoreText
    hud.score.textContent = scoreText
  }
  const scoreBumping = now < scoreBumpUntil
  const sb = scoreBumping && !scoreBumpAir,
    sab = scoreBumping && scoreBumpAir
  if (sb !== hudPrev.scoreBump) {
    hudPrev.scoreBump = sb
    hud.score.classList.toggle('bump', sb)
  }
  if (sab !== hudPrev.scoreAirBump) {
    hudPrev.scoreAirBump = sab
    hud.score.classList.toggle('air-bump', sab)
  }
  const cTier = comboTier(comboPoints)
  const cMult = comboMultiplier(comboPoints)
  const targetFill = comboProgress(comboPoints)
  displayComboFill += (targetFill - displayComboFill) * Math.min(1, Math.max(0.2, dt * 16))
  if (Math.abs(targetFill - displayComboFill) < 0.004) displayComboFill = targetFill
  const comboText = cMult + '×'
  if (comboText !== hudPrev.combo) {
    hudPrev.combo = comboText
    hud.combo.textContent = comboText
  }
  if (hud.comboWheel) {
    if (cTier !== hudPrev.cTier) {
      hudPrev.cTier = cTier
      hud.comboWheel.classList.toggle('tier-1', cTier === 1)
      hud.comboWheel.classList.toggle('tier-2', cTier === 2)
      hud.comboWheel.classList.toggle('tier-3', cTier === 3)
    }
    const staleNow = weaponStale && comboPoints > 0
    if (staleNow !== hudPrev.stale) {
      hudPrev.stale = staleNow
      hud.comboWheel.classList.toggle('stale', staleNow)
    }
    const cb = now < comboBumpUntil && now >= comboLevelUntil
    if (cb !== hudPrev.comboBump) {
      hudPrev.comboBump = cb
      hud.comboWheel.classList.toggle('bump', cb)
    }
    const cl = now < comboLevelUntil
    if (cl !== hudPrev.comboLvl) {
      hudPrev.comboLvl = cl
      hud.comboWheel.classList.toggle('levelup', cl)
    }
  }
  if (hud.comboArc) {
    const arcOff = (301.59 * (1 - displayComboFill)).toFixed(2)
    if (arcOff !== hudPrev.arcOffset) {
      hudPrev.arcOffset = arcOff
      hud.comboArc.style.strokeDashoffset = arcOff
    }
  }
  if (hud.comboDecay) {
    const decayFrac =
      comboPoints > 0 ? clamp((comboUntil - now) / Math.max(0.01, comboWindow), 0, 1) : 0
    const decayOff = (245.04 * (1 - decayFrac)).toFixed(2)
    if (decayOff !== hudPrev.decayOffset) {
      hudPrev.decayOffset = decayOff
      hud.comboDecay.style.strokeDashoffset = decayOff
    }
    const dLow = comboPoints > 0 && decayFrac < 0.3
    if (dLow !== hudPrev.decayLow) {
      hudPrev.decayLow = dLow
      hud.comboDecay.classList.toggle('low', dLow)
    }
  }
  if (hud.kills && kills !== hudPrev.kills) {
    hudPrev.kills = kills
    hud.kills.textContent = kills + ' KILLS'
  }
  if (hud.hitmark) {
    const showHm = now < hitmarkUntil
    const hmS = showHm && !hitmarkKill,
      hmK = showHm && hitmarkKill,
      hmA = showHm && hitmarkAir
    if (hmS !== hudPrev.hmShow) {
      hudPrev.hmShow = hmS
      hud.hitmark.classList.toggle('show', hmS)
    }
    if (hmK !== hudPrev.hmKill) {
      hudPrev.hmKill = hmK
      hud.hitmark.classList.toggle('kill', hmK)
    }
    if (hmA !== hudPrev.hmAir) {
      hudPrev.hmAir = hmA
      hud.hitmark.classList.toggle('air', hmA)
    }
  }
  const barScale = Math.min(1, Math.max(0, now / chart.duration))
  if (Math.abs(barScale - hudPrev.barScale) > 1e-4) {
    hudPrev.barScale = barScale
    hud.bar.style.transform = 'scaleX(' + barScale + ')'
  }
  const timing = frameTiming ?? lastRhythm ?? playhead(now)
  const tier = grade(now, timing)
  const isSync = tier === 1,
    isPerf = tier === 2,
    isHurt = now < hurtUntil,
    isAirKill = now < airKillUntil
  if (isSync !== hudPrev.sync) {
    hudPrev.sync = isSync
    hud.game.classList.toggle('sync', isSync)
  }
  if (isPerf !== hudPrev.perfect) {
    hudPrev.perfect = isPerf
    hud.game.classList.toggle('perfect', isPerf)
  }
  if (isHurt !== hudPrev.hurt) {
    hudPrev.hurt = isHurt
    hud.game.classList.toggle('hurt', isHurt)
  }
  if (isAirKill !== hudPrev.airkill) {
    hudPrev.airkill = isAirKill
    hud.game.classList.toggle('airkill', isAirKill)
  }
  const ringVal = (10 + Math.min(0.5, Math.abs(timing.delta / timing.interval)) * 36).toFixed(2) + 'px'
  if (ringVal !== hudPrev.ring) {
    hudPrev.ring = ringVal
    hud.cross.style.setProperty('--ring', ringVal)
  }
  const rawMotionTag = motionLabel(now)
  const tagPriority = rawMotionTag.includes('AIR SLIDE') ? 2 : rawMotionTag ? 1 : 0
  const prevPriority = hudPrev.motionTag.includes('AIR SLIDE') ? 2 : hudPrev.motionTag ? 1 : 0
  if (
    rawMotionTag === hudPrev.motionTag ||
    now >= hudPrev.motionTagUntil ||
    tagPriority > prevPriority
  ) {
    if (rawMotionTag !== hudPrev.motionTag) {
      hudPrev.motionTag = rawMotionTag
      hudPrev.motionTagUntil = now + 0.16
    }
  }
  const speedText = Math.round(velocity.length()) + ' M/S' + hudPrev.motionTag
  if (speedText !== hudPrev.speed) {
    hudPrev.speed = speedText
    hud.speed.textContent = speedText
  }
  const skipHidden = !activeSkip(now)
  if (skipHidden !== hudPrev.skipHidden) {
    hudPrev.skipHidden = skipHidden
    hud.skipPrompt.hidden = skipHidden
  }
  const modeText = locked ? '' : 'CLICK OR PRESS L TO CAPTURE MOUSE'
  if (modeText !== hudPrev.mode) {
    hudPrev.mode = modeText
    hud.mode.textContent = modeText
  }
  const crossScale = 1 + 0.34 * kick
  if (Math.abs(crossScale - hudPrev.crossScale) > 1e-4) {
    hudPrev.crossScale = crossScale
    hud.cross.style.transform = 'translate(-50%,-50%) scale(' + crossScale + ')'
  }
  drawBeats(beatDisplay, chart, now - timingOffset(), tier, timing)
}
function animateEffects(t) {
  let liveShards = 0
  if (state === 'play') {
    for (let i = 0; i < SHARD_COUNT; i++) {
      const shard = shards[i]
      if (shard.born === undefined) continue
      const age = t - shard.born
      const life = shard.life || 0.36
      if (age < 0 || age >= life) {
        if (age >= life) shard.born = undefined
        continue
      }
      const s = 1 - age / life
      _shardTmp.position.set(
        shard.origin.x + shard.velocity.x * age,
        shard.origin.y + shard.velocity.y * age - age * age * 6.5,
        shard.origin.z + shard.velocity.z * age,
      )
      _shardTmp.rotation.set(age * 13, age * 10, shard.velocity.x)
      _shardTmp.scale.set(0.11 * s, 0.21 * s, 0.08 * s)
      _shardTmp.updateMatrix()
      shardInst.setMatrixAt(liveShards, _shardTmp.matrix)
      shardInst.setColorAt(liveShards, shard.color)
      liveShards++
    }
  }
  shardInst.count = liveShards
  shardInst.visible = liveShards > 0
  if (liveShards > 0) {
    shardInst.instanceMatrix.needsUpdate = true
    if (shardInst.instanceColor) shardInst.instanceColor.needsUpdate = true
  }
  for (let i = 0; i < killRings.length; i++) {
    const ring = killRings[i]
    const age = t - ring.born
    const life = 0.26
    const vis = state === 'play' && age >= 0 && age < life
    ring.visible = vis
    if (!vis) continue
    const frac = age / life
    const s = 0.2 + ring.maxScale * (1 - (1 - frac) ** 3)
    ring.scale.set(s, s, 1)
    ring.material.opacity = (1 - frac) ** 1.3
  }
  syncEnemyInstances()
}
const showTempo = phoneDisplay(arsenal[0].mesh)
mode('menu')
renderer.setAnimationLoop((ms) => {
  if (showFps) {
    if (!fpsAnchor) fpsAnchor = ms
    fpsFrames++
    const span = ms - fpsAnchor
    if (span >= 350) {
      hud.fps.textContent = Math.round((fpsFrames * 1000) / span) + ' FPS'
      fpsFrames = 0
      fpsAnchor = ms
    }
  }
  if (previewCrew(ms)) return
  const menu = state === 'menu',
    now = songTime(),
    t = menu ? ms * 0.001 : now
  const preview = pulseEditor()
  const chart = preview ? draft.chart : tracks[index]?.chart
  const timing = preview ?? (menu && music.paused ? null : chart ? playhead(now) : null)
  if (!preview) moveArena(Math.max(0, timing?.phase ?? 0), timing, chart?.visuals)
  if (!menu && selected === 0 && chart) showTempo(chart, timing?.phase ?? 0)
  if (state === 'play') update(t, timing)
  if (menu) {
    casting.pose(t, preview && sample.paused ? null : timing)
    if (previewWave && chart && !music.paused) {
      const pct = ((100 * now) / chart.duration).toFixed(2) + '%'
      if (pct !== hudPrev.played) {
        hudPrev.played = pct
        previewWave.style.setProperty('--played', pct)
      }
    }
    animateDebris()
  } else if (state === 'pause' || state === 'end') {
    const stageT = ms * 0.001
    casting.stage(stageT, overlayMood, stageT - overlaySince)
  }
  kick = menu ? 0 : Math.max(0, 1 - (t - lastShot) * 7)
  poseWeapon(t, menu, timing)
  animateWaves(t)
  animateEffects(t)
  animateWorldPopups(t)
  renderer.render(scene, camera)
})
