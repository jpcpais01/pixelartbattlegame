"""
Offline sound design for Aetherfall Tactics.

Every sound is layered from physically-flavoured parts (modal metal, plucked
strings, filtered noise sweeps, sub thumps, debris grains, formant voices),
rendered at 44.1 kHz with a few random variants each, then packed into one
mono sprite (public/audio/sfx.mp3) + an offset table (src/gen/sfx.json).
A sharp marker click at the head lets the runtime measure the decoder's
start offset (mp3 encoder delay), so every slot plays sample-accurate.

  python3 tools/sfx/synth.py [--wav-dir /tmp/sfx]      (needs numpy + scipy + ffmpeg)
"""
import json, os, subprocess, sys
import numpy as np
from scipy import signal

SR = 44100
OUT_AUDIO = 'public/audio/sfx.mp3'
OUT_JSON = 'src/gen/sfx.json'
rng = np.random.default_rng(7)

# ----------------------------------------------------------------- primitives

def T(d):
    return np.arange(int(d * SR)) / SR

def pad(x, n):
    return np.pad(x, (0, max(0, n - len(x))))

def mix(*parts):
    """parts: (signal, start_seconds, gain)"""
    n = max(int(s * SR) + len(x) for x, s, g in parts)
    out = np.zeros(n)
    for x, s, g in parts:
        i = int(s * SR)
        out[i:i + len(x)] += x * g
    return out

def expenv(d, tau, a=0.002):
    t = T(d)
    e = np.exp(-t / tau)
    if a > 0:
        e *= np.clip(t / a, 0, 1)
    return e

def bell_env(d, peak=0.5, p=2.0):
    t = T(d) / d
    return np.where(t < peak, (t / peak) ** p, ((1 - t) / (1 - peak)) ** p)

def white(d):
    return rng.uniform(-1, 1, int(d * SR))

def brown(d):
    x = np.cumsum(rng.normal(0, 1, int(d * SR)))
    x = signal.sosfilt(signal.butter(1, 20, 'hp', fs=SR, output='sos'), x)
    return x / (np.max(np.abs(x)) + 1e-9)

def sweep_freq(f0, f1, d, curve='exp'):
    t = T(d) / d
    if curve == 'exp':
        return f0 * (f1 / f0) ** t
    return f0 + (f1 - f0) * t

def osc(freq, wave='sine', phase=0.0):
    ph = np.cumsum(freq) / SR + phase
    if wave == 'sine':
        return np.sin(2 * np.pi * ph)
    if wave == 'tri':
        return 2 * np.abs(2 * (ph % 1) - 1) - 1
    if wave == 'saw':
        # gently band-limited saw: sum of harmonics under nyquist
        out = np.zeros_like(ph)
        fmax = np.max(freq)
        for k in range(1, int(min(40, (SR / 2) / max(fmax, 1)))):
            out += np.sin(2 * np.pi * k * ph) / k
        return out * 0.6
    if wave == 'square':
        out = np.zeros_like(ph)
        fmax = np.max(freq)
        for k in range(1, int(min(40, (SR / 2) / max(fmax, 1))), 2):
            out += np.sin(2 * np.pi * k * ph) / k
        return out * 0.8
    raise ValueError(wave)

def svf(x, cut, q=0.7, mode='lp'):
    """time-varying state variable filter (cut: scalar or per-sample array)"""
    n = len(x)
    cut = np.asarray(cut, dtype=float)
    if cut.ndim and len(cut) != n:
        cut = np.pad(cut[:n], (0, max(0, n - len(cut))), mode='edge')
    cut = np.broadcast_to(cut, (n,))
    f = 2 * np.sin(np.pi * np.clip(cut, 20, SR * 0.24) / SR)
    damp = 1.0 / max(q, 0.05)
    lp = bp = 0.0
    out = np.empty(n)
    for i in range(n):
        hp = x[i] - lp - damp * bp
        bp += f[i] * hp
        lp += f[i] * bp
        out[i] = lp if mode == 'lp' else bp if mode == 'bp' else hp
    return out

def bq(x, kind, f, order=2):
    if kind == 'bp':
        sos = signal.butter(order, f, 'bandpass', fs=SR, output='sos')
    else:
        sos = signal.butter(order, f, kind, fs=SR, output='sos')
    return signal.sosfilt(sos, x)

def sat(x, k=1.5):
    return np.tanh(x * k) / np.tanh(k)

def modal(f0, d, ratios, decays, amps, jitter=0.0):
    t = T(d)
    out = np.zeros_like(t)
    for r, dc, a in zip(ratios, decays, amps):
        f = f0 * r * (1 + rng.uniform(-jitter, jitter))
        out += a * np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t / dc)
    return out * np.clip(t / 0.0008, 0, 1)

METAL = [1, 2.76, 5.40, 8.93, 13.34, 17.2]
BELL = [0.56, 0.92, 1.19, 1.71, 2.0, 2.74, 3.0, 3.76, 4.07]
GLASS = [1, 2.32, 4.25, 6.63, 9.38]

