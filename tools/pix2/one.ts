import { PNG } from 'pngjs';
import fs from 'node:fs';
import { HEROES2 } from './heroes';
import { drawFrame, strandsFor } from './hero';
const [id, an, d = '2', out = '/tmp/one.png', sc = '4', y0s = '0', y1s = ''] = process.argv.slice(2);
const H = HEROES2[id]; const ST = strandsFor(H); const S = +sc; const a = H.anims[an];
const y0 = +y0s, y1 = y1s ? +y1s : H.H;
const hh = y1 - y0;
const png = new PNG({ width: H.W * a.frames * S, height: hh * S });
for (let i = 0; i < png.data.length; i += 4) png.data.set([92, 104, 88, 255], i);
for (let f = 0; f < a.frames; f++) {
  const { P } = drawFrame(H, an, f, +d, ST); const { color } = P.render();
  for (let y = y0; y < y1; y++) for (let x = 0; x < H.W; x++) { const i = (y * H.W + x) * 4; if (!color[i + 3]) continue;
    for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) png.data.set([color[i], color[i+1], color[i+2], 255], (((y - y0) * S + yy) * png.width + (f * H.W + x) * S + xx) * 4); }
}
fs.writeFileSync(out, PNG.sync.write(png)); console.log(out, png.width, png.height);
