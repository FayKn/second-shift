// Bundle files stay read-only. Imported audio and timing metadata live in
// separate IndexedDB stores so listing a large collection never loads its audio.
const builtinCount = tracks.length
tracks.forEach((t, i) => {
  t.url = 'assets/' + i + '.mp3'
  t.offset ??= 0.025
})
let db,
  currentUrl,
  draft,
  libraryLoaded = false,
  sourceToken = 0
function storage() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('second-shift', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('audio')
      request.result.createObjectStore('songs')
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}
function readStore(name, id) {
  return new Promise((resolve, reject) => {
    const store = db.transaction(name).objectStore(name)
    const request = id ? store.get(id) : store.getAll()
    request.onerror = () => reject(request.error)
    request.onsuccess = () => resolve(request.result)
  })
}
function saveSong(id, metadata, file) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['songs', 'audio'], 'readwrite')
    tx.oncomplete = resolve
    tx.onabort = () => reject(tx.error)
    if (metadata) {
      tx.objectStore('songs').put(metadata, id)
      if (file) tx.objectStore('audio').put(file, id)
    } else {
      tx.objectStore('songs').delete(id)
      tx.objectStore('audio').delete(id)
    }
  })
}
function deleteSongs(ids) {
  if (!ids.length) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['songs', 'audio'], 'readwrite')
    tx.oncomplete = resolve
    tx.onabort = () => reject(tx.error)
    const songs = tx.objectStore('songs')
    const audio = tx.objectStore('audio')
    for (const id of ids) {
      songs.delete(id)
      audio.delete(id)
    }
  })
}
function formatDuration(seconds) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}
const wrenchSvg =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z"/></svg>'
let previewWave
function trackWave(chart) {
  const bars = document.createElement('i')
  bars.className = 'waveform'
  bars.setAttribute('aria-hidden', 'true')
  // One mask per row keeps even a long library cheap to scroll.
  let path = ''
  for (let n = 0; n < 36; n++) {
    const b = chart.beats[Math.floor((n * chart.beats.length) / 36)]
    const height = 2 + Math.round(18 * (b.energy * 0.58 + b.onset * 0.27 + b.bass * 0.15) ** 2)
    path += 'M' + (n * 4 + 1) + ' ' + (20 - height) + 'v' + height * 2
  }
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 144 40" preserveAspectRatio="none"><path stroke="black" stroke-width="2.6" d="' +
    path +
    '"/></svg>'
  bars.style.maskImage = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")'
  return bars
}
function renderList() {
  previewWave = null
  const list = $('#list'),
    q = $('#search').value.toLowerCase().trim()
  list.replaceChildren()
  $('#search').disabled = !tracks.length
  tracks.forEach((track, i) => {
    const { name, bpm, chart } = track
    if (!name.toLowerCase().includes(q) && !String(bpm).includes(q)) return
    const selected = i === index
    const row = document.createElement('div')
    row.className = 'row' + (selected ? ' selected' : '')
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'row-main'
    btn.title = name
    btn.setAttribute('aria-pressed', selected)
    for (const [tag, text] of [
      ['span', String(i + 1).padStart(2, '0')],
      ['b', name],
      ['small', bpm + ' BPM'],
      ['time', formatDuration(chart.duration)],
    ]) {
      const label = document.createElement(tag)
      label.textContent = text
      btn.append(label)
      if (tag === 'b') {
        const wave = trackWave(chart)
        if (selected) previewWave = wave
        btn.append(wave)
      }
    }
    btn.onclick = () => select(i)
    row.append(btn)
    if (selected) {
      const editBtn = document.createElement('button')
      editBtn.type = 'button'
      editBtn.id = 'edit'
      editBtn.className = 'row-edit'
      editBtn.title = 'Edit track'
      editBtn.setAttribute('aria-label', 'Edit ' + name)
      editBtn.innerHTML = wrenchSvg
      editBtn.onclick = () => editSong(tracks[i])
      row.append(editBtn)
    }
    list.append(row)
  })
  $('#trackCount').textContent = String(list.children.length).padStart(2, '0')
  if (!tracks.length) {
    if (libraryLoaded) {
      const empty = document.createElement('div')
      empty.className = 'list-empty'
      const title = document.createElement('strong')
      title.textContent = 'No songs yet'
      const copy = document.createElement('p')
      copy.textContent = 'Add a song or two from osu! or import your own audio files.'
      const cta = document.createElement('button')
      cta.type = 'button'
      cta.id = 'emptyAddSongs'
      cta.className = 'list-empty-cta'
      cta.innerHTML = 'Wanna add new songs? <span>→</span>'
      cta.onclick = () => openManager('import')
      empty.append(title, copy, cta)
      list.append(empty)
    }
  } else if (!list.children.length) {
    const none = document.createElement('div')
    none.className = 'list-no-match'
    none.textContent = 'No matching tracks'
    list.append(none)
  }
  const current = tracks[index]
  $('#play').title = current ? current.name : 'Add a song to play'
  $('#play').disabled = !current || !list.querySelector('.selected') || !music.getAttribute('src')
}
// Decode only the selected song. A late decode cannot replace a newer track.
let beatBuffer = null,
  sourceSong
