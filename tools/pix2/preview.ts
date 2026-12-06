/**
 * Preview sheet: rows = frames, columns = the 5 drawn facings (+3 mirrored).
 * Usage: tsx tools/pix2/preview.ts <hero> <anim> <out.png> [scale] [frames...|all]
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { HEROES2 } from './heroes';
import { drawFrame, strandsFor } from './hero';

const [hero = 'halvard', anim = 'idle', out = '/tmp/pix2.png', sc = '4', ...fr] = process.argv.slice(2);
const H = HEROES2[hero];
if (!H) throw new Error('unknown hero ' + hero);
const S = Number(sc);
const spec = H.anims[anim];
const frames = fr.length && fr[0] !== 'all' ? fr.map(Number) : Array.from({ length: spec.frames }, (_, i) => i);
const ST = strandsFor(H);
const cols = process.env.DIRS === '5' ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 4, 5, 6, 7];
const w = H.W, h = H.H;
const W = w * cols.length, HH = h * frames.length;
const png = new PNG({ width: W * S, height: HH * S });
const bg = process.env.BG ? process.env.BG.split(',').map(Number) : [92, 104, 88];
for (let i = 0; i < png.data.length; i += 4) png.data.set([bg[0], bg[1], bg[2], 255], i);
frames.forEach((f, row) => {
  cols.forEach((dd, col) => {
    const d = dd <= 4 ? dd : 8 - dd;
    const flip = dd > 4;
    const { P } = drawFrame(H, anim, f, d, ST);
    const { color } = P.render();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = flip ? w - 1 - x : x;
      const i = (y * w + sx) * 4;
      if (!color[i + 3]) continue;
      for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) {
        const o = (((row * h + y) * S + yy) * W * S + (col * w + x) * S + xx) * 4;
        png.data.set([color[i], color[i + 1], color[i + 2], 255], o);
      }
    }
  });
});
fs.writeFileSync(out, PNG.sync.write(png));
console.log('wrote', out, W * S, HH * S);
