// Each instrument keeps its own recovery when the player switches.
const arsenal = [
  {
    name: 'Echo',
    model: 'Pistol',
    role: 'Sonic pistol',
    detail: 'Single precision shots',
    delay: 0.118,
    color: 0x13ffe0,
  },
  {
    name: 'Pitchfork',
    model: 'Fork',
    role: 'Tuning fork',
    detail: 'Sweep a 4 m arc',
    delay: 0.32,
    color: 0xffbc2b,
  },
  {
    name: 'Sub Bass',
    model: 'Sub',
    role: 'Bass cannon',
    detail: 'Blast a 5 m radius',
    delay: 0.78,
    color: 0xff3055,
  },
]
const weapon = group(camera)
let selected = 0
function equip(id) {
  selected = id
  arsenal.forEach((gun, i) => {
    gun.mesh.visible = i === id
    gun.button.setAttribute('aria-pressed', i === id)
  })
  const gun = arsenal[id]
  $('#instrument').textContent = gun.role + '   /   ' + gun.detail
  $('#equipped').textContent = id + 1 + '   ' + gun.name
}
arsenal.forEach((gun, i) => {
  gun.mesh = fromStudio(studio.models[gun.model])
  gun.fired = -10
  weapon.add(gun.mesh)
  const button = (gun.button = document.createElement('button'))
  button.title = gun.role + ' — ' + gun.detail
  button.textContent = i + 1 + '   ' + gun.name
  button.onclick = () => equip(i)
  $('#loadout').append(button)
})
equip(0)