const replayUnavailable = 'Beat replay unavailable for this recording.'
async function prepareBeats(song, blob, token) {
  try {
    let bytes
    if (blob) bytes = await blob.arrayBuffer()
    else if (song.url) bytes = await (await fetch(song.url)).arrayBuffer()
    else return
    if (token !== sourceToken) return
    const decoder = new OfflineAudioContext(1, 1, 22050)
    const buffer = await decoder.decodeAudioData(bytes)
    if (token !== sourceToken) return
    beatBuffer = buffer
    if (!song.url && !song.chart.percussion) enrichImport(song, buffer)
  } catch {
    // The media element can still play a codec which Web Audio cannot decode.
    if (token === sourceToken) $('#libraryStatus').textContent = replayUnavailable
  }
}
async function select(i, decoded = null) {
  if ($('#libraryStatus').textContent === replayUnavailable) $('#libraryStatus').textContent = ''
  const song = tracks[i]
  // Deletion can move a different recording into the selected array slot.
  const token = ++sourceToken
  beatBuffer = decoded ?? (song === sourceSong ? beatBuffer : null)
  sourceSong = song
  pauseMusic()
  music.removeAttribute('src')
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl)
    currentUrl = null
  }
  previewBlocked = false
  listen.disabled = true
  if (!song) {
    index = -1
    casting.forSong(null)
    listen.textContent = '▷ Preview'
    listen.setAttribute('aria-pressed', 'false')
    renderList()
    return
  }
  index = i
  casting.forSong(song)
  renderList()
  $('#list .selected')?.scrollIntoView({ block: 'nearest' })
  try {
    let blob
    if (song.url) music.src = song.url
    else {
      blob = song.file ?? (await readStore('audio', song.id))
      if (token !== sourceToken) return
      currentUrl = URL.createObjectURL(blob)
      music.src = currentUrl
    }
    // The wrench is available while an imported recording loads from storage.
    if (editor.open && editing === song) sample.src = music.src
    if (!beatBuffer) prepareBeats(song, blob, token)
    listen.disabled = false
    $('#play').disabled = !$('#list .selected')
    startPreview()
  } catch {
    if (token !== sourceToken) return
    $('#libraryStatus').textContent = 'Audio missing. Reimport the file.'
  }
}
$('#search').oninput = renderList
const listen = $('#listen')
let previewEnabled = true,
  previewBlocked = false
function startPreview() {
  if (
    !previewEnabled ||
    state !== 'menu' ||
    listen.disabled ||
    osuPreviewId !== null ||
    editor.open ||
    $('#menu').inert ||
    !music.paused
  )
    return
  previewBlocked = false
  const song = tracks[index]
  if (!song) return
  const { chart } = song
  const drop = chart.beats.find((b) => b.section === 'drop' && b.time > 5)
  const start = drop ? Math.max(0, drop.time + timingOffset()) : 0
  // Avoid looping a tiny tail if the only drop is near the end.
  music.currentTime = start < chart.duration - 3 ? start : 0
  listen.textContent = 'Ⅱ Preview on'
  listen.setAttribute('aria-pressed', 'true')
  playMusic()
}
function previewFailed(error) {
  previewBlocked = error.name === 'NotAllowedError'
  listen.textContent = '▷ Preview'
  listen.setAttribute('aria-pressed', 'false')
  if (!previewBlocked)
    $('#libraryStatus').textContent = 'Cannot play this audio. Try another track.'
}
listen.onclick = () => {
  previewEnabled = music.paused
  if (previewEnabled) startPreview()
  else {
    pauseMusic()
    listen.textContent = '▷ Preview off'
    listen.setAttribute('aria-pressed', 'false')
  }
}
// Browsers may defer audible playback until the first menu interaction.
document.addEventListener('click', () => {
  if (previewBlocked) startPreview()
})
// Older edits can reuse the analysis of the same audio. An authored
// envelope always takes precedence, even if its samples are all zero.
function restoreAnalysis(chart, source) {
  const envelope = source.bassEnvelope
  if (chart.bassEnvelope === undefined && envelope?.level.length === Math.ceil(chart.duration * 50))
    chart.bassEnvelope = envelope
  if (
    chart.percussion === undefined &&
    source.percussion &&
    Math.abs(chart.duration - source.duration) < 0.02
  ) {
    chart.percussion = Object.fromEntries(
      ['kick', 'snare', 'hat'].map((key) => [
        key,
        source.percussion[key].filter(([t]) => t <= chart.duration),
      ]),
    )
  }
  if (
    chart.skips === undefined &&
    Array.isArray(source.skips) &&
    Math.abs(chart.duration - source.duration) < 0.02
  ) {
    chart.skips = source.skips
  }
}
// Add missing drum accents to older imports on first use. Never regenerate
// their authored pulse or spawns, block playback, or write over a saved edit.
async function enrichImport(song, buffer) {
  try {
    const result = await generateChart(
      buffer,
      0,
      song.chart.beats.map((b) => b.time),
      song.chart.analyzer === 'v1' ? 'v1' : song.chart.analyzer ? 'v2' : 'v1',
    )
    if (tracks.includes(song)) restoreAnalysis(song.chart, result)
  } catch {
    // The existing grid and band data still work if decoding is unavailable.
  }
}
function loadLibrary() {
  select(tracks.length ? 0 : -1)
  storage()
    .then(async (connection) => {
      db = connection
      const songs = await readStore('songs')
      songs.sort(
        (a, b) =>
          (Number.isFinite(a?.added) ? a.added : 0) - (Number.isFinite(b?.added) ? b.added : 0),
      )
      for (const entry of songs) {
        try {
          const { id, added, name, chart, slot, offset, duration } = entry
          const builtin = Number.isInteger(slot) && slot >= 0 && slot < builtinCount
          if (
            typeof id !== 'string' ||
            !id ||
            typeof name !== 'string' ||
            !Number.isFinite(offset) ||
            Math.abs(offset) > 5 ||
            !Number.isFinite(duration) ||
            (builtin ? id !== 'builtin-' + slot : slot !== null || id.startsWith('builtin-'))
          )
            continue
          validateChart(chart, builtin ? tracks[slot].chart.duration : duration)
          if (builtin) restoreAnalysis(chart, tracks[slot].chart)
          const item = {
            id,
            added,
            name,
            chart,
            slot,
            offset,
            duration: chart.duration,
            bpm: typeof entry.bpm === 'string' && entry.bpm ? entry.bpm : describeChart(chart),
            ...(Array.isArray(entry.osuTimingPoints) && entry.osuTimingPoints.length
              ? { osuTimingPoints: entry.osuTimingPoints }
              : {}),
          }
          if (builtin) Object.assign(tracks[slot], item)
          else {
            tracks.push(item)
            casting.unlock(name)
          }
        } catch {
          // A damaged record must not prevent later tracks from loading.
          continue
        }
      }
      libraryLoaded = true
      if (tracks.length && (index < 0 || index >= tracks.length)) select(0)
      else renderList()
      if (manager.open) renderManager()
    })
    .catch(() => {
      db = null
      libraryLoaded = true
      renderList()
    })
}

let previewUrl, editing
const editor = $('#editor'),
  sample = $('#sample')
