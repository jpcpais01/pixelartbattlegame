/**
 * Shared atlas packer for the legendary-A cinematic assets (colossal sword,
 * ancient dragon, eclipse corona + debris, spectral blades).
 * Frames are trimmed, shelf-packed and written as
 *   public/art/fx/legendaryA/<name>.png     colour
 *   public/art/fx/legendaryA/<name>_n.png   view normal (RG) + emissive (B) + mask (A)
 *   public/art/fx/legendaryA/<name>.json    { size, frames: { key: [x, y, w, h, ox, oy] } }
 * ox/oy = offset of the rect's top-left from the frame anchor (pixels).
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import type { Frame } from '../../sdf';

export interface Trimmed { key: string; w: number; h: number; ox: number; oy: number; color: Uint8ClampedArray; nrm: Uint8ClampedArray }

export function trim(key: string, fr: Frame, ax: number, ay: number): Trimmed {
  let x0 = fr.w, y0 = fr.h, x1 = -1, y1 = -1;
  for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) {
    if (fr.color[(y * fr.w + x) * 4 + 3]) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
  if (x0 === 0 || y0 === 0 || x1 === fr.w - 1 || y1 === fr.h - 1) console.warn(`  ! ${key} touches the cell edge`);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const color = new Uint8ClampedArray(w * h * 4);
  const nrm = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y + y0) * fr.w + (x + x0)) * 4, di = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) { color[di + k] = fr.color[si + k]; nrm[di + k] = fr.nrm[si + k]; }
  }
  return { key, w, h, ox: x0 - ax, oy: y0 - ay, color, nrm };
}

export function writeAtlas(name: string, items: Trimmed[], maxW = 1024) {
  const order = items.map((_, i) => i).sort((a, b) => items[b].h - items[a].h);
  let x = 0, y = 0, rowH = 0, W = 0;
  const pos: [number, number][] = new Array(items.length);
  for (const i of order) {
    const r = items[i];
    if (x + r.w + 1 > maxW) { x = 0; y += rowH + 1; rowH = 0; }
    pos[i] = [x, y];
    x += r.w + 1;
    rowH = Math.max(rowH, r.h);
    W = Math.max(W, x);
  }
  const H = y + rowH;
  const pc = new PNG({ width: W, height: H });
  const pn = new PNG({ width: W, height: H });
  pc.data.fill(0);
  pn.data.fill(0);
  const frames: Record<string, number[]> = {};
  items.forEach((it, i) => {
    const [px, py] = pos[i];
    for (let yy = 0; yy < it.h; yy++) for (let xx = 0; xx < it.w; xx++) {
      const si = (yy * it.w + xx) * 4, di = ((py + yy) * W + px + xx) * 4;
      for (let k = 0; k < 4; k++) { pc.data[di + k] = it.color[si + k]; pn.data[di + k] = it.nrm[si + k]; }
    }
    frames[it.key] = [px, py, it.w, it.h, it.ox, it.oy];
  });
  const dir = 'public/art/fx/legendaryA';
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/${name}.png`, PNG.sync.write(pc, { colorType: 6 }));
  fs.writeFileSync(`${dir}/${name}_n.png`, PNG.sync.write(pn, { colorType: 6 }));
  fs.writeFileSync(`${dir}/${name}.json`, JSON.stringify({ size: [W, H], frames }));
  const kb = (fs.statSync(`${dir}/${name}.png`).size + fs.statSync(`${dir}/${name}_n.png`).size) / 1024;
  console.log(`${name}: ${items.length} frames, atlas ${W}x${H}, ${kb.toFixed(0)} KB`);
}

/** upscaled preview sheet of the trimmed frames on a dark backdrop (for judging the art) */
export function preview(file: string, items: Trimmed[], sc = 2, cols = 4) {
  const cw = Math.max(...items.map((i) => i.w)) + 4, ch = Math.max(...items.map((i) => i.h)) + 4;
  const rows = Math.ceil(items.length / cols);
  const out = new PNG({ width: cw * cols * sc, height: ch * rows * sc });
  for (let i = 0; i < out.data.length; i += 4) { out.data[i] = 46; out.data[i + 1] = 52; out.data[i + 2] = 70; out.data[i + 3] = 255; }
  items.forEach((it, n) => {
    const bx = (n % cols) * cw + 2, by = Math.floor(n / cols) * ch + 2;
    for (let y = 0; y < it.h; y++) for (let x = 0; x < it.w; x++) {
      const si = (y * it.w + x) * 4;
      if (!it.color[si + 3]) continue;
      for (let yy = 0; yy < sc; yy++) for (let xx = 0; xx < sc; xx++) {
        const di = (((by + y) * sc + yy) * out.width + (bx + x) * sc + xx) * 4;
        out.data[di] = it.color[si]; out.data[di + 1] = it.color[si + 1]; out.data[di + 2] = it.color[si + 2]; out.data[di + 3] = 255;
      }
    }
  });
  fs.mkdirSync('/tmp/legA', { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(out));
}
