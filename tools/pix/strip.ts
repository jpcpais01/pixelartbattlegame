/** Frame strip of one facing: tsx tools/pix/strip.ts <hero> <anim> <dir> <out.png> [scale] */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Canvas } from './core';
import { HEROES } from './heroes';
const [hero = 'garrick', anim = 'run', dir = '1', out = '/tmp/strip.png', sc = '4'] = process.argv.slice(2);
const H = HEROES[hero], CELL = H.CELL;
const S = Number(sc), spec = H.ANIMS[anim], n = spec.frames;
const w = Math.min(CELL.w, Number(process.env.SW ?? 60)), h = Math.min(CELL.h, CELL.ay + 12), ox = CELL.ax - (w >> 1), oy = CELL.ay + 10 - h;
const png = new PNG({ width: w * n * S, height: h * S });
for (let i = 0; i < png.data.length; i += 4) png.data.set([58, 66, 84, 255], i);
for (let f = 0; f < n; f++) {
  const t = spec.loop ? f / n : f / (n - 1);
  const cv = new Canvas({ yaw: Number(dir) * 45, ppu: H.PPU, ax: CELL.ax, ay: CELL.ay, W: CELL.w, H: CELL.h });
  H.draw(cv, spec.pose(t), { trail: H.trail?.(spec, t), t, anim });
  const { color } = cv.render(H.INK);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = ((y + oy) * CELL.w + x + ox) * 4;
    if (y + oy < 0 || !color[i + 3]) continue;
    for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) png.data.set([color[i], color[i + 1], color[i + 2], 255], ((y * S + yy) * w * n * S + (f * w + x) * S + xx) * 4);
  }
  for (let x = 0; x < w * S; x++) png.data.set([90, 98, 120, 255], (((CELL.ay - oy) * S) * w * n * S + f * w * S + x) * 4);
}
fs.writeFileSync(out, PNG.sync.write(png));