def thump(f0, f1, d, tau, wave='sine'):
    return osc(sweep_freq(f0, f1, d), wave) * expenv(d, tau, 0.001)

def nburst(d, tau, kind='lp', f=2000, a=0.001):
    return bq(white(d), kind, f) * expenv(d, tau, a)

def nsweep(d, f0, f1, q=1.2, env=None, mode='bp'):
    x = svf(white(d), sweep_freq(f0, f1, d), q, mode)
    return x * (env if env is not None else bell_env(d))

def click(d=0.006, f=3500):
    return bq(white(d), 'hp', f) * expenv(d, 0.0015, 0.0002)

def pluck(freq, d, bright=0.5, damp=0.996):
    """Karplus-Strong string"""
    n = int(d * SR)
    L = int(SR / freq)
    buf = rng.uniform(-1, 1, L)
    buf = bq(np.concatenate([buf, buf]), 'lp', 1500 + bright * 6000)[:L]
    out = np.empty(n)
    for i in range(n):
        v = buf[i % L]
        out[i] = v
        buf[i % L] = damp * 0.5 * (v + buf[(i + 1) % L])
    return out

def crackle(d, density, f=3000, tau=None):
    n = int(d * SR)
    x = np.zeros(n)
    k = int(density * d)
    idx = rng.integers(0, n, k)
    x[idx] = rng.uniform(-1, 1, k)
    x = bq(x, 'hp', f)
    if tau:
        x *= expenv(d, tau, 0)
    return x

def grains(d, n, f_lo, f_hi, gd=(0.01, 0.04), tau=0.2):
    """debris: many short filtered noise grains with decaying density"""
    out = np.zeros(int(d * SR))
    for _ in range(n):
        st = rng.exponential(tau)
        if st >= d - 0.05:
            continue
        g = rng.uniform(*gd)
        f = rng.uniform(f_lo, f_hi)
        gr = bq(white(g), 'bp', [f * 0.7, f * 1.3]) * expenv(g, g * 0.3, 0.0005)
        i = int(st * SR)
        amp = np.exp(-st / (tau * 1.5)) * rng.uniform(0.3, 1)
        out[i:i + len(gr)] += gr[:len(out) - i] * amp
    return out

def formant(x, fs, bws=None, gains=None):
    bws = bws or [80, 90, 120]
    gains = gains or [1, 0.6, 0.3]
    out = np.zeros_like(x)
    for f, bw, g in zip(fs, bws, gains):
        out += bq(x, 'bp', [max(30, f - bw), f + bw]) * g
    return out

def vib(base, d, rate=5.5, depth=0.012, jit=0.004):
    t = T(d)
    return base * (1 + depth * np.sin(2 * np.pi * rate * t) + jit * bq(rng.normal(0, 1, len(t)), 'lp', 12) * 8)

def fm_bell(f, d, ratio=1.4, index=3.0, tau=0.6):
    t = T(d)
    mod = np.sin(2 * np.pi * f * ratio * t) * index * np.exp(-t / (tau * 0.5))
    return np.sin(2 * np.pi * f * t + mod) * expenv(d, tau, 0.001)

def sparkles(d, n, f_lo=2500, f_hi=7000, spread=None, tau=0.08):
    spread = spread or d * 0.8
    out = np.zeros(int(d * SR))
    for _ in range(n):
        st = rng.uniform(0, spread)
        f = rng.uniform(f_lo, f_hi)
        g = min(d - st, tau * 5)
        if g <= 0.01:
            continue
        s = np.sin(2 * np.pi * f * T(g)) * expenv(g, tau * rng.uniform(0.5, 1.3), 0.0008)
        i = int(st * SR)
        out[i:i + len(s)] += s * rng.uniform(0.3, 1)
    return out

def excite(x, amt=0.6, lo=320, band=(300, 2400), drive=4.0):
    """phone-speaker translation: distort the lows into midrange harmonics and blend them back"""
    h = bq(sat(bq(x, 'lp', lo) * drive, 1.0), 'bp', list(band))
    pk = np.max(np.abs(h)) + 1e-9
    return x + h / pk * np.max(np.abs(x)) * amt

def reverse(x):
    return x[::-1]

def room(x, size=0.25, wet=0.18, damp=6000):
    """short diffuse tail (offline 'space' for heavy sounds)"""
    d = size * 3
    ir = white(d) * expenv(d, size * 0.5, 0.003)
    ir = bq(ir, 'lp', damp)
    ir[0] = 0
    y = signal.fftconvolve(x, ir)[:len(x) + len(ir) - 1]
    y = y / (np.max(np.abs(y)) + 1e-9) * np.max(np.abs(x))
    return pad(x, len(y)) + y * wet

def fade_tail(x, ms=8):
    n = int(ms / 1000 * SR)
    if len(x) > n:
        x[-n:] *= np.linspace(1, 0, n)
    return x

def jit(lo=0.94, hi=1.06):
    return rng.uniform(lo, hi)

# ----------------------------------------------------------------- recipes (each returns one variant)

