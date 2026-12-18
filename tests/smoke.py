"""Run from the repo root with Playwright and its Chromium browser installed."""
from pathlib import Path
from playwright.sync_api import sync_playwright

checks = """() => {
 music.pause()
 const check=(v,msg)=>{if(!v)throw Error(msg)}
 const cue=beat*8+.025
 check(grade(cue)===2&&grade(cue+.22*beat)===1&&grade(cue+.48*beat)===0,'timing tiers')
 check(health===level.hp,'difficulty health')
 check(Math.abs(music.duration-tracks[index].beats*beat)<.15,'audio length')
 music.currentTime=cue
 update(cue)
 check(actors.length===1,'first spawn')
 shoot()
 check(kills===1&&points>545&&beatHits===1,'perfect shot + speed')
 const tank=spawn([0,0,0],cue,0,'Heavy')
 music.currentTime=cue+beat*1.22
 shoot()
 check(tank.hp===4,'near hit')
 music.currentTime=cue+beat*2.5
 shoot()
 check(tank.hp===3,'off beat')
 music.currentTime=cue+beat*4
 shoot()
 check(kills===2,'perfect finish')
 const bot=spawn([0,0,0],cue,0,'Drone')
 advance(bot,0,cue)
 music.currentTime=cue+beat*6
 shoot()
 check(bot.hp===2,'empty space below drone')
 look(0,-Math.atan2(bot.body.position.y-camera.position.y,9))
 music.currentTime=cue+beat*7
 shoot()
 check(kills===3,'elevated hit')
 look(0,pitch)
 const shooter=spawn([0,0,0],cue,0,'Shooter')
 const at=music.currentTime
 const before=health
 launch(shooter,at)
 for(let i=0;i<180;i++)updateHazards(.01,at+i*.01)
 check(health===before-1,'bolt')
 invulnerable=0
 launch(shooter,at)
 slide();movePlayer(.01,at)
 check(camera.position.y<1,'slide')
 for(let i=0;i<180;i++)updateHazards(.01,at+i*.01)
 check(health===before-1,'duck')
 clearActors()
 const boss=spawn([0,0,0],at,0,'Heavy')
 boss.obj.position.copy(player).add(new V(0,0,-3))
 launch(boss,at)
 height=1.1
 updateHazards(.01,at+3/(7.5*level.speed))
 check(health===before-1,'jump wave')
 height=0
 updateHazards(.01,at+3.1/(7.5*level.speed))
 check(health===before-2,'wave damage')
 clearActors()
 const charger=spawn([0,0,0],at,0,'Charger')
 advance(charger,.01,at+1.3)
 check(charger.path.visible,'charge warning')
 advance(charger,.01,charger.fire+.01)
 check(charger.rush>0,'lunge')
 clearActors()
 resetMotion()
 dash()
 check(dashReady-at<.7,'beat dash')
 const old=player.clone()
 for(let i=0;i<20;i++)movePlayer(.01,at+i*.01)
 check(old.distanceTo(player)>4,'dash distance')
 resetMotion()
 clearActors()
 player.set(0,0,3)
 health=level.hp
 let kinds=new Set(),total=0
 for(let b=0;b<tracks[index].beats;b+=2){
    schedule(b*beat+.001)
    for(const n of actors){kinds.add(n.name);total++}
    clearActors()
 }
 check(kinds.size===5,'all enemy types')
 return [tracks[index].name,level.name,total]
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 960, 'height': 540})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(Path('index.html').resolve().as_uri())
    page.set_default_timeout(7000)
    for song in range(3):
        page.click(f'.row:nth-child({song+1})')
        page.click('#listen')
        page.wait_for_function('music.currentTime>.1')
        page.click('#listen')
        for difficulty in range(3):
            page.click(f'#difficulty button:nth-child({difficulty+1})')
            page.click('#play')
            page.wait_for_function('music.currentTime>.1 && locked')
            print(page.evaluate(checks))
            page.keyboard.press('Escape')
            page.wait_for_function("state==='pause'")
            page.click('#back')
    page.click('#play')
    page.wait_for_function('locked')
    page.mouse.move(640, 420)
    page.mouse.move(680, 420)
    page.wait_for_function('Math.abs(yaw)>.001')
    page.mouse.click(480,300,button="right")
    page.wait_for_function("dashReady>0")
    page.keyboard.press('Space')
    page.wait_for_function("height>.1")
    page.keyboard.press('Escape')
    page.select_option('#mouseMode','cursor')
    page.click('#again')
    page.wait_for_function("state==='play'&&!locked")
    page.mouse.move(300,220)
    page.wait_for_function("aim.x<-.3")
    page.mouse.click(300,220)
    page.wait_for_function("lastShot>0")
    page.evaluate("music.currentTime=music.duration-.15")
    page.wait_for_function("state==='end'")
    assert page.inner_text('h2')=='SHIFT COMPLETE'
    assert not errors,errors
    print('Input, resume and finish passed')
