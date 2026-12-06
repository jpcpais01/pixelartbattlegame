"""Mix a logged sound timeline (rec-audio.mjs) from the bank's wav variants, approximating the runtime engine."""
import json, sys, random, glob
import numpy as np
from scipy.io import wavfile
from scipy import signal
SR = 44100
LEVEL = {'hit': 0.55, 'slash': 0.5, 'swing': 0.4, 'clang': 0.45, 'crit': 0.75, 'whoosh': 0.5, 'shoot': 0.5, 'arrowhit': 0.5, 'cast': 0.55, 'charge': 0.55, 'spell': 0.6, 'boom': 0.85, 'quake': 0.85, 'zap': 0.5, 'beam': 0.55, 'ice': 0.55, 'fire': 0.6, 'heal': 0.5, 'shield': 0.55, 'holy': 0.6, 'chime': 0.5, 'powerup': 0.55, 'stun': 0.45, 'dark': 0.7, 'roar': 0.75, 'jump': 0.45, 'blink': 0.5, 'death': 0.65, 'legendary': 0.95, 'fight': 0.8, 'victory': 0.75}
CAP = {'hit': 4, 'slash': 3, 'clang': 3, 'shoot': 3, 'arrowhit': 3, 'boom': 2, 'quake': 1, 'legendary': 1, 'roar': 2, 'crit': 3}
spec = json.load(open(sys.argv[1]))
bank = {}
for f in glob.glob('/tmp/sfxwav/*.wav'):
    name = f.split('/')[-1].rsplit('_', 1)[0]
    sr, x = wavfile.read(f)
    bank.setdefault(name, []).append(x.astype(np.float32) / 32768)
n = int((spec['secs'] + 3) * SR)
L = np.zeros(n); R = np.zeros(n); W = np.zeros(n)
last = {}; live = {}
for name, vol, pitch, pan, frame in spec['log']:
    if name not in bank: continue
    t = frame / spec['fps']
    if t - last.get(name, -1) < 0.03: continue
    last[name] = t
    ends = [e for e in live.get(name, []) if e > t]
    if len(ends) >= CAP.get(name, 3): continue
    x = random.choice(bank[name])
    rate = pitch * (1 + random.uniform(-0.035, 0.035))
    if abs(rate - 1) > 0.005:
        x = signal.resample(x, int(len(x) / rate))
    g = min(1.6, vol) * LEVEL.get(name, 0.6) * (0.75 ** len(ends))
    live[name] = ends + [t + len(x) / SR]
    i = int(t * SR); x = x[: n - i] * g
    pn = pan * 0.7
    L[i:i + len(x)] += x * np.sqrt((1 - pn) / 2) * 1.414
    R[i:i + len(x)] += x * np.sqrt((1 + pn) / 2) * 1.414
    W[i:i + len(x)] += x * (0.35 if name in ('legendary', 'boom', 'quake') else 0.2)
# hall
d = 1.6; t = np.arange(int(d * SR)) / SR
ir = np.random.uniform(-1, 1, len(t)) * np.exp(-t * 3.4)
ir = signal.sosfilt(signal.butter(1, 5200, 'lp', fs=SR, output='sos'), ir)
wet = signal.fftconvolve(W, ir)[:n] * 0.05
L += wet; R += wet
# optional score under the clip: MUSIC=calm|battle (needs /tmp/music_<name>.wav from tools/music/compose.py)
import os
if os.environ.get('MUSIC'):
    meta = json.load(open('src/gen/music.json'))[os.environ['MUSIC']]
    msr, m = wavfile.read(f"/tmp/music_{os.environ['MUSIC']}.wav")
    m = m.astype(np.float32) / 32768
    i0 = int(meta['body'] * SR)
    loop = m[i0:i0 + int(meta['loop'] * SR)]
    reps = int(np.ceil(n / len(loop)))
    mm = np.tile(loop, (reps, 1))[:n] * 0.5
    L += mm[:, 0]; R += mm[:, 1]
mixd = np.stack([L, R], 1)
# master: soft compression-ish limiter
mixd = np.tanh(mixd * 0.55 * 1.6) / 1.6 * 1.9
mixd = mixd / max(1.0, np.max(np.abs(mixd)) / 0.95)
wavfile.write(sys.argv[2], SR, (mixd * 32767).astype(np.int16))
