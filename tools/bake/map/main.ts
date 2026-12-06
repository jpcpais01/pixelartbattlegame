/**
 * Bakes the Aetherfall Sanctum map (v2):
 *   ground.png + ground_n.png   static island, plaza painted by ground.ts, water cut out
 *   water.png  + water_n.png    canal surface frames (reflections + foam) and flow-streak tiles
 *   props.png  + props_n.png    animated sprites (crystal, banners, flora, falls, islets, clouds, birds)
 *   src/gen/map/map.json        frame rects, anchors and placements
 * PNGs are converted to lossless WebP at the end (tools/webp.py style, pixel-exact).
 * Usage: npx tsx tools/bake/map/main.ts [--preview] [--ground-only] [--no-webp]
 * Env: MAP_OUT (default public/art/map), MAP_JSON (default src/gen/map/map.json), MAP_THREADS.
 */
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { writePng, preview } from './io';
import { Pool } from './pool';
import { shade, type Img } from './shade';
import { PPU, GROUND, HEIGHT, type View } from './render';
import {
  materials, matId, buildScene, ARCH_CRYSTAL, BANNERS, CLUSTERS, UNDER_CRYSTALS, FRONT_SPOUTS, TREES, MEADOW_TREES, BRAZIERS, BRAZIER_H, STONE_RING, RING_STONES, OBELISKS, OBELISK_H,
  SPOUTS, Z_WALL, CANAL, Y_TERRACE, LANTERNS, LANTERN_Y, SIDE_FALLS, CX, ISLET_S, type SceneParams,
} from './scene';
import { paintGround, groundOpts } from './ground';
import { bakeWater } from './water';
import { paintBirds, paintDoves, paintCloud, paintCloudBank, hazeImg } from './paint2d';
import { sideFall, frontFall, cascade, isletFall, paintPuffs, FALL_FRAMES } from './falls';
import { floraSpots } from './flora';
import { hex } from '../color';

const args = new Set(process.argv.slice(2));
const OUT = process.env.MAP_OUT ?? 'public/art/map';
const JSON_OUT = process.env.MAP_JSON ?? 'src/gen/map/map.json';

const GROUND_VIEW: View = { w: 1050, h: 1066, ax: 525, ay: 534 };
const SY = (y: number, z: number) => z * PPU * GROUND - y * PPU * HEIGHT;
const SX = (x: number) => x * PPU;
const HAZE = { col: hex('#b9a6c9'), y0: -1.2, y1: -6.5, max: 0.62 };
const SHADE = { lineT: 0.5, lineObjT: 0.14, haze: HAZE };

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

