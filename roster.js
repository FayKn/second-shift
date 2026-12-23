const crewPicker = $('#crewPicker')
const favorites = 'second-shift.crew.v2'
let hires = defaultCrew.map((id) => staff.byId[id]),
  keepPair = false,
  crewBoard,
  lastFrame = -1
let castDeck = []
try {
  const saved = JSON.parse(localStorage.getItem(favorites))
  if (Array.isArray(saved?.members)) {
    hires = staff.members.filter((m) => saved.members.includes(m.id))
    keepPair = hires.length > 0 && saved.keepPair === true
  }
} catch {}
function crewLabel() {
  $('#crewName').textContent = hires.length
    ? hires.length + (hires.length === 1 ? ' recruit' : ' recruits') + (keepPair ? ' + 2' : '')
    : 'Classic crew'
  if (typeof updateModifiersUI === 'function') updateModifiersUI()
}
crewLabel()

function hiringLabel(ids, source) {
  if (source === 'default') $('#keepPair').checked = false
  $('#keepPair').disabled = ids.length === 0
  $('#hire').textContent = ids.length ? 'Use lineup →' : 'Use classic crew →'
}
$('#chooseCrew').onclick = () => {
  crewPicker.showModal()
  $('#keepPair').checked = keepPair
  crewBoard ??= makeCrewBoard(
    $('#crewBoard'),
    hires.map((m) => m.id),
    hiringLabel,
  )
  crewBoard.set(hires.map((m) => m.id))
  crewBoard.resize()
  $('#closeCrew').focus()
}
$('#closeCrew').onclick = () => crewPicker.close()
$('#hire').onclick = () => {
  hires = crewBoard.get().map((id) => staff.byId[id])
  keepPair = hires.length > 0 && $('#keepPair').checked
  castDeck = []
  try {
    localStorage.setItem(favorites, JSON.stringify({ members: crewBoard.get(), keepPair }))
  } catch {}
  crewLabel()
  crewPicker.close()
}
let idleCrewChart
function fallbackCrewChart() {
  if (idleCrewChart) return idleCrewChart
  const step = 0.5,
    duration = 8
  const beats = Array.from({ length: 16 }, (_, i) => ({
    time: i * step,
    energy: 0.75,
    bass: i % 2 === 0 ? 0.85 : 0.35,
    treble: i % 2 ? 0.75 : 0.4,
    density: 0.65,
    onset: 0.8,
    section: 'drop',
  }))
  const hit = Array(duration * 50).fill(0)
  const level = Array(duration * 50).fill(0.3)
  for (let i = 0; i < 16; i += 2) {
    hit[i * 25] = 0.85
    level[i * 25] = 0.85
  }
  return (idleCrewChart = {
    version: 1,
    duration,
    beats,
    percussion: {
      kick: beats.filter((_, i) => i % 2 === 0).map((b) => [b.time, 1]),
      snare: beats.filter((_, i) => i % 2 === 1).map((b) => [b.time, 0.9]),
      hat: beats.map((b) => [b.time + step * 0.5, 0.75]),
    },
    bassEnvelope: { hit, level },
    cues: [],
    visuals: { accent: '#ed1639', lift: 1, pulse: 1 },
  })
}
function previewCrew(ms) {
  if (!crewPicker.open || !crewBoard) return false
  if (ms - lastFrame >= 1000 / 30) {
    lastFrame = ms
    const active = tracks[index]?.chart
    const chart = active || fallbackCrewChart()
    const time =
      !active || music.paused ? (ms / 1000) % chart.duration : songTime() - timingOffset()
    crewBoard.draw(chart, time)
  }
  return true
}
// A full pass guarantees a turn for each pick. Prefer the chart author's
// role when possible, and leave explicitly forced custom cues intact.
function castCue(cue) {
  if (!hires.length || cue.force) return { role: cue.type }
  if (!castDeck.length) {
    castDeck = hires.slice()
    if (keepPair) castDeck.push({ role: 'Charger' }, { role: 'Drone' })
  }
  const i = castDeck.findIndex((m) => m.role === cue.type)
  return castDeck.splice(Math.max(0, i), 1)[0]
}
