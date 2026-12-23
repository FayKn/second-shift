# Second Shift auditions

Open [players.html](players.html) or [sounds.html](sounds.html) directly in a browser. Both work offline. The game archive excludes this directory.

- Select a portrait and use **Shortlist** to keep its number. The check marks start on Miku and Teto. **Turn** switches between two Blender renders. **Studio** isolates the pose and **Detail** zooms in. The title mockup composites the renders over the game menu to check the silhouette and placement.
- Press the top audio player's play button to hear six hits. Each weapon plays once on beat and once late. Choose **Enemy hit**, **Kill** or **Weapon only**. Each hit starts from zero combo on the ground, with no speed bonus. This lets you compare the same combat conditions. Solo playback boosts the entire take by up to 5×. **With song** restores the game balance.
- The player replaces the example with your last ten seconds of manual taps. Press **WAV** to save the current mix. Seeking, changing tracks or starting a new playback session starts a fresh take on the next tap. The live demo hits and music-only switch do not affect the recording.
- Press **Play song** to hear 64 beats from a built-in track, including its break. **Demo attacks** plays a repeating Echo, Echo, Overdrive, Sub Bass sequence every other beat. Switch to **Music only A/B** while listening to mute the attacks without interrupting the song. The slider starts at 16% replay gain relative to the music.
- Turn off **Demo attacks** to play manually. The pads and keys **1**, **2** and **3** replay the nearest charted beat from the same recording with 68, 119 or 177 ms envelopes. The meter reports early or late timing in milliseconds and the damage multiplier on Normal. Off-beat taps play more quietly. Each attack uses the whole mix, so you may hear a little melody along with the drums.
- Selections only last while the page is open.

The ten models are separate collections in [players.blend](players.blend). The first two adapt the supplied Miku and Teto references. The other eight use the office portrait as a starting point. The floral pattern for Fay is packed into the Blender file.

## Rebuilding

Run from the repository root. The first command replaces the Blender file. Skip it to keep hand edits to the models.

```sh
blender -b --python-exit-code 1 -P art/players.py
blender -b auditions/players.blend --python-exit-code 1 -P art/portraits.py
python3 auditions/build.py
python3 tests/auditions.py
```

Edit the two .in.html templates for layout changes and [replay.js](replay.js) or [output.js](output.js) for live playback or WAV rendering. The game and audition share [beat-audio.js](../beat-audio.js). Run `python3 auditions/build.py --clips` with FFmpeg on the path to refresh the song excerpts when the bundled audio or charts change. The test uses Playwright and Chromium.
