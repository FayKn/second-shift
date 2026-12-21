"""Playable ten-member roster and optional standalone HTML audition tests."""

from pathlib import Path

from playwright.sync_api import sync_playwright

crew = """() => {
  const check=(v,m)=>{if(!v)throw Error(m)}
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
    n.obj.position.set(0,0,m.role==='Heavy'?-1:-5)
    n.ready=0
    const t=b(10)
    advance(n,.01,t)
    if(m.role!=='Runner')check(n.fire!==null,'Failed to arm '+m.id)
    const attack=(n.fire??song.beats[12].time)+timingOffset()
    const chest=n.body.getObjectByName('chest')
    const y=chest.position.y
    advance(n,0,attack+.001)
    check(Math.abs(y-chest.position.y)>.00001 || m.role==='Runner','Silent rig '+m.id)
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


def check_cards(page):
    assert page.locator('.hr-card').count() == 10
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
    page.click('#chooseCrew')
    check_cards(page)
    page.check('#keepPair')
    page.click('#hire')
    page.reload()
    assert page.inner_text('#crewName').lower() == '3 recruits + 2'
    page.click('#chooseCrew')
    page.click('.hr-reset')
    page.keyboard.press('Escape')
    assert page.evaluate('hires.length===3&&keepPair')
    print(page.evaluate(crew))
    page.click('#chooseCrew')
    page.click('.hr-reset')
    page.click('#hire')
    page.reload()
    assert page.evaluate('!hires.length && castCue({type:"Heavy"}).role==="Heavy"')
    print('Selection, drag, persistence, cancel and reset passed')
    path = Path('night-crew.html')
    if path.exists():
        page.set_viewport_size({'width': 360, 'height': 800})
        page.goto(path.resolve().as_uri())
        assert page.evaluate('document.body.scrollWidth <= innerWidth')
        page.set_viewport_size({'width': 728, 'height': 800})
        check_cards(page)
        page.click('#listen')
        page.wait_for_function('!audio.paused && audio.currentTime>0 && audio.readyState>=2')
        page.locator('#tempo').fill('140')
        assert page.evaluate('Math.abs(audio.playbackRate-.7)<.001')
        page.click('#motion')
        assert page.evaluate('frozen && audio.paused')
        page.click('#motion')
        page.wait_for_function('!audio.paused')
        page.click('#listen')
        assert page.evaluate('!audible && audio.paused')
        print('Standalone crew picker and audio playback passed')
    assert not errors, errors
    browser.close()
