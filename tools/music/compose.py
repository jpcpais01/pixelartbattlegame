"""
Aetherfall Tactics soundtrack, composed and rendered offline (no samples, no network).

Two seamless loops:
  calm   "Above the Plaza"  D major, 84 BPM, 32 bars: harp arpeggios, warm pad, bass, flute melody, bells
  battle "Skyclash"         D minor, 132 BPM, 32 bars: taiko + kit, string ostinato, pulsing bass, brass lead, choir

Each file starts with a short marker click (at MARK s) followed by silence; the loop body begins at
BODY s. The player finds the click to learn the decoder's offset (mp3 encoder delay), then loops
[BODY, BODY + loop length) sample-accurately. Reverb tails past the loop end are folded back onto the start.

  python3 tools/music/compose.py            (needs numpy + scipy + ffmpeg)
writes public/audio/music_calm.mp3, public/audio/music_battle.mp3 and src/gen/music.json
"""
import json
import os
import subprocess
import sys

import numpy as np
from scipy import signal

SR = 44100
MARK = 0.05
BODY = 0.25
RNG = np.random.default_rng(7)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def nm(s):
    """'F#5' -> midi number"""
    p = NOTE[s[0]]
    i = 1
    while i < len(s) and s[i] in '#b':
        p += 1 if s[i] == '#' else -1
        i += 1
    return 12 * (int(s[i:]) + 1) + p


# ----------------------------------------------------------------------------- building blocks

def tl(d):
    return np.arange(int(d * SR)) / SR


def env_adsr(n, a, d, s, r, hold):
    """attack/decay/sustain for `hold` seconds then release; length n samples"""
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    rel = t > hold
    e[rel] *= np.exp(-(t[rel] - hold) / max(r, 1e-4))
    return e


def lp(x, f, order=2):
    b, a = signal.butter(order, min(0.99, f / (SR / 2)), 'low')
    return signal.lfilter(b, a, x)


def hp(x, f, order=2):
    b, a = signal.butter(order, min(0.99, f / (SR / 2)), 'high')
    return signal.lfilter(b, a, x)


def bp(x, f0, f1, order=2):
    b, a = signal.butter(order, [f0 / (SR / 2), min(0.99, f1 / (SR / 2))], 'band')
    return signal.lfilter(b, a, x)


def saw(f, t, ph=0.0):
    return 2 * ((f * t + ph) % 1) - 1


def blsaw(f, t, harm=None):
    """band-limited saw by additive partials (cleaner for bright parts)"""
    k = int(min(harm or 40, (SR / 2 - 500) / max(f, 1)))
    out = np.zeros_like(t)
    for i in range(1, k + 1):
        out += np.sin(2 * np.pi * f * i * t) / i
    return out * 0.6


class Track:
    def __init__(self, bpm, bars, beats=4):
        self.bpm = bpm
        self.beat = 60 / bpm
        self.bars = bars
        self.beats = beats
        self.L = bars * beats * self.beat
        self.n = int(round(self.L * SR))
        pad = int(6 * SR)
        self.buses = {}
        self.pad = pad

    def bus(self, name):
        if name not in self.buses:
            self.buses[name] = np.zeros((2, self.n + self.pad))
        return self.buses[name]

    def at(self, bar, beat=0.0):
        return (bar * self.beats + beat) * self.beat

    def put(self, name, t0, x, pan=0.0, gain=1.0):
        """mono or stereo signal x at time t0 (s) on a bus; constant-power pan"""
        b = self.bus(name)
        i = int(round(t0 * SR))
        if x.ndim == 1:
            l = np.cos((pan + 1) * np.pi / 4)
            r = np.sin((pan + 1) * np.pi / 4)
            x = np.stack([x * l * 1.414, x * r * 1.414])
        m = min(x.shape[1], b.shape[1] - i)
        if m > 0:
            b[:, i:i + m] += x[:, :m] * gain


# ----------------------------------------------------------------------------- instruments

