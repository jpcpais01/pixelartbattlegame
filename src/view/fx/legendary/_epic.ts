/**
 * The legendary "signature": what every legendary cinematic shares on top of
 * its own set piece, so each one reads as an event that takes over the arena.
 *
 *  - invocation: the caster is crowned by a pillar of light reaching the sky,
 *    a sigil blooms at their feet and motes are drawn in from all around;
 *  - domain: a huge rotating rune circle is written across the target ground
 *    (outer ring, counter-rotating inner circle, glow pool) and charges up;
 *  - sky shafts: slow light curtains sweeping the arena;
 *  - storm: themed weather for the whole shot (embers, snow, petals, stars);
 *  - impact(power): the shared hit grammar (flash, shake, chroma, shock,
 *    rings, ground cracks, debris, smoke, light, hitstop/slowmo for the big ones);
 *  - finale(): the domain flares and collapses into one point of light, then
 *    an aftermath of drifting sparks while the arena comes back.
 *
 * Everything is spawned through c.vfx, so a cutscene skin's colour filter
 * (fx/skinned.ts) recolours it like the rest of the cinematic.
 */
import type { FxCtx, LegEv } from '../api';
import { E, mixc, type C3 } from '../../vfx';
import { Kind } from '../../../render/renderer';

type PKind = 'square' | 'spark' | 'glow' | 'ember' | 'shard' | 'petal' | 'smoke' | 'star';
const WHITE: C3 = [1, 1, 1];
const ROCK: C3[] = [[0.5, 0.45, 0.42], [0.28, 0.25, 0.26]];
const DUST: C3 = [0.76, 0.7, 0.64];
const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

export interface EpicOpts {
  /** core / edge colours of this legendary */
  col: C3;
  col2: C3;
  /** domain centre (world) and radius (units) */
  x: number;
  z: number;
  r?: number;
  /** weather for the shot: particle kind, ramp, rise (>0 up, <0 falls from the sky), per-second rate */
  storm?: { kind: PKind; colors: C3[]; rise: number; rate?: number; size?: [number, number] };
  /** number of sky shafts (0 = none) */
  rays?: number;
  /** domain style: 'runes' (default), 'none' */
  domain?: 'runes' | 'none';
  /** seconds of invocation at the caster (0 skips) */
  invoke?: number;
}

export class Epic {
  private t = 0;
  private charge = 0;
  private pulse = 0;
  private ending = -1;
  private gone = false;
  private acc = 0;
  private hot: C3;
  private ux: number;
  private uz: number;
  constructor(private c: FxCtx, private e: LegEv, private o: EpicOpts) {
    this.hot = mixc(o.col, WHITE, 0.55);
    const p = c.pos(e.u);
    this.ux = p?.x ?? e.x;
    this.uz = p?.z ?? e.z;
    if ((o.invoke ?? 1.2) > 0) this.invocation(o.invoke ?? 1.2);
  }

  /** pulse the domain (small beats that don't deserve a full impact) */
  bump(k = 0.5) {
    this.pulse = Math.min(1.5, this.pulse + k);
  }

  /** move the domain (e.g. it follows the target cluster) */
  at(x: number, z: number) {
    this.o.x = x;
    this.o.z = z;
  }

