"""Check osu! beatmap search, URL/ID import, .osz unpacking, and timing toggle."""

import json
import os
import struct
import zlib
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

from playwright.sync_api import sync_playwright

try:
    from tempo_fixture import make_fixture
except ModuleNotFoundError:
    from tests.tempo_fixture import make_fixture


def make_solid_png(r: int, g: int, b: int, width: int = 16, height: int = 16) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        crc = zlib.crc32(tag + data) & 0xFFFFFFFF
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", crc)

    raw = b"".join(b"\x00" + bytes([r, g, b]) * width for _ in range(height))
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", ihdr)
        + chunk(b"IDAT", zlib.compress(raw))
        + chunk(b"IEND", b"")
    )


def build_sample_osz(
    path: Path, wav_path: Path, artist="TAK", title="Sample Track", bpm=150, bg_rgb=(34, 197, 94)
):
    beat_ms = 60000.0 / bpm
    bg_event = '0,0,"bg.png",0,0\n' if bg_rgb else ""
    osu_text = f"""osu file format v14

[General]
AudioFilename: audio.wav
AudioLeadIn: 0
PreviewTime: 5000
Mode: 0

[Metadata]
Title:{title}
Artist:{artist}
Creator:Mapper

[Events]
//Background and Video events
{bg_event}
[TimingPoints]
40,{beat_ms:.6f},4,2,1,50,1,0
6000,-100,4,2,1,60,0,0
12000,-50,4,2,1,70,0,0
"""
    with ZipFile(path, "w", compression=ZIP_DEFLATED) as archive:
        archive.writestr(f"{artist} - {title} [Normal].osu", osu_text)
        archive.write(wav_path, "audio.wav")
        if bg_rgb:
            archive.writestr("bg.png", make_solid_png(*bg_rgb))
    return path


base = Path(__file__).resolve().parents[1]

