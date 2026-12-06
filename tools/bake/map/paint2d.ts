/**
 * Hand-style 2D painters for things that are better drawn than modelled:
 * looping waterfall frames (streaks scroll by exactly one period per loop),
 * splash foam, tileable cloud banks, puffs and tiny birds. Same palette rules
 * as the 3D bake: hard bands, light from the upper left, no soft gradients.
 */
import { type RGB, hex, mix } from '../color';
import type { Img } from './shade';
import { bayer } from './shade';
import { hash2i, vnoise2 } from './lib';

export const WATER: RGB[] = ['#22385e', '#2f5585', '#4682b4', '#74b2d8', '#b8e4f4', '#effcff'].map(hex);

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
  /** foam churn at the bottom (lands in the canal) */
  foam?: boolean;
  seed: number;
  /** white curl along the top lip */
  lip?: boolean;
  /** mix toward the sky haze (distant falls) */
  haze?: number;
}

function seq(n: number, seed: number) {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = hash2i(i * 7 + seed, seed * 3 + 11);
  const b = new Float32Array(n);
  for (let i = 0; i < n; i++) b[i] = (a[i] * 2 + a[(i + 1) % n] + a[(i + n - 1) % n]) / 4;
  return b;
}

export function paintFall(o: FallOpts): Img[] {
  const out: Img[] = [];
  const HZ = hex('#c9b7d6');
  const tint = (c: RGB) => (o.haze ? mix(c, HZ, o.haze) : c);
  const seqs = Array.from({ length: o.w }, (_, x) => seq(o.period, o.seed * 31 + x * 3));
  const offs = Array.from({ length: o.w }, (_, x) => Math.floor(hash2i(x + o.seed, 77) * o.period));
  for (let f = 0; f < o.frames; f++) {
    const img = blank(o.w, o.h);
    const shift = Math.round((f / o.frames) * o.period);
    for (let y = 0; y < o.h; y++) {
      const hw = o.half(y);
      if (hw <= 0) continue;
      const x0 = Math.round(o.cx - hw), x1 = Math.round(o.cx + hw);
      for (let x = x0; x <= x1; x++) {
        if (x < 0 || x >= o.w) continue;
        if (y > o.fade0) {
          const k = (y - o.fade0) / Math.max(1, o.fade1 - o.fade0);
          // the dither pattern scrolls with the water so the fade reads as falling spray
          if (bayer(x, y - shift) < k) continue;
        }
        const edge = Math.min(x - x0, x1 - x);
        const across = (x - x0) / Math.max(1, x1 - x0); // 0 left .. 1 right
        const s = seqs[x][(((y - shift + offs[x]) % o.period) + o.period) % o.period];
        // light from the left: brighter left third, shaded right edge
        let v = s * 1.1 + 0.18 - across * 0.32 + (edge === 0 ? -0.35 : 0);
        v += (vnoise2(x * 0.7, (y - shift) * 0.22 + o.seed) - 0.5) * 0.3;
        let idx = v < 0.3 ? 1 : v < 0.52 ? 2 : v < 0.7 ? 3 : v < 0.84 ? 4 : 5;
        if (edge === 0 && idx > 3) idx = 3;
        if (o.lip && y < 3) idx = Math.max(idx, 5 - y);
        put(img, x, y, tint(WATER[idx]), idx >= 4 ? 0.35 : 0.15);
      }
    }
    if (o.foam) {
      // churn at the landing: white blobs that boil every frame + droplets
      const by = o.h - 3;
      const hw = o.half(by) + 2;
      for (let k = 0; k < 12; k++) {
        const r = hash2i(k * 13 + f * 7, o.seed + 5);
        const bx = Math.round(o.cx + (hash2i(k * 5 + f * 3, o.seed) - 0.5) * hw * 2.2);
        const yy = by + Math.round(hash2i(k + f * 11, 9) * 3) - 1;
        const rad = r > 0.55 ? 1 : 0;
        for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad - 1; dx <= rad + 1; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > rad + 1) continue;
          put(img, bx + dx, yy + dy, tint(WATER[r > 0.3 ? 5 : 4]), 0.4);
        }
      }
      for (let k = 0; k < 4; k++) {
        const dx = Math.round((hash2i(k * 3 + f * 5, 21) - 0.5) * (hw * 2 + 4));
        const dy = -2 - Math.round(hash2i(k + f * 2, 23) * 4);
        put(img, Math.round(o.cx) + dx, by + dy, tint(WATER[5]), 0.4);
      }
    }
    out.push(img);
  }
  return out;
}

