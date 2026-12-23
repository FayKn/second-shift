const types = {
  Runner: { hp: 2, r: 0.34, h: 1.94, speed: 3.6, color: '#ff3150' },
  Charger: { hp: 3, r: 0.39, h: 2.08, speed: 5.3, color: '#ff9b14' },
  Shooter: { hp: 3, r: 0.36, h: 1.94, speed: 2.3, color: '#22e5ff' },
  Heavy: { hp: 6, r: 0.57, h: 2.44, speed: 1.85, color: '#ff4763' },
  Drone: { hp: 2, r: 0.57, h: 0.78, speed: 4.7, color: '#b374ff' },
}
for (const [name, type] of Object.entries(types)) {
  type.model = name === 'Runner' ? enemy : fromStudio(studio.models[name])
  type.signal = solid(type.color)
}
const crewTypes = new Map(
  staff.members.map((m) => [
    m.id,
    {
      ...types[m.role],
      ...m,
      signal: solid(m.color),
    },
  ]),
)
const hazards = [],
  waveGeo = new T.RingGeometry(0.947, 1, 80)
const amber = solid(0xff9300),
  plasma = solid(0xce16f8)
const lungeDistance = 16.5
const braceTime = 1.05
const swipeLock = 0.17
const pounceSpeed = 13
// The same 120° sector is used for the warning and the actual swipe.
const swipeGeo = new T.RingGeometry(0.92, 1, 28, 1, (-5 * Math.PI) / 6, (2 * Math.PI) / 3)
const swipeRange = 2.15
const cueArrow = new T.BufferGeometry()
cueArrow.setAttribute(
  'position',
  new T.Float32BufferAttribute([-0.5, -0.64, 0, 0.56, 0, 0, -0.5, 0.64, 0], 3),
)
const cueOutline = solid(ink)
const trailTransform = new T.Object3D()
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const spawnProfile = {
  Runner: { dist: 0.48, max: 1.05, highGround: 0.2 },
  Charger: { dist: 0.56, max: 1.15, highGround: 0.3 },
  Heavy: { dist: 0.44, max: 0.95, highGround: 0.15 },
  Shooter: { dist: 0.62, max: 1.2, highGround: 0.85 },
  Drone: { dist: 0.64, max: 1.25, highGround: 0.5 },
}
let nextCue = 0,
  waveIndex = 0,
  spawnCredit = 0
