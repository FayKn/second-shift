"""Verify the standalone cast and sound auditions in an offline browser."""

from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import sync_playwright

base = Path(__file__).resolve().parents[1]
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 728, "height": 850}, offline=True)
    page.set_default_timeout(4000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((base / "auditions/players.html").as_uri())
    assert page.inner_text("#list") == "01 02"
    assert page.locator(".card").count() == 10
    for i, card in enumerate(page.locator(".card").all()):
        card.click()
        assert page.inner_text("#name").startswith(f"{i + 1:02d} ")
        page.click("#studio")
        for view in range(2):
            page.click("#angle")
            page.evaluate("document.getElementById('doll').decode()")
            assert page.evaluate("document.getElementById('doll').naturalHeight") == 840
        page.click("#detail")
        assert page.locator("#stage.detail").count() == 1
        page.click("#mode")
        if i >= 2:
            page.click("#pick")
    assert page.inner_text("#list") == "01 02 03 04 05 06 07 08 09 10"
    page.click("#reset")
    assert page.inner_text("#list") == "01 02"
    page.goto((base / "auditions/sounds.html").as_uri())
    assert page.locator(".hit").count() == 0
    assert page.locator(".pad").count() == 3
    page.evaluate("""() => {
      const start = AudioBufferSourceNode.prototype.start
      window.starts = []
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.context instanceof AudioContext) starts.push({args,buffer:this.buffer})
        return start.apply(this,args)
      }
    }""")
    # Check the emitted WAV itself, including the solo gap and the song mix.
    def recorded():
        page.wait_for_function("player.readyState >= 2 && $('saveAudio').href")
        return page.evaluate("""async () => {
          const raw = await (await fetch(player.src)).arrayBuffer()
          if (new DataView(raw).getUint32(0) !== 0x52494646) throw Error('Missing RIFF header')
          const ctx = new OfflineAudioContext(1,1,44100)
          const b = await ctx.decodeAudioData(raw)
          const samples = b.getChannelData(0)
          const peak = (t, span) => samples.slice(Math.round(t*b.sampleRate),
            Math.round((t+span)*b.sampleRate)).reduce((p,x)=>Math.max(p, Math.abs(x)),0)
          return [b.duration,peak(0,.1),peak(.12,.18),peak(.355,.02)]
        }""")

    duration, intro, first, tail = recorded()
    assert duration > 3 and intro == 0 and first > 0.01 and 0 < tail < first, (duration, intro, first, tail)
    page.check('#backing')
    assert recorded()[1] > 0.01
    page.uncheck('#backing')
    page.select_option('#outcome', 'kill')
    assert recorded()[3] > 0.001
    page.select_option('#outcome', 'hit')
    # Read the actual lane pixels just outside the white strike line.
    assert page.evaluate("""() => {
      const observed = [0,2,4,6].map(i=>{
        offset=song.beats[i]
        draw()
        return Array.from(pen.getImageData(227,68,1,1).data).slice(0,3)
      })
      offset=0
      draw()
      return observed
    }""") == [[80, 231, 238], [80, 231, 238], [255, 191, 83], [255, 103, 126]]
    # Check both directions of the Normal windows using a slower chart.
    assert page.evaluate("""() => {
      const initial=song
      song={beats:[0,.5,1,1.5]}
      const result=[-.17,-.068,.011,.061,.14].map(delta=>{
        readTap(.5+delta,1)
        return [$('verdict').textContent,$('multiplier').textContent]
      })
      song=initial
      return result
    }""") == [
        ["Overdrive · Off beat · 170 ms early", "×1 DMG"],
        ["Overdrive · Close · 68 ms early", "×2 DMG"],
        ["Overdrive · Perfect · 11 ms late", "×3 DMG"],
        ["Overdrive · Close · 61 ms late", "×2 DMG"],
        ["Overdrive · Off beat · 140 ms late", "×1 DMG"],
    ]
    # A pad opening the transport replaces the first demo hit, including Echo.
    for i, duration in enumerate([0.068, 0.119, 0.177]):
        page.evaluate("starts.length=0")
        page.locator(".pad").nth(i).click()
        page.wait_for_function("session && lastHit >= 0")
        assert page.evaluate("""() => starts.slice(1)
          .filter(({args})=>args[1]===0)
          .map(({args})=>[Number((args[0]-starts[0].args[0]).toFixed(5)),args[2]])""") == [[0.006, duration]]
        page.click("#play")
        page.evaluate("offset=0")
    for n in range(3):
        page.select_option("#track", str(n))
        page.evaluate("starts.length=0")
        page.click("#play")
        page.wait_for_function("session && starts.length === 33")
        assert page.evaluate("""() => {
          const [music,...taps]=starts
          return Math.abs(music.buffer.duration-song.duration)<.05 &&
            taps.every(({args:[t,offset,duration],buffer},i)=>
              buffer===music.buffer && offset===song.beats[i*2] &&
              Math.abs(t-music.args[0]-offset)<.00001 &&
              duration===[.068,.068,.119,.177][i%4])
        }""")
        page.click("#dry")
        page.wait_for_function("session.effects.gain.value < .001")
        page.click("#dry")
        page.wait_for_function("session.effects.gain.value > .15")
        page.click("#play")
        assert page.locator(".hit").count() == 0
    page.click("#auto")
    page.evaluate("starts.length=0")
    page.keyboard.press("1")
    page.wait_for_function("session && lastHit >= 0")
    for key in ["2", "3"]:
        page.wait_for_function("ac.currentTime-lastHit>.1")
        page.keyboard.press(key)
        assert page.evaluate("starts.at(-1).args[0] - lastHit >= .00599")
    assert page.evaluate("""starts.slice(-3).every(({args:[t,beat,duration],buffer},i)=>
        buffer===session.buffer && song.beats.includes(beat) &&
        duration===[.068,.119,.177][i])""")
    assert recorded()[0] < 2
    assert page.inner_text('#takeLabel') == "Your hits · 3"
    page.evaluate("player.play()")
    page.wait_for_function("!session && player.currentTime > .02")
    page.click("#resetTake")
    assert recorded()[0] > 2
    page.click("#play")
    page.select_option("#track", "0")
    page.wait_for_function("session && session.buffer === songs[0].buffer")
    page.evaluate("""()=>{
        const seek=document.querySelector('#seek')
        seek.value=55
        seek.dispatchEvent(new Event('input'))
        seek.dispatchEvent(new Event('change'))
    }""")
    page.wait_for_function("session && current()>=song.duration*.55")
    page.click("#play")
    # Render identical music with and without scheduled hits. Check for quiet,
    # phase-aligned accents, unchanged gaps and enough peak headroom.
    for n in range(3):
        assert page.evaluate(
            """async n=>{
          const song=songs[n]
          async function render(mix){
            const ctx=new OfflineAudioContext(1,96000,24000)
            const b=await decode(ctx,song)
            startMix(ctx,song,b,0,0,mix,true)
            return (await ctx.startRendering()).getChannelData(0)
          }
          const a=await render(0),b=await render(.16)
          let dry=0,wet=0,peak=0,gap=0
          for(let j=0;j<a.length;j++){
            const t=j/24000
            dry+=a[j]**2
            wet+=(b[j]-a[j])**2
            peak=Math.max(peak,Math.abs(b[j]))
            if(!song.beats.some((s,i)=>i%2===0&&t>=s-.001&&t<s+.18))
              gap=Math.max(gap,Math.abs(a[j]-b[j]))
          }
          return peak<.85 && wet/dry>.0001 && wet/dry<.01 && gap<.0001
        }""",
            n,
        ), n
    for file in ("players", "sounds"):
        page.set_viewport_size({"width": 350, "height": 790})
        page.goto((base / f"auditions/{file}.html").as_uri())
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    browser.close()
    assert not errors, errors
if (base / "second-shift.zip").exists():
    with ZipFile(base / "second-shift.zip") as archive:
        assert not any(n.startswith("auditions/") for n in archive.namelist())
print(
    "Ten players, both angles, picks, three song mixes, beat alignment and offline playback passed."
)