const OSU_ANALYZER = {
  id: 'v2-osu',
  name: 'V2 + Osu',
  summary: 'V2 Spectral audio analysis locked to osu! beatmap timing',
}
const analyzerPicker = (() => {
  const key = 'second-shift.analyzer.v1'
  let options = ANALYZERS.slice()
  const byId = (id) => options.find((a) => a.id === id)
  let preferred = 'v2',
    active = preferred
  try {
    const saved = localStorage.getItem(key)
    if (ANALYZERS.some((a) => a.id === saved)) preferred = active = saved
  } catch {}
  let steps = []
  function rebuildSteps() {
    $('#algoSteps').replaceChildren()
    steps = options.map(() => {
      const tick = document.createElement('i')
      $('#algoSteps').append(tick)
      return tick
    })
  }
  function show(id) {
    const entry = byId(id) ?? options[0]
    active = entry.id
    $('#algoName').textContent = entry.name
    $('#algoPicker').title = entry.summary
    steps.forEach((s, i) => s.classList.toggle('current', options[i].id === active))
  }
  function cycle(step) {
    const i = options.findIndex((a) => a.id === active)
    const next = options[(i + options.length + step) % options.length]
    if (ANALYZERS.some((a) => a.id === next.id)) {
      preferred = next.id
      try {
        localStorage.setItem(key, preferred)
      } catch {}
    }
    show(next.id)
  }
  $('#prevAlgo').onclick = () => cycle(-1)
  $('#nextAlgo').onclick = () => cycle(1)
  $('#algoPicker').addEventListener(
    'wheel',
    (e) => {
      if (!e.deltaY) return
      e.preventDefault()
      cycle(Math.sign(e.deltaY))
    },
    { passive: false },
  )
  rebuildSteps()
  show(preferred)
  return {
    get preferred() {
      return preferred
    },
    get active() {
      return active
    },
    label(id = active) {
      return (byId(id) ?? ANALYZERS.find((a) => a.id === id) ?? OSU_ANALYZER).name
    },
    forTrack(track) {
      options = track?.osuTimingPoints?.length ? [...ANALYZERS, OSU_ANALYZER] : ANALYZERS.slice()
      rebuildSteps()
      show(byId(track?.chart?.analyzer)?.id ?? preferred)
    },
    forChart(chart) {
      options = ANALYZERS.slice()
      rebuildSteps()
      show(byId(chart?.analyzer)?.id ?? preferred)
    },
    cycle,
  }
})()
function editSong(track) {
  editing = track
  draft = { ...track, duration: track.chart.duration }
  pauseMusic()
  $('#songName').value = track.name
  $('#analysisTools').hidden = !!track.url
  $('#tempoHint').value = ''
  analyzerPicker.forTrack(track)
  displayChart()
  $('#phase').value = Math.round(track.offset * 1000)
  $('#remove').hidden = !track.id || !!track.url
  $('#remove').textContent = 'Remove'
  $('#importNote').textContent =
    track.note ||
    (track.url
      ? 'Click the timeline to seek. Export JSON to edit individual beats and spawns.'
      : 'Leave the guide blank for automatic timing. Export JSON before replacing custom beats and spawns.')
  if (!track.url && !track.id) sample.src = previewUrl = URL.createObjectURL(track.file)
  else if (music.getAttribute('src')) sample.src = music.src
  editor.showModal()
}
editor.onclose = () => {
  sample.pause()
  sample.removeAttribute('src')
  if (previewUrl) URL.revokeObjectURL(previewUrl)
  previewUrl = draft = editing = null
  startPreview()
}
$('#cancel').onclick = () => editor.close()
const manager = $('#manager')
const manageSelection = new Set()
let confirmMassDelete = false,
  managing = false,
  manageTab = 'songs'
