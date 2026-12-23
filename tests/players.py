"""Check player picker defaults, selection persistence, and song-import unlocks."""

from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

try:
    from tempo_fixture import make_fixture
except ModuleNotFoundError:
    from tests.tempo_fixture import make_fixture

PLAYERS = ("miku", "teto", "pager", "cache", "standby")
STARTERS = ("pager", "cache", "standby")
LOCKED = ("miku", "teto")


def current_player(page):
    return page.inner_text("#playerName").strip().lower()


def picker_open(page):
    return page.locator("#playerPicker").evaluate("el => el.open")


def open_picker(page):
    page.click("#choosePlayer")
    page.wait_for_selector("#playerPicker[open]")


def close_picker(page):
    page.keyboard.press("Escape")
    page.wait_for_function("!document.querySelector('#playerPicker').open")


def player_button(page, name):
    return page.locator(f'#playerPicker button[data-player="{name}"]')


def assert_lock_state(page, *, unlocked, locked):
    for name in unlocked:
        assert not player_button(page, name).is_disabled(), f"{name} should be enabled"
    for name in locked:
        assert player_button(page, name).is_disabled(), f"{name} should be disabled"


def select_player(page, name):
    player_button(page, name).click()
    page.wait_for_function("!document.querySelector('#playerPicker').open")
    selected = current_player(page)
    assert selected == name, f"expected {name!r}, got {selected!r}"
    assert page.evaluate(
        "id => hero.getObjectByName(id)?.geometry.attributes.position.count > 30000",
        name,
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

    # Default selection is Pager and the picker starts closed.
    assert not picker_open(page), "#playerPicker should start closed"
    assert current_player(page) == "pager", current_player(page)

    open_picker(page)
    buttons = page.locator("#playerPicker button[data-player]")
    assert buttons.count() == len(PLAYERS), buttons.count()
    names = buttons.evaluate_all("els => els.map(el => el.dataset.player)")
    assert sorted(names) == sorted(PLAYERS), names
    assert_lock_state(page, unlocked=STARTERS, locked=LOCKED)

    # Choosing an unlocked player applies immediately, closes the dialog, and persists.
    select_player(page, "cache")
    page.reload()
    page.wait_for_function("!!db")
    assert current_player(page) == "cache", current_player(page)

    open_picker(page)
    assert_lock_state(page, unlocked=STARTERS, locked=LOCKED)
    select_player(page, "standby")
    page.reload()
    page.wait_for_function("!!db")
    assert current_player(page) == "standby", current_player(page)

    open_picker(page)
    select_player(page, "pager")

    with TemporaryDirectory() as folder:
        root = Path(folder)
        fixture = make_fixture(root / "fixture.wav")

        # Importing a song with MIKU in its filename unlocks Miku only.
        miku_wav = fixture.rename(root / "test MIKU live.wav")
        import_track(page, miku_wav, expected_tracks=4)

        open_picker(page)
        assert_lock_state(page, unlocked=(*STARTERS, "miku"), locked=("teto",))
        select_player(page, "miku")

        page.reload()
        page.wait_for_function("!!db && tracks.length === 4")
        assert current_player(page) == "miku", current_player(page)
        open_picker(page)
        assert_lock_state(page, unlocked=(*STARTERS, "miku"), locked=("teto",))
        close_picker(page)

        # Importing a song with TETO in its filename unlocks Teto as well.
        teto_wav = miku_wav.rename(root / "test TETO live.wav")
        import_track(page, teto_wav, expected_tracks=5)

        open_picker(page)
        assert_lock_state(page, unlocked=PLAYERS, locked=())
        select_player(page, "teto")

        page.reload()
        page.wait_for_function("!!db && tracks.length === 5")
        assert current_player(page) == "teto", current_player(page)
        open_picker(page)
        assert_lock_state(page, unlocked=PLAYERS, locked=())
        close_picker(page)

    assert not errors, errors
    browser.close()
    print("Player picker defaults, persistence, and Miku/Teto import unlocks passed")
