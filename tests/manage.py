"""Check wrench track edit button and Manage modal (import + mass delete)."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

try:
    from tempo_fixture import make_fixture
except ModuleNotFoundError:
    from tests.tempo_fixture import make_fixture


def import_via_manager(page, wav_path, title, expected_tracks):
    page.click("#manage")
    page.wait_for_selector("#manager[open]")
    assert page.is_visible("#managePanelSongs")
    assert not page.is_visible("#managePanelImport")
    page.click("#tabNewTracks")
    page.wait_for_selector("#managePanelImport:not([hidden])")
    assert page.is_visible("#manager #import")
    assert not page.is_visible("#manageActions")
    page.set_input_files("#audioFile", wav_path)
    page.wait_for_selector("#editor[open]", timeout=20000)
    assert page.evaluate("!$('#manager').open")
    page.fill("#songName", title)
    page.click("#save")
    page.wait_for_function(
        "count => !editor.open && !saving && tracks.length === count",
        arg=expected_tracks,
    )


base = Path(__file__).resolve().parents[1]

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        args=["--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"]
    )
    page = browser.new_page(
        viewport={"width": 1200, "height": 720},
        device_scale_factor=0.5,
        offline=True,
    )
    page.set_default_timeout(8000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((base / "index.html").as_uri())
    page.wait_for_function("libraryLoaded && !!db")

    # Top bar should only have search + Manage (no top Edit or Import button).
    assert page.locator("#libraryBar #manage").count() == 1
    assert page.locator("#libraryBar #edit").count() == 0
    assert page.locator("#libraryBar #import").count() == 0

    # Fresh library starts completely empty with a direct CTA to the Add songs tab.
    assert page.evaluate("builtinCount === 0 && tracks.length === 0 && index === -1")
    assert page.text_content("#trackCount") == "00"
    assert page.is_disabled("#play")
    assert page.is_disabled("#listen")
    assert page.is_disabled("#search")
    assert page.locator("#list .row").count() == 0
    assert page.is_visible("#emptyAddSongs")
    assert "wanna add new songs" in page.text_content("#emptyAddSongs").lower()

    # Clicking the empty-library button opens Manage directly on the Add songs tab.
    page.click("#emptyAddSongs")
    page.wait_for_selector("#manager[open]")
    assert page.is_visible("#managePanelImport")
    assert not page.is_visible("#managePanelSongs")
    assert page.is_visible("#osuIntro")
    assert page.evaluate("document.activeElement === $('#osuQuery')")
    page.click("#tabManageSongs")
    page.wait_for_selector("#managePanelSongs:not([hidden])")
    assert page.is_visible("#manageEmpty")
    assert page.is_visible("#emptyToImport")
    assert "built-in" not in page.text_content("#manageEmptyText").lower()
    assert page.is_disabled("#selectAllTracks")
    assert page.is_disabled("#deleteSelected")
    page.click("#emptyToImport")
    page.wait_for_selector("#managePanelImport:not([hidden])")
    page.click("#closeManager")
    page.wait_for_function("!$('#manager').open")

    # Import tracks via Manage and exercise deletion before the final two imports.
    with TemporaryDirectory() as folder:
        root = Path(folder)
        fixture = make_fixture(root / "track-a.wav")
        import_via_manager(page, fixture, "First", 1)
        import_via_manager(page, fixture, "Temporary", 2)
        import_via_manager(page, fixture, "Alpha Run", 3)

        # Both removal paths can move a different song into the selected slot.
        # The files have identical samples, so compare buffer identities.
        for remaining, name in [(2, "Temporary"), (1, "Alpha Run")]:
            page.click(".row:first-child")
            page.wait_for_function("!!beatBuffer")
            page.evaluate("window.oldBuffer = beatBuffer")
            if remaining == 2:
                page.click("#edit")
                page.click("#remove")
                page.click("#remove")
            else:
                page.click("#manage")
                page.locator("#manageList .manage-row").first.click()
                page.click("#deleteSelected")
                page.click("#deleteSelected")
                page.click("#closeManager")
            page.wait_for_function("n => tracks.length === n && !!beatBuffer", arg=remaining)
            assert page.evaluate("name => tracks[index].name === name && beatBuffer !== oldBuffer", name)

        import_via_manager(page, fixture.rename(root / "track-b.wav"), "Beta Drive", 2)
        import_via_manager(page, (root / "track-b.wav").rename(root / "track-c.wav"), "Gamma Pulse", 3)

    # Empty CTA disappears once songs exist; only the selected row renders the wrench button.
    assert page.locator("#emptyAddSongs").count() == 0
    assert not page.is_disabled("#search")
    assert not page.is_disabled("#play")
    assert page.locator(".row .row-edit").count() == 1
    assert page.locator(".row.selected #edit.row-edit svg").count() == 1
    # Delay the audio read so the wrench is clicked before the URL is ready.
    page.evaluate("""() => {
      const read = readStore
      readStore = (...args) => {
        readStore = read
        return new Promise(resolve => { window.finishRead = () => resolve(read(...args)) })
      }
    }""")
    page.click(".row:nth-child(2)")
    assert page.locator(".row:nth-child(2).selected #edit.row-edit").count() == 1
    assert page.locator(".row:nth-child(1) .row-edit").count() == 0
    page.click("#edit")
    page.wait_for_selector("#editor[open]")
    assert page.input_value("#songName") == "Beta Drive"
    page.evaluate("finishRead()")
    # The graph is drawn in chart time. Seeking must undo the editor offset.
    page.wait_for_function("sample.readyState > 0")
    for offset in (1250, -750):
        page.fill("#phase", str(offset))
        assert page.evaluate("""() => {
          const graph = $('#graph')
          graph.onclick({target: graph, offsetX: graph.clientWidth / 2})
          return Math.abs(sample.currentTime - draft.chart.duration / 2 - $('#phase').value / 1000) < .001
        }""")
        page.wait_for_function("Math.abs(_edLastSec - draft.chart.duration / 2) < .001")
    page.click("#cancel")
    page.wait_for_function("!editor.open")

    # Select Gamma Pulse (row 3) and open Manage to verify checkbox list.
    page.click(".row:nth-child(3)")
    assert page.evaluate("tracks[index].name === 'Gamma Pulse'")
    shots_dir = os.environ.get("MANAGE_SHOTS_DIR")
    if shots_dir:
        page.screenshot(path=str(Path(shots_dir) / "menu-wrench.png"))
    page.click("#manage")
    page.wait_for_selector("#manager[open]")
    assert page.locator("#manageList .manage-row").count() == 3
    assert not page.is_disabled("#selectAllTracks")
    assert page.is_disabled("#deleteSelected")

    # Filter + Select All selects only matching tracks; clearing filter leaves indeterminate state.
    page.fill("#manageSearch", "Alpha")
    assert page.locator("#manageList .manage-row").count() == 1
    page.click("#selectAllTracks")
    assert "delete 1 track" in page.text_content("#deleteSelected").lower()
    page.fill("#manageSearch", "")
    assert page.locator("#manageList .manage-row").count() == 3
    assert page.evaluate("$('#selectAllTracks').indeterminate && !$('#selectAllTracks').checked")

    # First click arms confirmation; changing selection resets confirmation.
    page.click("#deleteSelected")
    assert "confirm delete (1)" in page.text_content("#deleteSelected").lower()
    page.locator("#manageList .manage-row").nth(1).click()
    assert "delete 2 tracks" in page.text_content("#deleteSelected").lower()
    if shots_dir:
        page.screenshot(path=str(Path(shots_dir) / "manage-modal.png"))
    # Uncheck Beta Drive so only Alpha Run (non-active) is deleted first.
    page.locator("#manageList .manage-row").nth(1).click()
    assert "delete 1 track" in page.text_content("#deleteSelected").lower()
    page.click("#deleteSelected")
    page.click("#deleteSelected")
    page.wait_for_function("tracks.length === 2")
    assert page.locator("#manageList .manage-row").count() == 2
    # Currently selected track (Gamma Pulse) stayed selected and shifted index cleanly.
    assert page.evaluate("tracks[index].name === 'Gamma Pulse'")

    # Now select all remaining tracks (including active Gamma Pulse) and bulk delete.
    page.click("#selectAllTracks")
    assert "delete 2 tracks" in page.text_content("#deleteSelected").lower()
    page.click("#deleteSelected")
    assert "confirm delete (2)" in page.text_content("#deleteSelected").lower()
    page.click("#deleteSelected")
    page.wait_for_function("tracks.length === 0")
    assert page.is_visible("#manageEmpty")
    assert page.evaluate("index === -1")
    assert page.evaluate(
        "async () => (await readStore('songs')).length === 0 && (await readStore('audio')).length === 0"
    )
    page.click("#closeManager")
    page.wait_for_function("!$('#manager').open")
    assert page.is_visible("#emptyAddSongs")
    assert page.is_disabled("#play")
    assert page.is_disabled("#listen")

    # Verify empty state persists across reload.
    page.reload()
    page.wait_for_function("libraryLoaded && !!db")
    assert page.evaluate("tracks.length === 0 && index === -1")
    assert page.is_visible("#emptyAddSongs")

    assert not errors, errors
    browser.close()
    print("Wrench edit and Manage modal (import + mass delete) tests passed")
