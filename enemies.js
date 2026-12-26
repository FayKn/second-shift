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
  type.colorObj = new T.Color(type.color)
}
const crewTypes = new Map(
  staff.members.map((m) => [
    m.id,
    {
      ...types[m.role],
      ...m,
      signal: solid(m.color),
      colorObj: new T.Color(m.color),
    },
  ]),
)
const hazards = [],
  waveGeo = new T.RingGeometry(0.947, 1, 80)
const amber = solid(0xff9300),
  plasma = solid(0xce16f8)
const plasmaColor = new T.Color(0xce16f8),
  glowColor = new T.Color(0xff163d)
const cueArrow = new T.BufferGeometry()
cueArrow.setAttribute(
  'position',
  new T.Float32BufferAttribute([-0.5, -0.64, 0, 0.56, 0, 0, -0.5, 0.64, 0], 3),
)
const cueOutline = solid(ink)
const MAX_ACTORS_INST = 64,
  MAX_BOLTS_INST = 128
const _hasEnemyInst =
  typeof disk !== 'undefined' &&
  typeof shadowMat !== 'undefined' &&
  typeof cube !== 'undefined' &&
  typeof stone !== 'undefined' &&
  typeof light !== 'undefined' &&
  typeof scene !== 'undefined'
const enemyShadowInst = _hasEnemyInst ? new T.InstancedMesh(disk, shadowMat, MAX_ACTORS_INST) : null
const enemyHpBackInst = _hasEnemyInst
  ? new T.InstancedMesh(
      cube,
      typeof mats !== 'undefined'
        ? (mats[ink] ??= new T.MeshStandardMaterial({ color: ink, flatShading: true }))
        : new T.MeshStandardMaterial({ color: ink, flatShading: true }),
      MAX_ACTORS_INST,
    )
  : null
const enemyHpFillInst = _hasEnemyInst
  ? new T.InstancedMesh(cube, new T.MeshBasicMaterial({ fog: false }), MAX_ACTORS_INST)
  : null
const enemyChargeOutInst = _hasEnemyInst
  ? new T.InstancedMesh(cueArrow, cueOutline, MAX_ACTORS_INST * 2)
  : null
const enemyChargeFillInst = _hasEnemyInst
  ? new T.InstancedMesh(cueArrow, new T.MeshBasicMaterial({ fog: false }), MAX_ACTORS_INST * 2)
  : null
const boltOuterInst = _hasEnemyInst
  ? new T.InstancedMesh(stone, new T.MeshBasicMaterial({ fog: false }), MAX_BOLTS_INST)
  : null
const boltInnerInst = _hasEnemyInst ? new T.InstancedMesh(stone, light, MAX_BOLTS_INST) : null
if (_hasEnemyInst) {
  for (const inst of [
    enemyShadowInst,
    enemyHpBackInst,
    enemyHpFillInst,
    enemyChargeOutInst,
    enemyChargeFillInst,
    boltOuterInst,
    boltInnerInst,
  ]) {
    inst.count = 0
    inst.visible = false
    inst.frustumCulled = false
    inst.matrixAutoUpdate = false
    inst.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(inst)
  }
}
const _instTmp = new T.Object3D()
const _boltTarget = new V()
const _swipePool = [],
  _pathPool = [],
  _wavePool = []
