/**
 * Pixel-art brand assets: the title logo and the PWA / favicon emblem.
 *
 *   npx tsx tools/icons/build.ts
 *
 * Writes public/ui/logo.png (1 px = 1 UI art pixel), public/icon-192.png,
 * public/icon-512.png, public/apple-touch-icon.png and public/favicon.png.
 */
import { PNG } from 'pngjs';
import { writeFileSync, mkdirSync } from 'node:fs';
import { BOLD, REGULAR, type Glyph } from '../font/glyphs';

type RGBA = [number, number, number, number];
const hex = (s: string, a = 255): RGBA => {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
};
const lerp = (a: RGBA, b: RGBA, t: number): RGBA => a.map((v, i) => Math.round(v + (b[i] - v) * t)) as RGBA;

class Img {
  d: Uint8Array;
  constructor(public w: number, public h: number) { this.d = new Uint8Array(w * h * 4); }
  get(x: number, y: number): RGBA {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return [0, 0, 0, 0];
    const i = (y * this.w + x) * 4;
    return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]];
  }
  set(x: number, y: number, c: RGBA) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = (y * this.w + x) * 4;
    const a = c[3] / 255;
    if (a >= 1 || this.d[i + 3] === 0) { this.d.set(c, i); return; }
    for (let k = 0; k < 3; k++) this.d[i + k] = Math.round(this.d[i + k] * (1 - a) + c[k] * a);
    this.d[i + 3] = Math.max(this.d[i + 3], c[3]);
  }
  save(path: string, scale = 1, bg?: RGBA, pad = 0) {
    const W = this.w * scale + pad * 2, H = this.h * scale + pad * 2;
    const png = new PNG({ width: W, height: H });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sx = Math.floor((x - pad) / scale), sy = Math.floor((y - pad) / scale);
      let c = this.get(sx, sy);
      if (bg && c[3] < 255) { const a = c[3] / 255; c = [0, 1, 2].map((k) => Math.round(bg[k] * (1 - a) + c[k] * a)).concat(255) as RGBA; }
      png.data.set(c, (y * W + x) * 4);
    }
    writeFileSync(path, PNG.sync.write(png));
    console.log('wrote', path, W + 'x' + H);
  }
}

// ------------------------------------------------------------------ logo
function textMask(text: string, set: Record<string, Glyph>, scale: number, track: number) {
  const cols: boolean[][] = [];
  let x = 0;
  const rows = 7 * scale;
  const pts: [number, number][] = [];
  for (const ch of text) {
    if (ch === ' ') { x += 4 * scale; continue; }
    const g = set[ch];
    if (!g) continue;
    const w = Math.max(...g.map((r) => r.length));
    for (let gy = 0; gy < 7; gy++) for (let gx = 0; gx < w; gx++) if (g[gy]?.[gx] === '#') {
      for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) pts.push([x + gx * scale + sx, gy * scale + sy]);
    }
    x += w * scale + track;
  }
  void cols;
  return { pts, w: x - track, h: rows };
}

