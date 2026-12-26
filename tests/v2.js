'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const root = path.resolve(__dirname, '..')
const sandbox = { types: { Runner: 1, Charger: 1, Drone: 1, Shooter: 1, Heavy: 1 } }
for (const file of ['analysis.js', 'timeline.js']) {
  vm.runInNewContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file })
}

const { ANALYZERS, analyzeSong, validateChart, skipWindowAt } = sandbox
assert.ok(Array.isArray(ANALYZERS) && ANALYZERS.length >= 2, 'ANALYZERS registry missing')
assert.deepEqual(
  Array.from(ANALYZERS, (a) => a.id),
  ['v1', 'v2'],
  'expected v1 and v2 analyzers',
)
assert.throws(() => analyzeSong([], 22050, undefined, 0, 'v99'), /Unknown analyzer/)

const SAMPLE_RATE = 22050
const TAU = 2 * Math.PI

function makeRng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid])
}

// 1. Heavy distorted rock wall (132 BPM, 24s): continuous clipped power chords + kick/snare.
{
  const duration = 24
  const pcm = new Float32Array(SAMPLE_RATE * duration)
  const rng = makeRng(1337)
  const bpm = 132,
    period = 60 / bpm
  const roots = [82.41, 98.0, 110.0, 73.42]
  for (let i = 0; i < pcm.length; i++) {
    const t = i / SAMPLE_RATE
    const f = roots[Math.floor(t / (4 * period)) % roots.length]
    const raw =
      Math.sin(TAU * f * t) +
      0.8 * Math.sin(TAU * f * 1.498 * t) +
      0.7 * Math.sin(TAU * f * 2 * t) +
      0.5 * Math.sin(TAU * f * 3 * t)
    pcm[i] += 0.48 * Math.tanh(5.5 * raw)
  }
  for (let k = 0; 0.15 + k * period < duration - 0.2; k++) {
    const start = Math.round((0.15 + k * period) * SAMPLE_RATE)
    if (k % 2 === 0) {
      for (let j = 0; j < 4000 && start + j < pcm.length; j++) {
        const x = j / SAMPLE_RATE
        pcm[start + j] +=
          0.65 * Math.sin(TAU * (55 * x + 2.8 * (1 - Math.exp(-38 * x)))) * Math.exp(-14 * x)
      }
    } else {
      let prev = 0
      for (let j = 0; j < 3500 && start + j < pcm.length; j++) {
        const x = j / SAMPLE_RATE
        const r = rng() * 2 - 1
        const hp = r - 0.7 * prev
        prev = r
        pcm[start + j] +=
          0.58 * (0.45 * Math.sin(TAU * 195 * x) * Math.exp(-26 * x) + 0.65 * hp * Math.exp(-24 * x))
      }
    }
  }
  const c1 = analyzeSong(pcm, SAMPLE_RATE, undefined, 0, 'v1')
  const c2 = analyzeSong(pcm, SAMPLE_RATE, undefined, 0, 'v2')
  validateChart(c1, duration)
  validateChart(c2, duration)
  assert.equal(c1.analyzer, 'v1')
  assert.equal(c2.analyzer, 'v2')
  const bpm2 = 60 / median(c2.beats.slice(1).map((b, i) => b.time - c2.beats[i].time))
  assert.ok(Math.abs(bpm2 - bpm) < 2, `v2 distorted rock BPM off: ${bpm2}`)
  assert.ok(
    c2.percussion.snare.length >= 12 && c2.percussion.snare.length > c1.percussion.snare.length * 3,
    `v2 should recover snares under distorted guitars (v1=${c1.percussion.snare.length}, v2=${c2.percussion.snare.length})`,
  )
}

// 2. Vocal-led track (116 BPM, 28s): drumless vocal verse (0-14s) + rock chorus (14-28s).
{
  const duration = 28
  const pcm = new Float32Array(SAMPLE_RATE * duration)
  const rng = makeRng(2026)
  const bpm = 116,
    period = 60 / bpm
  const melody = [329.63, 392.0, 440.0, 392.0, 349.23, 329.63, 293.66, 329.63]
  for (let k = 0; 0.2 + k * period < duration - 0.4; k++) {
    const t0 = 0.2 + k * period
    const f0 = melody[k % melody.length] * (t0 >= 14 ? 1.5 : 1)
    const start = Math.round(t0 * SAMPLE_RATE)
    const len = Math.round(period * 0.88 * SAMPLE_RATE)
    for (let j = 0; j < len && start + j < pcm.length; j++) {
      const x = j / SAMPLE_RATE
      const env = Math.min(1, x / 0.025) * Math.min(1, (len / SAMPLE_RATE - x) / 0.04)
      const f = f0 * (1 + 0.012 * Math.sin(TAU * 5.6 * x))
      const sig =
        0.5 * Math.sin(TAU * f * x) +
        0.65 * Math.sin(TAU * 2 * f * x) +
        0.55 * Math.sin(TAU * 3 * f * x) +
        0.35 * Math.sin(TAU * 4 * f * x)
      pcm[start + j] += 0.42 * env * sig
    }
    if (t0 >= 14) {
      if (k % 2 === 0) {
        for (let j = 0; j < 3500 && start + j < pcm.length; j++) {
          const x = j / SAMPLE_RATE
          pcm[start + j] += 0.52 * Math.sin(TAU * 60 * x) * Math.exp(-15 * x)
        }
      } else {
        let prev = 0
        for (let j = 0; j < 3000 && start + j < pcm.length; j++) {
          const x = j / SAMPLE_RATE
          const r = rng() * 2 - 1
          const hp = r - 0.72 * prev
          prev = r
          pcm[start + j] +=
            0.5 * (0.4 * Math.sin(TAU * 200 * x) * Math.exp(-26 * x) + 0.65 * hp * Math.exp(-22 * x))
        }
      }
    }
  }
  const c1 = analyzeSong(pcm, SAMPLE_RATE, undefined, 0, 'v1')
  const c2 = analyzeSong(pcm, SAMPLE_RATE, undefined, 0, 'v2')
  validateChart(c1, duration)
  validateChart(c2, duration)
  const v1Verse = c1.cues.filter((c) => c.time < 14).length
  const v2Verse = c2.cues.filter((c) => c.time < 14).length
  assert.ok(
    v2Verse >= 18 && v2Verse > v1Verse + 4,
    `v2 should keep vocal verse active (v1=${v1Verse}, v2=${v2Verse})`,
  )
}

