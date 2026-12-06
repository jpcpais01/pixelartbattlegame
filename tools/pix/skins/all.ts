/**
 * All heroes and their skins in one sheet: per hero, base + each skin at two
 * facings. Usage: tsx tools/pix/skins/all.ts out.png [scale] [heroes,comma]
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Canvas, SWAP, hex } from '../core';
import { HEROES } from '../heroes';
import { SKIN_ART } from './index';

const [out = '/tmp/all.png', sc = '2', list] = process.argv.slice(2);
const S = Number(sc);
const ids = list ? list.split(',') : Object.keys(SKIN_ART);
const shots: [string, number, number][] = [['idle', 1, 0], ['attack', 7, 0.45]];
const cw = 96, ch = 120;
const cols = 3 * shots.length;
const png = new PNG({ width: cw * cols * S, height: ch * ids.length * S });
for (let i = 0; i < png.data.length; i += 4) png.data.set([46, 52, 68, 255], i);
ids.forEach((hero, row) => {
  const H = HEROES[hero], HS = SKIN_ART[hero] ?? { hero, M: {}, skins: [] };
  [undefined, ...HS.skins].forEach((sk, si) => {
    SWAP.clear();
    if (sk) for (const [k, m] of Object.entries(sk.mats)) SWAP.set(HS.M[k], m);
    shots.forEach(([an, d, t], j) => {
      const spec = H.ANIMS[an];
      const cv = new Canvas({ yaw: d * 45, ppu: H.PPU, ax: cw / 2, ay: ch - 10, W: cw, H: ch });
      const r = H.draw(cv, spec.pose(t), { trail: H.trail?.(spec, t), t, anim: an });
      sk?.extra?.(cv, r, { t, anim: an, loop: spec.loop });
      const { color } = cv.render(sk?.ink ? hex(sk.ink) : H.INK);
      const col = si * shots.length + j;
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const i = (y * cw + x) * 4;
        if (!color[i + 3]) continue;
        for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) png.data.set([color[i], color[i + 1], color[i + 2], 255], (((row * ch + y) * S + yy) * png.width + (col * cw + x) * S + xx) * 4);
      }
    });
  });
});
fs.writeFileSync(out, PNG.sync.write(png));
console.log('wrote', out);
