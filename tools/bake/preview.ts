// Quick preview: renders a few frames of a hero upscaled into one PNG sheet.
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Builder, render } from './sdf';
import { HEROES } from './heroes/index';

const id = process.argv[2] ?? 'garrick';
const animList = (process.argv[3] ?? 'idle,run,attack').split(',');
const yaws = (process.argv[4] ?? '0,45,90,135,180').split(',').map(Number);
const SC = Number(process.argv[5] ?? 4);
const art = HEROES[id];
const mats = Object.keys(art.materials);
const matArr = mats.map((m) => art.materials[m]);
const { w, h, ax, ay } = art.cell;
const rows: { anim: string; yaw: number }[] = [];
for (const a of animList) for (const y of yaws) rows.push({ anim: a, yaw: y });
const maxF = Math.max(...animList.map((a) => art.anims[a].frames));
const out = new PNG({ width: maxF * w * SC, height: rows.length * h * SC });
for (let i = 0; i < out.data.length; i += 4) { out.data[i] = 40; out.data[i+1] = 46; out.data[i+2] = 58; out.data[i+3] = 255; }
const t0 = Date.now();
rows.forEach((r, ri) => {
  const an = art.anims[r.anim];
  for (let f = 0; f < an.frames; f++) {
    const t = an.loop ? f / an.frames : f / (an.frames - 1);
    const pose = an.pose(t);
    const fx = art.fxFor ? art.fxFor(r.anim, t) : {};
    const b = new Builder(art.rig, pose, r.yaw, mats, art.scale ?? 1);
    art.build(b, { anim: r.anim, t, yaw: r.yaw, fx });
    const fr = render(b, matArr, { pitch: 35, ppu: art.ppu ?? 30, w, h, ax, ay });
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const si = (y * w + x) * 4;
      if (!fr.color[si + 3]) continue;
      for (let yy = 0; yy < SC; yy++) for (let xx = 0; xx < SC; xx++) {
        const di = (((ri * h + y) * SC + yy) * out.width + (f * w + x) * SC + xx) * 4;
        out.data[di] = fr.color[si]; out.data[di+1] = fr.color[si+1]; out.data[di+2] = fr.color[si+2]; out.data[di+3] = 255;
      }
    }
  }
});
fs.writeFileSync(`tmp/${id}-preview.png`, PNG.sync.write(out));
console.log('done', Date.now() - t0, 'ms');
