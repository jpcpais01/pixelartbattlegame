/**
 * Bakes the Aetherfall Sanctum map:
 *   public/art/map/ground.png + ground_n.png   static island (one quad at runtime)
 *   public/art/map/props.png  + props_n.png    animated sprites (crystal, banners, flora, waterfalls, islets, birds)
 *   src/gen/map/map.json                       frame rects, anchors and placements
 * Usage: npx tsx tools/bake/map/main.ts [--preview] [--ground-only]
 */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import { Pool } from './pool';
import { shade, type Img } from './shade';
import { PPU, GROUND, HEIGHT, type View } from './render';
import {
  materials, buildScene, floraSpots, canalEnds, ARCH, ARCH_CRYSTAL, BANNERS, CLUSTERS, UNDER_CRYSTALS, FRONT_SPOUTS, TREES,
  SPOUTS, Z_WALL, CANAL, Y_TERRACE, LANTERNS, LANTERN_Y, SPRINGS, type SceneParams,
} from './scene';
import { paintFall, paintBirds, paintCloud } from './paint2d';
import { hex } from '../color';

const args = new Set(process.argv.slice(2));

export function writePng(path: string, w: number, h: number, data: Uint8ClampedArray) {
  const p = new PNG({ width: w, height: h });
  p.data.set(data);
  fs.writeFileSync(path, PNG.sync.write(p, { colorType: 6 }));
}

/** preview: composite colour over a flat sky colour, scaled up */
export function preview(path: string, img: Img, scale = 2, bg = [150, 160, 200]) {
  const W = img.w * scale, H = img.h * scale;
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const si = (((y / scale) | 0) * img.w + ((x / scale) | 0)) * 4, di = (y * W + x) * 4;
    const a = img.color[si + 3] > 0;
    out[di] = a ? img.color[si] : bg[0]; out[di + 1] = a ? img.color[si + 1] : bg[1]; out[di + 2] = a ? img.color[si + 2] : bg[2]; out[di + 3] = 255;
  }
  writePng(path, W, H, out);
}

const GROUND_VIEW: View = { w: 470, h: 540, ax: 230, ay: 250 };
const SY = (y: number, z: number) => z * PPU * GROUND - y * PPU * HEIGHT;
const SX = (x: number) => x * PPU;
const HAZE = { col: hex('#b9a6c9'), y0: -0.9, y1: -5.0, max: 0.8 };
const SHADE = { lineT: 0.5, lineObjT: 0.14, haze: HAZE };

/** trimmed frame: pixels + offset of its top-left from the anchor's screen point */
interface Frame { img: Img; ox: number; oy: number }

function trim(img: Img, ax: number, ay: number): Frame {
  let x0 = img.w, y0 = img.h, x1 = -1, y1 = -1;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.color[(y * img.w + x) * 4 + 3]) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) { x0 = 0; y0 = 0; x1 = 0; y1 = 0; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const out: Img = { w, h, color: new Uint8ClampedArray(w * h * 4), nrm: new Uint8ClampedArray(w * h * 4) };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const si = ((y + y0) * img.w + x + x0) * 4, di = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) { out.color[di + k] = img.color[si + k]; out.nrm[di + k] = img.nrm[si + k]; }
  }
  return { img: out, ox: x0 - ax, oy: y0 - ay };
}

/** view covering a world box, pixel-aligned with the ground layer (anchor = world origin) */
function boxView(box: number[], pad = 3): View {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const x of [box[0], box[3]]) for (const y of [box[1], box[4]]) for (const z of [box[2], box[5]]) {
    x0 = Math.min(x0, SX(x)); x1 = Math.max(x1, SX(x));
    y0 = Math.min(y0, SY(y, z)); y1 = Math.max(y1, SY(y, z));
  }
  const X0 = Math.floor(x0) - pad, Y0 = Math.floor(y0) - pad;
  return { w: Math.ceil(x1) + pad - X0, h: Math.ceil(y1) + pad - Y0, ax: -X0, ay: -Y0 };
}