function obstruction(origin, ray, limit) {
  for (const p of pillars)
    limit = Math.min(limit, distanceToBody(origin, ray, p, 1, 2.57, ground(p)))
  const below = (d) => origin.y + ray.y * d < groundAt(origin.x + ray.x * d, origin.z + ray.z * d)
  for (let d = 0.075; d < limit; d += 0.15) {
    if (!below(d)) continue
    // Keep floor blasts on the exposed side of the ramp so their own
    // line-of-sight checks don't start underground.
    let near = Math.max(0, d - 0.15),
      far = d
    for (let i = 0; i < 6; i++) {
      const mid = (near + far) / 2
      if (below(mid)) far = mid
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
  const torso = pos.clone().setY(n.bottom + n.type.h / 2).sub(origin)
  const reach = torso.length()
  return reach <= range && obstruction(origin, torso.normalize(), reach) >= reach
}

const soundWaves = []
const circleGeo = new T.RingGeometry(0.947, 1, 64)
const arcGeo = new T.RingGeometry(0.92, 1, 60, 1, -Math.PI / 3, (Math.PI * 2) / 3)
function emitWave(position, orientation, color, scale, now, duration, arc = false) {
  const material = new T.MeshBasicMaterial({
    color,
    transparent: true,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const ring = mesh(scene, arc ? arcGeo : circleGeo, material, ...position, 0.01, 0.01, 1)
  ring.quaternion.copy(orientation)
  soundWaves.push({ ring, scale, now, duration })
}
function animateWaves(now) {
  for (let i = soundWaves.length - 1; i >= 0; i--) {
    const { ring, scale, now: start, duration } = soundWaves[i]
    const fraction = (now - start) / duration
    if (fraction >= 1 || fraction < 0) {
      ring.removeFromParent()
      ring.material.dispose()
      soundWaves.splice(i, 1)
      continue
    }
    const size = scale * (1 - (1 - fraction) ** 3)
    ring.scale.set(size, size, 1)
    ring.material.opacity = 1 - fraction
  }
}
function shoot() {
  const now = songTime(),
    gun = arsenal[selected]
  if (now - lastShot < 0.118 || now - gun.fired < gun.delay) return
  lastShot = gun.fired = now
  kick = 1
  const ray = camera.getWorldDirection(new V()),
    origin = camera.position
  const tier = grade(now),
    hits = []
  if (selected === 1) {
    for (const n of actors) if (inReach(n, origin, 4, ray)) hits.push([n, 2])
    const rotation = camera.quaternion
      .clone()
      .multiply(new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2, 0, Math.PI / 2)))
    emitWave(
      origin.clone().addScaledVector(new V(0, -0.38, 0).applyQuaternion(camera.quaternion), 1),
      rotation,
      gun.color,
      4,
      now,
      0.21,
      true,
    )
    sound(740)
    sound(1110)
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
    const point = origin.clone().addScaledVector(ray, Math.max(0, range - 0.04))
    if (selected === 0) {
      if (target) hits.push([target, 1])
      const muzzle = weapon.localToWorld(new V(0, 0, -0.25))
      emitWave(muzzle, camera.quaternion, gun.color, 0.215, now, 0.12)
      sound(168)
    } else {
      point.y = Math.max(point.y, ground(point) + 0.12)
      for (const n of actors) {
        if (n === target) hits.push([n, 2])
        else if (inReach(n, point, 5)) hits.push([n, 1])
      }
      for (const angle of [0, Math.PI / 3, -Math.PI / 3]) {
        const rotation = camera.quaternion
          .clone()
          .multiply(new T.Quaternion().setFromAxisAngle(new V(1, 0, 0), angle))
        emitWave(point, rotation, gun.color, 5, now, 0.38)
      }
      sound(89)
      sound(55)
    }
  }
  if (!hits.length) return
  const base = [100, 200, 350][tier] * hits.length
  let bonus = 0
  for (const [target, power] of hits) {
    target.hp -= power * (tier + 1)
    target.hitAt = now
    if (target.hp <= 0) {
      bonus += Math.max(0, Math.round(200 * (1 - (now - target.born) / 3)))
      kills++
      shatter(target, now)
      remove(target)
    }
  }
  if (tier) beatHits++
  points += base + bonus
  speedScore += bonus
  sound([275, 590, 950][tier])
  let msg = ['HIT', 'CLOSE  ×2 DMG', 'PERFECT  ×3 DMG'][tier] + '  +' + base
  if (hits.length > 1) msg += '   /   ' + hits.length + ' TARGETS'
  if (bonus) msg += '   /   SPEED +' + bonus
  feedback(msg)
}
function poseWeapon(t, menu) {
  const gun = arsenal[selected],
    fork = selected === 1,
    sub = selected === 2
  if (menu) {
    // Present the selected instrument in profile above the selector.
    weapon.scale.setScalar(fork ? 0.28 : sub ? 0.44 : 0.62)
    weapon.position.set(
      0.124 * camera.aspect + (fork ? -0.015 : 0.07),
      fork ? -0.162 : -0.08,
      -0.62,
    )
    weapon.rotation.set(0.16, fork ? 0.2 : 1.04 + 0.08 * Math.sin(t * 1.6), fork ? -0.99 : -0.12)
    return
  }
  const elapsed = t - gun.fired
  const recoil = clamp(1 - elapsed / (sub ? 0.29 : 0.15), 0, 1)
  const sweep = fork ? Math.sin(Math.PI * clamp(elapsed / 0.31, 0, 1)) : 0
  const roll = state === 'play' && t < slideUntil ? 0.42 : 0
  const x = Math.min(0.24, 0.125 * camera.aspect)
  weapon.scale.setScalar(fork ? 0.56 : sub ? 0.72 : 0.91)
  weapon.position.set(
    x - sweep * 0.34,
    (fork ? -0.28 : -0.19) + 0.003 * Math.sin(t * 4) + 0.02 * recoil,
    -0.39 + 0.045 * recoil,
  )
  weapon.rotation.set(
    fork ? -0.83 - sweep * 0.6 : 0.14 + recoil * 0.24,
    0.24,
    fork ? -0.3 + 1.24 * sweep - roll : -0.12 - roll,
  )
  $('#recovery').style.transform = 'scaleX(' + clamp(elapsed / gun.delay, 0, 1) + ')'
}
