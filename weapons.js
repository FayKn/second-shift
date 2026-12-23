// Each instrument keeps its own recovery when the player switches.
const SLASH_RANGE = 5.5
const SLASH_TAN_YAW = Math.tan(Math.PI / 3)
const SLASH_TAN_PITCH = Math.tan(0.84)
const SLASH_PAD_YAW = 0.22
const SLASH_PAD_PITCH = 0.3
const SLASH_ROLL = 0.38
const SLASH_SWING_DURATION = 0.31
const arsenal = [
  {
    name: 'Echo',
    model: 'Pistol',
    role: 'Desk phone pistol',
    detail: 'Single precision shots',
    delay: 0.118,
    color: 0x13ffe0,
  },
  {
    name: 'Overdrive',
    model: 'Guitar',
    role: 'Keyboard guitar',
    detail: 'Slash a 5.5 m 3D arc',
    delay: 0.32,
    color: 0xffbc2b,
  },
  {
    name: 'Sub Bass',
    model: 'Sub',
    role: 'Printer cannon',
    detail: 'Blast a 5 m radius',
    delay: 0.78,
    color: 0xff3055,
  },
]
const weapon = group(camera)
const weaponHands = group(weapon)
const playerLegsGroup = group(scene)
playerLegsGroup.visible = false
const handCache = new Map()
const legsCache = new Map()
let activeHand = null
let activeLegs = null
let selected = 0
let nextSlashDir = 1
let activeSlashDir = 1
let flourishStart = -10
let flourishDuration = 1.08
let _legSlideBlend = 0
let _legAirBlend = 0
let _legLastTime = undefined
let _legPrevSliding = false
let _legSlideHoldUntil = -10
let _weaponSlideRoll = 0
let _weaponAirY = 0
let _weaponAirBank = 0
let _weaponLandDip = 0
let _weaponPrevAir = false
let _weaponLastTime = undefined
function activeCharacterId() {
  if (typeof casting !== 'undefined' && typeof casting.current === 'function') {
    return casting.current()
  }
  return 'pager'
}
function getWeaponHand(characterId, weaponModel) {
  if (typeof playerHands === 'undefined' || typeof playerHandMesh !== 'function') return null
  const id = playerHands[characterId]?.[weaponModel] ? characterId : 'pager'
  const key = id + ':' + weaponModel
  let hand = handCache.get(key)
  if (!hand) {
    hand = playerHandMesh(id, weaponModel)
    if (!hand) return null
    hand.visible = false
    weaponHands.add(hand)
    handCache.set(key, hand)
  }
  return hand
}
function getPlayerLegs(characterId) {
  if (typeof playerHands === 'undefined' || typeof playerLegsMesh !== 'function') return null
  const id = playerHands[characterId]?.Legs ? characterId : 'pager'
  let legs = legsCache.get(id)
  if (!legs) {
    legs = playerLegsMesh(id)
    if (!legs) return null
    legs.visible = false
    playerLegsGroup.add(legs)
    legsCache.set(id, legs)
  }
  return legs
}
function syncWeaponHands() {
  const gun = arsenal[selected]
  if (!gun) return null
  const next = getWeaponHand(activeCharacterId(), gun.model)
  if (next !== activeHand) {
    if (activeHand) activeHand.visible = false
    activeHand = next
  }
  if (activeHand) activeHand.visible = true
  return activeHand
}
function syncPlayerLegs() {
  const next = getPlayerLegs(activeCharacterId())
  if (next !== activeLegs) {
    if (activeLegs) activeLegs.visible = false
    activeLegs = next
  }
  if (activeLegs) activeLegs.visible = true
  return activeLegs
}
function warmWeaponHands() {
  const id = activeCharacterId()
  for (const gun of arsenal) getWeaponHand(id, gun.model)
  getPlayerLegs(id)
  syncWeaponHands()
  syncPlayerLegs()
}
function triggerFlourish(now = typeof songTime === 'function' ? songTime() : 0, auto = false) {
  flourishStart = now
  flourishDuration = auto ? 0.82 : 1.12
}
function cancelFlourish() {
  flourishStart = -10
}
function equip(id) {
  selected = id
  cancelFlourish()
  arsenal.forEach((gun, i) => {
    gun.mesh.visible = i === id
    gun.slot.setAttribute('aria-current', i === id)
    gun.slot.textContent = i === id ? i + 1 + '   ' + gun.name : String(i + 1)
  })
  arsenal[id].slot.append(recovery)
  syncWeaponHands()
}
const recovery = document.createElement('i')
recovery.id = 'recovery'
arsenal.forEach((gun) => {
  gun.slot = document.createElement('span')
  gun.slot.style.setProperty('--accent', '#' + gun.color.toString(16).padStart(6, '0'))
  $('#loadoutHud').append(gun.slot)
  gun.mesh = fromStudio(studio.models[gun.model])
  gun.fired = -10
  weapon.add(gun.mesh)
})
equip(0)
const receiver = arsenal[0].mesh.getObjectByName('Receiver')
const keysLeft = arsenal[1].mesh.getObjectByName('Keybank-1')
const keysRight = arsenal[1].mesh.getObjectByName('Keybank1')
const paper = arsenal[2].mesh.getObjectByName('Printout')

