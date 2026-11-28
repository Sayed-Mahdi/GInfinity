"""Compose the background music and sound effects for the promo video, in code.

Everything here is synthesised from scratch (no samples), so the audio is original and yours to
use anywhere. It's timed to the scenes in src/timing.ts:

  0 s    pad swells in with the logo          8 s   beat starts with the dashboard
  4 s    arpeggio + bass join                 ~37 s  breakdown while G answers
  42.5 s beat returns (themes)                51 s  riser into the call to action
  54.5 s final chord rings out

Needs numpy + soundfile (pip install numpy soundfile) and ffmpeg for MP3:
    python tools/make_sound.py
Writes public/audio/music.mp3 and public/audio/sfx/*.mp3.
    python tools/make_sound.py --story      # also the 2-minute story score (public/audio/story-music.mp3)
"""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

SR = 44100
BPM = 120
BEAT = 60 / BPM
BAR = 4 * BEAT                     # 2 seconds
LENGTH = 60.0
OUT = Path("public/audio")
rng = np.random.default_rng(7)     # fixed seed: same result every run


# ---------------------------------------------------------------- building blocks
def midi(n: float) -> float:
    return 440.0 * 2 ** ((n - 69) / 12)


def t_axis(dur: float) -> np.ndarray:
    return np.arange(int(dur * SR)) / SR


def adsr(n: int, a: float, d: float, s: float, r: float) -> np.ndarray:
    a_n, d_n, r_n = int(a * SR), int(d * SR), int(r * SR)
    s_n = max(0, n - a_n - d_n - r_n)
    env = np.concatenate([np.linspace(0, 1, a_n, endpoint=False), np.linspace(1, s, d_n, endpoint=False),
                          np.full(s_n, s), np.linspace(s, 0, r_n)])
    return np.pad(env, (0, max(0, n - len(env))))[:n]


def lowpass(x: np.ndarray, cutoff) -> np.ndarray:
    """One-pole low-pass; cutoff may be a number or a per-sample array (filter sweeps)."""
    c = np.broadcast_to(np.asarray(cutoff, dtype=float), x.shape[:1])
    alpha = 1 - np.exp(-2 * np.pi * c / SR)
    y = np.empty_like(x)
    acc = np.zeros(x.shape[1:]) if x.ndim > 1 else 0.0
    for i in range(len(x)):          # fast enough for these lengths
        acc = acc + alpha[i] * (x[i] - acc)
        y[i] = acc
    return y


def lp_fast(x: np.ndarray, cutoff: float) -> np.ndarray:
    """Static low-pass via FFT (used for long signals)."""
    spec = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    resp = 1 / np.sqrt(1 + (f / cutoff) ** 4)       # gentle 2nd-order-like slope
    return np.fft.irfft(spec * (resp[:, None] if x.ndim > 1 else resp), n=len(x), axis=0)


def hp_fast(x: np.ndarray, cutoff: float) -> np.ndarray:
    spec = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    resp = 1 / np.sqrt(1 + (cutoff / np.maximum(f, 1e-3)) ** 4)
    return np.fft.irfft(spec * (resp[:, None] if x.ndim > 1 else resp), n=len(x), axis=0)


def saw(freq: float, t: np.ndarray, harmonics: int = 14) -> np.ndarray:
    """Band-limited sawtooth (additive), soft and warm."""
    out = np.zeros_like(t)
    for k in range(1, harmonics + 1):
        if freq * k > 9000:
            break
        out += np.sin(2 * np.pi * freq * k * t + k * 0.7) / k
    return out * 0.55


def reverb(x: np.ndarray, seconds: float = 2.2, wet: float = 0.28) -> np.ndarray:
    """Stereo convolution reverb with a synthetic decaying-noise impulse response."""
    n = int(seconds * SR)
    decay = np.exp(-np.linspace(0, 7, n))
    ir = rng.standard_normal((n, 2)) * decay[:, None]
    ir = lp_fast(ir, 5000)
    ir /= np.sqrt((ir ** 2).sum(axis=0))
    size = 1 << int(np.ceil(np.log2(len(x) + n)))
    X = np.fft.rfft(x, size, axis=0)
    out = np.fft.irfft(X * np.fft.rfft(ir, size, axis=0), size, axis=0)[: len(x)]
    return x * (1 - wet) + out * wet * 1.6


