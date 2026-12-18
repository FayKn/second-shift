'use strict'

const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const root = path.resolve(__dirname, '..')
const sandbox = {}
vm.runInNewContext(fs.readFileSync(path.join(root, 'analysis.js'), 'utf8'), sandbox, {
  filename: 'analysis.js',
})
assert.equal(typeof sandbox.require, 'undefined', 'sandbox should not expose require')
assert.equal(typeof sandbox.process, 'undefined', 'sandbox should not expose process')

const { analyzeSong } = sandbox
assert.equal(typeof analyzeSong, 'function', 'analyzeSong should be defined')

for (const hint of [-1, 59, 301, Infinity, NaN]) {
  assert.throws(() => analyzeSong([], 22050, undefined, hint), /60 and 300 BPM/)
}

const SAMPLE_RATE = 22050
const DURATION = 25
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

function addKick(buf, sr, time, gain, rng) {
  const start = Math.round(time * sr)
  const len = Math.round(0.24 * sr)
  for (let i = 0; i < len && start + i < buf.length; i++) {
    if (start + i < 0) continue
    const t = i / sr
    const attack = t < 0.0015 ? t / 0.0015 : 1
    const phase = TAU * (52 * t + (108 / 34) * (1 - Math.exp(-34 * t)))
    const body = Math.tanh(1.5 * (Math.sin(phase) + 0.15 * Math.sin(2 * phase))) / Math.tanh(1.5)
    const click =
      t < 0.009
        ? (0.5 * (rng() * 2 - 1) + 0.5 * Math.sin(TAU * 1900 * t)) * Math.exp(-420 * t) * 0.28
        : 0
    buf[start + i] += gain * attack * (body * Math.exp(-10.5 * t) + click)
  }
}

function addSnare(buf, sr, time, gain, rng) {
  const start = Math.round(time * sr)
  const len = Math.round(0.2 * sr)
  let prev = 0
  for (let i = 0; i < len && start + i < buf.length; i++) {
    if (start + i < 0) continue
    const t = i / sr
    const attack = t < 0.0012 ? t / 0.0012 : 1
    const raw = rng() * 2 - 1
    const hp = raw - 0.72 * prev
    prev = raw
    const phase = TAU * (182 * t + (55 / 90) * (1 - Math.exp(-90 * t)))
    const body = Math.sin(phase) * Math.exp(-26 * t)
    const wires = hp * (0.75 * Math.exp(-21 * t) + 0.4 * Math.exp(-130 * t))
    buf[start + i] += gain * attack * (0.5 * body + 0.62 * wires)
  }
}

function addHat(buf, sr, time, gain, open, rng) {
  const start = Math.round(time * sr)
  const decay = open ? 15 : 58
  const len = Math.round((open ? 0.22 : 0.065) * sr)
  let prev1 = 0
  let prev2 = 0
  for (let i = 0; i < len && start + i < buf.length; i++) {
    if (start + i < 0) continue
    const t = i / sr
    const attack = t < 0.0008 ? t / 0.0008 : 1
    const raw = rng() * 2 - 1
    const hp1 = raw - 0.88 * prev1
    prev1 = raw
    const hp2 = hp1 - 0.88 * prev2
    prev2 = hp1
    const metal =
      0.22 * Math.sin(TAU * 4370 * t) +
      0.2 * Math.sin(TAU * 5810 * t) +
      0.18 * Math.sin(TAU * 7290 * t) +
      0.15 * Math.sin(TAU * 8620 * t)
    buf[start + i] += gain * attack * Math.exp(-decay * t) * (0.55 * hp2 + 0.45 * metal)
  }
}

function addTom(buf, sr, time, gain, pitchHz) {
  const start = Math.round(time * sr)
  const len = Math.round(0.22 * sr)
  for (let i = 0; i < len && start + i < buf.length; i++) {
    if (start + i < 0) continue
    const t = i / sr
    const attack = t < 0.0015 ? t / 0.0015 : 1
    const phase = TAU * (pitchHz * t + ((0.42 * pitchHz) / 28) * (1 - Math.exp(-28 * t)))
    buf[start + i] += gain * attack * Math.sin(phase) * Math.exp(-13 * t)
  }
}

