/**
 * Skin kit: restyle a hand-drawn hero without touching its drawing code.
 *
 * A skin is (1) a material swap table keyed by the hero's palette names
 * (tools/pix/<hero>.ts exports `M`), recoloured either with hand-picked ramps
 * or with `recolor`, which keeps the original value structure (so the hero's
 * careful light/shadow clusters survive) while moving hue and saturation with
 * pixel-artist hue shifting (shadows cooler, highlights warmer); and (2)
 * optional extra geometry drawn after the hero on the same canvas and depth
 * buffer: halos, crowns, light wings, orbiting motes, flames, weapon glows.
 * Extras are placed from the named points every hero returns (head, chest,
 * hands, weapon tip), so they follow every frame of every animation.
 */
import { mat, hex, add, mul, norm, type Mat, type RGB, type V3, type Canvas } from '../core';
import { ring, pixel } from '../humanoid';

// ------------------------------------------------------------------ colour
function rgb2hsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (p: number, q: number, t: number) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) return [l * 255, l * 255, l * 255].map(Math.round) as RGB;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map((v) => Math.round(v * 255)) as RGB;
}
/** move angle a toward b by k (0..1) along the short way */
const toward = (a: number, b: number, k: number) => a + ((((b - a) % 360) + 540) % 360 - 180) * k;

export interface Recolor {
  /** target hue (deg) */
  h: number;
  /** saturation (0..1) of the mid tones */
  s: number;
  /** lightness multiplier (default 1) and offset */
  l?: number;
  lo?: number;
  /** hue-shift strength: shadows toward violet, highlights toward gold (default 0.12) */
  shift?: number;
  emis?: number;
  ink?: string;
  style?: Mat['style'];
}

/** recolour a material keeping its value (lightness) structure */
export function recolor(m: Mat, o: Recolor): Mat {
  const k = o.shift ?? 0.12;
  const ramp = m.ramp.map((c, i) => {
    const [, , l0] = rgb2hsl(c);
    const d = i - 2;
    const hh = d < 0 ? toward(o.h, 255, -d * k) : toward(o.h, 52, d * k);
    const ss = Math.min(1, o.s * (i === 4 ? 0.75 : i === 0 ? 0.9 : 1));
    const ll = Math.max(0, Math.min(1, l0 * (o.l ?? 1) + (o.lo ?? 0)));
    return hsl2rgb(hh, ss, ll);
  });
  return { ...m, ramp, style: o.style ?? m.style, ink: o.ink ? hex(o.ink) : m.ink, emis: o.emis ?? m.emis };
}

/** a hand-picked ramp on the original material's style */
export const tones = (m: Mat, t: string[], o: Partial<Mat> = {}): Mat => ({ ...m, ramp: t.map(hex), ...o });

/** ready-made material for extras */
export const glow = (t: string[], tone = 2, emis = 1, ink?: string): Mat => mat(t, 'flat', { tone, emis, ink: ink ? hex(ink) : undefined });

// ------------------------------------------------------------------ skins
export interface ExtraCtx {
  /** 0..1 through the animation (loops wrap) */
  t: number;
  anim: string;
  loop: boolean;
}

export interface SkinArt {
  /** skin id (atlas key `<hero>@<id>`) */
  id: string;
  /** material swaps keyed by the hero's M names */
  mats: Record<string, Mat>;
  ink?: string;
  /** extra geometry drawn after the hero */
  extra?(cv: Canvas, P: Record<string, V3>, c: ExtraCtx): void;
}

export interface HeroSkins {
  hero: string;
  M: Record<string, Mat>;
  skins: SkinArt[];
}

// ------------------------------------------------------------------ extras
const TAU = Math.PI * 2;
const X: V3 = [1, 0, 0], Z: V3 = [0, 0, 1];

/** loops seamlessly in looping anims: whole cycles per loop */
export const phase = (c: ExtraCtx, cycles = 1) => c.t * cycles;