def place(track: np.ndarray, sound: np.ndarray, at: float, gain: float = 1.0) -> None:
    i = int(at * SR)
    if i >= len(track):
        return
    s = sound[: len(track) - i]
    if s.ndim == 1:
        s = np.stack([s, s], axis=1)
    track[i:i + len(s)] += s * gain


def pan(mono: np.ndarray, p: float) -> np.ndarray:
    """p = -1 (left) .. 1 (right), equal-power."""
    a = (p + 1) * np.pi / 4
    return np.stack([mono * np.cos(a), mono * np.sin(a)], axis=1)


# ---------------------------------------------------------------- instruments
def pad_chord(notes, dur, bright=1.0) -> np.ndarray:
    t = t_axis(dur)
    out = np.zeros((len(t), 2))
    for j, n in enumerate(notes):
        for det, p in ((-0.09, -0.7), (0.0, 0.0), (0.09, 0.7)):        # three detuned voices, spread wide
            out += pan(saw(midi(n + det), t), p * (0.5 + 0.1 * j))
    out *= adsr(len(t), 0.6, 0.4, 0.85, 0.7)[:, None]
    return lp_fast(out, 1400 * bright) * 0.06


def bell(n, dur=1.2) -> np.ndarray:
    """Soft FM bell / pluck for the arpeggio."""
    t = t_axis(dur)
    f = midi(n)
    index = 1.6 * np.exp(-t * 7)
    tone = np.sin(2 * np.pi * f * t + index * np.sin(2 * np.pi * f * 2 * t))
    return tone * np.exp(-t * 3.2) * adsr(len(t), 0.004, 0.05, 1, 0.05) * 0.18


def sub(n, dur) -> np.ndarray:
    t = t_axis(dur)
    x = np.sin(2 * np.pi * midi(n) * t) + 0.25 * np.sin(2 * np.pi * midi(n) * 2 * t)
    return np.tanh(x * 1.3) * adsr(len(t), 0.02, 0.2, 0.8, 0.25) * 0.26


def kick() -> np.ndarray:
    t = t_axis(0.45)
    freq = 45 + 85 * np.exp(-t * 28)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t * 7.5)
    click = rng.standard_normal(len(t)) * np.exp(-t * 300) * 0.15
    return np.tanh((body + click) * 1.6) * 0.55


def hat(open_: bool = False) -> np.ndarray:
    t = t_axis(0.25 if open_ else 0.06)
    noise = hp_fast(rng.standard_normal(len(t)), 7000)
    return lp_fast(noise, 11000) * np.exp(-t * (14 if open_ else 70)) * 0.07   # soft, so it never fights the voice


def snare() -> np.ndarray:
    t = t_axis(0.35)
    tone = np.sin(2 * np.pi * 185 * t) * np.exp(-t * 22)
    noise = lp_fast(hp_fast(rng.standard_normal(len(t)), 1500), 7000) * np.exp(-t * 16)
    return (tone * 0.5 + noise * 0.6) * 0.32


# ---------------------------------------------------------------- the track
# Fmaj9 → Em7 → Am9 → G6, one chord per bar (2 s).
CHORDS = [[53, 57, 60, 64, 67], [52, 55, 59, 62, 67], [57, 60, 64, 67, 71], [55, 59, 62, 64, 67]]
ROOTS = [41, 40, 45, 43]
ARP = [0, 2, 1, 3, 2, 4, 3, 1]          # chord-tone order, 8th notes
FINAL_AT = 54.5                          # outro starts (frame 1635)
BREAK = (36.0, 42.0)                     # breakdown under G AI


