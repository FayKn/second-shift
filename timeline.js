// Some browsers report the same playback position for several frames.
// Interpolate only between live audio ticks and never run ahead by over 50ms.
function mediaClock(media) {
  let anchor,
    stamp,
    last,
    running = false
  for (const event of ['pause', 'seeking', 'waiting', 'loadstart', 'ended', 'playing', 'seeked']) {
    media.addEventListener(event, () => {
      running = event === 'playing' || (event === 'seeked' && !media.paused)
      anchor = undefined
    })
  }
  return (now = performance.now()) => {
    const raw = media.currentTime
    if (!running || media.paused || media.seeking || media.readyState < 3) {
      anchor = undefined
      return raw
    }
    if (anchor !== raw) {
      if (anchor === undefined || raw < anchor) last = raw
      anchor = raw
      stamp = now
    }
    last = Math.max(last, raw + Math.min(0.05, (now - stamp) / 1000))
    return last
  }
}

// Locate adjacent real beat timestamps. Extrapolate only the visual phase
// outside the analyzed range, never award a timing bonus for a phantom beat.
function timelineAt(chart, time) {
  const beats = chart.beats
  let lo = 0,
    hi = beats.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (beats[mid].time <= time) lo = mid
    else hi = mid
  }
  const current = beats[lo],
    next = beats[hi]
  const interval = next.time - current.time
  const fraction = (time - current.time) / interval
  const envelope = chart.bassEnvelope
  let bassLevel = 0,
    bassHit = 0
  if (time >= 0 && time < chart.duration) {
    if (envelope) {
      const frame = time * 50,
        i = Math.floor(frame),
        frac = frame - i
      const lvl = envelope.level,
        ht = envelope.hit
      const l0 = lvl[i]
      bassLevel = l0 + ((lvl[i + 1] ?? l0) - l0) * frac
      const h0 = ht[i]
      bassHit = h0 + ((ht[i + 1] ?? h0) - h0) * frac
    } else if (fraction >= 0) {
      // Older charts have one measurement per beat.
      bassLevel = current.bass + (next.bass - current.bass) * Math.min(1, fraction)
    }
  }
  return {
    bassLevel,
    bassHit,
    current: fraction >= 1 ? next : current,
    next,
    interval,
    phase: lo + fraction,
    delta: time - (fraction > 0.5 ? next : current).time,
  }
}
let _offsetEl,
  _offsetStr = '',
  _offsetSec = 0
function timingOffset() {
  if (!_offsetEl && typeof $ === 'function') _offsetEl = $('#offset')
  const raw = _offsetEl ? _offsetEl.value : '0'
  if (raw !== _offsetStr) {
    _offsetStr = raw
    _offsetSec = Number(raw) / 1000
  }
  return (tracks[index]?.offset ?? 0) + _offsetSec
}
function playhead(t) {
  return timelineAt(tracks[index].chart, t - timingOffset())
}
// Average a few adjacent intervals to suppress analysis jitter in the readout.
// Exclude outliers and intervals on the other side of a tempo change.
let _bpmBeats = null,
  _bpmCenter = -1,
  _bpmVal = 0
const _bpmBuf = new Float64Array(7)
function localBpm(beats, phase) {
  const center = Math.max(0, Math.min(beats.length - 2, Math.floor(phase)))
  if (beats === _bpmBeats && center === _bpmCenter) return _bpmVal
  const lo = Math.max(0, center - 3),
    hi = Math.min(center + 3, beats.length - 2)
  let len = 0
  for (let i = lo; i <= hi; i++) {
    const v = beats[i + 1].time - beats[i].time
    let j = len - 1
    while (j >= 0 && _bpmBuf[j] > v) {
      _bpmBuf[j + 1] = _bpmBuf[j]
      j--
    }
    _bpmBuf[j + 1] = v
    len++
  }
  const median = _bpmBuf[len >> 1],
    tol = median * 0.12
  let sum = 0,
    count = 0
  for (let i = 0; i < len; i++) {
    const d = _bpmBuf[i]
    if (Math.abs(d - median) <= tol) {
      sum += d
      count++
    }
  }
  _bpmBeats = beats
  _bpmCenter = center
  _bpmVal = Math.round((60 * count) / sum)
  return _bpmVal
}
// Convert a local beat interval (seconds) into a clamped BPM and smooth pace multiplier.
// Centered at 180 BPM (1.0x): slower tracks breathe (~0.85x at 120 BPM) while
// high-BPM tracks ramp up decisively (~1.25x at 280 BPM).
function tempoBpm(interval) {
  if (!Number.isFinite(interval) || interval <= 0) return 180
  return Math.max(60, Math.min(320, 60 / interval))
}
function tempoPace(interval) {
  const bpm = tempoBpm(interval)
  return Math.max(0.72, Math.min(1.38, 0.55 + (bpm / 180) * 0.45))
}
function describeChart(chart) {
  const tempos = chart.beats
    .slice(1)
    .map((_, i) => localBpm(chart.beats, i))
    .sort((a, b) => a - b)
  const at = (q) => Math.round(tempos[Math.floor(tempos.length * q)])
  return at(0.9) - at(0.1) > 9 ? at(0.1) + '–' + at(0.9) : String(at(0.5))
}

