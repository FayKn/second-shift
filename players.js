// Coordinates and normal packing match art/export_players.py.
function playerMesh(id) {
  const [count, packed] = playerModels[id]
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0))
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
  const dialog = $('#playerPicker'),
    choices = $('#playerChoices')
  const ids = Object.keys(playerModels)
  const secrets = ['miku', 'teto']
  const key = 'second-shift.players.v1'
  let selected = 'pager',
    model
  const unlocked = new Set(ids.filter((id) => !secrets.includes(id)))
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    for (const id of secrets) if (saved?.unlocked?.includes(id)) unlocked.add(id)
    if (unlocked.has(saved?.selected)) selected = saved.selected
  } catch {}
  const label = (id) => id[0].toUpperCase() + id.slice(1)
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify({ selected, unlocked: [...unlocked] }))
    } catch {}
  }
  function show() {
    if (model) {
      model.removeFromParent()
      model.geometry.dispose()
      model.material.dispose()
    }
    model = playerMesh(selected)
    hero.add(model)
    $('#playerName').textContent = label(selected)
  }
  function draw() {
    choices.replaceChildren()
    for (const id of ids) {
      const button = document.createElement('button')
      button.dataset.player = id
      button.disabled = !unlocked.has(id)
      button.setAttribute('aria-pressed', selected === id)
      const pic = new Image()
      pic.src = playerModels[id][2]
      pic.alt = ''
      const name = document.createElement('strong')
      name.textContent = button.disabled ? '???' : label(id)
      const status = document.createElement('span')
      status.textContent = button.disabled ? 'Locked' : selected === id ? 'Selected' : 'Select'
      button.append(pic, name, status)
      button.onclick = () => {
        selected = id
        show()
        save()
        dialog.close()
      }
      choices.append(button)
    }
    $('#playerHint').hidden = unlocked.size === ids.length
  }
  $('#choosePlayer').onclick = () => {
    draw()
    dialog.showModal()
  }
  $('#closePlayers').onclick = () => dialog.close()
  show()
  return {
    unlock(name, announce = false) {
      const found = secrets.filter((id) => !unlocked.has(id) && name.toLowerCase().includes(id))
      if (!found.length) return
      found.forEach((id) => unlocked.add(id))
      save()
      if (dialog.open) draw()
      if (announce)
        $('#libraryStatus').textContent += ' Unlocked ' + found.map(label).join(' + ') + '!'
    },
    pose(t, timing) {
      const beat = timing ? (1 - (((timing.phase % 1) + 1) % 1)) ** 3 : 0
      model.rotation.y = 0.14 + 0.095 * Math.sin(0.82 * t)
      model.rotation.z = 0.013 * Math.sin(1.64 * t)
      model.scale.y = 1 + 0.003 * Math.sin(2 * t) - 0.012 * beat
    },
  }
})()