def music() -> np.ndarray:
    track = np.zeros((int(LENGTH * SR) + SR * 3, 2))
    side = np.ones(len(track))           # sidechain: pads dip on each kick
    bars = int(FINAL_AT // BAR) + 1
    for b in range(bars):
        start = b * BAR
        if start >= FINAL_AT:
            break
        ci = b % 4
        dur = min(BAR, FINAL_AT - start)
        in_break = BREAK[0] <= start < BREAK[1]
        bright = 0.35 + 0.65 * min(1, start / 8) if start < 8 else (0.55 if in_break else 1.0)
        place(track, pad_chord(CHORDS[ci], dur + 0.7, bright), start, 1.0)
        if start >= 4:                                     # arpeggio + bass from 4 s
            for k in range(8):
                at = start + k * BEAT / 2
                if at >= FINAL_AT:
                    break
                note = CHORDS[ci][ARP[k]] + 12
                place(track, pan(bell(note), 0.35 * np.sin(k)), at, 0.55 if in_break else 0.8)
            if not in_break:
                place(track, sub(ROOTS[ci], dur), start)
        if start >= 8 and not in_break:                    # beat from 8 s (half-time feel)
            for beat in range(4):
                at = start + beat * BEAT
                if at >= FINAL_AT:
                    break
                if beat in (0, 2) or (beat == 3 and b % 2):
                    place(track, kick(), at, 1.0 if beat != 3 else 0.6)
                    i = int(at * SR)
                    duck = 1 - 0.45 * np.exp(-np.arange(int(0.3 * SR)) / (0.08 * SR))
                    side[i:i + len(duck)] = np.minimum(side[i:i + len(duck)], duck)
                if beat == 2:
                    place(track, snare(), at, 0.9)
                for half in (0, 0.5):                      # 8th-note hats
                    place(track, pan(hat(open_=(half == 0.5 and beat == 3)), 0.3), at + half * BEAT, 0.9 if half else 0.5)
        elif in_break:                                     # just soft hats in the breakdown
            for k in range(8):
                place(track, pan(hat(), -0.3), start + k * BEAT / 2, 0.35)

    # snare roll building into the final chord
    for k in range(16):
        at = FINAL_AT - 2.0 + k * 0.125
        place(track, snare(), at, 0.15 + 0.5 * k / 16)

    # final chord: wide, bright, rings out
    final = pad_chord([41, 53, 57, 60, 64, 67, 72], 5.5, 1.3) * 1.4
    place(track, final, FINAL_AT)
    for k, n in enumerate([72, 76, 79, 84]):
        place(track, pan(bell(n, 2.5), [-0.5, 0.5, -0.2, 0.3][k]), FINAL_AT + k * 0.09, 0.9)
    place(track, sub(29, 4.0), FINAL_AT, 1.3)

    track *= side[:, None] ** 0.8
    track = reverb(track, 2.4, 0.3)[: int(LENGTH * SR)]
    fade = np.ones(len(track))
    fade[-int(1.5 * SR):] = np.linspace(1, 0, int(1.5 * SR))
    fade[: int(0.05 * SR)] = np.linspace(0, 1, int(0.05 * SR))
    track *= fade[:, None]
    return track / np.max(np.abs(track)) * 0.89


# ---------------------------------------------------------------- sound effects
def sfx() -> dict[str, np.ndarray]:
    fx = {}
    # whoosh: band of noise sweeping up then down, panning left → right
    t = t_axis(0.7)
    env = np.sin(np.pi * np.clip(t / 0.7, 0, 1)) ** 2
    noise = rng.standard_normal(len(t))
    sweep = 400 + 3200 * np.sin(np.pi * t / 0.7)
    w = lowpass(hp_fast(noise, 250), sweep) * env
    p = np.linspace(-0.8, 0.8, len(t))
    fx["whoosh"] = np.stack([w * np.cos((p + 1) * np.pi / 4), w * np.sin((p + 1) * np.pi / 4)], axis=1) * 0.9

    # pop: soft UI "bloop"
    t = t_axis(0.18)
    f = 620 + 520 * np.exp(-t * 40)
    fx["pop"] = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 26) * 0.6

    # typing: soft keyboard clicks over 1.6 s
    typing = np.zeros(int(1.7 * SR))
    at = 0.0
    while at < 1.55:
        c = t_axis(0.02)
        click = lp_fast(rng.standard_normal(len(c)), 3500) * np.exp(-c * 260) * rng.uniform(0.5, 1.0)
        i = int(at * SR)
        typing[i:i + len(click)] += click
        at += rng.uniform(0.06, 0.12)
    fx["typing"] = typing * 0.7

    # counter: quick rising blips while $353.64 counts up
    count = np.zeros(int(1.8 * SR))
    for k in range(14):
        c = t_axis(0.05)
        blip = np.sin(2 * np.pi * (900 + k * 60) * c) * np.exp(-c * 70)
        i = int((k * 0.11) * SR)
        count[i:i + len(blip)] += blip * (0.4 + 0.4 * k / 14)
    fx["counter"] = count * 0.5

    # shimmer: high bell arpeggio for the logo
    shim = np.zeros((int(2.8 * SR), 2))
    for k, n in enumerate([76, 79, 83, 88, 91]):
        place(shim, pan(bell(n, 2.2), [-0.6, 0.4, -0.2, 0.6, 0.0][k]), k * 0.07, 1.6)
    fx["shimmer"] = reverb(shim, 2.0, 0.45)

    # riser: noise + tone climbing into the final hit (3.5 s)
    t = t_axis(3.5)
    env = (t / 3.5) ** 2.2
    tone = np.sin(2 * np.pi * np.cumsum(180 + 900 * (t / 3.5) ** 2) / SR) * 0.25
    rise = (lowpass(rng.standard_normal(len(t)), 300 + 6000 * (t / 3.5) ** 2) + tone) * env
    fx["riser"] = pan(rise, 0) * 0.9

    # impact: deep boom + air for the final call to action
    t = t_axis(2.2)
    boom = np.sin(2 * np.pi * np.cumsum(34 + 50 * np.exp(-t * 6)) / SR) * np.exp(-t * 2.2)
    air = lp_fast(rng.standard_normal(len(t)), 900) * np.exp(-t * 4) * 0.5
    fx["impact"] = reverb(pan(np.tanh((boom + air) * 1.4), 0), 2.0, 0.35) * 0.9

    return {k: v / np.max(np.abs(v)) * 0.89 for k, v in fx.items()}