const playIconSvg =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M8 5v14l11-7z"/></svg>'
const stopIconSvg =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M6 6h12v12H6z"/></svg>'
const noteIconSvg =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3v10.55A4 4 0 1 0 14 17V7h4V3h-6z"/></svg>'
function setManageStatus(msg, { error = false, progress = null } = {}) {
  const wrap = $('#manageStatusWrap')
  const el = $('#manageStatus')
  const prog = $('#manageProgress')
  const bar = $('#manageProgressBar')
  el.textContent = msg || ''
  wrap.hidden = !msg
  wrap.classList.toggle('error', !!error)
  if (typeof progress === 'number' && Number.isFinite(progress)) {
    prog.hidden = false
    bar.style.width = Math.max(0, Math.min(100, progress)) + '%'
  } else {
    prog.hidden = true
    bar.style.width = '0%'
  }
}
function setManageTab(tab, { focusInput = false } = {}) {
  manageTab = tab === 'import' ? 'import' : 'songs'
  const isSongs = manageTab === 'songs'
  $('#tabManageSongs').setAttribute('aria-selected', String(isSongs))
  $('#tabNewTracks').setAttribute('aria-selected', String(!isSongs))
  $('#managePanelSongs').hidden = !isSongs
  $('#managePanelImport').hidden = isSongs
  $('#manageActions').hidden = !isSongs
  if (isSongs) {
    stopOsuPreview()
  } else {
    confirmMassDelete = false
    updateManageControls()
    if (focusInput && manager.open) $('#osuQuery').focus()
  }
}
$('#tabManageSongs').onclick = () => {
  if (!managing) setManageTab('songs')
}
$('#tabNewTracks').onclick = () => {
  if (!managing) setManageTab('import', { focusInput: true })
}
$('#emptyToImport').onclick = () => {
  if (!managing) setManageTab('import', { focusInput: true })
}
function removableTracks() {
  return tracks
    .map((track, i) => ({ track, index: i }))
    .filter(({ track }) => !track.url)
}
function filteredRemovableTracks() {
  const q = $('#manageSearch').value.toLowerCase().trim()
  return removableTracks().filter(
    ({ track }) => !q || track.name.toLowerCase().includes(q) || String(track.bpm).includes(q),
  )
}
function updateManageControls() {
  const all = removableTracks()
  const visible = filteredRemovableTracks()
  const valid = new Set(all.map(({ track }) => track))
  for (const t of [...manageSelection]) {
    if (!valid.has(t)) manageSelection.delete(t)
  }
  const visibleSelected = visible.filter(({ track }) => manageSelection.has(track)).length
  const totalSelected = manageSelection.size
  if (!totalSelected) confirmMassDelete = false

  const badge = $('#tabSongsCount')
  badge.textContent = String(all.length)
  badge.hidden = !all.length

  const checkAll = $('#selectAllTracks')
  checkAll.disabled = !visible.length || managing
  checkAll.checked = visible.length > 0 && visibleSelected === visible.length
  checkAll.indeterminate = visibleSelected > 0 && visibleSelected < visible.length

  $('#manageCount').textContent =
    all.length === visible.length
      ? all.length + ' imported'
      : visible.length + ' / ' + all.length + ' imported'

  const del = $('#deleteSelected')
  del.disabled = !totalSelected || managing
  del.classList.toggle('confirming', confirmMassDelete && totalSelected > 0)
  if (!totalSelected) {
    del.textContent = 'Delete selected'
  } else if (confirmMassDelete) {
    del.textContent = 'Confirm delete (' + totalSelected + ')'
  } else {
    del.textContent = 'Delete ' + totalSelected + (totalSelected === 1 ? ' track' : ' tracks')
  }

  const summary = $('#manageSummary')
  if (confirmMassDelete && totalSelected) {
    summary.textContent =
      'Click again to permanently remove ' +
      totalSelected +
      (totalSelected === 1 ? ' track.' : ' tracks.')
  } else if (totalSelected) {
    summary.textContent = totalSelected + ' of ' + all.length + ' imported tracks selected'
  } else {
    summary.textContent = all.length
      ? all.length + (all.length === 1 ? ' track in library' : ' tracks in library')
      : 'No tracks in library'
  }
}
function renderManager() {
  const all = removableTracks()
  const visible = filteredRemovableTracks()
  const list = $('#manageList')
  const empty = $('#manageEmpty')
  const emptyText = $('#manageEmptyText')
  list.replaceChildren()
  $('#manageSearch').disabled = !all.length
  if (!all.length) {
    list.hidden = true
    empty.hidden = false
    $('#emptyToImport').hidden = false
    emptyText.textContent =
      'No songs in your library yet. Switch to Add songs to grab tracks from osu! or your files.'
  } else if (!visible.length) {
    list.hidden = true
    empty.hidden = false
    $('#emptyToImport').hidden = true
    emptyText.textContent = 'No imported tracks match your filter.'
  } else {
    list.hidden = false
    empty.hidden = true
    for (const { track, index: i } of visible) {
      const checked = manageSelection.has(track)
      const row = document.createElement('label')
      row.className = 'manage-row' + (checked ? ' checked' : '')
      row.setAttribute('role', 'listitem')
      const box = document.createElement('input')
      box.type = 'checkbox'
      box.className = 'manage-check'
      box.checked = checked
      box.onchange = () => {
        if (box.checked) manageSelection.add(track)
        else manageSelection.delete(track)
        row.classList.toggle('checked', box.checked)
        confirmMassDelete = false
        setManageStatus('')
        updateManageControls()
      }
      const num = document.createElement('span')
      num.className = 'manage-num'
      num.textContent = String(i + 1).padStart(2, '0')
      const title = document.createElement('b')
      title.textContent = track.name
      title.title = track.name
      const bpm = document.createElement('small')
      bpm.textContent = track.bpm + ' BPM'
      const time = document.createElement('time')
      time.textContent = formatDuration(track.chart.duration)
      row.append(box, num, title, bpm, time)
      list.append(row)
    }
  }
  updateManageControls()
}
function openManager(initialTab = 'songs') {
  manageSelection.clear()
  confirmMassDelete = false
  $('#manageSearch').value = ''
  setManageStatus('')
  $('#osuQuery').value = ''
  $('#osuSearchBtn').textContent = 'Search osu!'
  $('#osuResults').replaceChildren()
  $('#osuResults').hidden = true
  $('#osuResultCount').hidden = true
  $('#osuIntro').hidden = false
  osuHasSearched = false
  syncOsuFilterUI()
  setManageTab(initialTab)
  renderManager()
  manager.showModal()
  if (initialTab === 'import') $('#osuQuery').focus()
  else $('#closeManager').focus()
}
manager.oncancel = (e) => {
  if (managing) e.preventDefault()
}
manager.onclose = () => {
  stopOsuPreview()
  cancelOsuSearch()
  manageSelection.clear()
  confirmMassDelete = false
  setManageStatus('')
  startPreview()
}
$('#manage').onclick = () => openManager('songs')
$('#closeManager').onclick = () => {
  if (!managing) manager.close()
}
$('#manageSearch').oninput = () => {
  confirmMassDelete = false
  renderManager()
}
$('#selectAllTracks').onchange = (e) => {
  const checked = e.target.checked
  for (const { track } of filteredRemovableTracks()) {
    if (checked) manageSelection.add(track)
    else manageSelection.delete(track)
  }
  confirmMassDelete = false
  setManageStatus('')
  renderManager()
}
$('#deleteSelected').onclick = async () => {
  if (managing) return
  const targets = tracks.filter((t) => !t.url && manageSelection.has(t))
  if (!targets.length) return
  if (!confirmMassDelete) {
    confirmMassDelete = true
    updateManageControls()
    return
  }
  managing = true
  manager.inert = true
  updateManageControls()
  try {
    const storedIds = targets.filter((t) => !t.file && t.id).map((t) => t.id)
    if (storedIds.length) {
      if (!db) throw new Error('Storage unavailable')
      await deleteSongs(storedIds)
    }
    const targetSet = new Set(targets)
    const activeTrack = tracks[index]
    const previousIndex = index
    for (let i = tracks.length - 1; i >= builtinCount; i--) {
      if (targetSet.has(tracks[i])) tracks.splice(i, 1)
    }
    manageSelection.clear()
    confirmMassDelete = false
    const count = targets.length
    setManageStatus('Removed ' + count + (count === 1 ? ' track.' : ' tracks.'))
    if (!tracks.length) $('#search').value = ''
    const activePos = tracks.indexOf(activeTrack)
    if (activePos !== -1) {
      index = activePos
      renderList()
    } else {
      select(tracks.length ? Math.max(0, Math.min(previousIndex, tracks.length - 1)) : -1)
    }
  } catch {
    confirmMassDelete = false
    setManageStatus('Could not remove selected tracks.', { error: true })
  } finally {
    managing = false
    manager.inert = false
    renderManager()
  }
}
$('#import').onclick = () => $('#audioFile').click()
const osuPreview = new Audio()
let osuPreviewId = null,
  osuSearchController = null,
  osuStatusFilter = 'leaderboard',
  osuSortField = 'play_count',
  osuSortDir = 'desc',
  osuHasSearched = false
