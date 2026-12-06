/**
 * Runtime pixel art for the UI: silhouette masks rendered with an automatic
 * bevel + outline, 9-slice frames for CSS border-image, and crisp hero
 * portraits/splashes cut from the baked atlases.
 */
import { U } from './core';
import { sheet, hasSheet } from '../render/sprites';
import { SPRITES } from '../gen/sprites';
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
const heroGlowCache = new Map<string, HTMLCanvasElement>();
/** dithered glow of the hero colour behind the bust (art-pixel grain), cached at 1x */
function heroGlow(hero: HeroId, w: number, h: number) {
  const key = `${hero}|${w}x${h}`;
  let cv = heroGlowCache.get(key);
  if (cv) return cv;
  const d = HEROES[hero];
  const c1 = hex2rgb(d.color), c2 = hex2rgb(d.color2);
  cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const id = g.createImageData(w, h);
  const px = id.data;
  const base = [22, 18, 41];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x - w / 2) / (w * 0.6), dy = (y - h * 0.62) / (h * 0.7);
    const r = Math.sqrt(dx * dx + dy * dy);
    let t = Math.max(0, 1 - r);
    const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]][y & 3][x & 3] / 16;
    t = Math.floor(t * 4 + bayer * 0.9) / 4;
    const o = (y * w + x) * 4;
    for (let i = 0; i < 3; i++) px[o + i] = Math.round(Math.max(0, Math.min(255, base[i] + (c2[i] * 0.35 + c1[i] * 0.15 - base[i]) * t * 0.9)));
    px[o + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  if (heroGlowCache.size > 300) heroGlowCache.clear();
  heroGlowCache.set(key, cv);
  return cv;
}

// ------------------------------------------------------------------ shared hero size
/**
 * One size rule for every hero picture in the menus. A hero's idle card pose is
 * drawn at a scale shared by all heroes (set so a tall regular hero, HERO_REF
 * sprite px, fills `fill` of the room above the floor), so a frog stays smaller
 * than a knight and a minotaur stays bigger. Only a hero that would poke out of
 * the room (or past `maxW`) steps down, and then only as far as it must.
 * Everything comes from the sprite sheet, so new heroes need no table here.
 * Skins are sized by their base hero, so armour extras never shrink the body.
 */
/** a tall regular hero's card height: the roster's 75th percentile, so the scale follows the heroes we ship */
export const HERO_REF = (() => {
  const hs = Object.values(SPRITES).map((m) => (m.card ?? m.portrait)[3]).sort((a, b) => a - b);
  return hs.length ? hs[Math.min(hs.length - 1, Math.floor(hs.length * 0.75))] : 80;
})();
type Rect = readonly number[];
export function cardFrame(key: string): Rect | null {
  if (!hasSheet(key)) return null;
  const m = sheet(key).meta;
  return m.card ?? m.portrait;
}
export function heroScale(key: string, room: number, maxW = Infinity, o: { fill?: number; crisp?: boolean; ref?: number } = {}) {
  const fr = cardFrame(key);
  if (!fr) return 1;
  const base = cardFrame(key.split('@')[0]) ?? fr;
  let sc = (room * (o.fill ?? 0.86)) / (o.ref ?? HERO_REF);
  sc = Math.min(sc, room / Math.max(fr[3], base[3] * 0.98), maxW / fr[2]);
  // whole device pixels when that costs little size: crisp, even pixels
  if (o.crisp !== false && sc >= 1 && Math.floor(sc) / sc >= 0.8) sc = Math.floor(sc);
  return sc;
}
/**
 * Draws a hero's idle card pose standing on `floor` (device px), its body
 * centred on `cx` but kept inside [x0, x1] when it fits there.
 */
