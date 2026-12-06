/**
 * Sound effects (WebAudio).
 *
 * The main bank is designed offline by tools/sfx/synth.py: layered, physically
 * flavoured sounds (modal metal, plucked strings, debris grains, formant voices)
 * with several variants each, packed into one sprite (public/audio/sfx.mp3,
 * offsets in src/gen/sfx.json). At runtime each play picks a fresh variant,
 * jitters pitch a little, pans by where it happened on screen and sends a share
 * to a soft hall reverb; a per-name voice cap keeps 10v10 fights from turning
 * into mush. Until the bank has loaded (or for names it lacks) the tiny
 * procedural recipes below stand in. Names are the vocabulary effect authors
 * use via FxCtx.sound(name).
 */
import BANK from '../gen/sfx.json';
import MUSIC from '../gen/music.json';

type Recipe = (ac: AudioContext, out: AudioNode, t: number, pitch: number) => void;

let ac: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = false;
/** player volume trims (settings): effects + ambience, and the score */
let fxVol = 1, musVol = 1;
const lastPlayed = new Map<string, number>();
let bus: GainNode | null = null;
let verb: GainNode | null = null;
let sprite: AudioBuffer | null = null;
let spriteShift = 0;
let loading = false;
let pan = 0;
let ambGain: GainNode | null = null;
let ambWant = 0;
/** weather loops (rain on storm rounds, a hushed wind on snow rounds), each faded by its own level */
interface WeatherLayer { url: string; vol: number; gain: GainNode | null; want: number }
const WEATHER: WeatherLayer[] = [{ url: '/audio/rain.mp3', vol: 0.3, gain: null, want: 0 }, { url: '/audio/wind.mp3', vol: 0.22, gain: null, want: 0 }];
function weatherLevel(l: WeatherLayer, lv: number, tc: number) {
  if (lv === l.want && tc > 0.5) return;
  l.want = lv;
  const a = ctx();
  if (!a || !master) return;
  if (!l.gain) {
    if (lv <= 0) return;
    l.gain = a.createGain();
    l.gain.gain.value = 0;
    l.gain.connect(master);
    const g = l.gain;
    void fetch(l.url).then((r) => r.arrayBuffer()).then((b) => a.decodeAudioData(b)).then((buf) => {
      const src = a.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = 0.02;
      src.loopEnd = buf.duration - 0.03;
      src.connect(g);
      src.start();
    }).catch(() => undefined);
  }
  l.gain.gain.cancelScheduledValues(a.currentTime);
  l.gain.gain.setTargetAtTime(muted ? 0 : l.want * l.vol * fxVol, a.currentTime, tc);
}
const lastVariant = new Map<string, number>();
const voices = new Map<string, number>();
let total = 0;
const BANK_SOUNDS = (BANK as unknown as { marker: number; sounds: Record<string, [number, number][]> }).sounds;

/** per-sound mix level (the bank is peak-normalised; these balance it by role) */
const LEVEL: Record<string, number> = {
  hit: 0.55, slash: 0.5, swing: 0.4, clang: 0.45, crit: 0.75, whoosh: 0.5, shoot: 0.5, arrowhit: 0.5, step: 0.3,
  cast: 0.55, charge: 0.55, spell: 0.6, boom: 0.85, quake: 0.85, zap: 0.5, beam: 0.55, ice: 0.55, fire: 0.6,
  heal: 0.5, shield: 0.55, holy: 0.6, chime: 0.5, powerup: 0.55, stun: 0.45, dark: 0.7, roar: 0.75, jump: 0.45,
  blink: 0.5, death: 0.65, click: 0.5, hover: 0.35, coin: 0.55, buy: 0.6, sell: 0.6, reroll: 0.55, place: 0.6,
  levelup: 0.7, fuse: 0.75, fight: 0.8, victory: 0.75, defeat: 0.7, augment: 0.7, legendary: 0.95,
};
/** max simultaneous voices per name (impacts stack a little, big sounds never) */
const CAP: Record<string, number> = { hit: 4, slash: 3, swing: 3, clang: 3, shoot: 3, arrowhit: 3, step: 2, boom: 2, quake: 1, legendary: 1, fight: 1, victory: 1, defeat: 1, roar: 2, crit: 3 };
/** reverb send by name (UI stays dry) */
const UI = new Set(['click', 'hover', 'coin', 'buy', 'sell', 'reroll', 'place']);