function releaseEnemyExtras(n) {
  if (n.swipe) {
    n.swipe.removeFromParent()
    n.swipe.visible = false
    _swipePool.push(n.swipe)
    n.swipe = null
  }
  if (n.path) {
    n.path.removeFromParent()
    n.path.visible = false
    _pathPool.push(n.path)
    n.path = null
  }
}
function releaseHazard(h) {
  if (h.wave) {
    h.obj.removeFromParent()
    h.obj.visible = false
    _wavePool.push(h.obj)
  } else if (h.obj?.removeFromParent) {
    h.obj.removeFromParent()
  }
}
function disposeEnemyPools() {
  for (const s of _swipePool) s.geometry.dispose()
  _swipePool.length = 0
  for (const p of _pathPool) p.dispose()
  _pathPool.length = 0
  for (const w of _wavePool) w.geometry.dispose()
  _wavePool.length = 0
}
function syncEnemyInstances() {
  if (!_hasEnemyInst) return
  const show = state !== 'menu'
  if (!show || (!actors.length && !hazards.length)) {
    enemyShadowInst.visible =
      enemyHpBackInst.visible =
      enemyHpFillInst.visible =
      enemyChargeOutInst.visible =
      enemyChargeFillInst.visible =
      boltOuterInst.visible =
      boltInnerInst.visible =
        false
    enemyShadowInst.count =
      enemyHpBackInst.count =
      enemyHpFillInst.count =
      enemyChargeOutInst.count =
      enemyChargeFillInst.count =
      boltOuterInst.count =
      boltInnerInst.count =
        0
    return
  }
  let actorCount = 0,
    chargeCount = 0
  const px = player.x,
    pz = player.z
  for (let i = 0; i < actors.length && actorCount < MAX_ACTORS_INST; i++) {
    const n = actors[i]
    const pos = n.obj.position
    const rigY = n.rig.position.y
    const yaw = n.obj.rotation.y
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw)
    const rx = n.rig.scale.x,
      ry = n.rig.scale.y,
      rz = n.rig.scale.z
    // Shadow disk under enemy rig
    const shX = 0.14 * rx,
      shZ = -0.1 * rz
    _instTmp.position.set(pos.x + shX * cy + shZ * sy, rigY + 0.024 * ry, pos.z - shX * sy + shZ * cy)
    _instTmp.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ')
    _instTmp.scale.set(n.type.r * 1.38 * rx, n.type.r * 0.91 * rz, 1)
    _instTmp.updateMatrix()
    enemyShadowInst.setMatrixAt(actorCount, _instTmp.matrix)

    // Player-facing HP bar backing & fill
    const faceYaw = Math.atan2(px - pos.x, pz - pos.z)
    const fcy = Math.cos(faceYaw),
      fsy = Math.sin(faceYaw)
    const my = rigY + n.markerY * ry
    _instTmp.position.set(pos.x, my, pos.z)
    _instTmp.rotation.set(0, faceYaw, 0, 'YXZ')
    _instTmp.scale.set(0.72 * rx, 0.097 * ry, 0.03 * rz)
    _instTmp.updateMatrix()
    enemyHpBackInst.setMatrixAt(actorCount, _instTmp.matrix)

    const hpW = (0.65 * n.hp) / n.type.hp
    const hpOffX = ((hpW - 0.65) / 2) * rx
    const hpOffZ = 0.019 * rz
    _instTmp.position.set(pos.x + hpOffX * fcy + hpOffZ * fsy, my, pos.z - hpOffX * fsy + hpOffZ * fcy)
    _instTmp.scale.set(Math.max(0.0001, hpW * rx), 0.052 * ry, 0.01 * rz)
    _instTmp.updateMatrix()
    enemyHpFillInst.setMatrixAt(actorCount, _instTmp.matrix)
    enemyHpFillInst.setColorAt(actorCount, n.type.colorObj)

    // Converging charge pointers above HP bar
    if (n.charge.visible && chargeCount + 1 < MAX_ACTORS_INST * 2) {
      const gap = n.charge.gap * rx
      const cyArrow = my + 0.15 * ry
      const czOut = 0.02 * rz
      const czFill = czOut + 0.004 * 0.145 * rz
      for (let s = -1; s <= 1; s += 2) {
        const ax = s * gap
        _instTmp.position.set(pos.x + ax * fcy + czOut * fsy, cyArrow, pos.z - ax * fsy + czOut * fcy)
        _instTmp.rotation.set(0, faceYaw, s > 0 ? Math.PI : 0, 'YXZ')
        _instTmp.scale.set(0.145 * rx, 0.145 * ry, 1)
        _instTmp.updateMatrix()
        enemyChargeOutInst.setMatrixAt(chargeCount, _instTmp.matrix)

        const ix = ax + (s > 0 ? 0.045 : -0.045) * 0.145 * rx
        _instTmp.position.set(pos.x + ix * fcy + czFill * fsy, cyArrow, pos.z - ix * fsy + czFill * fcy)
        _instTmp.scale.set(0.145 * 0.65 * rx, 0.145 * 0.65 * ry, 1)
        _instTmp.updateMatrix()
        enemyChargeFillInst.setMatrixAt(chargeCount, _instTmp.matrix)
        enemyChargeFillInst.setColorAt(chargeCount, n.type.colorObj)
        chargeCount++
      }
    }
    actorCount++
  }
  enemyShadowInst.count = enemyHpBackInst.count = enemyHpFillInst.count = actorCount
  enemyShadowInst.visible = enemyHpBackInst.visible = enemyHpFillInst.visible = actorCount > 0
  if (actorCount > 0) {
    enemyShadowInst.instanceMatrix.needsUpdate = true
    enemyHpBackInst.instanceMatrix.needsUpdate = true
    enemyHpFillInst.instanceMatrix.needsUpdate = true
    if (enemyHpFillInst.instanceColor) enemyHpFillInst.instanceColor.needsUpdate = true
  }
  enemyChargeOutInst.count = enemyChargeFillInst.count = chargeCount
  enemyChargeOutInst.visible = enemyChargeFillInst.visible = chargeCount > 0
  if (chargeCount > 0) {
    enemyChargeOutInst.instanceMatrix.needsUpdate = true
    enemyChargeFillInst.instanceMatrix.needsUpdate = true
    if (enemyChargeFillInst.instanceColor) enemyChargeFillInst.instanceColor.needsUpdate = true
  }

  let boltCount = 0
  for (let i = 0; i < hazards.length && boltCount < MAX_BOLTS_INST; i++) {
    const h = hazards[i]
    if (h.wave) continue
    const pos = h.obj.position
    _instTmp.position.copy(pos)
    _boltTarget.copy(pos).add(h.dir)
    _instTmp.lookAt(_boltTarget)
    _instTmp.scale.set(0.184, 0.184, 0.42)
    _instTmp.updateMatrix()
    boltOuterInst.setMatrixAt(boltCount, _instTmp.matrix)
    boltOuterInst.setColorAt(boltCount, h.color)

    const invLen = 1 / Math.max(1e-6, h.dir.length())
    _instTmp.position.set(
      pos.x + h.dir.x * invLen * 0.24,
      pos.y + h.dir.y * invLen * 0.24,
      pos.z + h.dir.z * invLen * 0.24,
    )
    _instTmp.scale.set(0.11, 0.11, 0.21)
    _instTmp.updateMatrix()
    boltInnerInst.setMatrixAt(boltCount, _instTmp.matrix)
    boltCount++
  }
  boltOuterInst.count = boltInnerInst.count = boltCount
  boltOuterInst.visible = boltInnerInst.visible = boltCount > 0
  if (boltCount > 0) {
    boltOuterInst.instanceMatrix.needsUpdate = true
    if (boltOuterInst.instanceColor) boltOuterInst.instanceColor.needsUpdate = true
    boltInnerInst.instanceMatrix.needsUpdate = true
  }
}
const lungeDistance = 16.5
const braceTime = 1.05
const swipeLock = 0.17
const pounceSpeed = 13
// The same 120° sector is used for the warning and the actual swipe.
const swipeGeo = new T.RingGeometry(0.92, 1, 28, 1, (-5 * Math.PI) / 6, (2 * Math.PI) / 3)
const swipeRange = 2.15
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
const _ensTo = new V(),
  _spawnDir = new V(),
  _spawnPred = new V(),
  _spawnZone = new V(),
  _spawnCand = new V(),
  _advDir = new V(),
  _advIntended = new V(),
  _advSide = new V(),
  _swipeFrom = new V(),
  _swipeTo = new V(),
  _hurtVec = new V(),
  _warnP = new V()
