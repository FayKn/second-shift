# Second Shift auditions

Open [players.html](players.html) or [sounds.html](sounds.html) directly in a browser. Both files work offline. The game archive excludes this directory.

- Select a portrait, then use **Shortlist** to keep its number. The check marks start on Miku and Teto. **Turn** switches between two Blender renders. The title mockup composites them over the game menu to check the silhouette and placement.
- Tap a waveform to hear it. Use **Pick** to select its letter or deselect it. **4 beats** repeats the sample at the chosen tempo, even if the weapon would still be recovering in game. Use **WAV** or **MP3** under the waveform to download the hit.
- The selections only last while the page is open. Send the shortlist numbers and the three mix letters in chat.

The ten models are separate collections in [players.blend](players.blend). The first two adapt the supplied Miku and Teto references. The other eight use the office portrait as a starting point. The nine effect options are trimmed and level-matched Sound recordings. A layers a keypad tone over a shot, E and F mix in a pick attack, and I adds a slowed scrape to the low hit.

## Rebuilding

Run from the repository root. The first command replaces the Blender file. Skip it to keep hand edits to the models.

```sh
blender -b --python-exit-code 1 -P art/players.py
blender -b auditions/players.blend --python-exit-code 1 -P art/portraits.py
python3 auditions/build.py
python3 tests/auditions.py
```

Edit the two `.in.html` templates for layout changes. The bundler embeds the pictures, mono 32 kHz PCM16 WAVs and MP3s into the standalone pages. The test uses Playwright and Chromium.
