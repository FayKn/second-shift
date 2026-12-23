"""Check player picker defaults, selection persistence, and song-import unlocks."""

from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

try:
    from tempo_fixture import make_fixture
except ModuleNotFoundError:
    from tests.tempo_fixture import make_fixture


def check_player(page, name, locked=False):
    assert page.inner_text("#playerName").lower() == ("???" if locked else name)
    assert page.is_visible("#mystery") == locked
    assert page.evaluate(
        """([name, locked]) => {
          const model = hero.getObjectByName(name)
          return model?.geometry.attributes.position.count > 30000 &&
            model.userData.locked === locked &&
            (!locked || model.material.color.getHex() === 0x05070c) &&
            hero.visible && !weapon.visible && !document.querySelector('#gear')
        }""",
        [name, locked],
    )


def import_track(page, wav_path, expected_tracks):
    page.set_input_files("#audioFile", wav_path)
    page.wait_for_selector("#editor[open]", timeout=20000)
    page.click("#save")
    page.wait_for_function(
        "count => !editor.open && !saving && tracks.length === count",
        arg=expected_tracks,
    )
    page.wait_for_function("beatBuffer && Math.abs(beatBuffer.duration - 30) < .02")
    assert page.evaluate("!tracks[index].decoded")


base = Path(__file__).resolve().parents[1]

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(
        viewport={"width": 1200, "height": 720},
        device_scale_factor=0.5,
        offline=True,
    )
    page.set_default_timeout(7000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((base / "index.html").as_uri())
    page.wait_for_function("!!db")

    page.wait_for_function("!weapon.visible")
    check_player(page, "pager")
    assert page.locator("#playerPicker button").count() == 2
    assert page.locator("#playerSteps i").count() == 5
    count = page.evaluate("builtinCount")
    page.evaluate("""() => {
      const menu = document.getElementById('menu')
      menu.inert = true
      window.dispatchEvent(new KeyboardEvent('keydown', {code:'ArrowRight'}))
      menu.inert = false
    }""")
    check_player(page, "pager")
    # A trackpad gesture advances once. Wheel input on a song stays in the list.
    page.evaluate("""() => {
      for (const [i, deltaY] of [92, 113, 141, 80, 56, 20, 2].entries()) {
        const event = new WheelEvent('wheel', {deltaY, bubbles:true, cancelable:true})
        Object.defineProperty(event, 'timeStamp', {value:1000 + i * 16})
        $('#playerName').dispatchEvent(event)
        if (!event.defaultPrevented) throw Error('Wheel was not consumed')
      }
      $('#list').dispatchEvent(new WheelEvent('wheel', {deltaY:120, bubbles:true}))
    }""")
    check_player(page, "cache")
    page.click("#prevPlayer")
    for name in ("teto", "miku", "standby"):
        page.click("#prevPlayer")
        check_player(page, name, locked=name != "standby")
    page.keyboard.press("ArrowRight")
    check_player(page, "miku", locked=True)
    page.click("#prevPlayer")
    page.click("#prevPlayer")
    check_player(page, "cache")
    page.reload()
    page.wait_for_function("!!db && !weapon.visible")
    check_player(page, "cache")

    with TemporaryDirectory() as folder:
        root = Path(folder)
        fixture = make_fixture(root / "baseline.wav")
        import_track(page, fixture, count + 1)
        check_player(page, "cache")
        page.focus("#search")
        page.keyboard.press("ArrowRight")
        check_player(page, "cache")

        import_track(page, fixture.rename(root / "test MIKU live.wav"), count + 2)
        check_player(page, "miku")
        page.click(".row:first-child")
        check_player(page, "cache")
        page.click(".row:last-child")
        check_player(page, "miku")
        page.click("#nextPlayer")
        check_player(page, "teto", locked=True)

        import_track(page, (root / "test MIKU live.wav").rename(root / "test TETO live.wav"), count + 3)
        check_player(page, "teto")
        page.click(".row:first-child")
        check_player(page, "cache")
        page.reload()
        page.wait_for_function("tracks.length === builtinCount + 3 && !weapon.visible")
        check_player(page, "cache")
        page.click(".row:last-child")
        check_player(page, "teto")
        page.click("#edit")
        page.fill("#songName", "Tito remix")
        page.click("#save")
        page.wait_for_function("!editor.open && !saving")
        check_player(page, "teto")
        page.click(".row:first-child")
        check_player(page, "cache")
        page.click(".row:last-child")
        check_player(page, "teto")
        page.click("#play")
        page.wait_for_function("state === 'play' && !hero.visible && weapon.visible")
        page.evaluate("pause()")
        page.click("#back")
        check_player(page, "teto")
        page.click(".row:first-child")
        check_player(page, "cache")

    assert not errors, errors
    browser.close()
    print("Player picker defaults, persistence, and Miku/Teto import unlocks passed")
