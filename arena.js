const sky = fromStudio(studio.models.Clock)
sky.position.set(0, 11, -54)
scene.add(sky)
const hand = sky.getObjectByName('Seconds')

// The red edge of the dial is the limit of the playable rooftop.
const radius = 19,
  tau = 2 * Math.PI
const floor = new T.RingGeometry(0, radius + 0.55, 120, 14)
mesh(scene, floor, white, 0, 0, 0, 1, 1, 1).rotation.x = -Math.PI / 2
function band(p, r, w, c, y) {
  const ring = mesh(p, new T.RingGeometry(r - w, r, 128), c, 0, y, 0, 1, 1, 1)
  ring.rotation.x = -Math.PI / 2
  return ring
}
const slate = 0x789bb3,
  pale = 0xaccddd
band(scene, radius + 0.2, 0.19, glow, 0.009)
for (const r of [3.7, 4, 9, 13, 17.8, 18.9]) band(scene, r, 0.045, slate, 0.003)
band(scene, 4.27, 0.21, ink, 0.006)
band(scene, 1.25, 0.04, glow, 0.003)
const pillars = []
const beacon = solid(0x12dce5)
for (let i = 0; i < 60; i++) {
  const a = (i * tau) / 60
  const axis = group(scene)
  axis.rotation.y = a
  const main = i % 5 === 0
  box(axis, main ? ink : slate, 0, 0.008, -17, main ? 0.19 : 0.075, 0.012, main ? 1.36 : 0.6)
  if (main) {
    box(axis, pale, 0, 0.001, -10.3, 0.032, 0.002, 11.8)
    box(axis, glow, 0, 0.009, -4.88, 0.124, 0.015, 0.52)
    box(axis, white, 0, 0.22, -19.35, 1.4, 0.44, 0.49)
    box(axis, ink, 0, 0.45, -19.35, 1.4, 0.03, 0.49)
    // Outer fins frame the skyline without walling in the play area.
    for (const s of [-1, 1]) {
      const fin = group(axis, s * 2.9, 0, -22)
      fin.rotation.z = -s * 0.18
      box(fin, white, 0, 1, 0, 1.05, 13, 1.6)
      box(fin, ink, 0, 5.88, 0, 1.07, 0.23, 1.63)
      box(fin, glow, 0, 4, 0.81, 0.19, 2.95, 0.03)
    }
  }
  const h = 7 + ((i * 17) % 19)
  const dist = 33 + ((i * 7) % 16)
  if (i > 2 && i < 58) {
    box(axis, i % 3 ? 0xb5deec : white, 0, h / 2 - 7, -dist, 3.8, h, 4)
    box(axis, 0x84b9d1, 0, h / 2 - 7, 2.02 - dist, 0.27, h, 0.1)
  }
  const spire = gem(axis, i % 4 ? white : ink, 0, 9 + ((i * 13) % 14), -dist - 8, 0.46, 1.64, 0.55)
  spire.rotation.z = a
}
// Low-poly pylons have circular collision volumes for both actors and bullets.
const columnGeo = new T.CylinderGeometry(1, 1, 1, 12)
for (let i = 0; i < 6; i++) {
  const a = ((i + 0.5) * tau) / 6,
    r = i % 2 ? 12 : 9
  const g = group(scene, r * Math.sin(a), 0, -r * Math.cos(a))
  pillars.push(g.position)
  band(g, 1.76, 0.05, slate, 0.009)
  for (const [w, y, h, c] of [
    [1.13, 0.14, 0.28, ink],
    [1, 0.34, 0.12, beacon],
    [1, 1.31, 1.84, white],
    [1, 2.27, 0.08, ink],
    [1, 2.44, 0.26, white],
  ]) {
    mesh(g, columnGeo, c, 0, y, 0, w, h, w)
  }
  const shard = gem(g, glow, 0, 3.66, 0, 0.33, 0.79, 0.33)
  shard.rotation.y = a
  for (let j = 0; j < 4; j++) {
    const stripe = group(g)
    stripe.rotation.y = (j * tau) / 4
    box(stripe, ink, 0, 1.79, 1, 0.065, 0.75, 0.035)
  }
}
const shadowMat = new T.MeshBasicMaterial({
  color: 0x416898,
  transparent: true,
  opacity: 0.36,
  depthWrite: false,
})
const disk = new T.CircleGeometry(1, 24)
function shadow(parent, w, d) {
  const o = mesh(parent, disk, shadowMat, 0.14, 0.024, -0.1, w, d, 1)
  o.rotation.x = -Math.PI / 2
  return o
}
shadow(hero, 0.56, 0.27)
const debris = Array.from({ length: 43 }, (_, i) => {
  const f = gem(
    scene,
    i % 3 ? red : ink,
    (Math.random() - 0.5) * 8,
    Math.random() * 5,
    -3 - Math.random() * 8,
    0.027,
    0.03,
    0.05 + Math.random() * 0.17,
  )
  f.rotation.set(Math.random() * 6, Math.random() * 6, 0)
  return f
})

// Batch the static architecture by material and geometry. Keep collision anchors
// in world coordinates and the animated clock and character in their own groups.
function batchScenery() {
  const batches = new Map()
  scene.updateMatrixWorld(true)
  for (const root of scene.children) {
    if (root === hero || root === camera || root === sky || debris.includes(root)) continue
    root.traverse((o) => {
      if (!o.isMesh) return
      const id = o.geometry.uuid + o.material.uuid
      if (!batches.has(id)) batches.set(id, [])
      batches.get(id).push(o)
    })
  }
  for (const items of batches.values()) {
    if (items.length < 2) continue
    const batch = new T.InstancedMesh(items[0].geometry, items[0].material, items.length)
    items.forEach((item, i) => {
      batch.setMatrixAt(i, item.matrixWorld)
      item.removeFromParent()
    })
    scene.add(batch)
  }
}
batchScenery()
