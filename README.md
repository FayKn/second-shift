# Second Shift

A desktop WebGL arena rhythm shooter for the Open-ICT game jam. Open [index.html](index.html) directly in a modern desktop browser. All music, geometry, fonts, and Three.js are local.

## Playing

Survive the length of the track. Time attacks as the cyan beat marks cross the white line in the lower left. Taller bars mark groups of four. The colored triangles above the lane show upcoming enemy attacks, including slams between beats. Pillars block movement, shots, melee sweeps and blast damage.

| Input | Action |
| --- | --- |
| Mouse | Look around with a fixed center reticle. Click or press L to recapture the mouse. |
| 1 / 2 / 3 | Switch weapons. Pick a starting weapon in the menu. |
| Left click | One attack per click for every weapon. Holding or switching weapons never repeats an attack. |
| Right click or E | Dash in the direction of movement, or forward from rest. |
| WASD | Run in any direction. |
| Shift or C | Slide. Tap again in the air above 13.5 m/s to glide. |
| Space | Jump from the ground, or jump on beat during an air slide. |
| Escape | Pause and adjust sensitivity, beat offset or music volume. |
| L | Retry mouse capture. |

### Weapons

| Key | Instrument | Attack |
| --- | --- | --- |
| 1 | [Echo](art/pistol.glb) | Semi-automatic sonic pistol. Hits the first target for 1 base damage. |
| 2 | [Overdrive](art/guitar.glb) | Electric guitar. Click to slash through a 5.5 m arc for 2 base damage per target. Aim up at drones or down during flybys. Swings alternate direction and play a power chord. Close and Perfect add an octave. |
| 3 | [Sub Bass](art/sub.glb) | Bass cannon. Direct hits deal 2 base damage. Other enemies within 5 m of impact take 1. Aim at the floor to hit a group. |

The turquoise bar under the weapon name shows recovery. Switching weapons preserves each cooldown. Close and Perfect multiply damage for every target. Each kill can earn a speed bonus.

### Movement

Slide with **Shift**, dash within **200 ms**, then jump. Tap **Shift again in the air** to glide. Turn with the mouse and WASD to carve. Steer against your momentum to brake and drop. Air slides stall below 11.5 m/s. Speed tops out at 48 m/s.

During a glide, **dash on beat** for more speed and airtime or **jump on beat** to lift off again. After an air jump, tap Shift to re-enter the slide. These moves chain up to six times before you need to land. An ordinary air dash works once per jump. Catch it with an on-beat slide to start chaining. Space buffers for 120 ms before landing. Jump again within 88 ms of touchdown to keep momentum.

Every instrument earns extra points for each target hit during an air slide. A Close hit adds 50 points plus 25 per chained move. A Perfect hit doubles that bonus. Off-beat hits still deal base damage.

Take the marked ramps to the elevated circuit or the outer banks. The banks rise and fall over eight beats. You can jump over or land on cover pillars. The fins, light strips, floating crystals and floor ring follow the music. The speed readout shows horizontal velocity.

The ring contracts around your reticle as a beat approaches. Hit a red ring for Perfect, cyan for Close. The audio clock drives scoring. A positive beat offset delays the bonus window, arena pulses, enemy spawns and attacks together. The pause menu adjustment adds to the offset saved with each song.

| Timing | Damage multiplier | Score | Ground dash recharge |
| --- | ---: | ---: | ---: |
| Ordinary | ×1 | 100 | 1.22 s |
| Close | ×2 | 200 | 0.67 s |
| Perfect | ×3 | 350 | 0.67 s |

Kill speed adds up to 200 points, falling linearly to zero three seconds after spawn. On Normal, Perfect covers 16% of a beat either side of the pulse up to 45 ms. Close extends to 32.5% up to 90 ms. Easy widens both windows by 15% and Hard narrows them by 18%. Difficulty also affects health (8, 6 or 4), movement speed of enemies, fire frequency, attack warnings and wave density.

| Enemy | HP | Counter |
| --- | ---: | --- |
| Red Runner | 2 | Strafe and hit it with a Close or Perfect shot. |
| Amber Charger | 3 | Watch the amber lane lock. Sidestep the first charge, then dodge its follow-up or bait it into cover for a longer stun. |
| White Shooter | 3 | It switches strafe direction every four beats. Slide under its on-beat shots. |
| Violet Drone | 2 | It climbs after you and leads its shots. Change direction after the muzzle flashes. |
| Black Heavy | 6 | Watch its raised arms and jump the shockwave. It targets bass hits after its windup and falls back to a strong beat. |

### Night crew

Open **Enemy lineup** to audition ten additional enemies. Click a card to select it or drag its portrait to rotate the model. The selected song drives the preview. Click **Use lineup** to save the picks locally. The checkbox adds the original Charger and Drone to your chosen crew. **Clear → Use classic crew** restores the original five.