/** a glowing ring floating above the head */
export function halo(cv: Canvas, P: Record<string, V3>, m: Mat, o: { r?: number; y?: number; w?: number; tilt?: number; back?: number } = {}) {
  const c = add(P.head, [0, o.y ?? 0.27, -(o.back ?? 0.03)]);
  const t = (o.tilt ?? 12) * Math.PI / 180;
  const v: V3 = [0, Math.sin(t), Math.cos(t)];
  ring(cv, 'halo', m, c, X, v, o.r ?? 0.13, o.w ?? 0.018, { segs: 18, bias: -0.02 });
}

/** a spiked crown circling the head */
export function crown(cv: Canvas, P: Record<string, V3>, m: Mat, gem: Mat, o: { r?: number; y?: number; spikes?: number; h?: number; float?: number; c?: ExtraCtx } = {}) {
  const bob = o.c && o.float ? Math.sin(phase(o.c) * TAU) * o.float : 0;
  const c = add(P.head, [0, (o.y ?? 0.13) + bob, 0]);
  const R = o.r ?? 0.135, n = o.spikes ?? 5;
  ring(cv, 'crownBand', m, c, X, Z, R, 0.02, { segs: 16 });
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + Math.PI / 2;
    const b = add(c, [Math.cos(a) * R, 0.01, Math.sin(a) * R]);
    const tall = (o.h ?? 0.075) * (i === 0 ? 1.35 : 1);
    cv.capsule('crownSpike' + i, m, b, add(b, [Math.cos(a) * 0.012, tall, Math.sin(a) * 0.012]), 0.02, 0.006);
    if (i === 0) pixel(cv, 'crownGem', gem, add(b, [0, 0.025, 0.01]), 3, { emis: 1 });
  }
}

/** small glowing motes orbiting the body (embers, stars, petals) */
export function motes(cv: Canvas, P: Record<string, V3>, m: Mat, c: ExtraCtx, o: { n?: number; r?: number; y0?: number; y1?: number; cycles?: number; rise?: boolean; tone?: number; big?: number } = {}) {
  const n = o.n ?? 6, R = o.r ?? 0.34;
  const base = P.chest[1];
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const a = (k + phase(c, o.cycles ?? 1) * (i % 2 ? 1 : -0.7)) * TAU;
    let y: number;
    if (o.rise) y = (o.y0 ?? -0.6) + (((k * 1.7 + phase(c, o.cycles ?? 1)) % 1)) * ((o.y1 ?? 0.6) - (o.y0 ?? -0.6));
    else y = (o.y0 ?? -0.25) + ((o.y1 ?? 0.35) - (o.y0 ?? -0.25)) * (0.5 + 0.5 * Math.sin(k * 9.1 + phase(c) * TAU));
    const rr = R * (0.75 + 0.25 * Math.sin(k * 5.3));
    const at: V3 = [P.chest[0] + Math.cos(a) * rr, base + y, P.chest[2] + Math.sin(a) * rr];
    const big = (o.big ?? 0) > 0 && i % 3 === 0;
    if (big) cv.decal('moteB' + i, m, at, ['.x.', 'xXx', '.x.'], { x: 2, X: 4 }, { depthBias: 0, noLine: true, emis: 1 });
    else pixel(cv, 'mote' + i, m, at, o.tone ?? 3, { depthBias: 0, emis: 1 });
  }
}

/** larger orbs or shards circling at a height */
export function orbit(cv: Canvas, P: Record<string, V3>, m: Mat, c: ExtraCtx, o: { n?: number; r?: number; y?: number; size?: number; cycles?: number; shard?: boolean; around?: string } = {}) {
  const n = o.n ?? 3, R = o.r ?? 0.32;
  const ctr = P[o.around ?? 'chest'];
  for (let i = 0; i < n; i++) {
    const a = (i / n + phase(c, o.cycles ?? 1)) * TAU;
    const bob = Math.sin((i / n + phase(c, 2)) * TAU) * 0.03;
    const at: V3 = [ctr[0] + Math.cos(a) * R, ctr[1] + (o.y ?? 0.1) + bob, ctr[2] + Math.sin(a) * R];
    const s = o.size ?? 0.035;
    if (o.shard) cv.capsule('shard' + i, m, add(at, [0, -s * 1.6, 0]), add(at, [0, s * 1.6, 0]), s, s * 0.15, { snapEnds: false });
    else cv.ellipsoid('orb' + i, m, at, [s, s, s]);
  }
}

