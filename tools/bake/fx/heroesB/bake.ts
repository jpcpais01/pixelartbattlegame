/**
 * Bakes the pixel-art FX atlas for the B-set heroes (Lirael, Seren, Oakheart,
 * Sol, Astra): growing flowers, thorn roots, tumbling leaves, a molten meteor,
 * the blood moon and void crystal shards. Everything is drawn procedurally
 * pixel by pixel with hand-picked palettes (no filtering, hard edges).
 *
 *   npx tsx tools/bake/fx/heroesB/bake.ts
 * writes public/art/fx/heroesB/atlas.png + atlas.json  ({ name: [[x,y,w,h], ...frames] })
 */
import { PNG } from 'pngjs';
import { writeFileSync, mkdirSync } from 'node:fs';

type RGBA = [number, number, number, number];
const hx = (h: string, a = 255): RGBA => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a];
};

class Img {
  d: (RGBA | null)[];
  constructor(public w: number, public h: number) { this.d = new Array(w * h).fill(null); }
  set(x: number, y: number, c: RGBA | null) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.d[y * this.w + x] = c;
  }
  get(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.d[y * this.w + x];
  }
  /** add a 1px outline of colour c around filled pixels */
  outline(c: RGBA) {
    const add: [number, number][] = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) {
      if (this.get(x, y)) continue;
      if (this.get(x + 1, y) || this.get(x - 1, y) || this.get(x, y + 1) || this.get(x, y - 1)) add.push([x, y]);
    }
    for (const [x, y] of add) this.set(x, y, c);
  }
}

// deterministic noise
const hash = (x: number, y: number, s = 0) => {
  const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
};
const vnoise = (x: number, y: number, s = 0) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x: number, y: number) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;

const sprites: { name: string; frames: Img[] }[] = [];

// ------------------------------------------------------------------ flowers
// bud -> bloom (5 frames), seen from a high front angle
const FLOWERS: Record<string, { pet: RGBA[]; mid: RGBA }> = {
  pink: { pet: [hx('#8a1f5a'), hx('#d8509a'), hx('#ff8ac8'), hx('#ffd0ea')], mid: hx('#ffd84a') },
  white: { pet: [hx('#6a6a9a'), hx('#c8c8e8'), hx('#f4f4ff'), hx('#ffffff')], mid: hx('#ffb02a') },
  gold: { pet: [hx('#8a4a0a'), hx('#e09a1a'), hx('#ffd04a'), hx('#fff2a0')], mid: hx('#ff6a2a') },
  blue: { pet: [hx('#2a2a8a'), hx('#4a6ae0'), hx('#8ab4ff'), hx('#d8e8ff')], mid: hx('#fff07a') },
};
const STEM = [hx('#1d4a1e'), hx('#2f8a3a'), hx('#6ad25a')];
for (const [fname, F] of Object.entries(FLOWERS)) {
  const frames: Img[] = [];
  for (let f = 0; f < 5; f++) {
    const im = new Img(11, 12);
    const stemTop = [10, 8, 6, 5, 5][f];
    for (let y = 11; y >= stemTop; y--) im.set(5, y, y > 9 ? STEM[0] : STEM[1]);
    if (f >= 2) { im.set(4, 9, STEM[1]); im.set(3, 8, STEM[2]); im.set(6, 10, STEM[1]); im.set(7, 9, STEM[2]); }
    const cx = 5, cy = stemTop - (f >= 3 ? 1 : 0);
    if (f === 1) { im.set(5, cy - 1, F.pet[1]); im.set(5, cy - 2, F.pet[2]); }
    if (f === 2) {
      for (const [x, y, c] of [[4, cy - 1, 1], [5, cy - 1, 2], [6, cy - 1, 1], [5, cy - 2, 2], [4, cy - 2, 1], [6, cy - 2, 0], [5, cy - 3, 3]] as [number, number, number][]) im.set(x, y, F.pet[c]);
    }
    if (f >= 3) {
      const R = f === 3 ? 3.2 : 4.4;
      for (let y = 0; y < 12; y++) for (let x = 0; x < 11; x++) {
        const dx = x - cx, dy = (y - cy) * 1.25;
        const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
        const lobe = R * (0.62 + 0.38 * Math.abs(Math.cos(a * 2.5 + 0.3)));
        if (r > lobe) continue;
        let t = 1 - r / lobe; // 0 edge .. 1 centre
        t += (-dx - dy) * 0.06; // light from upper-left
        const c = t > 0.75 ? 3 : t > 0.4 ? 2 : t > 0.15 ? 1 : 0;
        im.set(x, y, F.pet[c]);
      }
      im.set(cx, cy, F.mid);
      if (f === 4) { im.set(cx + 1, cy, F.mid); im.set(cx, cy - 1, hx('#fff6c0')); }
    }
    frames.push(im);
  }
  sprites.push({ name: 'flower_' + fname, frames });
}

