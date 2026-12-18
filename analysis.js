// Plain data in and out so the same analyzer works offline, in the browser
// and in the soundtrack build. Time measurements in the chart are seconds.
function analyzeSong(samples, sampleRate, knownTimes, hint = 0) {
  if (hint !== 0 && !(Number.isFinite(hint) && hint >= 60 && hint <= 300))
    throw new RangeError('Use a tempo guide between 60 and 300 BPM or 0 for automatic timing.')
  const fps = 200,
    hop = sampleRate / fps,
    count = Math.floor(samples.length / hop),
    duration = samples.length / sampleRate
  const series = () => new Float32Array(count)
  const bass = series(),
    lowPower = series(),
    body = series(),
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
      body[i] += (mid - low) ** 2 / hop
      h += (x - mid) ** 2
      e += x * x
    }
    body[i] = Math.sqrt(body[i])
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
  // Follow a sequence of tempos. A fill has to outweigh several neighbouring
  // windows before the tracker will switch to a different subdivision.
  function tempoPath(pulse, attacks) {
    // Test 60–300 BPM in half-frame steps, updating every half-second.
    const minLag = 40,
      maxLag = 200
    const width = 2 * (maxLag - minLag) + 1
    const path = []
    let previous = new Float64Array(width),
      winner = Math.round(2 * ((fps * 60) / (hint || 120) - minLag))
    for (let center = 0; center < count; center += 100) {
      const lo = Math.max(0, center - 650),
        hi = Math.min(count, center + 650)
      const corr = new Float32Array(4 * maxLag + 1)
      const mass = new Float32Array(hi - lo + 1)
      for (let i = lo; i < hi; i++) {
        const w = 1 - (0.75 * Math.abs(i - center)) / 650
        mass[i - lo + 1] = mass[i - lo] + w
        if (!attacks[i]) continue
        for (let d = minLag; d < Math.min(corr.length, hi - i); d++)
          corr[d] += w * attacks[i] ** 2 * pulse[i + d] ** 2
      }
      for (let d = minLag; d < corr.length; d++)
        corr[d] /= Math.max(mass[Math.max(0, hi - lo - d)], 0.5 * mass[hi - lo])
      const scores = new Float64Array(width)
      const parents = new Int16Array(width)
      let peak = 0
      for (let j = 0; j < width; j++) {
        const lag = minLag + j / 2,
          bpm = (fps * 60) / lag
        const direct = corr[Math.round(lag)],
          twice = corr[lag * 2]
        // A fast pulse needs actual attacks between successive slower beats.
        // Penalize alternating weak subdivisions, but keep rapid kick trains.
        const even = Math.max(twice, corr[4 * lag])
        const evenlySpaced = Math.min(
          1,
          Math.min(direct, twice, corr[Math.round(3 * lag)]) / (even * 0.82 + 1e-8),
        )
        const prior = hint
          ? Math.exp(-180 * Math.log(bpm / hint) ** 2)
          : bpm > 165
            ? 0.55 + 0.84 * evenlySpaced ** 4
            : bpm < 82
              ? 0.48
              : 1
        scores[j] =
          prior *
          ((hint ? 1e-6 : 0) +
            direct +
            0.78 * twice +
            0.42 * corr[Math.round(3 * lag)] +
            0.42 * corr[4 * lag])
        peak = Math.max(peak, scores[j])
      }
      let next = winner
      for (let j = 0; j < width; j++) {
        let best = previous[winner] - 1.7
        parents[j] = winner
        for (let k = Math.max(0, j - 6); k <= Math.min(width - 1, j + 6); k++) {
          const value = previous[k] - 0.045 * Math.abs(k - j)
          if (value > best) {
            best = value
            parents[j] = k
          }
        }
        scores[j] = best + (peak > 0 ? scores[j] / peak : 0)
      }
      for (let j = 0; j < width; j++) if (scores[j] > scores[next]) next = j
      path.push(parents)
      previous = scores
      winner = next
    }
    const periods = new Float32Array(path.length)
    for (let i = path.length - 1; i >= 0; i--) {
      periods[i] = minLag + winner / 2
      winner = path[i][winner]
    }
    return periods
  }
  function trackBeats() {
    // Look for low-end and drum-body increases across each transient.
    // Sustained sub-bass under unrelated high hats shouldn't boost the hats.
    const pulse = series(),
      attacks = series()
    for (const i of peaks) {
      let lowRise = 0,
        midRise = 0,
        floor = 0
      for (let j = 0; j < 6; j++) {
        const a = Math.max(0, i + j - 6),
          b = Math.min(count - 1, i + j)
        lowRise += Math.sqrt(lowPower[b]) - Math.sqrt(lowPower[a])
        midRise += body[b] - body[a]
        floor += energy[a]
      }
      const strength =
        (1.65 * Math.max(0, lowRise) + Math.max(0, midRise)) / (3 * energyRef + 0.45 * floor + 0.03)
      attacks[i] = Math.min(5, strength) ** 0.75 + 0.06 * Math.min(2, flux[i])
      for (let j = -5; j <= 5; j++)
        if (i + j >= 0 && i + j < count)
          pulse[i + j] = Math.max(pulse[i + j], attacks[i] * (1 - Math.abs(j) / 6))
    }
    const periods = tempoPath(pulse, attacks)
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
      for (const delta of [0, -1, 1, -2, 2, -3, 3]) {
        const p = periods[local + delta]
        if (!p || (delta !== 0 && p === periods[local])) continue
        for (let d = Math.round(p * 0.9); d <= Math.min(i - first, p * 1.1); d++) {
          const candidate = scores[i - d] - 55 * ((d - p) / p) ** 2 - 0.035 * Math.abs(delta)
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
