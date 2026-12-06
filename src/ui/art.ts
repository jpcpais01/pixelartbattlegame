/**
 * Runtime pixel art for the UI: silhouette masks rendered with an automatic
 * bevel + outline, 9-slice frames for CSS border-image, and crisp hero
 * portraits/splashes cut from the baked atlases.
 */
import { U } from './core';
import { sheet, hasSheet } from '../render/sprites';
import { HEROES, type HeroId } from '../data/heroes';

export const INK = '#07060d';

// ------------------------------------------------------------------ colour utils
export function hex2rgb(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgb2hex = (r: number, g: number, b: number) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export function mix(a: string, b: string, t: number) {
  const A = hex2rgb(a), B = hex2rgb(b);
  return rgb2hex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
export const lighten = (c: string, t: number) => mix(c, '#ffffff', t);
export const darken = (c: string, t: number) => mix(c, '#000000', t);
/** light/mid/dark ramp from one colour */
export const ramp = (c: string): [string, string, string] => [lighten(c, 0.45), c, darken(c, 0.42)];

// ------------------------------------------------------------------ masks
/**
 * Mask chars: '#' body (auto bevel), '+' light, '-' dark, '=' mid (no bevel),
 * 'o' engraved (outline colour), '*' white glint, 'a'/'b' accent ramp
 * (auto bevel), '.' empty.
 */
export interface MaskOpts {
  ramp: [string, string, string];
  accent?: [string, string, string];
  outline?: string | null;
  glint?: string;
}

const cache = new Map<string, string>();

export function maskCanvas(rows: string[], o: MaskOpts): HTMLCanvasElement {
  const pad = o.outline === null ? 0 : 1;
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const cv = document.createElement('canvas');
  cv.width = w + pad * 2;
  cv.height = h + pad * 2;
  const g = cv.getContext('2d')!;
  const at = (x: number, y: number) => (y >= 0 && y < h && x >= 0 && x < w ? rows[y][x] ?? '.' : '.');
  const filled = (x: number, y: number) => { const c = at(x, y); return c !== '.' && c !== ' '; };
  const solid = (x: number, y: number) => { const c = at(x, y); return c !== '.' && c !== ' ' && c !== 'o'; };
  const put = (x: number, y: number, c: string) => { g.fillStyle = c; g.fillRect(x + pad, y + pad, 1, 1); };
  const ol = o.outline === undefined ? INK : o.outline;
  // outline: any empty pixel touching ink (4-neighbour), and holes
  if (ol) {
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) {
      if (filled(x, y)) continue;
      if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) put(x, y, ol);
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = at(x, y);
    if (c === '.' || c === ' ') continue;
    if (c === 'o') { if (ol) put(x, y, ol); continue; }
    if (c === '*') { put(x, y, o.glint ?? '#ffffff'); continue; }
    const r = c === 'a' || c === 'b' ? o.accent ?? o.ramp : o.ramp;
    if (c === '+') { put(x, y, r[0]); continue; }
    if (c === '-') { put(x, y, r[2]); continue; }
    if (c === '=') { put(x, y, r[1]); continue; }
    // auto bevel
    const top = !solid(x, y - 1), bot = !solid(x, y + 1), right = !solid(x + 1, y), left = !solid(x - 1, y);
    put(x, y, top || (left && !bot) ? r[0] : bot || right ? r[2] : r[1]);
  }
  return cv;
}

export function maskURL(key: string, rows: string[], o: MaskOpts) {
  const k = key + '|' + o.ramp.join() + (o.accent?.join() ?? '') + (o.outline ?? 'd');
  let u = cache.get(k);
  if (!u) { u = maskCanvas(rows, o).toDataURL(); cache.set(k, u); }
  return u;
}

// ------------------------------------------------------------------ 9-slice frames
export interface FrameSpec {
  /** rings from the outside in */
  rings: { c: string; top?: string; bot?: string; side?: string }[];
  fill: string;
  chamfer?: number;
  /** extra decoration drawn on top: (ctx, size) */
  deco?: (g: CanvasRenderingContext2D, n: number, s: number) => void;
}

export function frameURL(key: string, f: FrameSpec): { url: string; slice: number } {
  const c = f.chamfer ?? 1;
  const slice = f.rings.length + c + 1;
  const n = slice * 2 + 1;
  const ck = 'frame:' + key;
  const hit = cache.get(ck);
  if (hit) return { url: hit, slice };
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d')!;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const X = n - 1 - x, Y = n - 1 - y;
    const terms: [number, 'top' | 'bot' | 'side'][] = [
      [y, 'top'], [Y, 'bot'], [x, 'side'], [X, 'side'],
      [x + y - c, 'top'], [X + y - c, 'top'], [x + Y - c, 'bot'], [X + Y - c, 'bot'],
    ];
    let d = 1e9, which: 'top' | 'bot' | 'side' = 'side';
    for (const [v, w] of terms) if (v < d) { d = v; which = w; }
    if (d < 0) continue;
    let col: string;
    if (d < f.rings.length) {
      const r = f.rings[d];
      col = (which === 'top' ? r.top : which === 'bot' ? r.bot : r.side) ?? r.c;
    } else col = f.fill;
    g.fillStyle = col;
    g.fillRect(x, y, 1, 1);
  }
  f.deco?.(g, n, slice);
  const url = cv.toDataURL();
  cache.set(ck, url);
  return { url, slice };
}

