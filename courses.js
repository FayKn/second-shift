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
    location: 'Support desk',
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
    location: 'Hardware lab',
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
    location: 'Server room',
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
  function fade(alpha, fn) {
    c.save()
    c.globalAlpha *= alpha
    fn()
    c.restore()
  }
  function at(x, z, a, fn) {
    c.save()
    c.translate(x, z)
    if (a) c.rotate(a)
    fn()
    c.restore()
  }
  function tag(text, x, z, size, color, alpha = 0.56) {
    fade(alpha, () =>
      at(x, z, 0, () => {
        c.textAlign = 'center'
        c.textBaseline = 'middle'
        c.fillStyle = color
        c.font = '800 100px Arial'
        c.scale(size / 100, size / 100)
        c.fillText(text, 0, 0)
      }),
    )
  }
  function grid(step, color, alpha, keepOut = 0, cross = 0) {
    c.save()
    if (keepOut) {
      c.beginPath()
      c.arc(0, 0, r + 0.6, 0, tau)
      c.moveTo(keepOut, 0)
      c.arc(0, 0, keepOut, 0, tau)
      c.clip('evenodd')
    }
    c.globalAlpha *= alpha
    c.strokeStyle = color
    c.lineWidth = 0.06
    const lim = Math.ceil((r + 1) / step) * step
    c.beginPath()
    for (let p = -lim; p <= lim; p += step) {
      c.moveTo(p, -lim)
      c.lineTo(p, lim)
      c.moveTo(-lim, p)
      c.lineTo(lim, p)
    }
    c.stroke()
    if (cross) {
      c.lineWidth = 0.08
      const arm = 0.22
      c.beginPath()
      for (let x = -lim; x <= lim; x += step * cross)
        for (let z = -lim; z <= lim; z += step * cross) {
          c.moveTo(x - arm, z)
          c.lineTo(x + arm, z)
          c.moveTo(x, z - arm)
          c.lineTo(x, z + arm)
        }
      c.stroke()
    }
    c.restore()
  }
  function trace(pts, w, color, pad = 0, ends = 3) {
    const p = pts.map((pt) => [pt[0], pt[1]])
    const trim = (i, j) => {
      const dx = p[j][0] - p[i][0],
        dz = p[j][1] - p[i][1],
        d = Math.hypot(dx, dz)
      if (d > pad) {
        p[i][0] += (dx * pad) / d
        p[i][1] += (dz * pad) / d
      }
    }
    if (pad && p.length > 1) {
      if (ends & 1) trim(0, 1)
      if (ends & 2) trim(p.length - 1, p.length - 2)
    }
    c.save()
    c.strokeStyle = color
    c.lineWidth = w
    c.lineCap = 'round'
    c.lineJoin = 'round'
    c.beginPath()
    p.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)))
    c.stroke()
    if (pad) {
      c.lineWidth = Math.max(w * 1.15, pad * 0.48)
      const caps = []
      if (ends & 1) caps.push(pts[0])
      if (ends & 2) caps.push(pts[pts.length - 1])
      for (const [x, z] of caps) {
        c.beginPath()
        c.arc(x, z, pad, 0, tau)
        c.stroke()
      }
    }
    c.restore()
  }
  function dot(x, z, rad, color) {
    c.fillStyle = color
    c.beginPath()
    c.arc(x, z, rad, 0, tau)
    c.fill()
  }
  function frame(w, h, corner, lw, color) {
    const hw = w / 2,
      hh = h / 2
    c.save()
    c.strokeStyle = color
    c.lineWidth = lw
    c.lineCap = 'square'
    c.beginPath()
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        c.moveTo(sx * (hw - corner), sz * hh)
        c.lineTo(sx * hw, sz * hh)
        c.lineTo(sx * hw, sz * (hh - corner))
      }
    c.stroke()
    c.restore()
  }
  function strokeBox(x, z, w, h, lw, color) {
    c.strokeStyle = color
    c.lineWidth = lw
    c.strokeRect(x, z, w, h)
  }
  function officeIcon(kind, ink, pop) {
    c.save()
    c.strokeStyle = ink
    c.fillStyle = ink
    c.lineCap = 'round'
    c.lineJoin = 'round'
    if (kind === 0) {
      // Support headset
      c.lineWidth = 0.2
      c.beginPath()
      c.arc(0, 0.08, 0.96, Math.PI * 1.04, Math.PI * 1.96)
      c.stroke()
      rect(-1.18, -0.22, 0.36, 0.84, ink)
      rect(0.82, -0.22, 0.36, 0.84, ink)
      c.lineWidth = 0.14
      c.beginPath()
      c.moveTo(0.95, 0.56)
      c.quadraticCurveTo(0.84, 1.02, 0.22, 1.02)
      c.stroke()
      dot(0.16, 1.02, 0.15, pop)
    } else if (kind === 1) {
      // Dial keypad (3x3 + 0)
      for (let row = 0; row < 3; row++)
        for (let col = 0; col < 3; col++) {
          rect(-0.82 + col * 0.62, -1.04 + row * 0.58, 0.4, 0.38, row === 1 && col === 1 ? pop : ink)
        }
      rect(-0.2, 0.7, 0.4, 0.36, ink)
    } else if (kind === 2) {
      // Support ticket card
      c.lineWidth = 0.16
      c.beginPath()
      c.moveTo(-1.18, -0.74)
      c.lineTo(1.18, -0.74)
      c.lineTo(1.18, -0.24)
      c.arc(1.18, 0, 0.24, -Math.PI / 2, Math.PI / 2, true)
      c.lineTo(1.18, 0.74)
      c.lineTo(-1.18, 0.74)
      c.lineTo(-1.18, 0.24)
      c.arc(-1.18, 0, 0.24, Math.PI / 2, -Math.PI / 2, true)
      c.closePath()
      c.stroke()
      c.setLineDash([0.16, 0.16])
      c.beginPath()
      c.moveTo(-0.42, -0.62)
      c.lineTo(-0.42, 0.62)
      c.stroke()
      c.setLineDash([])
      rect(-0.12, -0.32, 0.94, 0.16, ink)
      rect(-0.12, 0.04, 0.68, 0.16, ink)
      dot(-0.8, 0, 0.17, pop)
    } else {
      // Help desk terminal monitor
      strokeBox(-1.12, -0.92, 2.24, 1.38, 0.17, ink)
      rect(-0.16, 0.48, 0.32, 0.34, ink)
      rect(-0.62, 0.82, 1.24, 0.16, ink)
      c.lineWidth = 0.13
      c.beginPath()
      c.moveTo(-0.82, -0.22)
      c.lineTo(-0.44, -0.22)
      c.lineTo(-0.24, -0.58)
      c.lineTo(0.06, 0.12)
      c.lineTo(0.28, -0.36)
      c.lineTo(0.46, -0.22)
      c.lineTo(0.82, -0.22)
      c.stroke()
      dot(0.84, 0.22, 0.11, pop)
    }
    c.restore()
  }
  function labIcon(kind, ink, pop) {
    c.save()
    c.strokeStyle = ink
    c.fillStyle = ink
    c.lineCap = 'round'
    c.lineJoin = 'round'
    if (kind === 0) {
      // IC microchip package
      strokeBox(-0.74, -0.74, 1.48, 1.48, 0.16, ink)
      strokeBox(-0.42, -0.42, 0.84, 0.84, 0.09, ink)
      for (const p of [-0.46, 0, 0.46]) {
        rect(p - 0.08, -1.12, 0.16, 0.32, ink)
        rect(p - 0.08, 0.8, 0.16, 0.32, ink)
        rect(-1.12, p - 0.08, 0.32, 0.16, ink)
        rect(0.8, p - 0.08, 0.32, 0.16, ink)
      }
      dot(-0.48, -0.48, 0.13, pop)
    } else if (kind === 1) {
      // Oscilloscope / diagnostic waveform
      strokeBox(-1.08, -0.78, 2.16, 1.56, 0.16, ink)
      c.lineWidth = 0.08
      c.beginPath()
      c.moveTo(-1.04, 0)
      c.lineTo(1.04, 0)
      c.stroke()
      c.lineWidth = 0.15
      c.beginPath()
      c.moveTo(-0.84, 0.36)
      c.lineTo(-0.46, 0.36)
      c.lineTo(-0.46, -0.4)
      c.lineTo(0.02, -0.4)
      c.lineTo(0.02, 0.36)
      c.lineTo(0.46, 0.36)
      c.lineTo(0.46, -0.4)
      c.lineTo(0.84, -0.4)
      c.stroke()
      dot(0.82, 0.46, 0.13, pop)
    } else if (kind === 2) {
      // Open-end hardware wrench
      c.rotate(-Math.PI / 4)
      rect(-0.84, -0.13, 1.44, 0.26, ink)
      c.lineWidth = 0.19
      c.beginPath()
      c.arc(0.74, 0, 0.42, 0.58, tau - 0.58)
      c.stroke()
      c.beginPath()
      c.arc(-0.9, 0, 0.3, 0, tau)
      c.stroke()
      dot(-0.9, 0, 0.11, pop)
    } else {
      // ESD earth ground schematic
      c.lineWidth = 0.16
      c.beginPath()
      c.moveTo(0, -0.82)
      c.lineTo(0, -0.08)
      c.moveTo(-0.86, -0.08)
      c.lineTo(0.86, -0.08)
      c.moveTo(-0.56, 0.3)
      c.lineTo(0.56, 0.3)
      c.moveTo(-0.26, 0.68)
      c.lineTo(0.26, 0.68)
      c.stroke()
      dot(0, -0.84, 0.15, pop)
    }
    c.restore()
  }
  function serverIcon(kind, ink, pop) {
    c.save()
    c.strokeStyle = ink
    c.fillStyle = ink
    c.lineCap = 'round'
    c.lineJoin = 'round'
    if (kind === 0) {
      // 3U server rack stack
      for (let row = -1; row <= 1; row++) {
        const y = row * 0.72
        strokeBox(-1.32, y - 0.24, 2.64, 0.48, 0.13, ink)
        for (let k = 0; k < 4; k++) rect(-1.08 + k * 0.28, y - 0.07, 0.15, 0.14, ink)
        dot(0.96, y, 0.12, row === 0 ? pop : ink)
      }
    } else if (kind === 1) {
      // Network switch topology
      c.lineWidth = 0.14
      const nodes = [
        [-1.12, -0.68],
        [1.12, -0.68],
        [-1.12, 0.68],
        [1.12, 0.68],
      ]
      for (const [nx, nz] of nodes) {
        c.beginPath()
        c.moveTo(nx * 0.36, nz * 0.36)
        c.lineTo(nx * 0.78, nz * 0.78)
        c.stroke()
        c.beginPath()
        c.arc(nx, nz, 0.24, 0, tau)
        c.stroke()
      }
      strokeBox(-0.44, -0.44, 0.88, 0.88, 0.16, ink)
      dot(0, 0, 0.16, pop)
    } else {
      // NOC terminal console
      strokeBox(-1.28, -0.92, 2.56, 1.84, 0.16, ink)
      c.lineWidth = 0.12
      c.beginPath()
      c.moveTo(-1.26, -0.44)
      c.lineTo(1.26, -0.44)
      c.stroke()
      c.lineWidth = 0.18
      c.beginPath()
      c.moveTo(-0.84, -0.06)
      c.lineTo(-0.34, 0.26)
      c.lineTo(-0.84, 0.58)
      c.stroke()
      rect(-0.08, 0.44, 0.74, 0.18, pop)
      dot(-0.96, -0.68, 0.09, pop)
      dot(-0.66, -0.68, 0.09, ink)
    }
    c.restore()
  }
  c.beginPath()
  c.arc(0, 0, r + 0.52, 0, tau)
  c.clip()
  rect(-r - 1, -r - 1, 2 * r + 2, 2 * r + 2, deck)
  if (spec === courses[0]) {
    grid(2.4, stripe, 0.22, 8, 2)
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
    const deskTags = ['DESK 01', 'EXT 404', 'QUEUE 03', 'TERMINAL']
    for (let i = 0; i < 4; i++) {
      turn((i * tau) / 4, () => {
        tag('LINE 0' + (i + 1), 0, -15.25, 0.72, line, 0.52)
        fade(0.45, () => dot(0, -14.55, 0.12, accent))
      })
      turn(((i + 0.5) * tau) / 4, () => {
        fade(0.44, () =>
          at(0, -21.1, 0, () => {
            frame(3.7, 2.9, 0.45, 0.12, line)
            officeIcon(i, line, accent)
          }),
        )
        fade(0.42, () => {
          for (const s of [-1, 1]) {
            trace(
              [
                [s * 2.35, -21.55],
                [s * 3.5, -21.55],
                [s * 4.35, -22.4],
                [s * 5.2, -22.4],
              ],
              0.11,
              line,
              0.24,
            )
            trace(
              [
                [s * 2.35, -20.65],
                [s * 3.3, -20.65],
                [s * 4.15, -19.8],
                [s * 4.95, -19.8],
              ],
              0.1,
              stripe,
              0.22,
            )
          }
          for (const s of [-1, 1]) {
            trace(
              [
                [s * 3.6, -32.25],
                [s * 5.2, -32.25],
              ],
              0.1,
              stripe,
              0.22,
            )
          }
        })
        tag(deskTags[i], 0, -32.25, 1.0, line, 0.56)
      })
    }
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
    grid(2.2, stripe, 0.2, 7.2, 2)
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
        // Far straightaway bay wayfinding
        tag(j ? 'BAY 02' : 'BAY 01', 0, -38.6, 0.92, line, 0.56)
        fade(0.42, () => {
          for (const s of [-1, 1]) {
            trace(
              [
                [s * 2.35, -38.6],
                [s * 2.85, -38.6],
              ],
              0.1,
              stripe,
              0.18,
              2,
            )
          }
        })
      })
    // Twin halfpipe spine decks & outer hardware repair trenches
    for (const s of [-1, 1]) {
      const sx = s * 20
      fade(0.42, () => {
        // PCB bus traces along each flat spine deck
        trace(
          [
            [sx - s * 0.55, -36],
            [sx - s * 0.55, -28.5],
            [sx + s * 0.55, -27.4],
            [sx + s * 0.55, -26.4],
          ],
          0.11,
          stripe,
          0.25,
        )
        trace(
          [
            [sx - s * 0.55, -18.2],
            [sx - s * 0.55, -11.5],
            [sx + s * 0.55, -10.4],
            [sx + s * 0.55, -5],
          ],
          0.11,
          stripe,
          0.25,
        )
        trace(
          [
            [sx + s * 0.55, 5],
            [sx + s * 0.55, 10.4],
            [sx - s * 0.55, 11.5],
            [sx - s * 0.55, 18.2],
          ],
          0.11,
          stripe,
          0.25,
        )
        trace(
          [
            [sx + s * 0.55, 26.4],
            [sx + s * 0.55, 27.4],
            [sx - s * 0.55, 28.5],
            [sx - s * 0.55, 36],
          ],
          0.11,
          stripe,
          0.25,
        )
        // Secondary parallel hairlines on the spine
        for (const [z0, z1] of [
          [-34.5, -29.2],
          [-16.8, -6.5],
          [6.5, 16.8],
          [29.2, 34.5],
        ]) {
          trace(
            [
              [sx + s * 0.95, z0],
              [sx + s * 0.95, z1],
            ],
            0.09,
            line,
            0.2,
          )
        }
        // Subtle inner corridor PCB traces in pillar-free gaps
        for (const [z0, z1] of [
          [-28.5, -18.5],
          [20.5, 28.5],
        ]) {
          trace(
            [
              [s * 7.8, z0],
              [s * 7.8, z1],
            ],
            0.09,
            stripe,
            0.22,
          )
        }
      })
      // Three hardware lab icon bays on each spine deck
      const stations = [
        [-22, 0, s < 0 ? 'LAB A1' : 'LAB B1', -25.1, 0],
        [0, 1, s < 0 ? 'DIAG A' : 'DIAG B', -3.1, 0],
        [22, 2, 'ESD 02', 25.1, Math.PI],
      ]
      for (const [z, kind, label, lz, rot] of stations) {
        fade(0.46, () =>
          at(sx, z, rot, () => {
            frame(2.85, 2.85, 0.42, 0.11, line)
            labIcon(kind, line, accent)
          }),
        )
        at(sx, lz, rot, () => tag(label, 0, 0, 0.66, line, 0.55))
      }
      // Outer flat trenches (safe gaps between pillars at z = -26, -5, 13, 26)
      const tx = s * 31.7
      fade(0.44, () => {
        at(tx, -15.5, 0, () => {
          frame(2.8, 2.6, 0.38, 0.11, line)
          labIcon(3, line, accent)
        })
        trace(
          [
            [tx - s * 1.1, -22.8],
            [tx - s * 1.1, -21.5],
          ],
          0.11,
          stripe,
          0.22,
        )
        trace(
          [
            [tx + s * 1.1, -9.2],
            [tx + s * 1.1, -11.8],
            [tx, -12.9],
          ],
          0.11,
          stripe,
          0.24,
          1,
        )
        // Calibration test-pad array in z = [-1..9] gap
        for (let k = 0; k < 3; k++) {
          const pz = 0.8 + k * 2.4
          trace(
            [
              [tx - s * 1.15, pz],
              [tx + s * 1.15, pz],
            ],
            0.1,
            stripe,
            0.26,
          )
        }
      })
      tag('ESD GND', tx, -20.1, 0.72, line, 0.54)
      tag('CAL RIG', tx, 8.2, 0.72, line, 0.54)
    }
  } else {
    grid(2.4, stripe, 0.22, 9, 2)
    ring(13, 8, ramp)
    ring(47.5, 7, ramp)
    for (const d of [9, 10, 16.9, 17.4, 22, 24, 31.7, 38, 43, 44, 50]) ring(d, 0.12, stripe)
    fade(0.36, () => {
      c.save()
      c.setLineDash([0.9, 0.7])
      ring(23, 0.09, line)
      c.restore()
    })
    ticks(90, 16.9, 7, 0.055, stripe)
    ticks(120, 50, 5.9, 0.09, stripe)
    ticks(24, 44, 3.8, 0.22, line)
    const bayHeads = ['RACK A1', 'CORE B2', 'NOC C3']
    const bayFoots = ['COLD AISLE', 'UPLINK 10G', 'VLAN 03']
    for (let i = 0; i < 3; i++) {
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
        tag('BUS 0' + (i + 1), 0, -39.15, 0.96, line, 0.52)
        for (let j = 0; j < 6; j++)
          turn((j * tau) / 18, () => {
            boost(0, -14.5)
            boost(0, -48.3)
          })
      })
      // Three wide inter-ramp server room bays
      turn(((i + 0.5) * tau) / 3, () => {
        tag(bayHeads[i], 0, -25.65, 1.15, line, 0.58)
        fade(0.48, () =>
          at(0, -28.9, 0, () => {
            frame(4.4, 3.1, 0.5, 0.13, line)
            serverIcon(i, line, accent)
          }),
        )
        fade(0.42, () => {
          for (const s of [-1, 1]) {
            trace(
              [
                [s * 2.8, -29.4],
                [s * 4.5, -29.4],
                [s * 5.4, -30.3],
                [s * 6.9, -30.3],
              ],
              0.12,
              line,
              0.26,
            )
            trace(
              [
                [s * 2.8, -28.35],
                [s * 4.2, -28.35],
                [s * 5.2, -27.35],
                [s * 6.5, -27.35],
              ],
              0.11,
              stripe,
              0.24,
            )
            dot(s * 6.9, -30.3, 0.11, accent)
          }
          // Perforated cold-aisle floor grate tiles in r = 32.5..37
          for (const s of [-1, 1]) {
            const gx = s * 6.3
            strokeBox(gx - 1.7, -36.2, 3.4, 2.8, 0.11, stripe)
            for (let row = 0; row < 4; row++)
              for (let col = 0; col < 5; col++) {
                dot(gx - 1.16 + col * 0.58, -35.7 + row * 0.6, 0.095, stripe)
              }
            trace(
              [
                [gx + s * 2.1, -34.8],
                [gx + s * 3.4, -34.8],
              ],
              0.11,
              line,
              0.24,
            )
          }
        })
        tag(bayFoots[i], 0, -34.8, 0.9, line, 0.56)
      })
    }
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
    n = edge * 4 + 1,
    verts = n * n
  const pos = new Float32Array(verts * 3),
    delta = new Float32Array(verts * 3),
    uv = new Float32Array(verts * 2),
    baseY = new Float32Array(verts),
    liftY = new Float32Array(verts)
  const interior = [],
    rim = []
  const invSpan = 1 / (n - 1)
  const rimCutoffSq = (spec.radius - 0.5) * (spec.radius - 0.5)
  const edgeLimitSq = (edge + 0.3) * (edge + 0.3)
  for (let j = 0; j < n; j++) {
    const z = j * 0.5 - edge
    const vCoord = j * invSpan
    const row = j * n
    for (let i = 0; i < n; i++) {
      const a = row + i,
        x = i * 0.5 - edge,
        dSq = x * x + z * z,
        d = Math.sqrt(dSq)
      const [base, lift] = spec.elevation(x, z, d)
      const p3 = a * 3
      pos[p3] = x
      pos[p3 + 1] = base
      pos[p3 + 2] = z
      const dy = lift * 6
      delta[p3 + 1] = dy
      baseY[a] = base
      liftY[a] = dy
      const u2 = a * 2
      uv[u2] = i * invSpan
      uv[u2 + 1] = vCoord
      if (i && j && dSq < edgeLimitSq) {
        const dst = dSq < rimCutoffSq ? interior : rim
        dst.push(a - n - 1, a - 1, a - n, a - n, a - 1, a)
      }
    }
  }
  const indices = new Uint32Array(interior.length + rim.length)
  indices.set(interior, 0)
  indices.set(rim, interior.length)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2))
  geo.setIndex(new T.BufferAttribute(indices, 1))
  geo.addGroup(0, interior.length, 0)
  geo.addGroup(interior.length, rim.length, 1)
  geo.morphTargetsRelative = true
  geo.morphAttributes.position = [new T.BufferAttribute(delta, 3)]
  const deckTex = paintDeck(spec)
  // Keep the interior 95%+ of the deck pure opaque for GPU Early-Z; only the
  // outermost circular trim ring needs alphaTest discard.
  const floorMatOpaque = new T.MeshStandardMaterial({
    map: deckTex,
    flatShading: true,
    roughness: 1,
  })
  const floorMatRim = new T.MeshStandardMaterial({
    map: deckTex,
    flatShading: true,
    roughness: 1,
    alphaTest: 0.5,
  })
  const floor = new T.Mesh(geo, [floorMatOpaque, floorMatRim])
  floor.matrixAutoUpdate = false
  floor.updateMatrix()
  const maxIdx = n - 1,
    maxCell = n - 2
  function sample(x, z) {
    let u = (x + edge) * 2
    if (u < 0) u = 0
    else if (u > maxIdx) u = maxIdx
    let v = (z + edge) * 2
    if (v < 0) v = 0
    else if (v > maxIdx) v = maxIdx
    let i = u | 0
    if (i > maxCell) i = maxCell
    let j = v | 0
    if (j > maxCell) j = maxCell
    const a = j * n + i,
      f = u - i,
      g = v - j,
      scale = bankHeight / 6
    if (f + g <= 1) {
      const h0 = baseY[a] + liftY[a] * scale
      const h1 = baseY[a + 1] + liftY[a + 1] * scale
      const h2 = baseY[a + n] + liftY[a + n] * scale
      return h0 * (1 - f - g) + h1 * f + h2 * g
    }
    const h3 = baseY[a + n + 1] + liftY[a + n + 1] * scale
    const h2 = baseY[a + n] + liftY[a + n] * scale
    const h1 = baseY[a + 1] + liftY[a + 1] * scale
    return h3 * (f + g - 1) + h2 * (1 - f) + h1 * (1 - g)
  }
  return { floor, sample }
}

