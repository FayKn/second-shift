// Courses use metres in the XZ plane. Each sample stores the base elevation
// and the fraction of the eight-beat lift at that point.
const tau = 2 * Math.PI
const terrace = Math.fround(2.35)
function rise(x, start, end) {
  return Math.max(0, Math.min(1, (x - start) / (end - start)))
}
function ridge(d, start, top, end, foot) {
  return rise(d, start, top) - rise(d, end, foot)
}
function posts(count, distance, phase = 0.5) {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((i + phase) * tau) / count
    const r = typeof distance === 'function' ? distance(i) : distance
    return [r * Math.sin(angle), -r * Math.cos(angle)]
  })
}
const courses = [
  {
    name: 'Dial Tone',
    location: 'Rooftop',
    tip: 'Ride the four rising banks into the outer loop.',
    radius: 38,
    sky: 0x87e4ef,
    fog: 0xbdeff6,
    density: 0.016,
    deck: '#e6f8ff',
    ramp: '#aeccde',
    stripe: '#789cb4',
    line: '#142139',
    accent: '#ed1639',
    cover: [...posts(12, (i) => (i % 2 ? 16 : 6.4)), ...posts(8, 32)],
    elevation(x, z, r) {
      const bank = rise(Math.abs(Math.cos(Math.atan2(z, x) * 2)), 0.24, 0.84)
      return [terrace * rise(r, 8, 14) + 2.9 * rise(r, 34, 38), bank * ridge(r, 18, 24, 25, 30)]
    },
  },
  {
    name: 'Switchyard',
    location: 'Freight terminal',
    tip: 'Cut across twin halfpipes or take the long straight.',
    radius: 46,
    sky: 0xffb178,
    fog: 0xffdac0,
    density: 0.013,
    deck: '#fff3d8',
    ramp: '#e9b288',
    stripe: '#af745c',
    line: '#372233',
    accent: '#ef3c12',
    cover: [-1, 1].flatMap((s) => [
      [s * 6, 1],
      [s * 6, -15],
      [s * 6, 17],
      [s * 6, -32],
      [s * 6, 32],
      [s * 31, -26],
      [s * 31, -5],
      [s * 31, 13],
      [s * 31, 26],
      [s * 6, 9],
      [s * 6, -7],
    ]),
    elevation(x, z, r) {
      const u = Math.abs(x),
        v = Math.abs(z)
      const spine = ridge(u, 9, 16, 22, 29)
      const jump = ridge(v, 19, 25, 26, 31) * (1 - rise(u, 2, 7))
      return [spine * 4.8 + 5.2 * rise(u, 34, 42) + 2.5 * rise(v, 35, 43), 0.72 * spine + jump]
    },
  },
  {
    name: 'Night Shift',
    location: 'Server district',
    tip: 'Chain the three launch ramps across a high central bowl.',
    radius: 52,
    sky: 0x201c56,
    fog: 0x6552b2,
    density: 0.012,
    deck: '#5464a9',
    ramp: '#323c7a',
    stripe: '#838fe7',
    line: '#d9fcff',
    accent: '#26f6ef',
    cover: [...posts(6, 7.2), ...posts(9, 20), ...posts(12, 41)],
    elevation(x, z, r) {
      const wave = (1 + Math.cos(3 * Math.atan2(x, -z))) / 2
      return [
        4.6 * rise(r, 9, 17) + 3.8 * ridge(r, 24, 31, 32, 38) * wave + 4.5 * rise(r, 44, 51),
        ridge(r, 24, 31, 32, 38) * wave + 0.45 * rise(r, 44, 51),
      ]
    },
  },
]