function obstruction(origin, ray, limit) {
  const pHeights = typeof pillarHeights !== 'undefined' ? pillarHeights : null
  for (let i = 0; i < pillars.length; i++) {
    const d = distanceToBody(origin, ray, pillars[i], 1, 2.57, pHeights ? pHeights[i] : ground(pillars[i]))
    if (d < limit) limit = d
  }
  const ox = origin.x,
    oy = origin.y,
    oz = origin.z,
    rx = ray.x,
    ry = ray.y,
    rz = ray.z
  for (let d = 0.075; d < limit; d += 0.15) {
    if (oy + ry * d >= groundAt(ox + rx * d, oz + rz * d)) continue
    // Keep floor blasts on the exposed side of the ramp so their own
    // line-of-sight checks don't start underground.
    let near = d > 0.15 ? d - 0.15 : 0,
      far = d
    for (let i = 0; i < 6; i++) {
      const mid = (near + far) * 0.5
      if (oy + ry * mid < groundAt(ox + rx * mid, oz + rz * mid)) far = mid
      else near = mid
    }
    return near
  }
  return limit
}
// Use the closest point on the body for range and elevation, including drones.
function inReach(n, origin, range, facing) {
  const pos = n.obj.position
  const to = pos.clone().sub(origin).setY(0)
  const horizontal = to.length()
  if (horizontal > range + n.type.r) return false
  to.setLength(Math.max(0, horizontal - n.type.r))
  to.y = clamp(origin.y, n.bottom, n.bottom + n.type.h) - origin.y
  const distance = to.length()
  if (distance > range) return false
  if (distance < 0.001) return true
  const dir = to.normalize()
  if (facing && dir.dot(facing) < 0.5) return false
  if (obstruction(origin, dir, distance) >= distance) return true
  if (facing) return false
  // An exposed torso can catch a blast even when a ramp hides the feet.
  const torso = pos
    .clone()
    .setY(n.bottom + n.type.h / 2)
    .sub(origin)
  const reach = torso.length()
  return reach <= range && obstruction(origin, torso.normalize(), reach) >= reach
}
// 3D aimed slash volume aligned to camera yaw and pitch with a forgiving
// vertical sweep for airborne combat and strict pillar/terrain occlusion.
function slashAxes(orientation) {
  return {
    aim: new V(0, 0, -1).applyQuaternion(orientation),
    right: new V(1, 0, 0).applyQuaternion(orientation),
    up: new V(0, 1, 0).applyQuaternion(orientation),
  }
}
function inSlash(n, origin, orientation, range = SLASH_RANGE, axes = slashAxes(orientation)) {
  const pos = n.obj.position
  const dx = pos.x - origin.x,
    dz = pos.z - origin.z
  const horiz = Math.hypot(dx, dz)
  const { r, h } = n.type
  const bottom = n.bottom,
    top = bottom + h
  const nearY = clamp(origin.y, bottom, top)
  if (Math.hypot(Math.max(0, horiz - r), nearY - origin.y) > range) return false
  const { aim, right, up } = axes
  // A skim along an exposed shoulder must connect even when the centre
  // of the cylinder is obscured by cover.
  const direct = distanceToBody(origin, aim, pos, r, h, bottom)
  if (direct <= range && obstruction(origin, aim, direct) >= direct) return true
  const pad = Math.min(0.06, h * 0.15)
  const aimDist = clamp((dx * aim.x + dz * aim.z) / Math.max(0.001, 1 - aim.y * aim.y), 0, range)
  const ys = [
    nearY,
    clamp(origin.y + aim.y * aimDist, bottom + pad, top - pad),
    bottom + h * 0.55,
    top - pad,
    bottom + pad,
  ]
  const dir = new V()
  function column(x, z) {
    for (const y of ys) {
      dir.set(x, y - origin.y, z)
      const dist = dir.length()
      if (dist > range) continue
      if (dist < 0.001) return true
      const depth = dir.dot(aim)
      if (depth <= 0) continue
      const lat = dir.dot(right) / (depth * SLASH_TAN_YAW + SLASH_PAD_YAW)
      const vert = dir.dot(up) / (depth * SLASH_TAN_PITCH + SLASH_PAD_PITCH)
      if (lat * lat + vert * vert <= 1 && obstruction(origin, dir.divideScalar(dist), dist) >= dist)
        return true
    }
    return false
  }
  if (horiz <= r) {
    // At the apex of a pass the centre can already be behind the player,
    // with the forward rim still inside the slash.
    const ahead = r / Math.max(0.001, Math.hypot(aim.x, aim.z))
    return column(0, 0) || column(dx, dz) || column(dx + aim.x * ahead, dz + aim.z * ahead)
  }
  const k = r / horiz
  return (
    column(dx * (1 - k), dz * (1 - k)) ||
    column(dx + dz * k * 0.88, dz - dx * k * 0.88) ||
    column(dx - dz * k * 0.88, dz + dx * k * 0.88)
  )
}

function makeSlashGeo(start, end, innerAt, outerAt, depthAt, segments, withColors = false) {
  const positions = []
  const colors = []
  const indices = []
  for (let i = 0; i <= segments; i++) {
    const u = i / segments
    const a = start + (end - start) * u
    const c = Math.cos(a),
      s = Math.sin(a)
    const rIn = innerAt(u),
      rOut = outerAt(u)
    const zIn = depthAt(u, 0),
      zOut = depthAt(u, 1)
    positions.push(rIn * c, rIn * s, zIn, rOut * c, rOut * s, zOut)
    if (withColors) {
      const lead = Math.pow(u, 0.7)
      colors.push(
        0.55 + 0.45 * lead,
        0.35 + 0.55 * lead,
        0.15 + 0.55 * lead,
        0.95 + 0.05 * lead,
        0.85 + 0.15 * lead,
        0.65 + 0.35 * lead,
      )
    }
    if (i < segments) {
      const k = i * 2
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  if (withColors) geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  return geo
}

const soundWaves = []
const circleGeo = new T.RingGeometry(0.947, 1, 64)
const slashBaseQuat = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, Math.PI / 2))
const SLASH_WAKE_START = -0.48
const SLASH_WAKE_END = 0.52
const SLASH_EDGE_START = -0.3
const slashOuter = (u) => 0.96 + 0.04 * Math.sin(Math.PI * Math.pow(u, 0.65))
// Bow the ribbon along the third axis so it reads as a crescent even when
// viewed edge-on. The bright leading strip uses the same curve as the wake.
const arcLift = (u) => 0.125 * Math.sin(u * Math.PI) - 0.04
const edgeTime = (u) =>
  (SLASH_EDGE_START + (SLASH_WAKE_END - SLASH_EDGE_START) * u - SLASH_WAKE_START) /
  (SLASH_WAKE_END - SLASH_WAKE_START)
