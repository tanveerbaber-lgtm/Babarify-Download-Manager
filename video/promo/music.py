"""Original music bed for the BDM promo: 100 BPM, A minor (Am-F-C-G), 32 bars = 76.8 s, synthesised with numpy.

Bars line up with the promo's scene cuts (one bar = 2.4 s). Writes music.wav (48 kHz, 16-bit stereo) next to this file.
"""
import wave
from pathlib import Path

import numpy as np

SR = 48000
BPM = 100
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 32
LENGTH = BARS * BAR + 1.5  # a short ring-out after the last bar
N = int(LENGTH * SR)
rng = np.random.default_rng(7)

L = np.zeros(N)
R = np.zeros(N)


def hz(midi):
    return 440.0 * 2 ** ((midi - 69) / 12)


def add(sig, start, pan=0.0, gain=1.0):
    i = int(start * SR)
    if i >= N:
        return
    sig = sig[: N - i] * gain
    L[i : i + len(sig)] += sig * np.sqrt(0.5 * (1 - pan))
    R[i : i + len(sig)] += sig * np.sqrt(0.5 * (1 + pan))


def tone(freq, dur, harmonics=6, tilt=1.6, detune_cents=0.0):
    t = np.arange(int(dur * SR)) / SR
    f = freq * 2 ** (detune_cents / 1200)
    out = np.zeros_like(t)
    for n in range(1, harmonics + 1):
        if f * n > 16000:
            break
        out += np.sin(2 * np.pi * f * n * t + n * 0.7) / n**tilt
    return out


def env(n, attack, release, total):
    e = np.ones(n)
    a = int(attack * SR)
    r = int(release * SR)
    if a:
        e[:a] = np.linspace(0, 1, a)
    if r:
        e[-r:] *= np.linspace(1, 0, r)
    return e


def decay(n, seconds):
    return np.exp(-np.arange(n) / (seconds * SR))


# A minor: Am, F, C, G (root, third, fifth, plus a colour note), MIDI numbers.
CHORDS = [
    [57, 60, 64, 71],  # Am(add9 colour B)
    [53, 57, 60, 67],  # F(add9 G)
    [48, 55, 60, 64],  # C
    [55, 59, 62, 67],  # G
]
ROOTS = [45, 41, 48, 43]