def write_mp3(path: Path, audio: np.ndarray) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    wav = path.with_suffix(".wav")
    sf.write(wav, audio, SR)
    if shutil.which("ffmpeg"):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "2", str(path)], check=True)
        wav.unlink()
        print("wrote", path)
    else:
        print("ffmpeg not found; wrote", wav, "(set the .wav names in src/sfx.ts / config.ts)")


# ---------------------------------------------------------------- story: energetic 120 BPM electronic pop
def story_sfx() -> dict[str, np.ndarray]:
    fx = {}
    t = t_axis(0.6)   # notification "ding"
    ding = (np.sin(2 * np.pi * 1318.5 * t) + 0.5 * np.sin(2 * np.pi * 1975.5 * t)) * np.exp(-t * 9)
    fx["notif"] = ding * adsr(len(t), 0.003, 0.05, 1, 0.05) * 0.5
    t = t_axis(0.08)  # mouse click / tap
    fx["click"] = (lp_fast(rng.standard_normal(len(t)), 6000) * np.exp(-t * 300) + np.sin(2 * np.pi * 220 * t) * np.exp(-t * 80) * 0.6) * 0.7
    t = t_axis(0.5)   # glitch stutter
    g = rng.standard_normal(len(t)) * (np.sin(2 * np.pi * 24 * t) > 0) * np.exp(-t * 4)
    g = np.round(g * 4) / 4 + np.sign(np.sin(2 * np.pi * 110 * t)) * 0.3 * np.exp(-t * 6)
    fx["glitch"] = pan(lp_fast(g, 7000), 0) * 0.8
    t = t_axis(0.25)  # camera shutter
    fx["camera"] = lp_fast(rng.standard_normal(len(t)), 7000) * (np.exp(-t * 120) + 0.7 * np.exp(-np.maximum(0, t - 0.09) * 140) * (t > 0.09)) * 0.8
    t = t_axis(1.4)   # hit: punchy kick + clap + bright crash, for drops
    body = np.sin(2 * np.pi * np.cumsum(48 + 140 * np.exp(-t * 30)) / SR) * np.exp(-t * 5)
    crash = hp_fast(rng.standard_normal(len(t)), 5000) * np.exp(-t * 3.5) * 0.35
    layer = np.zeros(len(t))
    cl = clap()
    layer[: len(cl)] = cl
    fx["hit"] = reverb(pan(np.tanh((body + crash) * 2.2) + layer * 0.8, 0), 1.2, 0.15)
    t = t_axis(0.42)  # swoosh: fast bright transition whoosh
    sweep = 800 + 7000 * np.sin(np.pi * t / 0.42) ** 2
    w = lowpass(hp_fast(rng.standard_normal(len(t)), 400), sweep) * np.sin(np.pi * t / 0.42) ** 1.5
    p = np.linspace(-0.9, 0.9, len(t))
    fx["swoosh"] = np.stack([w * np.cos((p + 1) * np.pi / 4), w * np.sin((p + 1) * np.pi / 4)], axis=1)
    succ = np.zeros((int(1.2 * SR), 2))  # success chime: quick C-E-G-C arpeggio
    for k, n in enumerate([72, 76, 79, 84]):
        place(succ, pan(bell(n, 0.9), [-0.4, 0.4, -0.2, 0.2][k]), k * 0.06, 1.0)
    fx["success"] = reverb(succ, 1.0, 0.2)
    t = t_axis(0.35)  # rubber stamp: dull thud on wood + paper slap
    thud = np.sin(2 * np.pi * np.cumsum(70 + 90 * np.exp(-t * 40)) / SR) * np.exp(-t * 18)
    slap = lp_fast(rng.standard_normal(len(t)), 2500) * np.exp(-t * 60) * 0.6
    fx["stamp"] = np.tanh((thud + slap) * 2.0)
    t = t_axis(2.6)   # thermal receipt printer: buzzy motor in short bursts, one per printed line
    gate = (np.sin(2 * np.pi * 6 * t) > 0.2).astype(float)
    motor = (np.sign(np.sin(2 * np.pi * 180 * t)) * 0.4 + lp_fast(rng.standard_normal(len(t)), 3000) * 0.5) * gate
    fx["print"] = lp_fast(motor, 4500) * np.minimum(1, t * 20) * np.minimum(1, (2.6 - t) * 8)
    return {k: v / np.max(np.abs(v)) * 0.89 for k, v in fx.items()}