def r_hit():
    p = jit()
    body = thump(240 * p, 95, 0.16, 0.04)
    smack = nburst(0.1, 0.028, 'bp', [600 * p, 2200 * p])
    crunch = nburst(0.12, 0.02, 'lp', 3200 * p)
    cloth = nburst(0.1, 0.035, 'bp', [900 * p, 2600 * p])
    return excite(sat(mix((body, 0, 0.8), (smack, 0, 0.9), (crunch, 0, 0.5), (cloth, 0.004, 0.3), (click(0.004, 4000), 0, 0.3)), 2.2), 0.5)

def r_slash():
    p = jit(0.9, 1.1)
    d = 0.2
    sw = nsweep(d, 550 * p, 3000 * p, 1.6, bell_env(d, 0.65, 1.6))
    shing = modal(2300 * p, 0.25, METAL[:4], [0.06, 0.04, 0.03, 0.02], [0.5, 0.35, 0.25, 0.15], 0.02)
    cut = nburst(0.06, 0.012, 'bp', [1200, 4000])
    return mix((sw, 0, 0.8), (shing, d * 0.62, 0.35), (cut, d * 0.62, 0.5))

def r_crit():
    p = jit(0.92, 1.05)
    clang = modal(620 * p, 0.6, METAL, [0.35, 0.22, 0.14, 0.09, 0.06, 0.04], [0.6, 0.45, 0.35, 0.22, 0.15, 0.1], 0.015)
    body = thump(180 * p, 45, 0.3, 0.07)
    sub = thump(70, 38, 0.4, 0.12)
    crunch = nburst(0.18, 0.04, 'lp', 4200)
    out = mix((body, 0, 1.0), (sub, 0, 0.7), (crunch, 0, 0.8), (clang, 0.002, 0.45), (click(0.005, 5000), 0, 0.5))
    return room(excite(sat(out, 1.8), 0.6), 0.18, 0.12)

def r_whoosh():
    p = jit(0.85, 1.15)
    d = rng.uniform(0.22, 0.32)
    a = nsweep(d, 350 * p, 2200 * p, 1.4, bell_env(d, 0.55, 1.8))
    b = nsweep(d, 900 * p, 3600 * p, 3.0, bell_env(d, 0.6, 2.4))
    return mix((a, 0, 0.8), (b, 0, 0.3))

def r_shoot():
    p = jit()
    string = pluck(118 * p, 0.25, 0.6, 0.993) * expenv(0.25, 0.08)
    thwip = nburst(0.05, 0.012, 'bp', [1200, 3200])
    d = 0.22
    whistle = svf(white(d), sweep_freq(3800 * p, 2600 * p, d), 9, 'bp') * expenv(d, 0.09, 0.01)
    return mix((string, 0, 0.6), (thwip, 0, 0.6), (whistle, 0.01, 0.45))

def r_cast():
    p = jit(0.94, 1.06)
    d = 0.5
    f = 220 * p
    pad_ = sum(osc(np.full(int(d * SR), f * r * (1 + rng.uniform(-0.004, 0.004))), 'saw') for r in [1, 1.5, 2, 3])
    pad_ = svf(pad_, sweep_freq(400, 4200, d), 1.2, 'lp') * bell_env(d, 0.55, 1.4)
    air = nsweep(d, 1500, 7000, 2.0, bell_env(d, 0.6, 2)) 
    return mix((pad_, 0, 0.32), (air, 0, 0.25), (sparkles(d, 14, 2500, 7500, d * 0.7), 0.05, 0.12))

def r_charge():
    p = jit()
    d = 0.75
    rise = svf(white(d), sweep_freq(250 * p, 4500 * p, d), 3, 'bp') * (T(d) / d) ** 1.4
    tone = osc(sweep_freq(90 * p, 420 * p, d), 'saw')
    tone = bq(tone, 'lp', 2500) * (T(d) / d) ** 1.6
    trem = 0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(sweep_freq(6, 28, d)) / SR)
    return fade_tail(mix((rise, 0, 0.5), (tone * trem, 0, 0.35)), 30)

def r_spell():
    p = jit(0.9, 1.1)
    burst = nburst(0.25, 0.06, 'bp', [900 * p, 3500 * p])
    bell = fm_bell(740 * p, 0.6, 1.41, 2.5, 0.3)
    z = osc(sweep_freq(1400 * p, 180, 0.18), 'tri') * expenv(0.18, 0.06)
    return room(mix((burst, 0, 0.7), (bell, 0, 0.35), (z, 0, 0.35), (sparkles(0.4, 10, 3000, 8000, 0.15), 0.01, 0.12)), 0.2, 0.15)

