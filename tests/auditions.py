"""Verify the standalone cast and sound auditions in an offline browser."""

from itertools import pairwise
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
            assert page.evaluate("document.getElementById('doll').naturalHeight") == 630
        page.click("#mode")
        if i >= 2:
            page.click("#pick")
    assert page.inner_text("#list") == "01 02 03 04 05 06 07 08 09 10"
    page.click("#reset")
    assert page.inner_text("#list") == "01 02"
    page.goto((base / "auditions/sounds.html").as_uri())
    page.evaluate("""() => {
      const start = AudioBufferSourceNode.prototype.start
      window.starts = []
      AudioBufferSourceNode.prototype.start = function (t) {
        starts.push(t)
        return start.call(this,t)
      }
    }""")
    assert page.locator(".tile").count() == 9
    for i, button in enumerate(page.locator(".tile .play").all()):
        button.click()
        page.wait_for_function("starts.length === " + str(i + 1))
        assert page.evaluate("ac.state==='running'")
        page.click("#stop")
    assert page.inner_text("#mix").split() == ["–", "–", "–"]
    for i in (0, 2, 5, 8):
        page.locator(".pick").nth(i).click()
    assert page.inner_text("#mix").split() == ["C", "F", "I"]
    page.click("#repeat")
    assert page.locator("a[download]").count() == 18
    page.select_option("#bpm", label="230 BPM")
    page.locator(".tile .play").nth(3).click()
    page.wait_for_function("starts.length === 13")
    starts = page.evaluate("starts.slice(-4)")
    assert all(abs(b - a - 60 / 230) < 1e-6 for a, b in pairwise(starts))
    page.wait_for_function("!playing && !channel")
    assert page.inner_text("#mix").split() == ["C", "F", "I"]
    page.click("#clear")
    assert page.inner_text("#mix").split() == ["–", "–", "–"]
    page.click("#solo")
    page.evaluate("""()=>{
        samples.delete(0)
        ac.decodeAudioData=()=>{delete ac.decodeAudioData;return Promise.reject(Error("transient"))}
    }""")
    page.locator(".play").first.click()
    page.wait_for_function(
        "!samples.has(0) && fallback.src.startsWith('data:audio/mpeg')"
    )
    page.click("#stop")
    page.locator(".play").first.click()
    page.wait_for_function("starts.length === 14")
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
    "Ten players, both angles, picks, nine sounds, beat spacing and offline playback passed."
)
