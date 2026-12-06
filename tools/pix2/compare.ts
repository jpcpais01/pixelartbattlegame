/**
 * Side-by-side review frames: an old rig hero (tools/pix) next to a new frame-by-frame hero (tools/pix2),
 * playing the same animation list on a few facings at 12 fps.
 * Usage: tsx tools/pix2/compare.ts <old> <new> <outDir> [scale]
 * Writes <outDir>/f00000.png ... (then ffmpeg -framerate 12 -i f%05d.png out.mp4)
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Canvas } from '../pix/core';
import { HEROES as OLD } from '../pix/heroes';
import { HEROES2 } from './heroes';
import { drawFrame, strandsFor } from './hero';

const [oldId = 'garrick', newId = 'halvard', out = '/tmp/cmp', sc = '4'] = process.argv.slice(2);
const S = Number(sc);
const O = OLD[oldId], N = HEROES2[newId];
const ST = strandsFor(N);
fs.mkdirSync(out, { recursive: true });
const CW = 100, CH = 110, AX = 50, AY = 96;
const anims = (process.env.ANIMS ?? 'idle,run,attack,attack2,cast,special,hit,death,victory').split(',');
const dirs = (process.env.FACE ?? '1,2,0,3').split(',').map(Number);
let n = 0;
const bg = [70, 84, 72];

function blit(dst: PNG, color: Uint8ClampedArray, w: number, h: number, ox: number, oy: number, flip = false) {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + (flip ? w - 1 - x : x)) * 4;
    if (!color[i + 3]) continue;
    for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) {
      const X = (ox + x) * S + xx, Y = (oy + y) * S + yy;
      if (X < 0 || Y < 0 || X >= dst.width || Y >= dst.height) continue;
      dst.data.set([color[i], color[i + 1], color[i + 2], 255], (Y * dst.width + X) * 4);
    }
  }
}

for (const d of dirs) for (const an of anims) {
  const sp = N.anims[an] ?? N.anims.idle;
  const loops = an === 'idle' ? 1 : an === 'run' ? 3 : 1;
  const total = Math.max(4, Math.round(sp.dur * 12 * loops * (an === 'idle' ? 1 : 1))) + (sp.loop ? 0 : 6);
  for (let k = 0; k < total; k++) {
    const png = new PNG({ width: CW * 2 * S, height: CH * S });
    for (let i = 0; i < png.data.length; i += 4) png.data.set([bg[0], bg[1], bg[2], 255], i);
    const tt = sp.loop ? (k / (sp.dur * 12)) % 1 : Math.min(1, k / Math.max(1, total - 7));
    // old
    {
      const oan = O.ANIMS[an] ? an : an === 'attack2' ? 'attack' : 'idle';
      const spec = O.ANIMS[oan];
      const f = spec.loop ? Math.floor(tt * spec.frames) % spec.frames : Math.min(spec.frames - 1, Math.floor(tt * spec.frames));
      const t = spec.loop ? f / spec.frames : f / (spec.frames - 1);
      const cv = new Canvas({ yaw: d * 45, ppu: O.PPU, ax: AX, ay: AY, W: CW, H: CH });
      O.draw(cv, spec.pose(t), { trail: O.trail?.(spec, t), t, anim: oan });
      const { color } = cv.render(O.INK);
      blit(png, color, CW, CH, 0, 0);
    }
    // new
    {
      const f = sp.loop ? Math.floor(tt * sp.frames) % sp.frames : Math.min(sp.frames - 1, Math.floor(tt * sp.frames));
      const { P } = drawFrame(N, an in N.anims ? an : 'idle', f, d, ST, CW, CH, AX, AY);
      const { color } = P.render();
      blit(png, color, CW, CH, CW, 0);
    }
    fs.writeFileSync(`${out}/f${String(n++).padStart(5, '0')}.png`, PNG.sync.write(png));
  }
}
fs.writeFileSync(`${out}/count.txt`, String(n));
console.log('frames', n);