def r_boom():
    p = jit(0.9, 1.1)
    d = 1.3
    sub = thump(95 * p, 32, 0.9, 0.28)
    blast = svf(white(d), sweep_freq(5500 * p, 120, d * 0.6) if False else np.concatenate([sweep_freq(5500 * p, 140, 0.6), np.full(int((d - 0.6) * SR), 140)]), 0.7, 'lp') * expenv(d, 0.25, 0.002)
    deb = grains(d, 70, 600, 4000, (0.005, 0.03), 0.28)
    crk = crackle(d, 900, 2500, 0.35)
    out = mix((sub, 0, 1.0), (blast, 0, 1.1), (deb, 0.03, 0.35), (crk, 0.02, 0.25), (click(0.008, 2500), 0, 0.6))
    return fade_tail(room(excite(sat(out, 2.2), 0.7), 0.35, 0.2, 3000), 40)

def r_quake():
    p = jit(0.9, 1.08)
    d = 1.4
    sub = thump(70 * p, 26, 1.0, 0.35)
    rum = bq(brown(d), 'lp', 180) * expenv(d, 0.45, 0.02)
    rocks = grains(d, 120, 200, 2200, (0.01, 0.06), 0.35)
    slam = nburst(0.3, 0.06, 'lp', 1400)
    return fade_tail(excite(sat(mix((sub, 0, 1.0), (rum, 0, 0.9), (rocks, 0.04, 0.7), (slam, 0, 0.8)), 2.0), 0.8), 40)

def r_zap():
    p = jit(0.85, 1.15)
    d = 0.32
    buzz = osc(vib(np.full(int(d * SR), 95 * p), d, 40, 0.3, 0.05), 'saw')
    buzz = bq(buzz, 'bp', [300, 5000]) * expenv(d, 0.09, 0.001)
    crk = bq(crackle(d, 5000, 1000, 0.08), 'lp', 6000)
    snap = nburst(0.03, 0.006, 'bp', [1200, 5000])
    return sat(mix((buzz, 0, 0.45), (crk, 0, 0.7), (snap, 0, 0.8)), 1.8)

def r_beam():
    p = jit()
    d = 0.75
    f = np.full(int(d * SR), 110 * p)
    core = osc(f, 'saw') + osc(f * 1.007, 'saw') + 0.5 * osc(f * 2.01, 'saw')
    core = svf(core, sweep_freq(600, 3200, d), 2.5, 'lp')
    ring = core * np.sin(2 * np.pi * 73 * T(d))
    siz = bq(white(d), 'hp', 5000) * (0.6 + 0.4 * np.sin(2 * np.pi * 17 * T(d)))
    env = np.minimum(1, T(d) / 0.04) * np.minimum(1, (d - T(d)) / 0.25)
    return mix((core * env, 0, 0.3), (ring * env, 0, 0.12), (siz * env, 0, 0.12))

def r_ice():
    p = jit(0.9, 1.1)
    d = 0.6
    out = np.zeros(int(d * SR))
    for _ in range(18):
        st = rng.exponential(0.025)
        f = rng.uniform(1800, 7500) * p
        s = modal(f, 0.4, GLASS[:3], [rng.uniform(0.04, 0.2), 0.05, 0.03], [1, 0.4, 0.2], 0.01)
        i = min(int(st * SR), len(out) - 1)
        out[i:i + len(s)] += s[:len(out) - i] * rng.uniform(0.2, 0.7)
    crunch = nburst(0.15, 0.03, 'hp', 3500)
    low = nburst(0.12, 0.03, 'lp', 900)
    return mix((out, 0, 0.35), (crunch, 0, 0.6), (low, 0, 0.4))

def r_heal():
    p = jit(0.97, 1.03)
    d = 1.0
    notes = [523.25, 659.25, 783.99, 1046.5]
    out = np.zeros(int(d * SR))
    for i, n in enumerate(notes):
        dd = d - i * 0.07
        t = T(dd)
        s = (np.sin(2 * np.pi * n * p * t) + 0.3 * np.sin(4 * np.pi * n * p * t)) * expenv(dd, 0.35, 0.03)
        out[int(i * 0.07 * SR):][:len(s)] += s
    air = bq(white(d), 'hp', 6000) * bell_env(d, 0.3, 1.5)
    return mix((out, 0, 0.22), (air, 0, 0.05), (sparkles(d, 10, 3000, 6500, 0.5, 0.15), 0.05, 0.06))

def r_shield():
    p = jit(0.95, 1.05)
    d = 0.6
    bell = fm_bell(980 * p, d, 1.4, 2.0, 0.25)
    res = svf(white(d), sweep_freq(500 * p, 2600 * p, d * 0.5) if False else np.concatenate([sweep_freq(500 * p, 2600 * p, 0.3), np.full(int((d - 0.3) * SR), 2600 * p)]), 12, 'bp') * expenv(d, 0.15, 0.02)
    hum = osc(np.full(int(d * SR), 220 * p), 'tri') * expenv(d, 0.2, 0.01)
    return mix((bell, 0, 0.3), (res, 0, 0.5), (hum, 0, 0.18))