function enemyCap(timing) {
  const bpm = timing && typeof tempoBpm === 'function' ? tempoBpm(timing.interval) : 180
  // Keep exact level.cap at <= 205 BPM; open extra arena capacity for high-BPM surges.
  const tempoExtra = bpm > 205 ? Math.round(((bpm - 205) / 75) * (level.cap * 0.35)) : 0
  const swarmMult = typeof modActive === 'function' && modActive('swarmMode') ? 1.6 : 1
  return Math.max(level.cap, Math.round((level.cap + tempoExtra) * swarmMult))
}
function spawnSpacing(tInfo) {
  const info = tInfo.current
  const beatSec = clamp(tInfo.interval || 0.33, 0.16, 1.2)
  const energyFactor = 1.45 - 0.68 * info.energy - 0.17 * info.density
  const sectionFactor =
    info.section === 'drop'
      ? 0.86
      : info.section === 'build'
        ? 0.94
        : info.section === 'break'
          ? 1.22
          : 1
  const beats = (level.spawnBeats ?? 3.2) * energyFactor * sectionFactor
  const swarmFactor = typeof modActive === 'function' && modActive('swarmMode') ? 0.55 : 1
  return Math.max(beatSec * 0.85, beatSec * beats * swarmFactor)
}
function ensureSpawnSlot(now, cap) {
  if (actors.length < cap) return true
  // A fast lap can leave older waves on the far side of the arena.
  // Recycle a distant, idle, off-screen enemy only after it has had time in play.
  let distant,
    far = Math.max(32, radius * 0.95)
  for (const n of actors) {
    const to = n.obj.position.clone().sub(player)
    if (
      n.fire === null &&
      now >= n.rush &&
      now - n.born >= 4 &&
      to.dot(forward) < 0 &&
      to.length() > far
    ) {
      far = to.length()
      distant = n
    }
  }
  if (!distant) return false
  remove(distant)
  return true
}
function schedule(now) {
  const song = tracks[index]
  const chart = song.chart
  const time = now - timingOffset()
  while (nextSpawn < chart.cues.length && chart.cues[nextSpawn].time <= time) {
    const cue = chart.cues[nextSpawn++]
    if (!cue.force && cue.time < nextCue) continue
    const tInfo = timelineAt(chart, cue.time)
    const cap = enemyCap(tInfo)
    if (!ensureSpawnSlot(now, cap)) continue
    const info = tInfo.current
    const interval = spawnSpacing(tInfo)
    // Allow slight beat-grid jitter so a 2-beat target catches the 2-beat cue cleanly.
    nextCue = cue.time + Math.max(0.05, interval - 0.025)
    // Scale pack density with BPM, song energy, and difficulty after the opening waves.
    let count = 1
    if (!cue.force && waveIndex >= 3) {
      const bpm = typeof tempoBpm === 'function' ? tempoBpm(tInfo.interval) : 180
      const bpmBoost = clamp((bpm - 150) / 130, 0, 1.35)
      const dropBoost = info.section === 'drop' ? 0.35 : info.section === 'build' ? 0.12 : 0
      const baseRate = (level.packChance ?? 0) * (0.42 * info.energy + 0.78 * bpmBoost + dropBoost)
      const swarm = typeof modActive === 'function' && modActive('swarmMode')
      spawnCredit += baseRate + (swarm ? 0.85 : 0)
      const extras = Math.min(swarm ? 3 : 2, Math.floor(spawnCredit))
      if (extras > 0) {
        spawnCredit -= extras
        count += extras
      }
    }
    for (let k = 0; k < count; k++) {
      if (k > 0 && !ensureSpawnSlot(now, cap)) break
      const member = k === 0 ? castCue(cue) : castCue({ ...cue, force: false })
      const bearing = k === 0 ? cue.bearing : clamp(cue.bearing + (k % 2 ? 1.2 : -1.2), -2, 2)
      const depth = k === 0 ? cue.depth : clamp(cue.depth + (k % 2 ? 0.45 : -0.35), 0, 2)
      spawn([cue.time, bearing, depth], now, waveIndex++, member.role, member.id)
    }
  }
}
function findSpawn(bearing, depth, serial, name) {
  const pos = new V()
  // Keep the opening cue directly ahead for an immediate first-beat sightline.
  if (serial === 0) {
    let best = -Infinity
    for (let j = 0; j < 20; j++) {
      const a = (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.34
      const approach = forward.clone().multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a))
      const lead = Math.max(0, velocity.dot(approach)) * 0.23
      const candidate = player.clone().addScaledVector(approach, 9 + depth * 1.6 + lead)
      candidate.clampLength(0, radius - 1)
      const dist = candidate.distanceTo(player)
      if (dist < 6 || pillars.some((p) => candidate.distanceTo(p) < 1.65)) continue
      const dir = candidate.clone().sub(player).normalize()
      if (pillars.some((p) => distanceToBody(camera.position, dir, p, 1.05, 2.57, ground(p)) < dist))
        continue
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
    return best === -Infinity ? null : pos
  }

  // Spread subsequent waves across the entire arena disk so enemies claim
  // terraces, banks, halfpipes and flanks instead of clustering in front of the player.
  const maxR = Math.max(8, radius - 1.8)
  const profile = spawnProfile[name] || spawnProfile.Runner
  const early = serial < 3
  const maxDist = radius * profile.max
  const targetDist = early
    ? clamp(radius * (0.44 + depth * 0.08), 14, 28)
    : clamp(radius * (profile.dist + depth * 0.1), 14, maxDist)
  const predicted = player.clone().addScaledVector(velocity, 0.25)
  const flankSign = serial % 2 ? -1 : 1
  const zoneAngle = serial * GOLDEN_ANGLE + bearing * 0.45
  const radialSeed = (serial * 0.61803398875 + depth * 0.29) % 1
  const zoneR = maxR * Math.sqrt(0.12 + 0.84 * radialSeed)
  const zone = new V(Math.sin(zoneAngle) * zoneR, 0, -Math.cos(zoneAngle) * zoneR)

  const count = 40
  const candidates = []
  for (let j = 0; j < count; j++) {
    const frac = (j + 0.5) / count
    const a = zoneAngle + j * GOLDEN_ANGLE
    const r = maxR * Math.sqrt(0.05 + 0.93 * frac)
    candidates.push(new V(Math.sin(a) * r, 0, -Math.cos(a) * r))
  }

  function evaluate(minPlayerDist, minPredDist) {
    let best = -Infinity
    const crowdCap = radius * 0.58
    for (const candidate of candidates) {
      const dist = candidate.distanceTo(player)
      if (dist < minPlayerDist || candidate.distanceTo(predicted) < minPredDist) continue
      if (pillars.some((p) => candidate.distanceTo(p) < 1.65)) continue

      const dir = candidate.clone().sub(player).normalize()
      const facing = dir.dot(forward)
      const clearLos = !pillars.some(
        (p) => distanceToBody(camera.position, dir, p, 1.05, 2.57, ground(p)) < dist,
      )

      const nearest = actors.reduce(
        (min, n) => Math.min(min, n.obj.position.distanceTo(candidate)),
        radius,
      )
      let score = Math.min(nearest, crowdCap) * 0.42
      if (nearest < 7) score -= (7 - nearest) * 1.4

      score -= Math.abs(dist - targetDist) * 0.18
      if (dist > maxDist) score -= (dist - maxDist) * 0.55

      if (early) {
        score += facing * 5.5 + dir.dot(side) * flankSign * 3.0
        if (clearLos) score += 2.2
      } else {
        score -= candidate.distanceTo(zone) * 0.14
        if (clearLos) score += 1.0
      }

      score += Math.min(5, ground(candidate)) * profile.highGround * 0.45

      if (score > best) {
        pos.copy(candidate)
        best = score
      }
    }
    return best
  }

  let best = evaluate(11, 8.5)
  if (best === -Infinity) best = evaluate(6, 0)
  return best === -Infinity ? null : pos
}
function spawn(event, now, serial, name = 'Runner', id = null) {
  const [, bearing, depth] = event
  const chosen = findSpawn(bearing, depth, serial, name)
  if (!chosen) return
  const obj = group(scene)
  const pos = obj.position
  pos.copy(chosen)
  const type = id ? crewTypes.get(id) : types[name],
    body = id ? staff.model(id) : type.model.clone()
  const rig = group(obj, 0, ground(pos), 0)
  rig.add(body)
  if (name === 'Heavy' && !id) body.scale.setScalar(1.25)
  shadow(rig, type.r * 1.38, type.r * 0.91)
  const marker = group(rig, 0, type.h + 0.16, 0)
  box(marker, ink, 0, 0, 0, 0.72, 0.097, 0.03)
  const hpBar = box(marker, type.signal, 0, 0, 0.019, 0.65, 0.052, 0.01)
  // Two pointers converge above the health bar on the exact attack cue.
  // Attach them to the player-facing marker, clear of the character's face.
  const charge = group(marker, 0, 0.15, 0.02)
  for (const sign of [-1, 1]) {
    const pointer = mesh(charge, cueArrow, cueOutline, 0, 0, 0, 0.145, 0.145, 1)
    if (sign > 0) pointer.rotation.z = Math.PI
    mesh(pointer, cueArrow, type.signal, -0.045, 0, 0.004, 0.65, 0.65, 1)
  }
  let swipe
  if (name === 'Runner') {
    swipe = mesh(rig, swipeGeo.clone(), type.signal, 0, 0.17, 0, swipeRange, swipeRange, 1)
    swipe.rotation.x = -Math.PI / 2
    swipe.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
    swipe.frustumCulled = false
    swipe.visible = false
  }
  charge.visible = false
  let path
  if (name === 'Charger') {
    path = new T.InstancedMesh(cube, amber, lungeDistance * 2)
    path.frustumCulled = path.visible = false
    path.instanceMatrix.setUsage(T.DynamicDrawUsage)
    rig.add(path)
  }
  const pace =
    typeof tempoPace === 'function' && typeof playhead === 'function'
      ? tempoPace(playhead(now).interval)
      : 1
  const readyScale = (level.attackPace ?? level.speed) * pace
  const n = {
    obj,
    rig,
    body,
    marker,
    hpBar,
    charge,
    path,
    swipe,
    name,
    type,
    id,
    series: 0,
    echo: false,
    born: now,
    hp: type.hp,
    hitAt: -1,
    released: -1,
    turn: serial % 2 ? 1 : -1,
    ready: now + (name === 'Runner' ? 0.42 : name === 'Charger' ? 0.72 : 1.15) / readyScale,
    followUp: false,
    altitude: 3.12,
    fire: null,
    rush: 0,
    stunned: 0,
    bottom: ground(pos),
  }
  actors.push(n)
  return n
}
function hurt(n, now, text) {
  if (now < invulnerable) return
  invulnerable = now + 0.72
  hurtUntil = now + 0.32
  velocity.addScaledVector(player.clone().sub(n).setY(0).normalize(), 6)
  sound(85)
  if (typeof modActive === 'function' && modActive('infiniteHealth')) {
    feedback(text + '   /   ∞ HP')
    return
  }
  health--
  const lostCombo = typeof comboPoints === 'number' && comboPoints >= 300
  if (typeof dropCombo === 'function') dropCombo()
  feedback(text + '   −1 HP' + (lostCombo ? '   /   COMBO LOST' : ''))
}
function launch(n, now) {
  const pos = n.obj.position
  if (n.name === 'Heavy') {
    const obj = mesh(
      scene,
      waveGeo.clone(),
      n.id === 'lock' ? amber : glow,
      pos.x,
      0.12,
      pos.z,
      0.2,
      0.2,
      1,
    )
    obj.frustumCulled = false
    obj.rotation.x = -Math.PI / 2
    const wide = n.id === 'lock'
    hazards.push({
      obj,
      start: now,
      wave: true,
      previous: 0,
      speed: wide ? 6 : 7.5,
      range: wide ? 13.5 : 9,
    })
    return
  }
  const drone = n.name === 'Drone'
  const origin = pos.clone()
  origin.y = ground(pos) + (drone ? n.body.position.y : n.id === 'printer' ? 1.16 : 1.43)
  // Target the current elevation at shoulder height so a ground or airborne
  // slide can duck under a horizontal shot.
  const aim = player.clone()
  aim.y = Math.max(ground(player), height) + (drone ? 1 : 1.43)
  if (drone) aim.addScaledVector(velocity.clone().setY(0).clampLength(0, 14), 0.12)
  const speed = n.id === 'pointer' ? 18 : n.id === 'printer' ? 8 : drone ? 12 : 10
  const bpm =
    typeof tempoBpm === 'function' && typeof playhead === 'function'
      ? tempoBpm(playhead(now).interval)
      : 180
  const boltPace = clamp(0.75 + (bpm / 180) * 0.25, 0.88, 1.24)
  const forward = aim.clone().sub(origin).normalize()
  const lateral = new V(forward.z, 0, -forward.x).normalize()
  function bolt(start, dir) {
    const obj = group(scene, ...start)
    gem(obj, n.id ? n.type.signal : drone ? plasma : glow, 0, 0, 0, 0.184, 0.184, 0.42)
    gem(obj, light, 0, 0, 0.24, 0.11, 0.11, 0.21)
    obj.lookAt(start.clone().add(dir))
    hazards.push({ obj, start: now, dir: dir.multiplyScalar(speed * level.speed * boltPace) })
  }
  if (n.id === 'mail') {
    for (const s of [-1, 1]) {
      const wing = origin.clone().addScaledVector(lateral, 0.69 * s)
      bolt(
        wing,
        aim
          .clone()
          .addScaledVector(lateral, 0.27 * s)
          .sub(wing)
          .normalize(),
      )
    }
  } else {
    if (n.id === 'printer') {
      for (const s of [-1, 1])
        bolt(
          origin,
          forward
            .clone()
            .addScaledVector(lateral, 0.24 * s)
            .normalize(),
        )
    }
    bolt(origin, forward)
  }
}
// Both the shockwave and the swipe boundary must hug moving banks. The
// geometry lies in local XY, with local Z pointing up after the quarter turn.
function fitRingToFloor(ring, pos, yaw, base) {
  const vertices = ring.geometry.attributes.position
  const cos = Math.cos(yaw),
    sin = Math.sin(yaw)
  for (let j = 0; j < vertices.count; j++) {
    const x = vertices.getX(j) * ring.scale.x
    const z = -vertices.getY(j) * ring.scale.y
    vertices.setZ(j, groundAt(pos.x + x * cos + z * sin, pos.z - x * sin + z * cos) - base)
  }
  vertices.needsUpdate = true
}
function updateHazards(dt, now) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i],
      pos = h.obj.position
    let dead = now - h.start > 4
    if (h.wave) {
      const radius = (now - h.start) * h.speed * level.speed
      h.obj.scale.set(radius, radius, 1)
      fitRingToFloor(h.obj, pos, 0, 0)
      const distance = Math.hypot(pos.x - player.x, pos.z - player.z)
      if (
        h.previous <= distance + 0.34 &&
        radius >= distance - 0.34 &&
        height - ground(player) < 0.36
      )
        hurt(pos, now, 'SHOCKWAVE')
      h.previous = radius
      dead = radius > h.range
    } else {
      pos.addScaledVector(h.dir, dt)
      dead ||=
        pos.y < ground(pos) ||
        pillars.some((p) => pos.y < ground(p) + 2.57 && Math.hypot(pos.x - p.x, pos.z - p.z) < 1.07)
      if (
        !dead &&
        Math.hypot(pos.x - player.x, pos.z - player.z) < 0.52 &&
        pos.y > height - 0.15 &&
        pos.y < camera.position.y + 0.27
      ) {
        hurt(pos, now, 'BOLT')
        dead = true
      }
    }
    if (dead) {
      if (h.wave) h.obj.geometry.dispose()
      h.obj.removeFromParent()
      hazards.splice(i, 1)
    }
  }
}
function steer(n, direction, dist) {
  const pos = n.obj.position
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
}
// A runner can only hit on release. The player can leave the arc, jump
// over it, or put cover between themselves and the attack.
function swipe(n, now, dir, dist) {
  const pos = n.obj.position
  const y = ground(pos)
  if (dist > swipeRange || (dist > 0.01 && n.locked.dot(dir) < 0.5)) return
  if (height - y > 1.18 || y - height > 1.45) return
  const from = pos.clone().setY(y + 0.88)
  const to = player
    .clone()
    .setY(height + 0.75)
    .sub(from)
  const length = to.length()
  if (obstruction(from, to.normalize(), length) >= length)
    hurt(pos, now, (n.type.name || n.name).toUpperCase())
}

