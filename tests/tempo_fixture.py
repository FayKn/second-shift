"""Generate a repeatable 30-second mono WAV fixture for tempo/beat importer tests.

Sections:
  0-10 s: 120 BPM, first kick at 0.1 s (warm timbre, moderate loudness)
 10-20 s: 180 BPM, first kick at 10.1 s (punchy timbre, loud with a quieter phrase)
 20-30 s: 240 BPM, first kick at 20.1 s (bright timbre, high loudness)
"""
from __future__ import annotations

import argparse
from array import array
import math
import os
from pathlib import Path
import random
import sys
import wave

SAMPLE_RATE = 22050
DURATION = 30.0
TAU = math.tau

# (start_s, end_s, bpm, first_kick_s)
SECTIONS = (
    (0.0, 10.0, 120.0, 0.1),
    (10.0, 20.0, 180.0, 10.1),
    (20.0, 30.0, 240.0, 20.1),
)


def _fade_tail(samples: list[float], fade_samples: int) -> list[float]:
    n = min(fade_samples, len(samples))
    if n > 0:
        offset = len(samples) - n
        for i in range(n):
            samples[offset + i] *= 1.0 - (i + 1) / n
    return samples


def _finish_voice(samples: list[float], fade_samples: int) -> list[float]:
    _fade_tail(samples, fade_samples)
    peak = max((abs(s) for s in samples), default=0.0)
    if peak > 0.0:
        inv = 1.0 / peak
        for i in range(len(samples)):
            samples[i] *= inv
    return samples


def _kick(
    duration: float,
    f_start: float,
    f_end: float,
    sweep_rate: float,
    decay: float,
    drive: float,
    click_gain: float,
    rng: random.Random,
) -> list[float]:
    n = int(round(duration * SAMPLE_RATE))
    norm = math.tanh(drive) if drive > 1.0 else 1.0
    out = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        phase = TAU * (
            f_end * t
            + ((f_start - f_end) / sweep_rate) * (1.0 - math.exp(-sweep_rate * t))
        )
        body = math.sin(phase) + 0.16 * math.sin(2.0 * phase)
        if drive > 1.0:
            body = math.tanh(body * drive) / norm
        attack = t / 0.0012 if t < 0.0012 else 1.0
        env = attack * math.exp(-decay * t)
        click = 0.0
        if click_gain > 0.0 and t < 0.012:
            noise = rng.uniform(-1.0, 1.0)
            click = (
                click_gain
                * (0.55 * noise + 0.45 * math.sin(TAU * 1850.0 * t))
                * math.exp(-420.0 * t)
            )
        out[i] = body * env + click
    return _finish_voice(out, int(0.005 * SAMPLE_RATE))


def _rim(duration: float, rng: random.Random) -> list[float]:
    n = int(round(duration * SAMPLE_RATE))
    out = [0.0] * n
    prev = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        raw = rng.uniform(-1.0, 1.0)
        hp = raw - 0.85 * prev
        prev = raw
        attack = t / 0.001 if t < 0.001 else 1.0
        tone = 0.65 * math.sin(TAU * 430.0 * t) + 0.45 * math.sin(TAU * 885.0 * t)
        out[i] = attack * (tone * math.exp(-58.0 * t) + 0.25 * hp * math.exp(-120.0 * t))
    return _finish_voice(out, int(0.004 * SAMPLE_RATE))


def _snare(duration: float, tone_hz: float, bright: float, rng: random.Random) -> list[float]:
    n = int(round(duration * SAMPLE_RATE))
    out = [0.0] * n
    prev = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        raw = rng.uniform(-1.0, 1.0)
        hp = raw - bright * prev
        prev = raw
        attack = t / 0.001 if t < 0.001 else 1.0
        phase = TAU * (tone_hz * t + (60.0 / 95.0) * (1.0 - math.exp(-95.0 * t)))
        body = math.sin(phase) * math.exp(-42.0 * t)
        snap = hp * (math.exp(-34.0 * t) + 0.45 * math.exp(-190.0 * t))
        out[i] = attack * (0.48 * body + 0.55 * snap)
    return _finish_voice(out, int(0.004 * SAMPLE_RATE))


def _hat(duration: float, decay: float, rng: random.Random) -> list[float]:
    n = int(round(duration * SAMPLE_RATE))
    out = [0.0] * n
    prev = 0.0
    for i in range(n):
        t = i / SAMPLE_RATE
        raw = rng.uniform(-1.0, 1.0)
        hp = raw - 0.92 * prev
        prev = raw
        attack = t / 0.0008 if t < 0.0008 else 1.0
        metal = (
            math.sin(TAU * 3120.0 * t)
            + math.sin(TAU * 4680.0 * t)
            + math.sin(TAU * 6290.0 * t)
        ) / 3.0
        out[i] = attack * (0.72 * hp + 0.28 * metal) * math.exp(-decay * t)
    return _finish_voice(out, int(0.003 * SAMPLE_RATE))


def _chord_stab(duration: float, freqs: tuple[float, ...], decay: float) -> list[float]:
    n = int(round(duration * SAMPLE_RATE))
    out = [0.0] * n
    scale = 1.0 / len(freqs)
    for i in range(n):
        t = i / SAMPLE_RATE
        attack = t / 0.004 if t < 0.004 else 1.0
        val = 0.0
        for f in freqs:
            p = TAU * f * t
            val += math.sin(p) + 0.2 * math.sin(2.0 * p)
        out[i] = val * scale * attack * math.exp(-decay * t)
    return _finish_voice(out, int(0.008 * SAMPLE_RATE))


