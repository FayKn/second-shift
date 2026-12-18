# Second Shift

A desktop WebGL arena rhythm shooter for the Open-ICT game jam. Open [index.html](index.html) directly in a modern desktop browser. All music, geometry, fonts, and Three.js are local.

## Playing

Survive the length of the track. Use the radar to track flanking enemies. Pillars block movement, shots and projectiles.

| Input | Action |
| --- | --- |
| Mouse | Look around. If capture is unavailable, the cursor aims directly and the edges turn the camera. |
| Left click | Shoot. Hold for automatic fire or tap to time individual shots. |
| Right click or E | Dash in the direction of movement, or forward from rest. |
| WASD | Run in any direction. |
| Shift or C | Slide. Jump to carry momentum into the air. |
| Space | Jump. |
| Escape | Pause and adjust mouse mode, sensitivity, beat offset or music volume. |
| L | Retry mouse capture from cursor mode. |

The ring contracts around your reticle as a beat approaches. Hit a red ring for Perfect, cyan for Close. The audio clock drives scoring. A positive offset shifts the bonus window later.

| Timing | Damage | Score | Dash recharge |
| --- | ---: | ---: | ---: |
| Ordinary | 1 | 100 | 1.22 s |
| Close | 2 | 200 | 0.67 s |
| Perfect | 3 | 350 | 0.67 s |

Kill speed adds up to 200 points, falling linearly to zero three seconds after spawn. On Normal, Perfect covers 16% of a beat either side of the pulse up to 45 ms. Close extends to 32.5% up to 90 ms. Easy widens both windows by 15% and Hard narrows them by 18%. Difficulty also affects health (8, 6 or 4), movement speed of enemies, fire frequency, attack warnings and wave density.

| Enemy | HP | Counter |
| --- | ---: | --- |
| Red Runner | 2 | Strafe and hit it with a Close or Perfect shot. |
| Amber Charger | 3 | Dash sideways out of the marked lane, then fire during recovery. |
| White Shooter | 3 | Slide under its bolts or use cover. |
| Violet Drone | 2 | Aim above ground and keep moving to avoid diving shots. |
| Black Heavy | 6 | Jump over its expanding ring and land two Perfect shots. |

## Music and maps

| Track | BPM | Audio | Map |
| --- | ---: | --- | --- |
| Angel Reactor | 200 | [MP3](assets/0.mp3) | [Grid](assets/0.js) |
| Acid Relay | 230 | [MP3](assets/1.mp3) | [Grid](assets/1.js) |
| Redline 270 | 270 | [MP3](assets/2.mp3) | [Grid](assets/2.js) |

Preview starts at the first drop. A run starts from the intro. [compose.py](compose.py) synthesizes all three and generates spawn cues from the arrangement. It requires Python, NumPy, SciPy and lameenc. Running it overwrites the audio and maps. Cue rows contain beat number, bearing code from −2 to 2, distance code from 0 to 2 and section name. The game selects cues according to difficulty and section. Shot timing uses the audio clock and BPM independently of spawn cues. Automatic beat detection from arbitrary audio is still future work.

## Art

Edit [Second Shift.blend](art/Second%20Shift.blend) in Blender 4.3.2. The characters use named pivots for rigid joints. The game animates them in [models.js](models.js) and [enemies.js](enemies.js). The studio layout is removed on export. The arena is built in [arena.js](arena.js).

From the project directory, export your saved changes with the following command.

```sh
blender -b 'art/Second Shift.blend' --python-exit-code 1 -P art/export.py
```

This writes seven standalone GLBs and [assets/models.js](assets/models.js), a flat-shaded mesh bundle that works offline. Keep the existing pivot names and custom pivot properties, use mesh children of empties and assign solid Principled BSDF materials. [art/build.py](art/build.py) rebuilds the scene from scratch and overwrites the blend file.

## Testing and packaging

Run `python3 tests/smoke.py` with Playwright and its Chromium browser installed to check each difficulty and chart, controls and combat. Run `python3 package_game.py` to rebuild the itch.io HTML5 archive. It includes the [Three.js license](THREE-LICENSE) and [Barlow Condensed license](assets/OFL.txt).