function addCrash(buf, sr, time, gain, rng) {
  const start = Math.round(time * sr)
  const len = Math.round(0.55 * sr)
  let prev = 0
  for (let i = 0; i < len && start + i < buf.length; i++) {
    if (start + i < 0) continue
    const t = i / sr
    const attack = t < 0.002 ? t / 0.002 : 1
    const raw = rng() * 2 - 1
    const hp = raw - 0.85 * prev
    prev = raw
    const shimmer =
      0.25 * Math.sin(TAU * 3420 * t) +
      0.22 * Math.sin(TAU * 4910 * t) +
      0.2 * Math.sin(TAU * 6730 * t)
    buf[start + i] += gain * attack * Math.exp(-5.5 * t) * (0.65 * hp + 0.35 * shimmer)
  }
}

function addBass(buf, sr, time, dur, freq, gain) {
  const start = Math.round(time * sr)
  const len = Math.round(dur * sr)
  for (let i = 0; i < len && start + i < buf.length; i++) {
    if (start + i < 0) continue
    const t = i / sr
    const attack = t < 0.004 ? t / 0.004 : 1
    const release = t > dur - 0.025 ? Math.max(0, (dur - t) / 0.025) : 1
    const env = attack * release * Math.exp(-3.8 * t)
    const sig =
      Math.sin(TAU * freq * t) +
      0.42 * Math.sin(TAU * 2 * freq * t) +
      0.16 * Math.sin(TAU * 3 * freq * t)
    buf[start + i] += gain * env * sig * 0.65
  }
}

function addGuitarStab(buf, sr, time, dur, rootHz, gain) {
  const start = Math.round(time * sr)
  const len = Math.round(dur * sr)
  const chord = [rootHz, rootHz * 1.2599, rootHz * 1.4983, rootHz * 2]
  for (let i = 0; i < len && start + i < buf.length; i++) {
    if (start + i < 0) continue
    const t = i / sr
    const attack = t < 0.0025 ? t / 0.0025 : 1
    const env = attack * Math.exp(-15 * t)
    let sum = 0
    for (let c = 0; c < chord.length; c++) {
      const f = chord[c]
      sum +=
        0.55 * Math.sin(TAU * f * t) +
        0.3 * Math.sin(TAU * 2 * f * t) +
        0.15 * Math.sin(TAU * 3 * f * t)
    }
    buf[start + i] += gain * env * (sum / chord.length)
  }
}

