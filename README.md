# Second Shift

A desktop WebGL rhythm shooter for the Open-ICT game jam. Open [index.html](index.html) directly in a modern desktop browser. All music, geometry, fonts, and Three.js are local.

Move with WASD, sprint with Shift, aim with the mouse, fire with left click and pause with Escape. If mouse capture is blocked, hold the right button to look around or use the arrow keys. Space also fires.

Survive until the track ends. Runners cost one of six health points on contact. Use the radar to track flanking enemies. Pillars block movement and shots.

| Hit | Damage | Score |
| --- | ---: | ---: |
| Ordinary | 1 | 100 |
| Within 90 ms of a beat | 2 | 300 |

Each runner has two health points. Kill speed adds up to 200 points, falling linearly to zero three seconds after spawn. The reticle and beat indicator turn red during the bonus window.

## Art

Edit [Second Shift.blend](art/Second%20Shift.blend) in Blender 4.3.2. The runner uses named parent objects for joint pivots. The game animates them in [models.js](models.js). The weapon and clock have display transforms in the studio scene that are removed on export. The arena is built in [arena.js](arena.js).

From the project directory, export your saved changes with the following command.

```sh
blender -b 'art/Second Shift.blend' --python-exit-code 1 -P art/export.py
```

This writes three standalone GLBs and [assets/models.js](assets/models.js), a flat-shaded mesh bundle that works offline. Keep the existing pivot names, use mesh children of empties and assign solid Principled BSDF materials. [art/build.py](art/build.py) rebuilds the original scene from scratch and overwrites the blend file.

## Music and maps

| Track | BPM | Audio | Map |
| --- | ---: | --- | --- |
| Glass Circuit | 110 | [MP3](assets/0.mp3) | [Grid](assets/0.js) |
| Night Drive | 128 | [MP3](assets/1.mp3) | [Grid](assets/1.js) |
| Terminal Rush | 150 | [MP3](assets/2.mp3) | [Grid](assets/2.js) |

Each track runs for 128 beats. [compose.py](compose.py) synthesizes all three and generates their spawn cues from the arrangement. It requires Python, NumPy and lameenc. Running it overwrites the audio and maps. Cue rows contain the beat number, bearing code from −2 to 2, and distance code from 0 to 2. The game schedules waves from these cues, with additional odd beats active from beat 96. Shot timing uses the audio clock and BPM independently of spawn cues. Automatic beat detection from arbitrary audio is still future work.

## Packaging

Run `python3 package_game.py` to rebuild the itch.io HTML5 archive. It includes the [Three.js license](THREE-LICENSE) and [Barlow Condensed license](assets/OFL.txt).