def harp(f, d=2.4, bright=1.0):
    t = tl(d)
    out = np.zeros_like(t)
    for k in range(1, 9):
        fk = f * k * (1 + 0.0007 * k * k)
        if fk > SR / 2 - 1000:
            break
        amp = (1 / k ** 1.3) * (bright if k > 2 else 1)
        dec = 1.6 / (1 + 0.55 * (k - 1)) * (220 / max(f, 110)) ** 0.35
        out += amp * np.sin(2 * np.pi * fk * t + RNG.uniform(0, 6)) * np.exp(-t / dec)
    att = np.minimum(1, t / 0.004)
    pluck = np.exp(-t / 0.012) * bp(RNG.standard_normal(len(t)), f * 2, min(f * 8, 12000)) * 0.08
    return (out * att + pluck) * 0.5


def flute(f, d, vib_depth=0.006):
    n = int((d + 0.35) * SR)
    t = np.arange(n) / SR
    vib = 1 + vib_depth * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - 0.25) / 0.4, 0, 1)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR
    tone = np.sin(ph) + 0.22 * np.sin(2 * ph + 0.3) + 0.07 * np.sin(3 * ph)
    breath = bp(RNG.standard_normal(n), f * 1.5, min(f * 4, 9000)) * 0.05
    e = env_adsr(n, 0.07, 0.25, 0.82, 0.18, d)
    return (tone + breath) * e * 0.4


def pad_voice(f, d, cut=1400, det=0.006):
    n = int((d + 1.6) * SR)
    t = np.arange(n) / SR
    l = saw(f * (1 - det), t, RNG.uniform()) + saw(f * (1 + det * 0.4), t, RNG.uniform())
    r = saw(f * (1 + det), t, RNG.uniform()) + saw(f * (1 - det * 0.4), t, RNG.uniform())
    l, r = lp(l, cut, 2), lp(r, cut, 2)
    e = env_adsr(n, 0.9, 1.0, 0.85, 0.8, d)
    return np.stack([l * e, r * e]) * 0.11


def bass_soft(f, d):
    n = int((d + 0.4) * SR)
    t = np.arange(n) / SR
    x = np.sin(2 * np.pi * f * t) + 0.18 * np.sin(4 * np.pi * f * t) + 0.08 * saw(f, t)
    x = lp(x, 900)
    return x * env_adsr(n, 0.012, 0.5, 0.75, 0.12, d) * 0.5


def bell(f, d=2.5):
    t = tl(d)
    mod = np.sin(2 * np.pi * f * 3.5 * t) * 2.2 * np.exp(-t / 0.5)
    x = np.sin(2 * np.pi * f * t + mod) * np.exp(-t / 1.1)
    x += 0.3 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t / 0.5)
    return x * np.minimum(1, t / 0.002) * 0.22


def shaker(d=0.09, acc=1.0):
    t = tl(d)
    x = hp(RNG.standard_normal(len(t)), 5500) * np.exp(-t / 0.03) * np.minimum(1, t / 0.008)
    return x * 0.09 * acc


def frame_drum(d=0.6):
    t = tl(d)
    f = 95 * np.exp(-t / 0.25) + 70
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.22)
    x += lp(RNG.standard_normal(len(t)), 900) * np.exp(-t / 0.05) * 0.3
    return x * 0.38


def kick(d=0.4):
    t = tl(d)
    f = 48 + 90 * np.exp(-t / 0.035)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.2)
    x += hp(RNG.standard_normal(len(t)), 2500) * np.exp(-t / 0.004) * 0.25
    return np.tanh(x * 1.6) * 0.62


def snare(d=0.3, acc=1.0):
    t = tl(d)
    tone = np.sin(2 * np.pi * 185 * t) * np.exp(-t / 0.06) * 0.5
    nz = bp(RNG.standard_normal(len(t)), 1500, 8000) * np.exp(-t / 0.11)
    return (tone + nz * 0.8) * 0.34 * acc


def hat(d=0.07, acc=1.0, open_=False):
    t = tl(d if not open_ else 0.35)
    x = hp(RNG.standard_normal(len(t)), 7500) * np.exp(-t / (0.022 if not open_ else 0.12))
    return x * 0.13 * acc


