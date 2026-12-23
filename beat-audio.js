function gain(ctx, output, value) {
  const g = ctx.createGain()
  g.gain.value = value
  g.connect(output)
  return g
}
function voice(ctx, buffer, output) {
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.connect(output)
  return src
}
function accent(ctx, output, buffer, beat, weapon, when, strength = 1) {
  const length = Math.min([0.068, 0.119, 0.177][weapon], buffer.duration - beat)
  if (length < 0.012) return
  const env = gain(ctx, output, 0)
  const src = voice(ctx, buffer, env)
  const level = strength * [1, 0.92, 0.86][weapon]
  env.gain.setValueAtTime(0, when)
  env.gain.linearRampToValueAtTime(level, when + 0.002)
  env.gain.setValueAtTime(level, when + length * 0.22)
  env.gain.exponentialRampToValueAtTime(0.001, when + length - 0.003)
  env.gain.linearRampToValueAtTime(0, when + length)
  src.start(when, beat, length)
  return src
}

function attackStrength(delta) {
  return 1 - 0.65 * Math.min(1, Math.abs(delta) / 0.085)
}
function timingWindows(interval, scale = 1) {
  return {
    perfectSec: Math.min(0.045, 0.16 * interval) * scale,
    closeSec: Math.min(0.09, 0.325 * interval) * scale,
  }
}
function timingTier(delta, interval, scale = 1) {
  const { perfectSec, closeSec } = timingWindows(interval, scale)
  const error = Math.abs(delta)
  return error <= perfectSec ? 2 : error <= closeSec ? 1 : 0
}

// The song slice and the combat feedback are separate voices. Keep the
// audition and the game on the same envelopes, mix and timing.
function weaponAudio(ctx, output, buffer, beat, weapon, when, delta, volume, mix = 0.16) {
  if (!volume || !mix) return
  return accent(
    ctx,
    output,
    buffer,
    beat,
    weapon,
    when + 0.006,
    mix * volume * attackStrength(delta),
  )
}

function combatAudio(ac, output, when, volume, info) {
  if (!volume) return
  function playTone(type, startFreq, endFreq, duration, peakGain, delay = 0) {
    // Combo and kill cues sit under the song-derived attacks.
    peakGain *= 0.1 * volume
    const t0 = when + delay
    const o = ac.createOscillator(),
      v = ac.createGain()
    o.type = type
    o.frequency.setValueAtTime(startFreq, t0)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + duration)
    v.gain.setValueAtTime(0.0001, t0)
    v.gain.linearRampToValueAtTime(peakGain, t0 + 0.006)
    v.gain.exponentialRampToValueAtTime(0.0008, t0 + duration)
    o.connect(v).connect(output)
    o.start(t0)
    o.stop(t0 + duration + 0.01)
  }
  const semi = Math.pow(2, Math.min(14, Math.max(0, info.combo - 1)) / 12)
  if (info.combo >= 2) {
    playTone('triangle', 440 * semi, 440 * semi * 1.03, 0.09, 0.1, 0)
  }
  if (info.tieredUp) {
    const base = [440, 523.25, 659.25, 783.99][info.comboTier] || 659.25
    playTone('triangle', base, base * 1.25, 0.16, 0.14, 0.01)
    playTone('sine', base * 1.5, base * 2, 0.22, 0.12, 0.05)
  }
  if (info.switched) {
    playTone('sine', 660 * Math.min(1.5, semi), 990 * Math.min(1.5, semi), 0.085, 0.09, 0.012)
  }
  if (info.airborne) {
    playTone('sine', 880, 1480, 0.13, 0.11, 0.008)
  }
  if (info.kills > 0) {
    // Low punch + bright harmonic confirm chime so kills feel unmistakable.
    playTone('sine', 165, 38, 0.16, 0.34, 0)
    const root = (info.airborne ? 587.33 : 523.25) * Math.min(1.42, 0.94 + info.combo * 0.03)
    playTone('triangle', root, root * 1.01, 0.16, 0.13, 0.015)
    playTone('sine', root * 1.5, root * 1.52, 0.2, 0.11, 0.04)
    if (info.airborne || info.tier === 2) {
      playTone('sine', root * 2, root * 2.04, 0.22, 0.09, 0.065)
    }
  }
}
