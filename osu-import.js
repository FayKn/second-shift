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
  let backgroundFilename = ''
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
    } else if (section === 'Events' && !backgroundFilename) {
      const parts = line.split(',')
      if (parts.length >= 3 && (parts[0] === '0' || parts[0].toLowerCase() === 'background')) {
        const candidate = parts[2].trim().replace(/^"|"$/g, '')
        if (/\.(jpe?g|png|webp|bmp)$/i.test(candidate)) backgroundFilename = candidate
      }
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
    backgroundFilename,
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

function imageMimeForName(name) {
  const ext = name.split('.').pop()?.toLowerCase()
  if (ext === 'png') return 'image/png'
  if (ext === 'webp') return 'image/webp'
  if (ext === 'bmp') return 'image/bmp'
  return 'image/jpeg'
}

async function unpackOsz(buffer, fallbackName = '') {
  const zip = readZipDirectory(buffer)
  const osuEntries = zip.entries.filter((e) => e.name.toLowerCase().endsWith('.osu'))
  let parsed = null
  for (const osuEntry of osuEntries) {
    const raw = await extractZipEntry(zip, osuEntry)
    const info = parseOsuFile(new TextDecoder('utf-8').decode(raw))
    if (
      !parsed ||
      (info.timingPoints.length && !parsed.timingPoints.length) ||
      (info.backgroundFilename && !parsed.backgroundFilename)
    ) {
      parsed = parsed
        ? {
            audioFilename: parsed.audioFilename || info.audioFilename,
            backgroundFilename: parsed.backgroundFilename || info.backgroundFilename,
            title: parsed.title || info.title,
            artist: parsed.artist || info.artist,
            timingPoints: parsed.timingPoints.length ? parsed.timingPoints : info.timingPoints,
          }
        : info
      if (parsed.audioFilename && parsed.timingPoints.length && parsed.backgroundFilename) break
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

  const imageExt = /\.(jpe?g|png|webp|bmp)$/i
  let coverEntry = null
  if (parsed?.backgroundFilename) {
    const wanted = parsed.backgroundFilename.replace(/\\/g, '/').toLowerCase()
    const base = wanted.split('/').pop()
    coverEntry =
      zip.entries.find((e) => e.name.toLowerCase() === wanted) ||
      zip.entries.find((e) => e.name.toLowerCase().split('/').pop() === base)
  }
  if (!coverEntry) {
    const skinNoise = /(?:^|\/)(?:sb\/|skin\/)|hitcircle|slider|spinner|cursor|score|approach|followpoint|combo|ranking|pause|fail|section|menu|play-skip|inputoverlay/i
    coverEntry = zip.entries
      .filter((e) => imageExt.test(e.name) && !skinNoise.test(e.name))
      .sort((a, b) => b.uncompressedSize - a.uncompressedSize)[0]
  }

  const audioBytes = await extractZipEntry(zip, audioEntry)
  let coverBytes = null,
    coverMime = ''
  if (coverEntry) {
    try {
      const rawCover = await extractZipEntry(zip, coverEntry)
      coverBytes = rawCover.buffer.slice(rawCover.byteOffset, rawCover.byteOffset + rawCover.byteLength)
      coverMime = imageMimeForName(coverEntry.name)
    } catch {
      coverBytes = null
    }
  }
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
    ...(coverBytes ? { coverBytes, coverMime } : {}),
  }
}

// Extract embedded album art from an MP3 ID3v2.3 / ID3v2.4 APIC frame, if present.
function extractMp3Cover(buffer) {
  const bytes = new Uint8Array(buffer)
  if (bytes.length < 20 || bytes[0] !== 0x49 || bytes[1] !== 0x44 || bytes[2] !== 0x33) return null
  const version = bytes[3]
  if (version !== 3 && version !== 4) return null
  const flags = bytes[5]
  if (flags & 0x80) return null // skip unsynchronised tags
  const tagSize =
    ((bytes[6] & 0x7f) << 21) |
    ((bytes[7] & 0x7f) << 14) |
    ((bytes[8] & 0x7f) << 7) |
    (bytes[9] & 0x7f)
  const tagEnd = Math.min(bytes.length, 10 + tagSize)
  let pos = 10
  if (flags & 0x40) {
    if (pos + 4 > tagEnd) return null
    const extSize =
      version === 4
        ? ((bytes[pos] & 0x7f) << 21) |
          ((bytes[pos + 1] & 0x7f) << 14) |
          ((bytes[pos + 2] & 0x7f) << 7) |
          (bytes[pos + 3] & 0x7f)
        : ((bytes[pos] << 24) >>> 0) | (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3]
    pos += version === 4 ? extSize : 4 + extSize
  }
  const latin1 = new TextDecoder('latin1')
  while (pos + 10 <= tagEnd) {
    if (bytes[pos] === 0) break
    const frameId = latin1.decode(bytes.subarray(pos, pos + 4))
    const frameSize =
      version === 4
        ? ((bytes[pos + 4] & 0x7f) << 21) |
          ((bytes[pos + 5] & 0x7f) << 14) |
          ((bytes[pos + 6] & 0x7f) << 7) |
          (bytes[pos + 7] & 0x7f)
        : ((bytes[pos + 4] << 24) >>> 0) |
          (bytes[pos + 5] << 16) |
          (bytes[pos + 6] << 8) |
          bytes[pos + 7]
    const frameStart = pos + 10
    const frameEnd = frameStart + frameSize
    if (frameSize <= 0 || frameEnd > tagEnd) break
    if (frameId === 'APIC') {
      const encoding = bytes[frameStart]
      let p = frameStart + 1
      let mimeEnd = p
      while (mimeEnd < frameEnd && bytes[mimeEnd] !== 0) mimeEnd++
      const rawMime = latin1.decode(bytes.subarray(p, mimeEnd)).trim().toLowerCase()
      p = mimeEnd + 2 // skip NUL + picture type byte
      if (encoding === 1 || encoding === 2) {
        while (p + 1 < frameEnd && !(bytes[p] === 0 && bytes[p + 1] === 0)) p += 2
        p += 2
      } else {
        while (p < frameEnd && bytes[p] !== 0) p++
        p += 1
      }
      if (p < frameEnd && frameEnd - p >= 16) {
        const mime = rawMime.startsWith('image/')
          ? rawMime
          : rawMime === 'png'
            ? 'image/png'
            : 'image/jpeg'
        return { coverBytes: bytes.slice(p, frameEnd).buffer, coverMime: mime }
      }
    }
    pos = frameEnd
  }
  return null
}

function rgbToHsl(r, g, b) {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return [0, 0, l]
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  let h
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60
  else if (max === g) h = ((b - r) / d + 2) * 60
  else h = ((r - g) / d + 4) * 60
  return [h, s, l]
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  let r = 0,
    g = 0,
    b = 0
  if (h < 60) [r, g, b] = [c, x, 0]
  else if (h < 120) [r, g, b] = [x, c, 0]
  else if (h < 180) [r, g, b] = [0, c, x]
  else if (h < 240) [r, g, b] = [0, x, c]
  else if (h < 300) [r, g, b] = [x, 0, c]
  else [r, g, b] = [c, 0, x]
  const hex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')
  return '#' + hex(r) + hex(g) + hex(b)
}

// Pick a vibrant, arena-ready primary accent color from RGBA pixel data.
function pickPrimaryThemeColor(rgba) {
  if (!rgba?.length) return null
  const BINS = 24
  const binWeight = new Float64Array(BINS)
  const binR = new Float64Array(BINS)
  const binG = new Float64Array(BINS)
  const binB = new Float64Array(BINS)
  let totalChromatic = 0,
    opaqueCount = 0

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    if (rgba[i + 3] < 128) continue
    opaqueCount++
    const r = rgba[i],
      g = rgba[i + 1],
      b = rgba[i + 2]
    const [h, s, l] = rgbToHsl(r, g, b)
    if (s < 0.14 || l < 0.08 || l > 0.92) continue
    const lFactor = Math.max(0.15, 1 - Math.abs(l - 0.52) * 1.25)
    const w = (0.25 + s * s) * lFactor
    const bin = Math.floor(((h % 360) / 360) * BINS) % BINS
    binWeight[bin] += w
    binR[bin] += r * w
    binG[bin] += g * w
    binB[bin] += b * w
    totalChromatic++
  }

  // Monochrome / nearly grayscale images fall back to the audio analyzer's accent.
  if (!opaqueCount || totalChromatic < Math.max(12, opaqueCount * 0.03)) return null

  let bestBin = 0,
    bestScore = -1
  for (let b = 0; b < BINS; b++) {
    const prev = (b + BINS - 1) % BINS
    const next = (b + 1) % BINS
    const score = binWeight[b] + 0.35 * (binWeight[prev] + binWeight[next])
    if (score > bestScore) {
      bestScore = score
      bestBin = b
    }
  }
  if (bestScore <= 0) return null

  // Blend the winning bin with immediate neighbors (weighted lightly) for a smooth hue.
  let sumW = 0,
    sumR = 0,
    sumG = 0,
    sumB = 0
  for (const [offset, mult] of [
    [-1, 0.3],
    [0, 1],
    [1, 0.3],
  ]) {
    const idx = (bestBin + BINS + offset) % BINS
    const w = binWeight[idx] * mult
    if (w <= 0) continue
    sumW += w
    sumR += binR[idx] * mult
    sumG += binG[idx] * mult
    sumB += binB[idx] * mult
  }
  if (sumW <= 0) return null

  const [h, s, l] = rgbToHsl(sumR / sumW, sumG / sumW, sumB / sumW)
  const tunedS = Math.max(0.58, Math.min(0.92, s * 1.12))
  const tunedL = Math.max(0.44, Math.min(0.6, l * 0.8 + 0.1))
  return hslToHex(h, tunedS, tunedL)
}

async function extractThemeColorFromSource(source) {
  if (!source) return null
  const size = 48
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  const drawAndPick = (img) => {
    ctx.clearRect(0, 0, size, size)
    ctx.drawImage(img, 0, 0, size, size)
    const { data } = ctx.getImageData(0, 0, size, size)
    return pickPrimaryThemeColor(data)
  }

  if (source.coverBytes) {
    const blob = new Blob([source.coverBytes], { type: source.coverMime || 'image/jpeg' })
    if (typeof createImageBitmap === 'function') {
      try {
        const bitmap = await createImageBitmap(blob)
        try {
          return drawAndPick(bitmap)
        } finally {
          bitmap.close?.()
        }
      } catch {}
    }
    const url = URL.createObjectURL(blob)
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image()
        el.onload = () => resolve(el)
        el.onerror = reject
        el.src = url
      })
      return drawAndPick(img)
    } catch {
      return null
    } finally {
      URL.revokeObjectURL(url)
    }
  }

  if (source.coverUrl) {
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image()
        el.crossOrigin = 'anonymous'
        el.onload = () => resolve(el)
        el.onerror = reject
        el.src = source.coverUrl
      })
      return drawAndPick(img)
    } catch {
      return null
    }
  }
  return null
}