/** pack frames into one atlas; returns frame table [x, y, w, h, ox, oy] */
function pack(anims: Record<string, Frame[]>, name: string, maxW = 1024) {
  const items: { k: string; f: number; fr: Frame }[] = [];
  for (const k of Object.keys(anims)) anims[k].forEach((fr, f) => items.push({ k, f, fr }));
  const order = items.map((_, i) => i).sort((a, b) => items[b].fr.img.h - items[a].fr.img.h || items[b].fr.img.w - items[a].fr.img.w);
  let x = 0, y = 0, rowH = 0, W = 0;
  const pos: [number, number][] = [];
  for (const i of order) {
    const im = items[i].fr.img;
    if (x + im.w + 1 > maxW) { x = 0; y += rowH + 1; rowH = 0; }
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
  writePng(`${OUT}/${name}.png`, W, H, ac);
  writePng(`${OUT}/${name}_n.png`, W, H, an);
  if (args.has('--preview')) preview(`/tmp/map3/${name}_preview.png`, { w: W, h: H, color: ac, nrm: an }, 2);
  return { frames, size: [W, H] };
}

async function main() {
  const t0 = Date.now();
  const pool = new Pool(Number(process.env.MAP_THREADS ?? 4));
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(JSON_OUT.replace(/\/[^/]+$/, ''), { recursive: true });
  fs.mkdirSync('/tmp/map3', { recursive: true });
  const mats = materials();

  // ---------------- ground (raymarch -> toon shade -> paint the flat tops -> cut the water out)
  const g = await pool.render({ mode: 'ground' }, GROUND_VIEW, { layers: ['ground', 'water'] });
  const shaded = shade(g, mats, SHADE);
  paintGround({ g, img: shaded, paintMat: matId('paint'), waterMat: matId('water'), ax: GROUND_VIEW.ax, ay: GROUND_VIEW.ay });
  const gr = trim(shaded, GROUND_VIEW.ax, GROUND_VIEW.ay);
  writePng(`${OUT}/ground.png`, gr.img.w, gr.img.h, gr.img.color);
  writePng(`${OUT}/ground_n.png`, gr.img.w, gr.img.h, gr.img.nrm);
  if (args.has('--preview')) preview('/tmp/map3/ground_preview.png', gr.img, 2);
  console.log('ground', gr.img.w, 'x', gr.img.h, Date.now() - t0, 'ms');
  // draft games have no bench: a patch of the same ground painted without the pads, laid over them
  groundOpts.pads = false;
  const plain = shade(g, mats, SHADE);
  paintGround({ g, img: plain, paintMat: matId('paint'), waterMat: matId('water'), ax: GROUND_VIEW.ax, ay: GROUND_VIEW.ay });
  groundOpts.pads = true;
  const gp = trim(plain, GROUND_VIEW.ax, GROUND_VIEW.ay);
  let px0 = 1e9, py0 = 1e9, px1 = -1, py1 = -1;
  for (let y = 0; y < gr.img.h; y++) for (let x = 0; x < gr.img.w; x++) {
    const i = (y * gr.img.w + x) * 4;
    if (gr.img.color[i] !== gp.img.color[i] || gr.img.color[i + 1] !== gp.img.color[i + 1] || gr.img.color[i + 2] !== gp.img.color[i + 2] || gr.img.nrm[i] !== gp.img.nrm[i] || gr.img.nrm[i + 1] !== gp.img.nrm[i + 1]) {
      px0 = Math.min(px0, x); py0 = Math.min(py0, y); px1 = Math.max(px1, x); py1 = Math.max(py1, y);
    }
  }
  const pw = px1 - px0 + 1, ph = py1 - py0 + 1;
  const patch: Img = { w: pw, h: ph, color: new Uint8ClampedArray(pw * ph * 4), nrm: new Uint8ClampedArray(pw * ph * 4) };
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const si = ((y + py0) * gp.img.w + x + px0) * 4, di = (y * pw + x) * 4;
    for (let k = 0; k < 4; k++) { patch.color[di + k] = gp.img.color[si + k]; patch.nrm[di + k] = gp.img.nrm[si + k]; }
  }
  console.log('bench patch', pw, 'x', ph);
  if (args.has('--ground-only')) { pool.close(); return; }

  // ---------------- water (reflections of the quay wall, foam, flow tiles)
  const water = await bakeWater(pool, g, GROUND_VIEW, matId('water'), OUT, args.has('--preview'));
  console.log('water', Date.now() - t0, 'ms');

  // ---------------- sprites
  const anims: Record<string, Frame[]> = {};
  anims.archCrystal = [await bakeSprite(pool, { mode: 'archCrystal' }, 'archCrystal')];
  anims.noBench = [{ img: patch, ox: gr.ox + px0, oy: gr.oy + py0 }];
  for (let b = 0; b < BANNERS.length; b++) {
    const fr: Frame[] = [];
    for (let f = 0; f < 8; f++) fr.push(await bakeSprite(pool, { mode: 'banner' + b, t: f / 8 }, 'banner' + b));
    anims['banner' + b] = fr;
  }
  for (let v = 0; v < 4; v++) {
    const fr: Frame[] = [];
    for (let f = 0; f < 6; f++) fr.push(await bakeSprite(pool, { mode: 'tuft' + v, t: f / 6, variant: v }, 'tuft' + v));
    anims['tuft' + v] = fr;
  }
  for (let v = 0; v < 3; v++) {
    const near = await bakeSprite(pool, { mode: 'islet' + v, variant: v, t: 1 }, 'islet' + v);
    const far = await bakeSprite(pool, { mode: 'islet' + v, variant: v, t: 0.6 }, 'islet' + v);
    // islands sit in the sky haze: frame 0 = nearer (below the island), 1 = far (behind it), smaller and paler
    anims['islet' + v] = [{ ...near, img: hazeImg(near.img, hex('#c9b7d6'), 0.25) }, { ...far, img: hazeImg(far.img, hex('#d6c2da'), 0.5) }];
  }
  console.log('sprites', Date.now() - t0, 'ms');

  // ---------------- painted: waterfalls (falls.ts), mist puffs, clouds, birds
  const FR = FALL_FRAMES;
  const fall = (r: { imgs: Img[]; ox: number; oy: number }) => r.imgs.map((im) => ({ img: im, ox: r.ox, oy: r.oy }));
  const spoutY = 0.27, spoutZ = Z_WALL + 0.24;
  const casH = Math.round(SY(CANAL.y, Z_WALL + 0.32) - SY(spoutY, spoutZ)) + 5;
  anims.cascade = fall(cascade(FR, casH));
  anims.sideFallL = fall(sideFall(-1, FR));
  anims.sideFallR = fall(sideFall(1, FR));
  anims.frontFall = fall(frontFall(FR));
  anims.isletFall = fall(isletFall(FR));
  anims.puff = paintPuffs().map((im) => ({ img: im, ox: -Math.floor(im.w / 2), oy: -Math.floor(im.h / 2) }));
  anims.bird = paintBirds().map((im) => ({ img: im, ox: -3, oy: -2 }));
  // feet at the anchor for the ground poses (rows 0-5), body centre for the flight poses
  anims.dove = paintDoves().map((im) => ({ img: im, ox: -Math.floor(im.w / 2), oy: im.h === 9 ? -8 : -6 }));
  anims.cloud = [paintCloud(72, 22, 1), paintCloud(52, 18, 2), paintCloud(96, 28, 3), paintCloud(150, 40, 4)].map((im) => ({ img: im, ox: -Math.round(im.w / 2), oy: -im.h }));
  anims.bank = [paintCloudBank(256, 40, 11, 0), paintCloudBank(256, 30, 12, 1), paintCloudBank(192, 26, 13, 1)].map((im) => ({ img: im, ox: 0, oy: -im.h }));

  const props = pack(anims, 'props');

  // ---------------- placements
  const meta = {
    ground: { w: gr.img.w, h: gr.img.h, ax: -gr.ox, ay: -gr.oy },
    water,
    atlas: props.size,
    frames: props.frames,
    archCrystal: ARCH_CRYSTAL,
    banners: BANNERS.map((b) => ({ x: b.x, z: b.z, top: b.top })),
    clusters: CLUSTERS.map((c) => ({ x: c.x, y: c.y + 1.0 * c.s, z: c.z, s: c.s })),
    under: UNDER_CRYSTALS.map((u) => ({ x: u.x, y: u.y - 0.5 * u.s, z: u.z, s: u.s })),
    obelisks: OBELISKS.map((o) => ({ x: o.x, z: o.z, y: 0.2 + OBELISK_H })),
    lanterns: LANTERNS.map((l) => ({ x: l.x, y: LANTERN_Y, z: l.z })),
    trees: [...TREES.map((t) => ({ x: t.x, y: Y_TERRACE + 2.1 * t.s, z: t.z })), ...MEADOW_TREES.map((t) => ({ x: t.x, y: 2.1 * t.s, z: t.z }))],
    braziers: BRAZIERS.map((b) => ({ x: b.x, z: b.z, y: Y_TERRACE + BRAZIER_H })),
    ring: { x: STONE_RING.x, z: STONE_RING.z, stones: RING_STONES.map((r) => ({ x: r.x, z: r.z, h: r.h })) },
    cascades: SPOUTS.map((sx) => ({ x: sx, y: spoutY, z: spoutZ, land: casH - 4 })),
    fallFrames: FR,
    sideFalls: SIDE_FALLS,
    frontFalls: FRONT_SPOUTS.map((f) => ({ x: f.x, y: f.y - 0.06, z: f.z + 0.2 })),
    canal: { z0: CANAL.z0, z1: CANAL.z1, y: CANAL.y },
    cx: CX,
    islets: ISLET_S,
    flora: floraSpots(),
  };
  fs.writeFileSync(JSON_OUT, JSON.stringify(meta));
  console.log(`atlas ${props.size.join('x')}, ${meta.flora.length} tufts, done ${Date.now() - t0} ms`);
  pool.close();
  if (!args.has('--no-webp')) {
    execFileSync('python3', ['-c', `
import os, sys
from PIL import Image
d = sys.argv[1]
for f in sorted(os.listdir(d)):
    if f.endswith('.png'):
        p = os.path.join(d, f)
        Image.open(p).save(p[:-4] + '.webp', 'WEBP', lossless=True, quality=100, method=6, exact=True)
        os.remove(p)
`, OUT]);
    console.log('webp done');
  }
}
main();
