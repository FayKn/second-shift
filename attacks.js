// All times here are chart seconds. The game applies audio calibration once
// when comparing the playhead with the stored cue. The picker uses the same score.
function attackTime(chart, part, first, pending = []) {
  const { beats, duration } = chart
  if (!beats[first]) return null
  const start = beats[first].time
  // Give slow and half-time arrangements the same four beats as fast ones,
  // including swung subdivisions after the last beat, up to the next bar.
  const end = beats[first + 4]?.time ?? duration
  const occupied = (time) => pending.some((n) => n.fire !== null && Math.abs(n.fire - time) < 0.075)
  let time = null,
    best = -Infinity
  function consider(at, score) {
    // When two hits fit equally well, leave space for another enemy's cue.
    score -= 0.19 * (at - start) + (occupied(at) ? 0.32 : 0)
    if (score > best) {
      time = at
      best = score
    }
  }

  if (part === 'bass' && chart.bassEnvelope) {
    // A real low-end accent may land between scored beats. Keep that timing.
    const { level, hit } = chart.bassEnvelope
    // Compare in seconds. Rounding start * 50 up can skip a peak at e.g. 0.28 s.
    for (let i = Math.floor(start * 50); i < hit.length && i / 50 < end; i++) {
      if (i / 50 < start) continue
      if (hit[i] < 0.12 || hit[i] < hit[i - 1] || hit[i] < hit[i + 1]) continue
      consider(i / 50, hit[i] + 0.25 * level[i])
    }
    if (time !== null) return time
  }

  const hits = chart.percussion?.[part]
  if (hits?.length) {
    let lo = 0,
      hi = hits.length
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (hits[mid][0] < start) lo = mid + 1
      else hi = mid
    }
    for (let j = lo; j < hits.length && hits[j][0] < end; j++) {
      const [at, strength] = hits[j]
      if (strength <= 0) continue
      const { phase } = timelineAt(chart, at)
      const beat = Math.round(phase)
      const off = Math.abs(phase - beat)
      // Reward a swung or straight upbeat for the flyer. Favor a backbeat
      // for snares, but let a louder syncopated drum hit win.
      const fit =
        part === 'hat'
          ? Math.min(0.85, 2.55 * off)
          : part === 'snare'
            ? 0.36 * (beat % 2) - 0.48 * off
            : 0.36 - 0.7 * off
      consider(at, strength + fit)
    }
    // Rest through a missing part instead of attacking on unrelated sounds.
    return time
  }

  // Bar positions are measured in actual beats, even across a tempo change.
  // Legacy charts without percussion can use their per-beat band analysis.
  for (let i = first; i <= first + 3 && i < beats.length; i++) {
    const b = beats[i]
    if (b.energy < 0.045 || b.time >= duration) continue
    if (part === 'downbeat') {
      if (i % 4 === 0) return b.time
    } else if (part === 'backbeat') {
      if (i % 2 === 1) return b.time
    } else if (part === 'pulse') {
      return b.time
    } else if (b.time <= end) {
      const score =
        part === 'bass' || part === 'kick'
          ? b.bass
          : part === 'snare'
            ? 0.45 * (i % 2) + 0.55 * b.treble
            : b.treble
      if (part === 'bass' && chart.bassEnvelope && b.bass < 0.25) continue
      consider(b.time, score + (part === 'bass' ? 0 : 0.45 * b.onset))
    }
  }
  return time
}
