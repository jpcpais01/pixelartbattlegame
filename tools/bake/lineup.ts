// Lineup sheet from baked atlases: per hero, idle S / SE / E, attack impact, special impact, portrait.
import { PNG } from 'pngjs';
import fs from 'node:fs';
const ids = (process.argv[2] ?? 'garrick,valka,vex,mirelle,korrin,lirael,seren,oakheart,sol,astra').split(',');
const SC = Number(process.argv[3] ?? 3);
const out = process.argv[4] ?? 'tmp/lineup.png';
const cells: { id: string; png: PNG; r: number[] }[][] = [];
for (const id of ids) {
  const meta = JSON.parse(fs.readFileSync(`src/gen/heroes/${id}.json`, 'utf8'));
  const png = PNG.sync.read(fs.readFileSync(`public/art/heroes/${id}.png`));
  const a = meta.anims;
  cells.push([a.idle.dirs[0][0], a.idle.dirs[1][0], a.idle.dirs[2][0], a.idle.dirs[4][0], a.attack.dirs[1][4], a.cast.dirs[1][5], a.special.dirs[1][7], meta.portrait].map((r: number[]) => ({ id, png, r })));
}
const CW = 150, CH = 160;
const W = CW * 8, H = CH * ids.length;
const img = new PNG({ width: W * SC, height: H * SC });
for (let i = 0; i < img.data.length; i += 4) { img.data[i] = 52; img.data[i + 1] = 60; img.data[i + 2] = 74; img.data[i + 3] = 255; }
cells.forEach((row, ri) => row.forEach((c, ci) => {
  const [x, y, w, h, ox, oy] = c.r;
  const isP = ci === 7;
  const bx = ci * CW + (isP ? (CW - w) / 2 : CW / 2 + ox), by = ri * CH + (isP ? (CH - h) / 2 : CH - 20 + oy);
  for (let yy = 0; yy < h; yy++) for (let xx = 0; xx < w; xx++) {
    const si = ((y + yy) * c.png.width + x + xx) * 4;
    if (!c.png.data[si + 3]) continue;
    const px = Math.round(bx + xx), py = Math.round(by + yy);
    if (px < 0 || py < 0 || px >= W || py >= H) continue;
    for (let a = 0; a < SC; a++) for (let b = 0; b < SC; b++) {
      const di = ((py * SC + a) * img.width + px * SC + b) * 4;
      img.data[di] = c.png.data[si]; img.data[di + 1] = c.png.data[si + 1]; img.data[di + 2] = c.png.data[si + 2]; img.data[di + 3] = 255;
    }
  }
}));
fs.writeFileSync(out, PNG.sync.write(img));
