/**
 * Bakes every hero into trimmed sprite atlases:
 *   public/art/heroes/<id>.png    colour
 *   public/art/heroes/<id>_n.png  view normal (RG) + emissive (B) + mask (A)
 *   src/gen/heroes/<id>.json      frame rects + anchors, portrait + splash rects
 * Usage: tsx tools/bake/main.ts [heroId ...]   (no args = all, 4 in parallel)
 */
import { PNG } from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Builder, render, type Frame } from './sdf';
import { HEROES } from './heroes/index';

export const DIRS = [0, 45, 90, 135, 180];
const PITCH = 35;

interface Rect { x: number; y: number; w: number; h: number; ox: number; oy: number }

function trim(fr: Frame, ax: number, ay: number, key = ''): { rect: Omit<Rect, 'x' | 'y'>; color: Uint8ClampedArray; nrm: Uint8ClampedArray } {
  let x0 = fr.w, y0 = fr.h, x1 = -1, y1 = -1;
  for (let y = 0; y < fr.h; y++) for (let x = 0; x < fr.w; x++) {
    if (fr.color[(y * fr.w + x) * 4 + 3]) {
      if (x < x0) x0 = x;
      if (y < y0) y0 = y;
      if (x > x1) x1 = x;
      if (y > y1) y1 = y;
    }
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const color = new Uint8ClampedArray(w * h * 4);
  const nrm = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y + y0) * fr.w + (x + x0)) * 4, di = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) { color[di + k] = fr.color[si + k]; nrm[di + k] = fr.nrm[si + k]; }
  }
  // edge-touch check: warn if the figure touches the cell border (cell too small)
  if (x0 === 0 || y0 === 0 || x1 === fr.w - 1 || y1 === fr.h - 1) { clipWarn++; clipKeys.add(key.split('|').slice(0, 2).join('|')); }
  return { rect: { w, h, ox: x0 - ax, oy: y0 - ay }, color, nrm };
}
let clipWarn = 0;
const clipKeys = new Set<string>();

const FRAME_MULT = Number(process.env.FRAME_MULT ?? 2);