  private invocation(dur: number) {
    const { c, o } = this;
    const u = this.e.u, X = this.ux, Z = this.uz;
    c.sound('holy', 0.5, 0.55);
    // pillar to the sky: a thin core that swells, then thins away
    c.vfx.shape({ kind: Kind.Beam, x: X, z: Z + 0.02, y: 5.2, w: 340, h: E.lerp(6, 20, (k) => E.pulse(Math.min(1, k * 1.6))), rot: Math.PI / 2, col: this.hot, col2: o.col, p2: 0.55, alpha: E.fadeInOut(0.08, 0.6), life: dur + 0.4, inten: 1.3 });
    c.vfx.shape({ kind: Kind.Beam, x: X, z: Z + 0.03, y: 5.2, w: 340, h: E.lerp(2, 7, E.out), rot: Math.PI / 2, col: WHITE, col2: this.hot, p2: 0.2, alpha: E.fadeInOut(0.05, 0.55), life: dur + 0.3, inten: 2 });
    // sigil at the feet
    c.vfx.shape({ kind: Kind.Runes, layer: 'add', flat: true, x: X, z: Z, y: 0.03, w: E.lerp(16, 64, E.outBack), p1: 2.4, p2: 3, col: this.hot, col2: o.col, alpha: E.fadeInOut(0.1, 0.75), life: dur + 0.5, inten: 1.2 });
    c.vfx.shape({ kind: Kind.Glow, layer: 'add', flat: true, x: X, z: Z, y: 0.02, w: E.lerp(40, 80, E.out), col: o.col, col2: o.col2, p1: 1.2, alpha: (k: number) => 0.4 * E.fadeInOut(0.1, 0.7)(k), life: dur + 0.5, inten: 0.6, depthBias: -30 });
    c.vfx.shape({ kind: Kind.Glow, follow: u, x: 0, z: 0.05, y: 0.9, w: E.lerp(16, 40, E.pulse), col: this.hot, col2: o.col, alpha: (k: number) => 0.6 * E.fadeOut(0.5)(k), life: dur, inten: 0.8 });
    // motes drawn in from all around, rising up the pillar
    for (let i = 0; i < 4; i++) c.vfx.burst({ x: X, z: Z, y: 0.3, n: 8, radius: 2.6 - i * 0.3, speed: [-2.6, -1.6], swirl: 1.4, up: [0.6, 1.6], life: [0.7, 1], size: [1, 2], colors: [this.hot, o.col, o.col2], kind: 'glow', inten: 1.5, delay: i * dur * 0.2 });
    c.vfx.burst({ x: X, z: Z, y: 1, n: 18, speed: [0, 0.3], up: [3, 7], life: [0.6, 1.1], size: [1, 2], colors: [WHITE, this.hot, o.col], kind: 'spark', inten: 1.6, delay: dur * 0.5 });
    c.vfx.light({ x: X, z: Z, y: 2, col: o.col, r: 4, i: E.lerp(0, 2.2, E.pulse), life: dur + 0.3 });
  }

  /** per-frame: domain, shafts, weather. Call from the cinematic's update. */
  update(dt: number) {
    const { c, o } = this;
    this.t += dt;
    if (this.gone) return;
    const t = this.t;
    const fade = this.ending < 0 ? 1 : clamp(1 - (t - this.ending) / 0.5);
    if (this.ending >= 0 && fade <= 0) { this.gone = true; return; }
    this.charge = Math.min(1, this.charge + dt / 1.4);
    this.pulse = Math.max(0, this.pulse - dt * 2.2);
    const ch = E.out(this.charge), pu = this.pulse;
    const life = dt * 1.05 + 0.001;
    const R = (o.r ?? 3) * 30;
    if ((o.domain ?? 'runes') === 'runes') {
      const a = fade * ch;
      const w = R * 2 * (0.4 + 0.6 * ch) * (1 + 0.05 * pu);
      c.vfx.shape({ kind: Kind.Glow, layer: 'add', flat: true, x: o.x, z: o.z, y: 0.02, w: w * 1.15, col: o.col, col2: o.col2, p1: 1.3, alpha: a * (0.1 + 0.14 * Math.min(1, pu)), life, inten: 0.5 + 0.3 * Math.min(1, pu), depthBias: -30 });
      c.vfx.shape({ kind: Kind.Runes, layer: 'ground', flat: true, x: o.x, z: o.z, y: 0, w, p1: 0.35, p2: 5, col: this.hot, col2: o.col, alpha: a, life, inten: 1.1 + Math.min(1, pu) * 0.6 });
      c.vfx.shape({ kind: Kind.Runes, layer: 'ground', flat: true, x: o.x, z: o.z, y: 0, w: w * 0.56, p1: -0.6, p2: 3, col: o.col, col2: this.hot, alpha: a, life, inten: 1.3 + Math.min(1, pu) * 0.6, depthBias: 1 });
      c.vfx.shape({ kind: Kind.Ring, layer: 'ground', flat: true, x: o.x, z: o.z, y: 0, w: w * 1.22, p1: 2, col: this.hot, col2: o.col, alpha: a * 0.85, life, inten: 1.2 + Math.min(1, pu) * 0.6, depthBias: 2 });
    }
    // sky shafts: slow light curtains leaning in from above
    const n = o.rays ?? 3;
    for (let i = 0; i < n; i++) {
      const ph = i * 2.39 + this.e.t * 0.01;
      const sx = o.x + Math.sin(t * 0.35 + ph) * 3.2 + (i - (n - 1) / 2) * 1.8;
      const sz = o.z + Math.cos(t * 0.27 + ph * 1.3) * 1.2;
      const a = fade * ch * (0.1 + 0.05 * Math.sin(t * 1.7 + ph)) * (1 + 0.5 * Math.min(1, pu));
      c.vfx.shape({ kind: Kind.Beam, x: sx, z: sz, y: 6, w: 420, h: 16 + 6 * Math.sin(t + ph), rot: Math.PI / 2 + 0.12 * Math.sin(ph), col: o.col, col2: o.col2, p2: 0.8, alpha: a, life, inten: 0.5 });
    }
    // weather
    const s = o.storm;
    if (s) {
      this.acc += dt * (s.rate ?? 26) * fade;
      while (this.acc >= 1) {
        this.acc -= 1;
        const x = o.x + (Math.random() - 0.5) * 14, z = o.z + (Math.random() - 0.5) * 9;
        const fall = s.rise < 0;
        c.vfx.burst({ x, z, y: fall ? 4 + Math.random() * 3 : Math.random() * 0.6, n: 1, speed: [0.1, 0.6], dir: fall ? 0.3 : -Math.PI / 2, spread: 1, up: fall ? [s.rise * 1.2, s.rise * 0.6] : [s.rise * 0.6, s.rise * 1.4], gravity: fall ? -0.2 : -0.4 * s.rise, drag: 0.4, life: fall ? [1.6, 2.6] : [1.2, 2.2], size: s.size ?? [1, 2], colors: s.colors, kind: s.kind, inten: 1.2 });
      }
    }
  }

