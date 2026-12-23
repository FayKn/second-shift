"""Bundle both audition pages for file://, with no server or network dependency."""

import base64
import json
import struct
import wave
from pathlib import Path

base = Path(__file__).resolve().parent


def uri(path):
    f = base / path
    kind = {
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".webp": "image/webp",
        ".jpg": "image/jpeg",
    }[f.suffix]
    return f"data:{kind};base64," + base64.b64encode(f.read_bytes()).decode()


def waveform(path):
    with wave.open(str(base / path)) as f:
        assert f.getsampwidth() == 2 and f.getnchannels() == 1
        n = f.getnframes()
        samples = struct.unpack(f"<{n}h", f.readframes(n))
        return {
            "ms": round(1000 * n / f.getframerate()),
            "peaks": [
                max(map(abs, samples[n * i // 44 : n * (i + 1) // 44]), default=0)
                for i in range(44)
            ],
        }


def page(name, data):
    text = (base / (name + ".in.html")).read_text()
    if text.count("EMBEDDED_MEDIA") != 1:
        raise ValueError(f"{name} requires exactly one media placeholder")
    (base / (name + ".html")).write_text(
        text.replace("EMBEDDED_MEDIA", json.dumps(data, separators=(",", ":")))
    )


page(
    "players",
    {
        "menu": uri("menu.jpg"),
        "portraits": [
            [uri(f"portraits/{i:02}-{j}.webp") for j in range(2)] for i in range(1, 11)
        ],
    },
)
page(
    "sounds",
    [
        {
            "wav": uri(f"sounds/{c}.wav"),
            "mp3": uri(f"sounds/{c}.mp3"),
            **waveform(f"sounds/{c}.wav"),
        }
        for c in "ABCDEFGHI"
    ],
)
