// Coordinates and normal packing match art/export_players.py.
function playerMesh(id) {
  const [count, packed] = playerModels[id]
  const raw = atob(packed)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i)
  const data = new DataView(bytes.buffer)
  const positions = new Float32Array(count * 3)
  const normals = new Int8Array(count * 3)
  const colors = new Float32Array(count * 3)
  const color = new T.Color()
  for (let i = 0; i < count; i++) {
    const p = i * 12
    for (let j = 0; j < 3; j++) {
      positions[i * 3 + j] = data.getInt16(p + 2 * j, true) / 10000
      normals[i * 3 + j] = data.getInt8(p + 6 + j)
    }
    color
      .setRGB(bytes[p + 9] / 255, bytes[p + 10] / 255, bytes[p + 11] / 255)
      .convertSRGBToLinear()
      .toArray(colors, i * 3)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(positions, 3))
  geo.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
  geo.setAttribute('color', new T.BufferAttribute(colors, 3))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(bytes.buffer, count * 12), 1))
  const mesh = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.69, fog: false }),
  )
  mesh.name = id
  return mesh
}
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
  const projection = new T.Matrix4().set(
    1,
    0.14,
    0,
    0,
    0,
    0.085 * 0.42,
    0,
    0.085,
    0,
    -0.14,
    1,
    0,
    0,
    0.42,
    0,
    1,
  )
  const castMaterial = solid(0x8cabc8)
  const steps = ids.map(() => {
    const tick = document.createElement('i')
    $('#playerSteps').append(tick)
    return tick
  })
  function show(id) {
    const locked = !unlocked.has(id)
    if (model?.name === id && model.userData.locked === locked) return
    if (model) {
      hero.remove(model, shade)
      model.geometry.dispose()
      model.material.dispose()
    }
    model = playerMesh(id)
    model.userData.locked = locked
    if (locked) {
      model.material.dispose()
      model.material = solid(0x05070c)
    }
    model.geometry.computeBoundingBox()
    model.position.y = 0.086 - model.geometry.boundingBox.min.y
    shade = new T.Mesh(model.geometry, castMaterial)
    shade.matrixAutoUpdate = false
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
      show(guests(song.name).find((id) => unlocked.has(id)) ?? preferred)
    },
    pose(t, timing) {
      const beat = timing ? (1 - (((timing.phase % 1) + 1) % 1)) ** 3 : 0
      turn += (aim - turn) * 0.065
      const narrow = innerWidth <= innerHeight
      camera.position.set(
        -0.18 + turn * 0.28,
        1.22,
        hero.position.z +
          (narrow ? Math.max(4.65, 2.85 / camera.aspect) : Math.max(2.86, 3.55 / camera.aspect)),
      )
      camera.lookAt(hero.position.x, 0.98, hero.position.z)
      model.rotation.y = 0.2 + 0.07 * Math.sin(0.82 * t) + turn * 0.42
      model.scale.y = 1 + 0.003 * Math.sin(2 * t) - 0.012 * beat
      model.updateMatrix()
      shade.matrix.makeTranslation(0, -0.086, 0).multiply(model.matrix).premultiply(projection)
      shade.matrixWorldNeedsUpdate = true
      rim.color.set(arena.spec.accent).multiplyScalar(0.78 + 0.65 * beat)
      floor.color.set(arena.spec.deck).multiplyScalar(0.83 + 0.11 * beat)
      castMaterial.color.copy(floor.color).multiplyScalar(0.53)
    },
  }
})()