function formatCompactCount(n) {
  if (!Number.isFinite(n) || n <= 0) return ''
  if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '') + 'M'
  if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 1 : 2).replace(/\.?0+$/, '') + 'K'
  return String(Math.round(n))
}
function syncOsuFilterUI() {
  for (const btn of $('#osuStatusFilter').querySelectorAll('.osu-pill')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.status === osuStatusFilter))
  }
  for (const btn of $('#osuSortFilter').querySelectorAll('.osu-pill')) {
    const active = btn.dataset.sort === osuSortField
    btn.setAttribute('aria-pressed', String(active))
    const arrow = btn.querySelector('i')
    if (arrow) arrow.textContent = active ? (osuSortDir === 'asc' ? '↑' : '↓') : ''
  }
}
const osuTimingPrefKey = 'second-shift.osuTiming.v1'
try {
  const savedOsuTiming = localStorage.getItem(osuTimingPrefKey)
  if (savedOsuTiming === '0') $('#useOsuTiming').checked = false
} catch {}
$('#useOsuTiming').onchange = () => {
  try {
    localStorage.setItem(osuTimingPrefKey, $('#useOsuTiming').checked ? '1' : '0')
  } catch {}
}
function stopOsuPreview() {
  osuPreview.pause()
  osuPreview.removeAttribute('src')
  osuPreviewId = null
  for (const row of $('#osuResults').querySelectorAll('.osu-row.playing')) {
    row.classList.remove('playing')
  }
  for (const btn of $('#osuResults').querySelectorAll('.osu-preview')) {
    btn.setAttribute('aria-pressed', 'false')
    btn.innerHTML = playIconSvg
  }
}
osuPreview.onended = () => stopOsuPreview()
osuPreview.onerror = () => {
  if (osuPreviewId !== null) {
    stopOsuPreview()
    setManageStatus('Preview unavailable for this beatmap.', { error: true })
  }
}
function toggleOsuPreview(item, btn, row) {
  if (osuPreviewId === item.id && !osuPreview.paused) {
    stopOsuPreview()
    return
  }
  stopOsuPreview()
  pauseMusic()
  osuPreviewId = item.id
  row.classList.add('playing')
  btn.setAttribute('aria-pressed', 'true')
  btn.innerHTML = stopIconSvg
  const previewVol = Number($('#volume').value)
  osuPreview.volume = (Number.isFinite(previewVol) ? previewVol : 71) / 100
  osuPreview.src = item.preview
  osuPreview.play().catch(() => {
    if (osuPreviewId === item.id) stopOsuPreview()
  })
}
function formatBytesMB(bytes) {
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
}
async function importTrackPayload({
  bytes,
  mime,
  name,
  timingPoints = [],
  note = '',
  coverBytes = null,
  coverMime = '',
  coverUrl = '',
}) {
  const fromManager = manager.open
  cancelOsuSearch()
  const setStatus = (msg, opts) => {
    $('#libraryStatus').textContent = msg
    if (fromManager || manager.open) setManageStatus(msg, opts)
  }
  stopOsuPreview()
  setStatus('Finding the beat…')
  if (fromManager) {
    managing = true
    manager.inert = true
  }
  $('#menu').inert = $('#tools').inert = true
  pauseMusic()
  try {
    const decoder = new OfflineAudioContext(1, 1, 22050)
    // Copy before decode detaches the buffer. IndexedDB must not depend on
    // the original file continuing to exist after import.
    const audio = new Blob([bytes], { type: mime || 'audio/mpeg' })
    const coverPromise = extractThemeColorFromSource(
      coverBytes ? { coverBytes, coverMime } : coverUrl ? { coverUrl } : null,
    ).catch(() => null)
    const buffer = await decoder.decodeAudioData(bytes)
    if (buffer.duration < 8) throw new Error('Choose a song at least 8 seconds long.')
    const hasOsuTiming = Array.isArray(timingPoints) && timingPoints.length > 0
    const knownTimes =
      hasOsuTiming && $('#useOsuTiming').checked
        ? buildOsuBeatTimes(timingPoints, buffer.duration)
        : undefined
    let chart,
      usedOsuTiming = false
    if (knownTimes) {
      try {
        chart = await generateChart(buffer, 0, knownTimes, 'v2')
        chart.analyzer = 'v2-osu'
        validateChart(chart, buffer.duration)
        usedOsuTiming = true
      } catch {
        chart = null
      }
    }
    if (!chart) {
      chart = await generateChart(buffer)
      validateChart(chart, buffer.duration)
    }
    const themeAccent = await coverPromise
    if (themeAccent) {
      chart.visuals = { ...chart.visuals, accent: themeAccent }
    }
    $('#libraryStatus').textContent = ''
    if (fromManager) {
      setManageStatus('')
      managing = false
      manager.inert = false
      manager.close()
    }
    editSong({
      file: audio,
      decoded: buffer,
      name: (name || 'Imported song').slice(0, 120),
      duration: buffer.duration,
      chart,
      offset: 0,
      osuTimingPoints: hasOsuTiming ? timingPoints : undefined,
      note:
        note ||
        (usedOsuTiming
          ? 'Imported with V2 + Osu timing. Switch the beat generator above and reanalyze to compare.'
          : hasOsuTiming
            ? 'Imported with automatic timing. Pick V2 + Osu above and reanalyze to compare.'
            : ''),
    })
  } catch (err) {
    const message =
      err.name === 'Error' ? err.message : 'Cannot decode file. Try MP3, WAV, or .osz.'
    setStatus(message, { error: true })
  } finally {
    managing = false
    manager.inert = false
    $('#menu').inert = $('#tools').inert = false
    renderList()
    if (manager.open) updateManageControls()
    startPreview()
  }
}
async function importOsuSet(setId, fallbackName = '', coverUrl = '') {
  if (managing) return
  stopOsuPreview()
  cancelOsuSearch()
  managing = true
  manager.inert = true
  $('#menu').inert = $('#tools').inert = true
  pauseMusic()
  const setStatus = (msg, opts) => {
    setManageStatus(msg, opts)
    $('#libraryStatus').textContent = msg
  }
  try {
    setStatus('Downloading osu! beatmap…', { progress: 0 })
    const archive = await downloadOsuArchive(setId, (loaded, total) => {
      if (total > 0) {
        const pct = Math.min(100, Math.round((loaded / total) * 100))
        setStatus(
          'Downloading beatmap… ' +
            pct +
            '% (' +
            formatBytesMB(loaded) +
            ' / ' +
            formatBytesMB(total) +
            ')',
          { progress: pct },
        )
      } else {
        setStatus('Downloading beatmap… ' + formatBytesMB(loaded))
      }
    })
    setStatus('Unpacking .osz archive…', { progress: 100 })
    const unpacked = await unpackOsz(archive, fallbackName)
    managing = false
    manager.inert = false
    $('#menu').inert = $('#tools').inert = false
    await importTrackPayload({ ...unpacked, coverUrl: unpacked.coverBytes ? '' : coverUrl })
  } catch (err) {
    if (err?.name !== 'AbortError') {
      setStatus(err?.message || 'Could not import osu! beatmap.', { error: true })
    }
    managing = false
    manager.inert = false
    $('#menu').inert = $('#tools').inert = false
    if (manager.open) updateManageControls()
    startPreview()
  }
}
function renderOsuResults(items) {
  const box = $('#osuResults')
  const count = $('#osuResultCount')
  box.replaceChildren()
  $('#osuIntro').hidden = true
  box.hidden = false
  count.hidden = false
  count.textContent = items.length + (items.length === 1 ? ' result' : ' results')
  if (!items.length) {
    const empty = document.createElement('div')
    empty.className = 'osu-empty'
    const msg = document.createElement('span')
    msg.textContent =
      osuStatusFilter !== 'any'
        ? 'No matching beatmaps with this status filter.'
        : 'No matching osu! beatmaps found. Try another title, artist, or paste an osu.ppy.sh link.'
    empty.append(msg)
    if (osuStatusFilter !== 'any') {
      const widen = document.createElement('button')
      widen.type = 'button'
      widen.className = 'osu-empty-widen'
      widen.textContent = 'Search all statuses (Any)'
      widen.onclick = () => {
        osuStatusFilter = 'any'
        syncOsuFilterUI()
        runOsuSearch(true)
      }
      empty.append(widen)
    }
    box.append(empty)
    return
  }
  for (const item of items) {
    const row = document.createElement('div')
    row.className = 'osu-row'
    row.setAttribute('role', 'listitem')
    const coverWrap = document.createElement('div')
    coverWrap.className = 'osu-cover-wrap'
    coverWrap.innerHTML = noteIconSvg
    if (item.cover) {
      const img = document.createElement('img')
      img.className = 'osu-cover'
      img.alt = ''
      img.loading = 'lazy'
      img.onerror = () => img.remove()
      img.src = item.cover
      coverWrap.append(img)
    }
    const title = document.createElement('b')
    title.textContent = item.displayName
    title.title = item.displayName
    const meta = document.createElement('div')
    meta.className = 'osu-meta'
    if (item.status) {
      const badge = document.createElement('span')
      badge.className = 'osu-status status-' + item.status.replace(/[^a-z]/g, '')
      badge.textContent = item.status
      meta.append(badge)
    }
    if (item.playCount) {
      const playsEl = document.createElement('span')
      playsEl.className = 'osu-stat-plays'
      const fav = item.favouriteCount ? ' · ♥ ' + formatCompactCount(item.favouriteCount) : ''
      playsEl.textContent = '▶ ' + formatCompactCount(item.playCount) + fav
      meta.append(playsEl)
    }
    const stats = []
    if (item.bpm) stats.push(item.bpm + ' BPM')
    if (item.duration) stats.push(formatDuration(item.duration))
    if (stats.length) {
      const statEl = document.createElement('span')
      statEl.textContent = stats.join(' · ')
      meta.append(statEl)
    }
    if (item.creator) {
      const creatorEl = document.createElement('span')
      creatorEl.className = 'osu-creator'
      creatorEl.textContent = 'by ' + item.creator
      meta.append(creatorEl)
    }
    const actions = document.createElement('div')
    actions.className = 'osu-actions'
    const previewBtn = document.createElement('button')
    previewBtn.type = 'button'
    previewBtn.className = 'osu-preview'
    previewBtn.innerHTML = playIconSvg
    previewBtn.title = 'Preview beatmap audio'
    previewBtn.setAttribute('aria-label', 'Preview ' + item.displayName)
    previewBtn.setAttribute('aria-pressed', 'false')
    previewBtn.onclick = () => toggleOsuPreview(item, previewBtn, row)
    const importBtn = document.createElement('button')
    importBtn.type = 'button'
    importBtn.className = 'osu-import'
    importBtn.textContent = 'Import'
    importBtn.setAttribute('aria-label', 'Import ' + item.displayName)
    importBtn.onclick = () => importOsuSet(item.id, item.displayName, item.cover)
    actions.append(previewBtn, importBtn)
    row.append(coverWrap, title, meta, actions)
    box.append(row)
  }
}
function updateOsuButtonLabel() {
  const ref = parseOsuRef($('#osuQuery').value)
  $('#osuSearchBtn').textContent = ref ? 'Import osu!' : 'Search osu!'
}
$('#osuQuery').oninput = updateOsuButtonLabel
function cancelOsuSearch() {
  osuSearchController?.abort()
  osuSearchController = null
  $('#osuSearchBtn').disabled = false
}
async function runOsuSearch(allowEmpty = false) {
  if (managing) return
  const q = $('#osuQuery').value.trim()
  if (!q && !allowEmpty) return
  stopOsuPreview()
  cancelOsuSearch()
  const controller = new AbortController()
  osuSearchController = controller
  // close() clears open before the queued close event cancels the request.
  const active = () => manager.open && osuSearchController === controller
  const ref = parseOsuRef(q)
  $('#osuSearchBtn').disabled = true
  try {
    if (ref) {
      setManageStatus('Resolving osu! beatmap…')
      const setId = await resolveOsuSetId(ref, controller.signal)
      if (active()) await importOsuSet(setId)
      return
    }
    osuHasSearched = true
    setManageStatus('Searching osu! beatmaps…')
    const results = await searchOsuBeatmaps(
      q,
      { status: osuStatusFilter, sort: osuSortField, dir: osuSortDir },
      controller.signal,
    )
    if (!active()) return
    setManageStatus('')
    renderOsuResults(results)
  } catch (err) {
    if (active() && err?.name !== 'AbortError') {
      const fallback = ref ? 'Could not resolve osu! link.' : 'osu! search failed.'
      setManageStatus(err?.message || fallback, { error: true })
    }
  } finally {
    if (osuSearchController === controller) {
      osuSearchController = null
      $('#osuSearchBtn').disabled = false
    }
  }
}
$('#osuForm').addEventListener('submit', (e) => {
  e.preventDefault()
  runOsuSearch(true)
})
for (const btn of $('#osuStatusFilter').querySelectorAll('.osu-pill')) {
  btn.onclick = () => {
    if (managing) return
    osuStatusFilter = btn.dataset.status || 'leaderboard'
    syncOsuFilterUI()
    if (osuHasSearched || $('#osuQuery').value.trim()) runOsuSearch(true)
  }
}
for (const btn of $('#osuSortFilter').querySelectorAll('.osu-pill')) {
  btn.onclick = () => {
    if (managing) return
    const nextSort = btn.dataset.sort || 'play_count'
    if (osuSortField === nextSort) {
      osuSortDir = osuSortDir === 'desc' ? 'asc' : 'desc'
    } else {
      osuSortField = nextSort
      osuSortDir = btn.dataset.defaultDir || 'desc'
    }
    syncOsuFilterUI()
    if (osuHasSearched || $('#osuQuery').value.trim()) runOsuSearch(true)
  }
}
for (const chip of document.querySelectorAll('.osu-chip')) {
  chip.onclick = () => {
    $('#osuQuery').value = chip.dataset.query || ''
    updateOsuButtonLabel()
    runOsuSearch(true)
  }
}
syncOsuFilterUI()
async function generateChart(buffer, hint = 0, knownTimes, algo = analyzerPicker.preferred) {
  // Decoding may preserve the original channel count even in a mono context.
  const chCount = buffer.numberOfChannels
  let samples
  if (chCount === 1) {
    samples = buffer.getChannelData(0).slice()
  } else {
    samples = new Float32Array(buffer.length)
    const inv = 1 / chCount
    for (let c = 0; c < chCount; c++) {
      const channel = buffer.getChannelData(c)
      for (let i = 0; i < samples.length; i++) samples[i] += channel[i] * inv
    }
  }
  // A blob worker also works when opening index.html directly from disk.
  const program =
    analyzeSong.toString() +
    `
onmessage=({data})=>{
 try{postMessage({chart:analyzeSong(data.samples,data.rate,data.knownTimes,data.hint,data.algo)})}
 catch(error){postMessage({error:error.message})}
 }`
  const url = URL.createObjectURL(new Blob([program], { type: 'text/javascript' }))
  let worker
  try {
    try {
      worker = new Worker(url)
    } catch {
      return analyzeSong(samples, buffer.sampleRate, knownTimes, hint, algo)
    }
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) =>
        data.error ? reject(new Error(data.error)) : resolve(data.chart)
      worker.onerror = () => reject(new Error('Audio analysis failed.'))
      worker.postMessage({ samples, rate: buffer.sampleRate, hint, knownTimes, algo }, [
        samples.buffer,
      ])
    })
  } finally {
    worker?.terminate()
    URL.revokeObjectURL(url)
  }
}
$('#audioFile').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  e.target.value = ''
  const bytes = await file.arrayBuffer()
  if (/\.osz$/i.test(file.name)) {
    const fromManager = manager.open
    if (fromManager) setManageStatus('Unpacking .osz archive…')
    $('#libraryStatus').textContent = 'Unpacking .osz archive…'
    try {
      const unpacked = await unpackOsz(bytes, file.name)
      await importTrackPayload(unpacked)
    } catch (err) {
      const message = err?.message || 'Invalid .osz archive.'
      $('#libraryStatus').textContent = message
      if (fromManager) setManageStatus(message, { error: true })
    }
    return
  }
  const embeddedCover = extractMp3Cover(bytes)
  await importTrackPayload({
    bytes,
    mime: file.type,
    name: file.name.replace(/\.[^.]+$/, ''),
    ...(embeddedCover || {}),
  })
}
function displayChart() {
  const chart = draft.chart
  $('#accent').value = chart.visuals.accent
  $('#lift').value = chart.visuals.lift
  $('#power').value = chart.visuals.pulse
  $('#bassGain').value = chart.visuals.bass ?? 1
  $('#summary').textContent =
    describeChart(chart) +
    ' BPM   /   ' +
    chart.beats.length +
    ' beats   /   ' +
    chart.cues.length +
    ' cues'
}
const _edEls = {
  phase: $('#phase'),
  accent: $('#accent'),
  lift: $('#lift'),
  power: $('#power'),
  bassGain: $('#bassGain'),
  beatLight: $('#beatLight'),
  nowPlaying: $('#nowPlaying'),
  graph: $('#graph'),
}
let _edLastChart = null,
  _edLastSec = NaN,
  _edLastNowPlaying = '',
  _edLastLightTransform = '',
  _edLastLit = null