function synthesizeSong(spec) {
  const { bpm, offset, seed, hatMode, bassProg, guitarProg, offbeatOpenHat } = spec
  const rng = makeRng(seed)
  const buf = new Float32Array(SAMPLE_RATE * DURATION)
  const period = 60 / bpm
  const step16 = period / 4
  const totalBars = Math.ceil((DURATION - offset) / (4 * period))

  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = offset + bar * 4 * period
    const isFillBar = bar > 0 && bar % 4 === 3
    const afterFill = bar > 0 && bar % 4 === 0
    const bassRoot = bassProg[bar % bassProg.length]
    const guitarRoot = guitarProg[bar % guitarProg.length]

    if (afterFill) addCrash(buf, SAMPLE_RATE, barStart, 0.34, rng)

    for (let beat = 0; beat < 4; beat++) {
      const bt = barStart + beat * period
      if (bt >= DURATION - 0.05) break
      const inFill = isFillBar && beat >= 2

      if (!inFill) {
        if (beat === 0 || beat === 2) addKick(buf, SAMPLE_RATE, bt, 0.92, rng)
        if (beat === 1 || beat === 3) addSnare(buf, SAMPLE_RATE, bt, 0.86, rng)

        // Bright dense hi-hats: 16ths or alternating 8th/16th patterns.
        const use16ths =
          hatMode === '16th' || (hatMode === 'mixed' && Math.floor(bar / 2) % 2 === 1)
        const subdivs = use16ths ? [0, 1, 2, 3] : [0, 2]
        for (const s of subdivs) {
          const ht = bt + s * step16
          if (ht >= DURATION - 0.05) break
          const isAnd = s === 2
          const open = isAnd && (offbeatOpenHat || beat === 3)
          const hatGain = open ? 0.44 : isAnd ? 0.42 : s === 0 ? 0.3 : 0.34
          addHat(buf, SAMPLE_RATE, ht, hatGain, open, rng)
        }
      } else {
        // 2-beat drum fill across beats 3 and 4 (16th-note snare & tom cascade).
        const syncopatedFill = Math.floor(bar / 4) % 2 === 1
        const fillPattern =
          beat === 2
            ? [
                [0, 'snare', 0.78],
                [1, 'snare', 0.56],
                [2, 'tomHigh', 0.74],
                [3, 'tomHigh', 0.62],
              ]
            : syncopatedFill
              ? [
                  [1, 'tomMid', 0.74],
                  [2, 'tomLow', 0.78],
                  [3, 'snare', 0.8],
                ]
              : [
                  [0, 'snare', 0.82],
                  [1, 'tomMid', 0.72],
                  [2, 'tomLow', 0.78],
                  [3, 'snare', 0.75],
                ]
        for (const [s, voice, g] of fillPattern) {
          const ft = bt + s * step16
          if (ft >= DURATION - 0.05) break
          if (voice === 'snare') addSnare(buf, SAMPLE_RATE, ft, g, rng)
          else if (voice === 'tomHigh') addTom(buf, SAMPLE_RATE, ft, g, 148)
          else if (voice === 'tomMid') addTom(buf, SAMPLE_RATE, ft, g, 118)
          else addTom(buf, SAMPLE_RATE, ft, g, 92)
        }
      }

      // Bass: downbeat anchor on some bars plus syncopated offbeat notes.
      const offTime = bt + 2 * step16
      if (!inFill && spec.downbeatBass && beat === 0) {
        addBass(buf, SAMPLE_RATE, bt, Math.min(0.28, period * 0.48), bassRoot, 0.44)
      }
      if (spec.bassOffbeats.includes(beat) && offTime < DURATION - 0.1) {
        const noteHz = beat === 2 ? bassRoot * 1.4983 : beat === 3 ? bassRoot * 1.1892 : bassRoot
        addBass(buf, SAMPLE_RATE, offTime, Math.min(0.26, period * 0.44), noteHz, 0.45)
      }
      if (!inFill && beat === 2 && bt + 3 * step16 < DURATION - 0.1) {
        addBass(
          buf,
          SAMPLE_RATE,
          bt + 3 * step16,
          Math.min(0.16, period * 0.24),
          bassRoot * 1.3348,
          0.3,
        )
      }

      // Bright offbeat guitar chord stabs.
      if (!inFill && spec.guitarOffbeats.includes(beat) && offTime < DURATION - 0.1) {
        addGuitarStab(buf, SAMPLE_RATE, offTime, Math.min(0.15, period * 0.34), guitarRoot, 0.34)
      }
      if (!inFill && beat === 1 && bar % 2 === 1 && bt + 3 * step16 < DURATION - 0.1) {
        addGuitarStab(
          buf,
          SAMPLE_RATE,
          bt + 3 * step16,
          Math.min(0.11, period * 0.22),
          guitarRoot * 1.1225,
          0.24,
        )
      }
    }
  }

  let peak = 0
  for (let i = 0; i < buf.length; i++) {
    const a = Math.abs(buf[i])
    if (a > peak) peak = a
  }
  if (peak > 0) {
    const scale = 0.92 / peak
    for (let i = 0; i < buf.length; i++) buf[i] *= scale
  }
  return buf
}

function median(values) {
  assert.ok(values.length > 0, 'median requires non-empty array')
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid])
}