def _fm_stab(
    duration: float,
    freq: float,
    mod_ratio: float,
    mod_index: float,
    decay: float,
) -> list[float]:
    n = int(round(duration * SAMPLE_RATE))
    out = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        attack = t / 0.002 if t < 0.002 else 1.0
        idx = mod_index * math.exp(-18.0 * t)
        p = TAU * freq * t
        val = math.sin(p + idx * math.sin(mod_ratio * p)) + 0.28 * math.sin(2.0 * p)
        out[i] = val * 0.78 * attack * math.exp(-decay * t)
    return _finish_voice(out, int(0.006 * SAMPLE_RATE))


def _mix(buf: list[float], voice: list[float], start_s: float, gain: float) -> None:
    start = int(round(start_s * SAMPLE_RATE))
    if start >= len(buf):
        return
    end = min(len(buf), start + len(voice))
    for i in range(end - start):
        buf[start + i] += voice[i] * gain


def _render_signal() -> list[float]:
    rng = random.Random(20261218)
    total_samples = int(round(DURATION * SAMPLE_RATE))
    buf = [0.0] * total_samples

    # Section 1 (0-10 s, 120 BPM): warm deep kick, woody rim, soft chords, moderate level.
    kick_warm = _kick(0.19, 155.0, 58.0, 68.0, 21.0, 1.15, 0.08, rng)
    rim_warm = _rim(0.08, rng)
    warm_chords = [
        _chord_stab(0.28, (220.0, 261.63, 329.63), 10.0),
        _chord_stab(0.28, (174.61, 220.0, 261.63), 10.0),
        _chord_stab(0.28, (196.0, 246.94, 293.66), 10.0),
        _chord_stab(0.28, (164.81, 196.0, 246.94), 10.0),
    ]
    period_1 = 60.0 / 120.0
    for k in range(20):
        t = 0.1 + k * period_1
        _mix(buf, kick_warm, t, 0.50)
        if k % 2 == 1:
            _mix(buf, rim_warm, t, 0.14)
        if k % 4 == 0:
            _mix(buf, warm_chords[(k // 4) % len(warm_chords)], t, 0.10)

    # Section 2 (10-20 s, 180 BPM): punchy driven kick, snappy snare, FM pulse;
    # beats 12..19 (14.1-16.77 s) form a quieter breakdown phrase with audible beats.
    kick_punch = _kick(0.15, 215.0, 64.0, 90.0, 24.0, 2.0, 0.24, rng)
    kick_quiet = _kick(0.13, 175.0, 60.0, 80.0, 26.0, 1.15, 0.18, rng)
    snare_mid = _snare(0.11, 205.0, 0.80, rng)
    hat_quiet = _hat(0.035, 120.0, rng)
    mid_stabs = [
        _fm_stab(0.15, 261.63, 2.0, 1.9, 15.0),
        _fm_stab(0.15, 293.66, 2.0, 1.9, 15.0),
        _fm_stab(0.15, 329.63, 2.0, 1.9, 15.0),
        _fm_stab(0.15, 246.94, 2.0, 1.9, 15.0),
    ]
    period_2 = 60.0 / 180.0
    for k in range(30):
        t = 10.1 + k * period_2
        if 12 <= k < 20:
            _mix(buf, kick_quiet, t, 0.25)
            if k % 2 == 1:
                _mix(buf, hat_quiet, t, 0.08)
        else:
            boost = 1.0 if k < 12 else 1.04
            _mix(buf, kick_punch, t, 0.62 * boost)
            if k % 2 == 1:
                _mix(buf, snare_mid, t, 0.24 * boost)
            if k % 2 == 0:
                _mix(buf, mid_stabs[(k // 2) % len(mid_stabs)], t, 0.15 * boost)

    # Section 3 (20-30 s, 240 BPM): fast bright kick, crisp snare & metallic hat, high level.
    kick_bright = _kick(0.12, 270.0, 72.0, 115.0, 28.0, 2.6, 0.36, rng)
    snare_bright = _snare(0.09, 250.0, 0.92, rng)
    hat_bright = _hat(0.045, 85.0, rng)
    bright_stabs = [
        _fm_stab(0.11, 523.25, 3.01, 2.4, 18.0),
        _fm_stab(0.11, 587.33, 3.01, 2.4, 18.0),
        _fm_stab(0.11, 659.25, 3.01, 2.4, 18.0),
        _fm_stab(0.11, 783.99, 3.01, 2.4, 18.0),
    ]
    period_3 = 60.0 / 240.0
    for k in range(40):
        t = 20.1 + k * period_3
        _mix(buf, kick_bright, t, 0.67)
        _mix(buf, hat_bright, t, 0.14)
        if k % 2 == 1:
            _mix(buf, snare_bright, t, 0.24)
        if k % 4 == 0:
            _mix(buf, bright_stabs[(k // 4) % len(bright_stabs)], t, 0.17)

    _fade_tail(buf, int(0.01 * SAMPLE_RATE))
    return buf


def make_fixture(path: str | os.PathLike[str]) -> Path:
    """Write the deterministic 30-second mono WAV test fixture to `path`."""
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    samples = _render_signal()
    pcm = array(
        "h",
        (int(round(max(-1.0, min(1.0, s)) * 32767.0)) for s in samples),
    )
    if sys.byteorder != "little":
        pcm.byteswap()
    with wave.open(str(out_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SAMPLE_RATE)
        wf.writeframes(pcm.tobytes())
    return out_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Generate a 30-second multi-tempo mono WAV test fixture."
    )
    parser.add_argument("output", help="Output WAV file path")
    args = parser.parse_args(argv)
    make_fixture(args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