const slashWakeGeo = makeSlashGeo(
  SLASH_WAKE_START,
  SLASH_WAKE_END,
  (u) => slashOuter(u) - 0.42 * Math.sin(Math.PI * Math.pow(u, 0.72)),
  slashOuter,
  (u, outer) => arcLift(u) - (outer ? 0 : 0.095 * Math.sin(Math.PI * u)),
  40,
  true,
)
const slashEdgeGeo = makeSlashGeo(
  SLASH_EDGE_START,
  SLASH_WAKE_END,
  (u) => slashOuter(edgeTime(u)) + 0.008 - 0.065 * Math.sin(Math.PI * Math.pow(u, 0.65)),
  (u) => slashOuter(edgeTime(u)) + 0.008,
  (u, outer) => arcLift(edgeTime(u)) + (outer ? 0.014 : -0.008) * Math.sin(Math.PI * u),
  36,
)

const _waveRingPool = [],
  _slashPool = []
const _slashAim = new V(),
  _slashRight = new V(),
  _slashUp = new V(),
  _slashAxisZ = new V(0, 0, 1),
  _slashAxisX = new V(1, 0, 0),
  _slashQuatTmp = new T.Quaternion(),
  _shotRay = new V(),
  _shotQuat = new T.Quaternion(),
  _shotPoint = new V(),
  _shotMuzzle = new V(),
  _shotRot = new T.Quaternion()

function emitWave(position, orientation, color, scale, now, duration) {
  let ring = _waveRingPool.pop()
  if (ring) {
    ring.material.color.set(color)
    ring.material.opacity = 1
    ring.position.copy(position)
    ring.scale.set(0.01, 0.01, 1)
    ring.quaternion.copy(orientation)
    scene.add(ring)
  } else {
    const material = new T.MeshBasicMaterial({
      color,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
    })
    ring = mesh(scene, circleGeo, material, ...position, 0.01, 0.01, 1)
    ring.quaternion.copy(orientation)
  }
  soundWaves.push({ ring, scale, now, duration })
}

function updateSlashVisual(entry, fraction) {
  const ease = 1 - (1 - fraction) ** 3
  const sweepEase = 1 - (1 - Math.min(1, fraction * 1.45)) ** 3
  const radial = entry.scale * (0.42 + 0.58 * ease)
  entry.sweep.scale.set(radial, entry.dir * radial, radial)
  entry.sweep.rotation.z = entry.dir * (-1.02 + 1.64 * sweepEase)
  entry.wake.material.opacity = (0.72 + entry.tier * 0.09) * (1 - fraction) ** 1.4
  entry.edge.material.opacity = (0.95 + entry.tier * 0.025) * (1 - fraction) ** 1.1
}