function evaluateTrack({ name, bpm, offset }, chart) {
  const period = 60 / bpm
  const times = chart.beats.map((b) => b.time)
  const check = (condition, message) => assert.ok(condition, name + ' ' + message)
  check(chart.version === 1 && chart.cues.length && times.length >= 10, 'missing beats or cues')
  for (const beat of chart.beats) {
    check(beat.time >= 0 && beat.time <= DURATION, 'beat outside track')
    for (const key of ['energy', 'bass', 'treble', 'onset', 'density'])
      check(beat[key] >= 0 && beat[key] <= 1, 'invalid ' + key)
  }
  check(
    times[0] <= offset + 2.5 * period && times.at(-1) >= DURATION - 2.5 * period,
    'beats missing at start or end',
  )

  const intervals = (ts) => ts.slice(1).map((t, i) => t - ts[i])
  const error = (t) => Math.abs(t - offset - Math.round((t - offset) / period) * period)
  const gaps = intervals(times)
  check(Math.abs(median(gaps) / period - 1) <= 0.04, 'wrong median tempo')
  check(
    gaps.every((dt) => dt >= 0.72 * period && dt <= 1.32 * period),
    'bad beat interval',
  )
  check(
    gaps.every((dt, i) => !i || Math.abs(dt - gaps[i - 1]) <= 0.35 * period),
    'abrupt change',
  )
  check(
    gaps.filter((dt) => Math.abs(dt / period - 1) <= 0.12).length >= 0.9 * gaps.length,
    'inconsistent beat intervals',
  )

  // Check each third separately so short stretches of double time or offbeat
  // tracking don't disappear into a good whole-song median.
  const span = (DURATION - offset) / 3
  for (let i = 0; i < 3; i++) {
    const section = times.filter((t) => t >= offset + span * i && t < offset + span * (i + 1))
    check(
      section.length >= 4 && Math.abs(median(intervals(section)) / period - 1) <= 0.06,
      'tempo drift in third ' + (i + 1),
    )
    check(median(section.map(error)) <= 0.065, 'phase drift in third ' + (i + 1))
  }

  const tolerance = Math.max(0.055, 0.13 * period)
  const errors = times.map(error)
  const interior = []
  for (let t = offset + 2 * period; t <= DURATION - 1.5 * period; t += period) interior.push(t)
  const matched = interior.filter((t) => times.some((beat) => Math.abs(t - beat) <= tolerance))
  check(median(errors) <= 0.055, 'large median onset error')
  check(errors.filter((e) => e <= tolerance).length >= 0.85 * times.length, 'low precision')
  check(matched.length >= 0.85 * interior.length, 'low recall')
  console.log(
    name,
    (60 / median(gaps)).toFixed(1),
    'BPM, median error',
    (1000 * median(errors)).toFixed(1),
    'ms',
  )
}

const SONGS = [
  {
    name: '88bpm-groove',
    bpm: 88,
    offset: 0.2,
    seed: 1088,
    hatMode: '16th',
    offbeatOpenHat: false,
    downbeatBass: true,
    bassOffbeats: [1, 2, 3],
    guitarOffbeats: [0, 2, 3],
    bassProg: [73.42, 65.41, 82.41, 61.74],
    guitarProg: [293.66, 261.63, 329.63, 246.94],
  },
  {
    name: '120bpm-rock',
    bpm: 120,
    offset: 0.15,
    seed: 1120,
    hatMode: 'mixed',
    offbeatOpenHat: false,
    downbeatBass: true,
    bassOffbeats: [0, 2, 3],
    guitarOffbeats: [0, 1, 3],
    bassProg: [82.41, 98.0, 110.0, 73.42],
    guitarProg: [329.63, 392.0, 440.0, 293.66],
  },
  {
    name: '128bpm-drive',
    bpm: 128,
    offset: 0.25,
    seed: 1128,
    hatMode: '16th',
    offbeatOpenHat: true,
    downbeatBass: false,
    bassOffbeats: [0, 1, 2, 3],
    guitarOffbeats: [0, 2, 3],
    bassProg: [65.41, 73.42, 87.31, 82.41],
    guitarProg: [261.63, 293.66, 349.23, 329.63],
  },
]

for (const spec of SONGS) {
  evaluateTrack(spec, analyzeSong(synthesizeSong(spec), SAMPLE_RATE))
}

// A rough hint should select the intended half-time pulse while still
// aligning to real drum hits, even when the entered tempo is a bit off.
const slow = { ...SONGS[0], bpm: 80, name: '80bpm-guided' }
evaluateTrack(slow, analyzeSong(synthesizeSong(slow), SAMPLE_RATE, undefined, 82))
console.log('drums regression test passed')
