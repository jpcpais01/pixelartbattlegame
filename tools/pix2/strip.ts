import { PNG } from 'pngjs';
import fs from 'node:fs';
import { heroArg } from './heroes';
import { drawFrame, strandsFor } from './hero';
const [id, d = '1', out = '/tmp/strip.png', sc = '3'] = process.argv.slice(2);
const { H } = heroArg(id); const ST = strandsFor(H); const S = +sc;
const rows = Object.entries(H.anims);
const maxF = Math.max(...rows.map(([, a]) => a.frames));
const png = new PNG({ width: H.W * maxF * S, height: H.H * rows.length * S });
for (let i = 0; i < png.data.length; i += 4) png.data.set([92, 104, 88, 255], i);
rows.forEach(([an, a], r) => { for (let f = 0; f < a.frames; f++) {
  const { P } = drawFrame(H, an, f, +d, ST); const { color } = P.render();
  for (let y = 0; y < H.H; y++) for (let x = 0; x < H.W; x++) { const i = (y * H.W + x) * 4; if (!color[i + 3]) continue;
    for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) png.data.set([color[i], color[i+1], color[i+2], 255], (((r * H.H + y) * S + yy) * png.width + (f * H.W + x) * S + xx) * 4); }
}});
fs.writeFileSync(out, PNG.sync.write(png)); console.log(out, png.width, png.height);