def clap() -> np.ndarray:
    """Layered clap: three quick noise bursts, band-passed, with a short tail."""
    t = t_axis(0.4)
    env = sum(np.exp(-np.maximum(0, t - d) * 180) * (t >= d) for d in (0, 0.011, 0.022)) + np.exp(-t * 18) * 0.6
    return lp_fast(hp_fast(rng.standard_normal(len(t)), 900), 4000) * env * 0.42


def punch_kick() -> np.ndarray:
    t = t_axis(0.5)
    body = np.sin(2 * np.pi * np.cumsum(50 + 110 * np.exp(-t * 35)) / SR) * np.exp(-t * 6.5)
    click = hp_fast(rng.standard_normal(len(t)), 3000) * np.exp(-t * 400) * 0.25
    return np.tanh((body + click) * 2.4) * 0.6


_saw_cache: dict = {}
def supersaw(notes, dur: float, cutoff: float = 7000) -> np.ndarray:
    """Wide, bright detuned-saw chord (cached: chords repeat)."""
    key = (tuple(notes), round(dur, 3), cutoff)
    if key in _saw_cache:
        return _saw_cache[key]
    t = t_axis(dur)
    out = np.zeros((len(t), 2))
    for n in notes:
        for j, det in enumerate((-0.14, -0.07, 0.0, 0.07, 0.14)):
            out += pan(saw(midi(n + det), t, harmonics=16), (j - 2) / 2.2)
    out *= adsr(len(t), 0.008, 0.15, 0.8, 0.08)[:, None]
    out = lp_fast(out, cutoff) * 0.05
    _saw_cache[key] = out
    return out


def pluck(n: int, dur: float = 0.35) -> np.ndarray:
    t = t_axis(dur)
    x = saw(midi(n), t, harmonics=12) + 0.4 * np.sign(np.sin(2 * np.pi * midi(n) * t))
    return lp_fast(x * np.exp(-t * 9), 5200) * adsr(len(t), 0.002, 0.05, 1, 0.04) * 0.2