function emitSlash(origin, orientation, color, range, now, dir, tier) {
  _slashAim.set(0, 0, -1).applyQuaternion(orientation)
  _slashRight.set(1, 0, 0).applyQuaternion(orientation)
  _slashUp.set(0, 1, 0).applyQuaternion(orientation)
  const ox = _slashAim.x * 0.24 - _slashUp.x * 0.15 + _slashRight.x * 0.04 * dir
  const oy = _slashAim.y * 0.24 - _slashUp.y * 0.15 + _slashRight.y * 0.04 * dir
  const oz = _slashAim.z * 0.24 - _slashUp.z * 0.15 + _slashRight.z * 0.04 * dir
  const roll = dir * SLASH_ROLL
  _slashQuatTmp.setFromAxisAngle(_slashAxisZ, roll)
  const wakeColor = [color, 0xffca3a, 0xff5e4d][tier] ?? color
  const edgeColor = [0xfff3c4, 0xfffbe6, 0xffffff][tier] ?? 0xfff3c4
  let entry = _slashPool.pop()
  if (entry) {
    entry.ring.position.set(origin.x + ox, origin.y + oy, origin.z + oz)
    entry.ring.quaternion.copy(orientation).multiply(_slashQuatTmp).multiply(slashBaseQuat)
    entry.wake.material.color.set(wakeColor)
    entry.edge.material.color.set(edgeColor)
    entry.offset.set(ox, oy, oz)
    entry.dir = dir
    entry.roll = roll
    entry.tier = tier
    entry.scale = range * ([0.88, 0.94, 1][tier] ?? 0.88)
    entry.now = now
    entry.duration = [0.21, 0.23, 0.25][tier] ?? 0.21
    scene.add(entry.ring)
  } else {
    const ring = group(scene, origin.x + ox, origin.y + oy, origin.z + oz)
    ring.quaternion.copy(orientation).multiply(_slashQuatTmp).multiply(slashBaseQuat)
    const sweep = group(ring)
    const wakeMat = new T.MeshBasicMaterial({
      color: wakeColor,
      vertexColors: true,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const edgeMat = new T.MeshBasicMaterial({
      color: edgeColor,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      fog: false,
    })
    const wake = new T.Mesh(slashWakeGeo, wakeMat)
    const edge = new T.Mesh(slashEdgeGeo, edgeMat)
    sweep.add(wake, edge)
    entry = {
      ring,
      sweep,
      wake,
      edge,
      offset: new V(ox, oy, oz),
      slash: true,
      dir,
      roll,
      tier,
      scale: range * ([0.88, 0.94, 1][tier] ?? 0.88),
      now,
      duration: [0.21, 0.23, 0.25][tier] ?? 0.21,
    }
  }
  updateSlashVisual(entry, 0)
  soundWaves.push(entry)
  return entry
}

const AIR_SCORE_BOOST = 3
const SWITCH_BONUS = 1.25
const STALE_STREAK = 4
const COMBO_THRESHOLDS = [300, 800, 1500]
const COMBO_MULTS = [1, 1.5, 2, 3]
const popups = []
let combo = 0,
  maxCombo = 0,
  comboPoints = 0,
  maxComboMult = 1,
  comboUntil = 0,
  comboWindow = 3.5,
  comboScore = 0,
  lastHitWeapon = -1,
  weaponStreak = 0,
  lastHitWasSwitch = false,
  weaponStale = false

function comboTier(pts = comboPoints) {
  if (pts >= COMBO_THRESHOLDS[2]) return 3
  if (pts >= COMBO_THRESHOLDS[1]) return 2
  if (pts >= COMBO_THRESHOLDS[0]) return 1
  return 0
}
function comboMultiplier(pts = comboPoints) {
  return COMBO_MULTS[comboTier(pts)]
}
function comboProgress(pts = comboPoints) {
  const t = comboTier(pts)
  if (t >= 3) return 1
  const lo = t === 0 ? 0 : COMBO_THRESHOLDS[t - 1]
  const hi = COMBO_THRESHOLDS[t]
  return clamp((pts - lo) / (hi - lo), 0, 1)
}
function resetCombo() {
  combo = maxCombo = comboPoints = comboUntil = comboScore = weaponStreak = 0
  maxComboMult = 1
  lastHitWeapon = -1
  lastHitWasSwitch = weaponStale = false
}
function dropCombo() {
  combo = comboPoints = comboUntil = weaponStreak = 0
  lastHitWeapon = -1
  lastHitWasSwitch = weaponStale = false
}
function updateCombo(now) {
  if ((combo > 0 || comboPoints > 0) && now > comboUntil) dropCombo()
}
function clearPopups() {
  if (typeof onClearPopups === 'function') onClearPopups()
  popups.length = 0
}
function spawnPopup(entry) {
  const spread = (Math.random() - 0.5) * 0.75
  const popup = {
    ...entry,
    vx: spread,
    vy: entry.killed ? 1.75 : 1.05,
    tilt: -0.14 + (Math.random() - 0.5) * 0.08,
    duration: entry.killed ? (entry.airborne ? 1.25 : 1.12) : 0.62,
  }
  popups.push(popup)
  if (typeof onSpawnPopup === 'function') onSpawnPopup(popup)
  if (popups.length > 36) {
    const old = popups.shift()
    if (typeof onRemovePopup === 'function') onRemovePopup(old)
  }
}

function animateWaves(now) {
  if (now === Infinity) {
    nextSlashDir = 1
    activeSlashDir = 1
    clearPopups()
  }
  for (let i = soundWaves.length - 1; i >= 0; i--) {
    const entry = soundWaves[i]
    const { ring, scale, now: start, duration } = entry
    const fraction = (now - start) / duration
    if (fraction >= 1 || fraction < 0) {
      ring.removeFromParent()
      if (entry.slash) _slashPool.push(entry)
      else _waveRingPool.push(ring)
      soundWaves.splice(i, 1)
      continue
    }
    if (entry.slash) {
      // Carry translation through a fast glide. Keep the attack's original
      // direction even if the player has already turned to the next target.
      ring.position.copy(camera.position).add(entry.offset)
      updateSlashVisual(entry, fraction)
      continue
    }
    const size = scale * (1 - (1 - fraction) ** 3)
    ring.scale.set(size, size, 1)
    ring.material.opacity = 1 - fraction
  }
}
function weaponCadence(gun, id, now) {
  const instant = typeof hasModifier === 'function' && hasModifier('instantReload')
  if (instant) {
    return { baseDelay: 0.045, minGap: 0.045, instant: true }
  }
  if (typeof playhead !== 'function') {
    return { baseDelay: gun.delay, minGap: 0.118, instant: false }
  }
  const { interval } = playhead(now)
  const beat = clamp(interval || 0.33, 0.16, 1.2)
  const minGap = clamp(beat * 0.36, 0.065, 0.118)
  let baseDelay = gun.delay
  if (id === 0) baseDelay = clamp(beat * 0.38, 0.068, 0.135)
  else if (id === 1) baseDelay = clamp(beat * 1.05, 0.19, 0.38)
  else if (id === 2) baseDelay = clamp(beat * 2.15, 0.36, 0.88)
  return { baseDelay, minGap, instant: false, beat }
}
function shoot(auto = false) {
  const now = songTime(),
    gun = arsenal[selected]
  const cadence = weaponCadence(gun, selected, now)
  const minGap = cadence.instant ? (auto ? 0.062 : 0.03) : cadence.minGap
  const reqRecovery = cadence.instant ? minGap : (gun.recovery ?? cadence.baseDelay)
  if (now - lastShot < minGap || now - gun.fired < reqRecovery) return
  cancelFlourish()
  lastShot = gun.fired = now
  kick = 1
  const ray = camera.getWorldDirection(_shotRay),
    origin = camera.position
  const tier = grade(now),
    hits = []
  replayAttack(now, selected)
  if (selected === 1) {
    const aimQuat = camera.getWorldQuaternion(_shotQuat)
    activeSlashDir = nextSlashDir
    nextSlashDir = -nextSlashDir
    const axes = slashAxes(aimQuat)
    for (const n of actors) if (inSlash(n, origin, aimQuat, SLASH_RANGE, axes)) hits.push([n, 2])
    // A clean hit on the beat leaves enough time to strike the next one.
    if (cadence.instant) {
      gun.recovery = minGap
    } else {
      const minBeatGap = typeof playhead === 'function' ? 0.105 : 0.15
      gun.recovery = tier
        ? Math.min(cadence.baseDelay, Math.max(minBeatGap, beatReady(now, tier, true) - now))
        : cadence.baseDelay
    }
    emitSlash(origin, aimQuat, gun.color, SLASH_RANGE, now, activeSlashDir, tier)
  } else {
    let range = obstruction(origin, ray, radius * 2)
    let target
    for (const n of actors) {
      const d = distanceToBody(origin, ray, n.obj.position, n.type.r, n.type.h, n.bottom)
      if (d < range) {
        range = d
        target = n
      }
    }
    const point = _shotPoint.copy(origin).addScaledVector(ray, Math.max(0, range - 0.04))
    if (selected === 0) {
      if (target) hits.push([target, 1])
      gun.recovery = cadence.instant ? minGap : cadence.baseDelay
      const muzzle = weapon.localToWorld(_shotMuzzle.set(0, 0, -0.25))
      emitWave(muzzle, camera.quaternion, gun.color, 0.215, now, 0.12)
    } else {
      point.y = Math.max(point.y, ground(point) + 0.12)
      for (const n of actors) {
        if (n === target) hits.push([n, 2])
        else if (inReach(n, point, 5)) hits.push([n, 1])
      }
      gun.recovery = cadence.instant
        ? minGap
        : tier
          ? cadence.baseDelay * (tier === 2 ? 0.86 : 0.93)
          : cadence.baseDelay
      for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
        _slashQuatTmp.setFromAxisAngle(_slashAxisX, angle)
        _shotRot.copy(camera.quaternion).multiply(_slashQuatTmp)
        emitWave(point, _shotRot, gun.color, 5, now, 0.38)
      }
    }
  }
  if (!hits.length) return
  updateCombo(now)
  const prevTier = comboTier(comboPoints)
  const switched = combo > 0 && lastHitWeapon !== -1 && lastHitWeapon !== selected
  if (switched) {
    weaponStreak = 1
    weaponStale = false
    lastHitWasSwitch = true
    combo++
  } else if (combo > 0 && lastHitWeapon === selected) {
    weaponStreak++
    lastHitWasSwitch = false
    weaponStale = weaponStreak >= STALE_STREAK
    if (!weaponStale) combo++
  } else {
    weaponStreak = 1
    weaponStale = false
    lastHitWasSwitch = false
    combo = 1
  }
  lastHitWeapon = selected
  if (combo > maxCombo) maxCombo = combo

  const airborne = !grounded
  const airSliding = airborne && now < slideUntil
  const airMult = airborne ? AIR_SCORE_BOOST : 1
  const activeComboMult = comboMultiplier(comboPoints)
  const switchMult = lastHitWasSwitch ? SWITCH_BONUS : 1
  const styleMult = activeComboMult * switchMult
  const hitBase = [100, 200, 350][tier]

  let totalPoints = 0,
    totalSpeed = 0,
    totalAir = 0,
    totalCombo = 0,
    bestWheelGain = 0,
    killCount = 0
  for (const [target, power] of hits) {
    const dmg = power * (tier + 1)
    target.hp -= dmg
    target.hitAt = now
    const killed = target.hp <= 0
    const killBase = killed ? 150 : 0
    const speed = killed ? Math.max(0, Math.round(200 * (1 - (now - target.born) / 3))) : 0
    const rawTarget = hitBase + killBase + speed
    const styledTarget = Math.round(rawTarget * styleMult)
    const slideBonus = airSliding ? (50 + 25 * airChain) * (tier + 1) : 0
    const targetPoints = styledTarget * airMult + slideBonus
    const targetAir = targetPoints - styledTarget
    const targetCombo = styledTarget - rawTarget

    target.earned = (target.earned || 0) + targetPoints
    totalPoints += targetPoints
    totalSpeed += speed
    totalAir += targetAir
    totalCombo += targetCombo
    if (rawTarget > bestWheelGain) bestWheelGain = rawTarget

    const headY = target.bottom + target.type.h + (target.name === 'Drone' ? 0.62 : 0.72)
    spawnPopup({
      pos: new V(target.obj.position.x, headY, target.obj.position.z),
      score: targetPoints,
      points: targetPoints,
      dmg,
      killed,
      tier,
      airborne,
      airMult,
      switched: lastHitWasSwitch,
      stale: weaponStale,
      comboMult: activeComboMult,
      color: target.type.color || '#ff3150',
      born: now,
    })

    if (killed) {
      kills++
      killCount++
      shatter(target, now, airborne)
      remove(target)
    }
  }
  const wheelMult = lastHitWasSwitch ? SWITCH_BONUS : weaponStale ? 0.5 : 1
  comboPoints += Math.round(bestWheelGain * wheelMult)
  const nextTier = comboTier(comboPoints)
  const nextMult = COMBO_MULTS[nextTier]
  const tieredUp = nextTier > prevTier
  if (tieredUp && nextTier === 3) triggerFlourish(now, true)
  if (nextMult > maxComboMult) maxComboMult = nextMult
  comboWindow = Math.max(2.6, 3.6 - nextTier * 0.25) + (killCount > 0 ? 0.35 : 0)
  comboUntil = now + comboWindow

  if (tier) beatHits++
  points += totalPoints
  speedScore += totalSpeed
  airScore += totalAir
  comboScore += totalCombo
  if (typeof onCombatHit === 'function') {
    onCombatHit({
      now,
      tier,
      hits: hits.length,
      kills: killCount,
      points: totalPoints,
      airborne,
      switched: lastHitWasSwitch,
      stale: weaponStale,
      combo,
      comboTier: nextTier,
      comboMult: nextMult,
      tieredUp,
      styleMult,
    })
  }
  let msg = ['HIT', 'CLOSE  ×2 DMG', 'PERFECT  ×3 DMG'][tier]
  if (airborne) msg += '   /   AIR ×3'
  if (lastHitWasSwitch) msg += '   /   SWITCH ×1.25'
  if (tieredUp) msg += '   /   COMBO ' + nextMult + '×'
  feedback(msg)
}
let _lastRecoveryScale = -1
function smoothStep(x) {
  return x * x * (3 - 2 * x)
}
function posePlayerLegs(t, timing = null) {
  const playing = state === 'play'
  const legs = playing ? syncPlayerLegs() : null
  if (!legs || typeof player === 'undefined') {
    playerLegsGroup.visible = false
    _legLastTime = undefined
    _legPrevSliding = false
    _legSlideHoldUntil = -10
    _legSlideBlend = 0
    return
  }
  const dt = _legLastTime === undefined ? 0.016 : clamp(t - _legLastTime, 0, 0.08)
  _legLastTime = t
  const sliding = t < slideUntil
  const airNow = typeof grounded !== 'undefined' && !grounded

  const airJumpTime = typeof lastAirJump === 'number' ? lastAirJump : -10
  const airJumpAge = t - airJumpTime
  const slideStartedNum = typeof slideStarted === 'number' ? slideStarted : -1
  const airJumpActive =
    airJumpAge >= 0 && airJumpAge < 0.28 && !(sliding && slideStartedNum > airJumpTime)
  const airJumpEnv = airJumpActive
    ? smoothStep(clamp(airJumpAge / 0.065, 0, 1)) *
      (1 - smoothStep(clamp((airJumpAge - 0.18) / 0.1, 0, 1)))
    : 0

  // If a slide gets jump-cancelled right after starting, only carry a smooth follow-through
  // when the leg has already entered frame; skip micro-blips (< 65ms ground slide-dash-jumps)
  // so quick slide-jump-dashes never flash a leg in the corner.
  if (_legPrevSliding && !sliding && airNow && _legSlideBlend > 0.28) {
    const holdSpan = airJumpActive ? 0.06 : 0.16
    _legSlideHoldUntil = Math.max(_legSlideHoldUntil, t + holdSpan)
  }
  _legPrevSliding = sliding

  const slideAge = slideStartedNum >= 0 ? Math.max(0, t - slideStartedNum) : 1
  const legWantSlide =
    (sliding && (airNow || slideAge >= 0.065 || _legSlideBlend > 0.18)) || t < _legSlideHoldUntil

  // Smooth asymmetric damping: crisp rise once committed, silky ease-out so it never snaps.
  const rate = legWantSlide ? 11.5 : airJumpActive ? 9.5 : 7.5
  _legSlideBlend += ((legWantSlide ? 1 : 0) - _legSlideBlend) * (1 - Math.exp(-dt * rate))
  if (!legWantSlide && _legSlideBlend < 0.004) _legSlideBlend = 0
  _legAirBlend += ((airNow ? 1 : 0) - _legAirBlend) * (1 - Math.exp(-dt * 10))

  const pitchNow = typeof pitch === 'number' ? pitch : 0
  const showLegs = _legSlideBlend > 0.005 || pitchNow < -0.22
  playerLegsGroup.visible = showLegs
  if (!showLegs) return

  const footY = typeof height === 'number' ? height : ground(player)
  const yawNow = typeof yaw === 'number' ? yaw : 0
  const rollNow = typeof cameraRoll === 'number' ? cameraRoll : 0
  playerLegsGroup.position.set(player.x, footY, player.z)
  playerLegsGroup.rotation.set(0, yawNow, 0)

  const speedNow = typeof velocity !== 'undefined' ? velocity.length() : 0
  const strideNow = typeof walk === 'number' ? walk : 0
  const beatPulse = timing ? (1 - (((timing.phase % 1) + 1) % 1)) ** 3 : 0
  legs.pose({
    slide: _legSlideBlend,
    stride: strideNow,
    strideAmp: clamp(speedNow / 7.6, 0, 1.15),
    air: _legAirBlend,
    roll: rollNow,
    beat: beatPulse,
    speed: speedNow,
    time: t,
    airJump: airJumpEnv,
  })
}
function poseWeapon(t, menu, timing = null) {
  const hidden = menu || state !== 'play'
  weapon.visible = !hidden
  posePlayerLegs(t, timing)
  if (hidden) {
    _weaponLastTime = undefined
    _weaponSlideRoll = 0
    _weaponAirY = 0
    _weaponAirBank = 0
    _weaponLandDip = 0
    _weaponPrevAir = false
    return
  }
  const gun = arsenal[selected],
    guitar = selected === 1,
    sub = selected === 2
  const hand = syncWeaponHands()
  const beatPulse = timing ? (1 - (((timing.phase % 1) + 1) % 1)) ** 3 : 0
  // Spring-loaded handset, split key presses and the printer feed are cosmetic.
  const elapsed = t - gun.fired
  const recSpan = Math.max(0.03, gun.recovery ?? gun.delay)
  const instant = typeof hasModifier === 'function' && hasModifier('instantReload')
  const fElapsed = t - flourishStart
  const fPhase = fElapsed >= 0 && fElapsed < flourishDuration ? fElapsed / flourishDuration : -1
  const flourishEnv = fPhase >= 0 ? Math.sin(Math.PI * fPhase) : 0
  if (guitar) {
    const press = Math.sin(Math.PI * clamp(elapsed / Math.min(0.24, recSpan), 0, 1))
    const rippleL = fPhase >= 0 ? 0.011 * Math.max(0, Math.sin(fPhase * Math.PI * 6)) * flourishEnv : 0
    const rippleR = fPhase >= 0 ? 0.011 * Math.max(0, -Math.sin(fPhase * Math.PI * 6)) * flourishEnv : 0
    keysLeft.position.z = 0.049 - (activeSlashDir > 0 ? 0.012 : 0.003) * press - rippleL
    keysRight.position.z = 0.049 - (activeSlashDir < 0 ? 0.012 : 0.003) * press - rippleR
  } else if (sub) {
    const progress = instant ? 1 : clamp(elapsed / recSpan, 0, 1)
    const fFeed = fPhase >= 0 ? 0.35 * Math.sin(fPhase * Math.PI * 3) * flourishEnv : 0
    paper.scale.y = clamp(0.18 + 0.82 * smoothStep(progress) + fFeed, 0.15, 1.25)
    paper.rotation.x =
      -0.3 +
      0.24 * Math.sin(progress * Math.PI * 4) * (1 - progress) +
      (fPhase >= 0 ? 0.28 * Math.sin(fPhase * Math.PI * 6) * flourishEnv : 0)
  } else {
    const lift = Math.sin(Math.PI * clamp(elapsed / Math.min(0.15, recSpan), 0, 1))
    if (fPhase >= 0) {
      // Mid-air handset flip during Echo flourish!
      const hop = Math.sin(Math.PI * fPhase)
      const spin = smoothStep(clamp((fPhase - 0.08) / 0.84, 0, 1))
      receiver.position.y = 0.024 + 0.088 * hop
      receiver.rotation.x = -Math.PI * 2 * spin
    } else {
      receiver.position.y = 0.024 + 0.016 * lift
      receiver.rotation.x = -0.13 * lift
    }
  }
  const recVal = instant ? 1 : clamp(elapsed / recSpan, 0, 1)
  if (recVal !== _lastRecoveryScale) {
    _lastRecoveryScale = recVal
    recovery.style.transform = 'scaleX(' + recVal + ')'
  }
  const slidingNow = state === 'play' && t < slideUntil
  const targetRoll = slidingNow ? 0.42 : 0
  const airNow = typeof grounded !== 'undefined' && !grounded
  const vVert = typeof vertical === 'number' ? vertical : 0
  const targetAirY = airNow ? clamp(-vVert * 0.0022, -0.024, 0.017) : 0
  const yawNow = typeof yaw === 'number' ? yaw : 0
  const rightX = typeof side !== 'undefined' ? side.x : Math.cos(yawNow)
  const rightZ = typeof side !== 'undefined' ? side.z : -Math.sin(yawNow)
  const latSpeed = typeof velocity !== 'undefined' ? velocity.x * rightX + velocity.z * rightZ : 0
  const velBank = clamp(latSpeed / 22, -1, 1)
  const rollBank = typeof cameraRoll === 'number' ? clamp(-cameraRoll / 0.065, -1, 1) : 0
  const targetAirBank = airNow
    ? slidingNow
      ? clamp(rollBank * 0.85 + velBank * 0.35, -1, 1)
      : velBank
    : 0

  const wDt = _weaponLastTime === undefined ? 0 : t - _weaponLastTime
  _weaponLastTime = t
  if (wDt <= 0 || wDt > 0.25) {
    _weaponSlideRoll = targetRoll
    _weaponAirY = targetAirY
    _weaponAirBank = targetAirBank
    _weaponLandDip = 0
  } else {
    if (_weaponPrevAir && !airNow) _weaponLandDip = Math.min(_weaponLandDip, -0.011)
    const rollRate = targetRoll > _weaponSlideRoll ? 12 : 8.5
    _weaponSlideRoll += (targetRoll - _weaponSlideRoll) * (1 - Math.exp(-wDt * rollRate))
    _weaponAirY += (targetAirY - _weaponAirY) * (1 - Math.exp(-wDt * (airNow ? 9 : 13)))
    _weaponAirBank += (targetAirBank - _weaponAirBank) * (1 - Math.exp(-wDt * (airNow ? 8 : 11)))
    _weaponLandDip *= Math.exp(-wDt * 14)
    if (Math.abs(_weaponAirY) < 1e-4 && targetAirY === 0) _weaponAirY = 0
    if (Math.abs(_weaponAirBank) < 1e-4 && targetAirBank === 0) _weaponAirBank = 0
    if (Math.abs(_weaponLandDip) < 1e-4) _weaponLandDip = 0
  }
  _weaponPrevAir = airNow
  const roll = _weaponSlideRoll
  const driftScale = 1 - 0.55 * flourishEnv
  const airY = (_weaponAirY + _weaponLandDip) * driftScale
  const airBank = _weaponAirBank * driftScale
  if (guitar) {
    const duration = Math.min(SLASH_SWING_DURATION, (gun.recovery ?? gun.delay) + 0.04)
    const u = elapsed >= 0 && elapsed < duration ? elapsed / duration : 1
    let wind = 0,
      strike = 0
    if (u < 1) {
      if (u < 0.09) {
        wind = smoothStep(u / 0.09)
      } else if (u < 0.44) {
        const k = (u - 0.09) / 0.35
        const snap = 1 - (1 - k) ** 3
        wind = 1 - snap
        strike = snap
      } else {
        strike = 1 - smoothStep((u - 0.44) / 0.56)
      }
    }
    const slashAtten = u < 1 ? 0.35 : 1
    const gx = Math.min(0.38, 0.2 * camera.aspect)
    let px = gx - 0.016 * airBank * slashAtten,
      py = -0.44 + 0.004 * Math.sin(t * 3.8) + airY * 1.15 * slashAtten,
      pz = -0.57
    let rx = -0.32 + airY * 1.9 * slashAtten,
      ry = -0.36 + 0.032 * airBank * slashAtten,
      rz = -0.22 - roll * 0.85 - 0.085 * airBank * slashAtten + 0.015 * Math.sin(t * 2.2)
    if (u < 1) {
      if (activeSlashDir > 0) {
        // Forehand diagonal smash: high-right to low-left.
        px += wind * 0.07 - strike * 0.52
        py += wind * 0.1 - strike * 0.09 + Math.sin(Math.PI * strike) * 0.05
        pz += -wind * 0.02 - strike * 0.1
        rx += wind * 0.2 - strike * 0.72
        ry += -wind * 0.16 + strike * 0.82
        rz += -wind * 0.22 + strike * 1.46
      } else {
        // Backhand diagonal slash: high-left to low-right.
        px += -wind * 0.46 + strike * 0.11
        py += wind * 0.11 - strike * 0.09 + Math.sin(Math.PI * strike) * 0.06
        pz += -wind * 0.05 - strike * 0.08
        rx += -wind * 0.3 - strike * 0.56
        ry += wind * 0.86 - strike * 0.38
        rz += wind * 1.16 - strike * 0.7
      }
    } else if (fPhase >= 0) {
      // Rock-star guitar flourish: bring body across center-right, tilt fretboard, and strum!
      const sway = Math.sin(fPhase * Math.PI * 2)
      px += -0.14 * flourishEnv
      py += 0.06 * flourishEnv + 0.025 * Math.sin(fPhase * Math.PI * 4) * flourishEnv
      pz += -0.05 * flourishEnv
      rx += 0.18 * flourishEnv
      ry += 0.42 * flourishEnv + 0.16 * sway * flourishEnv
      rz += 0.48 * flourishEnv + 0.14 * sway * flourishEnv
    }
    weapon.scale.setScalar(0.57)
    weapon.position.set(px, py, pz)
    weapon.rotation.set(rx, ry, rz)
    if (hand) {
      hand.pose({
        trigger: strike,
        recoil: activeSlashDir * (strike - wind * 0.4),
        beat: beatPulse,
        guitar: true,
        flourish: flourishEnv,
        flourishPhase: fPhase >= 0 ? fPhase : 0,
        airY: airY * slashAtten,
        airBank: airBank * slashAtten,
      })
    }
    return
  }
  const recoil = clamp(1 - elapsed / (sub ? 0.29 : 0.15), 0, 1)
  const triggerPull =
    elapsed >= 0 && elapsed < 0.14 ? Math.sin(Math.PI * clamp(elapsed / 0.14, 0, 1)) : 0
  const x = Math.min(0.24, 0.125 * camera.aspect)
  let px = x - 0.014 * airBank,
    py = (sub ? -0.225 : -0.166) + 0.003 * Math.sin(t * 4) + 0.02 * recoil + airY,
    pz = -0.405 + 0.04 * recoil
  let rx = 0.14 + recoil * 0.24 + airY * 2.1,
    ry = 0.24 + 0.028 * airBank,
    rz = -0.12 - roll - 0.09 * airBank
  if (fPhase >= 0) {
    const wave = Math.sin(fPhase * Math.PI * 2)
    if (sub) {
      // Heavy printer bass cannon bounce & side-driver showcase
      px += -0.04 * flourishEnv
      py += 0.035 * flourishEnv + 0.018 * Math.abs(Math.sin(fPhase * Math.PI * 3)) * flourishEnv
      pz += -0.025 * flourishEnv
      rx += 0.16 * flourishEnv + 0.08 * wave * flourishEnv
      ry += 0.34 * flourishEnv + 0.18 * wave * flourishEnv
      rz += -0.16 * flourishEnv + 0.12 * wave * flourishEnv
    } else {
      // Echo desk-phone pistol inspect tilt while the handset flips mid-air
      px += -0.055 * flourishEnv
      py += 0.032 * flourishEnv
      pz += -0.02 * flourishEnv
      rx += 0.14 * flourishEnv - 0.1 * wave * flourishEnv
      ry += 0.44 * flourishEnv + 0.22 * wave * flourishEnv
      rz += 0.22 * flourishEnv - 0.18 * wave * flourishEnv
    }
  }
  weapon.scale.setScalar(sub ? 0.65 : 0.83)
  weapon.position.set(px, py, pz)
  weapon.rotation.set(rx, ry, rz)
  if (hand) {
    hand.pose({
      trigger: triggerPull,
      recoil,
      beat: beatPulse,
      guitar: false,
      flourish: flourishEnv,
      flourishPhase: fPhase >= 0 ? fPhase : 0,
      airY,
      airBank,
    })
  }
}
