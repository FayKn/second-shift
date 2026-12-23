"""Build the 32-bar BigSoundBank practice track. Pass the original WAV as argv[1]."""

import array
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile

import offline_audio

ROOT = Path(__file__).resolve().parent
RATE, BPM, COUNT = 44100, 120, 128


def ffmpeg(*args):
    return subprocess.check_output(
        [os.environ.get("FFMPEG", "ffmpeg"), "-v", "error", *args]
    )


def measured_pcm(path):
    raw = ffmpeg("-i", path, "-ac", "1", "-ar", str(RATE), "-f", "s16le", "-")
    samples = array.array("h", raw)
    if sys.byteorder != "little":
        samples.byteswap()
    step = RATE * 60 // BPM
    if len(samples) != step * COUNT:
        raise ValueError(f"{path} should last exactly 64 seconds")
    # Verify a transient within 1 ms of every beat, with silence between clicks.
    for i in range(COUNT):
        beat = samples[i * step : (i + 1) * step]
        if max(map(abs, beat[: RATE // 1000])) < 1000 or max(map(abs, beat[step // 2 :])) > 655:
            raise ValueError(f"Unexpected click timing at beat {i + 1} of {path}")
    return array.array("f", (s / 32768 for s in samples)).tobytes()


def build(source):
    measured_pcm(source)
    with tempfile.TemporaryDirectory() as work:
        mp3 = Path(work) / "3.mp3"
        ffmpeg(
            "-i", source, "-c:a", "libmp3lame", "-b:a", "128k",
            "-compression_level", "2", "-write_xing", "1", "-id3v2_version", "0", mp3,
        )
        chart = json.loads(subprocess.check_output(
            ["node", ROOT / "analysis.js", str(RATE), str(BPM), str(COUNT)],
            input=measured_pcm(mp3),
        ))
        # Assign drum roles to real clicks so each enemy can practice its pattern.
        times = [float(b["time"]) for b in chart["beats"]]
        chart["percussion"] = {
            "kick": [[times[i], 1.0 if i % 4 == 0 else 0.85] for i in range(0, COUNT, 2)],
            "snare": [[t, 1.0] for t in times[1::2]],
            "hat": [[t, 1.0 if i % 4 == 0 else 0.7] for i, t in enumerate(times)],
        }
        track = {"name": "Metronome 120", "bpm": BPM, "offset": 0, "chart": chart}
        (ROOT / "assets/3.mp3").write_bytes(mp3.read_bytes())
        (ROOT / "assets/3.js").write_text("tracks.push(" + json.dumps(track) + ")\n")
    offline_audio.build()


if __name__ == "__main__":
    build(sys.argv[1])
