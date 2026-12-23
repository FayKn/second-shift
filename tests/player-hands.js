'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const root = path.resolve(__dirname, '..')
const T = require('../three.min.js')

const context = vm.createContext({
  T,
  THREE: T,
  atob,
  Uint8Array,
  Int8Array,
  Float32Array,
  Uint16Array,
  ArrayBuffer,
  DataView,
})
for (const file of ['assets/player-hands.js', 'player-mesh.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), context, { filename: file })
}

const hands = vm.runInContext('playerHands', context)
const characters = ['pager', 'cache', 'standby', 'miku', 'teto']
const weapons = ['Pistol', 'Guitar', 'Sub']

assert.deepEqual(Object.keys(hands).sort(), [...characters].sort(), 'All five characters must have hands')

for (const charId of characters) {
  assert.deepEqual(
    Object.keys(hands[charId]).sort(),
    [...weapons].sort(),
    `${charId} must have hands for all three weapons`,
  )
  for (const weap of weapons) {
    const mesh = context.playerHandMesh(charId, weap)
    assert.ok(mesh, `playerHandMesh(${charId}, ${weap}) must return a SkinnedMesh`)
    assert.equal(mesh.isSkinnedMesh, true)
    const { position, normal, color, skinIndex, skinWeight } = mesh.geometry.attributes
    assert.ok(position.count > 2500, `${charId}/${weap} should have detailed smooth geometry`)
    assert.equal(normal.count, position.count)
    assert.equal(color.count, position.count)

    const boneNames = Array.from(mesh.skeleton.bones, (b) => b.name)
    assert.deepEqual(boneNames, ['Root', 'Arm_R', 'Trigger_R', 'Arm_L'])

    const trigIdx = boneNames.indexOf('Trigger_R')
    const trigBone = mesh.skeleton.bones[trigIdx]
    const trigHead = new T.Vector3().setFromMatrixPosition(trigBone.matrixWorld)
    const tmpPt = new T.Vector3()
    let triggerVert = -1,
      maxDist = -1
    for (let i = 0; i < position.count; i++) {
      const a = skinIndex.getX(i),
        b = skinIndex.getY(i)
      assert.ok(a < boneNames.length && b < boneNames.length)
      assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 1e-6)
      const wTrig = (a === trigIdx ? skinWeight.getX(i) : 0) + (b === trigIdx ? skinWeight.getY(i) : 0)
      if (wTrig > 0.9) {
        mesh.getVertexPosition(i, tmpPt)
        const d = tmpPt.distanceTo(trigHead)
        if (d > maxDist) {
          maxDist = d
          triggerVert = i
        }
      }
    }
    assert.ok(triggerVert >= 0, `${charId}/${weap} must weight Trigger_R finger vertices`)

    // Verify trigger pull moves the index fingertip and rest pose restores it cleanly.
    const restPt = new T.Vector3()
    const pulledPt = new T.Vector3()
    const restoredPt = new T.Vector3()
    mesh.pose({ trigger: 0, recoil: 0, beat: 0, guitar: weap === 'Guitar' })
    mesh.getVertexPosition(triggerVert, restPt)
    mesh.pose({ trigger: 1, recoil: 0, beat: 0, guitar: weap === 'Guitar' })
    mesh.getVertexPosition(triggerVert, pulledPt)
    assert.ok(
      restPt.distanceTo(pulledPt) > 0.004,
      `${charId}/${weap} trigger pull should animate Trigger_R finger`,
    )
    if (weap !== 'Guitar') {
      assert.ok(
        pulledPt.z > restPt.z,
        `${charId}/${weap} trigger pull should pull index fingertip backward (+Z)`,
      )
    }
    mesh.pose({ trigger: 0, recoil: 0, beat: 0, guitar: weap === 'Guitar' })
    mesh.getVertexPosition(triggerVert, restoredPt)
    assert.ok(
      restPt.distanceTo(restoredPt) < 1e-6,
      `${charId}/${weap} rest pose must restore exactly`,
    )
    mesh.dispose()
  }
}

// Verify weapons.js integration with character switching and weapon equips.
const dom = {}
function createElement(tag) {
  const attrs = new Map()
  const children = []
  return {
    tagName: tag.toUpperCase(),
    textContent: '',
    style: { transform: '', setProperty(k, v) { this[k] = v } },
    children,
    setAttribute(k, v) { attrs.set(k, String(v)) },
    getAttribute(k) { return attrs.get(k) },
    append(...nodes) { children.push(...nodes) },
  }
}