function validateChart(chart, duration) {
  const within = (n, a, b) => Number.isFinite(n) && n >= a && n <= b
  if (
    chart.version !== 1 ||
    !within(chart.duration, duration - 0.2, duration + 0.2) ||
    !within(chart.offset ?? 0, -5, 5)
  )
    throw Error('Check the version, offset and song duration.')
  const { beats, cues, visuals } = chart
  if (chart.percussion !== undefined) {
    for (const key of ['kick', 'snare', 'hat']) {
      const hits = chart.percussion?.[key]
      if (!Array.isArray(hits)) throw Error('Check percussion tracks.')
      let prev = -1
      for (const hit of hits) {
        if (
          !Array.isArray(hit) ||
          hit.length !== 2 ||
          !within(hit[0], 0, chart.duration) ||
          hit[0] <= prev ||
          !within(hit[1], 0, 1)
        )
          throw Error('Check ' + key + ' hit times and strengths.')
        prev = hit[0]
      }
    }
  }
  if (chart.bassEnvelope !== undefined) {
    for (const key of ['level', 'hit']) {
      const samples = chart.bassEnvelope?.[key]
      if (
        !Array.isArray(samples) ||
        samples.length !== Math.ceil(chart.duration * 50) ||
        !samples.every((value) => within(value, 0, 1))
      )
        throw Error('Check bass envelope samples.')
    }
  }
  if (chart.skips !== undefined) {
    if (!Array.isArray(chart.skips)) throw Error('Check skip windows.')
    let prev = -1
    for (const span of chart.skips) {
      if (
        !Array.isArray(span) ||
        span.length !== 2 ||
        !within(span[0], 0, chart.duration) ||
        !within(span[1], span[0], chart.duration) ||
        span[0] < prev
      )
        throw Error('Check skip windows.')
      prev = span[1]
    }
  }
  if (!Array.isArray(beats) || beats.length < 2 || !Array.isArray(cues) || !cues.length)
    throw Error('Missing beats or cues.')
  let previous = -1
  for (const beat of beats) {
    if (
      !within(beat.time, Math.max(0, previous + 0.075), duration) ||
      !['bass', 'treble', 'energy', 'onset', 'density'].every((k) => within(beat[k], 0, 1)) ||
      typeof beat.section !== 'string'
    )
      throw Error('Check beat order, timing and signal values.')
    previous = beat.time
  }
  previous = 0
  for (const cue of cues) {
    if (
      !within(cue.time, previous, duration) ||
      typeof cue.type !== 'string' ||
      !Object.hasOwn(types, cue.type) ||
      (cue.force !== undefined && typeof cue.force !== 'boolean') ||
      !within(cue.bearing, -2, 2) ||
      !within(cue.depth, 0, 2)
    )
      throw Error('Check enemy type, cue order and position.')
    previous = cue.time
  }
  function validateVisuals(style) {
    if (
      typeof style?.accent !== 'string' ||
      !/^#[a-f0-9]{6}$/i.test(style.accent) ||
      !within(style.lift, 0, 2) ||
      !within(style.bass ?? 1, 0, 2) ||
      !within(style.pulse, 0, 2)
    )
      throw Error('Check chart visuals.')
  }
  validateVisuals(visuals)
  for (const beat of beats) if (beat.visuals) validateVisuals({ ...visuals, ...beat.visuals })
}

// Find an active silent/unmapped window at `time` (chart seconds) and return the
// jump target 1 second before audio/mapping resumes, or null if nothing should skip.
function skipWindowAt(chart, time) {
  const leadIn = 1
  const minRemaining = 0.45
  let spans = chart.skips
  if (!Array.isArray(spans)) {
    // Fallback for older saved charts without precomputed spectral silence spans.
    spans = []
    if (chart.cues.length && chart.cues[0].time >= 4.5) spans.push([0, chart.cues[0].time])
  }
  for (const [start, end] of spans) {
    if (end - start < 2.5) continue
    if (time < start - 0.05 || time >= end - leadIn - minRemaining) continue
    let resume = end
    // Never skip past an upcoming mapped cue.
    for (const cue of chart.cues) {
      if (cue.time > time + 0.05 && cue.time < resume) {
        resume = cue.time
        break
      }
    }
    const target = Math.max(0, resume - leadIn)
    if (target - time < minRemaining) continue
    return { start, end: resume, target, outro: end >= chart.duration - 0.25 }
  }
  return null
}
