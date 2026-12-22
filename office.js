// The same live display feeds every cabinet in an arena. The desk monitors
// and wall signs use static artwork so only one small texture needs updates.
const ceilingHeight = 32
const screenPanel = new T.PlaneGeometry()
function officeDisplay(w, h, draw) {
  const panel = document.createElement('canvas')
  panel.width = w
  panel.height = h
  const ctx = panel.getContext('2d')
  const map = new T.CanvasTexture(panel)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy())
  function update(...args) {
    ctx.save()
    draw(ctx, w, h, ...args)
    ctx.restore()
    map.needsUpdate = true
  }
  update(0, 0, 0)
  // The glass sits just millimetres above the bezel. Bias the display one
  // depth unit forward so distant screens don't flicker during a fast lap.
  const material = new T.MeshBasicMaterial({ map, polygonOffset: true, polygonOffsetUnits: -1 })
  return { material, update }
}
function displayFace(node, mat, x, y, z, w, h) {
  return mesh(node, screenPanel, mat, x, y, z, w, h, 1)
}
function liveMonitor(id) {
  const screen = officeDisplay(384, [310, 262, 150][id], (c, w, h, beat, kick, phase) => {
    const tint = ['#61ffe3', '#ffba43', '#68fff8'][id]
    c.fillStyle = ['#092138', '#201b2b', '#100d29'][id]
    c.fillRect(0, 0, w, h)
    c.fillStyle = tint
    c.font = 'bold 31px monospace'
    if (id === 0) {
      // A tiny pixel-art helpdesk operator with a headset and boom mic.
      const unit = 14,
        start = 80 - 9 * kick
      const pixels = (x, y, n, m) =>
        c.fillRect(192 + x * unit, start + y * unit, n * unit, m * unit)
      pixels(-4, 0, 8, 1)
      for (const s of [-1, 1]) {
        pixels(s < 0 ? -5 : 4, 1, 1, 1)
        pixels(s < 0 ? -6 : 5, 2, 1, 6)
        pixels(s < 0 ? -7 : 6, 4, 1, 3)
        pixels(s < 0 ? -3 : 2, 4, 1, beat % 8 === 7 && phase < 0.26 ? 1 : 2)
        pixels(s < 0 ? -2 : 1, 7, 1, 1)
        for (let i = 0; i < 3; i++) {
          const len = 2 + Math.floor(kick * (3 - i) * 1.8)
          pixels((8 + i * 1.6) * s - 0.5, 5 - len / 2, 0.84, len)
        }
      }
      pixels(-1, 8, 2, 1)
      pixels(4, 8, 1, 1)
      pixels(2, 9, 2, 1)
      c.textAlign = 'center'
      c.fillText('ON CALL', 192, 278)
      c.fillStyle = '#387185'
      c.fillRect(19, 23, 346, 5)
      c.fillStyle = tint
      c.fillRect(19, 23, 86 * (1 + (beat % 4)), 5)
    } else if (id === 1) {
      c.fillText('CH 01', 16, 38)
      c.fillText('~ AC', 294, 38)
      c.fillStyle = '#543c3a'
      for (let x = 12; x < w; x += 36) c.fillRect(x, 54, 2, 185)
      for (let y = 56; y < 242; y += 36) c.fillRect(12, y, 360, 2)
      c.beginPath()
      for (let x = 12; x <= 372; x += 2) {
        const t = ((x - 12) * Math.PI) / 60 - phase * tau
        const wave = Math.sin(t) + 0.24 * Math.sin(3 * t + 0.5) + 0.12 * Math.cos(7 * t)
        c.lineTo(x, 146 + wave * (22 + 55 * kick))
      }
      c.strokeStyle = '#ffdc59'
      c.lineWidth = 7
      c.stroke()
    } else {
      c.fillText('CPU', 18, 42)
      c.fillText('NET', 18, 96)
      for (let i = 0; i < 16; i++) {
        for (let row = 0; row < 2; row++) {
          const busy = row ? 6 + 4 * Math.sin((beat + phase) * 1.57) : 3 + kick * 12
          c.fillStyle = i < busy ? (row ? '#fc76d8' : tint) : '#332951'
          c.fillRect(94 + i * 17, 17 + 53 * row, 13, 31)
        }
      }
      c.fillStyle = tint
      c.fillRect(18, 122, 21 * (1 + (beat % 16)), 7)
    }
    c.fillStyle = 'rgba(0,0,32,.14)'
    for (let i = 0; i < h; i += 6) c.fillRect(0, i, w, 2)
  })
  screen.material.map.generateMipmaps = false
  screen.material.map.minFilter = T.LinearFilter
  let last = -1,
    previous = -1
  function sync(beats, pulse, impact) {
    const frame = Math.floor(beats * (id === 1 ? 6 : 4))
    const power = Math.round(Math.min(1, 0.56 * pulse + 0.78 * impact) * 6)
    if (frame === last && previous === power) return
    last = frame
    previous = power
    screen.update(Math.floor(beats), power / 6, beats % 1)
  }
  return { sync, material: screen.material }
}

