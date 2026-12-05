/**
 * Procedural sound effects (WebAudio). Every effect is a tiny synth recipe so
 * the game has crisp, retro-flavoured feedback with zero downloads. Names are
 * the vocabulary effect authors use via FxCtx.sound(name).
 */
type Recipe = (ac: AudioContext, out: AudioNode, t: number, pitch: number) => void;

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;
const lastPlayed = new Map<string, number>();

function ctx() {
  if (!ac) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.55;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    master.connect(comp).connect(ac.destination);
    const len = ac.sampleRate;
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }
  return ac;
}

function env(ac: AudioContext, out: AudioNode, t: number, a: number, peak: number, dec: number) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  g.connect(out);
  return g;
}

function tone(ac: AudioContext, out: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, dur: number, vol: number, a = 0.005) {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  o.connect(env(ac, out, t, a, vol, dur));
  o.start(t);
  o.stop(t + a + dur + 0.05);
}

function noise(ac: AudioContext, out: AudioNode, t: number, type: BiquadFilterType, f0: number, f1: number, dur: number, vol: number, q = 1, a = 0.004) {
  const s = ac.createBufferSource();
  s.buffer = noiseBuf;
  s.playbackRate.value = 0.7 + Math.random() * 0.6;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  s.connect(f).connect(env(ac, out, t, a, vol, dur));
  s.start(t, Math.random() * 0.5);
  s.stop(t + a + dur + 0.05);
}

