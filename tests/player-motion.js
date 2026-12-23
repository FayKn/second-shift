'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const T = require('../three.min.js')
const context = vm.createContext({ T, atob, Uint8Array, Int8Array, Float32Array, Uint16Array })
for (const file of ['assets/player-models.js', 'player-mesh.js', 'timeline.js']) {
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8'), context, {
    filename: file,
  })
}
const hair = {
  pager: 'Braid2',
  cache: 'Bun',
  standby: 'Fringe_L',
  miku: 'Tail3_R',
  teto: 'Drill2_L',
}
const models = vm.runInContext('playerModels', context)
assert.deepEqual(Object.keys(models), Object.keys(hair))

// Same four counts in two different tempi, with the change in the middle.
const chart = {
  duration: 4,
  beats: [0, 0.5, 1, 1.5, 2, 2.25, 2.5, 2.75, 3].map((time) => ({ time, bass: 1 })),
}
for (const [id, data] of Object.entries(models)) {
  const mesh = context.playerMesh(id)
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes
  const head = mesh.skeleton.getBoneByName('Head')
  const lock = mesh.skeleton.getBoneByName(hair[id])
  const boneIndex = mesh.skeleton.bones.indexOf(lock)
  let weighted = 0
  const soles = []
  for (let i = 0; i < position.count; i++) {
    const a = skinIndex.getX(i),
      b = skinIndex.getY(i)
    assert.ok(a < mesh.skeleton.bones.length && b < mesh.skeleton.bones.length)
    assert.ok(Math.abs(skinWeight.getX(i) + skinWeight.getY(i) - 1) < 1e-6)
    if (a === boneIndex || b === boneIndex) weighted++
    if (position.getY(i) < 0.15) soles.push(i)
  }
  assert.ok(weighted > 0 && soles.length > 0, id)
  const point = new T.Vector3()
  function pose(seconds, playhead) {
    mesh.animate(seconds, playhead === undefined ? null : context.timelineAt(chart, playhead))
    const localHair = head
      .getWorldQuaternion(new T.Quaternion())
      .invert()
      .multiply(lock.getWorldQuaternion(new T.Quaternion()))
    return { head: head.matrixWorld.clone(), localHair }
  }
  const idle = pose(0)
  assert.ok(!pose(1).head.equals(idle.head), id + ' idle')
  pose((data.seconds * data.eyelids.indexOf(1)) / (data.eyelids.length - 1))
  assert.equal(mesh.morphTargetInfluences[0], 1)
  assert.ok(mesh.geometry.morphAttributes.position[0].array.some((v) => v !== 0))
  assert.ok(pose(8).head.equals(idle.head))
  assert.equal(mesh.morphTargetInfluences[0], 0)

  // Keep the idle clock at the same phase to isolate the beat layer.
  const down = pose(16, 0),
    up = pose(24, 0.25)
  assert.ok(down.head.elements[13] < up.head.elements[13] - 0.01, id + ' nod')
  assert.ok(down.localHair.angleTo(up.localHair) > 0.05, id + ' independent hair motion')
  assert.ok(pose(32, 2.125).head.equals(up.head), id + ' tempo change')
  assert.ok(pose(40, 0).head.equals(down.head), id + ' seek')
  for (let f = 0; f <= 48; f++) {
    pose(40 + f / 24, f / 24)
    let floor = Infinity
    for (const i of soles) floor = Math.min(floor, mesh.getVertexPosition(i, point).y)
    assert.ok(Math.abs(floor) < 0.001, id + ' foot contact at frame ' + f)
  }
  assert.ok(pose(48).head.equals(idle.head), id + ' return to idle')
  mesh.dispose()
}
console.log('All five rigs passed idle, blink, beat, tempo, seek and foot contact checks')