function furnishOffice(buildings, spec) {
  const id = courses.indexOf(spec),
    lab = id === 1,
    night = id === 2
  const frame = night ? 0x262343 : lab ? 0x562e35 : 0x5e8197
  const accent = night ? 0x9762da : lab ? 0xff7a20 : 0x179ba6
  const surface = night ? 0x555183 : lab ? 0xf9d3a8 : 0xe9f9ff
  const lamp = solid(night ? 0xa9d1ff : 0xfff8dd)
  const led = solid(night ? 0xfc60be : lab ? 0xffb335 : 0x66f8ec)
  officeCeiling(buildings, spec, id, lamp)
  const terminal = liveMonitor(id)
  const cabinet = fromStudio(officeModels.models[['Terminal', 'ScopeBench', 'Rack'][id]])
  // Fit the octagonal body to the round cover collider without changing jump height.
  cabinet.scale.set(0.95, 1, 0.95)
  const [y, z, w, h] = [
    [1.895, 1.029, 0.94, 0.76],
    [1.903, 1.016, 0.92, 0.63],
    [2.164, 1.02, 0.86, 0.336],
  ][id]
  displayFace(cabinet, terminal.material, 0, y, z, w, h)

  // A repeated office bay at the outer edge, well clear of the launch ramps.
  const title = [
    ['HELP DESK', 'CALL QUEUE', 'TECH SUPPORT', 'ON HOLD'],
    ['HARDWARE', 'REPAIR BAY', 'TEST LAB', 'RETURNS'],
    ['SERVER ROOM', 'FAILOVER', 'COLD STORAGE', 'BACKUP'],
  ][id]
  const signs = title.map(
    (text, i) =>
      officeDisplay(768, 180, (c, w, h) => {
        c.fillStyle = '#12192e'
        c.fillRect(0, 0, w, h)
        c.fillStyle = ['#54e6de', '#ffae43', '#bc99ff'][id]
        c.fillRect(0, 0, h, h)
        c.fillStyle = '#111833'
        c.font = 'bold 103px monospace'
        c.fillText('0' + (i + 1), 28, 125)
        c.fillStyle = '#fff9eb'
        c.font = '900 72px sans-serif'
        c.fillText(text, 208, 115, 532)
      }).material,
  )
  const desktop =
    id === 0
      ? officeDisplay(384, 216, (c, w, h) => {
          c.fillStyle = '#101b31'
          c.fillRect(0, 0, w, h)
          c.fillStyle = '#468fb5'
          c.fillRect(0, 0, w, 25)
          for (let i = 0; i < 3; i++) {
            c.fillStyle = ['#ff506b', '#ffca22', '#42f9c9'][i]
            c.fillRect(12 + i * 19, 7, 11, 11)
          }
          c.fillStyle = '#25395a'
          c.fillRect(0, 28, 44, h)
          for (let i = 0; i < 9; i++) {
            c.fillStyle = ['#88edec', '#f5e080', '#f58192'][i % 3]
            c.fillRect(60 + (i % 4) * 19, 46 + i * 18, 64 + ((i * 83) % 173), 7)
          }
        }).material
      : terminal.material
  const rail = spec.radius + 4.4
  const width = 2 * rail * Math.tan(Math.PI / 16)
  const base = night ? 8 : lab ? 6.6 : 5.25
  const postHeight = ceilingHeight - base + 3
  const jamb = lab ? 24 : night ? 22 : 18
  for (let i = 0; i < 16; i++) {
    const aim = group(buildings)
    aim.rotation.y = (i * tau) / 16
    const bay = group(aim, 0, base, -rail)
    const span = width * 0.5
    // Glazing bars, raised office floor, soffit and suspended task lighting.
    box(bay, frame, 0, -5, 0, width + 0.1, 9.7, 7.6)
    box(bay, surface, 0, -0.15, 0, width + 0.2, 0.4, 7.9)
    box(bay, ink, 0, -0.63, 3.8, width, 0.53, 0.08)
    box(bay, accent, 0, -0.62, 3.88, width * 0.77, 0.15, 0.06)
    box(bay, surface, span, postHeight / 2 - 3, -2.85, 0.64, postHeight, 0.68)
    box(bay, frame, 0, 4.7, -2.85, width + 0.3, 0.2, 0.26)
    if (i !== 0) {
      box(bay, frame, 0, jamb - base, -0.6, width + 1, 0.97, 7.1)
      box(bay, surface, 0, jamb - base - 0.5, -0.6, width + 1, 0.16, 7.12)
      box(bay, ink, 0, jamb - base - 0.7, 2.1, width * 0.74, 0.29, 0.69)
      box(bay, lamp, 0, jamb - base - 0.86, 2.1, width * 0.68, 0.1, 0.51)
      box(bay, lamp, 0, jamb - base - 0.73, 2.45, width * 0.68, 0.14, 0.05)
    }
    if (i % 4 === 2) {
      const board = group(bay, 0, jamb - base - 3.54, 2.3)
      for (const s of [-1, 1]) box(board, ink, 4.35 * s, 2.21, 0, 0.095, 2.4, 0.1)
      box(board, ink, 0, 0, 0, 13, 3.2, 0.46)
      displayFace(board, signs[(i - 2) / 4], 0, 0, 0.28, 12.7, 2.98)
    }
    if (night) {
      // High-density racks. Narrow strips of lit ports answer the music.
      for (let k = -2; k <= 2; k++) {
        const rack = group(bay, k * 3.1, 0, 0.64)
        box(rack, ink, 0, 4, 0, 3, 8, 3)
        box(rack, frame, 0, 4, 1.53, 2.68, 7.62, 0.12)
        for (let row = 0; row < 6; row++) {
          box(rack, ink, 0, 0.94 + row * 1.22, 1.64, 2.56, 1.04, 0.14)
          box(rack, (k + row) % 3 ? beacon : led, -0.6, 1 + row * 1.22, 1.724, 0.49, 0.14, 0.04)
          box(rack, surface, 0.59, 1 + row * 1.22, 1.724, 0.82, 0.078, 0.04)
        }
      }
    } else {
      box(bay, frame, 0, 1.05, -2.38, width, 2.16, 0.17)
      box(bay, accent, 0, 1.98, -2.22, width, 0.17, 0.22)
      // Twin workstations with swivel chairs, keyboards and task boards.
      for (const s of [-1, 1]) {
        const desk = group(bay, s * 3.32, 0, 1.12)
        desk.rotation.y = s * 0.15
        box(desk, frame, 0, 1.55, 0, 5.95, 0.25, 2.42)
        box(desk, surface, 0, 1.73, 0, 6, 0.17, 2.52)
        for (const leg of [-1, 1]) box(desk, frame, leg * 2.7, 0.73, 0, 0.18, 1.48, 2.11)
        box(desk, ink, 0, 2.31, 0, 0.35, 1.06, 0.31)
        box(desk, ink, 0, 1.877, 0, 1.46, 0.125, 0.57)
        box(desk, lab ? accent : ink, 0, 3.45, 0, 4.48, 2.65, 0.31)
        displayFace(desk, desktop, 0, 3.48, 0.198, 4.19, 2.34)
        box(desk, ink, 0, 1.87, 0.79, 2.2, 0.13, 0.68)
        box(desk, accent, s * 2.11, 2.15, 0.84, 0.52, 0.73, 0.52)
        box(desk, surface, s * 2.11, 2.5, 0.84, 0.54, 0.07, 0.54)
        box(desk, ink, -s * 1.6, 0.67, -1.23, 0.32, 1.2, 0.3)
        box(desk, accent, -s * 1.6, 1.23, -1.23, 1.76, 0.29, 1.64)
        box(desk, accent, -s * 1.6, 2.5, -1.98, 1.76, 2.5, 0.3).rotation.x = -0.14
        if (lab) {
          box(desk, frame, 0, 5.54, -1, 5.94, 0.18, 2.4)
          for (let k = 0; k < 4; k++) {
            box(desk, k === 2 ? accent : surface, 1.41 * k - 2.1, 6.12, -0.83, 1.3, 1.06, 1.53)
            box(desk, ink, 1.41 * k - 2.1, 6.3, -0.05, 0.44, 0.17, 0.05)
          }
        }
      }
      if (!lab) {
        const pot = group(bay, span - 0.77, 0, 1.58)
        mesh(pot, columnGeo, surface, 0, 0.89, 0, 1, 0.89 * 2, 1)
        for (let j = 0; j < 7; j++) {
          const a = (j * tau) / 7
          const leaf = gem(
            pot,
            j % 2 ? 0x0b9080 : 0x44b99a,
            0.64 * Math.sin(a),
            2.86 + 0.46 * (j % 3),
            0.64 * Math.cos(a),
            0.57,
            1.62,
            0.32,
          )
          leaf.rotation.set(0.24 + 0.27 * (j % 3), a, 0, 'YXZ')
        }
      }
    }
  }
  return { cabinet, sync: terminal.sync }
}

