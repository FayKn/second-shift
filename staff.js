// The same Blender rigs run in the arena, crew picker and standalone audition.
const staff = (function (T, data) {
  const members = [
    {
      id: 'hotfix',
      name: 'Hotfix',
      role: 'Charger',
      tag: 'Dasher',
      color: '#ff6b22',
      r: 0.4,
      h: 2.01,
      speed: 5.9,
      quip: 'Pushed straight to production.',
      part: 'downbeat',
      move: 'Starts a triple dash on beat one.',
    },
    {
      id: 'merge',
      name: 'Merge Conflict',
      role: 'Charger',
      tag: 'Dasher',
      color: '#f9489a',
      r: 0.46,
      h: 2.05,
      speed: 5.2,
      quip: 'Both branches chose violence.',
      part: 'backbeat',
      move: 'Sidesteps, dashes on 2 and 4.',
    },
    {
      id: 'duck',
      name: 'Debug Duck',
      role: 'Drone',
      tag: 'Flyer',
      color: '#ffb915',
      r: 0.6,
      h: 1.04,
      speed: 6.1,
      quip: 'Have you tried ducking?',
      part: 'hat',
      move: 'Leads shots on offbeat hi-hats.',
    },
    {
      id: 'mail',
      name: 'Mailer Daemon',
      role: 'Drone',
      tag: 'Flyer',
      color: '#ff3959',
      r: 0.57,
      h: 0.87,
      speed: 4.7,
      quip: 'Reply all. Regret immediately.',
      part: 'hat',
      move: 'Fires twin bolts on bright hats.',
    },
    {
      id: 'stack',
      name: 'Stack Overflow',
      role: 'Heavy',
      tag: 'Slammer',
      color: '#34cfb3',
      r: 0.64,
      h: 2.28,
      speed: 1.9,
      quip: 'One more recursive call.',
      part: 'bass',
      move: 'Echoes a bass slam a beat later.',
    },
    {
      id: 'lock',
      name: 'Deadlock',
      role: 'Heavy',
      tag: 'Slammer',
      color: '#ec991d',
      r: 0.69,
      h: 2.21,
      speed: 1.64,
      quip: 'Still waiting on you.',
      part: 'bass',
      move: 'Slams on deep bass hits.',
    },
    {
      id: 'printer',
      name: 'Paper Jam',
      role: 'Shooter',
      tag: 'Shooter',
      color: '#16c2bb',
      r: 0.49,
      h: 1.72,
      speed: 2.1,
      quip: 'Out of magenta. Again.',
      part: 'snare',
      move: 'Fires a three-shot fan on snares.',
    },
    {
      id: 'pointer',
      name: 'Null Pointer',
      role: 'Shooter',
      tag: 'Shooter',
      color: '#5181ff',
      r: 0.37,
      h: 2.12,
      speed: 2.8,
      quip: 'An exception with perfect aim.',
      part: 'snare',
      move: 'Snipes on a snare accent.',
    },
    {
      id: 'scope',
      name: 'Scope Creep',
      role: 'Runner',
      tag: 'Runner',
      color: '#b465ee',
      r: 0.48,
      h: 1.69,
      speed: 4.1,
      quip: '“Just one tiny change.”',
      part: 'backbeat',
      move: 'Swipes left or right on 2 and 4.',
    },
    {
      id: 'coffee',
      name: 'Coffee Break',
      role: 'Runner',
      tag: 'Runner',
      color: '#a6c626',
      r: 0.39,
      h: 1.64,
      speed: 4.3,
      quip: 'Runs on Java.',
      part: 'kick',
      move: 'Pounces on kick drums.',
    },
  ]
  const byId = Object.fromEntries(members.map((m) => [m.id, m]))
  const templates = new Map(),
    jointCache = new WeakMap()
  // Group by lighting mode within each joint. Even the CRT keyboards and
  // printer controls cost at most two draws per moving part.
  const enamel = new T.MeshStandardMaterial({
    flatShading: true,
    vertexColors: true,
    roughness: 0.7,
  })
  const lights = new T.MeshBasicMaterial({ vertexColors: true, fog: false })
  const tint = new T.Color()
  function assemble(node) {
    const group = new T.Group()
    group.name = node.name
    group.applyMatrix4(new T.Matrix4().set(...node.matrix))
    const entries = Object.entries(node.parts)
    if (entries.length) {
      for (const lit of [false, true]) {
        let totalVerts = 0,
          totalIndices = 0
        for (const [key, [verts, triangles]] of entries) {
          if (data.palette[key][1] !== lit) continue
          totalVerts += verts.length
          totalIndices += triangles.length
        }
        if (!totalIndices) continue
        const positions = new Float32Array(totalVerts)
        const colors = new Uint8Array(totalVerts)
        const indices =
          totalVerts / 3 > 65535 ? new Uint32Array(totalIndices) : new Uint16Array(totalIndices)
        let vOff = 0,
          iOff = 0
        for (const [key, [verts, triangles]] of entries) {
          const [hex, emits] = data.palette[key]
          if (emits !== lit) continue
          const base = vOff / 3
          tint.set(hex)
          const r = Math.round(tint.r * 255)
          const g = Math.round(tint.g * 255)
          const b = Math.round(tint.b * 255)
          for (let i = 0; i < verts.length; i += 3) {
            positions[vOff] = verts[i]
            positions[vOff + 1] = verts[i + 1]
            positions[vOff + 2] = verts[i + 2]
            colors[vOff] = r
            colors[vOff + 1] = g
            colors[vOff + 2] = b
            vOff += 3
          }
          for (let i = 0; i < triangles.length; i++) indices[iOff++] = base + triangles[i]
        }
        const geometry = new T.BufferGeometry()
        geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
        geometry.setAttribute('color', new T.BufferAttribute(colors, 3, true))
        geometry.setIndex(new T.BufferAttribute(indices, 1))
        group.add(new T.Mesh(geometry, lit ? lights : enamel))
      }
    }
    for (const child of node.children) group.add(assemble(child))
    return group
  }
  function model(id) {
    if (!templates.has(id)) templates.set(id, assemble(data.models['HR_' + id]))
    return templates.get(id).clone()
  }
  function warm(ids) {
    for (const id of ids) if (!templates.has(id)) templates.set(id, assemble(data.models['HR_' + id]))
  }
  function rig(body) {
    if (!jointCache.has(body)) {
      const joints = {}
      body.traverse((p) => {
        if (!p.isGroup) return
        p.userData.rest = p.position.clone()
        joints[p.name] = p
      })
      jointCache.set(body, joints)
    }
    return jointCache.get(body)
  }
  function animate(
    body,
    id,
    timing,
    { stride = 0, wind = 0, recoil = 0, rush = false, flinch = 0 } = {},
  ) {
    const j = rig(body)
    const phase = Math.max(0, timing.phase)
    const step = Math.sin(Math.PI * phase)
    const angle = phase * Math.PI * 2
    const thump = (1 - (phase % 1)) ** 3
    const bass = timing.bassLevel || 0
    const kick = timing.bassHit || 0
    const pulse = 0.55 * thump + 0.65 * kick
    const c = j.chest
    c.position.y = c.userData.rest.y + 0.038 * pulse - 0.043 * Math.abs(stride) - 0.084 * wind
    c.rotation.set(0.065 + flinch + 0.12 * wind + (rush ? 0.47 : 0), stride * 0.16, 0.033 * step)
    if (j.head) j.head.rotation.set(-0.04 - 0.092 * pulse, -0.14 * stride, -0.049 * step)
    for (const s of [-1, 1]) {
      const leg = j['leg' + s],
        arm = j['arm' + s]
      if (leg) {
        leg.rotation.set(-0.06 + s * stride * 0.49, 0, s * (0.064 + (rush ? 0.21 : 0)))
        leg.position.y = leg.userData.rest.y + 0.084 * Math.max(0, -s * stride)
      }
      if (arm)
        arm.rotation.set(-0.18 - s * stride * 0.52 - 0.31 * wind, 0, s * (0.098 + pulse * 0.11))
    }
    switch (id) {
      case 'hotfix':
        j['arm-1'].rotation.x -= 0.46 + wind * 0.54
        j.arm1.rotation.x += rush ? 0.91 : -0.29 * pulse
        j.head.rotation.x += 0.12 * wind
        break
      case 'merge':
        for (const s of [-1, 1]) {
          const half = j['half' + s]
          half.position.x = s * (0.166 + 0.044 * thump + 0.085 * wind)
          half.rotation.z = -s * (0.035 + 0.082 * bass + 0.09 * wind)
          j['arm' + s].rotation.z = s * (0.26 + 0.54 * wind - 0.48 * recoil)
        }
        break
      case 'duck':
        c.rotation.x = 0.084 - 0.32 * recoil
        j.head.position.y = j.head.userData.rest.y + 0.09 * pulse
        for (const s of [-1, 1]) j['fan' + s].rotation.y = s * angle * 1.35
        break
      case 'mail':
        c.rotation.z = step * 0.14
        for (const s of [-1, 1]) {
          j['wing' + s].rotation.set(
            0,
            s * (0.68 * step - 0.4 * wind),
            s * (0.32 * Math.cos(angle * 0.5) + 0.46 * wind - 0.3 * recoil),
          )
        }
        j.tail.rotation.z = 0.55 * Math.sin(angle * 0.25)
        break
      case 'stack':
        for (let i = 0; i < 3; i++) {
          const monitor = j['crt' + i]
          monitor.position.y =
            monitor.userData.rest.y + i * (0.07 * pulse + 0.047 * bass - 0.045 * wind)
          monitor.rotation.y = i * 0.138 * step
          monitor.rotation.z = i * 0.053 * Math.cos(angle * 0.5)
        }
        for (const s of [-1, 1]) j['arm' + s].rotation.x = -0.24 - 2.37 * wind + 0.51 * recoil
        c.rotation.x += 0.55 * recoil
        break
      case 'lock':
        j.shackle.position.y = j.shackle.userData.rest.y + 0.11 * wind + 0.092 * pulse
        for (const s of [-1, 1]) {
          j['arm' + s].rotation.z = s * (0.086 + 0.23 * bass + 1.41 * wind)
          j['arm' + s].rotation.x = -0.074 + s * stride * 0.26 - 0.93 * wind
        }
        c.position.y -= 0.107 * recoil
        break
      case 'printer':
        j.lid.rotation.x = -0.05 - 0.23 * pulse - 0.51 * wind
        j.feed.scale.y = 0.61 + 0.34 * bass + 0.23 * thump + 0.38 * recoil
        j.feed.rotation.x = -0.42 * recoil
        c.rotation.x -= 0.31 * recoil
        break
      case 'pointer':
        j.head.rotation.z = -0.106 + step * 0.084
        j.arm1.rotation.x = -0.19 - wind * 0.16 - 0.54 * recoil
        j.arm1.rotation.y = -0.12
        c.rotation.x -= 0.2 * recoil
        break
      case 'scope':
        for (const s of [-1, 1]) {
          for (let k = 0; k < 3; k++) {
            const claw = j['claw' + s + '_' + k]
            const sweep = s * Math.sin(phase * Math.PI + k * Math.PI)
            claw.rotation.y = 0.35 * sweep
            claw.position.y = claw.userData.rest.y + 0.128 * Math.max(0, sweep)
          }
          const arm = j['arm' + s]
          arm.rotation.z = -s * (0.42 * thump + 0.21 * bass + 0.8 * wind) + step * 0.134
          const leading = s === (phase % 4 < 2 ? -1 : 1)
          arm.rotation.x -= wind * 0.55 + recoil * (leading ? 1.75 : 0.45)
          arm.rotation.y = s * (0.8 * wind - (leading ? 1.5 : 0.3) * recoil)
        }
        c.rotation.x += 0.42 * recoil
        break
      case 'coffee':
        c.rotation.x += pulse * 0.13 - 0.32 * wind + 0.35 * recoil
        c.position.y += 0.12 * recoil
        j.arm1.rotation.x -= 0.7 * wind + 1.6 * recoil
        for (let k = 0; k < 3; k++) {
          const steam = j['steam' + k]
          steam.scale.y = 0.6 + 0.34 * Math.sin(angle + k) + kick * 0.81
          steam.rotation.z = Math.sin(k + angle * 0.5) * 0.24
        }
        break
    }
  }
  return { members, byId, model, warm, animate }
})(THREE, staffModels)
