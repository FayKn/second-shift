const T = THREE,
  $ = (s) => document.querySelector(s),
  V = T.Vector3
const renderer = new T.WebGLRenderer({
    antialias: true,
    stencil: false,
    powerPreference: 'high-performance',
  }),
  scene = new T.Scene(),
  camera = new T.PerspectiveCamera(68, 1, 0.02, 180)
document.body.append(renderer.domElement)
scene.add(camera)
scene.background = new T.Color(0x87e4ef)
scene.fog = new T.FogExp2(0xbdeff6, 0.023)
scene.add(new T.HemisphereLight(0xfffaff, 0x8293bb, 1.9))
const sun = new T.DirectionalLight(0xfff4e3, 2.7)
sun.position.set(-5, 9, 4)
scene.add(sun)
const red = 0xea072c,
  ink = 0x14182a,
  white = 0xe6f8ff
function group(p, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  p.add(g)
  g.position.set(x, y, z)
  return g
}
const cube = new T.BoxGeometry(),
  stone = new T.IcosahedronGeometry(1),
  mats = {}
function mesh(p, geo, c, x, y, z, w, h, d) {
  const mat =
    typeof c == 'object'
      ? c
      : (mats[c] ??= new T.MeshStandardMaterial({ color: c, flatShading: true }))
  const o = new T.Mesh(geo, mat)
  p.add(o)
  o.position.set(x, y, z)
  o.scale.set(w, h, d)
  return o
}
const box = (p, ...args) => mesh(p, cube, ...args),
  gem = (p, ...args) => mesh(p, stone, ...args)
const solid = (color) => new T.MeshBasicMaterial({ color, fog: false })
const glow = solid(0xff163d),
  light = solid(0xffffff)
// Blender exports grouped triangles per material, with animation pivots retained.
const studioPalette = { ...studio.palette, ...officeModels.palette }
const finishes = {}
for (const [name, [color, luminous]] of Object.entries(studioPalette)) {
  finishes[name] = luminous
    ? solid(color)
    : new T.MeshStandardMaterial({ color, flatShading: true })
}
const studioEnamel = new T.MeshStandardMaterial({
  flatShading: true,
  vertexColors: true,
})
const studioLights = new T.MeshBasicMaterial({ vertexColors: true, fog: false })
const studioTint = new T.Color()
function fromStudio(node) {
  const g = new T.Group()
  g.name = node.name
  g.applyMatrix4(new T.Matrix4().set(...node.matrix))
  const entries = Object.entries(node.parts)
  if (entries.length) {
    // Keep animated 'IT pulse' separate so arena.js can tint it live;
    // merge static parts per joint by lighting mode into vertex-colored draws.
    for (const lit of [false, true]) {
      let totalVerts = 0,
        totalIndices = 0
      for (const [finish, [vertices, indices]] of entries) {
        if (finish === 'IT pulse') continue
        const spec = studioPalette[finish]
        if (!spec || spec[1] !== lit) continue
        totalVerts += vertices.length
        totalIndices += indices.length
      }
      if (!totalIndices) continue
      const positions = new Float32Array(totalVerts)
      const colors = new Uint8Array(totalVerts)
      const mergedIndices = totalVerts / 3 > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices)
      let vOff = 0,
        iOff = 0
      for (const [finish, [vertices, indices]] of entries) {
        if (finish === 'IT pulse') continue
        const spec = studioPalette[finish]
        if (!spec || spec[1] !== lit) continue
        const base = vOff / 3
        studioTint.set(spec[0])
        const r = Math.round(studioTint.r * 255)
        const gr = Math.round(studioTint.g * 255)
        const b = Math.round(studioTint.b * 255)
        for (let i = 0; i < vertices.length; i += 3) {
          positions[vOff] = vertices[i]
          positions[vOff + 1] = vertices[i + 1]
          positions[vOff + 2] = vertices[i + 2]
          colors[vOff] = r
          colors[vOff + 1] = gr
          colors[vOff + 2] = b
          vOff += 3
        }
        for (let i = 0; i < indices.length; i++) mergedIndices[iOff++] = base + indices[i]
      }
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.BufferAttribute(positions, 3))
      geo.setAttribute('color', new T.BufferAttribute(colors, 3, true))
      geo.setIndex(new T.BufferAttribute(mergedIndices, 1))
      g.add(new T.Mesh(geo, lit ? studioLights : studioEnamel))
    }
    const pulsePart = node.parts['IT pulse']
    if (pulsePart) {
      const [vertices, indices] = pulsePart
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
      geo.setIndex(indices)
      g.add(new T.Mesh(geo, finishes['IT pulse']))
    }
  }
  for (const child of node.children) g.add(fromStudio(child))
  return g
}
const jointCache = new WeakMap()
function getJoints(g) {
  let pivots = jointCache.get(g)
  if (!pivots) {
    pivots = new Map()
    g.traverse((o) => {
      if (o.isGroup) pivots.set(o.name, o)
    })
    jointCache.set(g, pivots)
  }
  return pivots
}
function pose(g, stride, lean = 0) {
  const pivots = getJoints(g)
  const absStride = Math.abs(stride)
  pivots.get('waist').position.y = 1.04 - 0.044 * absStride
  pivots.get('trunk').rotation.set(0.105 + lean, 0.24 * stride, 0)
  pivots.get('head').rotation.set(-0.14 - lean, -0.23 * stride, 0)
  for (const s of [-1, 1]) {
    const phase = s * stride
    pivots.get('hip' + s).rotation.set(-0.19 - 0.53 * phase, 0, s * 0.14)
    pivots.get('knee' + s).rotation.x = 0.29 + Math.max(0, -phase) * 0.77
    pivots.get('arm' + s).rotation.set(0.16 + 0.69 * phase, 0, s * (0.22 + 0.12 * absStride))
    pivots.get('elbow' + s).rotation.x = -0.58 - 0.61 * absStride
  }
}
const enemy = fromStudio(studio.models.Runner)
const hero = group(scene, -0.6, 0, -2.48)
