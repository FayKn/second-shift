const types = {
  Runner: { hp: 2, r: 0.34, h: 1.94, speed: 3.6, color: '#ff3150' },
  Charger: { hp: 3, r: 0.39, h: 2.08, speed: 2.9, color: '#ff9b14' },
  Shooter: { hp: 3, r: 0.36, h: 1.94, speed: 2.3, color: '#22e5ff' },
  Heavy: { hp: 6, r: 0.57, h: 2.44, speed: 1.85, color: '#ff4763' },
  Drone: { hp: 2, r: 0.57, h: 0.78, speed: 3.4, color: '#b374ff' },
}
for (const [name, type] of Object.entries(types)) {
  type.model = name === 'Runner' ? enemy : fromStudio(studio.models[name])
  type.signal = solid(type.color)
}
const hazards = [],
  waveGeo = new T.RingGeometry(0.947, 1, 80)
const amber = solid(0xff9300),
  plasma = solid(0xce16f8)
let nextCue = 0,
  waveIndex = 0
function schedule(now) {
  const song = tracks[index]
  const chart = song.chart
  const time = now - timingOffset()
  while (nextSpawn < chart.cues.length && chart.cues[nextSpawn].time <= time) {
    const cue = chart.cues[nextSpawn++]
    if ((!cue.force && cue.time < nextCue) || actors.length >= level.cap) continue
    const info = timelineAt(chart, cue.time).current
    const interval = level.interval * (1.55 - 0.76 * info.energy - 0.17 * info.density)
    nextCue = cue.time + interval
    spawn([cue.time, cue.bearing, cue.depth], now, waveIndex++, cue.type)
  }
}
function spawn(event, now, serial, name = 'Runner') {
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
  if (best === -Infinity) {
    obj.removeFromParent()
    return
  }
  const type = types[name],
    body = type.model.clone()
  const rig = group(obj, 0, ground(pos), 0)
  rig.add(body)
  if (name === 'Heavy') body.scale.setScalar(1.25)
  shadow(rig, type.r * 1.38, type.r * 0.91)
  const marker = group(rig, 0, type.h + 0.16, 0)
  box(marker, ink, 0, 0, 0, 0.72, 0.097, 0.03)
  const hpBar = box(marker, type.signal, 0, 0, 0.019, 0.65, 0.052, 0.01)
  const charge = gem(rig, glow, 0, 1.43, 0.57, 0.13, 0.13, 0.13)
  charge.visible = false
  const path = group(rig)
  if (name === 'Charger')
    for (let i = 0; i < 24; i++) box(path, amber, 0, 0.065, 0.25 + i * 0.5, 0.17, 0.035, 0.43)
  path.visible = false
  const n = {
    obj,
    rig,
    body,
    marker,
    hpBar,
    charge,
    path,
    name,
    type,
    born: now,
    hp: type.hp,
    hitAt: -1,
    released: -1,
    turn: serial % 2 ? 1 : -1,
    ready: now + 1.15,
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
  health--
  hurtUntil = now + 0.32
  velocity.addScaledVector(player.clone().sub(n).setY(0).normalize(), 6)
  feedback(text + '   −1 HP')
  sound(85)
}
function launch(n, now) {
  const pos = n.obj.position
  if (n.name === 'Heavy') {
    const obj = mesh(scene, waveGeo.clone(), glow, pos.x, 0, pos.z, 0.2, 0.2, 1)
    obj.frustumCulled = false
    obj.rotation.x = -Math.PI / 2
    hazards.push({ obj, start: now, wave: true, previous: 0 })
  } else {
    const drone = n.name === 'Drone'
    const origin = pos.clone()
    origin.y = ground(pos) + (drone ? n.body.position.y : 1.43)
    const aim = player.clone()
    aim.y = ground(player) + (drone ? 1 : 1.43)
    const dir = aim.sub(origin).normalize()
    const obj = group(scene, ...origin)
    gem(obj, drone ? plasma : glow, 0, 0, 0, 0.184, 0.184, 0.42)
    gem(obj, light, 0, 0, 0.24, 0.11, 0.11, 0.21)
    obj.lookAt(origin.clone().add(dir))
    hazards.push({ obj, start: now, dir: dir.multiplyScalar((drone ? 7.2 : 9) * level.speed) })
  }
}
function updateHazards(dt, now) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i],
      pos = h.obj.position
    let dead = now - h.start > 4
    if (h.wave) {
      const radius = (now - h.start) * 7.5 * level.speed
      h.obj.scale.set(radius, radius, 1)
      const vertices = h.obj.geometry.attributes.position
      for (let j = 0; j < vertices.count; j++) {
        vertices.setZ(
          j,
          0.12 + groundAt(pos.x + radius * vertices.getX(j), pos.z - radius * vertices.getY(j)),
        )
      }
      vertices.needsUpdate = true
      const distance = pos.distanceTo(player)
      if (
        h.previous <= distance + 0.34 &&
        radius >= distance - 0.34 &&
        height - ground(player) < 0.36
      )
        hurt(pos, now, 'SHOCKWAVE')
      h.previous = radius
      dead = radius > 9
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
// Wait at least the full telegraph. Prefer a distinct low-frequency attack
// within the next two beats, then the bassiest chart beat if none is clear.
function slamTime(chart, first) {
  const start = chart.beats[first].time
  const end = Math.min(start + 0.85, chart.beats[first + 2]?.time ?? chart.duration)
  let time = start,
    best = 0
  const envelope = chart.bassEnvelope
  if (envelope) {
    const { hit, level } = envelope
    for (let i = Math.ceil(start * 50); i <= end * 50 && i < hit.length; i++) {
      if (hit[i] < 0.12 || hit[i] < hit[i - 1] || hit[i] < hit[i + 1]) continue
      const score = hit[i] + 0.25 * level[i] - 0.12 * (i / 50 - start)
      if (score > best) {
        time = i / 50
        best = score
      }
    }
    if (best) return time
  }
  for (const beat of chart.beats.slice(first, first + 3)) {
    if (beat.time > end) break
    const score = beat.bass - 0.12 * (beat.time - start)
    if (score > best) {
      time = beat.time
      best = score
    }
  }
  return time
}
function advance(n, dt, now, timing = playhead(now)) {
  const { obj, body, type, name } = n,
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
  if (
    !drone &&
    dist < (heavy ? 1.32 : 1.02) &&
    height - ground(pos) < (charger ? 1.06 : 1.33) &&
    now >= n.stunned
  ) {
    hurt(pos, now, name.toUpperCase())
    if (name === 'Runner') {
      remove(n)
      return
    }
    n.stunned = now + 0.62
    n.rush = 0
    n.fire = null
    moveBody(pos, dir.clone().multiplyScalar(-1.3), type.r)
  }
  if ((ranged || n.fire === null) && now >= n.rush) obj.rotation.y = Math.atan2(dir.x, dir.z)
  if (drone) {
    body.position.y = 3.12 + 0.46 * Math.sin((phase * tau) / 8) * n.turn + 0.09 * accent
    body.rotation.z = 0.18 * Math.sin((phase * tau) / 4) * n.turn

    n.marker.position.y = body.position.y + 0.58
    n.charge.position.y = body.position.y
  }
  // Keep queued attacks in chart time so calibration also applies after resume.
  const chartTime = now - timingOffset()
  const reach = heavy ? 6 : charger ? 10 : ranged ? 17 : 0
  if (
    reach &&
    dist < reach &&
    now >= n.ready &&
    n.fire === null &&
    now >= n.stunned &&
    now >= n.rush
  ) {
    const track = tracks[index]
    const first = Math.max(0, Math.ceil(phase) + level.warning)
    const target = track.chart.beats[first]
    if (target) n.fire = heavy ? slamTime(track.chart, first) : target.time
    n.locked = dir.clone()
  }
  if (n.fire !== null && chartTime >= n.fire) {
    n.released = now
    if (charger) {
      // Span whole chart beats at typical tempos, keeping a fixed reach.
      const beats = tracks[index].chart.beats
      const at = Math.round(phase)
      const end = beats[at + (timing.interval < 0.32 ? 2 : 1)]
      n.rushSpan = clamp(end ? end.time - n.fire : timing.interval, 0.3, 0.65)
      n.rush = now + n.rushSpan
    } else launch(n, now)
    n.fire = null
    n.ready = now + (heavy ? 3.5 : charger ? 2.45 : drone ? 2.7 : 2.2) / level.speed
  }
  const charging = n.fire !== null
  const recoil = Math.max(0, 1 - (now - n.released) / 0.21)
  n.path.visible = charger && charging
  n.charge.visible = charging
  if (charging)
    n.charge.scale.setScalar(0.13 + 0.05 * accent + 0.2 / (1 + (n.fire - chartTime) * 6))
  const rushing = now < n.rush
  let speed = type.speed * level.speed
  if (rushing) {
    dir.copy(n.locked)
    speed = 10.8 / n.rushSpan
  } else if (charging || now < n.stunned) speed = 0
  else {
    // Alternate sharp steps with a catch on the offbeat. The cosine has
    // zero average so a higher BPM doesn't make enemies travel faster.
    speed *= 1 + (ranged || charger ? 0.92 : heavy ? 0.68 : 0.42) * accent
    if (ranged && dist < 11) {
      const lateral = new V(dir.z, 0, -dir.x)
      const strafe = Math.floor(phase / 4) % 2 ? -n.turn : n.turn
      dir
        .multiplyScalar(dist < 6 ? -0.7 : 0.08)
        .addScaledVector(lateral, strafe)
        .normalize()
    }
    if (!drone) steer(n, dir, dist)
  }
  const prev = pos.clone()
  if (drone) pos.addScaledVector(dir, speed * dt).clampLength(0, radius - 1)
  else moveBody(pos, dir.setLength(speed * dt), type.r)
  if (rushing && (pos.distanceTo(prev) < speed * dt * 0.8 || now + dt >= n.rush)) {
    n.rush = 0
    n.stunned = now + 0.78
  }
  n.rig.position.y = ground(pos)
  n.bottom = n.rig.position.y + (drone ? body.position.y - 0.39 : 0)
  if (n.path.visible)
    for (const part of n.path.children) {
      const d = part.position.z
      part.position.y = 0.095 + groundAt(pos.x + n.locked.x * d, pos.z + n.locked.z * d) - n.bottom
    }
  if (!drone) {
    pose(
      body,
      speed ? Math.cos(phase * Math.PI) * n.turn * 0.74 : 0,
      (rushing ? 0.55 : charging ? 0.21 : 0.12) - Math.max(0, 0.15 - (now - n.hitAt)) * 2.6,
    )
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