function customized() {
  return {
    ...draft.chart,
    visuals: {
      ...draft.chart.visuals,
      accent: _edEls.accent.value,
      lift: +_edEls.lift.value,
      pulse: +_edEls.power.value,
      bass: +_edEls.bassGain.value,
    },
  }
}
function pulseEditor() {
  if (!editor.open || !draft) {
    _edLastChart = null
    return
  }
  const seconds = sample.currentTime - Number(_edEls.phase.value) / 1000
  const timing = timelineAt(draft.chart, seconds)
  const { delta, interval, current, bassLevel, bassHit } = timing
  const style = {
    ...draft.chart.visuals,
    accent: _edEls.accent.value,
    lift: +_edEls.lift.value,
    pulse: +_edEls.power.value,
    bass: +_edEls.bassGain.value,
  }
  const bass = (current.visuals?.bass ?? style.bass) * (bassLevel * 0.4 + bassHit * 0.45)
  const lightTransform = 'rotate(45deg) scale(' + (1 + Math.min(0.85, bass)).toFixed(3) + ')'
  if (lightTransform !== _edLastLightTransform) {
    _edLastLightTransform = lightTransform
    _edEls.beatLight.style.transform = lightTransform
  }
  const lit = !sample.paused && Math.abs(delta) < 0.16 * interval
  if (lit !== _edLastLit) {
    _edLastLit = lit
    _edEls.beatLight.classList.toggle('lit', lit)
  }
  const np = localBpm(draft.chart.beats, timing.phase) + ' BPM   /   ' + current.section.toUpperCase()
  if (np !== _edLastNowPlaying) {
    _edLastNowPlaying = np
    _edEls.nowPlaying.textContent = np
  }
  if (!sample.paused || draft.chart !== _edLastChart || seconds !== _edLastSec) {
    _edLastChart = draft.chart
    _edLastSec = seconds
    drawChart(_edEls.graph, draft.chart, seconds)
  }
  moveArena(Math.max(0, timing.phase), timing, style)
  return timing
}
$('#graph').onclick = (e) => {
  if (!sample.readyState) return
  const chartTime = (e.offsetX / e.target.clientWidth) * draft.chart.duration
  sample.currentTime = clamp(chartTime + Number(_edEls.phase.value) / 1000, 0, sample.duration)
}
$('#exportChart').onclick = () => {
  const link = document.createElement('a')
  const data = { ...customized(), offset: Number($('#phase').value) / 1000 }
  link.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  )
  link.download = $('#songName').value + '.chart.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
