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
const allRigs = [...weapons, 'Legs']

assert.deepEqual(Object.keys(hands).sort(), [...characters].sort(), 'All five characters must have hands')

for (const charId of characters) {
  assert.deepEqual(
    Object.keys(hands[charId]).sort(),
    [...allRigs].sort(),
    `${charId} must have hands for all three weapons plus Legs`,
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

  // Verify character-specific first-person legs & boots rig and slide kick pose.
  const legs = context.playerLegsMesh(charId)
  assert.ok(legs, `playerLegsMesh(${charId}) must return a SkinnedMesh`)
  assert.equal(legs.isSkinnedMesh, true)
  const legBones = Array.from(legs.skeleton.bones, (b) => b.name)
  assert.deepEqual(legBones, ['Hips', 'Thigh_R', 'Knee_R', 'Thigh_L', 'Knee_L'])
  const kneeLIdx = legBones.indexOf('Knee_L')
  const legPos = legs.geometry.attributes.position
  const legSI = legs.geometry.attributes.skinIndex
  const legSW = legs.geometry.attributes.skinWeight
  let leftBootVert = -1,
    minY = Infinity
  for (let i = 0; i < legPos.count; i++) {
    const a = legSI.getX(i),
      b = legSI.getY(i)
    assert.ok(a < legBones.length && b < legBones.length)
    assert.ok(Math.abs(legSW.getX(i) + legSW.getY(i) - 1) < 1e-6)
    const wKneeL = (a === kneeLIdx ? legSW.getX(i) : 0) + (b === kneeLIdx ? legSW.getY(i) : 0)
    if (wKneeL > 0.9 && legPos.getY(i) < minY) {
      minY = legPos.getY(i)
      leftBootVert = i
    }
  }
  assert.ok(leftBootVert >= 0, `${charId} legs must weight Knee_L boot vertices`)
  const standBoot = new T.Vector3()
  const slideBoot = new T.Vector3()
  legs.pose({ slide: 0, stride: 0, strideAmp: 0, air: 0 })
  legs.getVertexPosition(leftBootVert, standBoot)
  legs.pose({ slide: 1, stride: 0, strideAmp: 0, air: 0 })
  legs.getVertexPosition(leftBootVert, slideBoot)
  assert.ok(
    slideBoot.z < standBoot.z - 0.55,
    `${charId} slide pose must kick left boot boldly forward (-Z), got stand=${standBoot.z} slide=${slideBoot.z}`,
  )
  legs.dispose()
}

// Verify full-body stage mood overlays (victory / fail / pause) on playerMesh.
vm.runInContext(fs.readFileSync(path.join(root, 'assets/player-models.js'), 'utf8'), context)
const stageMesh = context.playerMesh('pager')
stageMesh.animate(1.0, null, 'pause')
const pauseBlink = stageMesh.morphTargetInfluences[0]
stageMesh.animate(1.0, null, 'fail')
assert.ok(stageMesh.morphTargetInfluences[0] >= 0.44, 'Fail mood should half-close eyelids')
stageMesh.animate(1.0, null, 'victory')
const vicHead = stageMesh.skeleton.getBoneByName('Head').matrixWorld.clone()
stageMesh.animate(1.25, null, 'victory')
assert.ok(!stageMesh.skeleton.getBoneByName('Head').matrixWorld.equals(vicHead), 'Victory mood should groove live')
assert.ok(pauseBlink >= 0)
stageMesh.dispose()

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
  slideStarted: -1,
  lastShot: -10,
  kick: 0,
  kills: 0,
  beatHits: 0,
  points: 0,
  speedScore: 0,
  radius: 40,
  player: new TS.Vector3(0, 0, 3),
  height: 0,
  yaw: 0,
  pitch: 0,
  cameraRoll: 0,
  walk: 0,
  velocity: new TS.Vector3(),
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
  '({ weapon, weaponHands, playerLegsGroup, arsenal, equip, shoot, poseWeapon, warmWeaponHands, triggerFlourish, cancelFlourish, handCache, legsCache, receiver })',
  sandbox,
)

api.warmWeaponHands()
assert.equal(api.handCache.size, 3, 'warmWeaponHands should pre-create all 3 weapon hand rigs for active character')
assert.equal(api.legsCache.size, 1, 'warmWeaponHands should pre-create active character legs rig')
api.poseWeapon(10, false, { phase: 0.25 })
let visibleHands = api.weaponHands.children.filter((c) => c.visible)
assert.equal(visibleHands.length, 1)
assert.equal(visibleHands[0].name, 'pager_Pistol')
assert.equal(api.playerLegsGroup.visible, false, 'Legs stay hidden when standing level')

// Micro ground slide-jump-dash (<65ms) must NOT flash-pop legs into frame.
sandbox.slideStarted = 10.02
sandbox.slideUntil = 12
api.poseWeapon(10.05, false, { phase: 0.3 })
assert.equal(api.playerLegsGroup.visible, false, 'Micro ground slide-dash-jump should not flash legs')

// Committed slide (>65ms) glides legs smoothly into view, and weapon roll damps smoothly instead of snapping.
const rollBefore = api.weapon.rotation.z
api.poseWeapon(10.12, false, { phase: 0.35 })
assert.equal(api.playerLegsGroup.visible, true, 'Committed slide reveals legs')
assert.ok(
  api.weapon.rotation.z < rollBefore - 0.05 && api.weapon.rotation.z > rollBefore - 0.35,
  'Weapon slide roll should damp smoothly rather than hard-snapping 0.42 rad in one frame',
)
sandbox.slideUntil = 0
sandbox.slideStarted = -1
sandbox.pitch = -0.7
api.poseWeapon(10.5, false, { phase: 0.4 })
assert.equal(api.playerLegsGroup.visible, true, 'Legs appear when looking down')
sandbox.pitch = 0

// Echo weapon flourish pops & spins the desk phone handset, and shooting cancels it cleanly.
api.triggerFlourish(11.0, false)
api.poseWeapon(11.4, false, { phase: 0.5 })
assert.ok(api.receiver.position.y > 0.06, 'Echo flourish should pop handset into the air')
assert.ok(Math.abs(api.receiver.rotation.x) > 0.8, 'Echo flourish should spin handset')
api.cancelFlourish()
api.poseWeapon(11.45, false, { phase: 0.55 })
assert.ok(Math.abs(api.receiver.position.y - 0.024) < 0.02, 'Cancelling flourish restores handset')

api.equip(1)
api.poseWeapon(10.1, false, { phase: 0.5 })
assert.ok(Math.abs(api.weapon.scale.x - 0.57) < 1e-6, 'Overdrive guitar should be +30% bigger (0.57 scale)')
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