[The standalone picker](night-crew.html) plays Angel Reactor at an adjustable tempo. Copy the numbers from **Picks** into the same field in the game to use your selection. Each recruit gets a turn before the roster repeats. The game favors the role specified by the song when possible. A chart cue marked `force` keeps its authored enemy.

| Pick | Recruit | What to watch for |
| --- | --- | --- |
| 01 | Hotfix | Three rocket-skate charges in a row. |
| 02 | Merge Conflict | Sidesteps during the wind-up. Wait for the lane to lock. |
| 03 | Debug Duck | A fast aerial orbit and shots that lead your movement. |
| 04 | Mailer Daemon | Two incoming bolts from its wingtips. |
| 05 | Stack Overflow | A second slam after the first bass hit. Stay airborne through both. |
| 06 | Deadlock | Slow shockwaves that reach 13.5 metres. |
| 07 | Paper Jam | A fan of three projectiles. |
| 08 | Null Pointer | A fast, narrow shot. Move as it charges. |
| 09 | Scope Creep | Alternates its approach on the beat. |
| 10 | Coffee Break | Accelerates on kick drums. |

## Arenas

Use the **Arena** button in the top right before a run. Every song works with every course. Your last choice is saved in this browser when local storage is available.

| Arena | Diameter | Route |
| --- | ---: | --- |
| Dial Tone | 76 m | Cross the central dial, jump off one of four rising banks and circle the outer loop. |
| Switchyard | 92 m | Carve across the twin halfpipes, or dash down the straight through two moving jumps. |
| Night Shift | 104 m | Link the three launch ramps and take the high road around the server district. |

The surface and collision code in [courses.js](courses.js) share the same triangles. [arena.js](arena.js) keeps the cover on fixed sections of the floor. After changing a layout run `python3 tests/courses.py --photos` with Playwright and Chromium to refresh the picker images.

## Music and maps

| Track | BPM | Audio | Map |
| --- | ---: | --- | --- |
| Angel Reactor | 200 | [MP3](assets/0.mp3) | [Grid](assets/0.js) |
| Acid Relay | 230 | [MP3](assets/1.mp3) | [Grid](assets/1.js) |
| Redline 270 | 270 | [MP3](assets/2.mp3) | [Grid](assets/2.js) |

### Import and edit

Song previews start automatically in the library. If your browser blocks sound, click in the menu to start playback. Use **Preview** to turn previews off for the rest of the session or back on. Starting a run always plays the song from the beginning.

Use **+ Import** to choose a local audio file such as MP3 or WAV, at least eight seconds long. Spotify links cannot supply audio to the offline game. The library stores audio and edits locally in IndexedDB. Browser storage is tied to the current site or local file origin. Clearing it removes imports and overrides. The ZIP only contains the bundled tracks.

Search the library by title or displayed tempo. **Edit** opens the chart for any song. Click the graph to seek. Cyan shows energy, red shows bass, and the symbols above the graph mark enemy cues. Adjust the song offset, accent color, lift and pulse. **Bass** controls how strongly the arena reacts to low frequencies, from off through normal at the midpoint to double at the right. Play the audio in the editor to preview the effect. The diamond beside the tempo grows with the bass. Export a JSON chart before editing individual beats or enemy events, then use **Load JSON** and **Save track** to apply it. The JSON file contains no audio.

For an existing import, choose **Edit → Reanalyze audio**. Leave **Drum tempo guide** blank to follow tempo changes automatically. If you hear a different pulse, enter an approximate tempo (60–300 BPM) and reanalyze. The guide favors that tempo while beat timestamps still follow the recording. Preview the result, then **Save track** or **Cancel**. Saving replaces beat times, enemy cues and per-beat visual edits. It keeps the offset and song-wide visual settings. Export JSON first to back up custom charts.

[analysis.js](analysis.js) mixes all channels and analyzes transients and frequency bands in 5 ms frames. It estimates tempo in overlapping windows and looks for a recurring kick and snare pattern across the recording. Where that pattern is clear, it carries the pulse through quiet breaks and busy fills. Sustained changes in the drums can establish a new tempo. Breaks with weak percussion get fewer enemy cues, favoring the stronger hit of each pair. Onsets, energy, bass, treble and attack density influence cue placement and enemy selection. Sparse, syncopated and non-percussive recordings can produce missing beats or half-time sections. Tempo labels are summaries. [timeline.js](timeline.js) finds the surrounding beat times for each shot, dash and arena update.

[compose.py](compose.py) regenerates the three bundled tracks with Python, NumPy, SciPy, lameenc and Node.js. The composer supplies exact beat times to the same analyzer and passes the final mix for feature extraction. Running it overwrites the bundled audio and charts.

