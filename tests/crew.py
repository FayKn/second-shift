"""Playable ten-member roster and optional standalone HTML audition tests."""

from pathlib import Path

from playwright.sync_api import sync_playwright

crew = """() => {
  const check=(v,m)=>{if(!v)throw Error(m)}
  if (!tracks.length) {
    for (const [name, bpm] of [['Test 200', 200], ['Test 230', 230], ['Test 270', 270]]) {
      const step = 60 / bpm, count = 160, duration = Number((count * step).toFixed(4))
      const beats = Array.from({length: count}, (_, i) => ({
        time: Number((i * step).toFixed(4)), energy: .85, bass: i % 2 === 0 ? .9 : .35,
        treble: .7, density: .7, onset: .85, section: 'drop'
      }))
      const envLen = Math.ceil(duration * 50), hit = Array(envLen).fill(0), level = Array(envLen).fill(.25)
      const kick = [], snare = [], hat = [], cues = []
      const roles = ['Runner', 'Charger', 'Shooter', 'Drone', 'Heavy']
      for (let i = 0; i < count; i++) {
        const t = beats[i].time
        if (i % 2 === 0) { kick.push([t, 1]); const idx = Math.min(envLen - 1, Math.round(t * 50)); hit[idx] = .9; level[idx] = .9 }
        else snare.push([t, .95])
        const ht = Number((t + step * .5).toFixed(4))
        if (ht < duration) hat.push([ht, .8])
        if (i >= 4 && i % 2 === 0) cues.push({time: t, type: roles[(i / 2) % 5], bearing: 0, depth: 1})
      }
      tracks.push({ name, bpm: String(bpm), offset: 0, duration, chart: {
        version: 1, duration, beats, cues, percussion: {kick, snare, hat}, bassEnvelope: {hit, level},
        visuals: {accent: '#ed1639', lift: 1, pulse: 1}
      }})
    }
    index = 0
  }
  const song=tracks[0].chart, b=i=>song.beats[i].time+timingOffset()
  look(0,0)
  player.set(0,0,3)
  camera.position.set(0,1.57,3)
  // The actual schedule, including author-forced roles, rotates through picks.
  check(castCue({force:true,type:'Heavy'}).role==='Heavy','Force flag')
  let picks=Array.from({length:5},()=>castCue({type:'Drone'}))
  check(new Set(picks.map(m=>m.id||m.role)).size===5,'Five distinct picks')
  check(picks.some(m=>!m.id&&m.role==='Drone')&&picks.some(m=>!m.id&&m.role==='Charger'),'Classics')
  hires=staff.members
  keepPair=false
  castDeck=[]
  index=0
  nextCue=nextSpawn=waveIndex=0
  level=levels[2]
  schedule(40)
  check(new Set(actors.map(n=>n.id)).size===10,'All recruits get a turn')
  clearActors()
  height=3.5
  for(const [i,m] of staff.members.entries()) {
    const n=spawn([0,0,0],0,i,m.role,m.id)
    check(n.body.name==='HR_'+m.id,'Wrong mesh '+m.id)
    n.obj.position.set(0,0,m.role==='Runner'?1:m.role==='Heavy'?-1:-5)
    n.ready=0
    const t=b(10)
    advance(n,.01,t)
    check(n.fire!==null,'Failed to arm '+m.id)
    const attack=n.fire+timingOffset()
    const chest=n.body.getObjectByName('chest')
    const y=chest.position.y
    advance(n,0,attack+.001)
    check(n.released>=attack && n.released<attack+.002,'Release '+m.id)
    check(Math.abs(y-chest.position.y)>.00001 || n.swipe?.visible,'Silent rig '+m.id)
    const shotCount={duck:1,mail:2,printer:3,pointer:1,stack:1,lock:1}
    check(hazards.length===(shotCount[m.id]||0),'Shot count '+m.id)
    if(m.id==='stack'){
      check(n.echo && n.fire!==null,'Echo windup')
      advance(n,.01,n.fire+timingOffset()+.001)
      check(hazards.length===2 && !n.echo && n.fire===null,'Exactly two slams')
    }
    if(m.id==='lock')check(hazards[0].range>12 && hazards[0].speed<7,'Deadlock wave')
    if(m.id==='pointer')check(hazards[0].dir.length()>17,'Pointer shot')
    if(m.role==='Charger')check(n.rush>attack,'Charge')
    const transforms=[]
    for(const kick of [0,1]){
      staff.animate(n.body,m.id,{phase:1.6,bassLevel:kick,bassHit:kick})
      n.body.updateMatrixWorld(true)
      const joints=[]
      n.body.traverse(o=>{if(o.isGroup)joints.push(...o.matrixWorld.elements)})
      check(joints.every(Number.isFinite),'Broken rig '+m.id)
      transforms.push(joints)
    }
    check(transforms[0].some((x,i)=>Math.abs(x-transforms[1][i])>.002),'No bass response '+m.id)
    clearActors()
  }
  return 'All ten rigs move on bass and execute their attack patterns'
}"""