/** luminous feathered wings from the back; flap follows the anim */
export function wings(cv: Canvas, P: Record<string, V3>, m: Mat, edge: Mat, c: ExtraCtx, o: { span?: number; feathers?: number; y?: number; flap?: number; droop?: number; width?: number } = {}) {
  const span = o.span ?? 0.5, n = o.feathers ?? 5;
  const flap = Math.sin(phase(c) * TAU) * (o.flap ?? 7);
  for (const s of [-1, 1]) {
    const root: V3 = add(P.chest, [s * 0.07, (o.y ?? 0.08), -0.13]);
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const ang = ((58 - k * 88 + flap * (1 - k * 0.5)) * Math.PI) / 180;
      const len = span * (1 - k * 0.42);
      const dir: V3 = norm([s * Math.cos(ang), Math.sin(ang), -0.35 - k * 0.15]);
      const tip = add(root, mul(dir, len));
      const dy = dir[1];
      const perp: V3 = norm([-dir[0] * dy, 1 - dy * dy, -dir[2] * dy]);
      const w = (o.width ?? 0.085) * (1 - k * 0.25);
      const mid = add(root, mul(dir, len * 0.58));
      cv.poly('wing' + s + i, i % 2 ? edge : m, [add(root, mul(perp, w * 0.25)), add(mid, mul(perp, w)), tip, add(mid, mul(perp, -w * 0.7)), add(root, mul(perp, -w * 0.2))], { bias: -0.08 - k * 0.01 });
    }
  }
}

/** flickering flame tongues rising from a point (burning crown, hands, weapon) */
export function flames(cv: Canvas, at: V3, m: Mat, core: Mat, c: ExtraCtx, o: { n?: number; r?: number; h?: number; w?: number; name?: string } = {}) {
  const n = o.n ?? 5, R = o.r ?? 0.06, H = o.h ?? 0.14, W = o.w ?? 0.03;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + 0.6;
    const fl = 0.65 + 0.35 * Math.sin((phase(c, 3) + i * 0.37) * TAU);
    const b: V3 = add(at, [Math.cos(a) * R, 0, Math.sin(a) * R]);
    const tip: V3 = add(b, [Math.sin((phase(c, 2) + i * 0.21) * TAU) * 0.02, H * fl * (i % 2 ? 0.75 : 1), 0]);
    cv.capsule((o.name ?? 'flame') + i, i === 0 ? core : m, b, tip, W, 0.004, { snapEnds: false, bias: 0.01 });
  }
}

/** a glowing edge along the weapon (hand -> tip), drawn just behind it */
export function weaponGlow(cv: Canvas, P: Record<string, V3>, m: Mat, o: { from?: string; to?: string; r?: number; r2?: number } = {}) {
  const a = P[o.from ?? 'handR'], b = P[o.to ?? 'tip'];
  if (!a || !b) return;
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  if (Math.hypot(d[0], d[1], d[2]) < 0.12) return;
  cv.capsule('wglow', m, a, b, o.r ?? 0.035, o.r2 ?? 0.05, { bias: -0.03, snapEnds: false, noLine: true });
}

/** curved horns from the temples */
export function horns(cv: Canvas, P: Record<string, V3>, m: Mat, o: { len?: number; curl?: number; w?: number; y?: number; x?: number } = {}) {
  const L = o.len ?? 0.2, cu = o.curl ?? 0.6;
  for (const s of [-1, 1]) {
    let p: V3 = add(P.head, [s * (o.x ?? 0.11), o.y ?? 0.08, -0.02]);
    const seg = 5;
    for (let i = 0; i < seg; i++) {
      const k = i / seg;
      const dir: V3 = norm([s * (1 - k * cu * 1.3), 0.6 + k * cu, -0.25 - k * 0.3]);
      const q = add(p, mul(dir, L / seg));
      cv.capsule('horn' + s + i, m, p, q, (o.w ?? 0.035) * (1 - k * 0.75), (o.w ?? 0.035) * (1 - (k + 1 / seg) * 0.75));
      p = q;
    }
  }
}

export { mat, hex };