function hallIR(a: AudioContext, secs = 1.6) {
  const n = Math.floor(a.sampleRate * secs);
  const ir = a.createBuffer(2, n, a.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / a.sampleRate;
      // darkening exponential tail with early density
      lp += ((Math.random() * 2 - 1) - lp) * Math.max(0.08, 0.6 * Math.exp(-t * 2.2));
      d[i] = lp * Math.exp(-t * 3.4) * (t < 0.008 ? t / 0.008 : 1);
    }
  }
  return ir;
}

async function loadBank(a: AudioContext) {
  if (loading || sprite) return;
  loading = true;
  try {
    const res = await fetch('/audio/sfx.mp3');
    const buf = await a.decodeAudioData(await res.arrayBuffer());
    // measure the decoder's start offset from the marker click (mp3 encoder delay differs by browser)
    const d = buf.getChannelData(0);
    const want = Math.round((BANK as unknown as { marker: number }).marker * buf.sampleRate);
    let at = want;
    for (let i = Math.max(0, want - 4000); i < Math.min(d.length, want + 8000); i++) if (Math.abs(d[i]) > 0.4) { at = i; break; }
    spriteShift = (at - want) / buf.sampleRate;
    sprite = buf;
  } catch {
    loading = false;
  }
}

function ctx() {
  if (!ac) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.55;
    const comp = ac.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 8;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    master.connect(comp).connect(ac.destination);
    // sample bus: soft hall send + a gentle presence lift so impacts cut through on phone speakers
    bus = ac.createGain();
    bus.gain.value = fxVol;
    const pres = ac.createBiquadFilter();
    pres.type = 'peaking';
    pres.frequency.value = 2200;
    pres.Q.value = 0.8;
    pres.gain.value = 2.5;
    const hp = ac.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 38;
    bus.connect(hp).connect(pres).connect(master);
    const conv = ac.createConvolver();
    conv.buffer = hallIR(ac);
    verb = ac.createGain();
    verb.gain.value = 0.5 * fxVol;
    const vlp = ac.createBiquadFilter();
    vlp.type = 'lowpass';
    vlp.frequency.value = 5200;
    verb.connect(conv).connect(vlp).connect(master);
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
    if (a) void loadBank(a);
    if (a && !ambGain) sfx.ambience(1);
    music.refresh();
  },
  /** effects + ambience volume 0..1 and score volume 0..1 */
  setVolumes(fx: number, mus: number) {
    fxVol = Math.max(0, Math.min(1, fx));
    musVol = Math.max(0, Math.min(1, mus));
    if (ac && bus && verb) {
      bus.gain.setTargetAtTime(fxVol, ac.currentTime, 0.05);
      verb.gain.setTargetAtTime(0.5 * fxVol, ac.currentTime, 0.05);
    }
    if (ambGain) sfx.ambience(ambWant);
    for (const l of WEATHER) if (l.gain) weatherLevel(l, l.want, 0.3);
    music.refresh();
  },
  setMuted(m: boolean) {
    muted = m;
    if (ambGain) sfx.ambience(ambWant);
    for (const l of WEATHER) if (l.gain) weatherLevel(l, l.want, 0.3);
    music.refresh();
  },
  get muted() { return muted; },
  play(name: string, vol = 1, pitch = 1) {
    // recording hook (tools/shot/rec-audio.mjs): log instead of needing a live audio device
    const w = globalThis as unknown as { __sfxLog?: [string, number, number, number, number][]; __sfxFrame?: number };
    if (w.__sfxLog) { w.__sfxLog.push([name, vol, pitch, pan, w.__sfxFrame ?? 0]); return; }
    if (muted) return;
    const a = ctx();
    if (!a || !master || a.state !== 'running') return;
    // throttle identical sounds so big fights don't turn into noise
    const now = a.currentTime;
    if (now - (lastPlayed.get(name) ?? -1) < 0.03) return;
    lastPlayed.set(name, now);
    if (!sprite) void loadBank(a);
    if (playBank(a, name, vol, pitch)) return;
    const r = R[name];
    if (!r) return;
    const g = a.createGain();
    g.gain.value = Math.min(1.5, vol);
    g.connect(master);
    r(a, g, now + 0.005, pitch);
    setTimeout(() => g.disconnect(), 3000);
  },
  /** the island's ambience bed (wind, falls, birds), faded in/out; `level` 0..1 */
  ambience(level: number) {
    ambWant = level;
    const a = ctx();
    if (!a || !master) return;
    if (!ambGain) {
      ambGain = a.createGain();
      ambGain.gain.value = 0;
      ambGain.connect(master);
      void fetch('/audio/ambience.mp3').then((r) => r.arrayBuffer()).then((b) => a.decodeAudioData(b)).then((buf) => {
        const src = a.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.loopStart = 0.02;
        src.loopEnd = buf.duration - 0.03;
        src.connect(ambGain!);
        src.start();
        sfx.ambience(ambWant);
      }).catch(() => undefined);
    }
    ambGain.gain.cancelScheduledValues(a.currentTime);
    ambGain.gain.setTargetAtTime(muted ? 0 : ambWant * 0.22 * fxVol, a.currentTime, 0.6);
  },
  /** rain bed for stormy rounds, `level` 0..1 (loaded on first need) */
  weather(rain: number, snow = 0) {
    weatherLevel(WEATHER[0], Math.round(rain * 20) / 20, 0.8);
    weatherLevel(WEATHER[1], Math.round(snow * 20) / 20, 0.8);
  },
  /** stereo position for the next sounds (-1 left .. 1 right); set by the stage per event */
  setPan(p: number) { pan = Math.max(-1, Math.min(1, p)); },
};