export function drawCardHero(g: CanvasRenderingContext2D, key: string, sc: number, cx: number, floor: number, x0 = -Infinity, x1 = Infinity) {
  const fr = cardFrame(key);
  if (!fr) return false;
  const dw = Math.round(fr[2] * sc), dh = Math.round(fr[3] * sc);
  // the anchor (fr[4]) is where the body stands; fall back to the frame centre
  let x = fr[4] < 0 && -fr[4] <= fr[2] ? Math.round(cx + fr[4] * sc) : Math.round(cx - dw / 2);
  if (dw <= x1 - x0) x = Math.max(x0, Math.min(x1 - dw, x));
  else if (isFinite(x0) && isFinite(x1)) x = Math.round((x0 + x1 - dw) / 2);
  g.drawImage(sheet(key).img, fr[0], fr[1], fr[2], fr[3], x, Math.round(floor - dh), dw, dh);
  return true;
}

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
  if (o.bg !== false) g.drawImage(heroGlow(hero, w, h), 0, 0, w * k, h * k);
  if (!hasSheet(hero)) return cv;
  const sh = sheet(hero);
  if (o.full) {
    // whole body: idle, 3/4 facing (SE), on the floor, at the size every hero shares
    if (o.gray) g.filter = 'grayscale(1) brightness(0.6)';
    const floor = cv.height - Math.round(k * 0.5);
    drawCardHero(g, hero, heroScale(hero, floor - k, cv.width - 2 * k), cv.width / 2, floor, k, cv.width - k);
    g.filter = 'none';
    return cv;
  }
  // icons and busts: framed on the face the hero data marks
  const fb = o.splash || o.scale ? null : faceBox(hero);
  if (fb) {
    if (o.gray) g.filter = 'grayscale(1) brightness(0.6)';
    drawFace(g, sh, fb, cv.width, cv.height);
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

// ------------------------------------------------------------------ face crops
const faceCache = new Map<string, { x: number; y: number; s: number; fr: Rect } | null>();
/**
 * Where a hero's head sits in its card frame (idle, 3/4 view), found from the
 * sprite's alpha: the body's horizontal centre in the upper half, and the
 * first solid row there (thin weapon tips and spear points don't count).
 * Returns a square in sprite px around the head.
 */
export function faceBox(key: string) {
  if (faceCache.has(key)) return faceCache.get(key)!;
  if (!hasSheet(key)) return null;
  const sh = sheet(key);
  // the hero data knows where the head is (the rig's head mark, baked into meta.face)
  const fc = sh.meta.face;
  if (fc) {
    const pr = sh.meta.portrait;
    const box = { x: pr[0] + fc[0] - fc[2] / 2, y: pr[1] + fc[1] - fc[2] / 2, s: fc[2], fr: pr as Rect };
    faceCache.set(key, box);
    return box;
  }
  // older sheets without it: guess from the portrait's alpha
  const fr = sh.meta.portrait ?? sh.meta.card;
  const [fx, fy, fw, fh] = fr;
  const c = document.createElement('canvas');
  c.width = fw; c.height = fh;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(sh.img, fx, fy, fw, fh, 0, 0, fw, fh);
  let a: Uint8ClampedArray;
  try { a = g.getImageData(0, 0, fw, fh).data; } catch { faceCache.set(key, null); return null; }
  const on = (x: number, y: number) => a[(y * fw + x) * 4 + 3] > 40;
  // body extent
  let top = fh, bot = 0;
  for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (on(x, y)) { if (y < top) top = y; if (y > bot) bot = y; }
  if (top >= bot) { faceCache.set(key, null); return null; }
  const bodyH = bot - top + 1;
  // torso centre: centre of mass of the 30%..60% band
  let sx = 0, n = 0;
  for (let y = Math.round(top + bodyH * 0.3); y < top + bodyH * 0.6; y++) for (let x = 0; x < fw; x++) if (on(x, y)) { sx += x; n++; }
  const cx = n ? sx / n : fw / 2;
  // head top: first row with a solid run near the centre (thin plumes, spear tips and halos don't count)
  const half = Math.max(4, Math.round(bodyH * 0.2));
  const need = Math.max(3, Math.round(bodyH * 0.12));
  const xa = Math.max(0, Math.round(cx - half)), xb = Math.min(fw, Math.round(cx + half));
  let headTop = top;
  for (let y = top; y < top + bodyH * 0.5; y++) {
    let run = 0, best = 0;
    for (let x = xa; x < xb; x++) { if (on(x, y)) { run++; best = Math.max(best, run); } else run = 0; }
    if (best >= need) { headTop = y; break; }
  }
  // the square: a little below the head top (hats and helmets sit above the face), centred on the face band
  const size = Math.round(bodyH * 0.46);
  const y0 = headTop + bodyH * 0.05;
  let hx = 0, hn = 0;
  for (let y = Math.round(y0); y < y0 + size * 0.7 && y < fh; y++) for (let x = xa; x < xb; x++) if (on(x, y)) { hx += x; hn++; }
  const box = { x: fx + (hn ? hx / hn : cx) - size / 2, y: fy + y0, s: size, fr };
  faceCache.set(key, box);
  return box;
}

/** a square-ish crop on the hero's face, over its colour glow */
export function faceCanvas(hero: HeroId, w: number, h: number, key: string = hero) {
  const k = U.k;
  const cv = document.createElement('canvas');
  cv.width = w * k; cv.height = h * k;
  cv.style.width = `calc(var(--px) * ${w})`;
  cv.style.height = `calc(var(--px) * ${h})`;
  cv.className = 'pxc';
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(heroGlow(hero, w, h), 0, 0, w * k, h * k);
  const b = faceBox(key) ?? (key !== hero ? faceBox(hero) : null);
  if (!b || !hasSheet(key)) return heroCanvas(hero, w, h);
  drawFace(g, sheet(key), b, cv.width, cv.height);
  return cv;
}

/**
 * Draws a portrait framed on its face box into a cw x ch canvas. Icons (up to
 * ~40 art px) fill with the face; bigger views zoom out to head and shoulders.
 * The portrait never leaves a gap at an edge it can cover.
 */
function drawFace(g: CanvasRenderingContext2D, sh: { img: CanvasImageSource }, b: { x: number; y: number; s: number; fr: Rect }, cw: number, ch: number) {
  const fr = b.fr, big = Math.max(cw, ch) / U.k > 40;
  let sc = big ? Math.max(cw / fr[2], Math.max(cw, ch) / (b.s * 1.7)) : Math.max(cw, ch) / b.s;
  const r = Math.round(sc) / sc;
  if (r >= 0.88 && r <= 1.12) sc = Math.max(1, Math.round(sc));
  const dw = Math.round(fr[2] * sc), dh = Math.round(fr[3] * sc);
  let ox = Math.round(cw / 2 - (b.x + b.s / 2 - fr[0]) * sc);
  let oy = Math.round(ch * (big ? 0.4 : 0.5) - (b.y + b.s / 2 - fr[1]) * sc);
  if (dw >= cw) ox = Math.min(0, Math.max(cw - dw, ox));
  if (dh >= ch) oy = Math.min(0, Math.max(ch - dh, oy));
  g.drawImage(sh.img, fr[0], fr[1], fr[2], fr[3], ox, oy, dw, dh);
}
