'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const root = path.resolve(__dirname, '..')
const sandbox = {}
for (const file of ['analysis.js', 'timeline.js']) {
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file })
}
assert.equal(typeof sandbox.require, 'undefined', 'sandbox should not expose require')
assert.equal(typeof sandbox.process, 'undefined', 'sandbox should not expose process')

const { analyzeSong, timelineAt } = sandbox
assert.equal(typeof analyzeSong, 'function', 'analyzeSong should be defined')
assert.equal(typeof timelineAt, 'function', 'timelineAt should be defined')

// Deterministic 12s mono PCM at 22050 Hz with four distinct sections:
// 0.25..2.75s: bright high notes only (3600 Hz + 5400 Hz)
// 3.00..6.50s: sustained 60 Hz bass with smooth cosine fade-in/out
// 6.50..9.25s: silence
// 9.25s:       offbeat kick (halfway between 9.0s and 9.5s beats)
const sampleRate = 22050
const duration = 12
const kickTime = 9.25
const samples = new Float32Array(sampleRate * duration)

for (let i = 0; i < samples.length; i++) {
  const t = i / sampleRate
  if (t >= 0.25 && t < 2.75) {
    const env = 0.5 * (1 - Math.cos(2 * Math.PI * 4 * (t - 0.25)))
    samples[i] =
      env * (0.45 * Math.sin(2 * Math.PI * 3600 * t) + 0.35 * Math.sin(2 * Math.PI * 5400 * t))
  } else if (t >= 3.0 && t < 6.5) {
    let env = 1
    if (t < 3.25) env = 0.5 * (1 - Math.cos((Math.PI * (t - 3.0)) / 0.25))
    else if (t > 6.25) env = 0.5 * (1 - Math.cos((Math.PI * (6.5 - t)) / 0.25))
    samples[i] = 0.75 * env * Math.sin(2 * Math.PI * 60 * t)
  } else if (t >= kickTime && t < kickTime + 0.35) {
    const dt = t - kickTime
    const env = Math.min(1, dt / 0.003) * Math.exp(-dt / 0.09)
    const phase = 2 * Math.PI * (52 * dt + 88 * 0.03 * (1 - Math.exp(-dt / 0.03)))
    samples[i] = 0.95 * env * Math.sin(phase)
  }
}

const knownTimes = Array.from({ length: duration * 2 }, (_, i) => i * 0.5)
const chart = analyzeSong(samples, sampleRate, knownTimes)

assert.equal(chart.version, 1, 'chart.version should be 1')
assert.equal(chart.beats.length, knownTimes.length, 'chart should preserve known beat count')

function checkNormalized(value, label) {
  assert.equal(typeof value, 'number', `${label} should be a number`)
  assert.ok(
    Number.isFinite(value) && value >= 0 && value <= 1,
    `${label} should be in [0, 1], got ${value}`,
  )
}

function sampleWindow(start, end, step) {
  let count = 0
  let sumLevel = 0
  let sumHit = 0
  let maxLevel = -Infinity
  let maxHit = -Infinity
  for (let t = start; t <= end + 1e-9; t += step) {
    const state = timelineAt(chart, t)
    checkNormalized(state.bassLevel, `bassLevel@${t.toFixed(3)}`)
    checkNormalized(state.bassHit, `bassHit@${t.toFixed(3)}`)
    sumLevel += state.bassLevel
    sumHit += state.bassHit
    if (state.bassLevel > maxLevel) maxLevel = state.bassLevel
    if (state.bassHit > maxHit) maxHit = state.bassHit
    count++
  }
  return {
    meanLevel: sumLevel / count,
    maxLevel,
    meanHit: sumHit / count,
    maxHit,
  }
}

// Sanity check normalized [0..1] outputs across the entire timeline.
sampleWindow(0, duration, 0.05)

const bright = sampleWindow(0.8, 2.2, 0.02)
const steadyBass = sampleWindow(4.2, 5.8, 0.02)
const silence = sampleWindow(7.1, 8.2, 0.02)
const offbeatKick = sampleWindow(kickTime - 0.05, kickTime + 0.15, 0.01)

assert.ok(
  steadyBass.meanLevel > 0.35,
  `expected sustained 60Hz bassLevel > 0.35, got ${steadyBass.meanLevel.toFixed(3)}`,
)
assert.ok(
  bright.meanLevel < 0.3,
  `expected bright-only bassLevel < 0.3, got ${bright.meanLevel.toFixed(3)}`,
)
assert.ok(
  steadyBass.meanLevel > bright.meanLevel + 0.25,
  `expected sustained bassLevel (${steadyBass.meanLevel.toFixed(3)}) > bright (${bright.meanLevel.toFixed(3)}) + 0.25`,
)

assert.ok(
  offbeatKick.maxHit > 0.25,
  `expected offbeat kick bassHit > 0.25, got ${offbeatKick.maxHit.toFixed(3)}`,
)
assert.ok(
  offbeatKick.maxHit > steadyBass.meanHit + 0.2,
  `expected offbeat kick bassHit (${offbeatKick.maxHit.toFixed(3)}) > steady bass mean (${steadyBass.meanHit.toFixed(3)}) + 0.2`,
)
assert.ok(
  offbeatKick.maxHit > steadyBass.maxHit,
  `expected offbeat kick bassHit (${offbeatKick.maxHit.toFixed(3)}) > steady bass max (${steadyBass.maxHit.toFixed(3)})`,
)

assert.ok(
  silence.maxLevel < 0.08,
  `expected silence bassLevel < 0.08, got ${silence.maxLevel.toFixed(3)}`,
)
assert.ok(
  silence.maxHit < 0.08,
  `expected silence bassHit < 0.08, got ${silence.maxHit.toFixed(3)}`,
)

// With only two kicks, the overall loudness reference is nearly silent.
// The first hit must release in time for a second accent 160 ms later.
const sparse = new Float32Array(samples.length)
for (const start of [4, 4.16]) {
  for (let i = 0; i < sampleRate * 0.15; i++) {
    const t = i / sampleRate
    sparse[Math.round(start * sampleRate) + i] =
      0.98 * Math.sin(2 * Math.PI * 62 * t) * Math.exp(-t / 0.04)
  }
}
const pair = analyzeSong(sparse, sampleRate, knownTimes)
const before = timelineAt(pair, 3.98)
const first = timelineAt(pair, 4)
const gap = timelineAt(pair, 4.14)
const second = timelineAt(pair, 4.16)
assert.ok(before.bassHit < 0.05 && before.bassLevel < 0.05, 'kick started a frame early')
assert.ok(first.bassHit > 0.8 && first.bassLevel > 0.8, 'missing initial kick')
assert.ok(gap.bassHit < 0.3 && gap.bassLevel < 0.6, 'bass remained saturated between kicks')
assert.ok(
  second.bassHit > gap.bassHit + 0.4 && second.bassLevel > gap.bassLevel + 0.3,
  'missing second kick',
)

console.log('bass regression test passed', {
  bright: +bright.meanLevel.toFixed(3),
  steadyBass: { level: +steadyBass.meanLevel.toFixed(3), hit: +steadyBass.meanHit.toFixed(3) },
  offbeatKickHit: +offbeatKick.maxHit.toFixed(3),
  silence: { level: +silence.maxLevel.toFixed(3), hit: +silence.maxHit.toFixed(3) },
})