// ------------------------------------------------------------------ grass tuft (2 frames sway)
{
  const frames: Img[] = [];
  for (let f = 0; f < 2; f++) {
    const im = new Img(9, 7);
    const blades = [[1, 3], [3, 5], [4, 6], [6, 4], [7, 3]];
    for (const [bx, hgt] of blades) {
      for (let k = 0; k < hgt; k++) {
        const lean = Math.round(((k / hgt) * (bx < 4 ? -1 : 1) + (f ? 0.6 : 0) * (k / hgt)) * 1.2);
        im.set(bx + lean, 6 - k, k > hgt - 2 ? STEM[2] : k > 1 ? STEM[1] : STEM[0]);
      }
    }
    frames.push(im);
  }
  sprites.push({ name: 'grass', frames });
}

// ------------------------------------------------------------------ thorn root spike (6 growth frames)
{
  const BARK = [hx('#24140c'), hx('#4a2c16'), hx('#7a4a26'), hx('#a8743e')];
  const MOSS = [hx('#2f8a3a'), hx('#8dff6a')];
  const frames: Img[] = [];
  const H = 26, W = 11;
  for (let f = 0; f < 6; f++) {
    const im = new Img(W, H);
    const h = Math.round(H * [0.25, 0.45, 0.7, 0.92, 1.0, 1.0][f]);
    const bend = [0, 0.3, 0.6, 0.9, 1.0, 1.1][f];
    for (let yy = 0; yy < h; yy++) {
      const s = yy / (h - 1); // 0 base .. 1 tip
      const y = H - 1 - yy;
      const cxl = 4.5 + (Math.sin(s * 2.2) * 1.4 + s * s * 1.8) * bend;
      const wd = 3.1 * Math.pow(1 - s, 1.25) + 0.3;
      for (let x = 0; x < W; x++) {
        const d = (x - cxl) / wd;
        if (Math.abs(d) > 1) continue;
        const lit = -d * 0.8 + 0.2 + (vnoise(x * 0.9, yy * 0.45, 3) - 0.5) * 0.9;
        const c = lit > 0.55 ? 3 : lit > 0.05 ? 2 : lit > -0.45 ? 1 : 0;
        im.set(x, y, BARK[c]);
      }
      // thorns
      if (f >= 2 && yy > 3 && yy < h - 3 && yy % 5 === 2) {
        const side = (yy / 5) % 2 < 1 ? -1 : 1;
        const tx = Math.round(cxl + side * (wd + 0.5));
        im.set(tx, y, BARK[2]);
        im.set(tx + side, y - 1, BARK[3]);

      }
      // moss patches
      if (yy > 1 && yy < h * 0.5 && hash(yy, 7) > 0.7) im.set(Math.round(cxl - wd * 0.6), y, MOSS[0]);
    }
    // glowing tip (grove energy)
    if (f >= 3) {
      const tipX = Math.round(4.5 + (Math.sin(2.2) * 1.4 + 1.8) * bend);
      im.set(tipX, H - h, MOSS[1]);
    }
    im.outline(hx('#120a06'));
    frames.push(im);
  }
  sprites.push({ name: 'thorn', frames });
}

