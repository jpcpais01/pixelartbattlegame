/**
 * Bakes a hand-drawn hero (tools/pix/<id>.ts) into the game's atlas format with
 * 8 true facings (no mirroring): 0=S 1=SE 2=E 3=NE 4=N 5=NW 6=W 7=SW.
 *   public/art/heroes/<id>.png + _n.png, src/gen/heroes/<id>.json
 * Usage: tsx tools/pix/bake.ts garrick   (then python3 tools/webp.py to convert)
 * Skins (tools/pix/skins): tsx tools/pix/bake.ts garrick@celestial writes
 *   public/art/heroes/garrick@celestial{.png,_n.png,_ui.png,.json}; the json
 *   holds only the frame rects (the skeleton points are the base hero's) and
 *   is fetched at runtime when the skin is first shown.
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import { Canvas, project, SWAP, hex, type V3 } from './core';
import { HEROES } from './heroes';
import { SKIN_ART } from './skins';
import { PPU as GAME_PPU } from '../../src/render/proj';

const arg = process.argv[2] ?? 'garrick';
const [id, skinId] = arg.split('@');
const key = skinId ? `${id}@${skinId}` : id;
const H = HEROES[id];
const SK = skinId ? SKIN_ART[id]?.skins.find((s) => s.id === skinId) : undefined;
if (skinId && !SK) throw new Error('unknown skin ' + arg);
if (SK) {
  const M = SKIN_ART[id].M;
  for (const [k, m] of Object.entries(SK.mats)) {
    if (!M[k]) throw new Error(`${arg}: hero has no material "${k}"`);
    SWAP.set(M[k], m);
  }
}
const INK = SK?.ink ? hex(SK.ink) : H.INK;
const extra = (cv: Canvas, r: Record<string, V3>, t: number, anim: string, loop: boolean) => SK?.extra?.(cv, r, { t, anim, loop });
if (!H) throw new Error('unknown hero ' + id);
const DIRS = 8;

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

const t0 = Date.now();
const items: Item[] = [];
const pts: Record<string, Record<string, [number, number]>[][]> = {};
const { w: CW, h: CH, ax, ay } = H.CELL;
for (const [an, spec] of Object.entries(H.ANIMS)) {
  pts[an] = [];
  for (let d = 0; d < DIRS; d++) {
    pts[an][d] = [];
    for (let f = 0; f < spec.frames; f++) {
      const t = spec.loop ? f / spec.frames : f / (spec.frames - 1);
      const view = { yaw: d * 45, ppu: H.PPU, ax, ay, W: CW, H: CH };
      const cv = new Canvas(view);
      const r = H.draw(cv, spec.pose(t), { trail: H.trail?.(spec, t), t, anim: an });
      extra(cv, r, t, an, spec.loop);
      const { color, nrm } = cv.render(INK);
      items.push(trim(color, nrm, CW, CH, ax, ay, `${an}|${d}|${f}`));
      const P = (p: V3): [number, number] => { const q = project(view, p); return [Math.round(q.x - ax), Math.round(q.y - ay)]; };
      pts[an][d][f] = Object.fromEntries(Object.entries(r).map(([k, q]) => [k, P(q)]));
    }
  }
}
// portrait (bust, 2x detail) and splash (victory, full body)
// portraits/splashes keep one scale for everyone (big heroes stay big): 72.6 px per standard unit
const PS = H.PPU * (33 / 50);
{
  const pv = { yaw: 30, ppu: PS * 2.2, ax: 96, ay: 228, W: 192, H: 240 };
  const cv = new Canvas(pv);
  extra(cv, H.draw(cv, H.ANIMS.idle.pose(0), { t: 0, anim: 'idle' }), 0, 'idle', true);
  const { color, nrm } = cv.render(INK);
  // crop a 96x96 window around the helm/chest
  const cx = 96, cy = 228 - Math.round((H.BUST ?? 1.12) * PS * 2.2 * 0.82);
  const c = new Uint8ClampedArray(96 * 96 * 4), n = new Uint8ClampedArray(96 * 96 * 4);
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
    const sx = cx - 48 + x, sy = cy - 44 + y;
    if (sx < 0 || sy < 0 || sx >= pv.W || sy >= pv.H) continue;
    const si = (sy * pv.W + sx) * 4, di = (y * 96 + x) * 4;
    for (let k = 0; k < 4; k++) { c[di + k] = color[si + k]; n[di + k] = nrm[si + k]; }
  }
  items.push({ key: 'portrait', w: 96, h: 96, ox: 0, oy: 0, color: c, nrm: n });
  const sv = { yaw: 25, ppu: PS * 2.6, ax: 170, ay: 350, W: 340, H: 380 };
  const cs = new Canvas(sv);
  extra(cs, H.draw(cs, H.ANIMS.victory.pose(0.25), { t: 0.25, anim: 'victory' }), 0.25, 'victory', H.ANIMS.victory.loop);
  const sr = cs.render(INK);
  items.push(trim(sr.color, sr.nrm, sv.W, sv.H, sv.ax, sv.ay, 'splash'));
}

// shelf pack
const order = items.map((_, i) => i).sort((a, b) => items[b].h - items[a].h);
const MAXW = 2048;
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
const AH = y + rowH;
const pc = new PNG({ width: W, height: AH }), pn = new PNG({ width: W, height: AH });
pc.data.fill(0); pn.data.fill(0);
// run loops per world unit: one loop = two strides of STRIDE char units; a char unit is H.PPU px, a world unit GAME_PPU px
const meta: Record<string, unknown> = { id, pitch: 35, ppu: H.PPU, runCycle: +(GAME_PPU / (2 * H.STRIDE * H.PPU)).toFixed(4) };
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
  const spec = H.ANIMS[an];
  anims[an] ??= { frames: spec.frames, loop: spec.loop, dirs: Array.from({ length: DIRS }, () => []), pts: pts[an] };
  anims[an].dirs[Number(ds)][Number(fs_)] = rect;
});
meta.anims = anims;
meta.size = [W, AH];
fs.writeFileSync(`public/art/heroes/${key}.png`, PNG.sync.write(pc, { colorType: 6 }));
fs.writeFileSync(`public/art/heroes/${key}_n.png`, PNG.sync.write(pn, { colorType: 6 }));
// small UI atlas (portrait, splash, idle card frame): the UI never needs the big battle atlas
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
  fs.writeFileSync(`public/art/heroes/${key}_ui.png`, PNG.sync.write(pu, { colorType: 6 }));
  meta.portrait = [0, 0, por.w, por.h, 0, 0];
  meta.card = [place[1][1], 0, card.w, card.h, card.ox, card.oy];
  meta.splash = [place[2][1], 0, spl.w, spl.h, spl.ox, spl.oy];
}
if (SK) {
  // skins share the base skeleton: ship only what differs (rects, sizes)
  const lean = { size: meta.size, portrait: meta.portrait, card: meta.card, splash: meta.splash, anims: Object.fromEntries(Object.entries(anims).map(([k, a]) => [k, a.dirs])) };
  fs.writeFileSync(`public/art/heroes/${key}.json`, JSON.stringify(lean));
  console.log(`${key}: ${items.length} frames, atlas ${W}x${AH}, ${Date.now() - t0}ms`);
  process.exit(0);
}
fs.writeFileSync(`src/gen/heroes/${id}.json`, JSON.stringify(meta));
// regenerate the sprite index
const ids = fs.readdirSync('src/gen/heroes').filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
fs.writeFileSync('src/gen/sprites.ts', `// generated by tools/pix/bake.ts\n${ids.map((i) => `import ${i} from './heroes/${i}.json';`).join('\n')}\nexport const SPRITES = { ${ids.join(', ')} } as unknown as Record<string, import('../render/spriteTypes').SpriteMeta>;\n`);
console.log(`${id}: ${items.length} frames, atlas ${W}x${AH}, ${Date.now() - t0}ms`);