// Paint the markings directly in plan view. The GPU and groundAt() both
// interpolate the same two triangles of each half-metre square, including
// the moving ramps. Rings and arrows follow the surface with no z-fighting.
function paintDeck(spec) {
  const { radius: r, deck, ramp, stripe, line, accent } = spec
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 2048
  const c = sheet.getContext('2d')
  c.translate(1024, 1024)
  c.scale(1024 / (r + 1), 1024 / (r + 1))
  const rect = (x, z, w, h, color) => {
    c.fillStyle = color
    c.fillRect(x, z, w, h)
  }
  function ring(rad, w, color, start = 0, end = tau) {
    c.beginPath()
    c.arc(0, 0, rad, start, end)
    c.lineWidth = w
    c.strokeStyle = color
    c.stroke()
  }
  function turn(a, fn) {
    c.save()
    c.rotate(a)
    fn()
    c.restore()
  }
  function ticks(n, d, h, w, color) {
    for (let i = 0; i < n; i++) turn((i * tau) / n, () => rect(-w / 2, -d, w, h, color))
  }
  function boost(x, z, color = accent) {
    for (let j = 0; j < 3; j++) {
      const y = z + 0.64 * j
      c.fillStyle = color
      c.beginPath()
      c.moveTo(x - 1.24, y + 0.57)
      c.lineTo(x, y)
      c.lineTo(x + 1.24, y + 0.57)
      c.lineTo(x + 1.24, y + 0.92)
      c.lineTo(x, y + 0.35)
      c.lineTo(x - 1.24, y + 0.92)
      c.fill()
    }
  }
  function stencil(text, x, z, size, color) {
    c.textAlign = 'center'
    c.fillStyle = color
    c.font = '900 100px Arial'
    c.save()
    c.translate(x, z)
    c.scale(size / 100, size / 100)
    c.fillText(text, 0, 0)
    c.restore()
  }
  c.beginPath()
  c.arc(0, 0, r + 0.52, 0, tau)
  c.clip()
  rect(-r - 1, -r - 1, 2 * r + 2, 2 * r + 2, deck)
  if (spec === courses[0]) {
    ring(11, 6, ramp)
    ring(21, 6, ramp)
    ring(27.5, 5, ramp)
    ring(36, 4, ramp)
    for (const d of [8, 8.35, 13.4, 14, 17.92, 18.3, 24, 25, 30, 30.5, 34]) {
      ring(d, d === 14 || d === 24 ? 0.17 : 0.09, d === 14 || d === 24 ? line : stripe)
    }
    ticks(60, 17.6, 0.68, 0.09, stripe)
    ticks(12, 17.6, 1.35, 0.2, line)
    ticks(60, 13.4, 5, 0.04, stripe)
    ticks(120, 29.9, 4.8, 0.04, stripe)
    for (let i = 0; i < 12; i++)
      turn((i * tau) / 12, () => {
        boost(0, -12.1)
        if (i % 3 === 0) {
          ring(23.7, 0.45, accent, -1.82, -1.32)
          for (const x of [-4, 0, 4]) boost(x, -22)
        }
        stencil(String(i || 12).padStart(2, '0'), 0, -31, 2.7, line)
      })
  } else if (spec === courses[1]) {
    for (let j = 0; j < 2; j++)
      turn(j * Math.PI, () => {
        for (const [x, w] of [
          [9, 7],
          [22, 7],
          [34, 11],
        ])
          rect(x, -46, w, 92, ramp)
        for (const x of [3.4, 4, 8.9, 9.3, 16, 22, 28.8, 29.5, 34, 42]) rect(x, -46, 0.12, 92, line)
        for (let z = -44; z <= 44; z += 4) {
          rect(3.38, z, 0.64, 2, accent)
          rect(17, z, 0.92, 2.7, stripe)
          for (const x of [10, 23, 35]) rect(x, z, 5.4, 0.08, stripe)
        }
        for (const z of [-32, -16, 0, 16, 32]) {
          turn(Math.PI / 2, () => boost(z, -13.7))
          turn(-Math.PI / 2, () => boost(-z, 23.9))
        }
        for (const z of [-24, -8, 8, 24]) turn(Math.PI / 2, () => boost(z, -39))
        for (const z of [-34, -15]) boost(0, z)
        rect(-3.3, -31, 6.6, 12, ramp)
        for (const z of [-31, -26, -25, -19]) rect(-3.3, z, 6.6, 0.16, line)
        boost(0, -23, line)
        stencil('02', 0, -27, 4, line)
        for (let i = 0; i < 16; i++) rect(-3 + i * 0.4, -18.7, 0.19, 0.52, accent)
      })
  } else {
    ring(13, 8, ramp)
    ring(47.5, 7, ramp)
    for (const d of [9, 10, 16.9, 17.4, 22, 24, 31.7, 38, 43, 44, 50]) ring(d, 0.12, stripe)
    ticks(90, 16.9, 7, 0.055, stripe)
    ticks(120, 50, 5.9, 0.09, stripe)
    ticks(24, 44, 3.8, 0.22, line)
    for (let i = 0; i < 3; i++)
      turn((i * tau) / 3, () => {
        ring(31, 13.6, ramp, -2.16, -0.98)
        for (const r of [24, 31, 32, 38]) ring(r, 0.22, accent, -2.16, -0.98)
        for (let j = -2; j <= 2; j++)
          turn(j * 0.209, () => {
            boost(0, -29)
            rect(-0.095, -37, 0.19, 4.3, stripe)
          })
        ring(20, 1.1, stripe, -2.36, -0.79)
        stencil('0' + (i + 1), 0, -33.5, 5, line)
        for (let j = 0; j < 6; j++)
          turn((j * tau) / 18, () => {
            boost(0, -14.5)
            boost(0, -48.3)
          })
      })
  }
  if (spec !== courses[1]) {
    ring(7.85, 0.08, stripe)
    ticks(12, 7.8, 3.4, 0.055, stripe)
    ticks(12, 5, 0.65, 0.16, accent)
  }
  ring(3.68, 0.06, stripe)
  ring(4.14, 0.24, line)
  ring(1.25, 0.075, accent)
  for (const [x, z] of spec.cover) {
    c.save()
    c.translate(x, z)
    ring(1.68, 0.08, stripe)
    ticks(8, 1.62, 0.29, 0.12, line)
    c.restore()
  }
  ring(r - 0.4, 0.16, line)
  ring(r, 0.49, accent)
  ticks(180, r + 0.4, 0.4, 0.32, line)
  const texture = new T.CanvasTexture(sheet)
  texture.flipY = false
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy())
  return texture
}