// ------------------------------------------------------------------ leaf (4 tumbling frames)
{
  const L = [hx('#1d5a22'), hx('#3fae3a'), hx('#8dff6a'), hx('#d8ffb0')];
  const frames: Img[] = [];
  for (let f = 0; f < 4; f++) {
    const im = new Img(9, 7);
    const sx = [1, 0.55, 0.2, 0.6][f];
    const ang = [0.3, 0.9, 1.4, -0.4][f];
    for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++) {
      const dx = x - 4, dy = y - 3;
      const u = (dx * Math.cos(ang) + dy * Math.sin(ang)) / 4;
      const v = (-dx * Math.sin(ang) + dy * Math.cos(ang)) / (2.2 * sx + 0.4);
      const e = u * u + v * v * (1 + Math.abs(u));
      if (e > 1) continue;
      const c = Math.abs(v) < 0.22 && Math.abs(u) < 0.85 ? 3 : v < 0 ? 2 : e > 0.6 ? 0 : 1;
      im.set(x, y, L[c]);
    }
    frames.push(im);
  }
  sprites.push({ name: 'leaf', frames });
}

// ------------------------------------------------------------------ meteor (4 rotation frames)
{
  const CRUST = [hx('#140a0a'), hx('#2e1612'), hx('#4e2618'), hx('#7a3a1e')];
  const MAG = [hx('#c22a0a'), hx('#ff6a1a'), hx('#ffb030'), hx('#fff0a0')];
  const frames: Img[] = [];
  const S = 24;
  for (let f = 0; f < 4; f++) {
    const im = new Img(S, S);
    const rot = (f / 4) * Math.PI * 0.5;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = x - S / 2 + 0.5, dy = y - S / 2 + 0.5;
      const a = Math.atan2(dy, dx);
      const rr = 9.2 + (vnoise(Math.cos(a - rot) * 2 + 5, Math.sin(a - rot) * 2 + 5, 1) - 0.5) * 3.4;
      const r = Math.hypot(dx, dy);
      if (r > rr) continue;
      // rotate surface sampling
      const ux = dx * Math.cos(rot) - dy * Math.sin(rot), uy = dx * Math.sin(rot) + dy * Math.cos(rot);
      const n = vnoise(ux * 0.35 + 10, uy * 0.35 + 10, 2);
      const crack = Math.abs(vnoise(ux * 0.22 + 3, uy * 0.22 + 7, 4) - 0.5);
      // heated leading face: lower-right (direction of travel)
      const heat = (dx + dy) / (rr * 1.4) + 0.15;
      if (crack < 0.06 + heat * 0.05) {
        const m = heat > 0.55 ? 3 : heat > 0.15 ? 2 : heat > -0.3 ? 1 : 0;
        im.set(x, y, MAG[m]);
        continue;
      }
      let lit = 0.55 - (r / rr) * 0.35 + (n - 0.5) * 0.7 + heat * 0.6;
      lit += (bayer(x, y) - 0.5) * 0.25;
      if (heat > 0.65 && r > rr - 2.2) { im.set(x, y, MAG[heat > 0.85 ? 3 : 2]); continue; }
      const c = lit > 0.75 ? 3 : lit > 0.45 ? 2 : lit > 0.2 ? 1 : 0;
      im.set(x, y, CRUST[c]);
    }
    frames.push(im);
  }
  sprites.push({ name: 'meteor', frames });
}

