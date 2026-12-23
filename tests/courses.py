"""Check map selection, persistence and terrain. Pass --photos to update picker art."""

import sys
from base64 import b64decode
from pathlib import Path

from playwright.sync_api import sync_playwright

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
    for i in [1, 2, 0]:
        page.click('#chooseMap')
        page.locator('#courses button').nth(i).click()
        page.reload()
        print(page.evaluate(terrain, i))
        page.evaluate(pursuit)
        if '--photos' in sys.argv:
            jpg = page.evaluate(photograph, i)
            Path(f'assets/map{i}.jpg').write_bytes(b64decode(jpg.split(',')[1]))
    assert not errors, errors
    browser.close()