def r_holy():
    p = jit(0.98, 1.02)
    d = 1.4
    out = np.zeros(int(d * SR))
    for f in [261.6, 329.6, 392.0, 523.3]:
        src = osc(vib(np.full(int(d * SR), f * p), d, 5.2, 0.008, 0.002), 'saw')
        out += formant(src, [800, 1150, 2900], [90, 100, 150], [1, 0.5, 0.25])
    env = np.minimum(1, T(d) / 0.18) * np.exp(-np.maximum(0, T(d) - 0.4) / 0.4)
    bells = sum(fm_bell(f * p, d, 2.0, 1.2, 0.5) for f in [1046.5, 1568]) * 0.5
    return mix((out * env, 0, 0.35), (bells, 0.02, 0.2), (bq(white(d), 'hp', 7000) * env, 0, 0.04))

def r_chime():
    p = jit(0.97, 1.03)
    return mix((fm_bell(1318 * p, 0.9, 3.5, 0.8, 0.35), 0, 0.3), (fm_bell(1760 * p, 0.9, 3.5, 0.8, 0.3), 0.06, 0.22))

def r_powerup():
    p = jit(0.97, 1.03)
    out = []
    for i, f in enumerate([392, 523, 659, 784, 1046]):
        s = osc(np.full(int(0.25 * SR), f * p), 'tri') * expenv(0.25, 0.08, 0.004)
        out.append((s, i * 0.045, 0.3))
    out.append((sparkles(0.6, 12, 3000, 7000, 0.35), 0.1, 0.1))
    return mix(*out)

def r_stun():
    p = jit()
    parts = [(modal(1600 * p, 0.4, METAL[:3], [0.12, 0.06, 0.03], [1, 0.4, 0.2]), 0, 0.3)]
    for i in range(3):
        d = 0.07
        s = osc(sweep_freq(2600 * p, 3600 * p, d), 'sine') * bell_env(d, 0.3, 1.2)
        parts.append((s, 0.05 + i * 0.09, 0.22))
    return mix(*parts)

def r_dark():
    p = jit(0.9, 1.1)
    d = 0.95
    growl = osc(vib(np.full(int(d * SR), 55 * p), d, 7, 0.03, 0.02), 'saw')
    growl = formant(growl, [400, 800, 2400], [80, 100, 200], [1, 0.4, 0.15]) * bell_env(d, 0.35, 1.3)
    rev = reverse(nsweep(0.5, 400, 3000, 1.5, expenv(0.5, 0.12, 0.002)))
    sub = thump(60, 35, d, 0.3)
    return excite(mix((rev, 0, 0.35), (growl, 0.25, 0.7), (sub, 0.45, 0.5)), 0.6)

def r_roar():
    p = jit(0.88, 1.08)
    d = 0.8
    f = vib(sweep_freq(120 * p, 85 * p, d), d, 9, 0.04, 0.03)
    src = osc(f, 'saw') + 0.6 * bq(white(d), 'lp', 3000)
    v = formant(src, [700, 1150, 2500], [120, 150, 250], [1, 0.6, 0.3])
    env = np.minimum(1, T(d) / 0.07) * np.exp(-np.maximum(0, T(d) - 0.3) / 0.25)
    return room(sat(v * env, 2.0), 0.25, 0.18)

def r_jump():
    p = jit()
    return mix((nsweep(0.18, 500 * p, 2400 * p, 1.5, bell_env(0.18, 0.4, 1.6)), 0, 0.5), (thump(220 * p, 380 * p, 0.08, 0.04, 'tri'), 0, 0.15))

def r_blink():
    p = jit()
    d = 0.35
    a = osc(sweep_freq(2400 * p, 260, d), 'sine') * expenv(d, 0.12, 0.003)
    b = osc(sweep_freq(260, 2400 * p, d), 'sine') * reverse(expenv(d, 0.12, 0.003))
    ph = nsweep(d, 6000, 1500, 4, bell_env(d, 0.5, 2))
    return mix((a, 0, 0.25), (b, 0, 0.18), (ph, 0, 0.25))

def r_death():
    p = jit(0.9, 1.1)
    fall = thump(110 * p, 45, 0.35, 0.09)
    thud = nburst(0.2, 0.05, 'lp', 900)
    rattle = grains(0.5, 14, 2500, 6000, (0.004, 0.012), 0.08)
    fade = nsweep(0.6, 1800, 300, 1.2, expenv(0.6, 0.2, 0.05))
    return excite(mix((fade, 0, 0.3), (fall, 0.08, 0.8), (thud, 0.08, 0.6), (rattle, 0.09, 0.35)), 0.7)

# UI
def r_click():
    p = jit(0.96, 1.04)
    return mix((modal(1900 * p, 0.06, [1, 2.4], [0.012, 0.006], [1, 0.4]), 0, 0.35), (click(0.004, 4000), 0, 0.3))

def r_hover():
    return modal(2600 * jit(), 0.04, [1], [0.006], [1]) * 0.15

def coin_s(p=1.0, t=0.5):
    return mix((fm_bell(1975 * p, t, 2.76, 1.0, 0.12), 0, 0.3), (fm_bell(2637 * p, t, 2.76, 1.0, 0.18), 0.045, 0.3), (click(0.003, 6000), 0, 0.2))

