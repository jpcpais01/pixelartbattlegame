/**
 * Hand-style 2D painters for things that are better drawn than modelled:
 * looping waterfall frames (streaks scroll by exactly one period per loop),
 * splash foam, mist and tiny birds. Same palette rules as the 3D bake.
 */
import { type RGB, hex } from '../color';
import type { Img } from './shade';
import { bayer } from './shade';
import { hash2i, vnoise2 } from './lib';

export const WATER: RGB[] = ['#24406a', '#336494', '#4f8fbf', '#86c3e2', '#cfeff7', '#f6feff'].map(hex);

function blank(w: number, h: number): Img {
  return { w, h, color: new Uint8ClampedArray(w * h * 4), nrm: new Uint8ClampedArray(w * h * 4) };
}
function put(img: Img, x: number, y: number, c: RGB, emis = 0.2, nx = 0.5, ny = 0.62) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4;
  img.color[i] = c[0]; img.color[i + 1] = c[1]; img.color[i + 2] = c[2]; img.color[i + 3] = 255;
  img.nrm[i] = nx * 255; img.nrm[i + 1] = ny * 255; img.nrm[i + 2] = emis * 255; img.nrm[i + 3] = 255;
}

export interface FallOpts {
  w: number;
  h: number;
  frames: number;
  /** streak period in px (content moves exactly one period over the loop) */
  period: number;
  /** half width of the sheet at row y (px) and its centre */
  half: (y: number) => number;
  cx: number;
  /** rows where the water starts fading into mist (dithered) */
  fade0: number;
  fade1: number;
  /** splash foam at the bottom (canal impact) */
  splash?: boolean;
  seed: number;
  /** white curl along the top lip */
  lip?: boolean;
}

/** periodic smooth random sequence */
function seq(n: number, seed: number) {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = hash2i(i * 7 + seed, seed * 3 + 11);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = (a[i] * 2 + a[(i + 1) % n] + a[(i + n - 1) % n]) / 4;
  return b;
}

export function paintFall(o: FallOpts): Img[] {
  const out: Img[] = [];
  const cols = o.w;
  const seqs = Array.from({ length: cols }, (_, x) => seq(o.period, o.seed * 31 + x * 3));
  const offs = Array.from({ length: cols }, (_, x) => Math.floor(hash2i(x + o.seed, 77) * o.period));
  for (let f = 0; f < o.frames; f++) {
    const img = blank(o.w, o.h);
    const shift = Math.round((f / o.frames) * o.period);
    for (let y = 0; y < o.h; y++) {
      const hw = o.half(y);
      if (hw <= 0) continue;
      const x0 = Math.round(o.cx - hw), x1 = Math.round(o.cx + hw);
      for (let x = x0; x <= x1; x++) {
        if (x < 0 || x >= o.w) continue;
        // fade into mist with ordered dither
        if (y > o.fade0) {
          const k = (y - o.fade0) / Math.max(1, o.fade1 - o.fade0);
          if (bayer(x, y + f * 0) < k) continue;
        }
        const edge = Math.min(x - x0, x1 - x);
        const s = seqs[x][(((y - shift + offs[x]) % o.period) + o.period) % o.period];
        let v = s * 1.15 + (edge === 0 ? -0.45 : edge === 1 ? -0.15 : 0.12);
        v += (vnoise2(x * 0.7, (y - shift) * 0.25 + o.seed) - 0.5) * 0.35;
        let idx = v < 0.42 ? 1 : v < 0.6 ? 2 : v < 0.76 ? 3 : v < 0.88 ? 4 : 5;
        if (o.lip && y < 2) idx = Math.max(idx, 4 - y);
        put(img, x, y, WATER[idx], idx >= 4 ? 0.45 : 0.22);
      }
    }
    if (o.splash) {
      // foam churn: a few white/pale blobs that change every frame
      const by = o.h - 4;
      for (let k = 0; k < 9; k++) {
        const r = hash2i(k * 13 + f * 7, o.seed + 5);
        const bx = Math.round(o.cx + (hash2i(k * 5 + f * 3, o.seed) - 0.5) * (o.half(by) * 2 + 4));
        const yy = by + Math.round(hash2i(k + f * 11, 9) * 3) - 1;
        const rad = r > 0.6 ? 1 : 0;
        for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad - 1; dx <= rad + 1; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > rad + 1) continue;
          put(img, bx + dx, yy + dy, WATER[r > 0.3 ? 5 : 4], 0.5);
        }
      }
    }
    out.push(img);
  }
  return out;
}

/** tiny bird silhouettes, 3 wing poses: up, level, down */
export function paintBirds(): Img[] {
  const poses = [
    ['X...X', '.X.X.', '..X..'],
    ['.....', 'XXXXX', '..X..'],
    ['..X..', '.XXX.', 'X...X'],
  ];
  const c = hex('#3a3150');
  return poses.map((p) => {
    const img = blank(5, 3);
    p.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'X') put(img, x, y, c, 0, 0.5, 0.75); }));
    return img;
  });
}

/** cumulus puff: crisp pixel-art cloud, lit from the upper left, flat base */
export function paintCloud(w: number, h: number, seed: number): Img {
  const img = blank(w, h);
  const tones = ['#b9a2c2', '#d6c0d2', '#ecdbe2', '#fbf2f2'].map(hex);
  const base = h - 1;
  const bumps: [number, number, number][] = [];
  const n = Math.max(4, Math.round(w / 12));
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const mid = 1 - Math.abs(u - 0.45) * 2;
    const r = h * (0.28 + 0.42 * Math.max(0, mid)) * (0.85 + hash2i(i + 9, seed) * 0.3);
    const cx = 4 + u * (w - 8) + (hash2i(i, seed) - 0.5) * 4;
    bumps.push([cx, base - r * 0.55, r]);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (y + 0.5 > base) continue;
    let best = -1, lx = 0, ly = 0;
    for (const [cx, cy, r] of bumps) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const q = (dx * dx + dy * dy) / (r * r);
      if (q < 1 && (best < 0 || cy - r < bumps[best][1] - bumps[best][2])) { best = bumps.indexOf(bumps.find((b) => b[0] === cx)!); lx = dx / r; ly = dy / r; }
    }
    if (best < 0) continue;
    const light = -lx * 0.5 - ly * 0.85;
    const fromBase = base - y;
    let k = light > 0.5 ? 3 : light > -0.1 ? 2 : 1;
    if (fromBase < 3) k = Math.min(k, 1);
    if (fromBase < 1.5) k = 0;
    put(img, x, y, tones[k], 0, 0.5, 0.75);
  }
  return img;
}
