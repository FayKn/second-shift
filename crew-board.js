// One transparent WebGL canvas and ten scissored views, each mapped to its
// own focusable card. Drag a portrait to turn it without changing the picks.
const defaultCrew = ['hotfix', 'duck', 'lock', 'printer', 'scope', 'coffee']

function makeCrewBoard(parent, initial = defaultCrew, changed = () => {}) {
  const T = THREE
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 24)
  camera.position.set(0, 1.15, 8)
  camera.lookAt(0, 0, 0)
  const key = new T.DirectionalLight(0xfffaf0, 2.1)
  key.position.set(-4, 7, 5)
  const rim = new T.DirectionalLight(0xaccdff, 1.7)
  rim.position.set(4, 4, -3)
  scene.add(key, rim, new T.HemisphereLight(0xfafaff, 0x939ec6, 1.85))
  parent.innerHTML = `
    <div class="hr-toolbar">
      <label class="hr-picks">Picks <input type="text" aria-label="Crew numbers" placeholder="Choose below" maxlength="40" spellcheck="false"></label>
      <div class="hr-actions">
        <button type="button" class="hr-default">Default six</button>
        <button type="button" class="hr-all">All ten</button>
        <button type="button" class="hr-reset">Clear</button>
      </div>
    </div>
    <div class="hr-grid"></div>`
  const field = parent.querySelector('input')
  const grid = parent.querySelector('.hr-grid')
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true, stencil: false })
  const canvas = renderer.domElement
  canvas.className = 'hr-stage'
  canvas.setAttribute('aria-hidden', 'true')
  grid.append(canvas)
  renderer.autoClear = false
  const cards = staff.members.map((member, i) => {
    const card = document.createElement('button')
    card.type = 'button'
    card.className = 'hr-card'
    card.style.setProperty('--swatch', member.color)
    card.dataset.id = member.id
    card.innerHTML = `<span class="hr-shot">
       <span class="hr-num">${String(i + 1).padStart(2, '0')}</span>
       <span class="hr-check" aria-hidden="true"></span>
      </span>
      <span class="hr-copy">
       <span class="hr-tag">${member.tag}</span>
       <strong>${member.name}</strong>
       <span class="hr-move">${member.move}</span>
       <span class="hr-quip">${member.quip}</span>
      </span>`
    grid.append(card)
    const shot = card.querySelector('.hr-shot')
    const body = staff.model(member.id)
    const stand = new T.Group()
    stand.add(body)
    stand.visible = false
    scene.add(stand)
    const bounds = new T.Box3().setFromObject(body)
    const size = bounds.getSize(new T.Vector3())
    const center = bounds.getCenter(new T.Vector3())
    const item = {
      member,
      card,
      shot,
      body,
      stand,
      size,
      center,
      spin: i % 2 ? -0.31 : 0.31,
      view: null,
    }
    let start,
      angle,
      dragged = false
    shot.onpointerdown = (e) => {
      if (e.button !== 0) return
      start = e.clientX
      angle = item.spin
      dragged = false
      shot.setPointerCapture(e.pointerId)
    }
    shot.onpointermove = (e) => {
      if (!shot.hasPointerCapture(e.pointerId)) return
      if (Math.abs(e.clientX - start) > 4) dragged = true
      if (dragged) item.spin = angle + (e.clientX - start) * 0.024
    }
    shot.onpointercancel = () => {
      dragged = false
    }
    card.onclick = (e) => {
      if (dragged && e.detail) {
        dragged = false
        return
      }
      const ids = get()
      set(ids.includes(member.id) ? ids.filter((id) => id !== member.id) : ids.concat(member.id))
    }
    return item
  })
  function get() {
    return cards
      .filter(({ card }) => card.getAttribute('aria-pressed') === 'true')
      .map(({ member }) => member.id)
  }
  function set(ids, typing = false, source = '') {
    cards.forEach(({ card, member }) =>
      card.setAttribute('aria-pressed', String(ids.includes(member.id))),
    )
    if (!typing)
      field.value = cards
        .flatMap(({ member }, i) =>
          ids.includes(member.id) ? [String(i + 1).padStart(2, '0')] : [],
        )
        .join(' ')
    changed(get(), source)
  }
  parent.querySelector('.hr-default').onclick = () => set(defaultCrew, false, 'default')
  parent.querySelector('.hr-all').onclick = () => set(staff.members.map((m) => m.id))
  parent.querySelector('.hr-reset').onclick = () => set([])
  field.onfocus = () => field.select()
  field.oninput = () => {
    const numbers = (field.value.match(/\d+/g) || []).map(Number)
    set(
      staff.members.filter((_, i) => numbers.includes(i + 1)).map((m) => m.id),
      true,
    )
  }
  field.onblur = () => set(get())
  set(initial)
  let reflow = true
  const layout = new ResizeObserver(() => {
    reflow = true
  })
  layout.observe(grid)
  function measure() {
    const box = grid.getBoundingClientRect()
    if (!box.width || !box.height) return
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.7, 3000 / box.height))
    renderer.setSize(Math.round(box.width), Math.round(box.height), false)
    for (const item of cards) {
      const r = item.shot.getBoundingClientRect()
      const aspect = r.width / r.height
      const { x, y, z } = item.size
      const span = Math.max(
        y + (item.member.id === 'stack' ? 0.69 : 0.46),
        (Math.max(x, z) + 0.36) / aspect,
      )
      camera.left = -(camera.right = (span * aspect) / 2)
      camera.bottom = -(camera.top = span / 2)
      camera.updateProjectionMatrix()
      item.view = {
        x: r.left - box.left,
        y: box.bottom - r.bottom,
        w: r.width,
        h: r.height,
        span,
        aspect,
        proj: camera.projectionMatrix.clone(),
      }
      item.lastHit = ''
    }
    reflow = false
  }
  // Audition a phrase around the playhead. Rebuild only when the bar or
  // song changes. A seek or loop must give the same pose as playing through.
  let score, phrase, drums
  function audition(chart, bar) {
    for (const item of cards) {
      const { member } = item
      const cues = []
      for (let b = Math.max(0, bar - 4); b <= bar + 4; b += 4) {
        const hotfix = member.id === 'hotfix'
        if (hotfix && b % 12) continue
        const later = member.role === 'Heavy'
        const when = attackTime(chart, member.part, b + (later ? 2 : 0))
        if (when === null) continue
        cues.push(when)
        if (hotfix) {
          const gap = timelineAt(chart, when).interval > 0.48 ? 2 : 3
          for (const step of [gap, 2 * gap]) {
            const follow = attackTime(chart, 'pulse', b + step)
            if (follow !== null) cues.push(follow)
          }
        } else if (member.id === 'scope') {
          const other = attackTime(chart, 'backbeat', b + 2)
          if (other !== null && other !== when) cues.push(other)
        } else if (member.id === 'stack') {
          const echo = chart.beats.find((beat) => beat.time >= when + 0.19)
          if (echo) cues.push(echo.time)
        }
      }
      item.cues = cues
    }
  }
  function draw(chart, time) {
    if (reflow) measure()
    if (reflow) return
    const timing = timelineAt(chart, time)
    const phase = Math.max(0, timing.phase)
    const bar = Math.floor(phase / 4) * 4
    if (chart !== score || bar !== phrase || drums !== chart.percussion) {
      score = chart
      phrase = bar
      drums = chart.percussion
      audition(chart, bar)
    }
    const beat = (1 - (phase % 1)) ** 3
    grid.style.setProperty('--thump', beat.toFixed(2))
    renderer.setScissorTest(false)
    renderer.clear()
    renderer.setScissorTest(true)
    for (const item of cards) {
      const { member, body, stand, center, view } = item
      const { x, y, w, h, span, aspect } = view
      renderer.setScissor(x, y, w, h)
      renderer.setViewport(x, y, w, h)
      const flying = member.role === 'Drone'
      let wind = 0,
        recoil = 0
      for (const at of item.cues) {
        const delta = time - at
        if (delta < 0) wind = Math.max(wind, 1 + delta / 0.65)
        else recoil = Math.max(recoil, 1 - delta / 0.21)
      }
      const rushing = member.role === 'Charger' && recoil > 0
      const hitStr = recoil.toFixed(2)
      if (hitStr !== item.lastHit) {
        item.lastHit = hitStr
        item.card.style.setProperty('--hit', hitStr)
      }
      const stride = flying ? 0 : Math.cos(phase * Math.PI) * 0.52
      staff.animate(body, member.id, timing, { stride, wind, recoil, rush: rushing })
      stand.visible = true
      stand.position.y =
        -center.y + (flying ? 0.075 * Math.sin((phase * Math.PI) / 2) : 0.026 * beat)
      stand.rotation.y = item.spin + 0.125 * Math.sin((phase * Math.PI) / 8)
      camera.projectionMatrix.copy(view.proj)
      renderer.render(scene, camera)
      stand.visible = false
    }
    renderer.setScissorTest(false)
  }
  return {
    draw,
    get,
    set,
    resize: () => {
      reflow = true
    },
  }
}
