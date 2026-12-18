// Plain data in and out so the same analyzer works offline, in the browser
// and in the soundtrack build. Time measurements in the chart are seconds.
function analyzeSong(samples, sampleRate, knownTimes) {
  const fps = 200,
    hop = sampleRate / fps,
    count = Math.floor(samples.length / hop),
    duration = samples.length / sampleRate
  const series = () => new Float32Array(count)
  const bass = series(),
    lowPower = series(),
    treble = series(),
    energy = series(),
    flux = series(),
    novelty = series()
  const alpha = 1 - Math.exp((-2 * Math.PI * 165) / sampleRate),
    beta = 1 - Math.exp((-2 * Math.PI * 3200) / sampleRate)
  const dcRate = 1 - Math.exp((-2 * Math.PI * 20) / sampleRate)
  let low = 0,
    filtered = 0,
    dc = 0,
    mid = 0,
    mean = 0.02
  for (let i = 0; i < count; i++) {
    let b = 0,
      h = 0,
      e = 0
    for (let j = Math.floor(i * hop); j < Math.floor((i + 1) * hop); j++) {
      const x = samples[j]
      low += alpha * (x - low)
      // Separate visual band. A second low-pass rejects bright percussion
      // and the slow filter removes DC and subsonic drift.
      filtered += alpha * (low - filtered)
      dc += dcRate * (filtered - dc)
      lowPower[i] += (filtered - dc) ** 2 / hop
      mid += beta * (x - mid)
      b += low * low
      h += (x - mid) ** 2
      e += x * x
    }
    bass[i] = Math.sqrt(b / hop)
    treble[i] = Math.sqrt(h / hop)
    energy[i] = Math.sqrt(e / hop)
    mean += 0.035 * (energy[i] - mean)
    const inc = (arr) => Math.max(0, arr[i] - (arr[i - 1] || 0))
    flux[i] = (0.6 * inc(bass) + inc(energy) + 1.4 * inc(treble)) / (0.055 + mean)
  }
  const peaks = []
  for (let i = 1; i < count - 1; i++) {
    if (flux[i] < 0.14 || flux[i] < flux[i - 1] || flux[i] <= flux[i + 1]) continue
    if (i - peaks.at(-1) < 7) {
      if (flux[i] < flux[peaks.at(-1)]) continue
      peaks.pop()
    }
    peaks.push(i)
  }
  for (const i of peaks) {
    for (let j = -4; j <= 4; j++)
      if (i + j >= 0 && i + j < count)
        novelty[i + j] = Math.max(novelty[i + j], flux[i] * (1 - Math.abs(j) / 5))
  }
  if (!knownTimes && peaks.length < 5)
    throw new Error('No clear attacks detected. Try a track with a stronger rhythm.')
  function percentile(seq, p) {
    const copy = seq.slice().sort((a, b) => a - b)
    return Math.max(0.001, copy[Math.floor(copy.length * p)] || 0)
  }
  const peakRef = percentile(
    peaks.map((i) => flux[i]),
    0.92,
  )
  const energyRef = percentile(energy, 0.91),
    bassRef = percentile(bass, 0.92),
    highRef = percentile(treble, 0.92)
  // Estimate local period from transient autocorrelation in overlapping windows.
  // Score several multiples, resolving octave alternatives against the pulse train.
  function estimate(center, pulse, attacks) {
    const lo = Math.max(0, center - 520),
      hi = Math.min(count, center + 520)
    const correlation = new Float32Array(485)
    // Divide by the tapered overlap for each lag. Limit the correction
    // when only a sliver of the window remains at a song boundary.
    const mass = new Float32Array(hi - lo + 1)
    for (let i = lo; i < hi; i++) {
      const weight = 1 - (0.65 * Math.abs(center - i)) / 520
      mass[i - lo + 1] = mass[i - lo] + weight
      if (!attacks[i]) continue
      for (let j = 35; j < Math.min(485, hi - i); j++)
        correlation[j] += weight * attacks[i] * pulse[i + j]
    }
    for (let j = 35; j < correlation.length; j++)
      correlation[j] /= Math.max(mass[hi - lo - j], 0.4 * mass[hi - lo])
    let best = 0,
      period = 0
    for (let lag = 37; lag <= 160; lag += 0.5) {
      // Prefer the fundamental to longer repeats when evidence is close.
      const prior = 1 + 0.22 * Math.tanh((62 - lag) / 38)
      const score =
        (correlation[Math.round(lag)] +
          0.67 * correlation[lag * 2] +
          0.42 * correlation[Math.round(lag * 3)]) *
        prior
      if (score > best) {
        best = score
        period = lag
      }
    }
    return period
  }
  function trackBeats() {
    // Keep bright hits for chart features, but favor attacks with a
    // low-frequency body over offbeat hats for tempo and phase.
    const pulse = series(),
      attacks = series()
    for (const i of peaks) {
      let body = 0,
        total = 0
      for (let j = i; j < Math.min(count, i + 6); j++) {
        body += bass[j]
        total += energy[j]
      }
      attacks[i] = Math.min(2, flux[i]) * (0.15 + (0.85 * body) / (total + 0.001))
      for (let j = -4; j <= 4; j++)
        if (i + j >= 0 && i + j < count)
          pulse[i + j] = Math.max(pulse[i + j], attacks[i] * (1 - Math.abs(j) / 5))
    }
    const raw = []
    for (let i = 0; i < count; i += 100) raw.push(estimate(i, pulse, attacks))
    // Use both sides of each window to suppress short octave jumps.
    const periods = raw.map((period, i) => {
      const local = raw
        .slice(Math.max(0, i - 2), i + 3)
        .filter(Boolean)
        .sort((a, b) => a - b)
      return local[Math.floor(local.length / 2)] || period
    })
    let last = periods.find(Boolean) || 80
    for (let i = 0; i < periods.length; i++) last = periods[i] ||= last
    const pulseRef = percentile(
      peaks.map((i) => attacks[i]),
      0.92,
    )
    // Dynamic programming chooses a continuous path of attacks, inserting
    // predicted beats through fills and allowing the interval to change locally.
    const path = new Int32Array(count),
      scores = series()
    const first = peaks.find((i) => attacks[i] > pulseRef * 0.25) ?? peaks[0]
    for (let i = first; i < count; i++) {
      const local = Math.min(periods.length - 1, Math.round(i / 100))
      let best = 0,
        pre = -1
      // At abrupt transitions a beat can straddle two tempo estimates.
      // Let strong transients choose either side of the change.
      for (const delta of [0, -1, 1, -2, 2]) {
        const p = periods[local + delta]
        if (!p || (delta !== 0 && p === periods[local])) continue
        for (let d = Math.round(p * 0.79); d <= Math.min(i - first, p * 1.21); d++) {
          const candidate = scores[i - d] - 10 * ((d - p) / p) ** 2 - 0.075 * Math.abs(delta)
          if (candidate > best) {
            pre = i - d
            best = candidate
          }
        }
      }
      const accent = Math.min(2, pulse[i] / pulseRef)
      scores[i] = best + 0.065 + accent
      path[i] = pre
    }
    let i = count - 1
    for (let j = count - 2; j >= Math.max(first, count - periods.at(-1)); j--)
      if (scores[j] > scores[i]) i = j
    const times = []
    while (i >= first) {
      times.push(i / fps)
      i = path[i]
    }
    return times.reverse()
  }
  const times = knownTimes ?? trackBeats()
  const norm = (x, ref) => Math.min(1, Math.round((1000 * x) / ref) / 1000)
  // Center the 40 ms window so a kick on the next 20 ms frame can't
  // saturate this one. Include the peak for sparse tracks whose 91st
  // percentile is near silence, while keeping bright mixes subdued.
  const bassEnvelope = { level: [], hit: [] }
  let reference = Math.max(0.015, energyRef * 0.8)
  for (let frame = 0; frame < Math.ceil(duration * 50); frame++) {
    let power = 0
    for (let j = frame * 4 - 4; j < frame * 4 + 4; j++) power += lowPower[j] ?? 0
    const rms = Math.sqrt(power / 8)
    reference = Math.max(reference, rms * 0.8)
    bassEnvelope.level.push(rms)
  }
  let level = 0,
    hit = 0
  for (let i = 0; i < bassEnvelope.level.length; i++) {
    // Bound the decay state itself so each accent can release immediately.
    const rms = Math.min(1, bassEnvelope.level[i] / reference)
    hit = Math.min(1, Math.max(hit * 0.77, (rms - level - 0.065) * 1.5))
    level = Math.max(rms, level * 0.86)
    bassEnvelope.level[i] = norm(level, 1)
    bassEnvelope.hit.push(norm(hit, 1))
  }
  const beats = times.map((time, i) => {
    const at = Math.round(time * fps)
    const end = Math.min(count, Math.round((times[i + 1] ?? duration) * fps))
    let e = 0,
      b = 0,
      h = 0,
      onset = 0,
      attacks = 0
    for (let j = Math.max(0, at - 4); j < end; j++) {
      if (j <= at + 6) onset = Math.max(onset, flux[j])
      if (j < at) continue
      if (novelty[j] === flux[j] && flux[j] > 0.3 * peakRef) attacks++
      e += energy[j]
      b += bass[j]
      h += treble[j]
    }
    const span = Math.max(1, end - at)
    return {
      time: Number(time.toFixed(5)),
      energy: norm(e / span, energyRef),
      bass: norm(b / span, bassRef),
      treble: norm(h / span, highRef),
      onset: norm(onset, peakRef),
      density: norm(attacks, span / 15),
    }
  })
  const cues = []
  const average = (i, step) => {
    let sum = 0
    for (let j = 0; j < 4; j++)
      sum += beats[Math.max(0, Math.min(beats.length - 1, i + step * j))].energy
    return sum / 4
  }
  const lastUsed = {}
  let last = -2
  for (let i = 0; i < beats.length; i++) {
    const beat = beats[i],
      { time, energy, bass, treble, onset, density } = beat
    const before = average(i, -1),
      after = average(i, 1)
    beat.section =
      after < 0.31
        ? 'break'
        : after - before > 0.105
          ? 'build'
          : after > 0.56 && bass > 0.44
            ? 'drop'
            : 'groove'
    if (time < 1.8 || time > duration - 1 || energy < 0.045) continue
    const weight = 0.43 * energy + 0.26 * onset + 0.16 * density + 0.15 * bass
    if (time - last < 1.34 - Math.min(0.94, weight * 1.4)) continue
    const roles = {
      Runner: 0.45 * energy + 0.38 * density,
      Charger: 0.6 * onset + 0.25 * energy,
      Drone: 0.88 * treble + 0.15 * (1 - bass),
      Shooter: 0.45 * density + 0.35 * treble,
      Heavy: 0.84 * bass + 0.09 * energy,
    }
    for (const name in roles) roles[name] -= Math.max(0, 1 - (time - (lastUsed[name] ?? -10)) / 4)
    const type =
      cues.length === 0 ? 'Runner' : Object.keys(roles).sort((a, b) => roles[b] - roles[a])[0]
    lastUsed[type] = last = time
    cues.push({
      time,
      type,
      bearing: (cues.length % 2 ? -1 : 1) * Math.round(2 * treble),
      depth: Math.round((1 - bass) * 2),
    })
  }
  if (!cues.length) throw new Error('No playable section found in this song.')
  const brightness = beats.reduce((sum, b) => sum + b.treble, 0) / beats.length
  return {
    version: 1,
    duration,
    bassEnvelope,
    beats,
    cues,
    visuals: { accent: brightness > 0.46 ? '#ff3460' : '#00cede', lift: 1, pulse: 1 },
  }
}

// When composing the built-in tracks the exact beat locations are available.
// Derive intensity and combat from the mixed PCM using the same feature pass.
if (typeof process !== 'undefined' && typeof require === 'function' && require.main === module) {
  const input = require('fs').readFileSync(0)
  const [rate, bpm, count] = process.argv.slice(2).map(Number)
  const pcm = new Float32Array(input.buffer, input.byteOffset, input.byteLength / 4)
  const grid = Array.from({ length: count }, (_, i) => (60 * i) / bpm)
  process.stdout.write(JSON.stringify(analyzeSong(pcm, rate, grid)))
}
