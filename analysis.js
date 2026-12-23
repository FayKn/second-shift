// Plain data in and out so the same analyzer works offline, in the browser
// and in the soundtrack build. Time measurements in the chart are seconds.
var ANALYZERS = [
  {
    id: 'v1',
    name: 'V1 Classic',
    summary: 'Classic 3-band drum transient tracker',
  },
  {
    id: 'v2',
    name: 'V2 Spectral',
    summary: 'STFT + HPSS harmonic/percussive & vocal-aware beat and cue generator',
  },
]

function analyzeSong(samples, sampleRate, knownTimes, hint = 0, algo = 'v1') {
  if (hint !== 0 && !(Number.isFinite(hint) && hint >= 60 && hint <= 300))
    throw new RangeError('Use a tempo guide between 60 and 300 BPM or 0 for automatic timing.')
  if (algo !== 'v1' && algo !== 'v2') throw new RangeError('Unknown analyzer: ' + algo)
  if (algo === 'v2') return analyzeSpectral(samples, sampleRate, knownTimes, hint)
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
  const invHop = 1 / hop
  for (let i = 0; i < count; i++) {
    let b = 0,
      h = 0,
      e = 0,
      lp = 0,
      bd = 0
    const from = Math.floor(i * hop),
      to = Math.floor((i + 1) * hop)
    for (let j = from; j < to; j++) {
      const x = samples[j]
      low += alpha * (x - low)
      // Separate visual band. A second low-pass rejects bright percussion
      // and the slow filter removes DC and subsonic drift.
      filtered += alpha * (low - filtered)
      dc += dcRate * (filtered - dc)
      const fd = filtered - dc
      lp += fd * fd
      mid += beta * (x - mid)
      b += low * low
      const ml = mid - low
      bd += ml * ml
      const xm = x - mid
      h += xm * xm
      e += x * x
    }
    lowPower[i] = lp * invHop
    body[i] = Math.sqrt(bd * invHop)
    bass[i] = Math.sqrt(b * invHop)
    treble[i] = Math.sqrt(h * invHop)
    energy[i] = Math.sqrt(e * invHop)
    mean += 0.035 * (energy[i] - mean)
    const db = i > 0 ? Math.max(0, bass[i] - bass[i - 1]) : bass[i]
    const de = i > 0 ? Math.max(0, energy[i] - energy[i - 1]) : energy[i]
    const dt = i > 0 ? Math.max(0, treble[i] - treble[i - 1]) : treble[i]
    flux[i] = (0.6 * db + de + 1.4 * dt) / (0.055 + mean)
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
  // Test 60–300 BPM in half-frame steps, updating every half-second.
  const minLag = 40,
    maxLag = 200,
    windowStep = fps / 2
  function tempoPath(pulse, attacks) {
    const width = 2 * (maxLag - minLag) + 1
    const path = []
    let previous = new Float64Array(width),
      winner = Math.round(2 * ((fps * 60) / (hint || 120) - minLag))
    const corrLen = 4 * maxLag + 1
    const corr = new Float32Array(corrLen)
    const mass = new Float32Array(1302)
    const pulse2 = new Float32Array(count)
    let atkCount = 0
    for (let i = 0; i < count; i++) {
      const pv = pulse[i]
      pulse2[i] = pv * pv
      if (attacks[i]) atkCount++
    }
    const atkIdx = new Int32Array(atkCount)
    const atkVal2 = new Float32Array(atkCount)
    for (let i = 0, p = 0; i < count; i++) {
      const av = attacks[i]
      if (av) {
        atkIdx[p] = i
        atkVal2[p] = av * av
        p++
      }
    }
    const inv650 = 0.75 / 650
    let pStart = 0
    for (let center = 0; center < count; center += windowStep) {
      const lo = Math.max(0, center - 650),
        hi = Math.min(count, center + 650)
      const span = hi - lo
      corr.fill(0)
      mass[0] = 0
      for (let i = lo; i < hi; i++) {
        mass[i - lo + 1] = mass[i - lo] + (1 - inv650 * Math.abs(i - center))
      }
      while (pStart < atkCount && atkIdx[pStart] < lo) pStart++
      for (let p = pStart; p < atkCount; p++) {
        const i = atkIdx[p]
        if (i >= hi) break
        const wa2 = (1 - inv650 * Math.abs(i - center)) * atkVal2[p]
        const dEnd = corrLen < hi - i ? corrLen : hi - i
        for (let d = minLag; d < dEnd; d++) corr[d] += wa2 * pulse2[i + d]
      }
      const halfMass = 0.5 * mass[span]
      for (let d = minLag; d < corrLen; d++) {
        const m = span > d ? mass[span - d] : 0
        corr[d] /= m > halfMass ? m : halfMass
      }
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
  // Look for a recurring drum phase across the recording. Sections without
  // clear attacks can borrow this pulse instead of counting every subdivision.
  function drumAnchor(periods, drums) {
    const votes = new Uint32Array(2 * maxLag + 1)
    for (const p of periods) votes[Math.round(p * 2)]++
    let support = 0,
      typical
    for (let j = minLag * 2; j < votes.length; j++) {
      let total = 0,
        sum = 0
      for (
        let k = Math.round(j * 0.98);
        k <= Math.min(votes.length - 1, Math.round(j * 1.02));
        k++
      ) {
        total += votes[k]
        sum += k * votes[k]
      }
      if (total > support) {
        support = total
        typical = sum / (2 * total)
      }
    }
    if (support < periods.length * 0.55) return

    // Fold prominent attacks onto one cycle. Refine the period and phase
    // together, since even a small rounding error accumulates over a song.
    const ref = percentile(
      peaks.map((i) => drums[i]),
      0.8,
    )
    const strong = peaks.filter((i) => drums[i] >= ref)
    const stride = Math.max(1, Math.ceil(strong.length / 2000))
    const bins = new Float64Array(64)
    let best = 0,
      period,
      offset
    const cycles = count / typical
    for (let n = cycles * 0.975; n <= cycles * 1.025; n += 0.025) {
      const p = count / n
      bins.fill(0)
      for (let a = 0; a < strong.length; a += stride) {
        const i = strong[a]
        bins[Math.round((i / p) * 64) & 63] += Math.min(3, drums[i] / ref)
      }
      for (let j = 0; j < 64; j++) {
        let score = 0
        for (let k = -3; k <= 3; k++) score += bins[(j + k) & 63] * (4 - Math.abs(k))
        if (score > best) {
          best = score
          offset = (j * p) / 64
          period = p
        }
      }
    }
    if (!period) return
    const error = (i) => i - offset - Math.round((i - offset) / period) * period
    // Require coherent support across the track, not just a single loop.
    const chunks = new Float32Array(Math.ceil(count / (fps * 8)))
    for (const i of strong) {
      if (Math.abs(error(i)) < Math.min(6, 0.08 * period)) chunks[Math.floor(i / (fps * 8))]++
    }
    if (chunks.filter((n) => n >= (0.28 * fps * 8) / period).length < 0.5 * chunks.length) return
    return { period, error, ref }
  }
  // Keep genuine changes. Compare the share of beats with a drum attack
  // within 25 ms on each pulse, allowing the new tempo to start at any phase.
  function localChange(center, local, anchor, drums) {
    const { period, error, ref } = anchor
    const start = Math.max(0, center - 2 * fps),
      end = Math.min(count, center + 2 * fps)
    function coverage(first, step) {
      let hits = 0,
        steps = 0
      for (let t = first; t < end; t += step) {
        let value = 0
        for (
          let i = Math.max(0, Math.round(t) - 5);
          i <= Math.min(count - 1, Math.round(t) + 5);
          i++
        )
          if (drums[i] > value) value = drums[i]
        hits += Math.min(1, value / ref)
        steps++
      }
      return hits / steps
    }
    const first = start - error(start)
    const baseline = coverage(first < start ? first + period : first, period)
    // When the tempos agree, a syncopated accent alone should not move the grid.
    if (Math.abs(local - period) < period * 0.015 && baseline > 0.25) return false
    for (let t = start; t < start + local; t += 3) {
      const rival = coverage(t, local)
      // A quiet bridge can still win when almost no hits support the old pulse.
      if ((rival > 0.65 && rival > baseline + 0.3) || (baseline < 0.15 && rival > baseline + 0.25))
        return true
      // Only a faster pulse can supply extra hits between established beats.
      if (rival > 0.98 && local < period * 0.95) return true
    }
    return false
  }
  const drums = series(),
    pulse = series(),
    attacks = series()
  const percussion = { kick: [], snare: [], hat: [] }
  function measureAttacks() {
    // Look for low-end and drum-body increases across each transient.
    // Sustained sub-bass under unrelated high hats shouldn't boost the hats.
    for (const i of peaks) {
      let lowRise = 0,
        midRise = 0,
        highRise = 0,
        floor = 0
      for (let j = 0; j < 6; j++) {
        const a = Math.max(0, i + j - 6),
          b = Math.min(count - 1, i + j)
        lowRise += Math.sqrt(lowPower[b]) - Math.sqrt(lowPower[a])
        midRise += body[b] - body[a]
        highRise += treble[b] - treble[a]
        floor += energy[a]
      }
      const scale = 3 * energyRef + 0.45 * floor + 0.03
      const strength = (1.65 * Math.max(0, lowRise) + Math.max(0, midRise)) / scale
      attacks[i] = Math.min(5, strength) ** 0.75 + 0.06 * Math.min(2, flux[i])
      // A snare has a sharp noisy attack and a midrange body.
      const snare = Math.max(0, Math.min(midRise, 2 * highRise)) / scale
      drums[i] = attacks[i] + 1.8 * snare
      // Separate attack cues from the player's pulse. A kick needs a low
      // transient, a snare has both body and noise, and a hat is mostly hiss.
      // Layered hits can score in more than one band.
      const lo = Math.max(0, lowRise / scale),
        mid = Math.max(0, midRise / scale),
        hi = Math.max(0, highRise / scale)
      const kick = lo - 0.32 * hi - 0.11 * mid
      const crack = Math.min(1.7 * hi, 1.3 * (mid - 0.8 * hi)) - 0.18 * lo
      if (kick > 0.055) percussion.kick.push([i / fps, kick])
      if (crack > 0.055) percussion.snare.push([i / fps, crack])
      for (let j = -5; j <= 5; j++)
        if (i + j >= 0 && i + j < count)
          pulse[i + j] = Math.max(pulse[i + j], attacks[i] * (1 - Math.abs(j) / 6))
    }
    // A hat can cut through sustained guitars without a full-mix peak.
    // Compare 15 ms of treble with the preceding 25 ms in its own band.
    let before = 0,
      after = treble[0] + treble[1] + treble[2]
    for (let i = 0; i < count - 2; i++) {
      const floor = before / 5
      const rise = after / 3 - floor
      if (rise > Math.max(0.003, 0.14 * highRef, 0.28 * floor)) {
        const weight = rise / (floor + 0.65 * highRef)
        const last = percussion.hat.at(-1)
        if (!last || i / fps - last[0] >= 0.055) percussion.hat.push([i / fps, weight])
        else if (weight > last[1]) percussion.hat[percussion.hat.length - 1] = [i / fps, weight]
      }
      before += treble[i] - (treble[i - 5] || 0)
      after += (treble[i + 3] || 0) - treble[i]
    }
  }
  function trackBeats() {
    const periods = tempoPath(pulse, attacks)
    const anchor = drumAnchor(periods, drums)
    const anchored = new Uint8Array(periods.length)
    if (anchor) {
      // Require several consecutive windows of evidence. Give the local
      // tracker room on both sides to locate the transition itself.
      anchored.fill(1)
      const required = 3,
        padding = (2 * fps) / windowStep
      let run = 0
      for (let j = 0; j < periods.length; j++) {
        run = localChange(j * windowStep, periods[j], anchor, drums) ? run + 1 : 0
        if (run >= required)
          anchored.fill(0, Math.max(0, j + 1 - required - padding), j + 1 + padding)
      }
      for (let j = 0; j < periods.length; j++) if (anchored[j]) periods[j] = anchor.period
    }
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
      const local = Math.min(periods.length - 1, Math.round(i / windowStep))
      let best = 0,
        pre = -1
      // At abrupt transitions a beat can straddle two tempo estimates.
      // Let strong transients choose either side of the change.
      const p0 = periods[local]
      const maxD = i - first
      for (let di = 0; di < 7; di++) {
        const delta = di === 0 ? 0 : di & 1 ? -((di + 1) >> 1) : di >> 1
        const p = periods[local + delta]
        if (!p || (delta !== 0 && p === p0)) continue
        const invP = 1 / p
        const dPen = 0.035 * Math.abs(delta)
        const dLo = Math.round(p * 0.9)
        const dHi = Math.min(maxD, Math.floor(p * 1.1))
        for (let d = dLo; d <= dHi; d++) {
          const err = (d - p) * invP
          const candidate = scores[i - d] - 55 * err * err - dPen
          if (candidate > best) {
            pre = i - d
            best = candidate
          }
        }
      }
      const accent = anchored[local]
        ? Math.max(0, 1 - Math.abs(anchor.error(i)) / 7) *
          (1 + Math.min(1.5, drums[i] / anchor.ref))
        : Math.min(2, pulse[i] / pulseRef)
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
  measureAttacks()
  const times = knownTimes ?? trackBeats()
  const norm = (x, ref) => Math.min(1, Math.round((1000 * x) / ref) / 1000)
  // Normalize each instrument separately. Snap near-coincident hits to the
  // scored beat, retaining swung, syncopated and between-beat accents.
  for (const key of Object.keys(percussion)) {
    const hits = percussion[key]
    const ref = Math.max(
      0.15,
      percentile(
        hits.map((h) => h[1]),
        0.94,
      ),
    )
    const out = []
    let b = 0
    for (const [at, strength] of hits) {
      const weight = norm(strength, ref)
      if (weight < 0.2) continue
      while (b + 1 < times.length && times[b + 1] + times[b] < 2 * at) b++
      const time = Math.abs(times[b] - at) <= 0.025 ? Number(times[b].toFixed(5)) : at
      const prev = out.at(-1)
      if (!prev || time - prev[0] >= 0.055) out.push([time, weight])
      else if (weight > prev[1]) out[out.length - 1] = [time, weight]
    }
    percussion[key] = out
  }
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
  // A sustained pad can be loud during a drum break. Ease off on combat
  // when the attacks fade, keeping the stronger hit of each pair of beats.
  const strikes = times.map((time) => {
    const i = Math.round(time * fps)
    return Math.max(...drums.subarray(Math.max(0, i - 4), i + 5))
  })
  const strikeRef = percentile(strikes, 0.8)
  function sparseDrums(i) {
    if (knownTimes || strikeRef <= 0.001) return false
    const nearby = strikes.slice(Math.max(0, i - 3), i + 5)
    return nearby.reduce((s, v) => s + Math.min(1, v / strikeRef), 0) < 0.3 * nearby.length
  }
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
    const sparse = sparseDrums(i)
    beat.section =
      sparse || after < 0.31
        ? 'break'
        : after - before > 0.105
          ? 'build'
          : after > 0.56 && bass > 0.44
            ? 'drop'
            : 'groove'
    if (time < 1.8 || time > duration - 1 || energy < 0.045) continue
    if (sparse) {
      const other = i % 2 === 0 ? i + 1 : i - 1
      if (strikes[i] < strikes[other] || (other < i && strikes[i] === strikes[other])) continue
      // Leave space for the next accent. Keep occasional cues over a sustained chord.
      if (
        strikes[i] < 0.04 * strikeRef &&
        (energy < 0.15 || time - last < 2 || strikes[i + 1] >= 0.04 * strikeRef)
      )
        continue
    }
    const weight = 0.43 * energy + 0.26 * onset + 0.16 * density + 0.15 * bass
    const beatDur = i + 1 < beats.length ? beats[i + 1].time - time : i > 0 ? time - beats[i - 1].time : 0.3
    const fastScale = Math.max(0.55, Math.min(1, beatDur / 0.3))
    if (time - last < (1.34 - Math.min(0.94, weight * 1.4)) * fastScale) continue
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
  const skips = detectSkips(count, fps, duration, energy, energyRef, cues)
  return {
    version: 1,
    analyzer: 'v1',
    duration,
    percussion,
    bassEnvelope,
    beats,
    cues,
    skips,
    visuals: { accent: brightness > 0.46 ? '#ff3460' : '#00cede', lift: 1, pulse: 1 },
  }

  function detectSkips(count, fps, duration, energy, energyRef, cues, specEnergy, specRef) {
    if (!count || !cues.length) return []
    const silent = new Uint8Array(count)
    const eFloor = Math.max(0.004, 0.045 * energyRef)
    const sFloor = specEnergy ? Math.max(0.02, 0.14 * specRef) : Infinity
    for (let i = 0; i < count; i++) {
      if (energy[i] < eFloor && (!specEnergy || specEnergy[i] < sFloor)) silent[i] = 1
    }
    // Bridge brief micro-glitches (< 0.12 s) surrounded on both sides by >= 0.5 s of silence.
    const maxBlip = Math.round(0.12 * fps),
      pad = Math.round(0.5 * fps)
    for (let i = 0; i < count; ) {
      if (silent[i]) {
        i++
        continue
      }
      let j = i
      while (j < count && !silent[j]) j++
      if (j - i <= maxBlip && i >= pad && j + pad <= count) {
        let ok = true
        for (let k = i - pad; k < i && ok; k++) if (!silent[k]) ok = false
        for (let k = j; k < j + pad && ok; k++) if (!silent[k]) ok = false
        if (ok) silent.fill(1, i, j)
      }
      i = j
    }
    const raw = []
    for (let i = 0; i < count; ) {
      if (!silent[i]) {
        i++
        continue
      }
      let j = i
      while (j < count && silent[j]) j++
      const start = i / fps,
        end = j >= count - 2 ? duration : j / fps
      if (end - start >= 2.5) raw.push([start, end])
      i = j
    }
    // Carve out any cues so a skip window never crosses a mapped spawn.
    const margin = 0.25
    const clampSpanEnd = (t) => Math.min(duration, Math.floor(t * 1000) / 1000)
    const spans = []
    for (const [start, end] of raw) {
      let cur = start
      for (const cue of cues) {
        if (cue.time <= cur) continue
        if (cue.time >= end) break
        const cutEnd = clampSpanEnd(cue.time - margin)
        const s0 = Number(cur.toFixed(3))
        if (cutEnd - s0 >= 2.5) spans.push([s0, cutEnd])
        cur = cue.time + margin
      }
      const s0 = Number(cur.toFixed(3))
      const s1 = clampSpanEnd(end)
      if (s1 - s0 >= 2.5) spans.push([s0, s1])
    }
    // Also allow skipping a long quiet unmapped intro before the first cue.
    const firstCue = cues[0].time
    if (firstCue >= 4.5 && (!spans.length || spans[0][0] > 0.5)) {
      const endFrame = Math.min(count, Math.round(Math.max(0, firstCue - 0.5) * fps))
      let eSum = 0
      for (let i = 0; i < endFrame; i++) eSum += energy[i]
      if (endFrame > 0 && eSum / endFrame < 0.16 * energyRef) {
        const introEnd = clampSpanEnd(firstCue)
        while (spans.length && spans[0][0] < introEnd) {
          if (spans[0][1] <= introEnd) spans.shift()
          else {
            spans[0][0] = introEnd
            if (spans[0][1] - spans[0][0] < 2.5) spans.shift()
            break
          }
        }
        spans.unshift([0, introEnd])
      }
    }
    return spans
  }

  // V2: STFT log-mel spectrogram + median-filter HPSS + vocal/riff-aware SuperFlux.
  // Kept inside analyzeSong so analyzeSong.toString() stays self-contained in Web Workers.
  function analyzeSpectral(samples, sampleRate, knownTimes, hint) {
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
      tdFlux = series()
    const alpha = 1 - Math.exp((-2 * Math.PI * 165) / sampleRate),
      beta = 1 - Math.exp((-2 * Math.PI * 3200) / sampleRate),
      dcRate = 1 - Math.exp((-2 * Math.PI * 20) / sampleRate)
    let low = 0,
      filtered = 0,
      dc = 0,
      mid = 0,
      mean = 0.02
    const invHop = 1 / hop
    for (let i = 0; i < count; i++) {
      let b = 0,
        h = 0,
        e = 0,
        lp = 0,
        bd = 0
      const from = Math.floor(i * hop),
        to = Math.floor((i + 1) * hop)
      for (let j = from; j < to; j++) {
        const x = samples[j]
        low += alpha * (x - low)
        filtered += alpha * (low - filtered)
        dc += dcRate * (filtered - dc)
        const fd = filtered - dc
        lp += fd * fd
        mid += beta * (x - mid)
        b += low * low
        const ml = mid - low
        bd += ml * ml
        const xm = x - mid
        h += xm * xm
        e += x * x
      }
      lowPower[i] = lp * invHop
      body[i] = Math.sqrt(bd * invHop)
      bass[i] = Math.sqrt(b * invHop)
      treble[i] = Math.sqrt(h * invHop)
      energy[i] = Math.sqrt(e * invHop)
      mean += 0.035 * (energy[i] - mean)
      const db = i > 0 ? Math.max(0, bass[i] - bass[i - 1]) : bass[i]
      const de = i > 0 ? Math.max(0, energy[i] - energy[i - 1]) : energy[i]
      const dt = i > 0 ? Math.max(0, treble[i] - treble[i - 1]) : treble[i]
      tdFlux[i] = (0.65 * db + de + 1.2 * dt) / (0.055 + mean)
    }

    function percentile(seq, p) {
      if (!seq.length) return 0.001
      const copy = ArrayBuffer.isView(seq)
        ? seq.slice().sort()
        : seq.slice().sort((a, b) => a - b)
      return Math.max(0.001, copy[Math.min(copy.length - 1, Math.floor(copy.length * p))] || 0)
    }

    // --- Stage 1: STFT + 36-band log-mel spectrogram at 100 fps (10 ms hop) ---
    const stftFps = 100,
      stftHop = sampleRate / stftFps,
      stftCount = Math.max(1, Math.floor(samples.length / stftHop))
    const fftSize = sampleRate > 28000 ? 1024 : 512,
      half = fftSize >> 1,
      numBands = 36
    const win = new Float32Array(fftSize)
    for (let n = 0; n < fftSize; n++)
      win[n] = 0.5 * (1 - Math.cos((2 * Math.PI * n) / (fftSize - 1)))
    const bitRev = new Uint16Array(fftSize)
    const bits = Math.round(Math.log2(fftSize))
    for (let i = 0; i < fftSize; i++) {
      let r = 0,
        v = i
      for (let b = 0; b < bits; b++) {
        r = (r << 1) | (v & 1)
        v >>= 1
      }
      bitRev[i] = r
    }
    const cosT = new Float32Array(half),
      sinT = new Float32Array(half)
    for (let i = 0; i < half; i++) {
      const ang = (-2 * Math.PI * i) / fftSize
      cosT[i] = Math.cos(ang)
      sinT[i] = Math.sin(ang)
    }

    // Build sparse triangular mel filterbank covering 30 Hz .. min(11 kHz, Nyquist).
    const hzToMel = (f) => 2595 * Math.log10(1 + f / 700)
    const melToHz = (m) => 700 * (10 ** (m / 2595) - 1)
    const fMin = 30,
      fMax = Math.min(11000, sampleRate * 0.495)
    const melMin = hzToMel(fMin),
      melMax = hzToMel(fMax)
    const edgeHz = new Float32Array(numBands + 2)
    for (let b = 0; b < numBands + 2; b++)
      edgeHz[b] = melToHz(melMin + ((melMax - melMin) * b) / (numBands + 1))
    const bandHz = new Float32Array(numBands)
    const bandBins = []
    const bandWeights = []
    const binHz = sampleRate / fftSize
    for (let b = 0; b < numBands; b++) {
      const fL = edgeHz[b],
        fC = edgeHz[b + 1],
        fR = edgeHz[b + 2]
      bandHz[b] = fC
      const bL = Math.max(1, Math.floor(fL / binHz))
      const bR = Math.min(half, Math.ceil(fR / binHz))
      const idxs = [],
        ws = []
      let wSum = 0
      for (let k = bL; k <= bR; k++) {
        const f = k * binHz
        let w = 0
        if (f >= fL && f <= fC) w = (f - fL) / Math.max(1e-6, fC - fL)
        else if (f > fC && f <= fR) w = (fR - f) / Math.max(1e-6, fR - fC)
        if (w > 0) {
          idxs.push(k)
          ws.push(w)
          wSum += w
        }
      }
      if (!idxs.length) {
        const k = Math.max(1, Math.min(half, Math.round(fC / binHz)))
        idxs.push(k)
        ws.push(1)
        wSum = 1
      }
      for (let m = 0; m < ws.length; m++) ws[m] /= wSum
      bandBins.push(idxs)
      bandWeights.push(ws)
    }

    const melSpec = new Float32Array(stftCount * numBands)
    const re = new Float32Array(fftSize),
      im = new Float32Array(fftSize),
      mag2A = new Float32Array(half + 1),
      mag2B = new Float32Array(half + 1)
    const magScale = 1 / (fftSize * 0.25)
    const magScale2 = magScale * magScale
    const quarterScale2 = 0.25 * magScale2
    // Shift window slightly behind frame time so sharp attacks peak right at their onset.
    const winPre = Math.floor(fftSize * 0.62)
    const sLen = samples.length
    // Pack two consecutive real frames into re/im of one complex FFT and unpack via symmetry.
    for (let t = 0; t < stftCount; t += 2) {
      const hasB = t + 1 < stftCount
      const startA = Math.round(t * stftHop) - winPre
      const startB = hasB ? Math.round((t + 1) * stftHop) - winPre : 0
      for (let n = 0; n < fftSize; n++) {
        const r = bitRev[n]
        const w = win[n]
        const idxA = startA + n
        re[r] = idxA >= 0 && idxA < sLen ? samples[idxA] * w : 0
        if (hasB) {
          const idxB = startB + n
          im[r] = idxB >= 0 && idxB < sLen ? samples[idxB] * w : 0
        } else {
          im[r] = 0
        }
      }
      for (let size = 2; size <= fftSize; size <<= 1) {
        const halfSize = size >> 1,
          step = fftSize / size
        for (let i = 0; i < fftSize; i += size) {
          for (let k = 0; k < halfSize; k++) {
            const p = i + k,
              q = p + halfSize,
              ti = k * step
            const wRe = cosT[ti],
              wIm = sinT[ti]
            const tRe = wRe * re[q] - wIm * im[q]
            const tIm = wRe * im[q] + wIm * re[q]
            re[q] = re[p] - tRe
            im[q] = im[p] - tIm
            re[p] += tRe
            im[p] += tIm
          }
        }
      }
      if (hasB) {
        for (let k = 1; k < half; k++) {
          const mk = fftSize - k
          const a = re[k],
            b = im[k],
            c = re[mk],
            d = im[mk]
          const x0r = a + c,
            x0i = b - d
          const x1r = b + d,
            x1i = c - a
          mag2A[k] = (x0r * x0r + x0i * x0i) * quarterScale2
          mag2B[k] = (x1r * x1r + x1i * x1i) * quarterScale2
        }
        mag2A[half] = re[half] * re[half] * magScale2
        mag2B[half] = im[half] * im[half] * magScale2
        const rowA = t * numBands,
          rowB = (t + 1) * numBands
        for (let b = 0; b < numBands; b++) {
          const idxs = bandBins[b],
            ws = bandWeights[b]
          let sumA = 0,
            sumB = 0
          for (let m = 0; m < idxs.length; m++) {
            const idx = idxs[m],
              wt = ws[m]
            sumA += mag2A[idx] * wt
            sumB += mag2B[idx] * wt
          }
          melSpec[rowA + b] = Math.log1p(12 * Math.sqrt(sumA))
          melSpec[rowB + b] = Math.log1p(12 * Math.sqrt(sumB))
        }
      } else {
        for (let k = 1; k <= half; k++) mag2A[k] = (re[k] * re[k] + im[k] * im[k]) * magScale2
        const rowA = t * numBands
        for (let b = 0; b < numBands; b++) {
          const idxs = bandBins[b],
            ws = bandWeights[b]
          let sumA = 0
          for (let m = 0; m < idxs.length; m++) sumA += mag2A[idxs[m]] * ws[m]
          melSpec[rowA + b] = Math.log1p(12 * Math.sqrt(sumA))
        }
      }
    }

    // --- Stage 2: Fast Median-Filter HPSS (Harmonic/Percussive Separation) ---
    // Horizontal median (130 ms) isolates sustained harmonic/vocal/guitar energy;
    // vertical median (7 mel bands) isolates broadband percussive attacks.
    const harmSpec = new Float32Array(stftCount * numBands)
    const percSpec = new Float32Array(stftCount * numBands)
    const hRad = 6,
      pRad = 3
    const hScratch = new Float32Array(2 * hRad + 1)
    const pScratch = new Float32Array(2 * pRad + 1)
    function insertSorted(arr, len, val) {
      let lo = 0,
        hi = len
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (arr[mid] < val) lo = mid + 1
        else hi = mid
      }
      for (let i = len; i > lo; i--) arr[i] = arr[i - 1]
      arr[lo] = val
    }
    function removeSorted(arr, len, val) {
      let lo = 0,
        hi = len - 1
      while (lo < hi) {
        const mid = (lo + hi) >> 1
        if (arr[mid] < val) lo = mid + 1
        else hi = mid
      }
      for (let i = lo; i < len - 1; i++) arr[i] = arr[i + 1]
    }
    // Pass 1: sliding sorted horizontal median -> store temporarily in harmSpec.
    const hInitEnd = Math.min(stftCount - 1, hRad)
    for (let b = 0; b < numBands; b++) {
      let len = 0
      for (let k = 0; k <= hInitEnd; k++) {
        insertSorted(hScratch, len, melSpec[k * numBands + b])
        len++
      }
      harmSpec[b] = hScratch[len >> 1]
      for (let t = 1; t < stftCount; t++) {
        const outT = t - hRad - 1
        if (outT >= 0) {
          removeSorted(hScratch, len, melSpec[outT * numBands + b])
          len--
        }
        const inT = t + hRad
        if (inT < stftCount) {
          insertSorted(hScratch, len, melSpec[inT * numBands + b])
          len++
        }
        harmSpec[t * numBands + b] = hScratch[len >> 1]
      }
    }
    // Pass 2: sliding sorted vertical median + soft Wiener masking into harmSpec & percSpec.
    const pInitEnd = Math.min(numBands - 1, pRad)
    for (let t = 0; t < stftCount; t++) {
      const row = t * numBands
      let len = 0
      for (let k = 0; k <= pInitEnd; k++) {
        insertSorted(pScratch, len, melSpec[row + k])
        len++
      }
      for (let b = 0; b < numBands; b++) {
        if (b > 0) {
          const outB = b - pRad - 1
          if (outB >= 0) {
            removeSorted(pScratch, len, melSpec[row + outB])
            len--
          }
          const inB = b + pRad
          if (inB < numBands) {
            insertSorted(pScratch, len, melSpec[row + inB])
            len++
          }
        }
        const pMed = pScratch[len >> 1]
        const hMed = harmSpec[row + b]
        const h2 = hMed * hMed,
          p2 = pMed * pMed,
          denom = h2 + p2 + 1e-12
        const s = melSpec[row + b]
        harmSpec[row + b] = s * (h2 / denom)
        percSpec[row + b] = s * (p2 / denom)
      }
    }

    // --- Stage 3: Sub-band Percussive & Vocal/Harmonic SuperFlux ---
    const bandRange = (loHz, hiHz) => {
      let lo = numBands - 1,
        hi = 0
      for (let b = 0; b < numBands; b++) {
        if (bandHz[b] >= loHz && b < lo) lo = b
        if (bandHz[b] <= hiHz && b > hi) hi = b
      }
      return [lo, Math.max(lo, hi)]
    }
    const [kickLo, kickHi] = bandRange(32, 165)
    const [snBodyLo, snBodyHi] = bandRange(155, 480)
    const [snCrackLo, snCrackHi] = bandRange(1350, 6200)
    const [midLo, midHi] = bandRange(165, 2900)
    const [hatLo, hatHi] = bandRange(4700, 11000)
    const [vocLo, vocHi] = bandRange(240, 3600)
    const [chordLo, chordHi] = bandRange(90, 2400)

    const pKick100 = new Float32Array(stftCount)
    const pSnBody100 = new Float32Array(stftCount)
    const pSnCrack100 = new Float32Array(stftCount)
    const pMid100 = new Float32Array(stftCount)
    const pHat100 = new Float32Array(stftCount)
    const pAll100 = new Float32Array(stftCount)
    const vocFlux100 = new Float32Array(stftCount)
    const chordFlux100 = new Float32Array(stftCount)
    const vocPres100 = new Float32Array(stftCount)
    const harmE100 = new Float32Array(stftCount)
    const percE100 = new Float32Array(stftCount)

    for (let t = 1; t < stftCount; t++) {
      const row = t * numBands
      const prev1 = (t - 1) * numBands
      const prev2 = Math.max(0, t - 2) * numBands
      let pk = 0,
        psb = 0,
        psc = 0,
        pm = 0,
        ph = 0,
        pa = 0,
        pe = 0
      let vf = 0,
        cf = 0,
        vp = 0,
        he = 0
      for (let b = 0; b < numBands; b++) {
        const pv = percSpec[row + b]
        const hv = harmSpec[row + b]
        pe += pv
        he += hv
        if (b >= vocLo && b <= vocHi) vp += hv
        // Percussive positive spectral flux (compare against recent floor to keep crisp transients).
        const pPrev = Math.max(percSpec[prev1 + b], 0.85 * percSpec[prev2 + b])
        const pd = Math.max(0, pv - pPrev)
        pa += pd
        if (b >= kickLo && b <= kickHi) pk += pd
        if (b >= snBodyLo && b <= snBodyHi) psb += pd
        if (b >= snCrackLo && b <= snCrackHi) psc += pd
        if (b >= midLo && b <= midHi) pm += pd
        if (b >= hatLo && b <= hatHi) ph += pd
        // Harmonic/Vocal SuperFlux: max-filter over b-1..b+1 in previous 2 frames
        // to reject vocal vibrato while capturing syllable attacks, note & chord changes.
        const bL = b > 0 ? b - 1 : b,
          bR = b < numBands - 1 ? b + 1 : b
        const hRef = Math.max(
          harmSpec[prev1 + bL],
          harmSpec[prev1 + b],
          harmSpec[prev1 + bR],
          harmSpec[prev2 + bL],
          harmSpec[prev2 + b],
          harmSpec[prev2 + bR],
        )
        const hd = Math.max(0, hv - hRef)
        if (b >= vocLo && b <= vocHi) vf += hd
        if (b >= chordLo && b <= chordHi) cf += hd
      }
      pKick100[t] = pk / (kickHi - kickLo + 1)
      pSnBody100[t] = psb / (snBodyHi - snBodyLo + 1)
      pSnCrack100[t] = psc / (snCrackHi - snCrackLo + 1)
      pMid100[t] = pm / (midHi - midLo + 1)
      pHat100[t] = ph / (hatHi - hatLo + 1)
      pAll100[t] = pa / numBands
      vocFlux100[t] = vf / (vocHi - vocLo + 1)
      chordFlux100[t] = cf / (chordHi - chordLo + 1)
      vocPres100[t] = vp / (vocHi - vocLo + 1)
      harmE100[t] = he / numBands
      percE100[t] = pe / numBands
    }

    // Upsample 100 fps spectral curves onto the 200 fps timeline.
    function upsample(src) {
      const dst = series()
      for (let i = 0; i < count; i++) {
        const pos = i * 0.5
        const k = Math.min(src.length - 1, Math.floor(pos))
        const k2 = Math.min(src.length - 1, k + 1)
        dst[i] = src[k] + (src[k2] - src[k]) * (pos - k)
      }
      return dst
    }
    const pKick = upsample(pKick100)
    const pSnBody = upsample(pSnBody100)
    const pSnCrack = upsample(pSnCrack100)
    const pMid = upsample(pMid100)
    const pHat = upsample(pHat100)
    const pAll = upsample(pAll100)
    const vocFlux = upsample(vocFlux100)
    const chordFlux = upsample(chordFlux100)
    const vocPres = upsample(vocPres100)
    const harmE = upsample(harmE100)
    const percE = upsample(percE100)
    const specE = series()
    for (let i = 0; i < count; i++) specE[i] = harmE[i] + percE[i]

    const energyRef = percentile(energy, 0.91),
      bassRef = percentile(bass, 0.92),
      highRef = percentile(treble, 0.92)
    const kickRef = percentile(pKick, 0.96),
      snBodyRef = percentile(pSnBody, 0.96),
      snCrackRef = percentile(pSnCrack, 0.96),
      hatRef = percentile(pHat, 0.96),
      percRef = percentile(pAll, 0.95),
      vocFluxRef = percentile(vocFlux, 0.95),
      chordFluxRef = percentile(chordFlux, 0.95),
      vocPresRef = percentile(vocPres, 0.92),
      percERef = percentile(percE, 0.92),
      specERef = percentile(specE, 0.91),
      tdFluxRef = percentile(tdFlux, 0.95)

    // Local 2-second percussive vs harmonic activity for adaptive vocal/rock blending.
    const localPerc = series(),
      localHarm = series()
    let lp = 0,
      lh = 0
    const winA = 2 * fps
    for (let i = 0; i < count + winA; i++) {
      if (i < count) {
        lp += pAll[i] / percRef
        lh += (0.65 * vocFlux[i]) / vocFluxRef + (0.35 * chordFlux[i]) / chordFluxRef
      }
      if (i >= winA) {
        const out = i - winA
        lp -= pAll[out] / percRef
        lh -= (0.65 * vocFlux[out]) / vocFluxRef + (0.35 * chordFlux[out]) / chordFluxRef
      }
      const c = i - (winA >> 1)
      if (c >= 0 && c < count) {
        const n = Math.min(count, c + (winA >> 1)) - Math.max(0, c - (winA >> 1))
        localPerc[c] = lp / Math.max(1, n)
        localHarm[c] = lh / Math.max(1, n)
      }
    }
    const localPercRef = percentile(localPerc, 0.85)
    const localHarmRef = percentile(localHarm, 0.85)

    // Combined onset curve (`flux`) blends HPSS percussive flux with adaptive vocal/chord SuperFlux
    // plus a small 200 fps time-domain transient share for sharp 5 ms peak alignment.
    const flux = series(),
      novelty = series(),
      vocalNovelty = series()
    let fluxMean = 0.08
    for (let i = 0; i < count; i++) {
      const kN = pKick[i] / kickRef
      const sbN = pSnBody[i] / snBodyRef
      const scN = pSnCrack[i] / snCrackRef
      const snN = Math.sqrt(Math.max(0, sbN * scN))
      const hN = pHat[i] / hatRef
      const pDrive = 0.42 * kN + 0.34 * snN + 0.16 * (pAll[i] / percRef) + 0.14 * hN
      const vDrive = 0.65 * (vocFlux[i] / vocFluxRef) + 0.35 * (chordFlux[i] / chordFluxRef)
      // When drums drop out locally but vocals/guitars are active, boost harmonic onsets.
      const percActive = Math.min(1, localPerc[i] / (localPercRef * 0.55 + 1e-6))
      const harmActive = Math.min(1, localHarm[i] / (localHarmRef * 0.55 + 1e-6))
      const harmWeight = (0.14 + 0.56 * (1 - percActive)) * harmActive
      const raw = pDrive + harmWeight * vDrive + 0.24 * (tdFlux[i] / tdFluxRef)
      fluxMean += 0.025 * (raw - fluxMean)
      flux[i] = raw / (0.35 + 0.65 * fluxMean)
      vocalNovelty[i] = vDrive
    }

    const peaks = []
    for (let i = 1; i < count - 1; i++) {
      if (flux[i] < 0.22 || flux[i] < flux[i - 1] || flux[i] <= flux[i + 1]) continue
      if (peaks.length && i - peaks.at(-1) < 7) {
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
    const peakRef = percentile(
      peaks.map((i) => flux[i]),
      0.92,
    )

    // --- Stage 4: HPSS-cleaned drum & vocal-assisted pulse tracking ---
    const drums = series(),
      pulse = series(),
      attacks = series()
    const percussion = { kick: [], snare: [], hat: [] }
    for (const i of peaks) {
      let lowRise = 0,
        midRise = 0,
        highRise = 0,
        floor = 0
      for (let j = 0; j < 6; j++) {
        const a = Math.max(0, i + j - 6),
          b = Math.min(count - 1, i + j)
        lowRise += Math.sqrt(lowPower[b]) - Math.sqrt(lowPower[a])
        midRise += body[b] - body[a]
        highRise += treble[b] - treble[a]
        floor += energy[a]
      }
      const scale = 3 * energyRef + 0.45 * floor + 0.03
      const tdLo = Math.max(0, lowRise / scale)
      const tdMid = Math.max(0, midRise / scale)
      const tdHi = Math.max(0, highRise / scale)

      // Combine HPSS percussive sub-bands with time-domain transient verification.
      const kSpec = pKick[i] / kickRef
      const sbSpec = pSnBody[i] / snBodyRef
      const scSpec = pSnCrack[i] / snCrackRef
      const hSpec = pHat[i] / hatRef
      const snareSpec = Math.sqrt(Math.max(0, sbSpec * scSpec))
      const percActive = Math.min(1, localPerc[i] / (localPercRef * 0.5 + 1e-6))
      const melSupport = (1 - percActive) * Math.min(2.2, vocalNovelty[i])

      // Balanced kick + snare pulse so rock backbeats lock cleanly through distorted guitars.
      const tdStrength = (1.5 * Math.max(0, lowRise) + Math.max(0, midRise)) / scale
      const specStrength = 0.95 * kSpec + 0.95 * snareSpec + 0.35 * (pMid[i] / percRef)
      const combined = 0.65 * Math.min(5, specStrength) ** 0.78 + 0.55 * Math.min(5, tdStrength) ** 0.75
      attacks[i] = combined + 0.32 * melSupport + 0.05 * Math.min(2, flux[i])
      const tdSnare = Math.max(0, Math.min(midRise, 2 * highRise)) / scale
      drums[i] = combined + 1.45 * tdSnare + 0.9 * Math.min(3, snareSpec)

      // Separate kick & snare cues using HPSS sub-bands + time-domain discrimination.
      const kickScore =
        0.65 * tdLo + 0.35 * Math.max(0, Math.min(2.5, kSpec) - 0.45) * 0.24 - 0.28 * tdHi - 0.1 * tdMid
      const tdCrack = Math.min(1.7 * tdHi, 1.3 * (tdMid - 0.8 * tdHi)) - 0.18 * tdLo
      const specCrack =
        Math.max(0, Math.min(2.5, snareSpec) - 0.45) * 0.25 -
        0.18 * Math.min(2, kSpec) * 0.22 -
        0.14 * Math.min(2, hSpec) * 0.18
      const snareScore = Math.max(tdCrack, 0.55 * Math.max(0, tdCrack) + 0.78 * specCrack)
      if (kickScore > 0.06) percussion.kick.push([i / fps, kickScore])
      if (snareScore > 0.065) percussion.snare.push([i / fps, snareScore])

      for (let j = -5; j <= 5; j++)
        if (i + j >= 0 && i + j < count)
          pulse[i + j] = Math.max(pulse[i + j], attacks[i] * (1 - Math.abs(j) / 6))
    }

    // Hi-hat detection: combine treble transient rise with HPSS high-band percussive flux.
    let before = 0,
      after = treble[0] + treble[1] + treble[2]
    for (let i = 0; i < count - 2; i++) {
      const floor = before / 5
      const rise = after / 3 - floor
      const tdHat = rise > Math.max(0.003, 0.14 * highRef, 0.28 * floor) ? rise / (floor + 0.65 * highRef) : 0
      const specHat = pHat[i] > 0.32 * hatRef && pHat[i] >= pHat[i - 1] && pHat[i] > pHat[i + 1] ? 0.75 * (pHat[i] / hatRef) : 0
      const weight = Math.max(tdHat, specHat)
      if (weight > 0) {
        const last = percussion.hat.at(-1)
        if (!last || i / fps - last[0] >= 0.055) percussion.hat.push([i / fps, weight])
        else if (weight > last[1]) percussion.hat[percussion.hat.length - 1] = [i / fps, weight]
      }
      before += treble[i] - (treble[i - 5] || 0)
      after += (treble[i + 3] || 0) - treble[i]
    }

    // Tempo tracking & DP beat tracker (same robust structure, fed by HPSS-cleaned curves).
    const minLag = 40,
      maxLag = 200,
      windowStep = fps / 2
    function tempoPath(pulse, attacks) {
      const width = 2 * (maxLag - minLag) + 1
      const path = []
      let previous = new Float64Array(width),
        winner = Math.round(2 * ((fps * 60) / (hint || 120) - minLag))
      const corrLen = 4 * maxLag + 1
      const corr = new Float32Array(corrLen)
      const mass = new Float32Array(1302)
      const pulse2 = new Float32Array(count)
      let atkCount = 0
      for (let i = 0; i < count; i++) {
        const pv = pulse[i]
        pulse2[i] = pv * pv
        if (attacks[i]) atkCount++
      }
      const atkIdx = new Int32Array(atkCount)
      const atkVal2 = new Float32Array(atkCount)
      for (let i = 0, p = 0; i < count; i++) {
        const av = attacks[i]
        if (av) {
          atkIdx[p] = i
          atkVal2[p] = av * av
          p++
        }
      }
      const inv650 = 0.75 / 650
      let pStart = 0
      for (let center = 0; center < count; center += windowStep) {
        const lo = Math.max(0, center - 650),
          hi = Math.min(count, center + 650)
        const span = hi - lo
        corr.fill(0)
        mass[0] = 0
        for (let i = lo; i < hi; i++) {
          mass[i - lo + 1] = mass[i - lo] + (1 - inv650 * Math.abs(i - center))
        }
        while (pStart < atkCount && atkIdx[pStart] < lo) pStart++
        for (let p = pStart; p < atkCount; p++) {
          const i = atkIdx[p]
          if (i >= hi) break
          const wa2 = (1 - inv650 * Math.abs(i - center)) * atkVal2[p]
          const dEnd = corrLen < hi - i ? corrLen : hi - i
          for (let d = minLag; d < dEnd; d++) corr[d] += wa2 * pulse2[i + d]
        }
        const halfMass = 0.5 * mass[span]
        for (let d = minLag; d < corrLen; d++) {
          const m = span > d ? mass[span - d] : 0
          corr[d] /= m > halfMass ? m : halfMass
        }
        const scores = new Float64Array(width)
        const parents = new Int16Array(width)
        let peak = 0
        for (let j = 0; j < width; j++) {
          const lag = minLag + j / 2,
            bpm = (fps * 60) / lag
          const direct = corr[Math.round(lag)],
            twice = corr[lag * 2]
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

    function drumAnchor(periods, drums) {
      const votes = new Uint32Array(2 * maxLag + 1)
      for (const p of periods) votes[Math.round(p * 2)]++
      let support = 0,
        typical
      for (let j = minLag * 2; j < votes.length; j++) {
        let total = 0,
          sum = 0
        for (
          let k = Math.round(j * 0.98);
          k <= Math.min(votes.length - 1, Math.round(j * 1.02));
          k++
        ) {
          total += votes[k]
          sum += k * votes[k]
        }
        if (total > support) {
          support = total
          typical = sum / (2 * total)
        }
      }
      if (support < periods.length * 0.55) return
      const ref = percentile(
        peaks.map((i) => drums[i]),
        0.8,
      )
      const strong = peaks.filter((i) => drums[i] >= ref)
      const stride = Math.max(1, Math.ceil(strong.length / 2000))
      const bins = new Float64Array(64)
      let best = 0,
        period,
        offset
      const cycles = count / typical
      for (let n = cycles * 0.975; n <= cycles * 1.025; n += 0.025) {
        const p = count / n
        bins.fill(0)
        for (let a = 0; a < strong.length; a += stride) {
          const i = strong[a]
          bins[Math.round((i / p) * 64) & 63] += Math.min(3, drums[i] / ref)
        }
        for (let j = 0; j < 64; j++) {
          let score = 0
          for (let k = -3; k <= 3; k++) score += bins[(j + k) & 63] * (4 - Math.abs(k))
          if (score > best) {
            best = score
            offset = (j * p) / 64
            period = p
          }
        }
      }
      if (!period) return
      const error = (i) => i - offset - Math.round((i - offset) / period) * period
      const chunks = new Float32Array(Math.ceil(count / (fps * 8)))
      for (const i of strong) {
        if (Math.abs(error(i)) < Math.min(6, 0.08 * period)) chunks[Math.floor(i / (fps * 8))]++
      }
      if (chunks.filter((n) => n >= (0.28 * fps * 8) / period).length < 0.5 * chunks.length) return
      return { period, error, ref }
    }

    function localChange(center, local, anchor, drums) {
      const { period, error, ref } = anchor
      const start = Math.max(0, center - 2 * fps),
        end = Math.min(count, center + 2 * fps)
      function coverage(first, step) {
        let hits = 0,
          steps = 0
        for (let t = first; t < end; t += step) {
          let value = 0
          for (
            let i = Math.max(0, Math.round(t) - 5);
            i <= Math.min(count - 1, Math.round(t) + 5);
            i++
          )
            if (drums[i] > value) value = drums[i]
          hits += Math.min(1, value / ref)
          steps++
        }
        return hits / steps
      }
      const first = start - error(start)
      const baseline = coverage(first < start ? first + period : first, period)
      if (Math.abs(local - period) < period * 0.015 && baseline > 0.25) return false
      for (let t = start; t < start + local; t += 3) {
        const rival = coverage(t, local)
        if ((rival > 0.65 && rival > baseline + 0.3) || (baseline < 0.15 && rival > baseline + 0.25))
          return true
        if (rival > 0.98 && local < period * 0.95) return true
      }
      return false
    }

    function trackBeats() {
      const periods = tempoPath(pulse, attacks)
      const anchor = drumAnchor(periods, drums)
      const anchored = new Uint8Array(periods.length)
      if (anchor) {
        anchored.fill(1)
        const required = 3,
          padding = (2 * fps) / windowStep
        let run = 0
        for (let j = 0; j < periods.length; j++) {
          run = localChange(j * windowStep, periods[j], anchor, drums) ? run + 1 : 0
          if (run >= required)
            anchored.fill(0, Math.max(0, j + 1 - required - padding), j + 1 + padding)
        }
        for (let j = 0; j < periods.length; j++) if (anchored[j]) periods[j] = anchor.period
      }
      const pulseRef = percentile(
        peaks.map((i) => attacks[i]),
        0.92,
      )
      const path = new Int32Array(count),
        scores = series()
      const first = peaks.find((i) => attacks[i] > pulseRef * 0.25) ?? peaks[0]
      for (let i = first; i < count; i++) {
        const local = Math.min(periods.length - 1, Math.round(i / windowStep))
        let best = 0,
          pre = -1
        const p0 = periods[local]
        const maxD = i - first
        for (let di = 0; di < 7; di++) {
          const delta = di === 0 ? 0 : di & 1 ? -((di + 1) >> 1) : di >> 1
          const p = periods[local + delta]
          if (!p || (delta !== 0 && p === p0)) continue
          const invP = 1 / p
          const dPen = 0.035 * Math.abs(delta)
          const dLo = Math.round(p * 0.9)
          const dHi = Math.min(maxD, Math.floor(p * 1.1))
          for (let d = dLo; d <= dHi; d++) {
            const err = (d - p) * invP
            const candidate = scores[i - d] - 55 * err * err - dPen
            if (candidate > best) {
              pre = i - d
              best = candidate
            }
          }
        }
        const accent = anchored[local]
          ? Math.max(0, 1 - Math.abs(anchor.error(i)) / 7) *
            (1 + Math.min(1.5, drums[i] / anchor.ref))
          : Math.min(2, pulse[i] / pulseRef)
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

    // Normalize percussion hits and snap near-coincident hits to the beat grid.
    for (const key of Object.keys(percussion)) {
      const hits = percussion[key]
      const ref = Math.max(
        0.15,
        percentile(
          hits.map((h) => h[1]),
          0.94,
        ),
      )
      const out = []
      let b = 0
      for (const [at, strength] of hits) {
        const weight = norm(strength, ref)
        if (weight < 0.2) continue
        while (b + 1 < times.length && times[b + 1] + times[b] < 2 * at) b++
        const time = Math.abs(times[b] - at) <= 0.025 ? Number(times[b].toFixed(5)) : at
        const prev = out.at(-1)
        if (!prev || time - prev[0] >= 0.055) out.push([time, weight])
        else if (weight > prev[1]) out[out.length - 1] = [time, weight]
      }
      percussion[key] = out
    }

    // Bass envelope (identical physics to v1 so arena bass visuals & tests stay consistent).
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
      const rms = Math.min(1, bassEnvelope.level[i] / reference)
      hit = Math.min(1, Math.max(hit * 0.77, (rms - level - 0.065) * 1.5))
      level = Math.max(rms, level * 0.86)
      bassEnvelope.level[i] = norm(level, 1)
      bassEnvelope.hit.push(norm(hit, 1))
    }

    // --- Stage 5: Beat features + Vocal/Riff-Aware Sections & Cue Choreography ---
    const vocalScore = new Float32Array(times.length)
    const melodyPeak = new Float32Array(times.length)
    const percLevel = new Float32Array(times.length)
    const kickLevel = new Float32Array(times.length)
    const snareLevel = new Float32Array(times.length)

    const beats = times.map((time, i) => {
      const at = Math.round(time * fps)
      const end = Math.min(count, Math.round((times[i + 1] ?? duration) * fps))
      let e = 0,
        b = 0,
        h = 0,
        onset = 0,
        atkCount = 0,
        vPres = 0,
        vPeak = 0,
        pLvl = 0,
        kMax = 0,
        sMax = 0
      for (let j = Math.max(0, at - 4); j < end; j++) {
        if (j <= at + 6) {
          onset = Math.max(onset, flux[j])
          kMax = Math.max(kMax, pKick[j] / kickRef)
          const sn = Math.sqrt(Math.max(0, (pSnBody[j] / snBodyRef) * (pSnCrack[j] / snCrackRef)))
          sMax = Math.max(sMax, sn)
        }
        if (j < at) continue
        if (novelty[j] === flux[j] && flux[j] > 0.28 * peakRef) atkCount++
        e += energy[j]
        b += bass[j]
        h += treble[j]
        vPres += vocPres[j]
        pLvl += percE[j]
        vPeak = Math.max(vPeak, vocalNovelty[j])
      }
      const span = Math.max(1, end - at)
      vocalScore[i] = Math.min(1, vPres / span / vocPresRef)
      melodyPeak[i] = Math.min(1, vPeak / 1.45)
      percLevel[i] = Math.min(1, pLvl / span / percERef)
      kickLevel[i] = Math.min(1, kMax / 1.2)
      snareLevel[i] = Math.min(1, sMax / 1.2)
      return {
        time: Number(time.toFixed(5)),
        energy: norm(e / span, energyRef),
        bass: norm(b / span, bassRef),
        treble: norm(h / span, highRef),
        onset: norm(onset, peakRef),
        density: norm(atkCount, span / 15),
      }
    })

    const strikes = times.map((time) => {
      const i = Math.round(time * fps)
      let mx = 0
      for (let j = Math.max(0, i - 4); j < Math.min(count, i + 5); j++)
        if (drums[j] > mx) mx = drums[j]
      return mx
    })
    const strikeRef = percentile(strikes, 0.8)

    // Vocal/riff-aware drive: sustained pads have melodyPeak ~ 0, while active singing
    // or lead guitar riffs keep drive high even when drums pull back.
    const drive = times.map((_, i) =>
      Math.max(Math.min(1, strikes[i] / strikeRef), 0.78 * melodyPeak[i]),
    )
    function sparseSection(i) {
      if (knownTimes || strikeRef <= 0.001) return false
      const lo = Math.max(0, i - 3),
        hi = Math.min(times.length, i + 5)
      let drumSum = 0,
        melSum = 0
      for (let k = lo; k < hi; k++) {
        drumSum += Math.min(1, strikes[k] / strikeRef)
        melSum += melodyPeak[k]
      }
      const len = Math.max(1, hi - lo)
      // Truly sparse only when BOTH drums and melodic/vocal phrasing are quiet.
      return drumSum < 0.3 * len && melSum < 0.38 * len
    }

    const avgField = (arr, i, step, width = 6) => {
      let sum = 0
      for (let j = 0; j < width; j++) {
        const idx = Math.max(0, Math.min(arr.length - 1, i + step * j))
        sum += arr[idx]
      }
      return sum / width
    }
    const energies = beats.map((b) => b.energy)
    const cues = []
    const lastUsed = {}
    let last = -2
    for (let i = 0; i < beats.length; i++) {
      const beat = beats[i],
        { time, energy, bass, treble, onset, density } = beat
      const before = avgField(energies, i, -1, 6),
        after = avgField(energies, i, 1, 6)
      const driveBefore = avgField(drive, i, -1, 6),
        driveAfter = avgField(drive, i, 1, 6)
      const percAvg = avgField(percLevel, i, 1, 4)
      const vocAvg = avgField(vocalScore, i, 1, 4)
      const sparse = sparseSection(i)
      beat.section =
        sparse || after < 0.28
          ? 'break'
          : after - before > 0.095 || (driveAfter - driveBefore > 0.16 && after > 0.34)
            ? 'build'
            : after > 0.54 && (bass > 0.4 || percAvg > 0.54 || (vocAvg > 0.58 && driveAfter > 0.52))
              ? 'drop'
              : 'groove'
      if (time < 1.8 || time > duration - 1 || energy < 0.045) continue
      if (sparse) {
        const other = i % 2 === 0 ? i + 1 : i - 1
        if (
          other >= 0 &&
          other < strikes.length &&
          (strikes[i] < strikes[other] || (other < i && strikes[i] === strikes[other]))
        )
          continue
        if (
          strikes[i] < 0.04 * strikeRef &&
          (energy < 0.15 || time - last < 2 || (strikes[i + 1] ?? 0) >= 0.04 * strikeRef)
        )
          continue
      }
      const sectionBoost =
        beat.section === 'drop' ? 0.12 : beat.section === 'build' ? 0.05 : beat.section === 'break' ? -0.1 : 0
      const phraseAccent = Math.max(onset, 0.85 * melodyPeak[i], 0.9 * snareLevel[i])
      const weight =
        0.34 * energy +
        0.24 * phraseAccent +
        0.16 * density +
        0.14 * Math.max(bass, kickLevel[i]) +
        0.12 * vocalScore[i] +
        sectionBoost
      const beatDur =
        i + 1 < beats.length ? beats[i + 1].time - time : i > 0 ? time - beats[i - 1].time : 0.3
      const fastScale = Math.max(0.55, Math.min(1, beatDur / 0.3))
      const minGap = Math.max(0.36, 1.32 - Math.min(0.96, Math.max(0, weight) * 1.38)) * fastScale
      if (time - last < minGap) continue
      const roles = {
        Runner: 0.4 * energy + 0.34 * density + 0.22 * drive[i],
        Charger: 0.46 * snareLevel[i] + 0.3 * onset + 0.2 * energy,
        Drone: 0.48 * treble + 0.44 * vocalScore[i] + 0.14 * (1 - bass),
        Shooter: 0.42 * melodyPeak[i] + 0.34 * density + 0.24 * treble,
        Heavy: 0.72 * bass + 0.22 * kickLevel[i] + 0.08 * energy,
      }
      for (const name in roles) roles[name] -= Math.max(0, 1 - (time - (lastUsed[name] ?? -10)) / 3.8)
      const type =
        cues.length === 0 ? 'Runner' : Object.keys(roles).sort((a, b) => roles[b] - roles[a])[0]
      lastUsed[type] = last = time
      // Phrase-oriented bearing & depth: wide melodic flanks for vocals/bright riffs,
      // centered anchors for heavy bass hits, sweeping cleanly every phrase.
      const phraseSign = Math.floor(cues.length / 4) % 2 === 0 ? 1 : -1
      const stepInPhrase = cues.length % 4
      const spread =
        type === 'Heavy'
          ? Math.round(treble)
          : Math.round(Math.min(2, 1.15 * treble + 0.95 * vocalScore[i]))
      const dir = stepInPhrase === 0 ? 0 : stepInPhrase % 2 === 1 ? phraseSign : -phraseSign
      const bearing = Math.max(-2, Math.min(2, dir * spread))
      const depth =
        type === 'Heavy' || type === 'Charger'
          ? Math.max(0, Math.min(2, Math.round((1 - Math.max(bass, kickLevel[i])) * 1.4)))
          : Math.max(0, Math.min(2, Math.round((0.45 + 0.55 * vocalScore[i] + 0.5 * (1 - bass)))))
      cues.push({ time, type, bearing, depth })
    }
    if (!cues.length) throw new Error('No playable section found in this song.')
    const brightness = beats.reduce((sum, b) => sum + b.treble, 0) / beats.length
    const skips = detectSkips(count, fps, duration, energy, energyRef, cues, specE, specERef)
    return {
      version: 1,
      analyzer: 'v2',
      duration,
      percussion,
      bassEnvelope,
      beats,
      cues,
      skips,
      visuals: { accent: brightness > 0.46 ? '#ff3460' : '#00cede', lift: 1, pulse: 1 },
    }
  }
}

// When composing the built-in tracks the exact beat locations are available.
// Derive intensity and combat from the mixed PCM using the same feature pass.
if (typeof process !== 'undefined' && typeof require === 'function' && require.main === module) {
  const input = require('fs').readFileSync(0)
  const [rate, bpm, count] = process.argv.slice(2, 5).map(Number)
  const algo = process.argv[5] || 'v1'
  const pcm = new Float32Array(input.buffer, input.byteOffset, input.byteLength / 4)
  const grid = Array.from({ length: count }, (_, i) => (60 * i) / bpm)
  process.stdout.write(JSON.stringify(analyzeSong(pcm, rate, grid, 0, algo)))
}