function ensureSpawnSlot(now, cap) {
  if (actors.length < cap) return true
  // A fast lap can leave older waves on the far side of the arena.
  // Recycle a distant, idle, off-screen enemy only after it has had time in play.
  let distant,
    farSq = Math.max(32, radius * 0.95) ** 2
  for (let i = 0; i < actors.length; i++) {
    const n = actors[i]
    if (n.fire !== null || now < n.rush || now - n.born < 4) continue
    const dx = n.obj.position.x - player.x,
      dz = n.obj.position.z - player.z
    if (dx * forward.x + dz * forward.z >= 0) continue
    const dSq = dx * dx + dz * dz
    if (dSq > farSq) {
      farSq = dSq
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
  const pHeights = typeof pillarHeights !== 'undefined' ? pillarHeights : null
  // Keep the opening cue directly ahead for an immediate first-beat sightline.
  if (serial === 0) {
    let best = -Infinity
    for (let j = 0; j < 20; j++) {
      const a = (j % 2 ? 1 : -1) * Math.ceil(j / 2) * 0.34
      const ca = Math.cos(a),
        sa = Math.sin(a)
      const ax = forward.x * ca + side.x * sa,
        az = forward.z * ca + side.z * sa
      const lead = Math.max(0, velocity.x * ax + velocity.z * az) * 0.23
      const distStep = 9 + depth * 1.6 + lead
      _spawnCand.set(player.x + ax * distStep, 0, player.z + az * distStep)
      _spawnCand.clampLength(0, radius - 1)
      const dx = _spawnCand.x - player.x,
        dz = _spawnCand.z - player.z
      const dist = Math.hypot(dx, dz)
      if (dist < 6) continue
      let blocked = false
      for (let pi = 0; pi < pillars.length; pi++) {
        const p = pillars[pi]
        const px = _spawnCand.x - p.x,
          pz = _spawnCand.z - p.z
        if (px * px + pz * pz < 1.65 * 1.65) {
          blocked = true
          break
        }
      }
      if (blocked) continue
      _spawnDir.set(dx / dist, 0, dz / dist)
      for (let pi = 0; pi < pillars.length; pi++) {
        const p = pillars[pi]
        if (distanceToBody(camera.position, _spawnDir, p, 1.05, 2.57, pHeights ? pHeights[pi] : ground(p)) < dist) {
          blocked = true
          break
        }
      }
      if (blocked) continue
      let spacing = 4
      for (let ai = 0; ai < actors.length; ai++) {
        const ap = actors[ai].obj.position
        const d = Math.hypot(ap.x - _spawnCand.x, ap.z - _spawnCand.z)
        if (d < spacing) spacing = d
      }
      const quality = spacing - j * 0.42
      if (quality > best) {
        pos.copy(_spawnCand)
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
  _spawnPred.copy(player).addScaledVector(velocity, 0.25)
  const flankSign = serial % 2 ? -1 : 1
  const zoneAngle = serial * GOLDEN_ANGLE + bearing * 0.45
  const radialSeed = (serial * 0.61803398875 + depth * 0.29) % 1
  const zoneR = maxR * Math.sqrt(0.12 + 0.84 * radialSeed)
  _spawnZone.set(Math.sin(zoneAngle) * zoneR, 0, -Math.cos(zoneAngle) * zoneR)

  const count = 40
  function evaluate(minPlayerDist, minPredDist) {
    let best = -Infinity
    const crowdCap = radius * 0.58
    const minPlayerSq = minPlayerDist * minPlayerDist
    const minPredSq = minPredDist * minPredDist
    for (let j = 0; j < count; j++) {
      const frac = (j + 0.5) / count
      const a = zoneAngle + j * GOLDEN_ANGLE
      const r = maxR * Math.sqrt(0.05 + 0.93 * frac)
      const cx = Math.sin(a) * r,
        cz = -Math.cos(a) * r
      const dx = cx - player.x,
        dz = cz - player.z
      const distSq = dx * dx + dz * dz
      if (distSq < minPlayerSq) continue
      const pdx = cx - _spawnPred.x,
        pdz = cz - _spawnPred.z
      if (pdx * pdx + pdz * pdz < minPredSq) continue
      let nearPillar = false
      for (let pi = 0; pi < pillars.length; pi++) {
        const p = pillars[pi]
        const px = cx - p.x,
          pz = cz - p.z
        if (px * px + pz * pz < 1.65 * 1.65) {
          nearPillar = true
          break
        }
      }
      if (nearPillar) continue

      const dist = Math.sqrt(distSq)
      const invD = 1 / dist
      _spawnDir.set(dx * invD, 0, dz * invD)
      const facing = _spawnDir.x * forward.x + _spawnDir.z * forward.z
      let clearLos = true
      for (let pi = 0; pi < pillars.length; pi++) {
        const p = pillars[pi]
        if (distanceToBody(camera.position, _spawnDir, p, 1.05, 2.57, pHeights ? pHeights[pi] : ground(p)) < dist) {
          clearLos = false
          break
        }
      }

      let nearestSq = radius * radius
      for (let ai = 0; ai < actors.length; ai++) {
        const ap = actors[ai].obj.position
        const ax = ap.x - cx,
          az = ap.z - cz
        const dSq = ax * ax + az * az
        if (dSq < nearestSq) nearestSq = dSq
      }
      const nearest = Math.sqrt(nearestSq)
      let score = Math.min(nearest, crowdCap) * 0.42
      if (nearest < 7) score -= (7 - nearest) * 1.4

      score -= Math.abs(dist - targetDist) * 0.18
      if (dist > maxDist) score -= (dist - maxDist) * 0.55

      if (early) {
        score += facing * 5.5 + (_spawnDir.x * side.x + _spawnDir.z * side.z) * flankSign * 3.0
        if (clearLos) score += 2.2
      } else {
        score -= Math.hypot(cx - _spawnZone.x, cz - _spawnZone.z) * 0.14
        if (clearLos) score += 1.0
      }

      score += Math.min(5, groundAt(cx, cz)) * profile.highGround * 0.45

      if (score > best) {
        pos.set(cx, 0, cz)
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
  const charge = { visible: false, gap: 0.4 }
  let swipe
  if (name === 'Runner') {
    swipe = _swipePool.pop()
    if (swipe) {
      swipe.material = type.signal
      swipe.position.set(0, 0.17, 0)
      swipe.scale.set(swipeRange, swipeRange, 1)
      swipe.visible = false
      rig.add(swipe)
    } else {
      swipe = mesh(rig, swipeGeo.clone(), type.signal, 0, 0.17, 0, swipeRange, swipeRange, 1)
      swipe.rotation.x = -Math.PI / 2
      swipe.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
      swipe.frustumCulled = false
      swipe.visible = false
    }
  }
  let path
  if (name === 'Charger') {
    path = _pathPool.pop()
    if (path) {
      path.visible = false
      path.count = 0
      rig.add(path)
    } else {
      path = new T.InstancedMesh(cube, amber, lungeDistance * 2)
      path.frustumCulled = path.visible = false
      path.instanceMatrix.setUsage(T.DynamicDrawUsage)
      rig.add(path)
    }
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
    markerY: type.h + 0.16,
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
    bottom: rig.position.y,
  }
  actors.push(n)
  return n
}
function hurt(n, now, text) {
  if (now < invulnerable) return
  invulnerable = now + 0.72
  hurtUntil = now + 0.32
  _hurtVec.set(player.x - n.x, 0, player.z - n.z).normalize()
  velocity.addScaledVector(_hurtVec, 6)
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
    let obj = _wavePool.pop()
    const mat = n.id === 'lock' ? amber : glow
    if (obj) {
      obj.material = mat
      obj.position.set(pos.x, 0.12, pos.z)
      obj.scale.set(0.2, 0.2, 1)
      obj.visible = true
      scene.add(obj)
    } else {
      const geo = waveGeo.clone()
      geo.attributes.position.setUsage(T.DynamicDrawUsage)
      obj = mesh(scene, geo, mat, pos.x, 0.12, pos.z, 0.2, 0.2, 1)
      obj.frustumCulled = false
      obj.rotation.x = -Math.PI / 2
    }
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
  const boltColor = n.id ? n.type.colorObj : drone ? plasmaColor : glowColor
  function bolt(start, dir) {
    hazards.push({
      obj: { position: start.clone(), removeFromParent() {} },
      start: now,
      dir: dir.multiplyScalar(speed * level.speed * boltPace),
      color: boltColor,
    })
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
function updateHazards(dt, now, renderVisuals = true) {
  const pHeights = typeof pillarHeights !== 'undefined' ? pillarHeights : null
  const pRadSq = 1.07 * 1.07
  const hitRadSq = 0.52 * 0.52
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i],
      pos = h.obj.position
    let dead = now - h.start > 4
    if (h.wave) {
      const waveRadius = (now - h.start) * h.speed * level.speed
      const distance = Math.hypot(pos.x - player.x, pos.z - player.z)
      if (
        h.previous <= distance + 0.34 &&
        waveRadius >= distance - 0.34 &&
        height - ground(player) < 0.36
      )
        hurt(pos, now, 'SHOCKWAVE')
      h.previous = waveRadius
      dead = waveRadius > h.range
      if (!dead && renderVisuals) {
        h.obj.scale.set(waveRadius, waveRadius, 1)
        fitRingToFloor(h.obj, pos, 0, 0)
      }
    } else {
      pos.x += h.dir.x * dt
      pos.y += h.dir.y * dt
      pos.z += h.dir.z * dt
      if (!dead) {
        if (pos.y < groundAt(pos.x, pos.z)) {
          dead = true
        } else {
          for (let pi = 0; pi < pillars.length; pi++) {
            const p = pillars[pi]
            const dx = pos.x - p.x,
              dz = pos.z - p.z
            if (dx * dx + dz * dz < pRadSq && pos.y < (pHeights ? pHeights[pi] : ground(p)) + 2.57) {
              dead = true
              break
            }
          }
        }
      }
      if (!dead && pos.y > height - 0.15 && pos.y < camera.position.y + 0.27) {
        const dx = pos.x - player.x,
          dz = pos.z - player.z
        if (dx * dx + dz * dz < hitRadSq) {
          hurt(pos, now, 'BOLT')
          dead = true
        }
      }
    }
    if (dead) {
      releaseHazard(h)
      hazards.splice(i, 1)
    }
  }
}
function steer(n, direction, dist) {
  const pos = n.obj.position
  const px = pos.x,
    pz = pos.z
  // Steer around cover on a stable side, and separate nearby runners.
  for (let i = 0; i < pillars.length; i++) {
    const pillar = pillars[i]
    const ox = pillar.x - px,
      oz = pillar.z - pz
    const along = ox * direction.x + oz * direction.z
    if (along < 0 || along > 3 || along > dist) continue
    const cross = direction.x * oz - direction.z * ox
    if (Math.abs(cross) < 1.55) {
      const sign = Math.abs(cross) < 0.01 ? n.turn : cross > 0 ? 1 : -1
      const scale = sign * 2.3
      const dx = direction.x,
        dz = direction.z
      direction.x = dx + dz * scale
      direction.z = dz - dx * scale
    }
  }
  for (let i = 0; i < actors.length; i++) {
    const other = actors[i]
    if (n === other) continue
    const gx = px - other.obj.position.x,
      gz = pz - other.obj.position.z
    const lenSq = gx * gx + gz * gz
    if (lenSq < 1.15 && lenSq > 0) {
      const scale = 0.84 / Math.sqrt(lenSq)
      direction.x += gx * scale
      direction.z += gz * scale
    }
  }
}
// A runner can only hit on release. The player can leave the arc, jump
// over it, or put cover between themselves and the attack.
function swipe(n, now, dir, dist) {
  const pos = n.obj.position
  const y = ground(pos)
  if (dist > swipeRange || (dist > 0.01 && n.locked.dot(dir) < 0.5)) return
  if (height - y > 1.18 || y - height > 1.45) return
  _swipeFrom.set(pos.x, y + 0.88, pos.z)
  _swipeTo.set(player.x - _swipeFrom.x, height + 0.75 - _swipeFrom.y, player.z - _swipeFrom.z)
  const length = _swipeTo.length()
  if (length > 0) _swipeTo.divideScalar(length)
  if (obstruction(_swipeFrom, _swipeTo, length) >= length)
    hurt(pos, now, (n.type.name || n.name).toUpperCase())
}

// Align each dash mark with the actual slope, ending at cover or the rim.
// The heading tracks early movement and freezes before the attack beat.
function warnCharge(n) {
  const pos = n.obj.position
  _warnP.copy(pos)
  let prev = n.bottom,
    count = 0
  const maxRSq = (radius - n.type.r) ** 2
  const pLimSq = (1.07 + n.type.r) ** 2
  for (let i = 0; i < lungeDistance * 2; i++) {
    _warnP.x += n.locked.x * 0.5
    _warnP.z += n.locked.z * 0.5
    if (_warnP.x * _warnP.x + _warnP.z * _warnP.z > maxRSq) break
    let hitPillar = false
    for (let pi = 0; pi < pillars.length; pi++) {
      const c = pillars[pi]
      const dx = _warnP.x - c.x,
        dz = _warnP.z - c.z
      if (dx * dx + dz * dz < pLimSq) {
        hitPillar = true
        break
      }
    }
    if (hitPillar) break
    const y = groundAt(_warnP.x, _warnP.z),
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

function advance(n, dt, now, timing = playhead(now), renderVisuals = true) {
  const { obj, body, type, name, id } = n,
    pos = obj.position
  _advDir.set(player.x - pos.x, 0, player.z - pos.z)
  const dist = Math.hypot(_advDir.x, _advDir.z)
  if (dist > 0) {
    _advDir.x /= dist
    _advDir.z /= dist
  }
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
    obj.rotation.y = Math.atan2(_advDir.x, _advDir.z)
  if (drone) {
    const cruise = clamp(height - ground(pos) + 0.95, 3.12, 7.6)
    n.altitude += (cruise - n.altitude) * (1 - Math.exp(-dt * 3.2))
    body.position.y = n.altitude + 0.46 * Math.sin((phase * tau) / 8) * n.turn + 0.09 * accent
    body.rotation.z = 0.18 * Math.sin((phase * tau) / 4) * n.turn
    n.markerY = body.position.y + type.h / 2 + 0.19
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
      if (!n.locked) n.locked = new V()
      if (dist) n.locked.copy(_advDir)
      else n.locked.set(Math.sin(obj.rotation.y), 0, Math.cos(obj.rotation.y))
    }
  }
  if (
    (charger || runner) &&
    n.fire !== null &&
    n.fire - chartTime > (runner ? swipeLock : 0.35) &&
    dist > 0.01
  ) {
    if (id === 'merge' && n.fire - chartTime <= braceTime) {
      const mScale = dt * n.turn * 5.2
      _advSide.set(_advDir.z * mScale, 0, -_advDir.x * mScale)
      moveBody(pos, _advSide, type.r)
      _advDir.set(player.x - pos.x, 0, player.z - pos.z).normalize()
    }
    n.locked.copy(_advDir)
    obj.rotation.y = Math.atan2(_advDir.x, _advDir.z)
  }
  if (n.fire !== null && chartTime >= n.fire) {
    n.released = now
    let echo = null
    if (runner) {
      swipe(n, now, _advDir, dist)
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
    n.charge.gap = 0.08 + 0.32 * clamp(remaining / n.lead, 0, 1)
  }
  const rushing = now < n.rush
  let speed = type.speed * level.speed * pace
  if (rushing) {
    _advDir.copy(n.locked)
    speed = lungeDistance / n.rushSpan
  } else if (now < n.stunned || (charging && !runner && remaining <= braceTime)) speed = 0
  else {
    // Alternate sharp steps with a catch on the offbeat. The cosine has
    // zero average so a higher BPM doesn't make enemies travel faster.
    speed *= 1 + (ranged || charger ? 0.92 : heavy ? 0.68 : 0.42) * accent
    speed *= 1 + 0.85 * rise(dist, 15, 32)
    if (id === 'coffee') speed *= 0.83 + 1.15 * (timing.bassHit || 0)
    if (id === 'scope' && dist > 2) {
      const weave = Math.cos(phase * Math.PI) * 1.25 * n.turn
      const dx = _advDir.x,
        dz = _advDir.z
      _advDir.set(dx + dz * weave, 0, dz - dx * weave).normalize()
    }
    if (ranged && dist < 11) {
      const strafe = Math.floor(phase / 4) % 2 ? -n.turn : n.turn
      const dx = _advDir.x,
        dz = _advDir.z
      const rad = dist < 6 ? -0.7 : 0.08
      _advDir.set(dx * rad + dz * strafe, 0, dz * rad - dx * strafe).normalize()
    }
    if (!drone) steer(n, _advDir, dist)
    if (runner) {
      if (remaining <= swipeLock) {
        _advDir.copy(n.locked)
        if (id === 'coffee') speed = pounceSpeed
      }
      // Stop at striking distance during a wind-up or a drum break.
      if (dt > 0) speed = Math.min(speed, Math.max(0, dist - 1.55) / dt)
    }
  }
  _advDir.setLength(speed * dt)
  if (rushing) _advIntended.set(pos.x + _advDir.x, 0, pos.z + _advDir.z)
  if (drone) {
    pos.add(_advDir).clampLength(0, radius - 1)
    n.rig.position.y = ground(pos)
  } else {
    // Collision resolution already samples the floor at the final position.
    n.rig.position.y = moveBody(pos, _advDir, type.r)
  }
  if (rushing) {
    const blocked = pos.distanceToSquared(_advIntended) > 1e-8
    const dxp = pos.x - player.x,
      dzp = pos.z - player.z
    const connected = dxp * dxp + dzp * dzp < 1.02 * 1.02 && Math.abs(height - n.rig.position.y) < 1.06
    if (connected) hurt(pos, now, (type.name || name).toUpperCase())
    if (blocked || connected || now + dt >= n.rush) {
      n.rush = 0
      n.stunned = now + (blocked ? 0.65 : connected ? 0.4 : 0.18)
    }
  }
  n.bottom = n.rig.position.y + (drone ? body.position.y - type.h / 2 : 0)
  if (!renderVisuals) return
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
    const pivots = getJoints(body)
    if (name === 'Shooter' && recoil) pivots.get('trunk').rotation.x -= 0.26 * recoil
    if (heavy && (charging || recoil)) {
      const raise = charging ? clamp((n.fire - chartTime) / 0.14, 0, 1) : 0
      pivots.get('arm-1').rotation.x = -2.4 * raise
      pivots.get('arm1').rotation.x = -2.4 * raise
      pivots.get('trunk').rotation.x += 0.78 * (charging ? 1 - raise : recoil)
    }
  }
}