/** play from the designed bank; false when it can't (not loaded / unknown name / capped) */
function playBank(a: AudioContext, name: string, vol: number, pitch: number): boolean {
  const vs = BANK_SOUNDS[name];
  if (!sprite || !vs || !bus || !verb) return false;
  const live = voices.get(name) ?? 0;
  if (live >= (CAP[name] ?? 3) || total >= 28) return true; // swallowed on purpose
  // a different variant from last time
  let vi = Math.floor(Math.random() * vs.length);
  if (vs.length > 1 && vi === lastVariant.get(name)) vi = (vi + 1) % vs.length;
  lastVariant.set(name, vi);
  const [off, len] = vs[vi];
  const src = a.createBufferSource();
  src.buffer = sprite;
  src.playbackRate.value = pitch * (1 + (Math.random() - 0.5) * 0.07);
  const g = a.createGain();
  // stacked copies of one name get quieter so a flurry reads as one texture
  g.gain.value = Math.min(1.6, vol) * (LEVEL[name] ?? 0.6) * (live ? 0.75 ** live : 1);
  const p = a.createStereoPanner();
  p.pan.value = UI.has(name) ? 0 : pan * 0.7;
  src.connect(g).connect(p).connect(bus);
  if (!UI.has(name)) {
    const s = a.createGain();
    s.gain.value = name === 'legendary' || name === 'boom' || name === 'quake' ? 0.35 : 0.2;
    p.connect(s).connect(verb);
  }
  voices.set(name, live + 1);
  total++;
  src.onended = () => {
    voices.set(name, Math.max(0, (voices.get(name) ?? 1) - 1));
    total = Math.max(0, total - 1);
    g.disconnect();
  };
  src.start(a.currentTime + 0.002, off + spriteShift, len + 0.02);
  return true;
}

// ------------------------------------------------------------------ music
/**
 * Two composed loops (tools/music/compose.py): 'calm' for menus and planning, 'battle' for fights.
 * Each file holds a marker click, then the loop body; the click tells us the decoder's start offset so
 * the loop points are sample-accurate. Calm keeps running underneath (it resumes where it was);
 * the battle loop restarts from its first bar at every fight. Moods crossfade.
 */

type Mood = keyof typeof MUSIC;
interface Deck { buf: AudioBuffer | null; shift: number; gain: GainNode | null; src: AudioBufferSourceNode | null; loading: boolean }
const decks: Record<string, Deck> = {};
let musicBus: GainNode | null = null;
let musicOn = true;
let mood: Mood | null = null;
const MUSIC_LEVEL = 0.5;
/** temporary music level multiplier (cinematics) and when it ends (audio clock) */
let duckK = 1;
let duckUntil = 0;
// debug/test hook: deck state (loaded buffers, decoder offset, live sources)
(globalThis as unknown as { __music?: unknown }).__music = { decks, get mood() { return mood; } };

