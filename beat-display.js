// Horizontal scrolling beat timing lane for Second Shift.
// Exposes global drawBeats(ctx, chart, time, tier) called once per gameplay frame.
var drawBeats = (() => {
  const W = 840
  const H = 204
  const SLANT = 28
  const HEADER_H = 44
  const STRIKE_X = 184
  const PX_PER_SEC = 410
  const LANE_TOP = HEADER_H + 18
  const LANE_BOT = H - 20
  const LANE_Y = (LANE_TOP + LANE_BOT) * 0.5
  const PAST_SEC = (STRIKE_X - 10) / PX_PER_SEC
  const FUTURE_SEC = (W - STRIKE_X + 16) / PX_PER_SEC

  const gradCache = new WeakMap()

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v
  }

  function clamp01(v) {
    return Number.isFinite(v) ? clamp(v, 0, 1) : 0
  }

  function getGradients(ctx) {
    let g = gradCache.get(ctx)
    if (g) return g
    const bg = ctx.createLinearGradient(0, 0, 0, H)
    bg.addColorStop(0, 'rgba(15, 23, 38, 0.93)')
    bg.addColorStop(1, 'rgba(9, 14, 24, 0.96)')

    const bassFill = ctx.createLinearGradient(0, LANE_TOP + 24, 0, H - 4)
    bassFill.addColorStop(0, 'rgba(34, 229, 255, 0.24)')
    bassFill.addColorStop(1, 'rgba(0, 140, 170, 0.02)')

    const dropFill = ctx.createLinearGradient(0, LANE_TOP + 24, 0, H - 4)
    dropFill.addColorStop(0, 'rgba(237, 22, 57, 0.22)')
    dropFill.addColorStop(1, 'rgba(237, 22, 57, 0.02)')

    const rightFade = ctx.createLinearGradient(W - 86, 0, W - 4, 0)
    rightFade.addColorStop(0, 'rgba(11, 17, 29, 0)')
    rightFade.addColorStop(1, 'rgba(11, 17, 29, 0.94)')

    const leftFade = ctx.createLinearGradient(10, 0, 62, 0)
    leftFade.addColorStop(0, 'rgba(10, 15, 26, 0.88)')
    leftFade.addColorStop(1, 'rgba(10, 15, 26, 0)')

    g = { bg, bassFill, dropFill, rightFade, leftFade }
    gradCache.set(ctx, g)
    return g
  }

  function findBeatIndex(beats, t) {
    let lo = 0
    let hi = beats.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (beats[mid].time < t) lo = mid + 1
      else hi = mid
    }
    return lo
  }

  function localBpm(beats, time, fallbackInterval) {
    const n = beats.length
    if (n < 2) return 0
    let idx = findBeatIndex(beats, time)
    if (idx >= n - 1) idx = n - 2
    else if (idx > 0 && time - beats[idx - 1].time < beats[idx].time - time) idx--
    const start = Math.max(0, idx - 1)
    const end = Math.min(n - 2, start + 3)
    const ivs = []
    for (let i = start; i <= end; i++) {
      const d = beats[i + 1].time - beats[i].time
      if (d > 0.05 && d < 3) ivs.push(d)
    }
    if (!ivs.length) {
      return fallbackInterval > 0.05 ? Math.round(60 / fallbackInterval) : 0
    }
    ivs.sort((a, b) => a - b)
    const mid = ivs.length >> 1
    const iv = ivs.length & 1 ? ivs[mid] : (ivs[mid - 1] + ivs[mid]) * 0.5
    return Math.round(60 / iv)
  }

  function panelPath(ctx) {
    ctx.beginPath()
    ctx.moveTo(2, 2)
    ctx.lineTo(W - 2, 2)
    ctx.lineTo(W - 2 - SLANT, H - 2)
    ctx.lineTo(2, H - 2)
    ctx.closePath()
  }

  function drawRoundedBar(ctx, x, y, w, h, r) {
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, r)
  }

  return function drawBeats(ctx, chart, now, gradeTier, timing) {
    ctx.clearRect(0, 0, W, H)
    const { beats } = chart
    const { interval, delta, bassLevel, bassHit } = timing
    const isDrop = timing.current.section === 'drop'
    const { perfectSec, closeSec } = gradeWindows(interval)
    const perfectPx = perfectSec * PX_PER_SEC
    const closePx = closeSec * PX_PER_SEC

    const g = getGradients(ctx)

    ctx.save()

    // Clip to athletic slanted dark-ink panel
    panelPath(ctx)
    ctx.save()
    ctx.clip()

    ctx.fillStyle = g.bg
    ctx.fillRect(0, 0, W, H)

    // Subtle past-zone backing left of strike line
    ctx.fillStyle = 'rgba(4, 8, 15, 0.36)'
    ctx.fillRect(9, HEADER_H, STRIKE_X - 9, H - HEADER_H)

    // Left accent edge bar (reacts to tier + subtle bass)
    ctx.fillStyle =
      gradeTier === 2
        ? '#ed1639'
        : gradeTier === 1
          ? '#22e5ff'
          : 'rgba(34, 229, 255, ' + (0.28 + bassLevel * 0.45).toFixed(3) + ')'
    ctx.fillRect(2, 2, 7, H - 4)

    // Subtle scrolling bass/energy ribbon along lane floor
    ctx.beginPath()
    for (let x = 12; x < W; x += 10) {
      const t = now + (x - STRIKE_X) / PX_PER_SEC
      const bass = chart.bassEnvelope
        ? (chart.bassEnvelope.level[Math.round(t * 50)] ?? 0)
        : timelineAt(chart, t).bassLevel
      ctx.lineTo(x, H - 5 - bass * 58)
    }
    ctx.strokeStyle = isDrop ? '#ff486857' : '#50ecff57'
    ctx.lineWidth = 1.6
    ctx.stroke()
    ctx.lineTo(W, H)
    ctx.lineTo(12, H)
    ctx.closePath()
    ctx.fillStyle = isDrop ? g.dropFill : g.bassFill
    ctx.fill()

    // Header divider + subtle live energy rail
    ctx.fillStyle = 'rgba(158, 238, 255, 0.14)'
    ctx.fillRect(9, HEADER_H, W - 12, 1.5)
    if (bassLevel > 0.01) {
      const meterW = (W - 36) * bassLevel
      ctx.fillStyle =
        gradeTier === 2
          ? 'rgba(237, 22, 57, 0.72)'
          : isDrop
            ? 'rgba(237, 22, 57, 0.45)'
            : 'rgba(34, 229, 255, 0.42)'
      ctx.fillRect(9, HEADER_H - 1.5, meterW, 3)
    }

    // Lane rails & centerline
    ctx.fillStyle = 'rgba(148, 232, 248, 0.14)'
    ctx.fillRect(14, LANE_TOP, W - 36, 1.5)
    ctx.fillRect(14, LANE_BOT, W - 44, 1.5)
    ctx.fillStyle = 'rgba(148, 232, 248, 0.16)'
    ctx.fillRect(14, LANE_Y - 1, W - 40, 2)

    // Timing window zone around strike line
    const closeAlpha = gradeTier === 1 ? 0.2 : gradeTier === 2 ? 0.14 : 0.055
    ctx.fillStyle =
      gradeTier === 2
        ? 'rgba(237, 22, 57, ' + closeAlpha + ')'
        : 'rgba(34, 229, 255, ' + closeAlpha + ')'
    ctx.fillRect(STRIKE_X - closePx, LANE_TOP, closePx * 2, LANE_BOT - LANE_TOP)

    const perfAlpha = gradeTier === 2 ? 0.42 : gradeTier === 1 ? 0.22 : 0.075
    ctx.fillStyle =
      gradeTier === 2
        ? 'rgba(237, 22, 57, ' + perfAlpha + ')'
        : gradeTier === 1
          ? 'rgba(110, 248, 255, ' + perfAlpha + ')'
          : 'rgba(255, 255, 255, ' + perfAlpha + ')'
    ctx.fillRect(STRIKE_X - perfectPx, LANE_TOP, perfectPx * 2, LANE_BOT - LANE_TOP)

    // Window boundary micro-ticks on upper & lower rails
    ctx.fillStyle =
      gradeTier === 2
        ? 'rgba(255, 92, 118, 0.75)'
        : gradeTier === 1
          ? 'rgba(120, 248, 255, 0.72)'
          : 'rgba(180, 240, 250, 0.34)'
    for (const sign of [-1, 1]) {
      const cx = STRIKE_X + sign * closePx
      ctx.fillRect(cx - 1, LANE_TOP - 4, 2, 9)
      ctx.fillRect(cx - 1, LANE_BOT - 4, 2, 9)
    }

    // Scrolling beat markers from actual beat timestamps
    const first = findBeatIndex(beats, now - PAST_SEC - 0.04)
    for (let i = first; i < beats.length; i++) {
      const b = beats[i],
        dt = b.time - now
      if (dt > FUTURE_SEC) break
      const x = STRIKE_X + dt * PX_PER_SEC
      const strong = i % 4 === 0
      const active = gradeTier && Math.abs(dt) <= closeSec
      const w = (strong ? 15 : 11) + (active ? 4 : 0)
      const h = (strong ? 87 : 61) + b.bass * 17 + b.energy * 9
      const y = LANE_Y - h / 2
      ctx.globalAlpha = active ? 1 : clamp01(1 + dt / PAST_SEC)
      ctx.fillStyle =
        active && gradeTier === 2 ? '#ed1639' : dt < 0 ? '#339bb0' : strong ? '#4ef3ff' : '#1ad7f2'
      drawRoundedBar(ctx, x - w / 2, y, w, h, 3)
      ctx.fill()
      ctx.fillStyle = '#e6feff'
      ctx.fillRect(x - 2, y + 5, 4, h - 10)
      if (strong) {
        ctx.fillRect(x - w / 2 - 2, y - 5, w + 4, 3)
        ctx.fillRect(x - w / 2 - 2, y + h + 2, w + 4, 3)
      }
    }
    ctx.globalAlpha = 1

    // Soft side vignettes so scrolling markers enter/exit smoothly
    ctx.fillStyle = g.leftFade
    ctx.fillRect(9, HEADER_H + 2, 54, H - HEADER_H - 4)
    ctx.fillStyle = g.rightFade
    ctx.fillRect(W - 86, HEADER_H + 2, 86, H - HEADER_H - 4)

    // Strike line reactive bloom (layered translucent rects — zero shadowBlur cost)
    const impact = clamp01(1 - Math.abs(delta) / Math.max(0.02, closeSec))
    if (gradeTier === 2) {
      ctx.fillStyle = 'rgba(237, 22, 57, ' + (0.28 + impact * 0.22).toFixed(3) + ')'
      ctx.fillRect(STRIKE_X - 24, LANE_TOP - 8, 48, LANE_BOT - LANE_TOP + 16)
      ctx.fillStyle = 'rgba(255, 42, 77, ' + (0.45 + impact * 0.28).toFixed(3) + ')'
      ctx.fillRect(STRIKE_X - 9, LANE_TOP - 6, 18, LANE_BOT - LANE_TOP + 12)
    } else if (gradeTier === 1) {
      ctx.fillStyle = 'rgba(34, 229, 255, ' + (0.2 + impact * 0.18).toFixed(3) + ')'
      ctx.fillRect(STRIKE_X - 18, LANE_TOP - 6, 36, LANE_BOT - LANE_TOP + 12)
      ctx.fillStyle = 'rgba(130, 248, 255, 0.34)'
      ctx.fillRect(STRIKE_X - 7, LANE_TOP - 5, 14, LANE_BOT - LANE_TOP + 10)
    } else if (bassHit > 0.08) {
      ctx.fillStyle = 'rgba(140, 242, 255, ' + (bassHit * 0.22).toFixed(3) + ')'
      ctx.fillRect(STRIKE_X - 10, LANE_TOP - 2, 20, LANE_BOT - LANE_TOP + 4)
    }

    // Crisp pure white strike line
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(STRIKE_X - 2.25, LANE_TOP - 10, 4.5, LANE_BOT - LANE_TOP + 20)

    // Top & bottom inward strike chevrons
    const chevColor = gradeTier === 2 ? '#ed1639' : gradeTier === 1 ? '#3af0ff' : '#ffffff'
    ctx.fillStyle = chevColor
    ctx.beginPath()
    ctx.moveTo(STRIKE_X - 11, LANE_TOP - 12)
    ctx.lineTo(STRIKE_X + 11, LANE_TOP - 12)
    ctx.lineTo(STRIKE_X, LANE_TOP + 1)
    ctx.closePath()
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(STRIKE_X - 11, LANE_BOT + 12)
    ctx.lineTo(STRIKE_X + 11, LANE_BOT + 12)
    ctx.lineTo(STRIKE_X, LANE_BOT - 1)
    ctx.closePath()
    ctx.fill()

    // Reactive center diamond on active hit window
    if (gradeTier > 0) {
      const r = gradeTier === 2 ? 12 + impact * 5 : 9 + impact * 3
      ctx.beginPath()
      ctx.moveTo(STRIKE_X, LANE_Y - r)
      ctx.lineTo(STRIKE_X + r, LANE_Y)
      ctx.lineTo(STRIKE_X, LANE_Y + r)
      ctx.lineTo(STRIKE_X - r, LANE_Y)
      ctx.closePath()
      ctx.fillStyle = gradeTier === 2 ? '#ed1639' : '#22e5ff'
      ctx.fill()
      ctx.lineWidth = 2.2
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
    }

    // Header content: left status badge + right local BPM
    ctx.textBaseline = 'middle'
    const headerMidY = HEADER_H * 0.5 + 1

    // Left status indicator block + tier text
    ctx.save()
    ctx.translate(28, headerMidY)
    ctx.rotate(Math.PI * 0.25)
    ctx.fillStyle = gradeTier === 2 ? '#ed1639' : gradeTier === 1 ? '#22e5ff' : '#4ecbe0'
    ctx.fillRect(-5.5, -5.5, 11, 11)
    ctx.restore()

    ctx.textAlign = 'left'
    ctx.font = '31px fast, Arial, sans-serif'
    ctx.fillStyle = gradeTier === 2 ? '#ff4d6d' : gradeTier === 1 ? '#7af8ff' : '#d8f4fa'
    const statusText = gradeTier === 2 ? 'PERFECT' : gradeTier === 1 ? 'CLOSE' : 'BEAT'
    ctx.fillText(statusText, 46, headerMidY + 1)

    // Place attack cues in a separate row so offbeat slams aren't scored as beats.
    ctx.save()
    ctx.beginPath()
    ctx.rect(STRIKE_X, 0, W - STRIKE_X - 160, HEADER_H)
    ctx.clip()
    for (const n of actors) {
      if (n.fire === null) continue
      const x = STRIKE_X + (n.fire - now) * PX_PER_SEC
      ctx.fillStyle = n.type.color
      ctx.beginPath()
      ctx.moveTo(x - 13, 9)
      ctx.lineTo(x + 13, 9)
      ctx.lineTo(x, 36)
      ctx.fill()
    }
    ctx.restore()

    // Small strike alignment tick on header divider
    ctx.fillStyle = chevColor
    ctx.fillRect(STRIKE_X - 2, HEADER_H - 6, 4, 8)

    // Right local BPM readout
    const bpm = localBpm(beats, now, interval)
    const bpmText = bpm > 0 ? String(bpm) : '--'
    ctx.textAlign = 'right'
    ctx.font = '29px fast, Arial, sans-serif'
    ctx.fillStyle = 'rgba(158, 238, 255, 0.72)'
    ctx.fillText('BPM', W - 26, headerMidY + 2)

    ctx.font = '36px fast, Arial, sans-serif'
    ctx.fillStyle = '#ffffff'
    ctx.fillText(bpmText, W - 87, headerMidY + 2)

    ctx.restore() // end panel clip

    // Crisp outer athletic border
    panelPath(ctx)
    ctx.strokeStyle =
      gradeTier === 2
        ? 'rgba(237, 22, 57, 0.82)'
        : gradeTier === 1
          ? 'rgba(34, 229, 255, 0.62)'
          : 'rgba(158, 238, 255, 0.26)'
    ctx.lineWidth = 2
    ctx.stroke()

    ctx.restore()
  }
})()