def r_coin():
    return coin_s(jit(0.97, 1.03))

def r_buy():
    p = jit(0.98, 1.02)
    pop = thump(300 * p, 650 * p, 0.08, 0.03, 'tri')
    return mix((pop, 0, 0.3), (coin_s(p, 0.4), 0.03, 0.8), (sparkles(0.4, 6, 3500, 7000, 0.15), 0.05, 0.08))

def r_sell():
    p = jit()
    return mix(*[(coin_s(p * (1.12 - i * 0.06), 0.3), i * 0.05, 0.6) for i in range(4)])

def r_reroll():
    parts = []
    for i in range(9):
        f = rng.uniform(1800, 3200)
        parts.append((nburst(0.03, 0.006, 'bp', [f * 0.7, f * 1.3]), i * 0.022 + rng.uniform(0, 0.006), 0.4 + 0.05 * i))
    parts.append((fm_bell(1568 * jit(), 0.3, 2.0, 0.6, 0.1), 0.2, 0.15))
    return mix(*parts)

def r_place():
    p = jit()
    return mix((thump(300 * p, 140, 0.1, 0.03), 0, 0.6), (nburst(0.08, 0.015, 'bp', [500, 2500]), 0, 0.6), (grains(0.15, 6, 1500, 4000, (0.004, 0.01), 0.03), 0.01, 0.2))

def r_levelup():
    p = jit(0.99, 1.01)
    parts = []
    for i, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.5]):
        parts.append((fm_bell(f * p, 1.0, 2.0, 1.2, 0.35), i * 0.07, 0.22))
    parts.append((thump(110, 50, 0.4, 0.12), 0, 0.5))
    parts.append((sparkles(1.0, 24, 2500, 8000, 0.6, 0.12), 0.1, 0.1))
    return room(mix(*parts), 0.3, 0.2)

def r_fuse():
    p = jit(0.99, 1.01)
    rise = r_charge()[: int(0.5 * SR)]
    chord = mix(*[(fm_bell(f * p, 1.2, 2.0, 1.5, 0.45), 0, 0.25) for f in [783.99, 1046.5, 1318.5, 1568]])
    hit = thump(160, 50, 0.4, 0.1)
    return room(mix((rise, 0, 0.7), (hit, 0.5, 0.6), (chord, 0.5, 0.8), (sparkles(1.0, 30, 2500, 8000, 0.6), 0.5, 0.12)), 0.3, 0.2)

def r_fight():
    p = jit(0.99, 1.01)
    d = 1.1
    f = vib(np.concatenate([sweep_freq(98, 110, 0.15), np.full(int((d - 0.15) * SR), 110)]) * p, d, 5, 0.006, 0.003)
    horn = osc(f, 'saw') + 0.5 * osc(f * 1.5, 'saw')
    horn = formant(horn, [500, 900, 2300], [120, 150, 250], [1, 0.7, 0.3])
    horn *= np.minimum(1, T(d) / 0.08) * np.exp(-np.maximum(0, T(d) - 0.6) / 0.2)
    drum = mix((thump(90, 45, 0.6, 0.18), 0, 1), (nburst(0.25, 0.05, 'lp', 1500), 0, 0.6))
    return room(excite(sat(mix((drum, 0, 0.9), (horn, 0.02, 0.8), (drum, 0.42, 0.7)), 1.5), 0.5), 0.4, 0.22)

def r_victory():
    p = jit(0.99, 1.01)
    parts = []
    for i, (f, dl) in enumerate([(523.25, 0), (659.25, 0.13), (783.99, 0.26), (1046.5, 0.42)]):
        d = 0.9 if i == 3 else 0.3
        fr = vib(np.full(int(d * SR), f * p), d, 5.5, 0.006, 0.002)
        b = formant(osc(fr, 'saw'), [700, 1200, 2600], [150, 200, 300], [1, 0.6, 0.3]) * expenv(d, 0.5 if i == 3 else 0.12, 0.02)
        parts.append((b, dl, 0.4))
        parts.append((fm_bell(f * 2 * p, d, 2.0, 1.0, 0.3), dl, 0.12))
    parts.append((thump(100, 50, 0.6, 0.18), 0.42, 0.6))
    return room(mix(*parts), 0.4, 0.25)

def r_defeat():
    p = jit(0.99, 1.01)
    parts = []
    for i, f in enumerate([392, 349.2, 311.1, 261.6]):
        d = 0.7
        b = bq(osc(np.full(int(d * SR), f * p), 'saw'), 'lp', 1200) * expenv(d, 0.25, 0.03)
        parts.append((b, i * 0.2, 0.3))
    return room(mix(*parts), 0.4, 0.25)

def r_augment():
    p = jit(0.99, 1.01)
    parts = [(fm_bell(f * p, 1.4, 3.0, 1.2, 0.5), i * 0.05, 0.2) for i, f in enumerate([783.99, 987.8, 1174.7, 1568])]
    parts.append((sparkles(1.2, 30, 3000, 9000, 0.8, 0.1), 0.05, 0.1))
    parts.append((nsweep(0.8, 800, 6000, 2, bell_env(0.8, 0.3, 1.5)), 0, 0.12))
    return room(mix(*parts), 0.35, 0.25)

