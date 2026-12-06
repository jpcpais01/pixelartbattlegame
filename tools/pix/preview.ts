/** Preview sheet: rows = frames of an anim, columns = 8 facings. Usage: tsx tools/pix/preview.ts <anim> <out.png> [scale] [frames...] */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Canvas } from './core';
import { draw, ANIMS, CELL, PPU, INK, tipTrail } from './garrick';

const [anim = 'idle', out = '/tmp/pix.png', sc = '4', ...fr] = process.argv.slice(2);
const S = Number(sc);
const spec = ANIMS[anim];
const frames = fr.length ? fr.map(Number) : Array.from({ length: Math.min(spec.frames, 6) }, (_, i) => i);
const { w, h, ax, ay } = CELL;
const W = w * 8, H = h * frames.length;
const png = new PNG({ width: W * S, height: H * S });
for (let i = 0; i < png.data.length; i += 4) png.data.set([58, 66, 84, 255], i);
frames.forEach((f, row) => {
  const t = spec.loop ? f / spec.frames : f / (spec.frames - 1);
  for (let d = 0; d < 8; d++) {
    const cv = new Canvas({ yaw: d * 45, ppu: PPU, ax, ay, W: w, H: h });
    draw(cv, spec.pose(t), { tipTrail: tipTrail(spec, t) });
    const { color } = cv.render(INK);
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
console.log('wrote', out, W * S, H * S);