def taiko(d=1.0, f0=72):
    t = tl(d)
    f = f0 * (1 + 0.6 * np.exp(-t / 0.03))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.38)
    x += lp(RNG.standard_normal(len(t)), 600) * np.exp(-t / 0.08) * 0.5
    x += bp(RNG.standard_normal(len(t)), 1500, 4000) * np.exp(-t / 0.006) * 0.25
    return np.tanh(x * 1.4) * 0.6


def tom(f0, d=0.5):
    t = tl(d)
    f = f0 * (1 + 0.5 * np.exp(-t / 0.04))
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.2)
    x += lp(RNG.standard_normal(len(t)), 1800) * np.exp(-t / 0.03) * 0.25
    return x * 0.45


def string_stab(f, d):
    n = int((d + 0.12) * SR)
    t = np.arange(n) / SR
    x = saw(f * 0.997, t, RNG.uniform()) + saw(f * 1.003, t, RNG.uniform()) + 0.5 * saw(f * 2, t)
    x = lp(x, 2600, 2)
    e = env_adsr(n, 0.006, 0.08, 0.55, 0.05, d)
    return x * e * 0.09


def brass(f, d, bright=1.0):
    n = int((d + 0.3) * SR)
    t = np.arange(n) / SR
    vib = 1 + 0.005 * np.sin(2 * np.pi * 5.5 * t) * np.clip((t - 0.3) / 0.3, 0, 1)
    ph = np.cumsum(f * vib) / SR
    x = sum((2 * ((ph * (1 + dt) + o) % 1) - 1) for dt, o in ((-0.004, 0.1), (0.0, 0.5), (0.004, 0.8)))
    # filter opens on the attack ("blat") and settles
    out = np.zeros(n)
    seg = 512
    z = None
    for i in range(0, n, seg):
        tt = i / SR
        cut = (700 + 2600 * bright * (1 - np.exp(-tt / 0.05)) * (0.55 + 0.45 * np.exp(-tt / 0.35))) * (1 if tt < d else np.exp(-(tt - d) / 0.1))
        b, a = signal.butter(2, max(60, min(cut, 16000)) / (SR / 2), 'low')
        if z is None:
            z = signal.lfilter_zi(b, a) * 0
        out[i:i + seg], z = signal.lfilter(b, a, x[i:i + seg], zi=z)
    e = env_adsr(n, 0.03, 0.3, 0.8, 0.12, d)
    return np.tanh(out * e * 1.3) * 0.22


def choir(f, d):
    n = int((d + 1.2) * SR)
    t = np.arange(n) / SR
    src = sum(saw(f * (1 + dt), t, RNG.uniform()) for dt in (-0.007, -0.002, 0.003, 0.008))
    vib = np.sin(2 * np.pi * 4.6 * t)
    x = bp(src, 600, 900) * 1.0 + bp(src, 1050, 1400) * 0.55 + bp(src, 2400, 2900) * 0.25
    x *= 1 + 0.03 * vib
    e = env_adsr(n, 0.35, 0.8, 0.85, 0.6, d)
    return x * e * 0.05


def bass_pulse(f, d):
    n = int((d + 0.05) * SR)
    t = np.arange(n) / SR
    x = lp(saw(f, t) + 0.6 * np.sin(2 * np.pi * f * t), 500)
    return x * env_adsr(n, 0.004, 0.12, 0.6, 0.03, d) * 0.4


# ----------------------------------------------------------------------------- harmony helpers

def chord_tones(sym):
    """'F#m', 'A/C#', 'Gmaj7', 'Asus4', 'Bb' -> (root pc, [pcs], bass pc)"""
    bass = None
    if '/' in sym:
        sym, b = sym.split('/')
        bass = nm(b + '0') % 12
    r = sym[0]
    i = 1
    if len(sym) > 1 and sym[1] in '#b':
        i = 2
    root = nm(sym[:i] + '0') % 12
    q = sym[i:]
    if q.startswith('m') and not q.startswith('maj'):
        ivs = [0, 3, 7]
        q = q[1:]
    elif q.startswith('sus4'):
        ivs = [0, 5, 7]
        q = q[4:]
    else:
        ivs = [0, 4, 7]
    if q == '7':
        ivs.append(10)
    elif q == 'maj7':
        ivs.append(11)
    elif q == 'add9':
        ivs.append(14)
    return root, [(root + v) % 12 for v in ivs], root if bass is None else bass


