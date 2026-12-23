// Test the attack selector independently of rendering, movement and wall time.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const scene = { tracks: [], types: { Runner: {} } }
for (const name of ['timeline', 'attacks']) {
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', name + '.js'), 'utf8'), scene)
}
const { tracks, timelineAt, attackTime, validateChart } = scene
for (const [name, bpm] of [
  ['Fixture 200', 200],
  ['Fixture 230', 230],
  ['Fixture 270', 270],
]) {
  const step = 60 / bpm
  const count = 140
  const duration = Number((count * step).toFixed(4))
  const beats = Array.from({ length: count }, (_, i) => ({
    time: Number((i * step).toFixed(4)),
    energy: i >= 96 && i < 120 ? 0.35 : 0.85,
    bass: i >= 96 && i < 120 ? 0.1 : i % 2 === 0 ? 0.9 : 0.4,
    treble: 0.7,
    density: 0.65,
    onset: 0.8,
    section: i >= 96 && i < 120 ? 'break' : 'drop',
  }))
  const envLen = Math.ceil(duration * 50)
  const hit = Array(envLen).fill(0)
  const level = Array(envLen).fill(0.2)
  const kick = []
  const snare = []
  const hat = []
  for (let i = 0; i < count; i++) {
    const inBreak = i >= 96 && i < 120
    const t = beats[i].time
    if (!inBreak && i % 2 === 0) {
      kick.push([t, 0.95])
      const idx = Math.min(envLen - 1, Math.round(t * 50))
      hit[idx] = 0.9
      level[idx] = 0.9
    }
    if (i % 2 === 1) snare.push([t, 0.9])
    const ht = Number((t + step * 0.5).toFixed(4))
    if (ht < duration) hat.push([ht, 0.75])
  }
  tracks.push({
    name,
    chart: {
      version: 1,
      duration,
      beats,
      bassEnvelope: { hit, level },
      percussion: { kick, snare, hat },
      cues: [{ time: beats[4].time, type: 'Runner', bearing: 0, depth: 0 }],
      visuals: { accent: '#ff3460', lift: 1, pulse: 1 },
    },
  })
}
for (const { chart, name } of tracks) {
  const { beats, percussion } = chart
  const grid = beats.map((b) => b.time)
  for (const part of ['kick', 'snare', 'hat']) {
    const actualHits = new Set(percussion[part].map(([time]) => time))
    let used = 0
    for (let i = 0; i < beats.length; i++) {
      const t = attackTime(chart, part, i)
      if (t === null) continue
      assert.ok(t >= grid[i] && t < chart.duration && actualHits.has(t), name + ' ' + part)
      used++
    }
    assert.ok(used > 0.6 * beats.length)
  }
  for (let first = 32; first < 56; first++) {
    assert.equal(attackTime(chart, 'downbeat', first), grid[Math.ceil(first / 4) * 4])
    assert.equal(attackTime(chart, 'backbeat', first), grid[first | 1])
    const hat = attackTime(chart, 'hat', first)
    assert.ok(Math.abs((timelineAt(chart, hat).phase % 1) - 0.5) < 0.001)
  }
  // The actual arrangements lose the kick and sub for six bars.
  for (let first = 98; first < 116; first++) {
    assert.equal(attackTime(chart, 'kick', first), null, name + ' kick during break')
    assert.equal(attackTime(chart, 'bass', first), null, name + ' slam during break')
    assert.ok(attackTime(chart, 'snare', first) !== null)
    assert.ok(attackTime(chart, 'hat', first) !== null)
  }
  assert.equal(attackTime(chart, 'kick', 120), grid[120], 'drop resumes')
  assert.equal(attackTime(chart, 'hat', grid.length), null)
  assert.deepEqual(
    beats.map((b) => b.time),
    grid,
    'unchanged scoring grid',
  )
}

