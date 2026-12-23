const MODIFIER_STORAGE = 'second-shift.modifiers.v1'
const MODIFIER_DEFS = [
  {
    id: 'infiniteHealth',
    name: 'Infinite Health',
    badge: '∞ HP',
    category: 'Assist',
    desc: 'Never lose HP when hit. Practice fast routes or chill through any track.',
  },
  {
    id: 'instantReload',
    name: 'Instant Reload',
    badge: '0ms CD',
    category: 'Weapons',
    desc: 'Eliminates weapon recovery delays on Echo, Overdrive, and Sub Bass.',
  },
  {
    id: 'fullAuto',
    name: 'Full Auto',
    badge: 'AUTO',
    category: 'Weapons',
    desc: 'Hold left-click to fire continuously as soon as your weapon is ready.',
  },
  {
    id: 'alwaysPerfect',
    name: 'Always Perfect',
    badge: '×3 BEAT',
    category: 'Rhythm',
    desc: 'Every shot, slash, and dash registers as a PERFECT on-beat hit.',
  },
  {
    id: 'infiniteAir',
    name: 'Infinite Air',
    badge: '∞ AIR',
    category: 'Movement',
    desc: 'Removes the air-chain limit and aerial dash lockouts for nonstop flight.',
  },
  {
    id: 'swarmMode',
    name: 'Swarm Overdrive',
    badge: '2× WAVE',
    category: 'Chaos',
    desc: 'Doubles enemy spawn pressure and raises the arena cap for pure mayhem.',
  },
]

const modifiers = Object.fromEntries(MODIFIER_DEFS.map((m) => [m.id, false]))
try {
  const saved = JSON.parse(localStorage.getItem(MODIFIER_STORAGE))
  if (saved && typeof saved === 'object') {
    for (const def of MODIFIER_DEFS) {
      if (typeof saved[def.id] === 'boolean') modifiers[def.id] = saved[def.id]
    }
  }
} catch {}

function saveModifiers() {
  try {
    localStorage.setItem(MODIFIER_STORAGE, JSON.stringify(modifiers))
  } catch {}
}

function hasModifier(id) {
  return modifiers[id] === true
}

function activeModifiers() {
  return MODIFIER_DEFS.filter((def) => modifiers[def.id])
}

function setModifier(id, enabled) {
  if (!Object.hasOwn(modifiers, id)) return
  modifiers[id] = Boolean(enabled)
  saveModifiers()
  updateModifiersUI()
}

function resetModifiers() {
  for (const def of MODIFIER_DEFS) modifiers[def.id] = false
  saveModifiers()
  updateModifiersUI()
}

const modifierCards = new Map()

function updateModifiersUI() {
  const active = activeModifiers()
  const count = active.length
  const summaryEl = typeof $ === 'function' ? $('#modifiersSummary') : null
  const btnEl = typeof $ === 'function' ? $('#chooseModifiers') : null
  if (summaryEl) {
    summaryEl.textContent = count === 0 ? 'Standard' : count + (count === 1 ? ' active' : ' active')
  }
  if (btnEl) {
    btnEl.classList.toggle('has-mods', count > 0)
  }
  const statusEl = typeof $ === 'function' ? $('#modifiersStatus') : null
  if (statusEl) {
    statusEl.textContent =
      count === 0
        ? 'No custom modifiers active — base game rules'
        : count + (count === 1 ? ' modifier active: ' : ' modifiers active: ') + active.map((m) => m.name).join(', ')
  }
  const resetBtn = typeof $ === 'function' ? $('#resetModifiers') : null
  if (resetBtn) resetBtn.disabled = count === 0
  for (const def of MODIFIER_DEFS) {
    const card = modifierCards.get(def.id)
    if (!card) continue
    const on = modifiers[def.id]
    card.setAttribute('aria-pressed', String(on))
    card.classList.toggle('active', on)
    const pill = card.querySelector('.mod-pill')
    if (pill) pill.textContent = on ? 'ON' : 'OFF'
  }
}

;(function initModifiersMenu() {
  if (typeof document === 'undefined' || typeof $ !== 'function') return
  const picker = $('#modifiersPicker')
  const grid = $('#modifiersGrid')
  if (!picker || !grid) return
  for (const def of MODIFIER_DEFS) {
    const card = document.createElement('button')
    card.type = 'button'
    card.className = 'mod-card'
    card.dataset.mod = def.id
    card.setAttribute('aria-pressed', String(modifiers[def.id]))

    const top = document.createElement('div')
    top.className = 'mod-card-top'
    const cat = document.createElement('span')
    cat.className = 'mod-cat'
    cat.textContent = def.category + ' · ' + def.badge
    const pill = document.createElement('span')
    pill.className = 'mod-pill'
    pill.textContent = modifiers[def.id] ? 'ON' : 'OFF'
    top.append(cat, pill)

    const title = document.createElement('strong')
    title.textContent = def.name
    const desc = document.createElement('p')
    desc.textContent = def.desc

    card.append(top, title, desc)
    card.onclick = () => setModifier(def.id, !modifiers[def.id])
    grid.append(card)
    modifierCards.set(def.id, card)
  }

  const openBtn = $('#chooseModifiers')
  if (openBtn) {
    openBtn.onclick = () => {
      updateModifiersUI()
      picker.showModal()
      $('#closeModifiers')?.focus()
    }
  }
  const closeBtn = $('#closeModifiers')
  if (closeBtn) closeBtn.onclick = () => picker.close()
  const doneBtn = $('#modifiersDone')
  if (doneBtn) doneBtn.onclick = () => picker.close()
  const resetBtn = $('#resetModifiers')
  if (resetBtn) resetBtn.onclick = () => resetModifiers()
  updateModifiersUI()
})()