combat = """() => {
  const check=(v,m)=>{if(!v)throw Error(m)}
  const song=tracks[0].chart
  const at=i=>song.beats[i].time+timingOffset()
  const originalSound=sound
  sound=()=>{}
  level=levels[2]
  index=0
  look(0,0)
  function setup(id) {
    clearActors()
    resetMotion()
    health=level.hp
    player.set(0,0,3)
    const m=staff.byId[id]
    const n=spawn([0,0,0],0,0,m.role,id)
    n.obj.position.set(0,0,2.1)
    n.ready=0
    return n
  }
  for(const id of defaultCrew) {
    const n=setup(id)
    advance(n,0,at(32))
    const fire=n.fire
    check(n.charge.visible && fire!==null && health===level.hp,id+' contact before release')
    const phase=timelineAt(song,fire).phase
    if(id==='hotfix')check(phase===36,'first dash must start the bar')
    if(id==='scope')check(phase===33,'expected an odd backbeat')
    if(id==='duck')check(Math.abs(phase%1-.5)<.001,'offbeat hi-hat')
    if(id==='lock')check(song.bassEnvelope.hit[Math.round(fire*50)]>=.12,'missing slam peak')
    if(id==='printer'||id==='coffee')check(song.percussion[n.type.part].some(([t])=>t===fire),id+' wrong instrument')
    // Changing calibration mid-windup must move the cue and the hit together.
    $('#offset').value=105
    const release=fire+timingOffset()
    advance(n,0,release-.005)
    check(!hazards.length && n.fire===fire && health===level.hp,id+' early hit')
    if(n.swipe)check(n.swipe.visible,'missing melee warning')
    advance(n,0,release+.001)
    check(n.fire===null && n.released===release+.001,id+' did not release')
    const direct=['scope','coffee','hotfix'].includes(id)
    check(health===level.hp-Number(direct),id+' wrong direct damage')
    const shots={duck:1,printer:3,lock:1}
    check(hazards.length===(shots[id]||0),id+' bad projectile count')
    $('#offset').value=0
  }
  for(const id of ['scope','coffee']) {
    for(const escape of ['jump','step','turn','dash']) {
      const n=setup(id)
      advance(n,0,at(32))
      const release=n.fire+timingOffset()
      advance(n,.01,release-.1)
      if(escape==='jump')height=2
      if(escape==='step')player.x=3
      if(escape==='turn')player.z=1.6
      if(escape==='dash')invulnerable=release+.1
      advance(n,.01,release+.001)
      check(n.released>=release && n.swipe.visible && health===level.hp,id+' failed '+escape)
    }
  }
  // With the player above the lane, Hotfix should re-lock for a full triple.
  const hotfix=setup('hotfix')
  height=5
  hotfix.obj.position.z=-5
  const launches=[]
  for(let i=0;i<720&&launches.length<4;i++){
    const t=at(32)+i/120, prev=hotfix.released
    advance(hotfix,1/120,t)
    if(prev!==hotfix.released){
      const timing=playhead(t)
      check(Math.abs(timing.delta)<.009,'dash drift')
      launches.push(Math.round(timing.phase))
    }
  }
  check(launches.length===4 && launches[0]%4===0 && launches[3]%4===0 && launches[3]-launches[2]>launches[2]-launches[1],'dash sequence '+launches)
  // The warning must leave enough time to close in before the first swing.
  for (const [i,track] of tracks.slice(0,3).entries()) {
    index=i
    for (level of levels) for (const id of ['scope','coffee',null]) {
      clearActors()
      resetMotion()
      health=level.hp
      const start=track.chart.beats[36].time+timingOffset()
      const n=spawn([0,0,0],start,0,'Runner',id)
      n.obj.position.set(0,0,-6)
      for (let frame=0;frame<540 && n.released<0;frame++) {
        advance(n,1/90,start+frame/90)
        if(n.released<0)check(health===level.hp,'early runner damage')
      }
      check(health===level.hp-1,'first swipe missed '+[track.name, level.name, id, n.obj.position.distanceTo(player)])
    }
  }
  index=0
  level=levels[0]
  // During a long warning, a heavy still faces its target and a charger
  // sidesteps only in the final wind-up, never on top of its pursuit.
  for (const id of ['lock','merge']) {
    const n=setup(id)
    n.obj.position.z=-1
    const t=at(33)+.02
    advance(n,0,t)
    const release=n.fire+timingOffset()
    check(release-t>1.1,'long wind-up needed for '+id)
    player.z=-3
    advance(n,.01,t+.01)
    check(Math.cos(n.obj.rotation.y)<-.99 && n.obj.position.z<-1,'facing away from target '+id)
    check(Math.abs(n.obj.position.x)<.001,'sidestepped while pursuing '+id)
    if(id==='merge'){
      const z=n.obj.position.z
      advance(n,.01,release-.8)
      check(Math.abs(n.obj.position.x)>.04 && n.obj.position.z===z,'missing final sidestep')
    }
  }
  level=levels[2]
  // Swipe marks sit just above the terrain throughout the bank's lift.
  const runner=setup('scope')
  runner.obj.position.set(20.5,0,0)
  player.set(22,0,.7)
  advance(runner,0,at(32))
  const mark=runner.swipe, verts=mark.geometry.attributes.position
  check(mark.visible,'arc missing on slope')
  for (const phase of [2,6]){
    moveArena(phase)
    advance(runner,0,at(32)+.01)
    runner.obj.updateMatrixWorld(true)
    for(let i=0;i<verts.count;i++){
      const v=mark.localToWorld(new V().fromBufferAttribute(verts,i))
      check(Math.abs(v.y-ground(v)-.17)<.0001,'arc crossed the bank')
    }
  }
  let disposed=0
  mark.geometry.addEventListener('dispose',()=>disposed++)
  clearActors()
  check(disposed===1,'swipe geometry leaked')
  player.set(0,0,3)
  resetMotion()
  sound=originalSound
  return 'Six calibrated attacks, melee approaches, moving banks, dodging and Hotfix beats '+launches
}"""