// ------------------------------------------------------------------ blood moon
{
  const M = [hx('#2a020c'), hx('#5a0a1e'), hx('#8e1430'), hx('#c8243e'), hx('#ff4d6d'), hx('#ff9aa8')];
  const S = 40;
  const im = new Img(S, S);
  const R = 18.5;
  const craters = [[-6, -4, 4.2], [5, 3, 3.2], [-2, 8, 2.6], [8, -7, 2.2], [-9, 5, 1.8], [2, -10, 1.6], [10, 8, 1.4]];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = x - S / 2 + 0.5, dy = y - S / 2 + 0.5;
    const r = Math.hypot(dx, dy);
    if (r > R) continue;
    const nz = Math.sqrt(Math.max(0, 1 - (r / R) ** 2));
    // light from upper-left-front
    let lit = (-dx * 0.5 - dy * 0.55) / R * 0.8 + nz * 0.7 - 0.05;
    lit += (vnoise(x * 0.25, y * 0.25, 9) - 0.5) * 0.35;
    for (const [cx, cy, cr] of craters) {
      const d = Math.hypot(dx - cx, dy - cy);
      if (d < cr) lit -= 0.28 * (1 - (d / cr) * 0.4) - ((dx - cx) + (dy - cy) > cr * 0.6 ? 0.25 : 0);
      else if (d < cr + 1 && (dx - cx) + (dy - cy) < 0) lit += 0.15;
    }
    lit += 0.28 + (bayer(x, y) - 0.5) * 0.18;
    if (r > R - 1.2) lit += 0.35; // glowing rim
    const c = lit > 0.95 ? 5 : lit > 0.72 ? 4 : lit > 0.48 ? 3 : lit > 0.22 ? 2 : lit > 0 ? 1 : 0;
    im.set(x, y, M[c]);
  }
  sprites.push({ name: 'moon', frames: [im] });
}

// ------------------------------------------------------------------ void crystal shards (3 variants)
{
  const C = [hx('#1a0630'), hx('#4b1aa0'), hx('#8a4aff'), hx('#c9a0ff'), hx('#f4e8ff')];
  const frames: Img[] = [];
  for (let f = 0; f < 3; f++) {
    const W = 7, H = [13, 10, 8][f];
    const im = new Img(W, H);
    for (let y = 0; y < H; y++) {
      const s = y / (H - 1);
      const wd = (s < 0.35 ? s / 0.35 : (1 - s) / 0.65) * 2.6 + 0.3;
      for (let x = 0; x < W; x++) {
        const d = x - 3;
        if (Math.abs(d) > wd) continue;
        const c = d < -0.5 ? (s < 0.4 ? 4 : 3) : d < 0.5 ? (s < 0.5 ? 3 : 2) : 1;
        im.set(x, y, C[c]);
      }
    }
    im.outline(C[0]);
    frames.push(im);
  }
  sprites.push({ name: 'shard', frames });
}

// ------------------------------------------------------------------ pack
const pad = 1;
let x = 0, y = 0, rowH = 0;
const SHEET = 256;
const placed: { name: string; rects: [number, number, number, number][]; frames: Img[] }[] = [];
for (const s of sprites) {
  const rects: [number, number, number, number][] = [];
  for (const im of s.frames) {
    if (x + im.w + pad > SHEET) { x = 0; y += rowH + pad; rowH = 0; }
    rects.push([x, y, im.w, im.h]);
    x += im.w + pad;
    rowH = Math.max(rowH, im.h);
  }
  placed.push({ name: s.name, rects, frames: s.frames });
}
const H = y + rowH + 1;
const png = new PNG({ width: SHEET, height: H });
png.data.fill(0);
const meta: Record<string, [number, number, number, number][]> = {};
for (const p of placed) {
  meta[p.name] = p.rects;
  p.frames.forEach((im, i) => {
    const [ox, oy] = p.rects[i];
    for (let yy = 0; yy < im.h; yy++) for (let xx = 0; xx < im.w; xx++) {
      const c = im.get(xx, yy);
      if (!c) continue;
      const o = ((oy + yy) * SHEET + ox + xx) * 4;
      png.data[o] = c[0]; png.data[o + 1] = c[1]; png.data[o + 2] = c[2]; png.data[o + 3] = c[3];
    }
  });
}
const outDir = 'public/art/fx/heroesB';
mkdirSync(outDir, { recursive: true });
writeFileSync(`${outDir}/atlas.png`, PNG.sync.write(png));
writeFileSync(`${outDir}/atlas.json`, JSON.stringify(meta));
console.log('baked', Object.keys(meta).length, 'sprites,', SHEET + 'x' + H);
