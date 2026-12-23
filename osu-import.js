// Client-side osu! beatmap search, .osz ZIP extraction, and .osu timing parser.
// Uses the CORS-enabled osu.direct mirror so imports work from static hosting or file://.
const OSU_MIRROR = 'https://osu.direct'

function parseOsuRef(input) {
  const raw = String(input || '').trim()
  if (!raw) return null
  if (/^\d{3,10}$/.test(raw)) return { kind: 'set', id: Number(raw) }
  const setMatch = raw.match(
    /(?:osu\.ppy\.sh|osu\.direct)\/(?:beatmapsets|s|api\/d|api\/v2\/s)\/(\d+)/i,
  )
  if (setMatch) return { kind: 'set', id: Number(setMatch[1]) }
  const mapMatch = raw.match(/(?:osu\.ppy\.sh|osu\.direct)\/(?:beatmaps|b|api\/v2\/b)\/(\d+)/i)
  if (mapMatch) return { kind: 'beatmap', id: Number(mapMatch[1]) }
  return null
}

function normalizeOsuUrl(url) {
  const raw = String(url || '').trim()
  if (!raw) return ''
  return raw.startsWith('//') ? 'https:' + raw : raw
}

function normalizeOsuSet(entry) {
  if (!entry || !Number.isFinite(Number(entry.id))) return null
  const beatmaps = Array.isArray(entry.beatmaps) ? entry.beatmaps : []
  const lengths = beatmaps
    .map((b) => Number(b?.total_length))
    .filter((n) => Number.isFinite(n) && n > 0)
  const duration = lengths.length ? Math.max(...lengths) : 0
  const artist = String(entry.artist || '').trim()
  const title = String(entry.title || '').trim()
  const bpm = Number(entry.bpm) || Number(beatmaps[0]?.bpm) || 0
  const cover = normalizeOsuUrl(
    entry.covers?.['card@2x'] ||
      entry.covers?.card ||
      entry.covers?.list ||
      entry.covers?.cover ||
      '',
  )
  const preview =
    normalizeOsuUrl(entry.preview_url) || 'https://b.ppy.sh/preview/' + entry.id + '.mp3'
  return {
    id: Number(entry.id),
    artist,
    title,
    displayName: artist && title ? artist + ' - ' + title : title || artist || 'osu! #' + entry.id,
    creator: String(entry.creator || '').trim(),
    status: String(entry.status || '').toLowerCase(),
    bpm: bpm ? Math.round(bpm) : 0,
    duration,
    playCount: Math.max(0, Number(entry.play_count) || 0),
    favouriteCount: Math.max(0, Number(entry.favourite_count) || 0),
    cover,
    preview,
  }
}

async function fetchOsuJson(path, signal) {
  let response
  try {
    response = await fetch(OSU_MIRROR + path, { signal })
  } catch (err) {
    if (err?.name === 'AbortError') throw err
    throw new Error('Could not reach osu.direct. Check your connection or import a local .osz file.')
  }
  if (response.status === 404) throw new Error('Beatmap not found on osu.direct.')
  if (response.status === 429)
    throw new Error('osu.direct rate limit reached. Wait a moment and try again.')
  if (!response.ok) throw new Error('osu.direct request failed (' + response.status + ').')
  return response.json()
}

const OSU_STATUS_CODES = {
  leaderboard: '1,2,3,4',
  ranked: '1,2',
  qualified: '3',
  loved: '4',
  pending: '0',
  wip: '-1',
  graveyard: '-2',
}
const OSU_SORT_FIELDS = new Set([
  'play_count',
  'favourite_count',
  'ranked_date',
  'bpm',
  'title',
  'artist',
  'last_updated',
  'submitted_date',
])