/** tiny bird silhouettes, 4 wing poses: up, mid, level, down */
export function paintBirds(): Img[] {
  const poses = [
    ['X.....X', '.X...X.', '..XXX..'],
    ['.......', 'XX...XX', '..XXX..'],
    ['.......', '.XXXXX.', 'X.XXX.X'],
    ['.......', '..XXX..', '.X...X.'],
  ];
  const c = hex('#3a3150');
  return poses.map((p) => {
    const img = blank(7, 3);
    p.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'X') put(img, x, y, c, 0, 0.5, 0.75); }));
    return img;
  });
}

const CLOUD_TONES = ['#a993b8', '#c9b2cd', '#e4d2df', '#f7ecee', '#fffaf7'].map(hex);

/** cumulus puff: crisp pixel-art cloud, lit from the upper left, flat base */
export function paintCloud(w: number, h: number, seed: number): Img {
  const img = blank(w, h);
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
  shadeBumps(img, bumps, base, false);
  return img;
}

/** paint a union of circular bumps as a lit cloud mass (topmost bump decides the shading) */
function shadeBumps(img: Img, bumps: [number, number, number][], base: number, wrap: boolean) {
  const { w, h } = img;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (y + 0.5 > base) continue;
    let best = -1, lx = 0, ly = 0, top = 1e9;
    for (let b = 0; b < bumps.length; b++) {
      const [cx, cy, r] = bumps[b];
      let dx = x + 0.5 - cx;
      if (wrap) dx = dx - Math.round(dx / w) * w;
      const dy = y + 0.5 - cy;
      // the puff whose top is highest wins (it sits in front of the lower, flatter ones)
      if (dx * dx + dy * dy < r * r && cy - r < top) { top = cy - r; best = b; lx = dx / r; ly = dy / r; }
    }
    if (best < 0) continue;
    // spherical puff normal lit from the upper left (curved bands, not stripes)
    const nz = Math.sqrt(Math.max(0, 1 - lx * lx - ly * ly));
    const light = -lx * 0.42 - ly * 0.62 + nz * 0.66;
    const fromBase = base - y;
    let k = light > 0.86 ? 4 : light > 0.62 ? 3 : light > 0.3 ? 2 : 1;
    if (fromBase < 4) k = Math.min(k, 1);
    if (fromBase < 1.5) k = 0;
    // 1px darker rim between overlapping bumps (reads as separate puffs)
    put(img, x, y, CLOUD_TONES[k], 0, 0.5, 0.75);
  }
  // contour between puffs: pixel whose upper neighbour belongs to a higher bump edge
  for (let y = 1; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, j = ((y - 1) * w + x) * 4;
    if (!img.color[i + 3] || !img.color[j + 3]) continue;
    if (img.color[j] > img.color[i] + 30 && img.color[i] > CLOUD_TONES[1][0]) {
      img.color[i] = CLOUD_TONES[1][0]; img.color[i + 1] = CLOUD_TONES[1][1]; img.color[i + 2] = CLOUD_TONES[1][2];
    }
  }
}

/** horizontally tileable cloud bank (the sea of clouds under the island) */
export function paintCloudBank(w: number, h: number, seed: number, variant: number): Img {
  const img = blank(w, h);
  const base = h;
  const bumps: [number, number, number][] = [];
  const n = Math.round(w / (variant ? 13 : 16));
  for (let i = 0; i < n; i++) {
    const q = hash2i(i * 3 + seed, seed);
    // a few big towers among many low rolls
    const r = Math.min(h * 0.62, h * (q > 0.82 ? 0.5 + q * 0.15 : 0.22 + q * 0.3));
    const cx = ((i + (hash2i(i + seed, 3) - 0.5) * 0.8) / n) * w;
    bumps.push([cx, Math.max(r + 1, base - r * (0.55 + hash2i(i, seed + 7) * 0.35)), r]);
  }
  shadeBumps(img, bumps, base + 8, true);
  // fill the base so the bank is solid to the bottom edge
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (!img.color[i + 3] && y > h * 0.55) {
      const above = ((y - 1) * w + x) * 4;
      if (y > 0 && img.color[above + 3]) put(img, x, y, CLOUD_TONES[1], 0, 0.5, 0.75);
    }
  }
  return img;
}

/** mix every opaque pixel toward a haze colour (distance) */
export function hazeImg(img: Img, c: RGB, t: number): Img {
  const out: Img = { w: img.w, h: img.h, color: new Uint8ClampedArray(img.color), nrm: new Uint8ClampedArray(img.nrm) };
  for (let i = 0; i < img.w * img.h; i++) {
    if (!out.color[i * 4 + 3]) continue;
    const m = mix([out.color[i * 4], out.color[i * 4 + 1], out.color[i * 4 + 2]], c, t);
    out.color[i * 4] = m[0]; out.color[i * 4 + 1] = m[1]; out.color[i * 4 + 2] = m[2];
    out.nrm[i * 4 + 2] = Math.round(out.nrm[i * 4 + 2] * (1 - t));
  }
  return out;
}