function bakeHero(id: string) {
  const art = HEROES[id];
  if (!art) throw new Error('unknown hero ' + id);
  const matNames = Object.keys(art.materials);
  const mats = matNames.map((m) => art.materials[m]);
  const { w, h, ax, ay } = art.cell;
  const items: { key: string; tr: ReturnType<typeof trim> }[] = [];
  const meta: Record<string, unknown> = { id, pitch: PITCH, ppu: art.ppu ?? 30, anims: {} as Record<string, unknown> };
  const t0 = Date.now();
  const pts: Record<string, Record<string, [number, number]>[][]> = {};
  for (const [an, def0] of Object.entries(art.anims)) {
    // smoother motion: bake in-betweens (loops x2, one-shots keep their keys and gain one frame between each)
    const def = { ...def0, frames: def0.loop ? def0.frames * FRAME_MULT : (def0.frames - 1) * FRAME_MULT + 1 };
    for (let d = 0; d < DIRS.length; d++) {
      for (let f = 0; f < def.frames; f++) {
        const t = def.loop ? f / def.frames : f / Math.max(1, def.frames - 1);
        const b = new Builder(art.rig, def.pose(t), DIRS[d], matNames, art.scale ?? 1);
        art.build(b, { anim: an, t, yaw: DIRS[d], fx: art.fxFor ? art.fxFor(an, t) : {} });
        const fr = render(b, mats, { pitch: PITCH, ppu: art.ppu ?? 30, w, h, ax, ay });
        items.push({ key: `${an}|${d}|${f}`, tr: trim(fr, ax, ay, `${an}|${d}|${f}`) });
        // named points (hands, head, weapon tip...) projected to pixel offsets from the feet anchor
        const P = art.ppu ?? 30, ph = (PITCH * Math.PI) / 180;
        const wp: Record<string, [number, number, number]> = { handR: b.pt('handR'), handL: b.pt('handL'), head: b.pt('head', [0, 0.15, 0]), chest: b.pt('chest'), ...(art.points ? art.points(b, { anim: an, t, yaw: DIRS[d], fx: {} }) : {}) };
        const pr: Record<string, [number, number]> = {};
        for (const [k, v] of Object.entries(wp)) pr[k] = [Math.round(v[0] * P), Math.round(-(v[1] * Math.cos(ph) - v[2] * Math.sin(ph)) * P)];
        pts[an] ??= DIRS.map(() => []);
        pts[an][d][f] = pr;
      }
    }
  }
  // portrait (bust, 3/4 view) and splash (full body, big)
  const pt = art.portrait ?? { center: [0, 1.35, 0] as [number, number, number], ppu: 80 };
  const pAnim = pt.anim ?? 'idle';
  const pT = pt.t ?? 0;
  {
    const yaw = pt.yaw ?? 22;
    const P = 96;
    const ph = (12 * Math.PI) / 180;
    const vC = pt.center[1] * Math.cos(ph) - pt.center[2] * Math.sin(ph);
    const b = new Builder(art.rig, art.anims[pAnim].pose(pT), yaw, matNames, art.scale ?? 1);
    art.build(b, { anim: pAnim, t: pT, yaw, fx: art.fxFor ? art.fxFor(pAnim, pT) : {} });
    const fr = render(b, mats, { pitch: 12, ppu: pt.ppu, w: P, h: P, ax: P / 2 - pt.center[0] * pt.ppu, ay: P / 2 + vC * pt.ppu });
    items.push({ key: 'portrait', tr: { rect: { w: P, h: P, ox: 0, oy: 0 }, color: fr.color, nrm: fr.nrm } });
  }
  {
    const sAnim = art.anims['victory'] ? 'victory' : pAnim;
    const yaw = 25;
    const SW = 200, SH = 200;
    const sppu = (art.ppu ?? 30) * 2.7;
    const b = new Builder(art.rig, art.anims[sAnim].pose(0.25), yaw, matNames, art.scale ?? 1);
    art.build(b, { anim: sAnim, t: 0.25, yaw, fx: art.fxFor ? art.fxFor(sAnim, 0.25) : {} });
    const fr = render(b, mats, { pitch: 14, ppu: sppu, w: SW, h: SH, ax: SW / 2, ay: SH - 8 });
    const tr = trim(fr, SW / 2, SH - 8, 'splash');
    items.push({ key: 'splash', tr });
  }

  // shelf pack
  const order = items.map((_, i) => i).sort((a, b) => items[b].tr.rect.h - items[a].tr.rect.h);
  const MAXW = 2048;
  let x = 0, y = 0, rowH = 0, W = 0;
  const pos: [number, number][] = new Array(items.length);
  for (const i of order) {
    const r = items[i].tr.rect;
    if (x + r.w + 1 > MAXW) { x = 0; y += rowH + 1; rowH = 0; }
    pos[i] = [x, y];
    x += r.w + 1;
    rowH = Math.max(rowH, r.h);
    W = Math.max(W, x);
  }
  const H = y + rowH;
  const pc = new PNG({ width: W, height: H });
  const pn = new PNG({ width: W, height: H });
  pc.data.fill(0);
  pn.data.fill(0);
  const anims: Record<string, { frames: number; loop: boolean; dirs: number[][][]; pts?: unknown }> = {};
  items.forEach((it, i) => {
    const [px, py] = pos[i];
    const r = it.tr.rect;
    for (let yy = 0; yy < r.h; yy++) for (let xx = 0; xx < r.w; xx++) {
      const si = (yy * r.w + xx) * 4, di = ((py + yy) * W + px + xx) * 4;
      for (let k = 0; k < 4; k++) { pc.data[di + k] = it.tr.color[si + k]; pn.data[di + k] = it.tr.nrm[si + k]; }
    }
    const rect = [px, py, r.w, r.h, r.ox, r.oy];
    if (it.key === 'portrait' || it.key === 'splash') { meta[it.key] = rect; return; }
    const [an, ds, fs_] = it.key.split('|');
    const def = art.anims[an];
    anims[an] ??= { frames: def.loop ? def.frames * FRAME_MULT : (def.frames - 1) * FRAME_MULT + 1, loop: def.loop, dirs: DIRS.map(() => []) };
    anims[an].dirs[Number(ds)][Number(fs_)] = rect;
  });
  for (const an of Object.keys(anims)) anims[an].pts = pts[an];
  meta.anims = anims;
  meta.size = [W, H];
  fs.mkdirSync('public/art/heroes', { recursive: true });
  fs.mkdirSync('src/gen/heroes', { recursive: true });
  fs.writeFileSync(`public/art/heroes/${id}.png`, PNG.sync.write(pc, { colorType: 6 }));
  fs.writeFileSync(`public/art/heroes/${id}_n.png`, PNG.sync.write(pn, { colorType: 6 }));
  fs.writeFileSync(`src/gen/heroes/${id}.json`, JSON.stringify(meta));
  console.log(`${id}: ${items.length} frames, atlas ${W}x${H}, ${Date.now() - t0}ms${clipWarn ? `, ${clipWarn} frames touch the cell edge (${[...clipKeys].join(' ')})` : ''}`);
}

const args = process.argv.slice(2);
if (args.length === 1) bakeHero(args[0]);
else {
  const ids = args.length ? args : Object.keys(HEROES);
  const queue = [...ids];
  let running = 0;
  const next = () => {
    if (!queue.length) {
      if (running === 0) writeIndex();
      return;
    }
    const id = queue.shift()!;
    running++;
    const p = spawn(process.execPath, [...process.execArgv, path.resolve('tools/bake/main.ts'), id], { stdio: 'inherit' });
    p.on('exit', () => {
      running--;
      next();
    });
  };
  for (let i = 0; i < 4; i++) next();
}

function writeIndex() {
  const files = fs.readdirSync('src/gen/heroes').filter((f) => f.endsWith('.json')).sort();
  const lines = files.map((f) => `import ${f.replace('.json', '')} from './heroes/${f}';`);
  lines.push(`export const SPRITES = { ${files.map((f) => f.replace('.json', '')).join(', ')} } as unknown as Record<string, import('../render/spriteTypes').SpriteMeta>;`);
  fs.writeFileSync('src/gen/sprites.ts', '// generated by tools/bake/main.ts\n' + lines.join('\n') + '\n');
}