def voice(prev, pcs, lo=nm('A3'), hi=nm('E5')):
    """closest voicing (one note per pitch class) to the previous chord"""
    best, bs = None, 1e9
    cands = []
    for pc in pcs:
        cands.append([m for m in range(lo, hi + 1) if m % 12 == pc])
    import itertools
    for combo in itertools.product(*cands):
        c = sorted(combo)
        if c[-1] - c[0] > 14:
            continue
        s = sum(min(abs(a - b) for b in prev) for a in c) if prev else abs(np.mean(c) - (lo + hi) / 2)
        if s < bs:
            best, bs = c, s
    return best


# ----------------------------------------------------------------------------- reverb + master

def reverb_ir(dur=2.4, pre=0.02, damp=5500, tail=0.55):
    n = int(dur * SR)
    t = np.arange(n) / SR
    ir = []
    for ch in range(2):
        x = RNG.standard_normal(n) * np.exp(-t / tail)
        x = lp(x, damp, 1)
        x[: int(pre * SR)] = 0
        ir.append(x / np.sqrt(np.sum(x ** 2)))
    return np.stack(ir)


def convolve(x, ir):
    return np.stack([signal.fftconvolve(x[c], ir[c])[: x.shape[1]] for c in range(2)])


def finish(tr, sends, master_gain, name, levels=None):
    """sum buses (with per-bus reverb sends), fold tails onto the loop start, master, write mp3"""
    dry = np.zeros((2, tr.n + tr.pad))
    wet_in = np.zeros_like(dry)
    for k, b in tr.buses.items():
        b *= 10 ** ((levels or {}).get(k, 0) / 20)
        print(f'  bus {k:6s} rms {20 * np.log10(np.sqrt(np.mean(b ** 2)) + 1e-9):6.1f} dB  peak {np.max(np.abs(b)):.2f}')
        dry += b
        wet_in += b * sends.get(k, 0.0)
    ir = reverb_ir()
    wet = convolve(wet_in, ir)
    mix = dry + wet * 0.9
    # fold everything past the loop end back to the start (seamless loop)
    body = mix[:, : tr.n].copy()
    tail = mix[:, tr.n:]
    body[:, : tail.shape[1]] += tail[:, : min(tail.shape[1], tr.n)]
    # gentle glue: low cut, soft knee limiter
    body = np.stack([hp(c, 30, 2) for c in body])
    # loudness: bring the loop to the target RMS, then a soft limiter keeps peaks under ~0.9
    body *= 10 ** (master_gain / 20) / (np.sqrt(np.mean(body ** 2)) + 1e-9)
    knee = 0.6
    a = np.abs(body)
    over = a > knee
    body[over] = np.sign(body[over]) * (knee + (0.95 - knee) * np.tanh((a[over] - knee) / (0.95 - knee)))
    rms = np.sqrt(np.mean(body ** 2))
    print(f'{name}: {tr.L:.2f}s  peak {np.max(np.abs(body)):.2f}  rms {20 * np.log10(rms + 1e-9):.1f} dBFS')
    # file: marker click, silence, then the loop body
    pre = np.zeros((2, int(BODY * SR)))
    mi = int(MARK * SR)
    pre[:, mi:mi + 2] = 0.9
    out = np.concatenate([pre, body, body[:, : int(0.5 * SR)]], axis=1)
    wav = f'/tmp/music_{name}.wav'
    from scipy.io import wavfile
    wavfile.write(wav, SR, (np.clip(out.T, -1, 1) * 32767).astype(np.int16))
    mp3 = f'public/audio/music_{name}.mp3'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '112k', mp3], check=True)
    print('  ->', mp3, os.path.getsize(mp3) // 1024, 'KB')
    return {'file': '/audio/' + os.path.basename(mp3), 'mark': MARK, 'body': BODY, 'loop': round(tr.L, 6), 'bpm': tr.bpm}


def notes(tr, bus, bar0, seq, inst, pan=0.0, gain=1.0, octave=0):
    """seq: list of (note or None, beats); placed from bar0, beat 0"""
    t = tr.at(bar0)
    for n, b in seq:
        if n is not None:
            f = midi(nm(n) + 12 * octave)
            tr.put(bus, t, inst(f, b * tr.beat * 0.95), pan, gain)
        t += b * tr.beat


# ============================================================================= CALM: "Above the Plaza"

def calm():
    tr = Track(84, 32)
    A = ['D', 'A/C#', 'Bm', 'F#m', 'G', 'D/F#', 'Em', 'A']
    A2 = ['D', 'A/C#', 'Bm', 'F#m', 'G', 'D/F#', 'Em A', 'D']
    B = ['Gmaj7', 'A', 'F#m', 'Bm', 'Em', 'F#m', 'G', 'Asus4 A']
    A3 = ['D', 'A/C#', 'Bm', 'F#m', 'G', 'D/F#', 'Em', 'Asus4 A']
    bars = A + A2 + B + A3
    prev = None
    for i, cs in enumerate(bars):
        parts = cs.split()
        for j, c in enumerate(parts):
            beats = 4 / len(parts)
            b0 = j * beats
            root, pcs, bass = chord_tones(c)
            v = voice(prev, pcs[:4])
            prev = v
            dur = beats * tr.beat
            # pad (sections 2-4 fuller)
            for m in v:
                tr.put('pad', tr.at(i, b0), pad_voice(midi(m), dur, cut=1100 if i < 8 else 1500), 0, 0.8 if i < 8 else 1.0)
            # bass: root (slash bass) on 1 and 3
            bm = 36 + ((bass - 0) % 12)
            if bm < 38:
                bm += 12
            for k in range(int(beats // 2) or 1):
                tr.put('bass', tr.at(i, b0 + k * 2), bass_soft(midi(bm), min(2, beats) * tr.beat * 0.92), 0, 0.9)
            # harp arpeggio, 8ths: root-5th-oct-3rd-5th-3rd-oct-5th (two octaves of chord tones)
            r4 = 60 + root if 60 + root >= 62 else 72 + root
            third = pcs[1]
            fifth = pcs[2]

            def up(pc, ref):
                m = ref - (ref % 12) + pc
                return m if m > ref else m + 12
            p5 = up(fifth, r4)
            o = r4 + 12
            p3 = up(third, o)
            p55 = up(fifth, p3)
            pat = [r4, p5, o, p3, p55, p3, o, p5]
            for k in range(int(beats * 2)):
                m = pat[(k + (2 if j else 0)) % 8]
                acc = 1.0 if k % 2 == 0 else 0.75
                tr.put('harp', tr.at(i, b0 + k * 0.5), harp(midi(m), 2.2, 0.9) * acc, -0.35 + 0.7 * ((k % 4) / 3), 0.55)
    # bells on phrase starts
    for i in (8, 16, 20, 24):
        root, pcs, _ = chord_tones(bars[i].split()[0])
        tr.put('bell', tr.at(i), bell(midi(84 + pcs[1] - (pcs[1] > 7) * 12)), 0.4, 0.6)
        tr.put('bell', tr.at(i, 0.5), bell(midi(84 + pcs[2] - (pcs[2] > 7) * 12)), -0.4, 0.45)
    # melody 1 (bars 8-15), melody 2 (16-23), melody 1' (24-31)
    m1 = [('F#5', 1.5), ('E5', .5), ('D5', 1), ('A4', 1),
          ('C#5', 1.5), ('D5', .5), ('E5', 2),
          ('D5', 1.5), ('C#5', .5), ('B4', 1), ('F#4', 1),
          ('A4', 3), ('C#5', 1),
          ('B4', 1.5), ('C#5', .5), ('D5', 1), ('G5', 1),
          ('F#5', 1.5), ('E5', .5), ('D5', 1), ('A5', 1),
          ('G5', 1), ('F#5', 1), ('E5', 1.5), ('C#5', .5),
          ('D5', 4)]
    m2 = [('B5', 2), ('A5', 1), ('G5', 1),
          ('A5', 1.5), ('G5', .5), ('F#5', 1), ('E5', 1),
          ('F#5', 2), ('C#5', 1), ('E5', 1),
          ('D5', 3), ('F#5', 1),
          ('G5', 1.5), ('F#5', .5), ('E5', 1), ('B5', 1),
          ('A5', 1.5), ('F#5', .5), ('E5', 1), ('C#5', 1),
          ('D5', 1), ('E5', 1), ('G5', 1), ('B5', 1),
          ('A5', 4)]
    # bars 1-6 of melody 1, then a turn that hands back to the top of the loop
    m3 = m1[:21] + [('G5', 1), ('F#5', 1), ('E5', 2), ('E5', 2), ('C#5', 1), ('A4', 1)]
    notes(tr, 'lead', 8, m1, flute, 0.1, 0.9)
    notes(tr, 'lead', 16, m2, flute, 0.1, 0.85)
    notes(tr, 'lead', 24, m3, flute, 0.1, 0.8)
    # light percussion from section 2: shaker 8ths (offbeats accented), frame drum in section 3
    for i in range(8, 32):
        for k in range(8):
            tr.put('perc', tr.at(i, k * 0.5) + (0.012 if k % 2 else 0), shaker(acc=1.0 if k % 2 else 0.55), 0.3, 0.8)
        if 16 <= i < 24:
            tr.put('perc', tr.at(i), frame_drum(), -0.1, 0.8)
            tr.put('perc', tr.at(i, 2.5), frame_drum() * 0.6, -0.1, 0.8)
    return finish(tr, {'pad': 0.5, 'harp': 0.45, 'lead': 0.45, 'bell': 0.7, 'bass': 0.08, 'perc': 0.15}, -20, 'calm',
                  {'bass': -6, 'harp': -1, 'lead': 0, 'pad': 0, 'bell': 5, 'perc': 2})


# ============================================================================= BATTLE: "Skyclash"

def battle():
    tr = Track(132, 32)
    A = ['Dm', 'Bb', 'C', 'Am', 'Dm', 'Bb', 'C', 'A']
    B = ['Gm', 'Dm', 'Bb', 'F', 'Gm', 'Dm', 'Bb', 'A']
    A3 = ['Dm', 'Bb', 'C', 'Am', 'Dm', 'Bb', 'Gm', 'A']
    bars = A + A + B + A3
    prev = None
    for i, c in enumerate(bars):
        root, pcs, bass = chord_tones(c)
        dur = 4 * tr.beat
        v = voice(prev, pcs, lo=nm('D4'), hi=nm('A5'))
        prev = v
        # choir pad from section 2 (softer in the intro)
        for m in v:
            tr.put('choir', tr.at(i), choir(midi(m), dur), 0, 0.6 if i < 8 else 1.0)
        # string ostinato 16ths: root, 5th, oct, 5th pattern with an accent shape
        r3 = 48 + root if 48 + root >= 50 else 60 + root
        fifth = r3 + 7
        third = r3 + (pcs[1] - root) % 12
        pat = [r3 + 12, fifth, r3 + 12, third + 12, r3 + 12, fifth, third + 12, fifth]
        for k in range(16):
            m = pat[k % 8]
            acc = 1.0 if k % 4 == 0 else (0.8 if k % 2 == 0 else 0.62)
            tr.put('str', tr.at(i, k * 0.25), string_stab(midi(m), tr.beat * 0.2) * acc, -0.3 if k % 2 else 0.3, 1.0)
        # pulsing bass 8ths
        bm = 36 + root if 36 + root >= 38 else 48 + root
        for k in range(8):
            o = 12 if k in (3, 7) else 0
            tr.put('bass', tr.at(i, k * 0.5), bass_pulse(midi(bm + o), tr.beat * 0.42), 0, 1.0)
        # drums
        intro = i < 4
        for k in range(8):
            t = tr.at(i, k * 0.5)
            if not intro or i >= 2:
                tr.put('drums', t, hat(acc=1.0 if k % 2 else 0.6), 0.25, 0.9)
        kicks = [0, 1.5, 2, 3.5] if not intro else [0, 2]
        for b in kicks:
            tr.put('drums', tr.at(i, b), kick(), 0, 1.0)
        if not intro:
            for b in (1, 3):
                tr.put('drums', tr.at(i, b), snare(), 0.05, 1.0)
        if i % 4 == 0:
            tr.put('taiko', tr.at(i), taiko(), -0.15, 1.0)
            tr.put('taiko', tr.at(i, 0.75), taiko(f0=80) * 0.6, 0.15, 1.0)
        if i % 8 == 7:
            # fill: toms down the last beat, open hat lift
            for j, f0 in enumerate((180, 150, 120, 95)):
                tr.put('drums', tr.at(i, 3 + j * 0.25), tom(f0), -0.4 + j * 0.27, 0.9)
            tr.put('drums', tr.at(i, 2.5), hat(open_=True), 0.3, 0.8)
    lead1 = [('D5', 1.5), ('A4', .5), ('D5', 1), ('F5', 1),
             ('F5', 1.5), ('E5', .5), ('D5', 1), ('Bb4', 1),
             ('C5', 1.5), ('D5', .5), ('E5', 1), ('G5', 1),
             ('A5', 3), ('E5', 1),
             ('D5', 1.5), ('A4', .5), ('D5', 1), ('F5', 1),
             ('Bb5', 1.5), ('A5', .5), ('G5', 1), ('F5', 1),
             ('E5', 1), ('F5', 1), ('G5', 1), ('E5', 1),
             ('A5', 2), ('E5', 1), ('C#5', 1)]
    lead2 = [('G5', 2), ('Bb5', 1), ('A5', 1),
             ('F5', 3), ('D5', 1),
             ('D5', 1), ('F5', 1), ('Bb5', 1.5), ('A5', .5),
             ('A5', 2), ('F5', 2),
             ('G5', 1.5), ('A5', .5), ('Bb5', 1), ('D6', 1),
             ('A5', 3), ('F5', 1),
             ('G5', 1), ('F5', 1), ('D5', 1), ('F5', 1),
             ('E5', 4)]
    lead3 = lead1[:22] + [('G5', 2), ('Bb5', 2), ('A5', 2), ('E5', 1), ('C#5', 1)]
    # the lead sits above the ostinato (trumpet range) with a softer horn an octave below for body
    for bar, ph in ((8, lead1), (16, lead2), (24, lead3)):
        notes(tr, 'lead', bar, ph, brass, 0.05, 0.85, octave=0)
        notes(tr, 'lead', bar, ph, brass, -0.15, 0.4, octave=-1)
    return finish(tr, {'choir': 0.6, 'str': 0.25, 'lead': 0.35, 'drums': 0.12, 'taiko': 0.3, 'bass': 0.0}, -18, 'battle',
                  {'drums': -4.5, 'str': 7, 'choir': 5, 'bass': 3.5, 'lead': 1.5, 'taiko': 1})


# ============================================================================= RAIN BED (stormy rounds)

def rain(d=16.0):
    """steady rain on stone: hiss, a soft low wash, thousands of tiny drop ticks, a few nearby plinks; seamless"""
    n = int(d * SR)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    for ch in range(2):
        hiss = lp(bp(RNG.standard_normal(n), 900, 9000), 7000) * (0.85 + 0.15 * np.sin(2 * np.pi * t / d * 3 + ch))
        wash = lp(np.cumsum(RNG.standard_normal(n)) * 0.02, 500)
        wash -= lp(wash, 30)
        out[ch] = hiss / np.max(np.abs(hiss)) * 0.35 + wash / (np.max(np.abs(wash)) + 1e-9) * 0.25
    # drop ticks: short filtered clicks at random times, panned
    m = int(d * 220)
    for _ in range(m):
        i = RNG.integers(0, n - 400)
        f = RNG.uniform(1800, 7000)
        L = int(RNG.uniform(0.002, 0.006) * SR)
        tt = np.arange(L) / SR
        c = np.sin(2 * np.pi * f * tt * (1 - 0.3 * tt / tt[-1])) * np.exp(-tt / (L / SR / 3))
        pn = RNG.uniform(-1, 1)
        a = RNG.uniform(0.03, 0.12)
        out[0, i:i + L] += c * a * np.sqrt((1 - pn) / 2)
        out[1, i:i + L] += c * a * np.sqrt((1 + pn) / 2)
    # a few nearby plinks (drips off the arch and the lanterns)
    for _ in range(int(d * 1.5)):
        i = RNG.integers(0, n - 8000)
        f = RNG.uniform(900, 1700)
        tt = np.arange(6000) / SR
        c = np.sin(2 * np.pi * f * (1 + 0.6 * np.exp(-tt / 0.01)) * tt) * np.exp(-tt / 0.03) * 0.12
        pn = RNG.uniform(-0.7, 0.7)
        out[0, i:i + 6000] += c * np.sqrt((1 - pn) / 2)
        out[1, i:i + 6000] += c * np.sqrt((1 + pn) / 2)
    xf = int(2.0 * SR)
    ramp = np.linspace(0, 1, xf)
    head = out[:, :xf] * ramp + out[:, -xf:] * (1 - ramp)
    loop = np.concatenate([head, out[:, xf:-xf]], axis=1)
    loop = loop / np.max(np.abs(loop)) * 0.85
    from scipy.io import wavfile
    wavfile.write('/tmp/rain.wav', SR, (loop.T * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/rain.wav', '-c:a', 'libmp3lame', '-b:a', '96k', 'public/audio/rain.mp3'], check=True)
    print('rain', os.path.getsize('public/audio/rain.mp3') // 1024, 'KB', f'rms {20 * np.log10(np.sqrt(np.mean(loop ** 2))):.1f} dB')



def wind(d=20.0):
    """hushed winter wind for snow rounds: soft low rush that swells in slow gusts, a faint airy whistle
    riding the gust peaks; seamless loop"""
    n = int(d * SR)
    t = np.arange(n) / SR
    out = np.zeros((2, n))
    # gust envelope: a few slow swells, whole cycles over the loop so it wraps
    g = 0.55 + 0.25 * np.sin(2 * np.pi * t / d * 3 + 0.4) + 0.2 * np.sin(2 * np.pi * t / d * 7 + 1.9)
    g = np.clip(g, 0.15, 1.0)
    for ch in range(2):
        gc = np.roll(g, int(ch * 0.35 * SR))
        rush = bp(RNG.standard_normal(n), 120, 900)
        rush = rush / np.max(np.abs(rush))
        air = bp(RNG.standard_normal(n), 900, 3200)
        air = air / np.max(np.abs(air))
        # a thin whistle: narrow band noise around a slowly wandering pitch, only on strong gusts
        whis = bp(RNG.standard_normal(n), 1500, 1700, order=3)
        whis = whis / np.max(np.abs(whis))
        out[ch] = rush * gc * 0.55 + air * gc ** 2 * 0.18 + whis * np.clip(gc - 0.7, 0, 1) * 0.5
    xf = int(2.5 * SR)
    ramp = np.linspace(0, 1, xf)
    head = out[:, :xf] * ramp + out[:, -xf:] * (1 - ramp)
    loop = np.concatenate([head, out[:, xf:-xf]], axis=1)
    loop = loop / np.max(np.abs(loop)) * 0.8
    from scipy.io import wavfile
    wavfile.write('/tmp/wind.wav', SR, (loop.T * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/wind.wav', '-c:a', 'libmp3lame', '-b:a', '80k', 'public/audio/wind.mp3'], check=True)
    print('wind', os.path.getsize('public/audio/wind.mp3') // 1024, 'KB', f'rms {20 * np.log10(np.sqrt(np.mean(loop ** 2))):.1f} dB')


if __name__ == '__main__':
    os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
    which = sys.argv[1:] or ['calm', 'battle']
    for amb, fn in (('rain', rain), ('wind', wind)):
        if amb in which:
            fn()
            which = [w for w in which if w != amb]
    if not which and len(sys.argv) > 1:
        sys.exit(0)
    meta = {}
    if os.path.exists('src/gen/music.json'):
        meta = json.load(open('src/gen/music.json'))
    for w in which:
        meta[w] = {'calm': calm, 'battle': battle}[w]()
    json.dump(meta, open('src/gen/music.json', 'w'), indent=1)