async function searchOsuBeatmaps(query, optionsOrSignal, maybeSignal) {
  const isSignal = optionsOrSignal instanceof AbortSignal
  const signal = isSignal ? optionsOrSignal : maybeSignal
  const opts = isSignal || !optionsOrSignal ? {} : optionsOrSignal
  const trimmed = String(query || '').trim()
  const ref = parseOsuRef(trimmed)
  if (ref) {
    const setId =
      ref.kind === 'beatmap'
        ? Number((await fetchOsuJson('/api/v2/b/' + ref.id, signal))?.beatmapset_id)
        : ref.id
    if (!Number.isFinite(setId) || setId <= 0) throw new Error('Beatmap not found on osu.direct.')
    const set = normalizeOsuSet(await fetchOsuJson('/api/v2/s/' + setId, signal))
    return set ? [set] : []
  }
  const params = new URLSearchParams({ amount: '20' })
  if (trimmed) params.set('q', trimmed)
  const statusKey = opts.status || 'leaderboard'
  if (OSU_STATUS_CODES[statusKey]) params.set('status', OSU_STATUS_CODES[statusKey])
  const sortField = OSU_SORT_FIELDS.has(opts.sort) ? opts.sort : 'play_count'
  const sortDir = opts.dir === 'asc' ? 'asc' : 'desc'
  params.set('sort', sortField + ':' + sortDir)
  const data = await fetchOsuJson('/api/v2/search?' + params.toString(), signal)
  const items = Array.isArray(data) ? data : Array.isArray(data?.beatmapsets) ? data.beatmapsets : []
  return items.map(normalizeOsuSet).filter(Boolean)
}

async function resolveOsuSetId(ref, signal) {
  if (ref.kind === 'set') return ref.id
  const map = await fetchOsuJson('/api/v2/b/' + ref.id, signal)
  const setId = Number(map?.beatmapset_id)
  if (!Number.isFinite(setId) || setId <= 0) throw new Error('Beatmap set not found on osu.direct.')
  return setId
}

async function downloadOsuArchive(setId, onProgress, signal) {
  const urls = [OSU_MIRROR + '/api/d/' + setId + '?noVideo=1', OSU_MIRROR + '/api/d/' + setId]
  let response
  for (let attempt = 0; attempt < urls.length; attempt++) {
    try {
      response = await fetch(urls[attempt], { signal })
    } catch (err) {
      if (err?.name === 'AbortError') throw err
      throw new Error('Could not download beatmap from osu.direct. Check your connection.')
    }
    if (response.ok) break
    if (attempt === 0 && (response.status === 400 || response.status === 404)) continue
    if (response.status === 404) throw new Error('Beatmap archive not found on osu.direct.')
    if (response.status === 429)
      throw new Error('osu.direct download limit reached. Wait a moment and try again.')
    throw new Error('Beatmap download failed (' + response.status + ').')
  }
  const total = Number(response.headers.get('content-length')) || 0
  if (!response.body?.getReader) {
    const buffer = await response.arrayBuffer()
    onProgress?.(buffer.byteLength, total || buffer.byteLength)
    return buffer
  }
  const reader = response.body.getReader()
  const chunks = []
  let loaded = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.byteLength
    onProgress?.(loaded, total)
  }
  const combined = new Uint8Array(loaded)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }
  return combined.buffer
}