/** CSS declarations for a framed element */
export function frameCss(key: string, f: FrameSpec) {
  const { url, slice } = frameURL(key, f);
  return `border-style:solid;border-color:transparent;border-width:calc(var(--px)*${slice});border-image:url(${url}) ${slice} fill / calc(var(--px)*${slice}) / 0 stretch;`;
}

// ------------------------------------------------------------------ portraits
/**
 * A crisp canvas showing a hero's portrait (or splash), cropped to w x h art px.
 * Portrait pixels are drawn at an integer device scale close to half an art
 * pixel, so the detailed busts read well at card size.
 */
export function heroCanvas(hero: HeroId, w: number, h: number, o: { splash?: boolean; full?: boolean; focusY?: number; focusX?: number; bg?: boolean; scale?: number; gray?: boolean } = {}) {
  const k = U.k;
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, w * k);
  cv.height = Math.max(1, h * k);
  cv.style.width = `calc(var(--px) * ${w})`;
  cv.style.height = `calc(var(--px) * ${h})`;
  cv.className = 'pxc';
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const d = HEROES[hero];
  if (o.bg !== false) {
    // dithered glow of the hero colour behind the bust (art-pixel grain)
    const c1 = hex2rgb(d.color), c2 = hex2rgb(d.color2);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - w / 2) / (w * 0.6), dy = (y - h * 0.62) / (h * 0.7);
      const r = Math.sqrt(dx * dx + dy * dy);
      let t = Math.max(0, 1 - r);
      const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]][y & 3][x & 3] / 16;
      t = Math.floor(t * 4 + bayer * 0.9) / 4;
      const base = [22, 18, 41];
      const col = [0, 1, 2].map((i) => base[i] + (c2[i] * 0.35 + c1[i] * 0.15 - base[i]) * t * 0.9);
      g.fillStyle = rgb2hex(col[0], col[1], col[2]);
      g.fillRect(x * k, y * k, k, k);
    }
  }
  if (!hasSheet(hero)) return cv;
  const sh = sheet(hero);
  if (o.full) {
    // whole body: idle, 3/4 facing (SE), bottom-anchored. One shared scale so heroes keep their
    // relative sizes, clamped per hero so the big ones never overflow the frame.
    const fr = (sh.meta.anims.idle ?? Object.values(sh.meta.anims)[0]).dirs[1][0];
    const fw = fr[2], fh = fr[3];
    const fit = Math.min((cv.width - 2 * k) / fw, (cv.height - k) / fh);
    let sc = Math.min(fit, (cv.height * 0.97) / 50);
    // integer device scale when it costs little size: crisp pixels
    if (sc >= 1 && Math.floor(sc) / sc >= 0.78) sc = Math.floor(sc);
    const dw = Math.round(fw * sc), dh = Math.round(fh * sc);
    const ox = Math.round((cv.width - dw) / 2);
    const oy = cv.height - dh - Math.round(k * 0.5);
    if (o.gray) g.filter = 'grayscale(1) brightness(0.6)';
    g.drawImage(sh.img, fr[0], fr[1], fw, fh, ox, oy, dw, dh);
    g.filter = 'none';
    return cv;
  }
  const rc = o.splash ? sh.meta.splash : sh.meta.portrait;
  const ps = o.scale ?? Math.max(1, Math.round(k / 2));
  const dw = rc[2] * ps, dh = rc[3] * ps;
  const fx = o.focusX ?? 0.5, fy = o.focusY ?? (o.splash ? 0.0 : 0.42);
  // anchor: horizontal focus centred; vertical focus point placed at 45% of the view
  const ox = Math.round(cv.width / 2 - dw * fx);
  let oy = Math.round(cv.height * 0.45 - dh * fy);
  // never leave a gap under the bust
  oy = Math.max(oy, cv.height - dh);
  if (o.splash) oy = cv.height - dh;
  if (o.gray) g.filter = 'grayscale(1) brightness(0.6)';
  g.drawImage(sh.img, rc[0], rc[1], rc[2], rc[3], ox, oy, dw, dh);
  g.filter = 'none';
  return cv;
}
