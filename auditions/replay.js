// All voices, including the main track, read from the same decoded PCM.
const $ = (id) => document.getElementById(id)
const pads = Array.from(document.querySelectorAll('.pad'))
const colors = pads.map((pad) => pad.style.getPropertyValue('--a'))
const pattern = [0, 0, 1, 2]
const canvas = $('lane')
const pen = canvas.getContext('2d')
let song = songs[0],
  ac,
  session,
  offset = 0,
  generation = 0,
  loading = false

function decode(ctx, track) {
  const bytes = Uint8Array.from(atob(track.audio.split(',')[1]), (c) => c.charCodeAt(0))
  return ctx.decodeAudioData(bytes.buffer)
}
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
function startMix(ctx, track, buffer, position, when, mix, demo) {
  const master = gain(ctx, ctx.destination, 0)
  const effects = gain(ctx, master, mix)
  const automatic = gain(ctx, effects, demo ? 1 : 0)
  const bed = voice(ctx, buffer, master)
  const start = when - position
  const end = start + buffer.duration
  master.gain.setValueAtTime(0, when)
  master.gain.linearRampToValueAtTime(0.54, when + 0.005)
  master.gain.setValueAtTime(0.54, Math.max(when + 0.005, end - 0.033))
  master.gain.linearRampToValueAtTime(0, Math.max(when + 0.006, end))
  bed.start(when, position)
  // These short excerpts have only 32 demo hits. Schedule them on the audio
  // clock up front, so background tabs and display refresh cannot shift a hit.
  const scheduled = []
  track.beats.forEach((beat, i) => {
    if (i % 2 === 0 && beat >= position)
      scheduled.push(accent(ctx, automatic, buffer, beat, pattern[(i / 2) % 4], start + beat))
  })
  return { master, effects, automatic, bed, start, buffer, scheduled }
}
function amount() {
  return $('dry').checked ? 0 : Number($('mix').value) / 100
}
function updateMix() {
  $('amount').textContent = $('mix').value + '%'
  if (session) {
    session.effects.gain.setTargetAtTime(amount(), ac.currentTime, 0.004)
    session.automatic.gain.cancelScheduledValues(ac.currentTime)
    session.automatic.gain.setTargetAtTime(+$('auto').checked, ac.currentTime, 0.004)
  }
  $('status').textContent = $('dry').checked
    ? 'Music only. Uncheck to hear the beat replays.'
    : $('auto').checked
      ? 'Demo every other beat. Tap a pad to play along.'
      : 'Manual mode. Each tap replays the nearest beat.'
}
function playState(value) {
  $('play').setAttribute('aria-pressed', String(value))
  $('play').textContent = value ? 'Pause' : 'Play'
}
function current() {
  return session ? Math.max(offset, ac.currentTime - session.start) : offset
}
function pause() {
  generation++
  loading = false
  offset = current()
  if (session) {
    const { master, bed, automatic, effects } = session
    const t = ac.currentTime
    master.gain.cancelScheduledValues(t)
    master.gain.setTargetAtTime(0, t, 0.002)
    bed.onended = null
    bed.stop(t + 0.018)
    for (const src of session.scheduled) src?.stop(t + 0.018)
    setTimeout(() => {
      master.disconnect()
      automatic.disconnect()
      effects.disconnect()
    }, 25)
    session = null
  }
  playState(false)
  draw()
}
async function play(weapon) {
  if (loading) return
  const id = ++generation
  loading = true
  playState(true)
  try {
    ac ??= new AudioContext()
    await ac.resume()
    if (id !== generation) return
    const selected = song
    selected.buffer ??= await decode(ac, selected)
    if (id !== generation) return
    if (offset >= song.buffer.duration - 0.01) offset = 0
    lastHit = -1
    session = startMix(
      ac,
      song,
      song.buffer,
      offset,
      ac.currentTime + 0.018,
      amount(),
      $('auto').checked,
    )
    session.bed.onended = () => {
      if (id !== generation) return
      session = null
      offset = 0
      playState(false)
      draw()
    }
    loading = false
    updateMix()
    if (weapon !== undefined) hit(weapon)
  } catch (e) {
    if (id !== generation) return
    pause()
    $('status').textContent = 'Audio could not start. Press Play to retry.'
  }
}
function nearest(t) {
  return song.beats.reduce(
    (best, b, i) => (Math.abs(t - b) < Math.abs(t - song.beats[best]) ? i : best),
    0,
  )
}
let lastHit = -1,
  lastPad = 0