def r_legendary():
    p = jit(0.99, 1.01)
    d = 2.4
    riser = reverse(nsweep(0.45, 300, 5000, 1.4, expenv(0.45, 0.12, 0.002)))
    f = np.full(int(d * SR), 55 * p)
    braam = osc(f, 'saw') + osc(f * 1.5, 'saw') * 0.7 + osc(f * 2.003, 'saw') * 0.5
    braam = svf(braam, np.concatenate([sweep_freq(300, 1800, 0.25), sweep_freq(1800, 400, d - 0.25)]), 1.4, 'lp')
    braam *= np.minimum(1, T(d) / 0.03) * np.exp(-T(d) / 0.9)
    sub = thump(65, 30, 1.6, 0.6)
    bells = mix(*[(fm_bell(fq * p, 2.0, 2.0, 1.4, 0.7), 0.05 + i * 0.08, 0.12) for i, fq in enumerate([523.25, 783.99, 1046.5, 1568])])
    out = mix((riser, 0, 0.45), (braam, 0.45, 0.7), (sub, 0.45, 0.9), (nburst(0.6, 0.15, 'lp', 3500), 0.45, 0.6), (bells, 0.45, 1.0))
    return fade_tail(room(excite(sat(out, 1.6), 0.6), 0.6, 0.3, 4000), 60)

# extra battle vocabulary
def r_swing():
    """a weapon cutting air at the start of a melee swing"""
    p = jit(0.85, 1.15)
    d = rng.uniform(0.13, 0.18)
    return nsweep(d, 600 * p, 3000 * p, 1.8, bell_env(d, 0.7, 1.6)) * 0.8

def r_clang():
    """blade on armour/shield"""
    p = jit(0.9, 1.12)
    m = modal(880 * p, 0.5, METAL, [0.22, 0.14, 0.1, 0.07, 0.05, 0.03], [0.7, 0.5, 0.4, 0.25, 0.15, 0.1], 0.02)
    return mix((m, 0, 0.45), (nburst(0.05, 0.01, 'hp', 2500), 0, 0.6), (thump(200 * p, 90, 0.08, 0.03), 0, 0.4))

def r_arrowhit():
    p = jit()
    return mix((thump(320 * p, 120, 0.08, 0.02), 0, 0.5), (nburst(0.06, 0.012, 'bp', [800, 2500]), 0, 0.6), (pluck(260 * p, 0.15, 0.3, 0.98) * expenv(0.15, 0.04), 0.004, 0.3))

def r_fire():
    p = jit(0.9, 1.1)
    d = 0.6
    roar = svf(white(d), np.concatenate([sweep_freq(400 * p, 2600 * p, 0.15), sweep_freq(2600 * p, 600, d - 0.15)]), 0.8, 'lp') * bell_env(d, 0.2, 1.3)
    crk = crackle(d, 1600, 1500, 0.3)
    return mix((roar, 0, 0.9), (crk, 0, 0.35), (thump(140 * p, 60, 0.25, 0.07), 0, 0.4))

def r_step():
    p = jit(0.85, 1.15)
    return mix((nburst(0.05, 0.01, 'lp', 1200 * p), 0, 0.5), (grains(0.06, 3, 1500, 3500, (0.003, 0.008), 0.01), 0, 0.2))

RECIPES = {
    'hit': (r_hit, 5), 'slash': (r_slash, 4), 'crit': (r_crit, 3), 'whoosh': (r_whoosh, 4), 'shoot': (r_shoot, 4),
    'cast': (r_cast, 3), 'charge': (r_charge, 2), 'spell': (r_spell, 3), 'boom': (r_boom, 3), 'quake': (r_quake, 2),
    'zap': (r_zap, 4), 'beam': (r_beam, 2), 'ice': (r_ice, 3), 'heal': (r_heal, 2), 'shield': (r_shield, 2), 'holy': (r_holy, 2),
    'chime': (r_chime, 2), 'powerup': (r_powerup, 1), 'stun': (r_stun, 2), 'dark': (r_dark, 3), 'roar': (r_roar, 3),
    'jump': (r_jump, 2), 'blink': (r_blink, 2), 'death': (r_death, 3),
    'swing': (r_swing, 5), 'clang': (r_clang, 4), 'arrowhit': (r_arrowhit, 3), 'fire': (r_fire, 3), 'step': (r_step, 4),
    'click': (r_click, 3), 'hover': (r_hover, 2), 'coin': (r_coin, 3), 'buy': (r_buy, 2), 'sell': (r_sell, 1), 'reroll': (r_reroll, 2),
    'place': (r_place, 3), 'levelup': (r_levelup, 1), 'fuse': (r_fuse, 1), 'fight': (r_fight, 1), 'victory': (r_victory, 1),
    'defeat': (r_defeat, 1), 'augment': (r_augment, 1), 'legendary': (r_legendary, 1),
}