### Chart version 1

Use an exported chart as a template. Times and offset in the JSON file are in seconds. The editor displays offset in milliseconds.

| Field | Meaning |
| --- | --- |
| `duration`, `offset` | Song length and timing adjustment. Positive offset delays beats and cues. |
| `beats[]` | Ordered timestamps in `time`, separated by at least 75 ms. Each beat includes `energy`, `bass`, `treble`, `onset` and `density` from 0 to 1 plus a `section` label. |
| `cues[]` | Ordered enemy events with `time`, `type`, `bearing` from −2 to 2 and `depth` from 0 to 2. Set `force` to true to bypass the difficulty spacing filter. The simultaneous enemy cap still applies. |
| `bassEnvelope` | Optional `level` and `hit` arrays. Each holds `ceil(duration × 50)` values from 0 to 1, starting at song time zero. They describe sustained bass and sudden increases in bass energy. |
| `visuals` | `accent` is a six-digit hex color. `lift`, `pulse` and optional `bass` are multipliers from 0 to 2. Bass defaults to 1. Add a partial `visuals` object on any beat to override a setting for that beat. Lift blends between adjacent values. |

To add visual reactions, use the surrounding beat records and phase in `moveArena` in [arena.js](arena.js). Bass enlarges the crystals on the pillars and skyline. Strong low notes keep them extended, beats accent their size, and sudden bass hits move the fins and brighten the lights even between beats. This effect leaves the camera, collision geometry and scoring alone.

Older edits to built-in songs automatically use the bundled bass analysis when the sample count matches. Loading JSON without a `bassEnvelope` also keeps the song's existing analysis when the sample count matches. A chart with its own `bassEnvelope` always keeps it.

Older imports without detailed analysis still use per-beat bass values. For finer timing, export the old chart, reanalyze and save the track, then load the old JSON to preserve beat and cue edits.

## Art

Edit [Second Shift.blend](art/Second%20Shift.blend) in Blender 5.3.1. The characters use named pivots for rigid joints. The game animates them in [models.js](models.js) and [enemies.js](enemies.js). The studio layout is removed on export. The arena is built in [arena.js](arena.js).

[Overdrive](art/guitar.blend) is an editable collection with its pivot at the grip. [art/guitar.py](art/guitar.py) and [art/kit.py](art/kit.py) generate the hardware. To regenerate it, run `blender -b --python-exit-code 1 -P art/guitar.py`, then `blender -b --python-exit-code 1 -P art/build.py` to rebuild the studio with that collection. Both steps replace the corresponding Blender files.

From the project directory, export the saved studio with the following command.

```sh
blender -b 'art/Second Shift.blend' --python-exit-code 1 -P art/export.py
```

This writes nine standalone GLBs and [assets/models.js](assets/models.js), a flat-shaded mesh bundle that works offline. Keep the existing pivot names and custom pivot properties, use mesh children of empties and assign solid Principled BSDF materials. [art/build.py](art/build.py) rebuilds the scene from scratch and overwrites the blend file.

[Night Crew](art/night-crew.blend) contains the ten extra rigs in a separate Blender scene. To regenerate that scene from [art/staff.py](art/staff.py), run `blender -b --python-exit-code 1 -P art/staff.py`. This replaces the Blender file. To export your edits to [assets/staff-models.js](assets/staff-models.js), use the same exporter with the crew scene.

```sh
blender -b art/night-crew.blend --python-exit-code 1 -P art/export.py
```

[staff.js](staff.js) drives the same joints in combat and in both pickers. Run `python3 art/audition.py` to produce a single shareable `night-crew-standalone.html` with Three.js, the meshes, the song, its chart and the font embedded.

## Testing and packaging

Run `python3 tests/crew.py` with Playwright for recruitment, persistence, the ten attacks, music response and audio preview. Run `node tests/air.js` and `node tests/slash.js` for movement, hit detection, cover and weapon framing. Run `python3 tests/courses.py` for selection, terrain and aerial pursuit. Run `python3 tests/flight.py` to check the guitar audio and fly a timed route without enemies on each combination of arena and built-in song. Run `node tests/drums.js` to check timing against simulated grooves, syncopated rock, quiet snare breaks, short bridges and tempo changes. Run `node tests/bass.js` to test bass response to bright notes, sustained bass, silence, an offbeat kick and two loud kicks 160 ms apart. Run `python3 tests/smoke.py` with Playwright and its Chromium browser installed to check each difficulty and chart, controls, combat, stereo and variable-tempo imports, playback timing and library persistence. Run `python3 package_game.py` to rebuild the itch.io HTML5 archive. It includes the [Three.js license](THREE-LICENSE) and [Barlow Condensed license](assets/OFL.txt).