function deck(m: Mood): Deck {
  return (decks[m] ??= { buf: null, shift: 0, gain: null, src: null, loading: false });
}

async function loadDeck(a: AudioContext, m: Mood) {
  const d = deck(m);
  if (d.buf || d.loading) return;
  d.loading = true;
  try {
    const meta = MUSIC[m];
    const res = await fetch(meta.file);
    const buf = await a.decodeAudioData(await res.arrayBuffer());
    const ch = buf.getChannelData(0);
    const want = Math.round(meta.mark * buf.sampleRate);
    let at = want;
    for (let i = Math.max(0, want - 4000); i < Math.min(ch.length, want + 8000); i++) if (Math.abs(ch[i]) > 0.4) { at = i; break; }
    d.shift = (at - want) / buf.sampleRate;
    d.buf = buf;
    applyMood(true);
    // then fetch the other loops in the background so the first fight starts with its music
    for (const o of Object.keys(MUSIC) as Mood[]) if (!deck(o).buf && !deck(o).loading) { void loadDeck(a, o); break; }
  } catch {
    d.loading = false;
  }
}

/** the battle theme has four 8-bar phrases; each fight opens on the next one so fights don't all replay the intro */
let battlePhrase = 0;

function startDeck(a: AudioContext, m: Mood) {
  const d = deck(m);
  if (!d.buf || !musicBus) return;
  if (!d.gain) { d.gain = a.createGain(); d.gain.gain.value = 0; d.gain.connect(musicBus); }
  if (d.src) { try { d.src.stop(); } catch { /* already stopped */ } d.src.disconnect(); }
  const meta = MUSIC[m];
  const src = a.createBufferSource();
  src.buffer = d.buf;
  src.loop = true;
  src.loopStart = meta.body + d.shift;
  src.loopEnd = meta.body + d.shift + meta.loop;
  src.connect(d.gain);
  let at = 0;
  if (m === 'battle') { at = (battlePhrase % 4) * (meta.loop / 4); battlePhrase++; }
  src.start(a.currentTime + 0.02, meta.body + d.shift + at);
  d.src = src;
}

function applyMood(fresh = false) {
  const a = ac;
  if (!a || !master) return;
  if (!musicBus) { musicBus = a.createGain(); musicBus.connect(master); }
  const lvl = muted || !musicOn ? 0 : MUSIC_LEVEL * musVol;
  musicBus.gain.cancelScheduledValues(a.currentTime);
  if (duckUntil > a.currentTime) {
    musicBus.gain.setTargetAtTime(lvl * duckK, a.currentTime, 0.15);
    musicBus.gain.setTargetAtTime(lvl, duckUntil, 0.6);
  } else musicBus.gain.setTargetAtTime(lvl, a.currentTime, 0.25);
  for (const m of Object.keys(MUSIC) as Mood[]) {
    const d = deck(m);
    const want = m === mood ? 1 : 0;
    if (want && !d.buf) { void loadDeck(a, m); continue; }
    if (!d.buf) continue;
    if (want && !d.src) startDeck(a, m);
    if (!d.gain) continue;
    d.gain.gain.cancelScheduledValues(a.currentTime);
    d.gain.gain.setTargetAtTime(want, a.currentTime, want ? (fresh ? 0.5 : 0.35) : 0.45);
    // the battle loop starts over at each fight once it has faded out
    if (!want && m === 'battle' && d.src) {
      const s = d.src;
      d.src = null;
      setTimeout(() => { try { s.stop(); } catch { /* stopped */ } s.disconnect(); }, 2500);
    }
  }
}

export const music = {
  /** 'calm' (menus, planning), 'battle', or null for silence */
  play(m: Mood | null) {
    if (m === mood) return;
    mood = m;
    applyMood();
  },
  setEnabled(on: boolean) { musicOn = on; applyMood(); },
  /** dip the score to `k` of its level for `secs` (legendary cinematics carry their own sound) */
  duck(k: number, secs: number) {
    if (!ac) return;
    duckK = k;
    duckUntil = ac.currentTime + secs;
    applyMood();
  },
  /** re-apply after the audio context unlocks or mute changes */
  refresh() { applyMood(); },
};
