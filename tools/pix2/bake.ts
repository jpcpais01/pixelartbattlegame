/**
 * Bakes a painter hero (tools/pix2/<id>.ts) into the game's atlas format with 8 facings:
 * every facing is painted for real (0 S, 1 SE, 2 E, 3 NE, 4 N, 5 NW, 6 W, 7 SW): no mirroring,
 * so weapon hands and one-sided gear keep their true side.
 *   public/art/heroes/<id>.png + _n.png + _ui.png, src/gen/heroes/<id>.json
 * Usage: tsx tools/pix2/bake.ts halvard   (then python3 tools/webp.py to convert)
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { heroArg } from './heroes';
import { stabilise } from './zfix';
import { drawFrame, strandsFor, frameT, type Hero2 } from './hero';
import type { V3 } from './pose';
import { PPU as GAME_PPU } from '../../src/render/proj';

const { H, id: baseId, skin: skinId, key: id } = heroArg(process.argv[2] ?? 'halvard');
void baseId;
const DIRS = 8;
const ST = strandsFor(H);

interface Item { key: string; w: number; h: number; ox: number; oy: number; color: Uint8ClampedArray; nrm: Uint8ClampedArray }

function trim(color: Uint8ClampedArray, nrm: Uint8ClampedArray, W: number, Hh: number, ax: number, ay: number, key: string): Item {
  let x0 = W, y0 = Hh, x1 = -1, y1 = -1;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (color[(y * W + x) * 4 + 3]) {
    if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y;
  }
  if (x1 < 0) { x0 = y0 = x1 = y1 = 0; }
  if (x0 === 0 || y0 === 0 || x1 === W - 1 || y1 === Hh - 1) console.warn('touches cell edge:', key);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const c = new Uint8ClampedArray(w * h * 4), n = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y + y0) * W + x + x0) * 4, di = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) { c[di + k] = color[si + k]; n[di + k] = nrm[si + k]; }
  }
  return { key, w, h, ox: x0 - ax, oy: y0 - ay, color: c, nrm: n };
}

/** horizontal mirror of a trimmed frame (normal x flips) */
function mirror(it: Item, key: string): Item {
  const { w, h } = it;
  const c = new Uint8ClampedArray(w * h * 4), n = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = (y * w + x) * 4, di = (y * w + (w - 1 - x)) * 4;
    for (let k = 0; k < 4; k++) { c[di + k] = it.color[si + k]; n[di + k] = it.nrm[si + k]; }
    if (n[di + 3]) n[di] = 255 - n[di];
  }
  // the anchor sits at x = -ox inside the frame; mirrored it sits at w-1-(-ox)
  return { key, w, h, ox: -(w - 1 + it.ox), oy: it.oy, color: c, nrm: n };
}

const t0 = Date.now();
// cell big enough for every pose: the hero's own cell, doubled, anchor in the middle
const CW = H.W * 2, CH = H.H * 2, AX = H.W, AY = Math.round(H.H * 1.45);
const items: Item[] = [];
const pts: Record<string, Record<string, [number, number]>[][]> = {};
for (const [an, spec] of Object.entries(H.anims)) {
  pts[an] = Array.from({ length: DIRS }, () => []);
  for (let d = 0; d < DIRS; d++) {
    // keep overlapping parts from flickering through each other between frames (zfix.ts)
    const { zo } = stabilise(H, an, d, ST);
    for (let f = 0; f < spec.frames; f++) {
      const { P, marks, pr } = drawFrame(H, an, f, d, ST, CW, CH, AX, AY, zo[f]);
      const { color, nrm } = P.render();
      const it = trim(color, nrm, CW, CH, AX, AY, `${an}|${d}|${f}`);
      items.push(it);
      const pp = Object.fromEntries(Object.entries(marks).map(([k, q]) => { const s = pr(q as V3); return [k, [Math.round(s.x - AX), Math.round(s.y - AY)] as [number, number]]; }));
      pts[an][d][f] = pp;
    }
  }
}
void frameT; void mirror;

// portrait (head, 2x), splash (victory, ~2.4x), all from the same drawing
function big(k: number, an: string, f: number, d: number, W: number, Hh: number, ax: number, ay: number) {
  const HB: Hero2 = { ...H, scale: (H.scale ?? 1) * k };
  const { P } = drawFrame(HB, an, f, d, ST, W, Hh, ax, ay);
  return P.render();
}
{
  const k = 2;
  const W = 220, Hh = 300, ax = 110, ay = 280;
  const { color, nrm } = big(k, 'idle', 0, 1, W, Hh, ax, ay);
  const cy = ay - Math.round(H.bust * (H.scale ?? 1) * k * 0.9);
  const cx = ax + 2;
  const c = new Uint8ClampedArray(96 * 96 * 4), n = new Uint8ClampedArray(96 * 96 * 4);
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
    const sx = cx - 48 + x, sy = cy - 50 + y;
    if (sx < 0 || sy < 0 || sx >= W || sy >= Hh) continue;
    const si = (sy * W + sx) * 4, di = (y * 96 + x) * 4;
    for (let q = 0; q < 4; q++) { c[di + q] = color[si + q]; n[di + q] = nrm[si + q]; }
  }
  items.push({ key: 'portrait', w: 96, h: 96, ox: 0, oy: 0, color: c, nrm: n });
  const vf = Math.round(H.anims.victory.frames * 0.4);
  const sv = big(2.4, 'victory', vf, 1, 380, 420, 190, 380);
  items.push(trim(sv.color, sv.nrm, 380, 420, 190, 380, 'splash'));
}

