/**
 * Contact sheet for reviewing a hero: rows = anims, columns = frames, one facing.
 * Usage: tsx tools/pix/sheet.ts <hero> <dir> <out.png> [scale] [anim:n ...]  (n = frames sampled per anim)
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Canvas } from './core';
import { HEROES } from './heroes';

const [hero, dirS = '1', out = '/tmp/sheet.png', sc = '3', ...specs] = process.argv.slice(2);
const H = HEROES[hero];
const S = Number(sc), dir = Number(dirS);
const rows = (specs.length ? specs : ['idle:6', 'run:6', 'attack:8', 'cast:8', 'special:10']).map((s) => { const [a, n] = s.split(':'); return { a, n: Number(n ?? 6) }; });
const C = H.CELL;
// optional crop window around the feet anchor (env CW/CH)
const w = Number(process.env.CW ?? C.w), h = Number(process.env.CH ?? C.h), ax = C.ax - ((C.w - w) >> 1), ay = C.ay - Math.max(0, C.h - h - Math.max(0, C.h - C.ay - 12));
const cols = Math.max(...rows.map((r) => r.n));
const W = w * cols, HH = h * rows.length;
const png = new PNG({ width: W * S, height: HH * S });
for (let i = 0; i < png.data.length; i += 4) png.data.set([58, 66, 84, 255], i);
rows.forEach(({ a, n }, row) => {
  const spec = H.ANIMS[a];
  for (let c = 0; c < n; c++) {
    const t = spec.loop ? c / n : c / Math.max(1, n - 1);
    const cv = new Canvas({ yaw: dir * 45, ppu: H.PPU, ax, ay, W: w, H: h });
    H.draw(cv, spec.pose(t), { trail: H.trail?.(spec, t), t, anim: a });
    const { color } = cv.render(H.INK);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!color[i + 3]) continue;
      for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) {
        const o = (((row * h + y) * S + yy) * W * S + (c * w + x) * S + xx) * 4;
        png.data.set([color[i], color[i + 1], color[i + 2], 255], o);
      }
    }
  }
});
fs.writeFileSync(out, PNG.sync.write(png));
console.log('wrote', out);
