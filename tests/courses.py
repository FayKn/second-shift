"""Check map selection, persistence and terrain. Pass --photos to update picker art."""

import sys
from base64 import b64decode
from pathlib import Path

from playwright.sync_api import sync_playwright

# A fresh library is empty. Give pursuit and spawn tests a full minute of cues.
setup = """() => {
  renderer.setAnimationLoop(null)
  const {beats, visuals} = fallbackCrewChart()
  const grid = Array.from({length: 200}, (_, i) => ({...beats[i % beats.length], time: i * .3}))
  const roles = Object.keys(types)
  const cues = grid.filter((_, i) => i >= 4 && i % 2 === 0).map(({time}, i) =>
    ({time, type: roles[i % roles.length], bearing: i % 5 - 2, depth: i % 3}))
  const chart = {version: 1, duration: 60, beats: grid, cues, visuals}
  validateChart(chart, chart.duration)
  tracks.push({chart, offset: 0})
  index = 0
}"""

terrain = """id=>{
  if(arena.spec!==courses[id] || radius<=28) throw Error('Wrong course after reload')
  if(scene.getObjectByName('Clock') || arena.sky || arena.hand || arena.clockHome || arena.menuClock) throw Error('Clock should be removed')
  const cabinet=arena.office.cabinet
  if(cabinet.name!==['Terminal','ScopeBench','Rack'][id]) throw Error('Wrong office cover')
  const display=cabinet.children.find(o=>o.material?.map?.isCanvasTexture).material.map
  const initial=display.version
  const heights=pillars.map(ground)
  const ray=new T.Raycaster(new V(),new V(0,-1,0))
  const mesh=arena.floor
  mesh.updateMatrixWorld(true)
  let peak=0
  for(const beat of [0,2,4,7.99]) {
    moveArena(beat)
    if(pillars.some((p,i)=>Math.abs(ground(p)-heights[i])>1e-5)) throw Error('Floating cover')
    for(let i=0;i<20;i++) {
      const d=Math.sqrt(i/20)*radius
      const x=d*Math.cos(i*11.87),z=d*Math.sin(i*11.87)
      ray.ray.origin.set(x,40,z)
      const y=ray.intersectObject(mesh)[0].point.y
      if(Math.abs(y-groundAt(x,z))>1e-5) throw Error('Surface mismatch at '+[x,z])
      peak=Math.max(peak,y)
    }
  }
  if(display.version<=initial) throw Error('Office monitor did not update')
  if(peak<5) throw Error('No elevated launch lanes')
  const versions = () => [...arena.finMeshes, arena.shardMesh, skyline].map(m=>m.instanceMatrix.version)
  const timing = timelineAt(tracks[0].chart, 1.2)
  moveArena(4, timing)
  const before = versions()
  const bank = bankHeight
  moveArena(4, timing, {lift: 0})
  if(bankHeight===bank || versions().some((v,i)=>v!==before[i])) throw Error('Static scenery update')
  moveArena(4, {...timing, bassHit: 1.5})
  if(versions().some((v,i)=>v===before[i])) throw Error('Missing bass response at fixed phase')
  const peakVersions = versions()
  moveArena(4.5, {...timing, bassHit: 1.5})
  const moved = versions()
  if(moved.at(-1)!==peakVersions.at(-1) || moved.slice(0,-1).some((v,i)=>v===peakVersions[i]))
    throw Error('Only skyline transforms should stay fixed at constant bass and impact')
  return [arena.spec.name,radius,peak]
}"""

pursuit = """()=>{
  const check=(v,m)=>{if(!v)throw Error(m)}
  const releases=[]
  player.set(0,0,3)
  look(0,0)
  height=5
  velocity.set(0,0,0)
  const ch=spawn([0,0,0],0,0,'Charger')
  for(let i=0;i<600;i++){
    const t=i/120, queued=ch.fire
    advance(ch,1/120,t)
    if(ch.fire!==null) check(ch.path.visible && ch.path.count>0,'Missing warning')
    if(ch.fire===null && queued!==null) {
      check(grade(t)===2 && ch.rush>t,'Attack must land on beat')
      releases.push(t)
    }
  }
  check(releases.length>=3 && releases[1]-releases[0]<1.35,'Broken charge chain')
  clearActors()
  const drone=spawn([0,0,0],0,0,'Drone')
  height=7.5
  for(let i=0;i<100;i++)advance(drone,.01,i*.01)
  check(drone.body.position.y>6.5,'Air pursuit')
  height=10
  velocity.set(10,0,0)
  launch(drone,1)
  const h=hazards[0]
  const end=h.obj.position.clone().addScaledVector(h.dir,(11-h.obj.position.y)/h.dir.y)
  check(h.dir.y>0 && Math.abs(end.x-player.x-1.2)<.01,'Aerial lead')
  check(Math.abs(end.z-player.z)<.01,'Aerial tracking')
  clearActors()
  resetMotion()
}"""