def bass_note(n: int, dur: float) -> np.ndarray:
    t = t_axis(dur)
    x = np.sin(2 * np.pi * midi(n) * t) + 0.35 * saw(midi(n + 12), t, harmonics=6)
    return np.tanh(lp_fast(x, 900) * 1.6) * adsr(len(t), 0.004, 0.08, 0.7, 0.03) * 0.3


MAJOR = [[60, 64, 67, 72], [59, 62, 67, 71], [57, 60, 64, 69], [57, 60, 65, 69]]   # C  G  Am F
MAJOR_ROOTS = [36, 31, 33, 29]
MINOR = [[57, 60, 64, 69], [57, 60, 65, 69], [57, 62, 65, 69], [56, 59, 64, 68]]   # Am F  Dm E
MINOR_ROOTS = [33, 29, 26, 28]
LEAD = [[76, 79, 81, 79, 76, 74, 72, 74], [74, 79, 83, 79, 74, 71, 74, 79], [76, 81, 84, 81, 76, 72, 76, 81], [77, 81, 84, 81, 77, 72, 77, 81]]
LEAD_MASK = [1, 0, 1, 1, 0, 1, 1, 0]


def story_music(plan_path: str) -> np.ndarray:
    """2-minute energetic score that follows voiceover/story.json (scenes start on bar lines)."""
    plan = json.loads(Path(plan_path).read_text(encoding="utf-8"))
    fps, tr = plan["fps"], plan["transition"]
    starts, frame = {}, 0
    for name, length in plan["scenes"]:
        starts[name] = frame / fps
        frame += length - tr
    total = frame / fps + tr / fps
    T = {k: starts[k] for k in starts}
    track = np.zeros((int((total + 3) * SR), 2))
    side = np.ones(len(track))

    def kick_at(at_, gain=1.0):
        place(track, punch_kick(), at_, gain)
        i = int(at_ * SR)
        duck = 1 - 0.62 * np.exp(-np.arange(int(0.36 * SR)) / (0.09 * SR))
        side[i:i + len(duck)] = np.minimum(side[i:i + len(duck)], duck)

    def drums(a, b, kick=True, clap_on=True, hats16=True, open_hats=True, gain=1.0):
        t = a
        while t < b - 1e-6:
            if kick: kick_at(t, gain)
            beat = int(round((t - a) / BEAT)) % 4
            if clap_on and beat in (1, 3): place(track, pan(clap(), 0), t, 0.9 * gain)
            if open_hats: place(track, pan(hat(open_=True), 0.25), t + BEAT / 2, 0.7 * gain)
            for k in range(4 if hats16 else 2):
                place(track, pan(hat(), -0.3 if k % 2 else 0.3), t + k * BEAT / (4 if hats16 else 2), (0.55 if k % 2 else 0.35) * gain)
            t += BEAT

    def harmony(a, b, chords, roots, cutoff=7000, bass=True, lead=False, lead_up=0, stab_gain=1.0):
        t, bar = a, 0
        while t < b - 1e-6:
            ci = bar % 4
            dur = min(BAR, b - t)
            place(track, supersaw(chords[ci], round(dur, 3), cutoff), t, stab_gain)
            if bass:
                for k in range(8):                      # offbeat 8th bass = drive
                    at_ = t + k * BEAT / 2
                    if at_ < b and k % 2 == 1:
                        place(track, bass_note(roots[ci] + 12, BEAT / 2 * 0.9), at_)
                place(track, bass_note(roots[ci], BEAT * 0.9), t, 0.9)
            if lead:
                for k in range(8):
                    at_ = t + k * BEAT / 2
                    if at_ < b and LEAD_MASK[k]:
                        place(track, pan(pluck(LEAD[ci][k] + lead_up), 0.2 * np.sin(k)), at_, 1.0)
            t += BAR
            bar += 1

    def riser(a, b, gain=0.5):
        n = int((b - a) * SR)
        t = np.arange(n) / SR
        prog = t / (b - a)
        noise = lowpass(rng.standard_normal(n), 400 + 9000 * prog ** 2)
        tone = np.sin(2 * np.pi * np.cumsum(200 + 1400 * prog ** 2) / SR) * 0.2
        place(track, pan((noise + tone) * prog ** 2, 0), a, gain)

    def snare_roll(a, b):
        steps = int((b - a) / (BEAT / 4))
        for k in range(steps):
            place(track, pan(clap(), 0), a + k * BEAT / 4, 0.12 + 0.6 * k / steps)

    # 0:00 hook: filtered pulsing chords, light kick, riser
    harmony(0, T["problem"], MINOR, MINOR_ROOTS, cutoff=1400, bass=False, stab_gain=0.9)
    for k in range(int(T["problem"] / BEAT)):
        kick_at(k * BEAT, 0.55)
    riser(T["problem"] - 2, T["problem"], 0.35)
    # 0:04 problem: driving minor groove
    harmony(T["problem"], T["turn"], MINOR, MINOR_ROOTS, cutoff=3200)
    drums(T["problem"], T["turn"] - BEAT, hats16=True, open_hats=False)
    # 0:12 turn: breakdown, bright chords swell, roll + riser, one beat of silence before the drop
    harmony(T["turn"], T["overview"] - BEAT, MAJOR, MAJOR_ROOTS, cutoff=2500, bass=False)
    riser(T["turn"], T["overview"] - BEAT, 0.55)
    snare_roll(T["overview"] - BAR, T["overview"] - BEAT)
    # 0:16 DROP 1: full energy until the G AI breakdown
    harmony(T["overview"], T["gai"], MAJOR, MAJOR_ROOTS, lead=True)
    drums(T["overview"], T["gai"])
    # 1:24 breakdown under G AI: chords + plucks, no drums
    harmony(T["gai"], T["everywhere"], MAJOR, MAJOR_ROOTS, cutoff=2200, bass=False, lead=True, stab_gain=0.8)
    riser(T["everywhere"] - 2, T["everywhere"], 0.4)
    # 1:32 groove back (no lead) through privacy, building into drop 2
    harmony(T["everywhere"], T["proof"], MAJOR, MAJOR_ROOTS)
    drums(T["everywhere"], T["proof"] - BAR, open_hats=True)
    snare_roll(T["proof"] - BAR, T["proof"] - BEAT)
    riser(T["proof"] - BAR, T["proof"] - BEAT, 0.55)
    # 1:42 DROP 2: everything + lead an octave up, through the montage
    harmony(T["proof"], T["cta"], MAJOR, MAJOR_ROOTS, lead=True, lead_up=12)
    drums(T["proof"], T["cta"], gain=1.08)
    # 1:54 CTA: final chord + hit, ring out
    place(track, supersaw([48, 60, 64, 67, 72, 76], 5.5, 6500) * 1.6, T["cta"])
    place(track, bass_note(24, 3.0), T["cta"], 1.2)
    kick_at(T["cta"], 1.2)
    place(track, pan(clap(), 0), T["cta"], 1.0)
    for j, n in enumerate([72, 76, 79, 84, 88]):
        place(track, pan(bell(n, 2.4), [-0.5, 0.5, -0.2, 0.3, 0][j]), T["cta"] + j * 0.06, 0.8)

    track *= side[:, None]
    track = reverb(track, 1.2, 0.12)[: int(total * SR)]
    fade = np.ones(len(track))
    fade[-int(2.5 * SR):] = np.linspace(1, 0, int(2.5 * SR))
    track *= fade[:, None]
    track = np.tanh(track / np.max(np.abs(track)) * 1.6)   # glue + loudness
    return track / np.max(np.abs(track)) * 0.89


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--story", nargs="?", const="voiceover/story.json", help="also make the 2-minute story score from this plan")
    args = ap.parse_args()
    write_mp3(OUT / "music.mp3", music())
    for name, audio in {**sfx(), **story_sfx()}.items():
        write_mp3(OUT / "sfx" / f"{name}.mp3", audio)
    if args.story:
        write_mp3(OUT / "story-music.mp3", story_music(args.story))
