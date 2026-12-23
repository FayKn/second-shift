"""Run a timed ten-second lap on every course/track without enemy interference."""

from pathlib import Path

from playwright.sync_api import sync_playwright

# Render one hit from each weapon and compare the selected PCM and timing.
replay = """async () => {
  renderer.setAnimationLoop(null)
  music.pause()
  const peaks=[]
  for(let weapon=0;weapon<3;weapon++){
    ac = new OfflineAudioContext(1,14400,48000)
    const beat = tracks[index].chart.beats[8].time + tracks[index].offset
    const src = replayAttack(beat, weapon)
    if (src?.buffer !== beatBuffer) throw Error('Replay did not use active track')
    const pcm = (await ac.startRendering()).getChannelData(0)
    const peak = pcm.reduce((v,s)=>Math.max(v,Math.abs(s)),0)
    if (peak < .005 || peak > .13 || pcm.slice(9600).some(s=>s!==0))
      throw Error('Unexpected attack peak or tail '+peak)
    peaks.push(peak)
  }
  return peaks
}"""

devices = """() => {
  state = 'play'
  resize()
  const ray = new T.Raycaster()
  const panel = arsenal[0].mesh.children.find(o => o.material?.map?.isCanvasTexture).material.map
  showTempo(tracks[0].chart, 4)
  const first = panel.image.toDataURL()
  showTempo(tracks[1].chart, 4)
  if (panel.image.toDataURL() === first) throw Error('Phone tempo did not change')
  for (const [id, value] of [
    [0, () => receiver.position.y],
    [1, () => keysLeft.position.z + keysRight.position.z],
    [2, () => paper.scale.y]
  ]) {
    equip(id)
    const gun = arsenal[id]
    gun.fired = 1
    poseWeapon(1, true)
    const rest = value()
    poseWeapon(1.075, false)
    if (Math.abs(value() - rest) < 0.001) throw Error(gun.name + ' did not animate')
    poseWeapon(2, false)
    if (Math.abs(value() - rest) > 1e-6) throw Error(gun.name + ' did not recover')
    for (const aspect of [4/3, 16/9, 21/9]) {
      camera.aspect = aspect
      camera.updateProjectionMatrix()
      for (slideUntil of [0, 3]) {
        for (const t of [1, 1.08, 1.16, 1.25, 1.9]) {
          poseWeapon(t, false)
          camera.updateMatrixWorld(true)
          ray.setFromCamera({x:0, y:0}, camera)
          if (ray.intersectObject(gun.mesh).length) throw Error(gun.name + ' obscures the reticle')
        }
      }
    }
    gun.fired = -10
  }
  slideUntil = 0
  resize()
  equip(0)
}"""

flight = """() => {
  state = 'play'
  sound = () => {}
  let now = 0
  Object.defineProperty(music, 'currentTime', { get: () => now })
  $('#offset').value = 83
  const tap = code => {
    onkeydown({code, preventDefault() {}})
    onkeyup({code})
  }
  const results = []
  const step = 1 / 120, frames = 10 / step
  for (let id = 0; id < courses.length; id++) {
    setCourse(id)
    for (index = 0; index < tracks.length; index++) {
      const song = tracks[index]
      const route = arena.spec.name + ' / ' + song.name
      now = timingOffset() + song.chart.beats[8].time
      resetMotion()
      player.set(0, 0, 3)
      height = ground(player)
      yaw = pitch = 0
      look(0, 0)
      keys.clear()
      keys.add('KeyW')
      tap('ShiftLeft')
      tap('KeyE')
      tap('Space')
      let air = 0, glide = 0, chain = 0, distance = 0, lastBeat = -1
      for (let j = 0; j < frames; j++) {
        const old = player.clone()
        now += step
        const timing = playhead(now)
        if (j % 3 === 0) moveArena(timing.phase, timing, song.chart.visuals)
        const beat = Math.round(timing.phase)

        // Aim along a circle. Steer back towards the ring after hitting cover.
        const correction = clamp((player.length() - radius * 0.51) * 0.066, -0.8, 0.92)
        const turn = correction - Math.atan2(player.z, player.x) - yaw
        look(-clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.034, 0.034), 0)
        if (grounded) {
          if (now >= slideReady) tap('ShiftLeft')
          if (now >= dashReady) tap('KeyE')
          if (velocity.length() > airSlideStart || now < dashUntil) tap('Space')
        } else {
          if (canAirSlide(now)) tap('ShiftLeft')
          const clearance = height - ground(player)
          if (now < slideUntil && grade(now) === 2 && lastBeat !== beat && airChain < maxAirChain) {
            lastBeat = beat
            // Jump if the dash is cooling down and the slide will end before
            // the next beat. At 120 BPM the next link is half a second away.
            const expiring = now < dashReady && slideUntil < now + timing.interval
            tap(clearance < 1.15 || airDash || expiring ? 'Space' : 'KeyE')
          }
          if (airChain >= maxAirChain && clearance < 0.24 && vertical < 0) tap('Space')
        }
        movePlayer(step, now)
        if (!(player.length() <= radius - 0.3799 && height + 1e-4 >= ground(player)))
          throw Error('Out of bounds on ' + route + ' at ' + now)
        distance += old.distanceTo(player)
        chain = Math.max(chain, airChain)
        if (!grounded) air++
        if (!grounded && now < slideUntil) glide++
      }
      results.push({route, airborne: air / frames, sliding: glide / frames, chain, distance})
    }
  }
  return results
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 960, 'height': 540})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(Path('index.html').resolve().as_uri())
    page.wait_for_function('beatBuffer !== null && beatBuffer !== undefined')
    print('Weapon replay peaks', page.evaluate(replay))
    page.evaluate(devices)
    routes = page.evaluate(flight)
    assert len(routes) == 12
    for lap in routes:
        print(
            f"{lap['route']}  {lap['airborne']:.0%} airborne  {lap['sliding']:.0%} gliding  "
            f"{lap['chain']} links  {lap['distance']:.0f} m"
        )
        assert lap['airborne'] >= 0.85 and lap['sliding'] >= 0.60, lap
        assert lap['chain'] >= 4 and lap['distance'] > 250, lap
    assert not errors, errors
    browser.close()
