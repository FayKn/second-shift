"""Make a single shareable HTML file with the same meshes, track and code as the game."""

import re
from base64 import b64encode
from pathlib import Path

root = Path(__file__).resolve().parents[1]


def read(name):
    return (root / name).read_text()


def embed(name, mimetype):
    return 'data:' + mimetype + ';base64,' + b64encode((root / name).read_bytes()).decode()


def include_script(match):
    code = read(match.group(1)).replace('</script', '<\\/script')
    return '<script>\n' + code + '\n</script>'


html = read('night-crew.html')
html = html.replace('<link rel="stylesheet" href="crew.css">', '<style>' + read('crew.css') + '</style>')
html = html.replace('assets/title.ttf', embed('assets/title.ttf', 'font/ttf'))
html = html.replace('assets/0.mp3', embed('assets/0.mp3', 'audio/mpeg'))
html = re.sub(r'<script src="([^"]+)"></script>', include_script, html)
html += '\n<!--\n' + read('THREE-LICENSE') + '\n' + read('assets/OFL.txt') + '\n-->\n'
(root / 'night-crew-standalone.html').write_text(html)