// 3. Self-contained Worker serialization check: analyzeSong.toString() must run with no outer scope.
{
  const workerSandbox = {}
  vm.runInNewContext(
    `const fn = ${analyzeSong.toString()}; result = fn(samples, rate, undefined, 0, 'v2')`,
    Object.assign(workerSandbox, {
      samples: (() => {
        const s = new Float32Array(SAMPLE_RATE * 10)
        for (let t = 0.1; t < 9.8; t += 0.5) {
          const st = Math.round(t * SAMPLE_RATE)
          for (let j = 0; j < 2000 && st + j < s.length; j++)
            s[st + j] = 0.8 * Math.sin(TAU * 62 * (j / SAMPLE_RATE)) * Math.exp((-18 * j) / SAMPLE_RATE)
        }
        return s
      })(),
      rate: SAMPLE_RATE,
    }),
  )
  validateChart(workerSandbox.result, 10)
  assert.equal(workerSandbox.result.analyzer, 'v2')
}

// 4. Spectral silence detection & skip windows (intro silence, mid-song silence, outro silence).
{
  const duration = 30
  const pcm = new Float32Array(SAMPLE_RATE * duration)
  const addBeats = (from, to) => {
    for (let t = from; t < to; t += 0.5) {
      const st = Math.round(t * SAMPLE_RATE)
      for (let j = 0; j < 2600 && st + j < pcm.length; j++) {
        const x = j / SAMPLE_RATE
        pcm[st + j] +=
          0.78 * Math.sin(TAU * (58 * x + 2.5 * (1 - Math.exp(-35 * x)))) * Math.exp(-15 * x)
      }
    }
  }
  // 0..6s: silence | 6..14s: active | 14..20s: silence | 20..25s: active | 25..30s: silence
  addBeats(6.0, 13.8)
  addBeats(20.0, 24.8)

  const chart = analyzeSong(pcm, SAMPLE_RATE, undefined, 0, 'v2')
  validateChart(chart, duration)
  assert.ok(Array.isArray(chart.skips) && chart.skips.length === 3, `expected 3 skip windows, got ${JSON.stringify(chart.skips)}`)

  // Intro skip: skips to ~5.0s (1s before song starts at 6.0s).
  const intro = skipWindowAt(chart, 0.5)
  assert.ok(intro && Math.abs(intro.target - 5.0) < 0.2, `unexpected intro skip target: ${JSON.stringify(intro)}`)
  assert.equal(skipWindowAt(chart, 4.9), null, 'intro prompt should hide once inside 1s lead-in')

  // Mid-song silent break: skips to ~19.0s (1s before music resumes at 20.0s).
  const mid = skipWindowAt(chart, 15.0)
  assert.ok(mid && Math.abs(mid.target - 19.0) < 0.25, `unexpected mid skip target: ${JSON.stringify(mid)}`)

  // Outro silence: flagged as outro, skips to ~29.0s.
  const outro = skipWindowAt(chart, 26.0)
  assert.ok(outro && outro.outro && Math.abs(outro.target - 29.0) < 0.2, `unexpected outro skip: ${JSON.stringify(outro)}`)

  // Validate skip schema rejects bad spans.
  assert.throws(() => validateChart({ ...chart, skips: [[10, 5]] }, duration), /skip windows/)
  assert.throws(() => validateChart({ ...chart, skips: [[0, 6], [4, 9]] }, duration), /skip windows/)
}

// Skip windows may be authored independently of the cues. Respect the
// first upcoming cue, including simultaneous events and the 50 ms tolerance.
{
  const chart = {
    duration: 60,
    skips: [[0, 6], [6, 7], [7, 18], [45, 60]],
    cues: [2, 5, 7, 8.05, 12, 12, 16, 25].map((time) => ({ time })),
  }
  assert.equal(skipWindowAt(chart, 6), null)
  assert.equal(skipWindowAt(chart, 8).target, 11)
  assert.equal(skipWindowAt(chart, 11), null)
  assert.equal(skipWindowAt(chart, 12).target, 15)
  assert.equal(skipWindowAt(chart, 25), null)
  assert.equal(skipWindowAt(chart, 45).target, 59)
}

console.log('v2 spectral analyzer tests passed')
