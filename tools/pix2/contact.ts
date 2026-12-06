/**
 * Contact sheet for the layering review: rows = sampled frames of every anim, columns = all 8 facings.
 * Usage: tsx tools/pix2/contact.ts <hero[@skin]> <out.png> [scale=2] [anims=all|anim:frac,...] [perAnim=4] [dirs=01234567]
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { heroArg } from './heroes';
import { drawFrame, strandsFor } from './hero';

const [hero = 'halvard', out = '/tmp/contact.png', sc = '2', an = 'all', per = '4', ds = '01234567'] = process.argv.slice(2);
const DIRS = ds.split('').map(Number);
const { H } = heroArg(hero);
const S = Number(sc);
const ST = strandsFor(H);
const anims = an === 'all' ? Object.keys(H.anims) : an.split(',');
const rows: [string, number][] = [];
for (const a0 of anims) {
  const [a, fr] = a0.split(':');
  if (fr) { rows.push([a, Math.round(Number(fr) * (H.anims[a].frames - 1))]); continue; }
  const n = H.anims[a].frames, k = Math.min(n, Number(per));
  for (let i = 0; i < k; i++) rows.push([a, Math.round((i * (n - 1)) / Math.max(1, k - 1))]);
}
const w = H.W, h = H.H, W = w * DIRS.length, HH = h * rows.length;
const png = new PNG({ width: W * S, height: HH * S });
for (let i = 0; i < png.data.length; i += 4) png.data.set([92, 104, 88, 255], i);
// faint cell grid
for (let r = 0; r < rows.length; r++) for (let x = 0; x < W * S; x++) png.data.set([70, 80, 68, 255], ((r * h * S) * W * S + x) * 4);
rows.forEach(([a, f], row) => {
  DIRS.forEach((d, col) => {
    const { P } = drawFrame(H, a, f, d, ST);
    const { color } = P.render();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!color[i + 3]) continue;
      for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) {
        const o = (((row * h + y) * S + yy) * W * S + (col * w + x) * S + xx) * 4;
        png.data.set([color[i], color[i + 1], color[i + 2], 255], o);
      }
    }
  });
});
fs.writeFileSync(out, PNG.sync.write(png));
console.log('wrote', out, rows.map((r) => r.join(':')).join(' '));