with sync_playwright() as pw:
    browser = pw.chromium.launch(
        args=["--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"]
    )
    page = browser.new_page(
        viewport={"width": 1200, "height": 720},
        device_scale_factor=0.5,
    )
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((base / "index.html").as_uri())
    page.wait_for_function("libraryLoaded && !!db")

    # 1. Pure parser unit checks.
    assert page.evaluate(
        """() => {
          const r1 = parseOsuRef('https://osu.ppy.sh/beatmapsets/2501921#osu/5504896')
          const r2 = parseOsuRef('https://osu.ppy.sh/b/5505265')
          const r3 = parseOsuRef('2501921')
          const r4 = parseOsuRef('Hatsune Miku')
          if (r1?.kind !== 'set' || r1.id !== 2501921) return false
          if (r2?.kind !== 'beatmap' || r2.id !== 5505265) return false
          if (r3?.kind !== 'set' || r3.id !== 2501921) return false
          if (r4 !== null) return false
          const parsed = parseOsuFile(`[General]\\nAudioFilename: song.mp3\\n[Metadata]\\nTitle:Test\\nArtist:Act\\n[Events]\\n0,0,"cover.jpg",0,0\\n[TimingPoints]\\n50,400,4,1,0,50,1,0\\n1000,-100,4,1,0,50,0,0\\n15000,300,4,1,0,50,1,0`)
          if (parsed.audioFilename !== 'song.mp3' || parsed.backgroundFilename !== 'cover.jpg' || parsed.timingPoints.length !== 2) return false
          // Primary color extractor returns vibrant hex for colored pixels and null for grayscale.
          const greenPixels = new Uint8ClampedArray(64 * 4)
          const grayPixels = new Uint8ClampedArray(64 * 4)
          for (let i = 0; i < 64; i++) {
            greenPixels[i * 4] = 34; greenPixels[i * 4 + 1] = 197; greenPixels[i * 4 + 2] = 94; greenPixels[i * 4 + 3] = 255
            grayPixels[i * 4] = 128; grayPixels[i * 4 + 1] = 128; grayPixels[i * 4 + 2] = 128; grayPixels[i * 4 + 3] = 255
          }
          const picked = pickPrimaryThemeColor(greenPixels)
          if (!/^#[0-9a-f]{6}$/.test(picked || '')) return false
          if (parseInt(picked.slice(3, 5), 16) <= parseInt(picked.slice(1, 3), 16)) return false
          if (pickPrimaryThemeColor(grayPixels) !== null) return false
          const times = buildOsuBeatTimes(parsed.timingPoints, 30)
          return times && times.length > 70 && Math.abs(times[0] - 0.05) < 0.001 && Math.abs(times[1] - 0.45) < 0.001
        }"""
    )

    with TemporaryDirectory() as folder:
        root = Path(folder)
        wav = make_fixture(root / "fixture.wav")
        osz_path = build_sample_osz(
            root / "2501921_sample.osz", wav, artist="TAK", title="PPPP feat. Hatsune Miku", bpm=150
        )
        osz_bytes = osz_path.read_bytes()

        # Route osu.direct calls to local deterministic mock responses.
        seen_search_urls = []

        def handle_osu_route(route):
            url = route.request.url
            if "/api/v2/search" in url:
                seen_search_urls.append(url)
                payload = [
                    {
                        "id": 2501921,
                        "artist": "TAK",
                        "title": "PPPP feat. Hatsune Miku",
                        "creator": "Andrea",
                        "status": "ranked",
                        "bpm": 150,
                        "play_count": 510627,
                        "favourite_count": 1671,
                        "beatmaps": [{"id": 5504896, "total_length": 30, "bpm": 150}],
                        "covers": {},
                        "preview_url": "",
                    },
                    {
                        "id": 9999999,
                        "artist": "Missing",
                        "title": "Not Found Test",
                        "creator": "Nobody",
                        "status": "graveyard",
                        "bpm": 128,
                        "play_count": 42,
                        "favourite_count": 3,
                        "beatmaps": [{"id": 1, "total_length": 30, "bpm": 128}],
                        "covers": {},
                        "preview_url": "",
                    },
                ]
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    headers={"access-control-allow-origin": "*"},
                    body=json.dumps(payload),
                )
            elif "/api/v2/b/5505265" in url:
                route.fulfill(
                    status=200,
                    content_type="application/json",
                    headers={"access-control-allow-origin": "*"},
                    body=json.dumps({"id": 5505265, "beatmapset_id": 2501921}),
                )
            elif "/api/d/2501921" in url:
                route.fulfill(
                    status=200,
                    content_type="application/octet-stream",
                    headers={
                        "access-control-allow-origin": "*",
                        "content-length": str(len(osz_bytes)),
                    },
                    body=osz_bytes,
                )
            elif "/api/d/9999999" in url:
                route.fulfill(
                    status=404,
                    content_type="application/json",
                    headers={"access-control-allow-origin": "*"},
                    body='{"error":"not found"}',
                )
            else:
                route.abort()

        page.route("https://osu.direct/**", handle_osu_route)

        # 2. From empty library, click empty CTA -> Add songs tab; check plain WAV has 2 algos and .osz has 3.
        count = page.evaluate("builtinCount")
        assert count == 0
        page.click("#emptyAddSongs")
        page.wait_for_selector("#manager[open]")
        page.wait_for_selector("#managePanelImport:not([hidden])")
        assert page.is_checked("#useOsuTiming")
        page.set_input_files("#audioFile", wav)
        page.wait_for_selector("#editor[open]", timeout=20000)
        assert page.locator("#algoSteps i").count() == 2
        page.click("#cancel")
        page.wait_for_function("!editor.open")

        page.click("#emptyAddSongs")
        page.wait_for_selector("#manager[open]")
        page.wait_for_selector("#managePanelImport:not([hidden])")
        assert page.is_checked("#useOsuTiming")
        page.set_input_files("#audioFile", osz_path)
        page.wait_for_selector("#editor[open]", timeout=20000)
        assert page.evaluate("!$('#manager').open")
        assert page.input_value("#songName") == "TAK - PPPP feat. Hatsune Miku"
        assert "150 BPM" in page.inner_text("#summary")
        assert page.locator("#algoSteps i").count() == 3
        assert page.text_content("#algoName") == "V2 + Osu"
        accent = page.input_value("#accent")
        r, g, b = int(accent[1:3], 16), int(accent[3:5], 16), int(accent[5:7], 16)
        assert g > r and g > b, f"Expected green theme accent from bg.png, got {accent}"

        # A/B compare via algo stepper: switch to V2 Spectral and reanalyze, then back to V2 + Osu.
        page.evaluate("""() => {
          window.decodes = 0
          const decode = OfflineAudioContext.prototype.decodeAudioData
          OfflineAudioContext.prototype.decodeAudioData = function (...args) {
            window.decodes++
            return decode.apply(this, args)
          }
        }""")
        page.click("#prevAlgo")
        assert page.text_content("#algoName") == "V2 Spectral"
        page.click("#reanalyze")
        page.wait_for_function("!saving && !$('#summary').textContent.startsWith('150 BPM')")
        page.click("#nextAlgo")
        assert page.text_content("#algoName") == "V2 + Osu"
        page.click("#reanalyze")
        page.wait_for_function("!saving && $('#summary').textContent.startsWith('150 BPM')")
        assert page.evaluate("decodes === 0 && draft.decoded.getChannelData(0).length > 0")

        page.click("#save")
        page.wait_for_function(
            "c => !editor.open && !saving && tracks.length === c",
            arg=count + 1,
        )

        # Reload and confirm V2 + Osu stays selected and available as the 3rd option.
        page.reload()
        page.wait_for_function("tracks.length === builtinCount + 1")
        page.click(".row:last-child")
        page.click("#edit")
        page.wait_for_selector("#editor[open]")
        assert page.locator("#algoSteps i").count() == 3
        assert page.text_content("#algoName") == "V2 + Osu"
        assert page.input_value("#accent") == accent
        page.click("#cancel")
        page.wait_for_function("!editor.open")

        # Use the saved fixture as an osu! preview so both players have real audio.
        page.wait_for_function("!music.paused && music.readyState >= 2")
        page.evaluate("""() => {
          openManager('import')
          renderOsuResults([{id: 1, displayName: 'Local preview', preview: music.src}])
        }""")
        page.click(".osu-preview")
        page.wait_for_function("!osuPreview.paused && osuPreview.currentTime > 0")
        assert page.evaluate("() => { startPreview(); return music.paused }")
        page.click("#closeManager")
        page.wait_for_function("osuPreview.paused && !music.paused")

        # 3. Search osu! inside Manage -> New tracks tab, ensure no page reload, and import from search results.
        page.evaluate("window.__noReloadToken = 'still-here'")
        # A resolved link can resume before the dialog's queued close event.
        assert page.evaluate("""async () => {
          openManager('import')
          $('#osuQuery').value = '2501921'
          const original = importOsuSet
          let started = false
          importOsuSet = () => { started = true }
          try {
            const closed = new Promise(resolve => manager.addEventListener('close', resolve, {once:true}))
            const pending = runOsuSearch()
            manager.close()
            await Promise.all([pending, closed])
            return !started
          } finally {
            importOsuSet = original
          }
        }""")
        # Closing Manage mid-search must leave the next session usable.
        page.click("#manage")
        page.click("#tabNewTracks")
        page.evaluate("""() => {
          const search = searchOsuBeatmaps
          searchOsuBeatmaps = (query, options, signal) => {
            searchOsuBeatmaps = search
            return new Promise(resolve => signal.addEventListener('abort', () => resolve([])))
          }
          runOsuSearch(true)
        }""")
        assert page.is_disabled("#osuSearchBtn")
        page.click("#closeManager")
        page.wait_for_function("!osuSearchController")
        page.click("#manage")
        page.wait_for_selector("#manager[open]")
        shots_dir = os.environ.get("OSU_SHOTS_DIR")
        if shots_dir:
            page.screenshot(path=str(Path(shots_dir) / "manage-tab-songs.png"))
        page.click("#tabNewTracks")
        page.wait_for_selector("#managePanelImport:not([hidden])")
        if shots_dir:
            page.screenshot(path=str(Path(shots_dir) / "manage-tab-import-idle.png"))
        page.fill("#osuQuery", "Miku")
        assert page.is_enabled("#osuSearchBtn")
        assert "search" in page.text_content("#osuSearchBtn").lower()
        page.press("#osuQuery", "Enter")
        page.wait_for_selector("#osuResults .osu-row")
        assert page.evaluate("window.__noReloadToken === 'still-here'")
        assert page.locator("#osuResults .osu-row").count() == 2
        assert not page.is_visible("#osuIntro")
        assert "status=1%2C2%2C3%2C4" in seen_search_urls[-1]
        assert "sort=play_count%3Adesc" in seen_search_urls[-1]
        assert "510.6K" in page.locator("#osuResults .osu-row").first.inner_text()

        # Clicking active Plays sort flips direction; clicking Any removes status filter.
        prev_calls = len(seen_search_urls)
        page.locator("#osuSortFilter .osu-pill[data-sort='play_count']").click()
        page.wait_for_timeout(150)
        assert len(seen_search_urls) > prev_calls
        assert "sort=play_count%3Aasc" in seen_search_urls[-1]
        prev_calls = len(seen_search_urls)
        page.locator("#osuStatusFilter .osu-pill[data-status='any']").click()
        page.wait_for_timeout(150)
        assert len(seen_search_urls) > prev_calls
        assert "status=" not in seen_search_urls[-1]
        # Restore defaults (Has Leaderboard + Plays desc).
        page.locator("#osuStatusFilter .osu-pill[data-status='leaderboard']").click()
        page.locator("#osuSortFilter .osu-pill[data-sort='play_count']").click()
        page.wait_for_timeout(150)

        if shots_dir:
            page.screenshot(path=str(Path(shots_dir) / "manage-osu-search.png"))

        # Test 404 error handling on the second result without closing Manage.
        page.locator("#osuResults .osu-row").nth(1).locator(".osu-import").click()
        page.wait_for_function("$('#manageStatus').textContent.toLowerCase().includes('not found')")
        assert page.evaluate("$('#manager').open")

        # Uncheck osu! timing and import the first result -> auto-analyzed, with V2 + Osu still available as 3rd option.
        page.uncheck("#useOsuTiming")
        page.locator("#osuResults .osu-row").first.locator(".osu-import").click()
        page.wait_for_selector("#editor[open]", timeout=20000)
        assert not page.inner_text("#summary").startswith("150 BPM")
        assert page.locator("#algoSteps i").count() == 3
        assert page.text_content("#algoName") == "V2 Spectral"
        page.click("#cancel")
        page.wait_for_function("!editor.open")

        # 4. Direct beatmap URL paste (/b/<id>) resolves beatmapset_id and imports directly.
        page.click("#manage")
        page.wait_for_selector("#manager[open]")
        page.click("#tabNewTracks")
        page.wait_for_selector("#managePanelImport:not([hidden])")
        page.check("#useOsuTiming")
        page.fill("#osuQuery", "https://osu.ppy.sh/b/5505265")
        assert "import" in page.text_content("#osuSearchBtn").lower()
        page.click("#osuSearchBtn")
        page.wait_for_selector("#editor[open]", timeout=20000)
        assert page.evaluate("window.__noReloadToken === 'still-here'")
        assert "150 BPM" in page.inner_text("#summary")
        page.click("#cancel")
        page.wait_for_function("!editor.open")

    assert not errors, errors
    browser.close()
    print("osu! search, URL/ID import, .osz unpacking, and timing toggle tests passed")
