"""Bundle the offline web build with index.html at the archive root."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parent
files = [
    'index.html',
    'menu.css',
    'models.js',
    'assets/player-models.js',
    'player-mesh.js',
    'players.js',
    'courses.js',
    'office.js',
    'assets/office-models.js',
    'arena.js',
    'game.js',
    'controls.js',
    'library.js',
    'osu-import.js',
    'beat-audio.js',
    'assets/offline-audio.js',
    'timeline.js',
    'attacks.js',
    'analysis.js',
    'chart-view.js',
    'beat-display.js',
    'weapons.js',
    'enemies.js',
    'three.min.js',
    'THREE-LICENSE',
    'assets/title.ttf',
    'assets/OFL.txt',
    'assets/models.js',
    'assets/staff-models.js',
    'staff.js',
    'crew-board.js',
    'modifiers.js',
    'roster.js',
    'crew.css',
    'night-crew.html',
]
files += [f'assets/{i}.{ext}' for i in range(4) for ext in ('js', 'mp3')]
files += [f'assets/map{i}.jpg' for i in range(3)]
with ZipFile(root / 'second-shift.zip', 'w', compression=ZIP_DEFLATED) as archive:
    for name in files:
        archive.write(root / name, name)