# Sections, in bars: intro 0-2 pad, groove 3-, breakdown 17-19 (preview), lift 20-, riser 27-28, final 29-31.
for bar in range(BARS):
    start = bar * BAR
    k = bar % 4
    chord = CHORDS[k]
    final = bar >= 29
    if final:
        chord = CHORDS[0] if bar == 29 else CHORDS[0]
    # Pad: two detuned voices per note, slow swell, overlapping the next bar a little.
    dur = BAR + 0.6
    n = int(dur * SR)
    pad_gain = 0.055 if bar < 3 else 0.045
    if final:
        dur = BAR * (BARS - bar) + 1.4
        n = int(dur * SR)
    for note in chord:
        for cents, pan in ((-5, -0.5), (5, 0.5)):
            s = tone(hz(note), dur, harmonics=7, tilt=1.7, detune_cents=cents) * env(n, 0.5, 0.8, dur)
            add(s, start, pan, pad_gain)
    if final and bar > 29:
        continue

    root = ROOTS[0] if final else ROOTS[k]
    # Bass: from bar 3, eighth-note pulse on the root with a pluck envelope.
    if 3 <= bar and not (17 <= bar <= 18):
        for step in range(8):
            if step in (1, 5) and bar < 7:
                continue
            note = root - 12 + (12 if step in (3, 7) else 0)
            d = BEAT / 2
            s = tone(hz(note), d * 1.6, harmonics=4, tilt=1.2) * decay(int(d * 1.6 * SR), 0.18)
            add(s, start + step * d, 0.0, 0.16)
    # Arpeggio: sixteenths over chord tones from bar 6, bright and soft, ping-ponged.
    if 6 <= bar <= 28:
        tones = [chord[0] + 12, chord[1] + 12, chord[2] + 12, chord[3] + 12, chord[2] + 24, chord[3] + 12, chord[1] + 12, chord[2] + 12]
        for step in range(16):
            note = tones[step % len(tones)]
            d = BEAT / 4
            s = tone(hz(note), 0.35, harmonics=3, tilt=2.2) * decay(int(0.35 * SR), 0.09)
            add(s, start + step * d, -0.45 if step % 2 else 0.45, 0.05 if bar < 20 else 0.06)
    # Drums from bar 3; half-time in the breakdown (bars 17-18); off in the riser bars handled below.
    if 3 <= bar <= 28:
        for beat in range(4):
            t0 = start + beat * BEAT
            half = 17 <= bar <= 18
            if not half or beat in (0,):
                n = int(0.32 * SR)
                t = np.arange(n) / SR
                f = 45 + 85 * np.exp(-t / 0.035)
                kick = np.sin(2 * np.pi * np.cumsum(f) / SR) * decay(n, 0.11)
                add(kick, t0, 0.0, 0.5 if bar >= 7 else 0.35)
            # Hi-hat on the off-beats from bar 6.
            if bar >= 6 and not half:
                n = int(0.05 * SR)
                noise = np.diff(rng.standard_normal(n + 1)) * decay(n, 0.012)
                add(noise, t0 + BEAT / 2, 0.25, 0.035)
            # Clap on 2 and 4 from bar 10.
            if bar >= 10 and beat in (1, 3) and not half:
                n = int(0.18 * SR)
                noise = rng.standard_normal(n)
                noise = noise - np.convolve(noise, np.ones(24) / 24, mode="same")  # take the low end out
                add(noise * decay(n, 0.05), t0, -0.15, 0.06)

# Riser into the end card (bars 27-28): filtered noise swelling, plus a rising tone.
r0, r1 = 27 * BAR, 29 * BAR
n = int((r1 - r0) * SR)
t = np.linspace(0, 1, n)
noise = rng.standard_normal(n)
noise = noise - np.convolve(noise, np.ones(8) / 8, mode="same")
add(noise * t**2.2, r0, -0.3, 0.05)
add(noise[::-1] * t**2.2, r0, 0.3, 0.05)
sweep = np.sin(2 * np.pi * np.cumsum(220 * 2 ** (2 * t)) / SR) * t**2
add(sweep, r0, 0.0, 0.03)

# Impact on the end card (bar 29): deep kick, a low boom and a bright chord stab.
t0 = 29 * BAR
n = int(1.6 * SR)
tt = np.arange(n) / SR
f = 38 + 110 * np.exp(-tt / 0.05)
add(np.sin(2 * np.pi * np.cumsum(f) / SR) * decay(n, 0.45), t0, 0.0, 0.7)
for note in (69, 72, 76, 81):
    s = tone(hz(note), 3.5, harmonics=5, tilt=1.5) * decay(int(3.5 * SR), 1.1)
    add(s, t0, 0.0, 0.05)

# Master: gentle fades and a soft limiter, then normalise to -1 dBFS.
fade_in = int(0.8 * SR)
L[:fade_in] *= np.linspace(0, 1, fade_in)
R[:fade_in] *= np.linspace(0, 1, fade_in)
fade_out = int(2.5 * SR)
L[-fade_out:] *= np.linspace(1, 0, fade_out)
R[-fade_out:] *= np.linspace(1, 0, fade_out)
mix = np.stack([L, R], axis=1)
mix = np.tanh(mix * 1.4) / np.tanh(1.4)
mix *= 10 ** (-1 / 20) / np.max(np.abs(mix))
pcm = (mix * 32767).astype("<i2")

out = Path(__file__).with_name("music.wav")
with wave.open(str(out), "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print(out, round(LENGTH, 1), "s")
