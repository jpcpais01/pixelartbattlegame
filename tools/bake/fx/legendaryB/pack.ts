/**
 * Shared packer for the legendary-B cinematic sheets: trims frames, shelf-packs
 * them into a colour atlas + a normal/emissive atlas (same layout as heroes)
 * and writes JSON metadata { size, anims: { name: [[x,y,w,h,ox,oy], ...] } }.
 * ox/oy = offset of the frame's top-left from its anchor pixel.
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';

export interface Img {
  w: number;
  h: number;
  color: Uint8ClampedArray;
  nrm: Uint8ClampedArray;
}

export interface Item {
  anim: string;
  frame: number;
  img: Img;
  ax: number;
  ay: number;
}

export function blank(w: number, h: number): Img {
  return { w, h, color: new Uint8ClampedArray(w * h * 4), nrm: new Uint8ClampedArray(w * h * 4) };
}

function trim(it: Item) {
  const { img } = it;
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (img.color[(y * img.w + x) * 4 + 3]) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
  if (x0 === 0 || y0 === 0 || x1 === img.w - 1 || y1 === img.h - 1) console.warn(`  ${it.anim}#${it.frame} touches the cell edge`);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const color = new Uint8ClampedArray(w * h * 4), nrm = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y + y0) * img.w + x + x0) * 4, di = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) { color[di + k] = img.color[si + k]; nrm[di + k] = img.nrm[si + k]; }
  }
  return { w, h, color, nrm, ox: x0 - it.ax, oy: y0 - it.ay };
}

export function pack(name: string, items: Item[], opts: { noTrim?: boolean; maxW?: number } = {}) {
  const tr = items.map((it) => (opts.noTrim ? { w: it.img.w, h: it.img.h, color: it.img.color, nrm: it.img.nrm, ox: -it.ax, oy: -it.ay } : trim(it)));
  const order = tr.map((_, i) => i).sort((a, b) => tr[b].h - tr[a].h);
  const MAXW = opts.maxW ?? 1024;
  let x = 0, y = 0, rowH = 0, W = 0;
  const pos: [number, number][] = [];
  for (const i of order) {
    const r = tr[i];
    if (x + r.w + 1 > MAXW) { x = 0; y += rowH + 1; rowH = 0; }
    pos[i] = [x, y];
    x += r.w + 1;
    rowH = Math.max(rowH, r.h);
    W = Math.max(W, x);
  }
  const H = y + rowH;
  const pc = new PNG({ width: W, height: H }), pn = new PNG({ width: W, height: H });
  pc.data.fill(0);
  pn.data.fill(0);
  const anims: Record<string, number[][]> = {};
  tr.forEach((r, i) => {
    const [px, py] = pos[i];
    for (let yy = 0; yy < r.h; yy++) for (let xx = 0; xx < r.w; xx++) {
      const si = (yy * r.w + xx) * 4, di = ((py + yy) * W + px + xx) * 4;
      for (let k = 0; k < 4; k++) { pc.data[di + k] = r.color[si + k]; pn.data[di + k] = r.nrm[si + k]; }
    }
    const it = items[i];
    (anims[it.anim] ??= [])[it.frame] = [px, py, r.w, r.h, r.ox, r.oy];
  });
  const dir = 'public/art/fx/legendaryB';
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/${name}.png`, PNG.sync.write(pc, { colorType: 6 }));
  fs.writeFileSync(`${dir}/${name}_n.png`, PNG.sync.write(pn, { colorType: 6 }));
  fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify({ size: [W, H], anims }));
  const kb = (fs.statSync(`${dir}/${name}.png`).size + fs.statSync(`${dir}/${name}_n.png`).size) / 1024;
  console.log(`${name}: ${items.length} frames, atlas ${W}x${H}, ${kb.toFixed(0)} KB`);
}

/** upscaled preview of a list of images on a dark background (for judging the bake) */
export function preview(path: string, imgs: Img[], sc = 2, cols = 4, bg: [number, number, number] = [24, 22, 40]) {
  const cw = Math.max(...imgs.map((i) => i.w)), ch = Math.max(...imgs.map((i) => i.h));
  const rows = Math.ceil(imgs.length / cols);
  const out = new PNG({ width: cw * sc * Math.min(cols, imgs.length), height: ch * sc * rows });
  for (let i = 0; i < out.data.length; i += 4) { out.data[i] = bg[0]; out.data[i + 1] = bg[1]; out.data[i + 2] = bg[2]; out.data[i + 3] = 255; }
  imgs.forEach((im, n) => {
    const cx = (n % cols) * cw, cy = Math.floor(n / cols) * ch;
    for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
      const si = (y * im.w + x) * 4;
      if (!im.color[si + 3]) continue;
      for (let yy = 0; yy < sc; yy++) for (let xx = 0; xx < sc; xx++) {
        const di = (((cy + y) * sc + yy) * out.width + (cx + x) * sc + xx) * 4;
        out.data[di] = im.color[si]; out.data[di + 1] = im.color[si + 1]; out.data[di + 2] = im.color[si + 2]; out.data[di + 3] = 255;
      }
    }
  });
  fs.writeFileSync(path, PNG.sync.write(out));
}

/** deterministic hash noise for 2D painters */
export function h2(x: number, y: number, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function n2(x: number, y: number, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = h2(xi, yi, s), b = h2(xi + 1, yi, s), c = h2(xi, yi + 1, s), d = h2(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x: number, y: number, s = 0, oct = 4) {
  let a = 0.5, f = 1, t = 0;
  for (let i = 0; i < oct; i++) { t += a * n2(x * f, y * f, s + i * 17); f *= 2.03; a *= 0.5; }
  return t;
}
export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const bayer = (x: number, y: number) => BAYER[(x & 3) + (y & 3) * 4];

/** set a pixel (color + flat normal facing camera + emissive) */
export function put(img: Img, x: number, y: number, c: [number, number, number], emis = 0, nx = 0.5, ny = 0.5) {
  if (x < 0 || y < 0 || x >= img.w || y >= img.h) return;
  const i = (y * img.w + x) * 4;
  img.color[i] = c[0]; img.color[i + 1] = c[1]; img.color[i + 2] = c[2]; img.color[i + 3] = 255;
  img.nrm[i] = nx * 255; img.nrm[i + 1] = ny * 255; img.nrm[i + 2] = emis * 255; img.nrm[i + 3] = 255;
}
