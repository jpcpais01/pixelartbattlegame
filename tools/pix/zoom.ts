/** Close-up render at a big PPU for checking details: tsx tools/pix/zoom.ts <hero> <anim> <frame> <dir> <out.png> [ppu] [scale] */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Canvas } from './core';
import { HEROES } from './heroes';
const [hero, anim = 'idle', f = '0', dir = '0', out = '/tmp/zoom.png', ppuS = '80', sc = '3'] = process.argv.slice(2);
const H = HEROES[hero], spec = H.ANIMS[anim], ppu = Number(ppuS), S = Number(sc);
const W = Math.round(ppu * 2.6), Hh = Math.round(ppu * 2.6);
const t = spec.loop ? Number(f) / spec.frames : Number(f) / (spec.frames - 1);
const cv = new Canvas({ yaw: Number(dir) * 45, ppu, ax: W / 2, ay: Hh - ppu * 0.3, W, H: Hh });
H.draw(cv, spec.pose(t), { trail: H.trail?.(spec, t), t, anim });
const { color } = cv.render(H.INK);
const png = new PNG({ width: W * S, height: Hh * S });
for (let y = 0; y < Hh * S; y++) for (let x = 0; x < W * S; x++) {
  const i = (Math.floor(y / S) * W + Math.floor(x / S)) * 4, o = (y * W * S + x) * 4;
  if (color[i + 3]) png.data.set([color[i], color[i + 1], color[i + 2], 255], o); else png.data.set([58, 66, 84, 255], o);
}
fs.writeFileSync(out, PNG.sync.write(png));