// Align each dash mark with the actual slope, ending at cover or the rim.
// The heading tracks early movement and freezes before the attack beat.
function warnCharge(n) {
  const pos = n.obj.position
  const p = pos.clone()
  let prev = n.bottom,
    count = 0
  for (let i = 0; i < lungeDistance * 2; i++) {
    p.addScaledVector(n.locked, 0.5)
    if (
      p.length() > radius - n.type.r ||
      pillars.some((c) => p.distanceToSquared(c) < (1.07 + n.type.r) ** 2)
    )
      break
    const y = ground(p),
      dy = y - prev
    trailTransform.position.set(0, 0.085 + (y + prev) / 2 - n.bottom, 0.25 + i * 0.5)
    trailTransform.rotation.x = -Math.atan2(dy, 0.5)
    trailTransform.scale.set(0.18, 0.04, Math.hypot(0.5, dy) * 0.82)
    trailTransform.updateMatrix()
    n.path.setMatrixAt(i, trailTransform.matrix)
    count++
    prev = y
  }
  n.path.count = count
  n.path.instanceMatrix.needsUpdate = true
}

function advance(n, dt, now, timing = playhead(now)) {
  const { obj, body, type, name, id } = n,
    pos = obj.position
  const dir = player.clone().sub(pos)
  const dist = dir.length()
  dir.normalize()
  const drone = name === 'Drone',
    charger = name === 'Charger',
    heavy = name === 'Heavy'
  const ranged = drone || name === 'Shooter'
  const phase = timing.phase
  const accent = Math.cos(phase * tau)
  const runner = name === 'Runner'
  // Keep queued attacks in chart time so calibration also applies after resume.
  const chartTime = now - timingOffset()
  if ((ranged || heavy || n.fire === null) && now >= n.rush && now >= n.stunned)
    obj.rotation.y = Math.atan2(dir.x, dir.z)
  if (drone) {
    const cruise = clamp(height - ground(pos) + 0.95, 3.12, 7.6)
    n.altitude += (cruise - n.altitude) * (1 - Math.exp(-dt * 3.2))
    body.position.y = n.altitude + 0.46 * Math.sin((phase * tau) / 8) * n.turn + 0.09 * accent
    body.rotation.z = 0.18 * Math.sin((phase * tau) / 4) * n.turn

    n.marker.position.y = body.position.y + type.h / 2 + 0.19
  }
  const pace = typeof tempoPace === 'function' ? tempoPace(timing.interval) : 1
  const attackRate = (level.attackPace ?? level.speed) * pace
  const warning =
    charger || runner ? Math.max(1, level.warning - (n.followUp ? 2 : 1)) : level.warning
  let reach = heavy ? 6 : charger ? lungeDistance - 1 : 21
  if (runner) {
    // Arm only once the runner can close the gap during its warning. Allow
    // for Scope's weave and the faster final step of Coffee's pounce.
    const lead = warning * timing.interval
    const pounce = id === 'coffee' ? Math.min(lead, swipeLock) : 0
    const approach = type.speed * level.speed * pace * (id === 'scope' ? 0.65 : 0.8)
    reach = Math.min(7, swipeRange + approach * (lead - pounce) + pounceSpeed * pounce)
  }
  if (dist < reach && now >= n.ready && n.fire === null && now >= n.stunned && now >= n.rush) {
    const first = Math.max(0, Math.ceil(phase - 1e-6) + warning)
    const part = n.followUp && id === 'hotfix' ? 'pulse' : type.part || (heavy ? 'bass' : 'pulse')
    n.fire = attackTime(tracks[index].chart, part, first, actors)
    if (n.fire === null) {
      // The instrument may be resting. Keep pursuing and listen again soon.
      n.ready = now + timing.interval * 0.75
    } else {
      n.lead = n.fire - chartTime
      n.locked = dir.clone()
      if (!dist) n.locked.set(Math.sin(obj.rotation.y), 0, Math.cos(obj.rotation.y))
    }
  }
  if (
    (charger || runner) &&
    n.fire !== null &&
    n.fire - chartTime > (runner ? swipeLock : 0.35) &&
    dist > 0.01
  ) {
    if (id === 'merge' && n.fire - chartTime <= braceTime) {
      moveBody(pos, new V(dir.z, 0, -dir.x).multiplyScalar(dt * n.turn * 5.2), type.r)
      dir.copy(player).sub(pos).normalize()
    }
    n.locked.copy(dir)
    obj.rotation.y = Math.atan2(dir.x, dir.z)
  }
  if (n.fire !== null && chartTime >= n.fire) {
    n.released = now
    let echo = null
    if (runner) {
      swipe(n, now, dir, dist)
      n.stunned = now + 0.24 / pace
      n.ready = now + 0.57 / attackRate
    } else if (charger) {
      // One beat on fast tracks and a half beat on slower ones. Dash in
      // pairs (triples for Hotfix) with a quick re-lock between launches.
      n.rushSpan = clamp(timing.interval * (timing.interval > 0.48 ? 0.5 : 1), 0.22, 0.48)
      n.rush = now + n.rushSpan
      n.series = (n.series + 1) % (id === 'hotfix' ? 3 : 2)
      n.followUp = n.series !== 0
      n.ready = n.rush + (n.followUp ? 0.18 : 0.88) / attackRate
    } else {
      launch(n, now)
      if (id === 'stack' && !n.echo) {
        const beats = tracks[index].chart.beats
        const first = beats[Math.floor(phase) + 1]
        echo =
          (first && first.time - chartTime >= 0.19 ? first : beats[Math.floor(phase) + 2])?.time ??
          null
      }
      n.ready = now + (heavy ? 3.5 : drone ? 2.1 : 2.2) / attackRate
    }
    n.echo = echo !== null
    n.fire = echo
    if (n.echo) n.lead = echo - chartTime
  }
  const charging = n.fire !== null
  const remaining = charging ? n.fire - chartTime : Infinity
  const recoil = Math.max(0, 1 - (now - n.released) / 0.21)
  if (runner) {
    n.swipe.visible = remaining < 0.52 || recoil > 0
    n.swipe.position.y = 0.17 + 0.61 * recoil
  }
  if (charger) n.path.visible = charging
  n.charge.visible = charging
  if (charging) {
    const gap = 0.08 + 0.32 * clamp(remaining / n.lead, 0, 1)
    n.charge.children[0].position.x = -gap
    n.charge.children[1].position.x = gap
  }
  const rushing = now < n.rush
  let speed = type.speed * level.speed * pace
  if (rushing) {
    dir.copy(n.locked)
    speed = lungeDistance / n.rushSpan
  } else if (now < n.stunned || (charging && !runner && remaining <= braceTime)) speed = 0
  else {
    // Alternate sharp steps with a catch on the offbeat. The cosine has
    // zero average so a higher BPM doesn't make enemies travel faster.
    speed *= 1 + (ranged || charger ? 0.92 : heavy ? 0.68 : 0.42) * accent
    speed *= 1 + 0.85 * rise(dist, 15, 32)
    if (id === 'coffee') speed *= 0.83 + 1.15 * (timing.bassHit || 0)
    if (id === 'scope' && dist > 2) {
      dir
        .addScaledVector(new V(dir.z, 0, -dir.x), Math.cos(phase * Math.PI) * 1.25 * n.turn)
        .normalize()
    }
    if (ranged && dist < 11) {
      const lateral = new V(dir.z, 0, -dir.x)
      const strafe = Math.floor(phase / 4) % 2 ? -n.turn : n.turn
      dir
        .multiplyScalar(dist < 6 ? -0.7 : 0.08)
        .addScaledVector(lateral, strafe)
        .normalize()
    }
    if (!drone) steer(n, dir, dist)
    if (runner) {
      if (remaining <= swipeLock) {
        dir.copy(n.locked)
        if (id === 'coffee') speed = pounceSpeed
      }
      // Stop at striking distance during a wind-up or a drum break.
      if (dt > 0) speed = Math.min(speed, Math.max(0, dist - 1.55) / dt)
    }
  }
  const delta = dir.setLength(speed * dt)
  const intended = rushing ? pos.clone().add(delta) : null
  if (drone) pos.add(delta).clampLength(0, radius - 1)
  else moveBody(pos, delta, type.r)
  if (rushing) {
    const blocked = pos.distanceToSquared(intended) > 1e-8
    const connected = pos.distanceTo(player) < 1.02 && Math.abs(height - ground(pos)) < 1.06
    if (connected) hurt(pos, now, (type.name || name).toUpperCase())
    if (blocked || connected || now + dt >= n.rush) {
      n.rush = 0
      n.stunned = now + (blocked ? 0.65 : connected ? 0.4 : 0.18)
    }
  }
  n.rig.position.y = ground(pos)
  n.bottom = n.rig.position.y + (drone ? body.position.y - type.h / 2 : 0)
  if (n.swipe?.visible) fitRingToFloor(n.swipe, pos, obj.rotation.y, n.bottom)
  if (charger && charging) warnCharge(n)
  const stride = speed ? Math.cos(phase * Math.PI) * n.turn * 0.74 : 0
  const hitPop = n.hitAt >= 0 ? Math.max(0, 1 - (now - n.hitAt) / 0.14) : 0
  n.rig.scale.set(1 + 0.12 * hitPop, 1 - 0.07 * hitPop, 1 + 0.12 * hitPop)
  const flinch = -Math.max(0, 0.15 - (now - n.hitAt)) * 2.6
  if (id) {
    const wind = 1 - clamp(remaining / 0.65, 0, 1)
    staff.animate(body, id, timing, { stride, wind, recoil, rush: rushing, flinch })
  } else if (!drone) {
    pose(body, stride, (rushing || (runner && recoil) ? 0.55 : charging ? 0.21 : 0.12) + flinch)
    if (name === 'Shooter' && recoil) body.getObjectByName('trunk').rotation.x -= 0.26 * recoil
    if (heavy && (charging || recoil)) {
      const raise = charging ? clamp((n.fire - chartTime) / 0.14, 0, 1) : 0
      for (const s of [-1, 1]) body.getObjectByName('arm' + s).rotation.x = -2.4 * raise
      body.getObjectByName('trunk').rotation.x += 0.78 * (charging ? 1 - raise : recoil)
    }
  }
  n.marker.rotation.y = Math.atan2(player.x - pos.x, player.z - pos.z) - obj.rotation.y
  n.hpBar.scale.x = (0.65 * n.hp) / type.hp
  n.hpBar.position.x = (n.hpBar.scale.x - 0.65) / 2
}