// Read entries from a ZIP/.osz Central Directory and inflate only needed files.
function readZipDirectory(buffer) {
  const bytes = new Uint8Array(buffer)
  const view = new DataView(buffer)
  const minOffset = Math.max(0, bytes.length - 65557)
  let eocd = -1
  for (let i = bytes.length - 22; i >= minOffset; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('Invalid .osz archive.')
  const totalEntries = view.getUint16(eocd + 10, true)
  const cdOffset = view.getUint32(eocd + 16, true)
  if (totalEntries === 0xffff || cdOffset === 0xffffffff)
    throw new Error('Unsupported ZIP64 .osz archive.')

  const decoder = new TextDecoder('utf-8')
  const entries = []
  let pos = cdOffset
  for (let i = 0; i < totalEntries && pos + 46 <= bytes.length; i++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break
    const method = view.getUint16(pos + 10, true)
    const compressedSize = view.getUint32(pos + 20, true)
    const uncompressedSize = view.getUint32(pos + 24, true)
    const nameLen = view.getUint16(pos + 28, true)
    const extraLen = view.getUint16(pos + 30, true)
    const commentLen = view.getUint16(pos + 32, true)
    const localHeaderOffset = view.getUint32(pos + 42, true)
    const name = decoder
      .decode(bytes.subarray(pos + 46, pos + 46 + nameLen))
      .replace(/\\/g, '/')
    entries.push({ name, method, compressedSize, uncompressedSize, localHeaderOffset })
    pos += 46 + nameLen + extraLen + commentLen
  }
  return { bytes, view, entries }
}

async function extractZipEntry(zip, entry) {
  const { bytes, view } = zip
  const pos = entry.localHeaderOffset
  if (pos + 30 > bytes.length || view.getUint32(pos, true) !== 0x04034b50)
    throw new Error('Corrupt .osz file entry.')
  const nameLen = view.getUint16(pos + 26, true)
  const extraLen = view.getUint16(pos + 28, true)
  const start = pos + 30 + nameLen + extraLen
  const end = start + entry.compressedSize
  if (end > bytes.length) throw new Error('Truncated .osz archive.')
  const slice = bytes.subarray(start, end)
  if (entry.method === 0) return new Uint8Array(slice)
  if (entry.method === 8) {
    if (typeof DecompressionStream !== 'function')
      throw new Error('This browser cannot unpack .osz files.')
    const stream = new Blob([slice]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return new Uint8Array(await new Response(stream).arrayBuffer())
  }
  throw new Error('Unsupported compression method in .osz archive.')
}

function parseOsuFile(text) {
  let section = ''
  const general = {}
  const metadata = {}
  const timingPoints = []
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('//')) continue
    if (line.startsWith('[') && line.endsWith(']')) {
      section = line.slice(1, -1)
      continue
    }
    if (section === 'General' || section === 'Metadata') {
      const sep = line.indexOf(':')
      if (sep < 0) continue
      const key = line.slice(0, sep).trim()
      const val = line.slice(sep + 1).trim()
      if (section === 'General') general[key] = val
      else metadata[key] = val
    } else if (section === 'TimingPoints') {
      const parts = line.split(',')
      if (parts.length < 2) continue
      const timeMs = Number(parts[0])
      const beatLengthMs = Number(parts[1])
      const uninherited = parts.length < 7 ? beatLengthMs > 0 : Number(parts[6]) === 1
      if (!uninherited || !Number.isFinite(timeMs) || !Number.isFinite(beatLengthMs)) continue
      if (beatLengthMs <= 0 || beatLengthMs > 10000) continue
      timingPoints.push({ timeMs, beatLengthMs })
    }
  }
  timingPoints.sort((a, b) => a.timeMs - b.timeMs)
  // Keep the last uninherited point when multiple share the same millisecond timestamp.
  const deduped = []
  for (const tp of timingPoints) {
    if (deduped.length && Math.abs(deduped.at(-1).timeMs - tp.timeMs) < 1) {
      deduped[deduped.length - 1] = tp
    } else {
      deduped.push(tp)
    }
  }
  return {
    audioFilename: general.AudioFilename || '',
    title: metadata.Title || metadata.TitleUnicode || '',
    artist: metadata.Artist || metadata.ArtistUnicode || '',
    timingPoints: deduped,
  }
}