function buildLogo() {
  const W = 232, H = 76;
  const img = new Img(W, H);
  const ink = hex('#07060d');
  const title = textMask('AETHERFALL', BOLD, 3, 3);
  const tx = Math.floor((W - title.w) / 2), ty = 24;
  const on = new Set(title.pts.map(([x, y]) => `${x + tx},${y + ty}`));
  const isOn = (x: number, y: number) => on.has(`${x},${y}`);
  // emblem: a falling aether shard above the title, with a comet trail
  const cx = Math.floor(W / 2), cy = 11;
  const shard = (x: number, y: number) => Math.abs(x - cx) * 1.0 + Math.abs(y - cy) * 0.62 <= 6.2;
  for (let y = 0; y < 24; y++) for (let x = cx - 60; x < cx + 60; x++) {
    // trail: thin dithered streaks to the upper left/right
    const dy = cy - y;
    for (const side of [-1, 1]) {
      const along = (x - cx) * side;
      if (along > 8 && along < 58 && Math.abs(dy - along * 0.0) <= 0) {
        const t = (along - 8) / 50;
        if (((x + y) & 1) === 0 || t < 0.35) img.set(x, y, lerp(hex('#c9f2ff'), hex('#6a4bd6', 0), t));
      }
    }
  }
  // horizon line under the emblem
  for (let x = cx - 58; x <= cx + 58; x++) {
    const t = Math.abs(x - cx) / 58;
    if (t > 0.12) img.set(x, cy, lerp(hex('#ffe9a8'), hex('#c98a2a', 0), t));
  }
  for (let y = 0; y < 24; y++) for (let x = cx - 8; x <= cx + 8; x++) {
    if (!shard(x, y)) continue;
    const edge = !shard(x - 1, y) || !shard(x + 1, y) || !shard(x, y - 1) || !shard(x, y + 1);
    let c: RGBA;
    if (edge) c = ink;
    else if (x < cx) c = y < cy ? hex('#e8fbff') : hex('#7fd8ff');
    else c = y < cy ? hex('#9ad0ff') : hex('#5a3ab0');
    if (!edge && x === cx) c = y < cy ? hex('#ffffff') : hex('#b9a8ff');
    img.set(x, y, c);
  }
  // sparkles
  for (const [x, y] of [[cx - 15, 4], [cx + 14, 18], [cx + 20, 6], [cx - 22, 16]]) {
    img.set(x, y, hex('#fff6d0'));
    img.set(x - 1, y, hex('#ffd45a', 150)); img.set(x + 1, y, hex('#ffd45a', 150));
    img.set(x, y - 1, hex('#ffd45a', 150)); img.set(x, y + 1, hex('#ffd45a', 150));
  }
  // title: drop shadow, outline, gradient fill with per-stroke bevel
  const grad = [hex('#fffbe6'), hex('#fff0b0'), hex('#ffe07a'), hex('#ffcf4f'), hex('#ffb83a'), hex('#f59a2a'), hex('#e07a1c'), hex('#c25a14')];
  for (let y = ty - 2; y < ty + title.h + 5; y++) for (let x = tx - 2; x < tx + title.w + 2; x++) {
    if (isOn(x, y)) continue;
    // shadow (2px down)
    if (isOn(x, y - 2) || isOn(x - 1, y - 2) || isOn(x, y - 3)) img.set(x, y, hex('#2a1a4a'));
  }
  for (let y = ty - 1; y < ty + title.h + 2; y++) for (let x = tx - 1; x < tx + title.w + 1; x++) {
    if (isOn(x, y)) continue;
    if (isOn(x - 1, y) || isOn(x + 1, y) || isOn(x, y - 1) || isOn(x, y + 1) || isOn(x - 1, y - 1) || isOn(x + 1, y + 1) || isOn(x + 1, y - 1) || isOn(x - 1, y + 1)) img.set(x, y, ink);
  }
  for (const [px, py] of title.pts) {
    const x = px + tx, y = py + ty;
    const ry = py / title.h;
    let c = grad[Math.min(grad.length - 1, Math.floor(ry * grad.length))];
    if (!isOn(x, y - 1)) c = hex('#ffffff');
    else if (!isOn(x, y + 1)) c = hex('#9a4a10');
    else if (!isOn(x + 1, y)) c = lerp(c, hex('#a85a14'), 0.45);
    // a crisp horizontal glint band
    if (py === 9 && (x + y) % 4 !== 0) c = lerp(c, hex('#ffffff'), 0.5);
    img.set(x, y, c);
  }
  // subtitle: TACTICS with flanking rules
  const sub = textMask('TACTICS', REGULAR, 1, 4);
  const sx = Math.floor((W - sub.w) / 2), sy = ty + title.h + 8;
  for (const [px, py] of sub.pts) {
    img.set(px + sx, py + sy + 1, hex('#2a1a4a'));
  }
  for (const [px, py] of sub.pts) img.set(px + sx, py + sy, py < 3 ? hex('#efe6ff') : hex('#b9a8ff'));
  const ly = sy + 3;
  for (let x = 8; x < sx - 8; x++) {
    const t = (sx - 8 - x) / (sx - 16);
    img.set(x + 0, ly, lerp(hex('#c98a2a'), hex('#c98a2a', 0), t));
    img.set(W - 1 - x, ly, lerp(hex('#c98a2a'), hex('#c98a2a', 0), t));
  }
  for (const dx of [sx - 6, sx + sub.w + 5]) {
    img.set(dx, ly - 1, hex('#ffd45a')); img.set(dx, ly + 1, hex('#c98a2a')); img.set(dx - 1, ly, hex('#ffe9a8')); img.set(dx + 1, ly, hex('#e8a83a')); img.set(dx, ly, hex('#fff6d0'));
  }
  return img;
}