def check_cards(page):
    assert page.locator('.hr-card').count() == 10
    assert page.input_value('.hr-picks input') == '01 03 06 07 09 10'
    page.click('.hr-all')
    assert page.locator('.hr-card[aria-pressed=true]').count() == 10
    page.click('.hr-reset')
    shot = page.locator('.hr-shot').first.bounding_box()
    x, y = shot['x'] + 30, shot['y'] + 40
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 70, y, steps=4)
    page.mouse.up()
    assert page.locator('.hr-card[aria-pressed=true]').count() == 0
    page.click('[data-id="duck"] .hr-shot')
    assert page.input_value('.hr-picks input') == '03'
    page.fill('.hr-picks input', '1 03 10, 10, 91')
    page.locator('.hr-picks input').blur()
    assert page.input_value('.hr-picks input') == '01 03 10'


with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1200, 'height': 720})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(Path('index.html').resolve().as_uri())
    assert page.evaluate('hires.length === 6 && !keepPair')
    page.evaluate("""localStorage.setItem('second-shift.crew.v1','{"members":["mail"],"keepPair":true}')""")
    page.reload()
    assert page.evaluate('hires.map(m=>m.id).join()') == 'hotfix,duck,lock,printer,scope,coffee'
    page.click('#chooseModifiers')
    page.click('#chooseCrew')
    check_cards(page)
    page.check('#keepPair')
    page.click('#hire')
    page.reload()
    page.click('#chooseModifiers')
    assert page.inner_text('#crewName').lower() == '3 recruits + 2'
    page.click('#chooseCrew')
    page.click('.hr-default')
    assert page.input_value('.hr-picks input') == '01 03 06 07 09 10'
    assert not page.is_checked('#keepPair')
    page.keyboard.press('Escape')
    page.click('#closeModifiers')
    assert page.evaluate('hires.length===3&&keepPair')
    print(page.evaluate(crew))
    print(page.evaluate(combat))
    page.click('#chooseModifiers')
    page.click('#chooseCrew')
    page.click('.hr-reset')
    page.click('#hire')
    page.reload()
    assert page.evaluate('!hires.length && castCue({type:"Heavy"}).role==="Heavy"')
    page.click('#chooseModifiers')
    page.click('#chooseCrew')
    page.click('.hr-default')
    page.click('#hire')
    page.click('#closeModifiers')
    page.reload()
    assert page.evaluate('hires.length === 6 && !keepPair')
    print('Selection, drag, persistence, cancel and reset passed')
    path = Path('night-crew.html')
    if path.exists():
        page.set_viewport_size({'width': 360, 'height': 800})
        page.goto(path.resolve().as_uri())
        assert page.evaluate('document.body.scrollWidth <= innerWidth')
        page.set_viewport_size({'width': 728, 'height': 800})
        check_cards(page)
        assert page.evaluate("""() => {
          const c={
            duration:9,
            beats:chart.beats.slice(0,12).map((b,i)=>({...b,time:i*.75,energy:.9})),
            percussion:{kick:[[3,1]],snare:[[1.5,1]],hat:[[2.625,1]]},
            bassEnvelope:{hit:Array(450).fill(0),level:Array(450).fill(0)}
          }
          c.bassEnvelope.hit[150]=.9
          for(const [t,ids] of [[.75,['scope']],[1.5,['printer','pointer']],[2.25,['scope']],
                                [2.625,['duck','mail']],[3,['stack','lock','coffee']]]){
            board.draw(c,t)
            for(const id of ids) {
              const card=document.querySelector('[data-id="'+id+'"]')
              if(+card.style.getPropertyValue('--hit')!==1)return false
            }
          }
          return true
        }""")
        page.locator('#tempo').fill('140')
        assert page.evaluate('Math.abs(speed-.7)<.001')
        page.click('#motion')
        assert page.evaluate('frozen')
        page.click('#motion')
        assert page.evaluate('!frozen')
        print('Standalone crew picker passed')
    assert not errors, errors
    browser.close()