  /** the shared hit grammar; power 0..1 (1 = the climax) */
  impact(x: number, z: number, power = 0.6, o: { col?: C3; col2?: C3; crack?: boolean; debris?: boolean; slowmo?: boolean; core?: boolean } = {}) {
    const { c } = this;
    const p = clamp(power);
    const col = o.col ?? this.o.col, col2 = o.col2 ?? this.o.col2, hot = mixc(col, WHITE, 0.55);
    this.pulse = Math.min(1.5, this.pulse + 0.6 + p);
    c.dir.flash(hot, 0.05 + 0.12 * p, 0.08 + 0.08 * p);
    c.dir.shake(2.5 + 6 * p, 0.2 + 0.3 * p);
    c.dir.ca(0.3 + 0.9 * p, 0.25 + 0.2 * p);
    c.dir.shock(x, z, 0.5 + 0.9 * p, 1.4, 0.5 + 0.3 * p);
    if (p >= 0.8) c.dir.hitstop(0.07);
    if (o.slowmo) c.dir.slowmo(0.35, 0.4);
    if (p >= 0.7) c.dir.speedLines(0.6 * p, 0.5, x, z);
    // a small white core (the set piece brings its own bloom)
    if (o.core) c.vfx.shape({ kind: Kind.Glow, x, z: z + 0.1, y: 0.6, w: E.lerp(24, 44 + 50 * p, E.out), col: WHITE, col2: hot, alpha: (k: number) => 0.7 * (1 - k), life: 0.16 + 0.06 * p, inten: 1.2 });
    c.vfx.shape({ kind: Kind.Glow, layer: 'add', flat: true, x, z, y: 0.02, w: E.lerp(60, 120 + 100 * p, E.out), col, col2, p1: 1.2, alpha: (k: number) => 0.3 * (1 - k), life: 0.6 + 0.4 * p, inten: 0.6, depthBias: -30 });
    for (let k = 0; k < 1 + Math.round(p * 2); k++) c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x, z, y: 0.03, w: E.lerp(30, 120 + 240 * p + k * 40, E.out), p1: 0.14 - k * 0.02, p2: E.lerp(0, 1, E.in), col: k ? col : hot, col2, life: 0.5 + k * 0.12, delay: k * 0.07, inten: 1.6, e3: x * 3.1 + z * 1.7 + k });
    // ground: cracks that keep an ember of the colour, then weather away
    if (o.crack ?? true) c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: 50 + 80 * p, p1: 8 + Math.round(6 * p), p2: (k: number) => (k < 0.3 ? 1 : 0), col: [0.14, 0.12, 0.13], col2: col, inten: E.lerp(1.4, 0, (k) => Math.min(1, k * 3)), alpha: E.fadeOut(0.55), life: 4 + 2 * p, e3: x * 0.37 + z, depthBias: 3 });
    if (o.debris ?? true) {
      c.vfx.burst({ x, z, y: 0.1, n: Math.round(8 + 18 * p), speed: [1, 3 + 3 * p], up: [3, 6 + 4 * p], gravity: 16, life: [0.5, 1], size: [1, 3], colors: ROCK, kind: 'shard', additive: false, radius: 0.3 });
      c.vfx.burst({ x, z, y: 0.12, n: Math.round(10 + 20 * p), speed: [1.2, 3 + 2 * p], up: [0.2, 0.8], drag: 3.5, life: [0.5, 1.1], size: [4, 8 + 4 * p], colors: [DUST, mixc(DUST, col2, 0.3)], kind: 'smoke', additive: false, radius: 0.4 });
    }
    c.vfx.burst({ x, z, y: 0.5, n: Math.round(14 + 26 * p), speed: [2, 5 + 4 * p], up: [1, 5], gravity: 6, life: [0.3, 0.7], size: [1, 2], colors: [WHITE, hot, col], kind: 'spark', inten: 1.7 });
    c.vfx.burst({ x, z, y: 0.3, n: Math.round(6 + 12 * p), speed: [0.2, 1], up: [1, 3], drag: 1, life: [0.8, 1.6], size: [1, 2], colors: [hot, col, col2], kind: 'ember', inten: 1.4, radius: 0.6 });
    c.vfx.light({ x, z, y: 1, col: hot, r: 3 + 4 * p, i: E.lerp(2 + 3 * p, 0, E.out), life: 0.5 + 0.3 * p });
  }

  /** the domain flares and folds into one point of light; then an aftermath of drifting sparks */
  finale(power = 1) {
    const { c, o } = this;
    const X = o.x, Z = o.z, R = (o.r ?? 3) * 30;
    this.ending = this.t;
    c.sound('holy', 0.6, 0.8);
    c.vfx.shape({ kind: Kind.Runes, layer: 'add', flat: true, x: X, z: Z, y: 0.04, w: E.lerp(R * 2.4, 6, E.in), p1: 3, p2: 5, col: WHITE, col2: this.hot, alpha: E.fadeOut(0.7), life: 0.45, inten: 2 });
    c.vfx.shape({ kind: Kind.Glow, x: X, z: Z + 0.1, y: 0.4, w: E.lerp(20, 120 * power, (k) => E.pulse(k)), col: WHITE, col2: this.hot, alpha: 0.7, life: 0.6, delay: 0.35, inten: 1.3 });
    c.vfx.shape({ kind: Kind.Beam, x: X, z: Z + 0.05, y: 5, w: 330, h: E.lerp(30, 2, E.out), rot: Math.PI / 2, col: WHITE, col2: this.hot, p2: 0.4, alpha: E.fadeOut(0.3), life: 0.6, delay: 0.38, inten: 2 });
    c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: X, z: Z, y: 0.03, w: E.lerp(20, R * 3.4, E.out), p1: 0.1, p2: E.lerp(0, 1, E.in), col: this.hot, col2: o.col, life: 0.7, delay: 0.4, inten: 1.6, e3: 7 });
    c.vfx.burst({ x: X, z: Z, y: 0.2, n: 40, radius: R / 30, speed: [-3, -2], up: [0.5, 2], life: [0.35, 0.45], size: [1, 2], colors: [WHITE, this.hot, o.col], kind: 'spark', inten: 1.7 });
    c.vfx.burst({ x: X, z: Z, y: 0.3, n: 50, speed: [1, 4], up: [2, 6], gravity: 1.5, drag: 0.8, life: [1.2, 2.4], size: [1, 2], colors: [WHITE, this.hot, o.col, o.col2], kind: 'star', inten: 1.6, delay: 0.4, radius: 0.5 });
    c.vfx.light({ x: X, z: Z, y: 1.2, col: this.hot, r: 7, i: E.lerp(4, 0, E.out), life: 0.9, delay: 0.38 });
    setTimeoutView(c, 0.4, () => { c.dir.flash(this.hot, 0.22, 0.16); c.dir.shake(4, 0.3); c.sound('boom', 0.6, 0.7); });
  }
}

/** call fn after `sec` of view time (vfx clock, so slowmo/hitstop keep it in step) */
export function setTimeoutView(c: FxCtx, sec: number, fn: () => void) {
  let t = 0, done = false;
  c.vfx.run({ life: sec + 0.05, update: (dt: number) => { t += dt; if (!done && t >= sec) { done = true; fn(); } } });
}

/** centre of the living enemies of a unit (falls back to the given point) */
export function foeCentre(c: FxCtx, uid: number, x = 0, z = 0) {
  const tm = c.team(uid);
  let sx = 0, sz = 0, n = 0;
  for (const u of c.battle.units) if (u.alive && u.team !== tm) { sx += u.x; sz += u.z; n++; }
  return n ? { x: sx / n, z: sz / n } : { x, z };
}
/** centre of the living allies of a unit */
export function allyCentre(c: FxCtx, uid: number, x = 0, z = 0) {
  const tm = c.team(uid);
  let sx = 0, sz = 0, n = 0;
  for (const u of c.battle.units) if (u.alive && u.team === tm) { sx += u.x; sz += u.z; n++; }
  return n ? { x: sx / n, z: sz / n } : { x, z };
}