// Irregular beat spacing, a swung hat, an early clap, an off-grid kick and
// a stronger sub hit at another timestamp. All times are in chart seconds.
const chart = {
  version: 1,
  duration: 4,
  beats: [0, 0.5, 1, 1.5, 2, 2.4, 2.72, 3.02, 3.27, 3.52, 3.77].map((time, i) => ({
    time,
    energy: 0.78,
    bass: i === 6 ? 1 : 0.4,
    treble: i === 5 ? 1 : 0.5,
    density: 0.6,
    onset: 0.7,
    section: 'drop',
  })),
  bassEnvelope: { hit: Array(200).fill(0), level: Array(200).fill(0.65) },
  percussion: {
    kick: [
      [0, 1],
      [1.97, 1],
      [2.12, 0.93],
      [2.44, 0.7],
    ],
    snare: [
      [1.8, 1],
      [2.37, 1],
      [2.75, 0.5],
    ],
    hat: [
      [2, 1],
      [2.25, 0.7],
      [2.57, 0.7],
    ],
  },
  cues: [{ time: 2, type: 'Runner', bearing: 0, depth: 0 }],
  visuals: { accent: '#ff00ff', lift: 1, pulse: 1 },
}
chart.bassEnvelope.hit[104] = 0.14
chart.bassEnvelope.hit[118] = 0.96
validateChart(chart, chart.duration)
assert.equal(attackTime(chart, 'pulse', 0), 0)
assert.equal(attackTime(chart, 'kick', 4), 2.12)
assert.equal(attackTime(chart, 'snare', 4), 2.37)
assert.equal(attackTime(chart, 'hat', 4), 2.25)
assert.equal(attackTime(chart, 'hat', 4, [{ fire: 2.25 }]), 2.57)
assert.equal(attackTime(chart, 'bass', 4), 2.36)
assert.equal(attackTime(chart, 'backbeat', 4), 2.4)
assert.equal(attackTime(chart, 'downbeat', 5), 3.27)
const legacy = { ...chart, percussion: undefined, bassEnvelope: undefined }
validateChart(legacy, legacy.duration)
assert.equal(attackTime(legacy, 'kick', 4), 2.72)
assert.equal(attackTime(legacy, 'snare', 4), 2.4)
assert.equal(attackTime(legacy, 'hat', 4), 2.4)
assert.equal(attackTime(legacy, 'bass', 4), 2.72)

// At 80 BPM the half-time clap sits 1.5 s after the downbeat. Search a
// complete bar regardless of tempo, including its final offbeat.
const halfTime = {
  ...chart,
  duration: 9,
  beats: Array.from({ length: 12 }, (_, i) => ({ ...chart.beats[0], time: i * 0.75 })),
  percussion: { kick: [[3, 1]], snare: [[1.5, 1]], hat: [[2.625, 1]] },
  bassEnvelope: { hit: Array(450).fill(0), level: Array(450).fill(0) },
}
halfTime.bassEnvelope.hit[150] = 0.92
validateChart(halfTime, 9)
assert.equal(attackTime(halfTime, 'snare', 0), 1.5)
assert.equal(attackTime(halfTime, 'hat', 0), 2.625)
assert.equal(attackTime(halfTime, 'kick', 0), null, 'next bar starts a new window')
assert.equal(attackTime(halfTime, 'kick', 1), 3)
assert.equal(attackTime(halfTime, 'bass', 2), 3)

const edges = {
  ...chart,
  beats: [0.28, 0.56, 0.86, 1.16, 1.46].map((time) => ({ ...chart.beats[0], time })),
  bassEnvelope: { hit: Array(200).fill(0), level: Array(200).fill(0) },
}
edges.bassEnvelope.hit[14] = 0.98
edges.bassEnvelope.hit[58] = 0.9
assert.equal(attackTime(edges, 'bass', 0), 0.28)
assert.equal(attackTime(edges, 'bass', 1), 1.16)

for (const invalid of [
  [[0, 1.1]],
  [
    [2, 1],
    [1, 0.3],
  ],
  [
    [1, 1],
    [1, 0.3],
  ],
  [[4.1, 0.4]],
  [[NaN, 1]],
  [[0]],
  null,
]) {
  const percussion = { ...chart.percussion, hat: invalid }
  assert.throws(() => validateChart({ ...chart, percussion }, 4), /percussion|hat/)
}
console.log(
  'Attack timing passed for all three scores, breaks, swing, tempo changes and legacy charts',
)
