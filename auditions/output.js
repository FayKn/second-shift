// Treat each press as the first attack on a grounded target. That makes
// timing comparisons independent of combos, movement and weapon switches.
function playStrike(ctx, output, buffer, tap, when, volume, mix, outcome) {
  const { beat, weapon, time, interval } = tap
  const delta = time - beat
  weaponAudio(ctx, output, buffer, beat, weapon, when, delta, volume, mix)
  if (outcome === 'weapon') return
  const tier = timingTier(delta, interval)
  const kills = outcome === 'kill' ? 1 : 0
  // First combo threshold is 300. No kill speed bonus in this example.
  const tieredUp = [100, 200, 350][tier] + 150 * kills >= 300
  combatAudio(ctx, output, when, volume, { tier, kills, combo: 1, tieredUp, comboTier: +tieredUp })
}

function strike(track, index, time, weapon) {
  const beat = track.beats[index]
  const i = Math.max(0, Math.min(track.beats.length - 2, time < beat ? index - 1 : index))
  return { beat, weapon, time, interval: track.beats[i + 1] - track.beats[i] }
}

function examples(track) {
  // Start in the louder half of the excerpt, leaving a beat of space
  // between shots. Keep even the late shots nearer their intended beat.
  const first = Math.floor(track.beats.length / 2)
  return Array.from({ length: 6 }, (_, i) => {
    const n = first + i * 2
    const t = track.beats[n]
    const late = Math.min(0.14, 0.44 * (track.beats[n + 1] - t))
    return strike(track, n, t + (i % 2 ? late : 0), Math.floor(i / 2))
  })
}

async function renderTake(track, taps, backing, outcome, mix) {
  // Same attack sample rate and default music volume as the importer.
  track.buffer ??= await decode(new OfflineAudioContext(1, 1, 22050), track)
  const start = taps[0].time - (backing ? 0.55 : 0.12)
  const duration = taps.at(-1).time - start + (backing ? 0.75 : 0.45)
  const ctx = new OfflineAudioContext(
    track.buffer.numberOfChannels,
    Math.ceil(duration * 44100),
    44100,
  )
  if (backing) {
    const bed = gain(ctx, ctx.destination, 0)
    bed.gain.setValueAtTime(0, 0)
    bed.gain.linearRampToValueAtTime(0.71, 0.035)
    bed.gain.setValueAtTime(0.71, duration - 0.08)
    bed.gain.linearRampToValueAtTime(0, duration)
    voice(ctx, track.buffer, bed).start(Math.max(0, -start), Math.max(0, start))
  }
  for (const tap of taps)
    playStrike(ctx, ctx.destination, track.buffer, tap, tap.time - start, 0.71, mix, outcome)
  return ctx.startRendering()
}

function waveFile(buffer, boost) {
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) =>
    buffer.getChannelData(i),
  )
  // Leave headroom even when the attack slider is at maximum.
  let peak = 0
  for (const ch of channels) for (const x of ch) peak = Math.max(peak, Math.abs(x))
  const level = Math.min(boost, 0.99 / peak)
  $('monitor').textContent = boost === 1 ? 'Game mix' : 'Solo ×' + +level.toFixed(1)
  const stride = channels.length * 2
  const bytes = new ArrayBuffer(44 + buffer.length * stride)
  const view = new DataView(bytes)
  const label = (p, s) => [...s].forEach((c, i) => view.setUint8(p + i, c.charCodeAt(0)))
  label(0, 'RIFF')
  view.setUint32(4, bytes.byteLength - 8, true)
  label(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels.length, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * stride, true)
  view.setUint16(32, stride, true)
  view.setUint16(34, 16, true)
  label(36, 'data')
  view.setUint32(40, bytes.byteLength - 44, true)
  let pos = 44
  for (let i = 0; i < buffer.length; i++) {
    for (const ch of channels) {
      view.setInt16(pos, Math.round(32767 * Math.max(-1, Math.min(1, ch[i] * level))), true)
      pos += 2
    }
  }
  return new Blob([bytes], { type: 'audio/wav' })
}

let take = [],
  takeSession,
  revision = 0,
  pending
const player = $('recording')
player.onplay = () => {
  if (session || loading) pause()
}
function captureTap(tap) {
  if (takeSession !== session) take = []
  takeSession = session
  take.push(tap)
  take = take.filter((item) => tap.time - item.time <= 10)
  refreshRecording(160)
}
function refreshRecording(wait = 0) {
  const id = ++revision
  $('monitor').textContent = 'Rendering…'
  clearTimeout(pending)
  player.pause()
  if (player.src) {
    URL.revokeObjectURL(player.src)
    player.removeAttribute('src')
    player.load()
  }
  $('saveAudio').removeAttribute('href')
  $('takeLabel').textContent = take.length ? 'Your hits · ' + take.length : 'Six sample hits'
  $('takeNote').textContent = take.length
    ? 'Replay your last 10 seconds of taps with the original timing.'
    : 'Echo, Overdrive, Sub Bass. Each pair starts on beat, then lands late.'
  pending = setTimeout(async () => {
    try {
      const backing = $('backing').checked
      const result = await renderTake(
        song,
        take.length ? take : examples(song),
        backing,
        $('outcome').value,
        Number($('mix').value) / 100,
      )
      if (id !== revision) return
      player.src = URL.createObjectURL(waveFile(result, backing ? 1 : 5))
      $('saveAudio').href = player.src
      $('saveAudio').download = (backing ? 'mix' : 'hits') + '.wav'
    } catch (error) {
      if (id === revision) $('takeNote').textContent = 'Could not render audio. ' + error.message
    }
  }, wait)
}
function resetRecording() {
  take = []
  refreshRecording()
}
$('backing').onchange = $('outcome').onchange = () => refreshRecording()
$('resetTake').onclick = resetRecording
$('mix').addEventListener('input', () => refreshRecording(120))
refreshRecording()
