"""Run from the repo root with Playwright and its Chromium browser installed."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
from tempo_fixture import make_fixture

checks = """() => {
 music.pause()
 const check=(v,msg)=>{if(!v)throw Error(msg)}
 const chart=tracks[index].chart,beat=60/tracks[index].bpm
 const cue=chart.cues[0].time+timingOffset()+.000001
 check(grade(cue)===2&&grade(cue+.22*beat)===1&&grade(cue+.48*beat)===0,'timing tiers')
 check(health===level.hp,'difficulty health')
 check(Math.abs(music.duration-chart.duration)<.15,'audio length')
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
 check(velocity.y===0&&player.y===0,'flat knockback')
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
 $('#offset').value=100
 const release=charger.fire+timingOffset()
 advance(charger,.01,release-.01)
 check(charger.path.visible&&grade(release)===2,'calibrated attack')
 advance(charger,.01,release+.01)
 $('#offset').value=0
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
 let kinds=new Set(),crew=new Set(),total=0
 for(const cue of chart.cues){
    schedule(cue.time+timingOffset()+.001)
    for(const n of actors){kinds.add(n.name);crew.add(n.id);total++}
    clearActors()
 }
 check(kinds.size===5,'all enemy types')
 check(crew.size===6 && defaultCrew.every(id=>crew.has(id)),'selected six only')
 return [tracks[index].name,level.name,total]
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    # Keep the full input layout but reduce software rasterization cost.
    page = browser.new_page(viewport={'width': 960, 'height': 540}, device_scale_factor=0.5)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(Path('index.html').resolve().as_uri())
    page.set_default_timeout(7000)
    page.wait_for_function("!music.paused && music.currentTime>0 && $('#listen').ariaPressed==='true'")
    page.wait_for_function("!$('#gear') && !$('#loadout') && !$('#instrument') && !weapon.visible")
    page.click('#listen')
    page.click('.row:nth-child(2)')
    assert page.evaluate("music.paused && $('#listen').ariaPressed==='false'")
    page.click('#listen')
    page.wait_for_function('!music.paused && music.currentTime>0')
    page.click('#edit')
    assert page.evaluate('music.paused')
    assert page.is_hidden('#analysisTools')
    page.click('#cancel')
    page.wait_for_function('!music.paused')
    # Simulate the browser withholding autoplay until the first menu gesture.
    page.evaluate("""()=>{
      music.play=()=>{
        delete music.play
        return Promise.reject(new DOMException('Gesture required','NotAllowedError'))
      }
      select(0)
    }""")
    page.wait_for_function("previewBlocked && music.paused && !$('#libraryStatus').textContent")
    page.click('#difficulty button:nth-child(2)')
    page.wait_for_function('!previewBlocked && !music.paused && music.currentTime>0')
    print('Automatic previews, toggle, editor and gesture fallback passed')
    assert page.evaluate("""() => {
      if (builtinCount !== 4 || tracks.length !== 4) return false
      for (const {chart} of tracks) validateChart(chart, chart.duration)
      const metro = tracks[3]
      if (Number(metro.bpm) !== 120 || metro.url !== 'assets/3.mp3' ||
          !Number.isFinite(metro.offset) || localBpm(metro.chart.beats, 1) !== 120)
        return false
      for (const {chart} of tracks.slice(0, 3)) {
        const {bassEnvelope, percussion, ...legacy}=chart
        if(!percussion.kick.length||!percussion.snare.length||!percussion.hat.length)return false
        validateChart(legacy,legacy.duration)
        const time=chart.beats[40].time
        if(timelineAt(legacy,time).bassLevel!==chart.beats[40].bass)return false
        const timing=timelineAt(chart,time)
        const shard=shardsAbove[0]
        moveArena(40,timing,{...chart.visuals,bass:0})
        const base=shard.scale.x, floor=bankHeight, fin=fins[0].position.y
        const skyY=skyline.instanceMatrix.array[13]
        moveArena(40,timing,chart.visuals)
        if(shard.scale.x<base*1.5 || shard.position.y-shard.scale.y<=2.57 ||
            floor!==bankHeight || fins[0].position.y<=fin || skyline.instanceMatrix.array[13]>=skyY)
          return false
        const peak=shard.scale.x
        moveArena(40.65,{...timing,bassHit:0},chart.visuals)
        if(shard.scale.x>=peak||shard.scale.x<=base)return false
        moveArena(40.65,{...timing,bassHit:1},chart.visuals)
        if(shard.scale.x<=peak)return false
      }
      return true
    }""")
    print('Crystal, skyline, bass gain and legacy chart checks passed')
    assert page.evaluate("""() => {
      const media=Object.assign(new EventTarget(),{currentTime:1,readyState:4})
      const read=mediaClock(media)
      media.dispatchEvent(new Event('playing'))
      if(read(0)!==1 || read(20)!==1.02 || read(90)!==1.05)return false
      media.currentTime=1.04
      if(read(95)!==1.05)return false
      media.dispatchEvent(new Event('waiting'))
      if(read(150)!==1.04)return false
      media.currentTime=0
      media.seeking=true
      return read(200)===0
    }""")
    # One channel carries only offbeat hats, the other only kicks.
    assert page.evaluate("""async () => {
      const rate=22050
      const buffer=new AudioBuffer({numberOfChannels:2,length:rate*20,sampleRate:rate})
      const hats=buffer.getChannelData(0), kick=buffer.getChannelData(1)
      for (const [start,bpm] of [[0,90],[10,140]]) {
        for(let t=start+.1;t<start+10;t+=60/bpm){
          for(let j=0;j<2500;j++){
            const x=j/rate
            kick[Math.round(t*rate)+j]=.78*Math.sin(2*Math.PI*62*x)*Math.exp(-22*x)
            hats[Math.round((t+30/bpm)*rate)+j]=.46*Math.sin(2*Math.PI*7400*x)*Math.exp(-85*x)
          }
        }
      }
      const c=await generateChart(buffer)
      const times=c.beats.map(b=>b.time)
      return [1,5,8,12,16,19].every(t=>Math.abs(60/timelineAt(c,t).interval-(t<10?90:140))<3)
        && Math.abs(times[0]-.1)<.02 && times.length===39
        && c.percussion.kick.length>=37 && c.percussion.hat.length>=37
    }""")
    print('Stereo beat tracking and clock passed')
    for song in range(3):
        page.click(f'.row:nth-child({song+1})')
        page.wait_for_function('!music.paused && music.currentTime>.1')
        for difficulty in range(3):
            page.click(f'#difficulty button:nth-child({difficulty+1})')
            page.click('#play')
            # Pause in the same frame so a slow browser cannot advance the
            # scheduler past the first spawn before the scripted cue checks.
            page.wait_for_function("""() => {
              if (!locked || music.currentTime <= .1) return false
              music.pause()
              return true
            }""")
            assert page.evaluate('music.currentTime<5')
            print(page.evaluate(checks))
            page.keyboard.press('Escape')
            page.wait_for_function("state==='pause'")
            page.click('#back')
            page.wait_for_function('!music.paused && !weapon.visible')
    # Separate simple checks for the 4th builtin (120 BPM metronome with its own offset).
    page.click('.row:nth-child(4)')
    page.wait_for_function('index===3 && !music.paused && music.currentTime>.1')
    page.click('#play')
    page.wait_for_function("""() => {
      if (!locked || music.currentTime <= .1) return false
      music.pause()
      return true
    }""")
    print(page.evaluate("""() => {
      const check=(v,msg)=>{if(!v)throw Error(msg)}
      const track=tracks[index], chart=track.chart, beat=60/Number(track.bpm)
      check(index===3 && Number(track.bpm)===120 && track.url==='assets/3.mp3','metronome metadata')
      check(Number.isFinite(track.offset) && timingOffset()===track.offset,'metronome own offset')
      check(Math.abs(music.duration-chart.duration)<.15,'metronome audio length')
      check(weapon.visible,'weapon visible in gameplay')
      const probe=chart.beats[Math.min(4,chart.beats.length-2)].time+timingOffset()
      const {perfectSec,closeSec}=gradeWindows(beat)
      check(grade(probe)===2 && grade(probe+(perfectSec+closeSec)/2)===1 && grade(probe+.48*beat)===0,'metronome timing tiers')
      clearActors()
      nextSpawn=nextCue=0
      schedule(chart.cues[0].time+timingOffset()+.001)
      check(actors.length>=1,'metronome first spawn')
      return [track.name, track.bpm, track.offset, chart.beats.length, chart.cues.length]
    }"""))
    page.keyboard.press('Escape')
    page.wait_for_function("state==='pause'")
    page.click('#back')
    page.wait_for_function('!music.paused && !weapon.visible')
    page.click('.row:nth-child(3)')
    page.wait_for_function('index===2 && !music.paused && music.currentTime>.1')
    page.click('#play')
    page.wait_for_function("""() => {
      if (!locked || music.currentTime <= .1) return false
      music.pause()
      return true
    }""")
    assert page.evaluate('selected===0 && weapon.visible && !!$("#beats") && !$("#radar")')
    before_yaw, before_shot = page.evaluate('[yaw, lastShot]')
    for digit in ('3', '2', '1'):
        page.keyboard.press(digit)
        assert page.evaluate("""([slot, shot]) => {
          const slots = [...$('#loadoutHud').children]
          return selected === slot && lastShot === shot && slots.length === 3 &&
            slots.every((el, i) => el.textContent === (i === slot
              ? (i + 1) + '   ' + arsenal[i].name : String(i + 1))) &&
            slots[slot].contains($('#recovery'))
        }""", [int(digit) - 1, before_shot])
    page.keyboard.down('ArrowRight')
    page.evaluate('movePlayer(0.1, music.currentTime)')
    assert page.evaluate('([y, s]) => selected===1 && arsenal[1].mesh.visible && !arsenal[0].mesh.visible && yaw===y && lastShot===s', [before_yaw, before_shot])
    page.keyboard.up('ArrowRight')
    page.keyboard.press('ArrowRight')
    assert page.evaluate('([y, s]) => selected===2 && arsenal[2].mesh.visible && yaw===y && lastShot===s', [before_yaw, before_shot])
    page.keyboard.press('ArrowRight')
    assert page.evaluate('([y, s]) => selected===0 && arsenal[0].mesh.visible && yaw===y && lastShot===s', [before_yaw, before_shot])
    page.keyboard.down('ArrowLeft')
    page.evaluate('movePlayer(0.1, music.currentTime)')
    assert page.evaluate('([y, s]) => selected===2 && arsenal[2].mesh.visible && yaw===y && lastShot===s', [before_yaw, before_shot])
    page.keyboard.up('ArrowLeft')
    page.keyboard.press('ArrowLeft')
    assert page.evaluate('([y, s]) => selected===1 && arsenal[1].mesh.visible && yaw===y && lastShot===s', [before_yaw, before_shot])
    for delta, expected in [(120, 2), (120, 0), (-120, 2), (-120, 1)]:
        page.mouse.wheel(0, delta)
        assert page.evaluate('([e, y, s]) => selected===e && arsenal[e].mesh.visible && yaw===y && lastShot===s', [expected, before_yaw, before_shot])
    print(page.evaluate("""()=>{
      const check=(v,msg)=>{if(!v)throw Error(msg)}
      const chart=tracks[index].chart
      const beat=i=>chart.beats[i].time+timingOffset()
      const now=beat(10)
      music.currentTime=now
      function add(name,x,z){
        const n=spawn([0,0,0],now,0,name)
        n.obj.position.set(x,0,z)
        n.bottom=ground(n.obj.position)
        return n
      }
      clearActors()
      player.set(0,0,3)
      camera.position.set(0,1.6,3)
      look(yaw,pitch)
      const behind=add('Runner',0,4.8)
      add('Heavy',0,0)
      add('Runner',1.8,1)
      const far=add('Runner',0,-3.3)
      shoot()
      check(kills===2 && actors.includes(behind) && actors.includes(far),'guitar arc, range and damage')
      const sweep=soundWaves[0]
      check(sweep.slash && sweep.dir===1 && sweep.wake.isMesh,'guitar slash trail')
      check(new V(1,0,0).applyQuaternion(sweep.ring.quaternion).z<-.99,'guitar visual direction')
      clearActors()
      equip(2)
      music.currentTime=beat(12)
      add('Heavy',0,-1)
      add('Shooter',2,-1)
      const safe=add('Runner',6,-1)
      shoot()
      check(kills===4 && actors.length===1 && actors[0]===safe && beatHits===2,'sub bass multi-hit')
      const fired=lastShot
      equip(0)
      equip(2)
      music.currentTime=beat(13)
      shoot()
      check(lastShot===fired,'switch preserves cooldown')
      clearActors()
      const floorTarget=add('Runner',2,1.4)
      music.currentTime=beat(17)
      look(0,Math.PI/4)
      shoot()
      check(!actors.includes(floorTarget),'floor blast')
      look(0,pitch)
      clearActors()
      const wall=pillars[0]
      const enemy=add('Runner',wall.x,wall.z-1.6)
      const origin=wall.clone().add(new V(0,1.5,1.6))
      check(!inReach(enemy,origin,5) && !inReach(enemy,origin,4,new V(0,0,-1)),'pillar cover')
      const crest=add('Runner',0,-15)
      const blast=new V(0,groundAt(0,-13)+.12,-13)
      check(inReach(crest,blast,5),'exposed body above ramp crest')
      clearActors()
      check(!soundWaves.length,'weapon effect cleanup')
      for(const role of ['Shooter','Charger','Drone']){
        const n=add(role,0,-1)
        const stride=t=>{
          n.obj.position.set(0,0,-1)
          advance(n,.01,t)
          return n.obj.position.distanceTo(new V(0,0,-1))
        }
        check(stride(now)>5*stride((now+beat(11))/2),role+' rhythmic movement')
        advance(n,.01,beat(18))
        check(n.fire!==null && grade(n.fire+timingOffset())===2,role+' on-beat attack')
        advance(n,.01,n.fire+timingOffset()+.001)
        if(role==='Charger')check(grade(n.rush)===2,'charge duration')
        else check(hazards.length===1,'timed projectile')
        if(role==='Shooter'){
          const trunk=n.body.getObjectByName('trunk')
          const lean=trunk.rotation.x
          n.hitAt=n.released
          advance(n,0,n.released)
          check(trunk.rotation.x<lean-.2,'shooter flinch during recoil')
        }
        clearActors()
      }
      const heavy=add('Heavy',0,-1)
      const original=chart.bassEnvelope
      const first=18+level.warning
      const peak=Math.round((chart.beats[first].time+.1)*50)
      const hit=Array(original.hit.length).fill(0)
      hit[peak]=.9
      chart.bassEnvelope={level:hit,hit}
      advance(heavy,0,beat(18))
      check(heavy.fire===peak/50,'heavy selected offbeat bass peak')
      const slam=heavy.fire+timingOffset()
      advance(heavy,0,slam-.001)
      check(!hazards.length,'slam waiting')
      advance(heavy,0,slam+.001)
      check(hazards.length===1 && hazards[0].wave,'slam shockwave')
      chart.bassEnvelope=original
      equip(0)
      return 'Weapon selection, attacks, cover, choreography and bass slams passed'
    }"""))
    page.evaluate('()=>{clearActors();nextSpawn=tracks[index].chart.cues.length;health=level.hp}')
    switch_actions = [
        lambda: page.keyboard.press('ArrowRight'),
        lambda: page.mouse.wheel(0, 120),
        lambda: page.keyboard.press('ArrowRight'),
    ]
    for weapon in range(3):
        assert page.evaluate('selected') == weapon
        yaw_before = page.evaluate('yaw')
        t=12+3*weapon
        page.evaluate(f'music.currentTime={t}')
        page.mouse.down()
        shot=page.evaluate('lastShot')
        assert abs(shot-t)<.01
        for switch in (False,True):
            if switch:
                switch_actions[weapon]()
                assert page.evaluate('selected') == (weapon + 1) % 3
            page.evaluate("()=>{music.currentTime+=1.1;update(music.currentTime)}")
            assert page.evaluate('([s, y]) => lastShot===s && yaw===y', [shot, yaw_before])
        if weapon == 2:
            page.keyboard.press('ArrowLeft')
            assert page.evaluate('([s, y]) => selected===2 && lastShot===s && yaw===y', [shot, yaw_before])
            page.mouse.wheel(0, -120)
            page.evaluate("()=>{music.currentTime+=1.1;update(music.currentTime)}")
            assert page.evaluate('([s, y]) => selected===1 && lastShot===s && yaw===y', [shot, yaw_before])
        page.mouse.up()
    page.mouse.down(button='right')
    page.mouse.click(480,270)
    assert page.evaluate('lastShot===music.currentTime')
    page.mouse.up(button='right')
    print('Single attacks, weapon switches and firing while holding dash passed')
    page.keyboard.press('Escape')
    page.click('#back')
    page.click('#play')
    page.wait_for_function('locked')
    # This input and end-of-track test seeks over most of the song. Skip the
    # waves it jumps over instead of simulating a whole run on the last frame.
    page.evaluate('()=>{clearActors();nextSpawn=tracks[index].chart.cues.length}')
    page.mouse.move(640, 420)
    page.mouse.move(680, 420)
    page.wait_for_function('Math.abs(yaw)>.001')
    page.mouse.click(480,300,button="right")
    page.wait_for_function("dashReady>0")
    page.keyboard.press('Space')
    page.wait_for_function("height>.1")
    page.keyboard.press('Escape')
    page.click('#again')
    page.wait_for_function("state==='play'&&locked")
    assert page.locator('#mouseMode').count()==0
    page.mouse.click(300,220)
    page.wait_for_function("lastShot>0")
    page.evaluate("music.currentTime=music.duration-.15")
    page.wait_for_function("state==='end'")
    assert page.inner_text('#overlay h2')=='SHIFT COMPLETE'
    page.click('#back')
    with TemporaryDirectory() as folder:
        wav=make_fixture(Path(folder)/'variable.wav')
        page.set_input_files('#audioFile',wav)
        page.wait_for_selector('#editor[open]',timeout=18000)
    print(page.inner_text('#summary'))
    assert page.evaluate('''() => {
      const c=draft.chart
      validateChart(c,c.duration)
      const tempos=[4,12,24].map(t=>60/timelineAt(c,t).interval)
      const at=t=>timelineAt(c,t).current
      return c.beats.length===90&&tempos.every((v,i)=>Math.abs(v-[120,180,240][i])<5)&&
        at(15).energy<at(12).energy&&at(25).treble>at(5).treble
    }''')
    page.evaluate("$('#bassGain').value='1.5'")
    with page.expect_download() as downloaded:
        page.click('#exportChart')
    page.set_input_files('#chartFile',{'name':'bad.json','mimeType':'application/json','buffer':b'{}'})
    page.wait_for_function("document.querySelector('#importNote').textContent.includes('rejected')")
    chart=json.loads(downloaded.value.path().read_text())
    assert chart['visuals']['bass']==1.5 and len(chart['bassEnvelope']['level'])==1500
    assert len(chart['percussion']['kick'])>=80
    # Loading a legacy edit should keep the analysis from this audio file.
    del chart['bassEnvelope']
    del chart['percussion']
    chart['beats'][0]['visuals']={'lift':0,'accent':'#ff00ff'}
    chart['cues'][1]['force']=True
    chart['cues'][1]['time']=chart['cues'][0]['time']
    page.set_input_files('#chartFile',{'name':'authored.json','mimeType':'application/json',
                                      'buffer':json.dumps(chart).encode()})
    page.wait_for_function("document.querySelector('#importNote').textContent.includes('loaded')")
    page.fill('#songName','Import test')
    page.fill('#phase','0')
    page.evaluate("""()=>{
      $('#songForm').requestSubmit()
      $('#songForm').requestSubmit()
      $('#cancel').click()
    }""")
    page.wait_for_function('index===builtinCount&&!!music.src&&!music.paused')
    assert page.evaluate("""async ()=>{
      const songs=await readStore('songs')
      const audio=await readStore('audio')
      if (songs.length!==1 || audio.length!==1 || !songs[0].chart.percussion.kick.length) return false
      delete songs[0].chart.percussion
      await saveSong(songs[0].id,songs[0])
      await saveSong('builtin-9',{...songs[0],slot:9,id:'builtin-9',added:0})
      await saveSong('bad',{...songs[0],id:'bad',chart:{},added:1})
      for (const [slot,track] of tracks.slice(0,3).entries()) {
        const chart=structuredClone(track.chart)
        if (slot===0) delete chart.percussion
        if (slot===1) chart.percussion.hat=[]
        if (slot===1) chart.bassEnvelope.hit.fill(0)
        else delete chart.bassEnvelope
        if (slot===2) chart.duration+=0.1
        chart.visuals.accent='#336699'
        const id='builtin-'+slot
        await saveSong(id,{slot,id,chart,duration:chart.duration,name:'Edited '+slot,offset:0.1})
      }
      return true
    }""")
    page.reload()
    page.wait_for_function('tracks.length===builtinCount+1')
    assert page.evaluate("""() => {
      const [legacy,custom,mismatch]=tracks
      return legacy.name==='Edited 0' && legacy.offset===0.1 &&
        legacy.chart.visuals.accent==='#336699' && legacy.chart.bassEnvelope.hit.some(v=>v>0) &&
        legacy.chart.percussion.hat.length>0 && !custom.chart.percussion.hat.length &&
        custom.chart.bassEnvelope.hit.every(v=>v===0) && mismatch.name==='Edited 2' &&
        mismatch.chart.bassEnvelope===undefined
    }""")
    print('Saved bass analysis and legacy edits passed')
    page.fill('#search','Import test')
    page.click('.row')
    page.wait_for_function('tracks[builtinCount].chart.percussion?.kick.length>=80')
    assert page.evaluate('tracks[builtinCount].chart.cues[1].force && tracks[builtinCount].chart.beats[0].visuals.accent==="#ff00ff"')
    page.click('#edit')
    page.fill('#tempoHint','316')
    page.click('#reanalyze')
    assert page.evaluate('''() => !saving && !$('#tempoHint').checkValidity() &&
      $('#songForm').checkValidity() && draft.chart===editing.chart''')
    page.fill('#songName','Saved with unused guide')
    page.click('#save')
    page.wait_for_function("!editor.open && !saving && tracks[builtinCount].name==='Saved with unused guide'")
    page.click('#edit')
    # Hold the analysis result until a different editor session is open.
    page.evaluate('''() => {
      const analyze=generateChart
      const result=editing.chart
      generateChart=()=>new Promise(resolve=>{
        generateChart=analyze
        window.finishAnalysis=()=>resolve(result)
      })
    }''')
    page.click('#reanalyze')
    page.wait_for_function('!!window.finishAnalysis')
    page.evaluate('editor.close()')
    page.wait_for_function('!draft')
    page.evaluate('editSong(tracks[0])')
    note=page.inner_text('#importNote')
    page.evaluate('window.finishAnalysis()')
    page.wait_for_function('!saving')
    assert page.evaluate('draft.chart===tracks[0].chart')
    assert page.inner_text('#importNote')==note
    page.click('#cancel')
    page.wait_for_function('!draft')
    page.click('#edit')
    page.fill('#tempoHint','120')
    page.press('#tempoHint','Enter')
    page.wait_for_function("!saving && $('#importNote').textContent.includes('Preview the new')")
    assert page.evaluate('''() => {
      const c=draft.chart
      return localBpm(c.beats,timelineAt(c,24).phase)===120 && c.visuals.bass===1.5 &&
        tracks[index].chart.beats.length===90 && tracks[index].chart.cues[1].force
    }''')
    page.fill('#tempoHint','')
    # A previous decoder reported a shorter track than the current one.
    page.evaluate('draft.duration=29.81')
    page.click('#reanalyze')
    page.wait_for_function("!saving && draft.chart.beats.length===90")
    assert page.evaluate("draft.duration===30 && localBpm(draft.chart.beats,timelineAt(draft.chart,24).phase)===240")
    # Import a legacy edit in the same session. Use the freshly decoded
    # analysis without replacing its authored beat times and spawns.
    page.evaluate('window.freshAnalysis=draft.chart')
    page.set_input_files('#chartFile',{'name':'legacy.json','mimeType':'application/json',
                                      'buffer':json.dumps(chart).encode()})
    page.wait_for_function("$('#importNote').textContent.includes('loaded')")
    assert page.evaluate("""draft.chart.cues[1].force &&
        draft.chart.bassEnvelope === freshAnalysis.bassEnvelope &&
        draft.chart.percussion.kick[0] === freshAnalysis.percussion.kick[0]""")
    page.click('#cancel')
    page.wait_for_function('!editor.open && !music.paused')
    print('Saved audio, guided and automatic reanalysis, and cancel passed')
    page.click('#play')
    page.wait_for_function('locked && music.currentTime>.1')
    print(page.evaluate("""()=>{
      music.pause()
      const check=(v,msg)=>{if(!v)throw Error(msg)}
      const now=music.currentTime
      const chart=tracks[index].chart
      check(chart.cues.length>12,'generated chart')
      check(chart.visuals.bass===1.5&&chart.bassEnvelope.hit.length===1500,'persisted bass')
      moveArena(0,timelineAt(chart,.1),chart.visuals)
      check(bankHeight===3.6&&beacon.color.g===0,'beat visual override')
      $('#offset').value=125
      schedule(chart.cues[0].time)
      check(!actors.length,'calibrated spawn wait')
      schedule(chart.cues[0].time+.126)
      $('#offset').value=0
      check(actors.length===2,'custom simultaneous spawn')
      clearActors()
      for(const t of [4.1,12.1,24.1])check(grade(t)===2,'local perfect '+t)
      check(grade(4.35)===0&&grade(24.35)===2,'variable timing')
      player.set(0,0,6);slide();dash()
      check(velocity.length()>=34,'slide dash')
      jump(now)
      for(let i=0;i<15;i++)movePlayer(.01,now+i*.01)
      check(height>.5&&velocity.length()>33,'momentum carry')
      keys.add('KeyD')
      const vx=velocity.x
      for(let i=15;i<25;i++)movePlayer(.01,now+i*.01)
      check(velocity.x>vx,'air strafe')
      keys.clear()
      dashReady=0;dash()
      check(airDash,'air dash')
      dashReady=0;dash()
      check(!dashReady,'one dash per jump')
      resetMotion()
      player.set(0,0,-25)
      moveArena(0);movePlayer(.01,now)
      const bottom=height
      moveArena(4);movePlayer(.01,now)
      check(height>bottom+1&&bottom>4,'moving banks')
      check(camera.position.y>height+1.5,'elevated camera')
      const n=spawn([0,0,0],now,0)
      n.obj.position.set(0,0,15)
      advance(n,0,now)
      check(n.bottom===terrace,'raised enemy')
      const cap=pillars[0],pass=cap.clone().add(new V(0,0,1.51))
      const top=moveBody(pass,new V(0,0,-1.51),.38,4)
      check(top===2.57&&pass.distanceTo(cap)<.01,'pass above pillar')
      player.set(0,0,-10);height=ground(player);velocity.set(0,0,-38)
      jump(now)
      movePlayer(.01,now+.01)
      check(height>ground(player)&&!grounded,'ramp jump')
      return 'Slide, air control, terrain and import passed'
    }"""))
    page.keyboard.press('Escape')
    page.click('#back')
    page.click('#edit')
    # Simulate a missing audio record without deleting the actual file.
    page.evaluate('''() => {
      const read=readStore
      readStore=(name,id)=>{
        readStore=read
        return read(name,'missing')
      }
    }''')
    page.click('#reanalyze')
    page.wait_for_function("!saving && $('#importNote').textContent.includes('Audio missing')")
    assert page.evaluate('draft.chart===editing.chart')
    page.click('#remove')
    page.evaluate("""()=>{$('#remove').click();$('#remove').click()}""")
    page.wait_for_function('tracks.length===builtinCount && !saving')
    assert page.evaluate("""async () => !((await readStore('audio')).length)
      && tracks.every((t,i)=>t.url==='assets/'+i+'.mp3')""")
    page.wait_for_function('!music.paused')
    page.click('#listen')
    page.evaluate("()=>{music.play=()=>Promise.reject(new Error('simulated failure'))}")
    page.click('#listen')
    page.wait_for_function("$('#libraryStatus').textContent.includes('Cannot play')")
    page.click('#play')
    page.wait_for_function("state==='end' && $('#overlay h2').textContent==='AUDIO ERROR'")
    assert not errors,errors
    print('Input, resume and finish passed')
