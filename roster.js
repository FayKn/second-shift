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
function previewCrew(ms) {
  if (!crewPicker.open || !crewBoard) return false
  if (ms - lastFrame >= 1000 / 30) {
    lastFrame = ms
    const chart = tracks[index].chart
    const time = music.paused ? (ms / 1000) % chart.duration : songTime() - timingOffset()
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