function buildOsuBeatTimes(timingPoints, duration) {
  if (!timingPoints?.length || !Number.isFinite(duration) || duration < 8) return undefined
  const segments = timingPoints
    .map((tp) => {
      let step = tp.beatLengthMs / 1000
      if (!Number.isFinite(step) || step <= 0) return null
      // Normalize extreme double-time/half-time gimmick lines into a playable beat range.
      while (step < 0.18) step *= 2
      while (step > 1.0) step /= 2
      return { start: tp.timeMs / 1000, step }
    })
    .filter((s) => s && s.start < duration - 0.05)
  if (!segments.length) return undefined

  const maxTime = duration - 0.015
  const times = []
  const push = (t) => {
    const rounded = Number(t.toFixed(4))
    if (rounded < 0 || rounded > maxTime) return
    if (times.length && rounded - times.at(-1) < 0.08) return
    times.push(rounded)
  }

  // Back-fill beats before the first timing point so early song sections stay on grid.
  const first = segments[0]
  if (first.start > first.step) {
    const stepsBack = Math.floor(first.start / first.step)
    for (let k = stepsBack; k >= 1; k--) push(first.start - k * first.step)
  }

  for (let i = 0; i < segments.length; i++) {
    const { start, step } = segments[i]
    const nextStart = i + 1 < segments.length ? Math.min(maxTime, segments[i + 1].start) : maxTime
    if (nextStart <= 0) continue
    let n = start < 0 ? Math.ceil(-start / step) : 0
    while (true) {
      const t = start + n * step
      if (t > maxTime) break
      if (i + 1 < segments.length && t >= nextStart - 0.04) break
      push(t)
      n++
    }
  }

  return times.length >= 8 ? times : undefined
}

function audioMimeForName(name) {
  const ext = name.split('.').pop()?.toLowerCase()
  if (ext === 'mp3') return 'audio/mpeg'
  if (ext === 'ogg') return 'audio/ogg'
  if (ext === 'wav') return 'audio/wav'
  if (ext === 'm4a') return 'audio/mp4'
  if (ext === 'flac') return 'audio/flac'
  return 'audio/mpeg'
}

async function unpackOsz(buffer, fallbackName = '') {
  const zip = readZipDirectory(buffer)
  const osuEntries = zip.entries.filter((e) => e.name.toLowerCase().endsWith('.osu'))
  let parsed = null
  for (const osuEntry of osuEntries) {
    const raw = await extractZipEntry(zip, osuEntry)
    const info = parseOsuFile(new TextDecoder('utf-8').decode(raw))
    if (!parsed || (info.timingPoints.length && !parsed.timingPoints.length)) {
      parsed = info
      if (info.audioFilename && info.timingPoints.length) break
    }
  }

  const audioExt = /\.(mp3|ogg|wav|m4a|flac)$/i
  let audioEntry = null
  if (parsed?.audioFilename) {
    const wanted = parsed.audioFilename.replace(/\\/g, '/').toLowerCase()
    const base = wanted.split('/').pop()
    audioEntry =
      zip.entries.find((e) => e.name.toLowerCase() === wanted) ||
      zip.entries.find((e) => e.name.toLowerCase().split('/').pop() === base)
  }
  if (!audioEntry) {
    audioEntry = zip.entries
      .filter((e) => audioExt.test(e.name) && !/(hit|slider|spin|combobreak|applause|fail)/i.test(e.name))
      .sort((a, b) => b.uncompressedSize - a.uncompressedSize)[0]
  }
  if (!audioEntry) {
    audioEntry = zip.entries
      .filter((e) => audioExt.test(e.name))
      .sort((a, b) => b.uncompressedSize - a.uncompressedSize)[0]
  }
  if (!audioEntry) throw new Error('No audio track found inside this .osz archive.')

  const audioBytes = await extractZipEntry(zip, audioEntry)
  const name =
    parsed?.artist && parsed?.title
      ? parsed.artist + ' - ' + parsed.title
      : parsed?.title ||
        fallbackName.replace(/\.osz$/i, '').replace(/^\d+\s+/, '').replace(/\s*\[no video\]\s*$/i, '') ||
        audioEntry.name.replace(/\.[^.]+$/, '')

  return {
    name,
    mime: audioMimeForName(audioEntry.name),
    bytes: audioBytes.buffer.slice(audioBytes.byteOffset, audioBytes.byteOffset + audioBytes.byteLength),
    timingPoints: parsed?.timingPoints || [],
  }
}
