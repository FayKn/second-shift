"""Supply the original MP3 bytes to Web Audio where file:// forbids fetch."""

import base64
import json
from pathlib import Path


def build():
    assets = Path(__file__).parent / "assets"
    audio = [
        base64.b64encode((assets / f"{i}.mp3").read_bytes()).decode() for i in range(3)
    ]
    (assets / "offline-audio.js").write_text(
        "const offlineAudio = " + json.dumps(audio) + "\n"
    )


if __name__ == "__main__":
    build()