function hit(weapon) {
  if (!session) return play(weapon)
  const now = ac.currentTime
  if (now - lastHit < 0.095) return
  lastHit = now
  lastPad = weapon
  const t = current(),
    beat = song.beats[nearest(t)]
  // A late tap should never introduce a second full-strength kick.
  const scale = 1 - 0.65 * Math.min(1, Math.abs(beat - t) / 0.085)
  // Suppress a scheduled accent under the player's tap.
  if ($('auto').checked) {
    const bus = session.automatic.gain
    bus.cancelScheduledValues(now)
    bus.setTargetAtTime(0, now, 0.002)
    bus.setTargetAtTime(1, now + 0.18, 0.004)
  }
  accent(
    ac,
    session.effects,
    session.buffer,
    beat,
    weapon,
    Math.max(now, session.start + offset),
    scale,
  )
}
function stamp(t) {
  return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0')
}
function draw() {
  const t = current(),
    i = nearest(t)
  $('time').textContent = stamp(t) + ' / ' + stamp(song.duration)
  $('tempo').textContent = song.bpm + ' BPM'
  $('seek').value = (100 * t) / song.duration
  const show = $('auto').checked
  const active = !!session && amount() > 0
  const manual = active && ac.currentTime - lastHit < 0.1
  const on = active && show && i % 2 === 0 && t >= song.beats[i] && t - song.beats[i] < 0.105
  pads.forEach((pad, p) =>
    pad.classList.toggle('hit', manual ? p === lastPad : on && p === pattern[(i / 2) % 4]),
  )
  pen.clearRect(0, 0, 840, 136)
  const bar = (x, y, w, h, color) => {
    pen.fillStyle = color
    pen.fillRect(x, y, w, h)
  }
  const strike = 230
  bar(0, 68, 840, 1, '#2d4259')
  bar(strike - 16, 0, 32, 136, '#ffffff0d')
  song.beats.forEach((beat, n) => {
    const x = Math.round(strike + 345 * (beat - t))
    if (x < -25 || x > 865) return
    const color = show && n % 2 === 0 ? colors[(n / 2) % 4] : '#7392aa'
    const size = 12 + 40 * song.energy[n]
    pen.globalAlpha = x < strike - 18 ? 0.34 : 1
    bar(x - 4, 68 - size, 8, 2 * size, color)
    if (show && n % 2 === 0) bar(x - 11, 13, 22, 4, color)
    bar(x - 1, 115, 2, n % 4 === 0 ? 16 : 8, color)
    pen.globalAlpha = 1
  })
  bar(strike - 1, 0, 3, 136, '#fff')
  pen.fillStyle = '#fff'
  pen.beginPath()
  pen.moveTo(strike - 10, 0)
  pen.lineTo(strike, 13)
  pen.lineTo(strike + 10, 0)
  pen.fill()
}
function frame() {
  if (session) draw()
  requestAnimationFrame(frame)
}
songs.forEach((s, i) => $('track').add(new Option(s.name, i)))
$('play').onclick = () => (session || loading ? pause() : play())
$('track').onchange = () => {
  const resume = !!session || loading
  pause()
  song = songs[Number($('track').value)]
  offset = 0
  draw()
  if (resume) play()
}
let seeking = false
$('seek').oninput = () => {
  const value = Number($('seek').value)
  if (session || loading) {
    seeking = true
    pause()
  }
  offset = (song.duration * value) / 100
  draw()
}
$('seek').onchange = () => {
  if (seeking) play()
  seeking = false
}
for (const id of ['auto', 'mix', 'dry'])
  $(id).oninput = () => {
    updateMix()
    draw()
  }
pads.forEach((btn, i) => (btn.onclick = () => hit(i)))
document.addEventListener('keydown', (e) => {
  if (!e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && /^[123]$/.test(e.key))
    hit(Number(e.key) - 1)
})
draw()
frame()
