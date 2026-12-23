// Compact Canvas2D song analysis overview for Second Shift's import dialog.
// Exposes global drawChart(canvas, chart, seconds) for per-frame rendering.
var drawChart = (() => {
  const cache = new WeakMap()
  const SECTION_PRIORITY = { break: 0, groove: 1, build: 2, drop: 3 }
  const FALLBACK_PALETTE = [
    { color: '#ff3150', outline: '#ffeef1', shape: 'diamond' },
    { color: '#22e5ff', outline: '#e6fcff', shape: 'triangle' },
    { color: '#ff9b14', outline: '#fff3df', shape: 'ring' },
    { color: '#9eeeff', outline: '#ffffff', shape: 'dot' },
  ]

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v
  }

  function clamp01(v) {
    return Number.isFinite(v) ? clamp(v, 0, 1) : 0
  }

  function lerp(a, b, t) {
    return a + (b - a) * t
  }

  function mixRgba(a, b, t, alpha) {
    const k = clamp(t, 0, 1)
    return (
      'rgba(' +
      Math.round(lerp(a[0], b[0], k)) +
      ',' +
      Math.round(lerp(a[1], b[1], k)) +
      ',' +
      Math.round(lerp(a[2], b[2], k)) +
      ',' +
      clamp(alpha, 0, 1).toFixed(3) +
      ')'
    )
  }

  function sectionKey(section) {
    if (section === 'drop' || section === 'build' || section === 'break' || section === 'groove') {
      return section
    }
    return 'groove'
  }

  function sectionColors(section) {
    switch (section) {
      case 'drop':
        return {
          tint: 'rgba(237, 22, 57, 0.16)',
          ribbon: '#ed1639',
          edge: 'rgba(255, 70, 102, 0.34)',
        }
      case 'build':
        return {
          tint: 'rgba(34, 229, 255, 0.085)',
          ribbon: '#7af4ff',
          edge: 'rgba(122, 244, 255, 0.28)',
        }
      case 'break':
        return {
          tint: 'rgba(6, 11, 20, 0.44)',
          ribbon: '#2c485e',
          edge: 'rgba(110, 165, 190, 0.2)',
        }
      default:
        return {
          tint: 'rgba(20, 185, 208, 0.04)',
          ribbon: '#1aaec4',
          edge: 'rgba(120, 210, 228, 0.18)',
        }
    }
  }

  function cueStyle(type) {
    const key = typeof type === 'string' ? type.trim().toLowerCase() : ''
    if (
      key === 'heavy' ||
      key === 'boss' ||
      key === 'drop' ||
      key === 'climax' ||
      key === 'peak' ||
      key === 'slam' ||
      key === 'impact'
    ) {
      return {
        color: '#ff2247',
        outline: '#fff0f3',
        shape: 'diamond',
        scale: 1.15,
        priority: 4,
        stem: 0.34,
      }
    }
    if (
      key === 'charger' ||
      key === 'rush' ||
      key === 'burst' ||
      key === 'wave' ||
      key === 'build' ||
      key === 'surge' ||
      key === 'riser'
    ) {
      return {
        color: '#ff9b14',
        outline: '#fff4e0',
        shape: 'triangle',
        scale: 1,
        priority: 3,
        stem: 0.26,
      }
    }
    if (
      key === 'shooter' ||
      key === 'laser' ||
      key === 'bolt' ||
      key === 'accent' ||
      key === 'sync' ||
      key === 'snare' ||
      key === 'synth'
    ) {
      return {
        color: '#22e5ff',
        outline: '#e8fdff',
        shape: 'hollow-diamond',
        scale: 0.96,
        priority: 2,
        stem: 0.24,
      }
    }
    if (key === 'drone' || key === 'air' || key === 'fly') {
      return {
        color: '#b374ff',
        outline: '#f4eaff',
        shape: 'ring',
        scale: 0.94,
        priority: 2,
        stem: 0.22,
      }
    }
    if (key === 'break' || key === 'rest' || key === 'calm' || key === 'outro' || key === 'intro') {
      return {
        color: '#7ec4d8',
        outline: '#e4faff',
        shape: 'bar',
        scale: 0.9,
        priority: 1,
        stem: 0.2,
      }
    }
    if (key === 'runner' || key === 'spawn' || key === 'hit' || key === 'groove' || !key) {
      return {
        color: '#ff4261',
        outline: '#ffffff',
        shape: 'dot',
        scale: 0.82,
        priority: 1,
        stem: 0.16,
      }
    }
    let hash = 0
    for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) | 0
    const pick = FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length]
    return {
      color: pick.color,
      outline: pick.outline,
      shape: pick.shape,
      scale: 0.92,
      priority: 2,
      stem: 0.22,
    }
  }

  function ensureSorted(list) {
    if (!Array.isArray(list) || list.length === 0) return []
    let ordered = true
    let prev = -Infinity
    let validCount = 0
    for (let i = 0; i < list.length; i++) {
      const item = list[i]
      if (!item || !Number.isFinite(item.time)) {
        ordered = false
        continue
      }
      validCount++
      if (item.time < prev) ordered = false
      prev = item.time
    }
    if (ordered && validCount === list.length) return list
    const clean = []
    for (let i = 0; i < list.length; i++) {
      const item = list[i]
      if (item && Number.isFinite(item.time)) clean.push(item)
    }
    clean.sort((a, b) => a.time - b.time)
    return clean
  }

  function resolveDuration(chart, beats, cues) {
    if (chart && Number.isFinite(chart.duration) && chart.duration > 0) return chart.duration
    let maxT = 0
    if (beats.length) maxT = Math.max(maxT, beats[beats.length - 1].time)
    if (cues.length) maxT = Math.max(maxT, cues[cues.length - 1].time)
    return maxT > 0 ? maxT : 1
  }

  function chartSignature(chart) {
    if (!chart) return 'empty'
    const beats = Array.isArray(chart.beats) ? chart.beats : null
    const cues = Array.isArray(chart.cues) ? chart.cues : null
    const bLen = beats ? beats.length : 0
    const cLen = cues ? cues.length : 0
    let sig = `${chart.duration}|${bLen}|${cLen}`
    if (bLen > 0) {
      const b0 = beats[0]
      const bm = beats[bLen >> 1]
      const b1 = beats[bLen - 1]
      sig += `|${b0?.time},${b0?.energy},${b0?.bass},${b0?.section}`
      sig += `|${bm?.time},${bm?.energy},${bm?.bass},${bm?.section}`
      sig += `|${b1?.time},${b1?.energy},${b1?.bass},${b1?.section}`
    }
    if (cLen > 0) {
      const c0 = cues[0]
      const cm = cues[cLen >> 1]
      const c1 = cues[cLen - 1]
      sig += `|${c0?.time},${c0?.type}|${cm?.time},${cm?.type}|${c1?.time},${c1?.type}`
    }
    return sig
  }

  function nearestIndex(items, t) {
    let lo = 0
    let hi = items.length - 1
    if (hi < 0) return -1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (items[mid].time < t) lo = mid + 1
      else hi = mid
    }
    if (lo > 0 && Math.abs(items[lo - 1].time - t) < Math.abs(items[lo].time - t)) {
      return lo - 1
    }
    return lo
  }

  function computeLayout(w, h) {
    const ribbonH = clamp(Math.round(h * 0.045), 2, 4)
    const cueLaneH = clamp(Math.round(h * 0.145), 8, 16)
    const beatStripH = clamp(Math.round(h * 0.145), 7, 15)
    const waveTop = ribbonH + cueLaneH + 1
    const waveBottom = Math.max(waveTop + 8, h - beatStripH - 1)
    const waveH = waveBottom - waveTop
    return {
      w,
      h,
      ribbonH,
      cueLaneH,
      cueMidY: ribbonH + cueLaneH * 0.55,
      beatStripH,
      beatTop: h - beatStripH,
      waveTop,
      waveBottom,
      waveH,
      midY: waveTop + waveH * 0.5,
      maxHalfH: Math.max(4, waveH * 0.46),
    }
  }

  function buildSections(beats, duration) {
    if (!beats.length) return []
    const spans = []
    let curSection = sectionKey(beats[0].section)
    let startT = Math.max(0, beats[0].time)
    for (let i = 1; i < beats.length; i++) {
      const nextSec = sectionKey(beats[i].section)
      if (nextSec !== curSection) {
        const boundary = clamp((beats[i - 1].time + beats[i].time) * 0.5, 0, duration)
        spans.push({ start: startT, end: boundary, section: curSection })
        curSection = nextSec
        startT = boundary
      }
    }
    spans.push({ start: startT, end: duration, section: curSection })
    if (spans[0].start > 0 && spans[0].start < duration * 0.08) spans[0].start = 0
    return spans
  }

  function buildBins(beats, duration, w) {
    const stride = w < 180 ? 2 : 3
    const barW = stride === 2 ? 1 : 2
    const gap = stride - barW
    const usableW = Math.max(stride, w - 4)
    const count = Math.max(1, Math.floor((usableW + gap) / stride))
    const totalBarsW = count * stride - gap
    const padX = Math.max(1, Math.floor((w - totalBarsW) * 0.5))
    const bins = new Array(count)
    if (!beats.length) {
      for (let i = 0; i < count; i++) {
        bins[i] = {
          x: padX + i * stride,
          barW,
          energy: 0,
          displayEnergy: 0,
          bass: 0,
          treble: 0,
          onset: 0,
          section: 'groove',
          active: false,
        }
      }
      return { bins, stride, barW, padX }
    }

    // Estimate typical beat interval to detect long silent gaps.
    let medianGap = duration / Math.max(1, beats.length)
    if (beats.length > 2) {
      const diffs = []
      const step = Math.max(1, Math.floor(beats.length / 64))
      for (let i = step; i < beats.length; i += step) {
        const d = beats[i].time - beats[i - step].time
        if (d > 0) diffs.push(d / step)
      }
      if (diffs.length) {
        diffs.sort((a, b) => a - b)
        medianGap = diffs[diffs.length >> 1]
      }
    }
    const maxInterpGap = Math.max(2.2, medianGap * 3.2)
    const edgeMargin = Math.max(0.45, medianGap * 1.15)
    const firstT = beats[0].time
    const lastT = beats[beats.length - 1].time

    let bIdx = 0
    for (let i = 0; i < count; i++) {
      const x = padX + i * stride
      const t0 = (i / count) * duration
      const t1 = ((i + 1) / count) * duration
      const tMid = (t0 + t1) * 0.5

      while (bIdx < beats.length && beats[bIdx].time < t0) bIdx++

      let n = 0
      let sumE = 0
      let maxE = 0
      let sumB = 0
      let maxB = 0
      let maxT = 0
      let maxO = 0
      let sec = 'groove'
      let secRank = -1
      let scan = bIdx

      while (scan < beats.length && beats[scan].time <= t1) {
        const b = beats[scan++]
        const e = clamp01(b.energy)
        const ba = clamp01(b.bass)
        const tr = clamp01(b.treble)
        const on = clamp01(b.onset)
        sumE += e
        if (e > maxE) maxE = e
        sumB += ba
        if (ba > maxB) maxB = ba
        if (tr > maxT) maxT = tr
        if (on > maxO) maxO = on
        const s = sectionKey(b.section)
        const rank = SECTION_PRIORITY[s] ?? 1
        if (rank > secRank) {
          secRank = rank
          sec = s
        }
        n++
      }

      if (n > 0) {
        bins[i] = {
          x,
          barW,
          energy: maxE * 0.68 + (sumE / n) * 0.32,
          bass: maxB * 0.68 + (sumB / n) * 0.32,
          treble: maxT,
          onset: maxO,
          section: sec,
          active: true,
        }
      } else {
        // Interpolate cleanly for sparse beats or wide canvases.
        const prev = bIdx > 0 ? beats[bIdx - 1] : null
        const next = bIdx < beats.length ? beats[bIdx] : null
        let energy = 0
        let bass = 0
        let treble = 0
        let onset = 0
        let active = false
        if (prev && next && next.time - prev.time <= maxInterpGap) {
          const span = Math.max(1e-4, next.time - prev.time)
          const u = clamp((tMid - prev.time) / span, 0, 1)
          // Gentle rhythmic dip between beats preserves waveform articulation.
          const pulse = 0.8 + 0.2 * (1 - 4 * u * (1 - u))
          energy = lerp(clamp01(prev.energy), clamp01(next.energy), u) * pulse
          bass = lerp(clamp01(prev.bass), clamp01(next.bass), u) * pulse
          treble = lerp(clamp01(prev.treble), clamp01(next.treble), u) * pulse
          onset = Math.max(
            clamp01(prev.onset) * Math.max(0, 1 - u * 2.6),
            clamp01(next.onset) * Math.max(0, 1 - (1 - u) * 2.6),
          )
          sec = sectionKey(u < 0.5 ? prev.section : next.section)
          active = true
        } else if (!prev && next && firstT - tMid <= edgeMargin) {
          const fade = clamp(1 - (firstT - tMid) / edgeMargin, 0, 1)
          energy = clamp01(next.energy) * fade * fade
          bass = clamp01(next.bass) * fade * fade
          treble = clamp01(next.treble) * fade * fade
          sec = sectionKey(next.section)
          active = fade > 0.08
        } else if (prev && !next && tMid - lastT <= edgeMargin) {
          const fade = clamp(1 - (tMid - lastT) / edgeMargin, 0, 1)
          energy = clamp01(prev.energy) * fade * fade
          bass = clamp01(prev.bass) * fade * fade
          treble = clamp01(prev.treble) * fade * fade
          sec = sectionKey(prev.section)
          active = fade > 0.08
        }
        bins[i] = { x, barW, energy, bass, treble, onset, section: sec, active }
      }
    }

    // Mild dynamic-range contrast boost so quiet vs loud reads clearly even on compressed tracks.
    const energies = []
    for (let i = 0; i < count; i++) if (bins[i].active) energies.push(bins[i].energy)
    if (energies.length >= 4) {
      energies.sort((a, b) => a - b)
      const p10 = energies[Math.floor(energies.length * 0.1)]
      const p95 = energies[Math.floor(energies.length * 0.95)]
      const span = Math.max(0.22, p95 - p10)
      for (let i = 0; i < count; i++) {
        const b = bins[i]
        if (!b.active) continue
        const stretched = clamp((b.energy - p10) / span, 0, 1)
        b.displayEnergy = clamp(b.energy * 0.65 + stretched * 0.35, 0, 1)
      }
    } else {
      for (let i = 0; i < count; i++) bins[i].displayEnergy = bins[i].energy
    }

    return { bins, stride, barW, padX }
  }

  function drawCueMarker(ctx, x, y, style, r, highlighted) {
    const sz = r * style.scale * (highlighted ? 1.25 : 1)
    ctx.save()
    ctx.translate(x, y)
    if (highlighted) {
      ctx.beginPath()
      ctx.arc(0, 0, sz + 2.5, 0, Math.PI * 2)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'
      ctx.fill()
    }
    ctx.fillStyle = style.color
    ctx.strokeStyle = highlighted ? '#ffffff' : style.outline
    ctx.lineWidth = highlighted ? 1.2 : 0.85

    if (style.shape === 'diamond') {
      ctx.beginPath()
      ctx.moveTo(0, -sz)
      ctx.lineTo(sz * 0.92, 0)
      ctx.lineTo(0, sz)
      ctx.lineTo(-sz * 0.92, 0)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else if (style.shape === 'hollow-diamond') {
      ctx.beginPath()
      ctx.moveTo(0, -sz)
      ctx.lineTo(sz * 0.9, 0)
      ctx.lineTo(0, sz)
      ctx.lineTo(-sz * 0.9, 0)
      ctx.closePath()
      ctx.fillStyle = '#0f1928'
      ctx.fill()
      ctx.strokeStyle = style.color
      ctx.lineWidth = highlighted ? 1.5 : 1.25
      ctx.stroke()
    } else if (style.shape === 'triangle') {
      ctx.beginPath()
      ctx.moveTo(0, -sz * 0.95)
      ctx.lineTo(sz * 0.95, sz * 0.82)
      ctx.lineTo(-sz * 0.95, sz * 0.82)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
    } else if (style.shape === 'ring') {
      ctx.beginPath()
      ctx.arc(0, 0, sz * 0.78, 0, Math.PI * 2)
      ctx.fillStyle = '#0f1928'
      ctx.fill()
      ctx.strokeStyle = style.color
      ctx.lineWidth = highlighted ? 1.5 : 1.25
      ctx.stroke()
    } else if (style.shape === 'bar') {
      ctx.fillRect(-sz * 0.45, -sz * 0.9, sz * 0.9, sz * 1.8)
    } else {
      ctx.beginPath()
      ctx.arc(0, 0, sz * 0.72, 0, Math.PI * 2)
      ctx.fill()
      if (highlighted) ctx.stroke()
    }
    ctx.restore()
  }

  function renderStaticToContext(ctx, entry, w, h) {
    const layout = computeLayout(w, h)
    const beats = entry.beats
    const cues = entry.cues
    const duration = entry.duration

    // 1. Deep ink panel backdrop with subtle architectural depth.
    const bg = ctx.createLinearGradient(0, 0, 0, h)
    bg.addColorStop(0, '#0d1523')
    bg.addColorStop(0.5, '#121d2f')
    bg.addColorStop(1, '#0b121e')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)

    // 2. Section backdrop tints & top structural ribbon (quiet vs loud context).
    const sections = buildSections(beats, duration)
    for (let i = 0; i < sections.length; i++) {
      const s = sections[i]
      const x0 = (s.start / duration) * w
      const x1 = (s.end / duration) * w
      const sw = x1 - x0
      if (sw <= 0.25) continue
      const col = sectionColors(s.section)
      ctx.fillStyle = col.tint
      ctx.fillRect(x0, layout.ribbonH, sw, layout.beatTop - layout.ribbonH)
      ctx.fillStyle = col.ribbon
      ctx.fillRect(x0, 0, sw, layout.ribbonH)
      if (i > 0) {
        const sx = Math.round(x0) + 0.5
        ctx.fillStyle = col.edge
        ctx.fillRect(sx - 0.5, layout.ribbonH, 1, layout.beatTop - layout.ribbonH)
      }
    }

    // Subtle cue lane divider and waveform reference lines.
    ctx.fillStyle = 'rgba(130, 215, 232, 0.1)'
    ctx.fillRect(0, layout.ribbonH + layout.cueLaneH, w, 1)

    const midSnap = Math.round(layout.midY) + 0.5
    ctx.fillStyle = 'rgba(140, 224, 240, 0.08)'
    ctx.fillRect(0, Math.round(layout.midY - layout.maxHalfH * 0.55), w, 1)
    ctx.fillRect(0, Math.round(layout.midY + layout.maxHalfH * 0.55), w, 1)

    // 3. Faint vertical bar gridlines behind the waveform.
    if (beats.length > 0) {
      const avgBeatPx = w / beats.length
      const gridEvery = avgBeatPx >= 10 ? 4 : avgBeatPx >= 4 ? 8 : 16
      ctx.fillStyle = 'rgba(160, 235, 248, 0.065)'
      for (let i = 0; i < beats.length; i += gridEvery) {
        const bx = Math.round((beats[i].time / duration) * w)
        if (bx > 1 && bx < w - 1) {
          ctx.fillRect(bx, layout.waveTop, 1, layout.waveH)
        }
      }
    }

    // 4. Waveform overview: outer energy (icy cyan) + inner bass core (Second Shift red).
    const { bins } = buildBins(beats, duration, w)
    const quietCyan = [46, 98, 122]
    const midCyan = [28, 206, 228]
    const hotCyan = [174, 249, 255]
    const lowRed = [152, 22, 48]
    const vividRed = [237, 22, 57]
    const hotRed = [255, 62, 92]

    for (let i = 0; i < bins.length; i++) {
      const b = bins[i]
      if (!b.active && b.displayEnergy <= 0.005) continue
      const e = b.displayEnergy
      const ba = b.bass
      const isDrop = b.section === 'drop'
      const isBreak = b.section === 'break'

      // Outer energy bar (slightly taller above centerline for crisp visual balance).
      const halfE = Math.max(1.2, Math.pow(e, 1.08) * layout.maxHalfH)
      const upE = halfE * 1.04
      const downE = halfE * 0.94

      let eColor
      if (e < 0.35) {
        eColor = mixRgba(quietCyan, midCyan, e / 0.35, isBreak ? 0.58 : 0.78)
      } else {
        const boost = isDrop ? 0.14 : 0
        eColor = mixRgba(midCyan, hotCyan, clamp((e - 0.35) / 0.65 + boost, 0, 1), isDrop ? 0.96 : 0.9)
      }
      ctx.fillStyle = eColor
      ctx.fillRect(b.x, layout.midY - upE, b.barW, upE + downE)

      // High-treble / sharp-onset ice cap at the upper waveform crest.
      if (e > 0.25 && (b.treble > 0.48 || b.onset > 0.62)) {
        const capAlpha = clamp(Math.max(b.treble - 0.32, b.onset - 0.42), 0.18, 0.9)
        ctx.fillStyle = `rgba(234, 254, 255, ${capAlpha.toFixed(3)})`
        ctx.fillRect(b.x, layout.midY - upE, b.barW, Math.min(2.2, upE * 0.35))
      }

      // Inner bass core in Second Shift red.
      if (ba > 0.04) {
        const bassScale = 0.7
        const halfB = Math.max(1, Math.pow(ba, 1.12) * layout.maxHalfH * bassScale)
        const cappedB = Math.min(halfB, layout.maxHalfH * 0.78)
        const bAlpha = isBreak ? 0.65 : clamp(0.7 + ba * 0.3, 0.7, 1)
        ctx.fillStyle =
          ba < 0.5
            ? mixRgba(lowRed, vividRed, ba / 0.5, bAlpha)
            : mixRgba(vividRed, hotRed, (ba - 0.5) / 0.5, bAlpha)
        ctx.fillRect(b.x, layout.midY - cappedB * 0.96, b.barW, cappedB * 1.92)

        // Bright punch core on heavy bass drops / kicks.
        if (ba > 0.7 && (isDrop || b.onset > 0.55)) {
          ctx.fillStyle = 'rgba(255, 168, 184, 0.55)'
          ctx.fillRect(b.x, layout.midY - 1, b.barW, 2)
        }
      }
    }

    // Centerline rail anchoring quiet sections.
    ctx.fillStyle = 'rgba(195, 246, 255, 0.22)'
    ctx.fillRect(0, midSnap - 0.5, w, 1)

    // 5. Bottom beat ruler strip with adaptive beat & onset marks.
    ctx.fillStyle = 'rgba(7, 11, 19, 0.72)'
    ctx.fillRect(0, layout.beatTop, w, layout.beatStripH)
    ctx.fillStyle = 'rgba(130, 215, 232, 0.16)'
    ctx.fillRect(0, layout.beatTop, w, 1)

    if (beats.length > 0) {
      const avgBeatPx = w / beats.length
      const showEveryBeat = avgBeatPx >= 2.8
      const majorStep = avgBeatPx >= 2.2 ? 4 : avgBeatPx >= 1.1 ? 8 : 16
      const barTop = layout.beatTop + 1.5
      const availTickH = Math.max(3, layout.beatStripH - 4)
      let lastMinorX = -99

      for (let i = 0; i < beats.length; i++) {
        const beat = beats[i]
        const x = (beat.time / duration) * w
        if (x < 0 || x > w) continue
        const isMajor = i % majorStep === 0
        const isPhrase = i % (majorStep * 4) === 0
        const onset = clamp01(beat.onset)
        const isDrop = beat.section === 'drop'
        const isStrongOnset = onset >= 0.72

        if (!isMajor && !showEveryBeat && !isStrongOnset) continue
        if (!isMajor && x - lastMinorX < 2.2) continue

        const snapX = Math.round(x)
        const tickH = isPhrase
          ? availTickH
          : isMajor
            ? availTickH * 0.78
            : isStrongOnset
              ? availTickH * 0.62
              : availTickH * 0.44

        if (isDrop && (isMajor || isStrongOnset)) {
          ctx.fillStyle = isPhrase ? '#ff3356' : 'rgba(237, 22, 57, 0.85)'
        } else if (isPhrase) {
          ctx.fillStyle = '#c8fbff'
        } else if (isMajor) {
          ctx.fillStyle = 'rgba(128, 234, 248, 0.76)'
        } else if (isStrongOnset) {
          ctx.fillStyle = 'rgba(180, 245, 255, 0.55)'
        } else {
          ctx.fillStyle = 'rgba(125, 204, 222, 0.34)'
        }
        ctx.fillRect(snapX, barTop + (availTickH - tickH), 1, tickH)
        if (!isMajor) lastMinorX = x
      }
    }

    // 6. Cue details: anchor stems + distinct geometric markers in the top cue lane.
    if (cues.length > 0) {
      const avgCuePx = w / cues.length
      const densityScale = clamp(avgCuePx / 12, 0.72, 1)
      const markerR = clamp(layout.cueLaneH * 0.285, 2, 3.8) * densityScale
      const minGap = markerR * 2.1
      const decorated = []
      for (let i = 0; i < cues.length; i++) {
        const x = (cues[i].time / duration) * w
        if (x < -2 || x > w + 2) continue
        decorated.push({
          time: cues[i].time,
          x: clamp(x, 3, w - 3),
          style: cueStyle(cues[i].type),
          full: false,
        })
      }

      // Assign full marker slots highest-priority first so important cues never get crowded out.
      decorated.sort((a, b) => b.style.priority - a.style.priority || a.x - b.x)
      const placed = []
      for (let i = 0; i < decorated.length; i++) {
        const item = decorated[i]
        let overlaps = false
        for (let j = 0; j < placed.length; j++) {
          if (Math.abs(item.x - placed[j]) < minGap) {
            overlaps = true
            break
          }
        }
        if (!overlaps) {
          item.full = true
          placed.push(item.x)
        }
      }

      // Draw lowest-priority first so key cues stay crisp on top.
      decorated.sort((a, b) => a.style.priority - b.style.priority || a.x - b.x)
      for (let i = 0; i < decorated.length; i++) {
        const item = decorated[i]
        const stemH =
          item.style.priority >= 3
            ? layout.waveH * 0.56
            : item.style.priority >= 2
              ? layout.waveH * 0.34
              : layout.waveH * 0.2
        ctx.save()
        ctx.globalAlpha = item.full ? item.style.stem : item.style.stem * 0.35
        ctx.fillStyle = item.style.color
        ctx.fillRect(Math.round(item.x), layout.cueMidY + markerR * 0.5, 1, stemH)
        ctx.restore()

        if (item.full) {
          drawCueMarker(ctx, item.x, layout.cueMidY, item.style, markerR, false)
        } else {
          ctx.save()
          ctx.globalAlpha = 0.65
          ctx.fillStyle = item.style.color
          ctx.fillRect(Math.round(item.x), layout.cueMidY - 1.5, 1, 3)
          ctx.restore()
        }
      }
    }

    // Subtle crisp inset frame matching Second Shift's HUD lines.
    ctx.strokeStyle = 'rgba(130, 215, 232, 0.22)'
    ctx.lineWidth = 1
    ctx.strokeRect(0.5, 0.5, w - 1, h - 1)
  }

  function renderPlayhead(ctx, entry, seconds, w, h) {
    if (!Number.isFinite(seconds)) return
    const duration = entry.duration
    const t = clamp(seconds, 0, duration)
    const frac = duration > 0 ? t / duration : 0
    const rawX = frac * w
    const px = clamp(rawX, 1, Math.max(1, w - 1))
    const layout = computeLayout(w, h)

    // Subtle luminous played highlight + crisp red bottom progress rail.
    if (rawX > 0.5) {
      ctx.fillStyle = 'rgba(185, 248, 255, 0.055)'
      ctx.fillRect(0, layout.ribbonH, rawX, layout.beatTop - layout.ribbonH)

      const railH = Math.max(1.5, Math.min(2.5, layout.beatStripH * 0.22))
      ctx.fillStyle = '#ed1639'
      ctx.fillRect(0, h - railH, rawX, railH)
    }

    // Very light unplayed veil only once playback has advanced so t=0 stays vibrant.
    if (rawX > 2 && rawX < w - 1) {
      ctx.fillStyle = 'rgba(7, 12, 21, 0.16)'
      ctx.fillRect(rawX, layout.ribbonH, w - rawX, layout.beatTop - layout.ribbonH)
    }

    // Reactive pulse when crossing a beat.
    let beatPulse = 0
    let pulseDrop = false
    if (entry.beats.length > 0) {
      const idx = nearestIndex(entry.beats, t)
      if (idx >= 0) {
        const beat = entry.beats[idx]
        const dt = Math.abs(beat.time - t)
        if (dt < 0.095) {
          beatPulse = (1 - dt / 0.095) * (0.45 + 0.55 * clamp01(beat.energy))
          pulseDrop = beat.section === 'drop' || clamp01(beat.bass) > 0.68
        }
      }
    }

    // Highlight cue if playhead is right over one.
    if (entry.cues.length > 0) {
      const cIdx = nearestIndex(entry.cues, t)
      if (cIdx >= 0) {
        const cue = entry.cues[cIdx]
        if (Math.abs(cue.time - t) < 0.13) {
          const cx = clamp((cue.time / duration) * w, 3, w - 3)
          const densityScale = clamp(w / entry.cues.length / 12, 0.72, 1)
          const markerR = clamp(layout.cueLaneH * 0.285, 2, 3.8) * densityScale
          drawCueMarker(ctx, cx, layout.cueMidY, cueStyle(cue.type), markerR, true)
        }
      }
    }

    // Soft playhead glow wash.
    const glowW = 10 + beatPulse * 6
    const glow = ctx.createLinearGradient(px - glowW, 0, px + glowW, 0)
    glow.addColorStop(0, 'rgba(255, 255, 255, 0)')
    glow.addColorStop(
      0.5,
      pulseDrop
        ? `rgba(255, 42, 78, ${(0.22 + beatPulse * 0.24).toFixed(3)})`
        : `rgba(140, 246, 255, ${(0.18 + beatPulse * 0.22).toFixed(3)})`,
    )
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(px - glowW, 0, glowW * 2, h)

    // Centerline reactive beat diamond on the playhead.
    if (beatPulse > 0.05) {
      const r = 2.5 + beatPulse * 3.5
      ctx.save()
      ctx.translate(px, layout.midY)
      ctx.beginPath()
      ctx.moveTo(0, -r)
      ctx.lineTo(r * 0.8, 0)
      ctx.lineTo(0, r)
      ctx.lineTo(-r * 0.8, 0)
      ctx.closePath()
      ctx.fillStyle = pulseDrop
        ? `rgba(255, 50, 84, ${(0.45 + beatPulse * 0.5).toFixed(3)})`
        : `rgba(165, 250, 255, ${(0.4 + beatPulse * 0.5).toFixed(3)})`
      ctx.fill()
      ctx.restore()
    }

    // Crisp playhead vertical needle.
    const lineX = Math.round(px)
    ctx.fillStyle = 'rgba(16, 24, 39, 0.7)'
    ctx.fillRect(lineX - 1.5, 0, 3.5, h)
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(lineX - 0.5, 0, 1.5, h)

    // Sleek top inverted-chevron cap in Second Shift red (clamped within canvas bounds).
    const capW = clamp(h * 0.055, 3.2, 5)
    const capH = clamp(h * 0.08, 4.5, 6.5)
    ctx.beginPath()
    ctx.moveTo(Math.max(0, px - capW), 0)
    ctx.lineTo(Math.min(w, px + capW), 0)
    ctx.lineTo(px, capH)
    ctx.closePath()
    ctx.fillStyle = '#ed1639'
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(lineX - 0.5, 0, 1.5, capH * 0.55)
  }

  function resolveSize(canvas, entry) {
    if (entry.obsW > 0 && entry.obsH > 0) {
      return { w: entry.obsW, h: entry.obsH }
    }
    const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null
    if (rect && rect.width > 0 && rect.height > 0) {
      entry.obsW = Math.round(rect.width)
      entry.obsH = Math.round(rect.height)
      return { w: entry.obsW, h: entry.obsH }
    }
    if (canvas.clientWidth > 0 && canvas.clientHeight > 0) {
      entry.obsW = canvas.clientWidth
      entry.obsH = canvas.clientHeight
      return { w: entry.obsW, h: entry.obsH }
    }
    if (canvas.isConnected) return null
    if (!entry.detachedW) {
      entry.detachedW = Math.max(1, Math.round(canvas.width || 370))
      entry.detachedH = Math.max(1, Math.round(canvas.height || 75))
    }
    return { w: entry.detachedW, h: entry.detachedH }
  }

  function drawChart(canvas, chart, seconds) {
    if (!canvas || typeof canvas.getContext !== 'function') return
    let entry = cache.get(canvas)
    if (!entry) {
      const doc = canvas.ownerDocument || (typeof document !== 'undefined' ? document : null)
      entry = {
        offscreen: doc ? doc.createElement('canvas') : null,
        w: 0,
        h: 0,
        obsW: 0,
        obsH: 0,
        dpr: 0,
        chartRef: null,
        beatsRef: null,
        cuesRef: null,
        sig: '',
        duration: 1,
        beats: [],
        cues: [],
        detachedW: 0,
        detachedH: 0,
      }
      if (typeof ResizeObserver === 'function' && canvas.nodeType === 1) {
        const ro = new ResizeObserver((entries) => {
          const r = entries[0]?.contentRect
          if (r && r.width > 0 && r.height > 0) {
            entry.obsW = Math.round(r.width)
            entry.obsH = Math.round(r.height)
          } else {
            entry.obsW = 0
            entry.obsH = 0
          }
        })
        ro.observe(canvas)
      }
      cache.set(canvas, entry)
    }

    const size = resolveSize(canvas, entry)
    if (!size) return
    const { w, h } = size
    const dpr = clamp(
      typeof window !== 'undefined' && Number.isFinite(window.devicePixelRatio)
        ? window.devicePixelRatio
        : 1,
      1,
      3,
    )
    const pxW = Math.max(1, Math.round(w * dpr))
    const pxH = Math.max(1, Math.round(h * dpr))

    if (canvas.width !== pxW || canvas.height !== pxH) {
      canvas.width = pxW
      canvas.height = pxH
    }

    const sig = chartSignature(chart)
    const dirty =
      entry.w !== w ||
      entry.h !== h ||
      entry.dpr !== dpr ||
      entry.chartRef !== chart ||
      entry.beatsRef !== (chart && chart.beats) ||
      entry.cuesRef !== (chart && chart.cues) ||
      entry.sig !== sig

    if (dirty) {
      entry.w = w
      entry.h = h
      entry.dpr = dpr
      entry.chartRef = chart
      entry.beatsRef = chart ? chart.beats : null
      entry.cuesRef = chart ? chart.cues : null
      entry.sig = sig
      entry.beats = chart ? ensureSorted(chart.beats) : []
      entry.cues = chart ? ensureSorted(chart.cues) : []
      entry.duration = resolveDuration(chart, entry.beats, entry.cues)
      if (entry.offscreen) {
        const off = entry.offscreen
        if (off.width !== pxW || off.height !== pxH) {
          off.width = pxW
          off.height = pxH
        }
        const offCtx = off.getContext('2d')
        if (offCtx) {
          offCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
          offCtx.clearRect(0, 0, w, h)
          renderStaticToContext(offCtx, entry, w, h)
        }
      }
    }

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    if (entry.offscreen) {
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.clearRect(0, 0, pxW, pxH)
      ctx.drawImage(entry.offscreen, 0, 0)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    } else {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, w, h)
      renderStaticToContext(ctx, entry, w, h)
    }

    if (chart) {
      renderPlayhead(ctx, entry, seconds, w, h)
    }
  }

  return drawChart
})()