$('#loadChart').onclick = () => $('#chartFile').click()
$('#chartFile').onchange = async (e) => {
  const file = e.target.files[0]
  if (!file) return
  e.target.value = ''
  const session = draft
  try {
    const c = JSON.parse(await file.text())
    if (!editor.open || draft !== session) return
    validateChart(c, draft.duration)
    restoreAnalysis(c, draft.chart)
    draft.chart = c
    $('#phase').value = Math.round((c.offset ?? 0) * 1000)
    displayChart()
    $('#importNote').textContent = 'Custom chart loaded. Save to apply it.'
  } catch (err) {
    if (editor.open && draft === session)
      $('#importNote').textContent = 'Chart rejected. ' + err.message
  }
}
let saving = false
editor.oncancel = (e) => {
  if (saving) e.preventDefault()
}
function editorAction(action) {
  return async (e) => {
    e.preventDefault()
    if (saving || !editor.open || !editing) return
    saving = true
    editor.inert = true
    $('#save').disabled = $('#remove').disabled = $('#cancel').disabled = true
    try {
      await action(editing)
    } finally {
      saving = false
      editor.inert = false
      $('#save').disabled = $('#remove').disabled = $('#cancel').disabled = false
    }
  }
}
$('#analysisTools').onsubmit = editorAction(async (target) => {
  if (target.url) return
  const hint = Number($('#tempoHint').value)
  const algo = analyzerPicker.active
  const session = draft
  const active = () => editor.open && draft === session
  const note = $('#importNote')
  sample.pause()
  note.textContent = 'Analyzing with ' + analyzerPicker.label(algo) + '…'
  try {
    // A cached preview may outlive the stored audio (e.g. deletion in another tab).
    const file = target.file ?? (await readStore('audio', target.id))
    if (!active()) return
    if (!(file instanceof Blob) || !file.size) throw Error('Audio missing. Reimport the file.')
    // generateChart copies the samples before transferring them to the worker.
    let buffer = target.decoded ?? (target === sourceSong ? beatBuffer : null)
    if (!buffer) {
      const decoder = new OfflineAudioContext(1, 1, 22050)
      buffer = await decoder.decodeAudioData(await file.arrayBuffer())
      if (!active()) return
    }
    let chart
    if (algo === 'v2-osu') {
      const knownTimes = buildOsuBeatTimes(target.osuTimingPoints, buffer.duration)
      if (!knownTimes) throw Error('No usable osu! timing points found.')
      chart = await generateChart(buffer, 0, knownTimes, 'v2')
      chart.analyzer = 'v2-osu'
    } else {
      chart = await generateChart(buffer, hint, undefined, algo)
    }
    if (!active()) return
    validateChart(chart, buffer.duration)
    chart.visuals = customized().visuals
    draft.duration = buffer.duration
    draft.chart = chart
    displayChart()
    note.textContent =
      'Preview the new beats and spawns (' +
      analyzerPicker.label(algo) +
      '). Save replaces the old chart, including custom cues.'
  } catch (error) {
    if (active()) note.textContent = 'Analysis failed. ' + error.message
  }
})
$('#songForm').onsubmit = editorAction(async (target) => {
  const position = tracks.indexOf(target)
  const builtin = !!target.url
  const id = builtin ? 'builtin-' + position : (target.id ?? Date.now().toString(36))
  const meta = {
    id,
    added: target.added ?? Date.now(),
    name: $('#songName').value.trim() || 'Imported song',
    bpm: describeChart(draft.chart),
    chart: customized(),
    slot: builtin ? position : null,
    offset: Number($('#phase').value) / 1000,
    duration: draft.chart.duration,
    ...(target.osuTimingPoints?.length ? { osuTimingPoints: target.osuTimingPoints } : {}),
  }
  const file = draft.file
  const existing = builtin || !!target.id
  const item = { ...meta, url: target.url }
  try {
    await saveSong(id, meta, file)
    $('#libraryStatus').textContent = ''
  } catch {
    if (existing && !file) {
      $('#importNote').textContent = 'Could not save changes in this browser.'
      return
    }
    item.file = file
    $('#libraryStatus').textContent = 'Storage unavailable. This import lasts until reload.'
  }
  if (!editor.open || editing !== target) return
  if (existing) tracks[position] = item
  else tracks.push(item)
  if (!builtin) casting.unlock(existing ? meta.name : target.name + ' ' + meta.name, true)
  editor.close()
  $('#search').value = ''
  select(
    existing ? position : tracks.length - 1,
    target.decoded ?? (target === sourceSong ? beatBuffer : null),
  )
})
$('#remove').onclick = editorAction(async (target) => {
  if (!target.id || target.url) return
  if ($('#remove').textContent === 'Remove') {
    $('#remove').textContent = 'Confirm removal'
    return
  }
  if (!target.file) {
    try {
      await saveSong(target.id, null)
    } catch {
      $('#importNote').textContent = 'Could not remove track.'
      return
    }
  }
  const position = tracks.indexOf(target)
  if (!editor.open || editing !== target || position < builtinCount) return
  tracks.splice(position, 1)
  editor.close()
  $('#search').value = ''
  select(tracks.length ? Math.min(position, tracks.length - 1) : -1)
})