const R: Record<string, Recipe> = {
  hit: (a, o, t, p) => { noise(a, o, t, 'bandpass', 2400 * p, 900, 0.07, 0.5, 1.2); tone(a, o, t, 'square', 180 * p, 90, 0.06, 0.12); },
  crit: (a, o, t, p) => { noise(a, o, t, 'bandpass', 3600 * p, 700, 0.14, 0.7, 0.9); tone(a, o, t, 'square', 320 * p, 80, 0.12, 0.2); tone(a, o, t + 0.02, 'triangle', 1400 * p, 600, 0.1, 0.12); },
  slash: (a, o, t, p) => noise(a, o, t, 'bandpass', 5200 * p, 1200, 0.12, 0.45, 2.2, 0.02),
  whoosh: (a, o, t, p) => noise(a, o, t, 'bandpass', 600 * p, 3200, 0.22, 0.4, 1.4, 0.06),
  shoot: (a, o, t, p) => { noise(a, o, t, 'highpass', 3000 * p, 1800, 0.08, 0.3); tone(a, o, t, 'triangle', 900 * p, 300, 0.07, 0.1); },
  cast: (a, o, t, p) => { tone(a, o, t, 'sine', 440 * p, 880 * p, 0.3, 0.12, 0.08); tone(a, o, t + 0.05, 'triangle', 660 * p, 1320 * p, 0.28, 0.08, 0.08); },
  charge: (a, o, t, p) => { tone(a, o, t, 'sawtooth', 110 * p, 440 * p, 0.6, 0.08, 0.2); noise(a, o, t, 'bandpass', 400, 4000, 0.6, 0.2, 3, 0.3); },
  spell: (a, o, t, p) => { tone(a, o, t, 'triangle', 980 * p, 240, 0.25, 0.18); noise(a, o, t, 'bandpass', 1800 * p, 500, 0.2, 0.3, 1.5); },
  boom: (a, o, t, p) => { tone(a, o, t, 'sine', 120 * p, 30, 0.6, 0.6); noise(a, o, t, 'lowpass', 2400 * p, 120, 0.7, 0.8, 0.7); },
  quake: (a, o, t, p) => { tone(a, o, t, 'sine', 70 * p, 28, 0.8, 0.7); noise(a, o, t, 'lowpass', 900 * p, 60, 0.9, 0.7, 0.6); },
  zap: (a, o, t, p) => { tone(a, o, t, 'sawtooth', 1800 * p, 200, 0.12, 0.16); noise(a, o, t, 'highpass', 5000, 2000, 0.1, 0.35); },
  beam: (a, o, t, p) => { tone(a, o, t, 'sawtooth', 220 * p, 880 * p, 0.45, 0.12, 0.03); tone(a, o, t, 'square', 440 * p, 1760 * p, 0.45, 0.05, 0.03); },
  ice: (a, o, t, p) => { tone(a, o, t, 'triangle', 2600 * p, 1800, 0.18, 0.12); noise(a, o, t, 'highpass', 6000, 3000, 0.15, 0.25); },
  heal: (a, o, t, p) => { tone(a, o, t, 'sine', 660 * p, 990 * p, 0.35, 0.1, 0.05); tone(a, o, t + 0.08, 'sine', 990 * p, 1320 * p, 0.35, 0.08, 0.05); },
  shield: (a, o, t, p) => { tone(a, o, t, 'triangle', 520 * p, 780 * p, 0.25, 0.12, 0.02); tone(a, o, t, 'sine', 1560 * p, 1040 * p, 0.3, 0.06); },
  holy: (a, o, t, p) => { for (const [i, f] of [523, 659, 784, 1046].entries()) tone(a, o, t + i * 0.05, 'sine', f * p, f * p * 1.01, 0.9, 0.08, 0.05); },
  chime: (a, o, t, p) => { tone(a, o, t, 'sine', 1320 * p, 1310 * p, 0.5, 0.1); tone(a, o, t + 0.06, 'sine', 1760 * p, 1750 * p, 0.5, 0.07); },
  powerup: (a, o, t, p) => { for (let i = 0; i < 4; i++) tone(a, o, t + i * 0.05, 'square', (330 + i * 110) * p, (330 + i * 110) * p, 0.08, 0.06); },
  stun: (a, o, t, p) => { tone(a, o, t, 'square', 1200 * p, 1600 * p, 0.08, 0.06); tone(a, o, t + 0.08, 'square', 1600 * p, 1200 * p, 0.08, 0.05); },
  dark: (a, o, t, p) => { tone(a, o, t, 'sawtooth', 90 * p, 45, 0.7, 0.18, 0.1); noise(a, o, t, 'lowpass', 600, 200, 0.6, 0.25, 4, 0.1); },
  roar: (a, o, t, p) => { tone(a, o, t, 'sawtooth', 160 * p, 70, 0.45, 0.2, 0.04); noise(a, o, t, 'bandpass', 700 * p, 300, 0.45, 0.4, 2, 0.04); },
  jump: (a, o, t, p) => tone(a, o, t, 'square', 260 * p, 520 * p, 0.1, 0.07),
  blink: (a, o, t, p) => { tone(a, o, t, 'sine', 1800 * p, 300, 0.15, 0.1); tone(a, o, t + 0.1, 'sine', 300 * p, 1800, 0.15, 0.08); },
  death: (a, o, t, p) => { tone(a, o, t, 'triangle', 420 * p, 90, 0.5, 0.18); noise(a, o, t, 'lowpass', 1600, 200, 0.45, 0.25); },
  // UI
  click: (a, o, t, p) => tone(a, o, t, 'square', 1200 * p, 1100 * p, 0.03, 0.08),
  hover: (a, o, t, p) => tone(a, o, t, 'sine', 1600 * p, 1600 * p, 0.03, 0.04),
  buy: (a, o, t, p) => { tone(a, o, t, 'square', 880 * p, 880 * p, 0.05, 0.07); tone(a, o, t + 0.06, 'square', 1320 * p, 1320 * p, 0.08, 0.07); },
  sell: (a, o, t, p) => { tone(a, o, t, 'triangle', 1320 * p, 1320 * p, 0.05, 0.08); tone(a, o, t + 0.05, 'triangle', 990 * p, 990 * p, 0.08, 0.08); },
  coin: (a, o, t, p) => { tone(a, o, t, 'square', 1975 * p, 1975 * p, 0.04, 0.05); tone(a, o, t + 0.05, 'square', 2637 * p, 2637 * p, 0.12, 0.05); },
  reroll: (a, o, t, p) => { for (let i = 0; i < 5; i++) tone(a, o, t + i * 0.025, 'square', (700 + i * 140) * p, (700 + i * 140) * p, 0.03, 0.04); },
  place: (a, o, t, p) => { noise(a, o, t, 'lowpass', 900 * p, 200, 0.08, 0.35); tone(a, o, t, 'sine', 200 * p, 120, 0.08, 0.15); },
  levelup: (a, o, t, p) => { for (const [i, f] of [523, 659, 784, 1046, 1318].entries()) tone(a, o, t + i * 0.06, 'square', f * p, f * p, 0.12, 0.06); },
  fuse: (a, o, t, p) => { tone(a, o, t, 'sawtooth', 220 * p, 1760 * p, 0.5, 0.08, 0.05); for (const [i, f] of [1046, 1318, 1568].entries()) tone(a, o, t + 0.45 + i * 0.05, 'sine', f * p, f * p, 0.6, 0.08); },
  fight: (a, o, t, p) => { tone(a, o, t, 'sawtooth', 110 * p, 220 * p, 0.4, 0.2, 0.01); noise(a, o, t, 'lowpass', 3000, 200, 0.5, 0.4); },
  victory: (a, o, t, p) => { for (const [i, f] of [523, 659, 784, 1046].entries()) tone(a, o, t + i * 0.12, 'square', f * p, f * p, 0.25, 0.07); },
  defeat: (a, o, t, p) => { for (const [i, f] of [392, 349, 311, 261].entries()) tone(a, o, t + i * 0.16, 'triangle', f * p, f * p, 0.3, 0.09); },
  augment: (a, o, t, p) => { for (const [i, f] of [784, 988, 1175, 1568].entries()) tone(a, o, t + i * 0.04, 'sine', f * p, f * p, 0.7, 0.07, 0.02); },
  legendary: (a, o, t, p) => { tone(a, o, t, 'sawtooth', 55 * p, 110 * p, 1.6, 0.25, 0.3); for (const [i, f] of [262, 392, 523, 784].entries()) tone(a, o, t + 0.3 + i * 0.08, 'sine', f * p, f * p, 1.4, 0.08, 0.1); noise(a, o, t, 'bandpass', 200, 6000, 1.6, 0.25, 2, 0.6); },
};

export const sfx = {
  /** must be called from a user gesture once (mobile audio unlock) */
  unlock() {
    const a = ctx();
    if (a && a.state === 'suspended') void a.resume();
  },
  setMuted(m: boolean) { muted = m; },
  get muted() { return muted; },
  play(name: string, vol = 1, pitch = 1) {
    if (muted) return;
    const a = ctx();
    if (!a || !master || a.state !== 'running') return;
    const r = R[name];
    if (!r) return;
    // throttle identical sounds so big fights don't turn into noise
    const now = a.currentTime;
    if (now - (lastPlayed.get(name) ?? -1) < 0.03) return;
    lastPlayed.set(name, now);
    const g = a.createGain();
    g.gain.value = Math.min(1.5, vol);
    g.connect(master);
    r(a, g, now + 0.005, pitch);
    setTimeout(() => g.disconnect(), 3000);
  },
};
