/** Preview sheet: rows = frames of an anim, columns = 8 facings. Usage: tsx tools/pix/preview.ts <hero> <anim> <out.png> [scale] [frames...] */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Canvas } from './core';
import { HEROES } from './heroes';

const [hero = 'garrick', anim = 'idle', out = '/tmp/pix.png', sc = '4', ...fr] = process.argv.slice(2);
const H = HEROES[hero];
const S = Number(sc);
const spec = H.ANIMS[anim];
const frames = fr.length ? fr.map(Number) : Array.from({ length: Math.min(spec.frames, 6) }, (_, i) => i);
const { ax, ay } = H.CELL;
// crop window around the feet anchor
const w = Number(process.env.PW ?? 72), h = Number(process.env.PH ?? 96), cx = ax - (w >> 1), cy = ay + 8 - h;
const W = w * 8, HH = h * frames.length;
const png = new PNG({ width: W * S, height: HH * S });
for (let i = 0; i < png.data.length; i += 4) png.data.set([58, 66, 84, 255], i);
frames.forEach((f, row) => {
  const t = spec.loop ? f / spec.frames : f / (spec.frames - 1);
  for (let d = 0; d < 8; d++) {
    const cv = new Canvas({ yaw: d * 45, ppu: H.PPU, ax: ax - cx, ay: ay - cy, W: w, H: h });
    H.draw(cv, spec.pose(t), { trail: H.trail?.(spec, t), t, anim });
    const { color } = cv.render(H.INK);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!color[i + 3]) continue;
      for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) {
        const o = (((row * h + y) * S + yy) * W * S + (d * w + x) * S + xx) * 4;
        png.data.set([color[i], color[i + 1], color[i + 2], 255], o);
      }
    }
  }
});
fs.writeFileSync(out, PNG.sync.write(png));
console.log('wrote', out, W * S, HH * S);