// First intersection of a ray with a vertical cylinder, including its flat ends.
function distanceToBody(origin, dir, center, r, h, bottom = 0) {
  const x = origin.x - center.x,
    z = origin.z - center.z
  const a = dir.x * dir.x + dir.z * dir.z,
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
  let near = (-b - root) / a
  if (near < 0) near = 0
  let far = (-b + root) / a
  if (dir.y !== 0) {
    const invY = 1 / dir.y
    const y0 = (bottom - origin.y) * invY,
      y1 = (bottom + h - origin.y) * invY
    if (y0 < y1) {
      if (y0 > near) near = y0
      if (y1 < far) far = y1
    } else {
      if (y1 > near) near = y1
      if (y0 < far) far = y0
    }
  } else if (origin.y > bottom + h || origin.y < bottom) return Infinity
  return near <= far ? near : Infinity
}
function moveBody(pos, delta, r, feet = 0) {
  let px = pos.x + delta.x,
    pz = pos.z + delta.z
  let support = 0
  const minDist = 1.07 + r
  const minDistSq = minDist * minDist
  const pHeights = typeof pillarHeights !== 'undefined' ? pillarHeights : null
  for (let i = 0; i < pillars.length; i++) {
    const pillar = pillars[i]
    const ox = px - pillar.x,
      oz = pz - pillar.z
    const dSq = ox * ox + oz * oz
    if (dSq >= minDistSq) continue
    const cap = (pHeights ? pHeights[i] : ground(pillar)) + 2.57
    if (feet >= cap - 0.001) {
      support = cap
      continue
    }
    if (dSq > 0) {
      const inv = minDist / Math.sqrt(dSq)
      px = pillar.x + ox * inv
      pz = pillar.z + oz * inv
    } else {
      px = pillar.x + minDist
      pz = pillar.z
    }
  }
  const maxR = radius - r
  const rSq = px * px + pz * pz
  if (rSq > maxR * maxR) {
    const inv = maxR / Math.sqrt(rSq)
    px *= inv
    pz *= inv
  }
  pos.x = px
  pos.y = 0
  pos.z = pz
  const g = groundAt(px, pz)
  return support > g ? support : g
}
