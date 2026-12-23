const casting = (() => {
  const ids = Object.keys(playerModels)
  const secrets = ['miku', 'teto']
  const key = 'second-shift.players.v1'
  const unlocked = new Set(ids.filter((id) => !secrets.includes(id)))
  let preferred = 'pager',
    model,
    shade
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    for (const id of secrets) if (saved?.unlocked?.includes(id)) unlocked.add(id)
    if (unlocked.has(saved?.selected)) preferred = saved.selected
  } catch {}
  const label = (id) => id[0].toUpperCase() + id.slice(1)
  function guests(name) {
    const matches = name.toLowerCase().match(/miku|teto|\btito\b/g) ?? []
    return matches.map((s) => (s === 'tito' ? 'teto' : s))
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({ selected: preferred, unlocked: [...unlocked] }))
    } catch {}
  }

  // This part of the arena is flat on every map. Project the posed mesh
  // onto the pad in the direction of the key light, only in the menu.
  const base = group(hero)
  base.scale.set(0.84, 1, 0.84)
  mesh(base, new T.CylinderGeometry(0.85, 0.89, 0.075, 72), ink, 0, 0.044, 0, 1, 1, 1)
  const rim = solid(0x15dfed)
  mesh(base, new T.CylinderGeometry(0.86, 0.87, 0.018, 72), rim, 0, 0.048, 0, 1, 1, 1)
  const floor = solid(0xc9dcea)
  const disc = mesh(base, new T.CircleGeometry(0.81, 72), floor, 0, 0.083, 0, 1, 1, 1)
  disc.rotation.x = -Math.PI / 2
  const strip = mesh(base, new T.RingGeometry(0.72, 0.735, 72), rim, 0, 0.084, 0, 1, 1, 1)
  strip.rotation.x = -Math.PI / 2
  // The spotlight projects onto y = 0.085. Keep the contact points
  // fixed and foreshorten hair and hands towards the centre of the pad.
  const projection = (falloff) =>
    new T.Matrix4().set(
      1,
      0.14,
      0,
      0,
      0,
      0.085 * falloff,
      0,
      0.085,
      0,
      -0.14,
      1,
      0,
      0,
      falloff,
      0,
      1,
    )
  const castMaterial = solid(0x8cabc8)
  const lockedMaterial = solid(0x05070c)
  const playerCache = new Map()
  let shadowProjection, halfWidth
  const steps = ids.map(() => {
    const tick = document.createElement('i')
    $('#playerSteps').append(tick)
    return tick
  })
  function show(id) {
    const locked = !unlocked.has(id)
    if (model?.name === id && model.userData.locked === locked) return
    if (model) hero.remove(model, shade)
    let entry = playerCache.get(id)
    if (!entry) {
      const m = playerMesh(id)
      m.geometry.computeBoundingBox()
      const { min, max } = m.geometry.boundingBox
      // Reserve room for the ends of the tails at the widest point of their swing.
      const tails = !!m.skeleton.getBoneByName('Tail0_L')
      const hw = Math.max(-min.x, max.x) + (tails ? 0.13 : 0.03)
      const sp = projection(tails ? 1.55 : 0.42)
      m.position.y = 0.086 - min.y
      const s = new T.SkinnedMesh(m.geometry, castMaterial)
      s.bindMode = T.DetachedBindMode
      s.bind(m.skeleton, m.bindMatrix)
      s.morphTargetInfluences = m.morphTargetInfluences
      s.frustumCulled = false
      s.matrixAutoUpdate = false
      entry = { model: m, shade: s, halfWidth: hw, shadowProjection: sp, baseMaterial: m.material }
      playerCache.set(id, entry)
    }
    model = entry.model
    shade = entry.shade
    halfWidth = entry.halfWidth
    shadowProjection = entry.shadowProjection
    model.userData.locked = locked
    model.material = locked ? lockedMaterial : entry.baseMaterial
    hero.add(model, shade)
    $('#playerName').textContent = locked ? '???' : label(id)
    $('#mystery').hidden = !locked
    $('#playerPicker').title = locked ? 'Import a track with this singer’s name to unlock' : ''
    steps.forEach((s, i) => s.classList.toggle('current', ids[i] === id))
  }
  function cycle(step) {
    const id = ids[(ids.indexOf(model.name) + ids.length + step) % ids.length]
    show(id)
    if (unlocked.has(id)) {
      preferred = id
      save()
    }
  }
  $('#prevPlayer').onclick = () => cycle(-1)
  $('#nextPlayer').onclick = () => cycle(1)
  show(preferred)

  let aim = 0,
    turn = 0
  $('#menu').onpointermove = (e) => {
    aim = e.clientX / innerWidth - 0.5
  }
  $('#menu').onpointerleave = () => {
    aim = 0
  }
  return {
    cycle,
    current: () => model?.name ?? preferred,
    unlock(name, announce = false) {
      const names = guests(name)
      const found = secrets.filter((id) => !unlocked.has(id) && names.includes(id))
      if (!found.length) return
      found.forEach((id) => unlocked.add(id))
      save()
      show(model.name)
      if (announce)
        $('#libraryStatus').textContent += ' Unlocked ' + found.map(label).join(' + ') + '!'
    },
    forSong(song) {
      // An automatic guest or locked preview never changes the saved choice.
      show((song ? guests(song.name) : []).find((id) => unlocked.has(id)) ?? preferred)
    },
    pose(t, timing) {
      const beat = timing ? (1 - (((timing.phase % 1) + 1) % 1)) ** 3 : 0
      turn += (aim - turn) * 0.065
      const narrow = innerWidth <= innerHeight
      // Leave space for wide silhouettes between the library and setup
      // controls. The portrait layout has more horizontal room per player.
      const span = narrow ? 0.46 : 0.28
      const fit = halfWidth / (span * Math.tan((camera.fov * Math.PI) / 360))
      const distance = narrow
        ? Math.max(4.65, Math.max(2.85, fit) / camera.aspect)
        : Math.max(2.86, Math.max(3.55, fit) / camera.aspect)
      camera.position.set(-0.18 + turn * 0.28, 1.22, hero.position.z + distance)
      camera.lookAt(hero.position.x, 0.98, hero.position.z)
      model.rotation.y = 0.2 + 0.07 * Math.sin(0.82 * t) + turn * 0.42
      model.animate(t, timing)
      model.updateMatrix()
      shade.matrix
        .makeTranslation(0, -0.086, 0)
        .multiply(model.matrix)
        .premultiply(shadowProjection)
      shade.matrixWorldNeedsUpdate = true
      rim.color.set(arena.spec.accent).multiplyScalar(0.78 + 0.65 * beat)
      floor.color.set(arena.spec.deck).multiplyScalar(0.83 + 0.11 * beat)
      castMaterial.color.copy(floor.color).multiplyScalar(0.53)
    },
    stage(t, mood = 'pause', elapsed = 1) {
      const victory = mood === 'victory'
      const fail = mood === 'fail'
      const sweep = (1 - Math.min(1, Math.max(0, elapsed) / 0.48)) ** 3
      const narrow = innerWidth <= innerHeight
      const span = narrow ? 0.44 : 0.34
      const fit = halfWidth / (span * Math.tan((camera.fov * Math.PI) / 360))
      const distance = narrow
        ? Math.max(4.4, Math.max(2.9, fit) / camera.aspect)
        : Math.max(2.95, Math.max(3.35, fit) / camera.aspect)
      const orbit =
        (victory ? 0.14 * Math.sin(t * 0.85) : fail ? -0.18 : 0.06 * Math.sin(t * 0.5)) +
        sweep * 0.85
      camera.position.set(
        hero.position.x + Math.sin(orbit) * distance,
        (fail ? 1.06 : 1.18) + sweep * 0.32,
        hero.position.z + Math.cos(orbit) * distance,
      )
      camera.lookAt(hero.position.x, fail ? 0.88 : 0.98, hero.position.z)
      model.rotation.y =
        (victory ? 0.16 + 0.14 * Math.sin(t * 1.4) : fail ? -0.1 : 0.22 + 0.05 * Math.sin(t * 0.7))
      model.animate(t, null, mood)
      model.updateMatrix()
      shade.matrix
        .makeTranslation(0, -0.086, 0)
        .multiply(model.matrix)
        .premultiply(shadowProjection)
      shade.matrixWorldNeedsUpdate = true
      const pulse = victory ? (1 - ((t * (128 / 60)) % 1)) ** 3 : 0.15 + 0.1 * Math.sin(t * 2)
      if (fail) {
        rim.color.set(0xff3055).multiplyScalar(0.52 + 0.18 * Math.sin(t * 2.2))
        floor.color.set(arena.spec.deck).multiplyScalar(0.72)
      } else {
        rim.color.set(arena.spec.accent).multiplyScalar(victory ? 0.95 + 0.7 * pulse : 0.82 + 0.2 * pulse)
        floor.color.set(arena.spec.deck).multiplyScalar(victory ? 0.88 + 0.12 * pulse : 0.82)
      }
      castMaterial.color.copy(floor.color).multiplyScalar(0.53)
    },
  }
})()
