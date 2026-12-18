const T = THREE,
  $ = (s) => document.querySelector(s),
  V = T.Vector3
const renderer = new T.WebGLRenderer({ antialias: true }),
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
const finishes = {}
for (const [name, [color, luminous]] of Object.entries(studio.palette)) {
  finishes[name] = luminous
    ? solid(color)
    : new T.MeshStandardMaterial({ color, flatShading: true })
}
function fromStudio(node) {
  const g = new T.Group()
  g.name = node.name
  g.applyMatrix4(new T.Matrix4().set(...node.matrix))
  for (const [finish, [vertices, indices]] of Object.entries(node.parts)) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    g.add(new T.Mesh(geo, finishes[finish]))
  }
  for (const child of node.children) g.add(fromStudio(child))
  return g
}
const jointCache = new WeakMap()
function pose(g, stride, lean = 0) {
  if (!jointCache.has(g)) {
    const map = new Map()
    g.traverse((o) => {
      if (o.isGroup) map.set(o.name, o)
    })
    jointCache.set(g, map)
  }
  const pivots = jointCache.get(g)
  const joint = (name) => pivots.get(name)
  joint('waist').position.y = 1.04 - 0.044 * Math.abs(stride)
  joint('trunk').rotation.set(0.105 + lean, 0.24 * stride, 0)
  joint('head').rotation.set(-0.14 - lean, -0.23 * stride, 0)
  for (const s of [-1, 1]) {
    const phase = s * stride
    joint('hip' + s).rotation.set(-0.19 - 0.53 * phase, 0, s * 0.14)
    joint('knee' + s).rotation.x = 0.29 + Math.max(0, -phase) * 0.77
    joint('arm' + s).rotation.set(0.16 + 0.69 * phase, 0, s * (0.22 + 0.12 * Math.abs(stride)))
    joint('elbow' + s).rotation.x = -0.58 - 0.61 * Math.abs(stride)
  }
}
const enemy = fromStudio(studio.models.Runner)
const hero = enemy.clone()
scene.add(hero)
pose(hero, 0.68, 0.095)
hero.position.set(0.35, 0, -2.36)
hero.rotation.y = -0.63
hero.getObjectByName('head').rotation.y = 0.24
hero.getObjectByName('arm-1').rotation.set(-0.63, 0, -0.42)
hero.getObjectByName('elbow-1').rotation.x = -0.94
hero.getObjectByName('hip-1').rotation.set(0.47, 0, -0.32)
hero.getObjectByName('knee-1').rotation.x = 0.26
const weapon = fromStudio(studio.models.Pistol)
camera.add(weapon)
weapon.scale.setScalar(0.91)