def normalize(x, peak_db=-1.0, rms_db=None):
    x = x - np.mean(x)
    pk = np.max(np.abs(x)) + 1e-9
    x = x / pk * 10 ** (peak_db / 20)
    return x

def ambience(d=24.0):
    """seamless sky-island bed: high wind gusts, the canal's falls, distant birds (stereo)"""
    n = int(d * SR)
    t = np.arange(n) / SR
    out = np.zeros((n, 2))
    for ch in range(2):
        w = bq(brown(d), 'bp', [180, 1400])
        gust = 0.55 + 0.45 * np.sin(2 * np.pi * t / d * 3 + ch * 1.3) * np.sin(2 * np.pi * t / d * 5 + 0.7 + ch)
        whistle = svf(white(d), 700 + 500 * np.sin(2 * np.pi * t / d * 4 + ch), 6, 'bp') * 0.25
        falls = bq(white(d), 'bp', [500, 6000]) * (0.8 + 0.2 * np.sin(2 * np.pi * t / d * 7 + ch))
        falls = bq(falls, 'lp', 3500)
        out[:, ch] = w / np.max(np.abs(w)) * 0.5 * gust + whistle / (np.max(np.abs(whistle)) + 1e-9) * 0.12 * gust + falls / np.max(np.abs(falls)) * 0.16
    # birds: short chirp phrases, panned
    for k in range(7):
        st = rng.uniform(0.5, d - 2)
        pn = rng.uniform(-0.8, 0.8)
        f0 = rng.uniform(2600, 4200)
        for j in range(rng.integers(2, 5)):
            cd = rng.uniform(0.05, 0.11)
            c = osc(sweep_freq(f0 * rng.uniform(0.9, 1.1), f0 * rng.uniform(1.1, 1.5), cd), 'sine') * bell_env(cd, 0.3, 1.5)
            i = int((st + j * rng.uniform(0.09, 0.16)) * SR)
            if i + len(c) >= n: continue
            out[i:i + len(c), 0] += c * 0.05 * np.sqrt((1 - pn) / 2)
            out[i:i + len(c), 1] += c * 0.05 * np.sqrt((1 + pn) / 2)
    # make it loop: crossfade the last 2 s into the head
    xf = int(2.0 * SR)
    ramp = np.linspace(0, 1, xf)[:, None]
    head = out[:xf] * ramp + out[-xf:] * (1 - ramp)
    loop = np.concatenate([head, out[xf:-xf]])
    return loop / np.max(np.abs(loop)) * 0.9

def main():
    wav_dir = None
    if '--wav-dir' in sys.argv:
        wav_dir = sys.argv[sys.argv.index('--wav-dir') + 1]
        os.makedirs(wav_dir, exist_ok=True)
    only = [a for a in sys.argv[1:] if a in RECIPES]
    gap = int(0.06 * SR)
    lead = int(0.2 * SR)
    chunks = [np.zeros(lead)]
    marker = np.zeros(int(0.05 * SR)); marker[0] = 0.95; marker[1] = -0.95
    chunks.append(marker)
    pos = lead + len(marker) + gap
    chunks.append(np.zeros(gap))
    table = {}
    for name, (fn, n) in RECIPES.items():
        if only and name not in only:
            continue
        table[name] = []
        for v in range(n):
            x = normalize(fade_tail(fn()))
            if wav_dir:
                from scipy.io import wavfile
                wavfile.write(f'{wav_dir}/{name}_{v}.wav', SR, (x * 32767).astype(np.int16))
            table[name].append([round(pos / SR, 5), round(len(x) / SR, 5)])
            chunks.append(x)
            chunks.append(np.zeros(gap))
            pos += len(x) + gap
        print(name, n, flush=True)
    data = np.concatenate(chunks)
    from scipy.io import wavfile
    tmp = '/tmp/sfx_sprite.wav'
    wavfile.write(tmp, SR, (np.clip(data, -1, 1) * 32767).astype(np.int16))
    os.makedirs(os.path.dirname(OUT_AUDIO), exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '128k', OUT_AUDIO], check=True)
    os.makedirs(os.path.dirname(OUT_JSON), exist_ok=True)
    with open(OUT_JSON, 'w') as f:
        json.dump({'marker': lead / SR, 'sounds': table}, f)
    print('sprite', round(len(data) / SR, 2), 's ->', OUT_AUDIO, os.path.getsize(OUT_AUDIO) // 1024, 'KB')
    amb = ambience()
    wavfile.write('/tmp/sfx_amb.wav', SR, (amb * 32767).astype(np.int16))
    if wav_dir:
        wavfile.write(f'{wav_dir}/../amb.wav', SR, (amb * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', '/tmp/sfx_amb.wav', '-c:a', 'libmp3lame', '-b:a', '96k', 'public/audio/ambience.mp3'], check=True)
    print('ambience', os.path.getsize('public/audio/ambience.mp3') // 1024, 'KB')

if __name__ == '__main__':
    main()
