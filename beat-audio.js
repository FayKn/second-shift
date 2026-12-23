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