// The handset always shows the same local tempo as the rhythm lane.
function phoneDisplay(gun) {
  const panel = officeDisplay(256, 80, (c, w, h, bpm) => {
    c.fillStyle = '#22ffdd'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#0c2439'
    c.font = '900 79px monospace'
    c.fillText(String(bpm).padStart(3, '0'), 8, 67)
    c.font = 'bold 41px monospace'
    c.fillText('BPM', 163, 62)
  })
  displayFace(gun, panel.material, 0, 0.041, 0.086, 0.088, 0.028)
  let last
  return (chart, phase) => {
    const bpm = localBpm(chart.beats, phase)
    if (bpm !== last) panel.update(bpm)
    last = bpm
  }
}

// A high suspended grid leaves the middle open to daylight. Its underside
// stays above the launch lanes even at the crest of a bank-assisted jump.
function officeCeiling(buildings, spec, id, lamp) {
  const night = id === 2,
    lab = id === 1
  const depth = spec.radius + 9
  const grid = night ? 0x29264e : lab ? 0xad6951 : 0x9caec0
  const tile = night ? 0x393661 : lab ? 0xffd0a6 : 0xd9e7f2
  const y = ceilingHeight
  const spacing = depth / 8
  const ceiling = group(buildings, 0, y, 0)
  for (let i = -8; i < 8; i++)
    for (let j = -8; j < 8; j++) {
      const x = (i + 0.5) * spacing,
        z = (j + 0.5) * spacing
      const light = (i + 8) % 3 === 1 && (j + 8) % 3 === 1
      if (!night && Math.abs(i + 0.5) < 3 && Math.abs(j + 0.5) < 3) continue
      box(ceiling, grid, x, 0.21, z, spacing, 0.4, spacing)
      box(ceiling, tile, x, 0, z, spacing - 0.15, 0.13, spacing - 0.15)
      if (light) {
        const size = spacing * 0.86
        box(ceiling, grid, x, -0.15, z, size, 0.31, size * 0.59)
        for (const s of [-1, 1])
          box(ceiling, lamp, x, -0.31, z + s * 0.11 * size, size * 0.93, 0.08, size * 0.17)
      }
    }
  for (const s of [-1, 1]) {
    const x = s * spacing * (night ? 2 : 4)
    if (lab || night) {
      // Cable ladders with copper power conduits in the lab, fibre in the NOC.
      for (let j = 0; j < 3; j++)
        box(
          ceiling,
          j === 1 ? (night ? 0xc477ed : 0xff6911) : ink,
          x + 0.66 * (j - 1),
          -1.26,
          0,
          0.52,
          0.52,
          depth * 2,
        )
      for (let j = -7; j < 8; j += 2) {
        box(ceiling, grid, x, -1.65, j * spacing, 2.77, 0.28, 0.36)
        for (const d of [-1, 1])
          box(ceiling, grid, x + 1.18 * d, -0.8, j * spacing, 0.14, 1.58, 0.2)
      }
    } else {
      if (s === 1)
        for (let j = -2; j <= 2; j++)
          box(ceiling, grid, 0, 0.11, j * spacing, 6 * spacing, 0.42, 0.14)
      box(ceiling, grid, s * spacing, -0.04, 0, 0.29, 0.45, 6 * spacing)
    }
  }
}