function buildDeck(spec) {
  const edge = spec.radius + 1,
    n = edge * 4 + 1
  const pos = new Float32Array(n * n * 3),
    delta = new Float32Array(n * n * 3)
  const uv = new Float32Array(n * n * 2),
    indices = []
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = j * n + i,
        x = i * 0.5 - edge,
        z = j * 0.5 - edge
      const d = Math.hypot(x, z)
      const [base, lift] = spec.elevation(x, z, d)
      pos.set([x, base, z], 3 * a)
      delta[3 * a + 1] = lift * 6
      uv.set([i / (n - 1), j / (n - 1)], 2 * a)
      if (i && j && d < edge + 0.3) indices.push(a - n - 1, a - 1, a - n, a - n, a - 1, a)
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.morphTargetsRelative = true
  geo.morphAttributes.position = [new T.BufferAttribute(delta, 3)]
  const floor = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      map: paintDeck(spec),
      flatShading: true,
      roughness: 1,
      alphaTest: 0.5,
    }),
  )
  const height = (k) => pos[3 * k + 1] + delta[3 * k + 1] * (bankHeight / 6)
  function sample(x, z) {
    const u = Math.max(0, Math.min(n - 1, (x + edge) * 2))
    const v = Math.max(0, Math.min(n - 1, (z + edge) * 2))
    const i = Math.min(n - 2, Math.floor(u)),
      j = Math.min(n - 2, Math.floor(v))
    const a = j * n + i,
      f = u - i,
      g = v - j
    if (f + g <= 1) return height(a) * (1 - f - g) + height(a + 1) * f + height(a + n) * g
    return height(a + n + 1) * (f + g - 1) + height(a + n) * (1 - f) + height(a + 1) * (1 - g)
  }
  return { floor, sample }
}

// First intersection of a ray with a vertical cylinder, including its flat ends.
function distanceToBody(origin, dir, center, r, h, bottom = 0) {
  const x = origin.x - center.x,
    z = origin.z - center.z
  const a = dir.x ** 2 + dir.z ** 2,
    b = x * dir.x + z * dir.z
  if (a < 1e-12) {
    if (x * x + z * z > r * r) return Infinity
    if (origin.y < bottom) return dir.y > 0 ? (bottom - origin.y) / dir.y : Infinity
    if (origin.y > bottom + h) return dir.y < 0 ? (bottom + h - origin.y) / dir.y : Infinity
    return 0
  }
  const disc = b * b - a * (x * x + z * z - r * r)
  if (disc < 0) return Infinity
  const root = Math.sqrt(disc)
  let near = Math.max(0, (-b - root) / a),
    far = (-b + root) / a
  if (dir.y !== 0) {
    const y0 = (bottom - origin.y) / dir.y,
      y1 = (bottom + h - origin.y) / dir.y
    near = Math.max(near, Math.min(y0, y1))
    far = Math.min(far, Math.max(y0, y1))
  } else if (origin.y > bottom + h || origin.y < bottom) return Infinity
  return near <= far ? near : Infinity
}
function moveBody(pos, delta, r, feet = 0) {
  pos.add(delta)
  pos.y = 0
  let support = 0
  for (const pillar of pillars) {
    if (pos.distanceToSquared(pillar) >= (1.07 + r) ** 2) continue
    const offset = pos.clone().sub(pillar)
    const cap = ground(pillar) + 2.57
    if (feet >= cap - 0.001) {
      support = cap
      continue
    }
    if (!offset.lengthSq()) offset.x = 1
    pos.copy(pillar).add(offset.setLength(1.07 + r))
  }
  pos.clampLength(0, radius - r)
  return Math.max(support, ground(pos))
}