let currentChar = 'pager'
const sandbox = {
  console,
  Math,
  atob,
  Float32Array,
  Int8Array,
  Int32Array,
  Uint16Array,
  Uint32Array,
  Uint8Array,
  ArrayBuffer,
  DataView,
  Object,
  Array,
  Map,
  Set,
  WeakMap,
  Number,
  String,
  Boolean,
  Infinity,
  NaN,
  isNaN,
  isFinite,
  document: { createElement },
  $: (sel) => (dom[sel] ??= createElement('div')),
}
sandbox.self = sandbox.window = sandbox.globalThis = sandbox

vm.runInNewContext(fs.readFileSync(path.join(root, 'three.min.js'), 'utf8'), sandbox)
const TS = sandbox.THREE
const scene = new TS.Scene()
const camera = new TS.PerspectiveCamera(73, 16 / 9, 0.02, 180)
scene.add(camera)
const studio = vm.runInNewContext(
  fs.readFileSync(path.join(root, 'assets/models.js'), 'utf8') + '\nstudio',
)
function fromStudio(node) {
  const g = new TS.Group()
  g.name = node.name
  g.applyMatrix4(new TS.Matrix4().set(...node.matrix))
  for (const [vertices] of Object.values(node.parts)) {
    const geo = new TS.BufferGeometry()
    geo.setAttribute('position', new TS.Float32BufferAttribute(vertices, 3))
    g.add(new TS.Mesh(geo))
  }
  for (const child of node.children) g.add(fromStudio(child))
  return g
}
Object.assign(sandbox, {
  T: TS,
  V: TS.Vector3,
  clamp: TS.MathUtils.clamp,
  scene,
  camera,
  group: (p, x = 0, y = 0, z = 0) => {
    const g = new TS.Group()
    p.add(g)
    g.position.set(x, y, z)
    return g
  },
  mesh: (p, geo, c) => {
    const o = new TS.Mesh(geo, typeof c === 'object' ? c : new TS.MeshBasicMaterial())
    p.add(o)
    return o
  },
  studio,
  fromStudio,
  pillars: [],
  groundAt: () => 0,
  ground: () => 0,
  actors: [],
  grounded: true,
  airChain: 0,
  airScore: 0,
  beatReady: (now) => now + 0.32,
  state: 'play',
  slideUntil: 0,
  lastShot: -10,
  kick: 0,
  kills: 0,
  beatHits: 0,
  points: 0,
  speedScore: 0,
  radius: 40,
  songTime: () => 10,
  grade: () => 2,
  replayAttack: () => {},
  feedback: () => {},
  shatter: () => {},
  remove: () => {},
  casting: { current: () => currentChar },
})

for (const file of ['assets/player-hands.js', 'player-mesh.js', 'weapons.js']) {
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file })
}

const api = vm.runInNewContext(
  '({ weapon, weaponHands, arsenal, equip, poseWeapon, warmWeaponHands, handCache })',
  sandbox,
)

api.warmWeaponHands()
assert.equal(api.handCache.size, 3, 'warmWeaponHands should pre-create all 3 weapon hand rigs for active character')
api.poseWeapon(10, false, { phase: 0.25 })
let visibleHands = api.weaponHands.children.filter((c) => c.visible)
assert.equal(visibleHands.length, 1)
assert.equal(visibleHands[0].name, 'pager_Pistol')

api.equip(1)
api.poseWeapon(10.1, false, { phase: 0.5 })
visibleHands = api.weaponHands.children.filter((c) => c.visible)
assert.equal(visibleHands.length, 1)
assert.equal(visibleHands[0].name, 'pager_Guitar')

currentChar = 'miku'
api.poseWeapon(10.2, false, { phase: 0.75 })
visibleHands = api.weaponHands.children.filter((c) => c.visible)
assert.equal(visibleHands.length, 1)
assert.equal(visibleHands[0].name, 'miku_Guitar')

api.equip(2)
api.poseWeapon(10.3, false, { phase: 1.0 })
visibleHands = api.weaponHands.children.filter((c) => c.visible)
assert.equal(visibleHands.length, 1)
assert.equal(visibleHands[0].name, 'miku_Sub')

// Menu hides weapon (and therefore weaponHands)
api.poseWeapon(10.4, true, null)
assert.equal(api.weapon.visible, false)

console.log('All five character first-person hand rigs, trigger animations, and weapon viewmodel integration passed')
