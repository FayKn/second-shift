const crewPicker = $('#crewPicker')
const favorites = 'second-shift.crew.v1'
let hires = [],
  keepPair = false,
  crewBoard,
  lastFrame = -1
let castDeck = []
try {
  const saved = JSON.parse(localStorage.getItem(favorites))
  if (Array.isArray(saved?.members)) {
    hires = staff.members.filter((m) => saved.members.includes(m.id))
    keepPair = saved.keepPair === true
  }
} catch {}
function crewLabel() {
  $('#crewName').textContent = hires.length
    ? hires.length + (hires.length === 1 ? ' recruit' : ' recruits') + (keepPair ? ' + 2' : '')
    : 'Classic crew'
}
crewLabel()

function hiringLabel(ids) {
  $('#keepPair').disabled = ids.length === 0
  $('#hire').textContent = ids.length ? 'Use lineup →' : 'Use classic crew →'
}
$('#chooseCrew').onclick = () => {
  crewPicker.showModal()
  $('#keepPair').checked = keepPair
  crewBoard ??= makeCrewBoard($('#crewBoard'), [], hiringLabel)
  crewBoard.set(hires.map((m) => m.id))
  crewBoard.resize()
  $('#closeCrew').focus()
}
$('#closeCrew').onclick = () => crewPicker.close()
$('#hire').onclick = () => {
  hires = crewBoard.get().map((id) => staff.byId[id])
  keepPair = hires.length > 0 && $('#keepPair').checked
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
    const t = ms / 500
    const timing = music.paused
      ? { phase: t, bassHit: (1 - (t % 1)) ** 4, bassLevel: 0.4 }
      : playhead(songTime())
    crewBoard.draw(timing)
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
