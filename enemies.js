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
const order = [
  'Runner',
  'Runner',
  'Charger',
  'Shooter',
  'Runner',
  'Drone',
  'Heavy',
  'Runner',
  'Charger',
  'Drone',
  'Shooter',
  'Heavy',
  'Charger',
  'Runner',
]
const hazards = [],
  waveGeo = new T.RingGeometry(0.947, 1, 80)
const amber = solid(0xff9300),
  plasma = solid(0xce16f8)
let nextCue = 0,
  waveIndex = 0
function schedule(now) {
  const events = tracks[index].events
  while (nextSpawn < events.length && events[nextSpawn][0] * beat <= now) {
    const cue = events[nextSpawn++]
    if (cue[0] < nextCue || actors.length >= level.cap) continue
    const rest = cue[3] === 'break'
    // Round to the closest pair of beats and carry timing error forward.
    const interval = level.interval * (rest ? 2 : cue[3] === 'drop' ? 1 : 1.35)
    nextCue = Math.max(nextCue, cue[0] - 1) + interval / beat
    let name = order[waveIndex % order.length]
    if (actors.filter((a) => a.name === name).length >= (name === 'Heavy' ? 2 : 3)) name = 'Runner'
    spawn(cue, now, waveIndex++, name)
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
  if (best === -Infinity) {
    obj.removeFromParent()
    return
  }
  const type = types[name],
    body = type.model.clone()
  obj.add(body)
  if (name === 'Heavy') body.scale.setScalar(1.25)
  shadow(obj, type.r * 1.38, type.r * 0.91)
  const marker = group(obj, 0, type.h + 0.16, 0)
  box(marker, ink, 0, 0, 0, 0.72, 0.097, 0.03)
  const hpBar = box(marker, type.signal, 0, 0, 0.019, 0.65, 0.052, 0.01)
  const charge = gem(obj, glow, 0, 1.43, 0.57, 0.13, 0.13, 0.13)
  charge.visible = false
  const path = box(obj, amber, 0, 0.038, 6, 0.16, 0.022, 12)
  path.visible = false
  const n = {
    obj,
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
    phase: serial * 2,
    turn: serial % 2 ? 1 : -1,
    ready: now + 1.15,
    fire: 0,
    rush: 0,
    stunned: 0,
    bottom: 0,
  }
  actors.push(n)
  return n
}
function hurt(n, now, text) {
  if (now < invulnerable) return
  invulnerable = now + 0.72
  health--
  hurtUntil = now + 0.32
  velocity.addScaledVector(player.clone().sub(n).normalize(), 6)
  feedback(text + '   −1 HP')
  sound(85)
}
function launch(n, now) {
  const pos = n.obj.position
  if (n.name === 'Heavy') {
    const obj = mesh(scene, waveGeo, glow, pos.x, 0.11, pos.z, 0.2, 0.2, 1)
    obj.rotation.x = -Math.PI / 2
    hazards.push({ obj, start: now, wave: true, previous: 0 })
  } else {
    const drone = n.name === 'Drone'
    const origin = pos.clone()
    origin.y = drone ? n.body.position.y : 1.43
    const aim = player.clone()
    aim.y = drone ? 1 : 1.43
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
      const distance = pos.distanceTo(player)
      if (h.previous <= distance + 0.34 && radius >= distance - 0.34 && height < 0.36)
        hurt(pos, now, 'SHOCKWAVE')
      h.previous = radius
      dead = radius > 9
    } else {
      pos.addScaledVector(h.dir, dt)
      dead ||=
        pos.y < 0 ||
        (pos.y < 2.57 && pillars.some((p) => Math.hypot(pos.x - p.x, pos.z - p.z) < 1.07))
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
function advance(n, dt, now) {
  const { obj, body, type, name } = n,
    pos = obj.position
  const dir = player.clone().sub(pos)
  const dist = dir.length()
  dir.normalize()
  const drone = name === 'Drone',
    charger = name === 'Charger',
    heavy = name === 'Heavy'
  const ranged = drone || name === 'Shooter'
  if (
    !drone &&
    dist < (heavy ? 1.32 : 1.02) &&
    height < (charger ? 1.06 : 1.33) &&
    now >= n.stunned
  ) {
    hurt(pos, now, name.toUpperCase())
    if (name === 'Runner') {
      remove(n)
      return
    }
    n.stunned = now + 0.62
    n.rush = n.fire = 0
    moveBody(pos, dir.clone().multiplyScalar(-1.3), type.r)
  }
  if (!n.fire && now >= n.rush) obj.rotation.y = Math.atan2(dir.x, dir.z)
  if (drone) {
    body.position.y = 3.12 + 0.55 * Math.sin(now * 2.7 + n.born)
    body.rotation.z = 0.18 * Math.sin(n.phase)
    n.bottom = body.position.y - 0.39
    n.marker.position.y = body.position.y + 0.58
    n.charge.position.y = body.position.y
  }
  const reach = heavy ? 6 : charger ? 10 : ranged ? 17 : 0
  if (reach && dist < reach && now >= n.ready && !n.fire && now >= n.stunned && now >= n.rush) {
    n.fire = (Math.ceil(now / beat) + level.warning) * beat
    n.locked = dir.clone()
  }
  if (n.fire && now >= n.fire) {
    if (charger) n.rush = now + 0.45
    else launch(n, now)
    n.fire = 0
    n.ready = now + (heavy ? 3.5 : charger ? 2.45 : drone ? 2.7 : 2.2) / level.speed
  }
  n.path.visible = charger && !!n.fire
  n.charge.visible = !!n.fire
  if (n.fire) n.charge.scale.setScalar(0.12 + 0.18 / (1 + (n.fire - now) * 6))
  const rushing = now < n.rush
  let speed = type.speed * level.speed
  if (rushing) {
    dir.copy(n.locked)
    speed = 24
  } else if (n.fire || now < n.stunned) speed = 0
  else {
    if (ranged && dist < 11) {
      const lateral = new V(dir.z, 0, -dir.x)
      dir.multiplyScalar(dist < 6 ? -0.7 : 0.08).addScaledVector(lateral, n.turn)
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
  n.phase += pos.distanceTo(prev) * 3.6
  if (!drone) {
    pose(
      body,
      Math.sin(n.phase) * 0.79,
      (rushing ? 0.55 : n.fire ? 0.21 : 0.12) - Math.max(0, 0.15 - (now - n.hitAt)) * 2.6,
    )
    if (name === 'Shooter') body.getObjectByName('trunk').rotation.set(0, 0, 0)
    if (heavy && n.fire) for (const s of [-1, 1]) body.getObjectByName('arm' + s).rotation.x = -2.2
  }
  n.marker.rotation.y = Math.atan2(player.x - pos.x, player.z - pos.z) - obj.rotation.y
  n.hpBar.scale.x = (0.65 * n.hp) / type.hp
  n.hpBar.position.x = (n.hpBar.scale.x - 0.65) / 2
}
