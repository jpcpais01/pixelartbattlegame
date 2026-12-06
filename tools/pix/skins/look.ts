/**
 * Skin lineup for review: base hero + each skin, a few facings and poses.
 * Usage: tsx tools/pix/skins/look.ts <hero> <out.png> [scale]
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Canvas, SWAP, hex } from '../core';
import { HEROES } from '../heroes';
import { SKIN_ART } from './index';

const [hero = 'garrick', out = '/tmp/look.png', sc = '3'] = process.argv.slice(2);
const H = HEROES[hero], HS = SKIN_ART[hero];
const S = Number(sc);
const shots: [string, number, number][] = [['idle', 1, 0], ['idle', 0, 0.3], ['run', 3, 0.25], ['attack', 1, 0.5], ['special', 7, 0.55], ['victory', 1, 0.25]];
const w = Number(process.env.PW ?? Math.round(H.CELL.w * 0.62)), h = Number(process.env.PH ?? Math.round(H.CELL.ay * 1.05));
const cx = H.CELL.ax - (w >> 1), cy = H.CELL.ay + 8 - h;
const rows = [undefined, ...HS.skins];
const png = new PNG({ width: w * shots.length * S, height: h * rows.length * S });
for (let i = 0; i < png.data.length; i += 4) png.data.set([46, 52, 68, 255], i);
rows.forEach((sk, row) => {
  SWAP.clear();
  if (sk) for (const [k, m] of Object.entries(sk.mats)) SWAP.set(HS.M[k], m);
  shots.forEach(([an, d, t], col) => {
    const spec = H.ANIMS[an];
    const cv = new Canvas({ yaw: d * 45, ppu: H.PPU, ax: H.CELL.ax - cx, ay: H.CELL.ay - cy, W: w, H: h });
    const r = H.draw(cv, spec.pose(t), { trail: H.trail?.(spec, t), t, anim: an });
    sk?.extra?.(cv, r, { t, anim: an, loop: spec.loop });
    const { color } = cv.render(sk?.ink ? hex(sk.ink) : H.INK);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!color[i + 3]) continue;
      for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) png.data.set([color[i], color[i + 1], color[i + 2], 255], (((row * h + y) * S + yy) * png.width + (col * w + x) * S + xx) * 4);
    }
  });
});
fs.writeFileSync(out, PNG.sync.write(png));
console.log('wrote', out, png.width, png.height);