// ------------------------------------------------------------------ emblem (app icon)
function buildEmblem() {
  const N = 32;
  const img = new Img(N, N);
  const c = 15.5;
  const ink = hex('#07060d');
  // halo ring
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const r = Math.hypot(x - c, y - c);
    if (r >= 11.2 && r < 13.4) {
      const top = y < c;
      img.set(x, y, r < 12.3 ? (top ? hex('#ffe9a8') : hex('#e8a83a')) : (top ? hex('#ffc94a') : hex('#9a5418')));
    } else if (r >= 13.4 && r < 14.4) img.set(x, y, ink);
    else if (r >= 10.2 && r < 11.2) img.set(x, y, ink);
  }
  // shard
  const inS = (x: number, y: number) => Math.abs(x - c) * 1.55 + Math.abs(y - c) <= 12.5;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (!inS(x, y)) continue;
    const edge = !inS(x - 1, y) || !inS(x + 1, y) || !inS(x, y - 1) || !inS(x, y + 1);
    let col: RGBA;
    if (edge) col = ink;
    else if (x < c) col = y < c ? hex('#f0fcff') : hex('#7fd8ff');
    else col = y < c ? hex('#9ad0ff') : hex('#5a3ab0');
    if (!edge && Math.abs(x - c) < 1) col = y < c ? hex('#ffffff') : hex('#b9a8ff');
    img.set(x, y, col);
  }
  // spark
  for (const [x, y] of [[24, 6], [7, 25]]) {
    img.set(x, y, hex('#ffffff'));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) img.set(x + dx, y + dy, hex('#ffd45a'));
  }
  return img;
}

function iconWithBg(em: Img, size: number, scale: number) {
  const out = new Img(size, size);
  // background: deep ink with a soft violet radial glow, dithered in 1/scale steps
  const cell = Math.max(1, Math.round(scale));
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const qx = Math.floor(x / cell), qy = Math.floor(y / cell);
    const r = Math.hypot(qx * cell - size / 2, qy * cell - size / 2) / (size * 0.62);
    const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]][qy & 3][qx & 3] / 16;
    const t = Math.floor(Math.max(0, 1 - r) * 4 + bayer * 0.9) / 4;
    out.set(x, y, lerp(hex('#0d0a17'), hex('#3a2a7a'), t * 0.85));
  }
  const ew = em.w * scale;
  const o = Math.floor((size - ew) / 2);
  for (let y = 0; y < ew; y++) for (let x = 0; x < ew; x++) {
    const c = em.get(Math.floor(x / scale), Math.floor(y / scale));
    if (c[3]) out.set(x + o, y + o, c);
  }
  return out;
}

mkdirSync('public/ui', { recursive: true });
buildLogo().save('public/ui/logo.png');
const em = buildEmblem();
iconWithBg(em, 512, 12).save('public/icon-512.png');
iconWithBg(em, 192, 5).save('public/icon-192.png');
iconWithBg(em, 180, 5).save('public/apple-touch-icon.png');
iconWithBg(em, 64, 2).save('public/favicon.png');