// shelf pack
const order = items.map((_, i) => i).sort((a, b) => items[b].h - items[a].h);
// shelf pack 2048 wide; big skins that would pass 4096 tall go 4096 wide (phones cap textures at 4096)
function pack(MAXW: number) {
  let x = 0, y = 0, rowH = 0, W = 0;
  const pos: [number, number][] = [];
  for (const i of order) {
    const it = items[i];
    if (x + it.w + 1 > MAXW) { x = 0; y += rowH + 1; rowH = 0; }
    pos[i] = [x, y];
    x += it.w + 1;
    rowH = Math.max(rowH, it.h);
    W = Math.max(W, x);
  }
  return { pos, W, AH: y + rowH };
}
let packed = pack(2048);
if (packed.AH > 4096) packed = pack(4096);
const { pos, W, AH } = packed;
const pc = new PNG({ width: W, height: AH }), pn = new PNG({ width: W, height: AH });
pc.data.fill(0); pn.data.fill(0);
// run loops per world unit: H.stride is loops per drawn pixel at scale 1; sprites draw 1:1 in game pixels
const meta: Record<string, unknown> = { id, pitch: 35, ppu: 50, runCycle: +(GAME_PPU * H.stride / (H.scale ?? 1)).toFixed(4) };
const anims: Record<string, { frames: number; loop: boolean; dirs: number[][][]; pts: unknown }> = {};
items.forEach((it, i) => {
  const [px, py] = pos[i];
  for (let yy = 0; yy < it.h; yy++) for (let xx = 0; xx < it.w; xx++) {
    const si = (yy * it.w + xx) * 4, di = ((py + yy) * W + px + xx) * 4;
    for (let k = 0; k < 4; k++) { pc.data[di + k] = it.color[si + k]; pn.data[di + k] = it.nrm[si + k]; }
  }
  const rect = [px, py, it.w, it.h, it.ox, it.oy];
  if (it.key === 'portrait' || it.key === 'splash') return;
  const [an, ds, fs_] = it.key.split('|');
  const spec = H.anims[an];
  anims[an] ??= { frames: spec.frames, loop: spec.loop, dirs: Array.from({ length: DIRS }, () => []), pts: pts[an] };
  anims[an].dirs[Number(ds)][Number(fs_)] = rect;
});
meta.anims = anims;
meta.size = [W, AH];
fs.writeFileSync(`public/art/heroes/${id}.png`, PNG.sync.write(pc, { colorType: 6 }));
fs.writeFileSync(`public/art/heroes/${id}_n.png`, PNG.sync.write(pn, { colorType: 6 }));
{
  const por = items.find((i) => i.key === 'portrait')!, spl = items.find((i) => i.key === 'splash')!;
  const card = items.find((i) => i.key === 'idle|1|0')!;
  const place: [Item, number, number][] = [[por, 0, 0], [card, por.w + 1, 0], [spl, por.w + card.w + 2, 0]];
  const UW = por.w + card.w + spl.w + 2, UH = Math.max(por.h, card.h, spl.h);
  const pu = new PNG({ width: UW, height: UH });
  pu.data.fill(0);
  for (const [it, px, py] of place) for (let yy = 0; yy < it.h; yy++) for (let xx = 0; xx < it.w; xx++) {
    const si = (yy * it.w + xx) * 4, di = ((py + yy) * UW + px + xx) * 4;
    for (let k = 0; k < 4; k++) pu.data[di + k] = it.color[si + k];
  }
  fs.writeFileSync(`public/art/heroes/${id}_ui.png`, PNG.sync.write(pu, { colorType: 6 }));
  meta.portrait = [0, 0, por.w, por.h, 0, 0];
  meta.card = [place[1][1], 0, card.w, card.h, card.ox, card.oy];
  meta.splash = [place[2][1], 0, spl.w, spl.h, spl.ox, spl.oy];
  // face square in the portrait: the rig's head mark (idle SE, frame 0) mapped through the portrait crop
  // above, sized from head-to-chest so every hero's thumbnail shows the same amount of face
  const mk = pts.idle?.[1]?.[0];
  if (mk?.head && mk?.chest) {
    const side = Math.min(96, Math.round(4.4 * Math.max(8, mk.chest[1] - mk.head[1])));
    const fx = 2 * mk.head[0] - 2 + 48;
    const fy = 2 * mk.head[1] + Math.round(H.bust * (H.scale ?? 1) * 2 * 0.9) + 50;
    const cy = Math.min(96 - side / 2, fy + Math.round(side * 0.06));
    meta.face = [Math.max(side / 2, Math.min(96 - side / 2, fx)), Math.max(side / 2, cy), side];
  }
}
if (skinId) {
  // skins share the base skeleton points: ship only what differs (rects, sizes)
  const lean = { size: meta.size, portrait: meta.portrait, card: meta.card, splash: meta.splash, face: meta.face, anims: Object.fromEntries(Object.entries(anims).map(([k, a]) => [k, a.dirs])) };
  fs.writeFileSync(`public/art/heroes/${id}.json`, JSON.stringify(lean));
  console.log(`${id}: ${items.length} frames, atlas ${W}x${AH}, ${Date.now() - t0}ms`);
  process.exit(0);
}
fs.writeFileSync(`src/gen/heroes/${id}.json`, JSON.stringify(meta));
const ids = fs.readdirSync('src/gen/heroes').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
fs.writeFileSync('src/gen/sprites.ts', `// generated by tools/pix2/bake.ts\n${ids.map((i) => `import ${i} from './heroes/${i}.json';`).join('\n')}\nexport const SPRITES = { ${ids.join(', ')} } as unknown as Record<string, import('../render/spriteTypes').SpriteMeta>;\n`);
console.log(`${id}: ${items.length} frames, atlas ${W}x${AH}, ${Date.now() - t0}ms`);
