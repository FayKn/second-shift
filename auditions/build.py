"""Bundle both audition pages for file://, with no server or network dependency."""

import base64
import json
import os
import subprocess
import sys
from pathlib import Path

base = Path(__file__).resolve().parent


def uri(path):
    f = base / path
    kind = {
        ".mp3": "audio/mpeg",
        ".webp": "image/webp",
        ".jpg": "image/jpeg",
    }[f.suffix]
    return f"data:{kind};base64," + base64.b64encode(f.read_bytes()).decode()


def excerpt(i):
    # Include the transition from a drop through the break to the next build.
    track = base.parent / "assets" / str(i)
    text = track.with_suffix(".js").read_text()
    song = json.loads(text[text.index("{") : text.rindex("}") + 1])
    beats = song["chart"]["beats"]
    start, end = beats[80]["time"], beats[144]["time"]
    clip = base / "loops" / f"{i}.mp3"
    if "--clips" in sys.argv:
        clip.parent.mkdir(exist_ok=True)
        subprocess.run(
            [
                os.environ.get("FFMPEG", "ffmpeg"),
                "-v",
                "error",
                "-y",
                "-ss",
                str(start),
                "-i",
                track.with_suffix(".mp3"),
                "-t",
                str(end - start),
                "-c:a",
                "libmp3lame",
                "-b:a",
                "128k",
                clip,
            ],
            check=True,
        )
    return {
        "name": song["name"],
        "bpm": song["bpm"],
        "duration": end - start,
        "beats": [round(b["time"] - start, 5) for b in beats[80:144]],
        "energy": [b["energy"] for b in beats[80:144]],
        "audio": uri(clip),
    }


def page(name, data):
    text = (base / (name + ".in.html")).read_text()
    if name == "sounds":
        assert text.count("/*REPLAY_ENGINE*/") == 1
        engine = (base.parent / "beat-audio.js").read_text() + (
            base / "replay.js"
        ).read_text()
        text = text.replace("/*REPLAY_ENGINE*/", engine + (base / "output.js").read_text())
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
page("sounds", [excerpt(i) for i in range(3)])