spawns = """()=>{
  const check=(v,m)=>{if(!v)throw Error(m)}
  const prevLevel=level
  clearActors()
  resetMotion()
  player.set(0,0,3)
  look(0,0)
  level=levels[2]
  index=0
  nextCue=nextSpawn=waveIndex=0
  schedule(40)
  check(actors.length===level.cap,'Full wave should fill cap')
  const pts=actors.map(n=>n.obj.position.clone())
  check(Math.abs(pts[0].x)<1e-6 && pts[0].z<player.z,'Opening cue must spawn straight ahead')
  check(pts[1].x*pts[2].x<0,'Early spawns should split across both flanks')
  const rest=pts.slice(1)
  const quads=new Set(rest.map(p=>(p.x>=0?'E':'W')+(p.z>=0?'S':'N')))
  check(quads.size===4,'Wave should cover all four arena quadrants')
  const outer=rest.filter(p=>p.length()>=radius*.5).length/rest.length
  check(outer>=.5,'Wave should populate the outer half of the arena')
  const avgDist=rest.reduce((s,p)=>s+p.distanceTo(player),0)/rest.length
  check(avgDist>=radius*.55,'Wave should spread well across the map')
  for(let i=0;i<pts.length;i++){
    check(pts[i].length()<=radius-1,'Spawn inside arena rim')
    check(pillars.every(c=>pts[i].distanceTo(c)>=1.65),'Spawn clear of pillars')
    for(let j=i+1;j<pts.length;j++) check(pts[i].distanceTo(pts[j])>=5,'Spawns should stay spaced apart')
  }
  // Newly spawned distant enemies must not be recycled immediately; aged off-screen ones may be.
  const farBehind=actors.find(n=>n.obj.position.clone().sub(player).dot(forward)<0)
  farBehind.obj.position.set(0,0,radius-2)
  farBehind.born=40
  player.set(0,0,-radius+2)
  const nextCueIndex=nextSpawn
  const cueTime=tracks[index].chart.cues[nextCueIndex].time
  nextCue=0
  schedule(Math.max(41,cueTime+timingOffset()+.01))
  check(actors.includes(farBehind),'Fresh distant spawn should not be recycled early')
  farBehind.born=0
  nextCue=0
  schedule(Math.max(50,tracks[index].chart.cues[nextSpawn].time+timingOffset()+.01))
  check(!actors.includes(farBehind),'Aged distant off-screen enemy should recycle when at cap')
  // High-speed rim play stays clear of both current and predicted player positions.
  clearActors()
  player.set(radius*.78,0,0)
  velocity.set(0,0,-40)
  look(0,0)
  const pred=player.clone().addScaledVector(velocity,.25)
  for(let s=1;s<=12;s++){
    const n=spawn([s,s%2?1:-1,s%3],s,s,['Runner','Charger','Shooter','Drone','Heavy'][s%5])
    check(n,'Rim spawn succeeded')
    check(n.obj.position.distanceTo(player)>=11 && n.obj.position.distanceTo(pred)>=8.5,'Clear of fast player path')
    clearActors()
  }
  level=prevLevel
  player.set(0,0,3)
  resetMotion()
}"""

photograph = """id=>{
  renderer.setAnimationLoop(null)
  hero.visible=camera.visible=false
  debris.forEach(o=>o.visible=false)
  const cam=new T.PerspectiveCamera(54,960/590,.1,220)
  const [x,y,z,look]=[[.34,.51,.81,-.15],[.29,.44,.77,-.2],[-.25,.51,.82,-.18]][id]
  cam.position.set(radius*x,radius*y,radius*z)
  cam.lookAt(0,5.75,look*radius)
  scene.fog.density=arena.spec.density*.7
  moveArena(4,timelineAt(tracks[0].chart,1.2),tracks[0].chart.visuals)
  renderer.render(scene,cam)
  return renderer.domElement.toDataURL('image/jpeg',.91)
}"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 960, 'height': 590})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(Path('index.html').resolve().as_uri())
    assert page.locator('#courses button').count() == 3
    # Changing camera framing at a fixed viewport should leave the drawing buffer intact.
    assert page.evaluate("""() => {
      const observer = new MutationObserver(() => {})
      observer.observe(renderer.domElement, {attributeFilter: ['width', 'height']})
      mode('pause')
      const paused = camera.fov
      mode('menu')
      const writes = observer.takeRecords().length
      observer.disconnect()
      return !writes && paused !== camera.fov
    }""")
    for i in [1, 2, 0]:
        page.click('#chooseMap')
        page.locator('#courses button').nth(i).click()
        page.reload()
        page.wait_for_function('libraryLoaded')
        page.evaluate(setup)
        print(page.evaluate(terrain, i))
        page.evaluate(pursuit)
        page.evaluate(spawns)
        if '--photos' in sys.argv:
            jpg = page.evaluate(photograph, i)
            Path(f'assets/map{i}.jpg').write_bytes(b64decode(jpg.split(',')[1]))
    assert not errors, errors
    browser.close()