async function bakeSprite(pool: Pool, params: SceneParams, name: string): Promise<Frame> {
  const o = buildScene(params).find((q) => q.name === name)!;
  const view = boxView(o.box);
  const g = await pool.render(params, view, { names: [name], layers: ['sprite'] }, 8);
  const img = shade(g, materials(), SHADE);
  return trim(img, view.ax, view.ay);
}

async function main() {
  const t0 = Date.now();
  const pool = new Pool(Number(process.env.MAP_THREADS ?? 3));
  fs.mkdirSync('public/art/map', { recursive: true });
  fs.mkdirSync('src/gen/map', { recursive: true });
  fs.mkdirSync('/tmp/map', { recursive: true });
  const mats = materials();

  // ---------------- ground
  const g = await pool.render({ mode: 'ground' }, GROUND_VIEW, { layers: ['ground'] });
  const img = shade(g, mats, SHADE);
  writePng('public/art/map/ground.png', img.w, img.h, img.color);
  writePng('public/art/map/ground_n.png', img.w, img.h, img.nrm);
  if (args.has('--preview')) preview('/tmp/map/ground_preview.png', img, 2);
  console.log('ground', Date.now() - t0, 'ms');
  if (args.has('--ground-only')) { pool.close(); return; }

  // ---------------- sprites
  const anims: Record<string, Frame[]> = {};
  anims.archCrystal = [await bakeSprite(pool, { mode: 'archCrystal' }, 'archCrystal')];
  for (let b = 0; b < BANNERS.length; b++) {
    const fr: Frame[] = [];
    for (let f = 0; f < 6; f++) fr.push(await bakeSprite(pool, { mode: 'banner' + b, t: f / 6 }, 'banner' + b));
    anims['banner' + b] = fr;
  }
  for (let v = 0; v < 3; v++) {
    const fr: Frame[] = [];
    for (let f = 0; f < 4; f++) fr.push(await bakeSprite(pool, { mode: 'tuft' + v, t: f / 4, variant: v }, 'tuft' + v));
    anims['tuft' + v] = fr;
  }
  for (let v = 0; v < 3; v++) anims['islet' + v] = [await bakeSprite(pool, { mode: 'islet' + v, variant: v }, 'islet' + v)];
  console.log('sprites', Date.now() - t0, 'ms');

  // ---------------- painted: waterfalls + birds
  const FR = 8;
  const fallFrames = (imgs: Img[], ox: number, oy: number) => imgs.map((im) => ({ img: im, ox, oy }));
  // cascades: spout mouth -> canal
  const spoutY = Y_TERRACE - 0.36, spoutZ = Z_WALL + 0.26;
  const casH = Math.round(SY(CANAL.y, Z_WALL + 0.3) - SY(spoutY, spoutZ)) + 4;
  anims.cascade = fallFrames(paintFall({ w: 12, h: casH, frames: FR, period: 12, cx: 5.5, half: (y) => 2.2 + y * 0.09, fade0: 999, fade1: 1000, splash: true, seed: 3, lip: true }), -6, 0);
  // side falls from the canal ends, long ribbons fading into the sky
  anims.sideFall = fallFrames(paintFall({ w: 16, h: 190, frames: FR, period: 16, cx: 7.5, half: (y) => 2.5 + Math.min(4, y * 0.04), fade0: 110, fade1: 188, seed: 5, lip: true }), -8, -1);
  // front falls from the cliff spouts
  anims.frontFall = fallFrames(paintFall({ w: 18, h: 150, frames: FR, period: 14, cx: 8.5, half: (y) => 2.5 + Math.min(5, y * 0.05), fade0: 80, fade1: 148, seed: 7, lip: true }), -9, 0);
  anims.bird = paintBirds().map((im) => ({ img: im, ox: -2, oy: -1 }));
  anims.cloud = [paintCloud(72, 22, 1), paintCloud(52, 18, 2), paintCloud(96, 28, 3), paintCloud(150, 40, 4)].map((im) => ({ img: im, ox: -Math.round(im.w / 2), oy: -im.h }));

  // ---------------- pack atlas
  const keys = Object.keys(anims);
  const items: { k: string; f: number; fr: Frame }[] = [];
  for (const k of keys) anims[k].forEach((fr, f) => items.push({ k, f, fr }));
  const order = items.map((_, i) => i).sort((a, b) => items[b].fr.img.h - items[a].fr.img.h);
  const MAXW = 512;
  let x = 0, y = 0, rowH = 0, W = 0;
  const pos: [number, number][] = [];
  for (const i of order) {
    const im = items[i].fr.img;
    if (x + im.w + 1 > MAXW) { x = 0; y += rowH + 1; rowH = 0; }
    pos[i] = [x, y];
    x += im.w + 1;
    rowH = Math.max(rowH, im.h);
    W = Math.max(W, x);
  }
  const H = y + rowH;
  const ac = new Uint8ClampedArray(W * H * 4), an = new Uint8ClampedArray(W * H * 4);
  const frames: Record<string, number[][]> = {};
  items.forEach((it, i) => {
    const [px, py] = pos[i];
    const im = it.fr.img;
    for (let yy = 0; yy < im.h; yy++) for (let xx = 0; xx < im.w; xx++) {
      const si = (yy * im.w + xx) * 4, di = ((py + yy) * W + px + xx) * 4;
      for (let k = 0; k < 4; k++) { ac[di + k] = im.color[si + k]; an[di + k] = im.nrm[si + k]; }
    }
    (frames[it.k] ??= [])[it.f] = [px, py, im.w, im.h, it.fr.ox, it.fr.oy];
  });
  writePng('public/art/map/props.png', W, H, ac);
  writePng('public/art/map/props_n.png', W, H, an);
  if (args.has('--preview')) preview('/tmp/map/props_preview.png', { w: W, h: H, color: ac, nrm: an }, 2);

  // ---------------- placements
  const [cl, cr] = canalEnds();
  const meta = {
    ground: { w: img.w, h: img.h, ax: GROUND_VIEW.ax, ay: GROUND_VIEW.ay },
    atlas: [W, H],
    frames,
    archCrystal: ARCH_CRYSTAL,
    arch: { x: ARCH.x, z: ARCH.z },
    banners: BANNERS.map((b) => ({ x: b.x, z: b.z, top: b.top })),
    clusters: CLUSTERS.map((c) => ({ x: c.x, y: c.y + 1.0 * c.s, z: c.z, s: c.s })),
    under: UNDER_CRYSTALS.map((u) => ({ x: u.x, y: u.y - 0.5 * u.s, z: u.z, s: u.s })),
    lanterns: LANTERNS.map((l) => ({ x: l.x, y: LANTERN_Y, z: l.z })),
    trees: TREES.map((t) => ({ x: t.x, y: Y_TERRACE + 2.1 * t.s, z: t.z })),
    cascades: SPOUTS.map((sx) => ({ x: sx, y: spoutY, z: spoutZ })),
    sideFalls: SPRINGS.map((sp) => ({ x: sp.rim + sp.s * 0.04, y: -0.36, z: sp.z })),
    frontFalls: FRONT_SPOUTS.map((f) => ({ x: f.x, y: f.y - 0.06, z: f.z + 0.2 })),
    canal: { x0: cl, x1: cr, z0: CANAL.z0, z1: CANAL.z1, y: CANAL.y },
    flora: floraSpots(),
  };
  fs.writeFileSync('src/gen/map/map.json', JSON.stringify(meta));
  console.log(`atlas ${W}x${H}, ${meta.flora.length} tufts, done ${Date.now() - t0} ms`);
  pool.close();
}
main();
