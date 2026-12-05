/**
 * Chrono Fracture: 2D pixel painter (no SDF needed — it is linework).
 *   dial   1f  colossal clock face, already foreshortened for the ground plane
 *              (y squashed by GROUND), luminous linework drawn additively
 *   glyph 12f  the dial's rune numerals (original glyphs from a stroke lattice)
 *   shard  8f  glass shards for the shatter
 * Usage: npx tsx tools/bake/fx/legendaryB/chrono.ts [--preview]
 */
import { pack, preview, blank, put, h2, bayer, type Item, type Img } from './pack';

type RGB = [number, number, number];
const GROUND = 0.766;
const C = {
  faint: [22, 74, 96] as RGB,
  dim: [40, 130, 160] as RGB,
  mid: [90, 214, 240] as RGB,
  hi: [220, 252, 255] as RGB,
  gold: [255, 206, 100] as RGB,
  gold2: [200, 130, 40] as RGB,
};

// ---- rune glyphs: 4 strokes between nodes of a 3x4 lattice, symmetric-ish
const GW = 7, GH = 9;
function glyph(i: number): boolean[] {
  const g = new Array(GW * GH).fill(false);
  const nodes: [number, number][] = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) nodes.push([x * 3, y * 2 + (y === 3 ? 2 : 0) - (y === 3 ? 0 : 0)]);
  const line = (a: [number, number], b: [number, number]) => {
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
    for (let k = 0; k <= n; k++) {
      const x = Math.round(a[0] + ((b[0] - a[0]) * k) / Math.max(1, n)), y = Math.round(a[1] + ((b[1] - a[1]) * k) / Math.max(1, n));
      if (x >= 0 && y >= 0 && x < GW && y < GH) g[y * GW + x] = true;
    }
  };
  // a spine (vertical stem) + 3 strokes; mirrored half the time
  line([3, 0], [3, 8]);
  for (let s = 0; s < 3; s++) {
    const a = nodes[Math.floor(h2(i, s, 3) * nodes.length)], b = nodes[Math.floor(h2(i, s, 9) * nodes.length)];
    line(a, b);
    if (h2(i, s, 21) > 0.55) line([6 - a[0], a[1]], [6 - b[0], b[1]]);
  }
  if (h2(i, 7, 1) > 0.5) { g[0 * GW + 1] = g[0 * GW + 5] = true; }
  return g;
}

function paintGlyph(img: Img, gx: number, gy: number, g: boolean[], col: RGB, shadow?: RGB) {
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    if (!g[y * GW + x]) continue;
    if (shadow) put(img, gx + x + 1, gy + y + 1, shadow, 1);
  }
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (g[y * GW + x]) put(img, gx + x, gy + y, col, 1);
}

// ---- dial
const R = 124;
const W = R * 2 + 8, H = Math.ceil(R * 2 * GROUND) + 8;
const cx = W / 2, cy = H / 2;
const dial = blank(W, H);
const lum = new Float32Array(W * H);
const plotL = (x: number, y: number, v: number) => {
  const xi = Math.round(x), yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= W || yi >= H) return;
  lum[yi * W + xi] = Math.max(lum[yi * W + xi], v);
};
const P = (r: number, a: number): [number, number] => [cx + Math.cos(a) * r, cy + Math.sin(a) * r * GROUND];
const ring = (r: number, v: number, dash = 0) => {
  const n = Math.ceil(r * 8);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    if (dash && Math.floor((a / (Math.PI * 2)) * dash) % 2) continue;
    const [x, y] = P(r, a);
    plotL(x, y, v);
  }
};
const ray = (r1: number, r2: number, a: number, v: number) => {
  const n = Math.ceil(Math.abs(r2 - r1) * 2);
  for (let k = 0; k <= n; k++) { const [x, y] = P(r1 + ((r2 - r1) * k) / n, a); plotL(x, y, v); }
};
// faint dithered glass bands
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const dx = x - cx, dy = (y - cy) / GROUND;
  const r = Math.hypot(dx, dy);
  if (r > R) continue;
  let v = 0;
  if (r > R - 12) v = 0.22;
  else if (r > 0.62 * R && r < 0.7 * R) v = 0.16;
  else if (r < 0.62 * R) v = 0.1 * (1 - r / (0.62 * R)) + 0.04;
  if (v > 0 && bayer(x, y) < v * 1.8) lum[y * W + x] = Math.max(lum[y * W + x], 0.3);
}
ring(R, 1); ring(R - 3, 0.75); ring(R - 13, 0.6);
for (let i = 0; i < 60; i++) {
  const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
  if (i % 5 === 0) ray(R - 4, R - 12, a, 1);
  else ray(R - 4, R - 8, a, 0.6);
}
ring(0.7 * R, 0.8);
// gear teeth ring
{
  const r0 = 0.62 * R, n = Math.ceil(r0 * 8);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const tooth = Math.floor((a / (Math.PI * 2)) * 48) % 2 === 0;
    const [x, y] = P(r0 + (tooth ? 3 : 0), a);
    plotL(x, y, 0.75);
  }
  for (let t = 0; t < 48; t += 2) { const a0 = (t / 48) * Math.PI * 2, a1 = ((t + 1) / 48) * Math.PI * 2; ray(r0, r0 + 3, a0, 0.75); ray(r0, r0 + 3, a1, 0.75); }
}
ring(0.42 * R, 0.55, 24); ring(0.27 * R, 0.7);
for (let i = 0; i < 12; i++) ray(0.27 * R, 0.6 * R, (i / 12) * Math.PI * 2 + Math.PI / 12, 0.35);
// spiral filigree
for (let k = 0; k < 400; k++) {
  const f = k / 400;
  for (let arm = 0; arm < 3; arm++) {
    const a = f * Math.PI * 2.4 + (arm * Math.PI * 2) / 3;
    const r = 0.1 * R + f * 0.3 * R;
    const [x, y] = P(r, a);
    plotL(x, y, 0.45);
  }
}
ring(9, 1); ring(5, 0.8);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const v = lum[y * W + x];
  if (v <= 0) continue;
  const c = v > 0.9 ? C.hi : v > 0.65 ? C.mid : v > 0.4 ? C.dim : C.faint;
  put(dial, x, y, c, 1);
}
// rune numerals (gold) — upright, on the ring between 0.7R and R-13
const glyphs = Array.from({ length: 12 }, (_, i) => glyph(i * 7 + 3));
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
  const [x, y] = P(0.8 * R, a);
  paintGlyph(dial, Math.round(x - GW / 2), Math.round(y - GH / 2), glyphs[i], C.gold, C.gold2);
}
const center = dial;

const items: Item[] = [{ anim: 'dial', frame: 0, img: center, ax: Math.round(cx), ay: Math.round(cy) }];
const prev: Img[] = [center];
// standalone glyphs (with 1px dark outline so they read over anything)
glyphs.forEach((g, i) => {
  const im = blank(GW + 2, GH + 2);
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if (g[y * GW + x]) for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) put(im, x + 1 + ox, y + 1 + oy, [30, 20, 10], 0);
  paintGlyph(im, 1, 1, g, C.gold);
  items.push({ anim: 'glyph', frame: i, img: im, ax: 4, ay: 5 });
});
// glass shards: irregular triangles, bright top edge, dark bottom edge
for (let s = 0; s < 8; s++) {
  const sz = 8 + Math.floor(h2(s, 1, 5) * 9);
  const im = blank(sz + 2, sz + 2);
  const pts: [number, number][] = [0, 1, 2].map((k) => {
    const a = (k / 3) * Math.PI * 2 + h2(s, k, 8) * 1.2;
    const r = sz * (0.32 + h2(s, k, 2) * 0.2);
    return [sz / 2 + 1 + Math.cos(a) * r, sz / 2 + 1 + Math.sin(a) * r * (0.6 + h2(s, 3, 4) * 0.8)];
  });
  const sign = (p: [number, number], a: [number, number], b: [number, number]) => (p[0] - b[0]) * (a[1] - b[1]) - (a[0] - b[0]) * (p[1] - b[1]);
  for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) {
    const p: [number, number] = [x + 0.5, y + 0.5];
    const d1 = sign(p, pts[0], pts[1]), d2 = sign(p, pts[1], pts[2]), d3 = sign(p, pts[2], pts[0]);
    const inside = !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
    if (!inside) continue;
    const v = (x - y) / sz + h2(x, y, s) * 0.2;
    put(im, x, y, v > 0.35 ? [240, 252, 255] : v > -0.1 ? [170, 220, 236] : v > -0.5 ? [110, 170, 200] : [70, 110, 150], 0.3);
  }
  items.push({ anim: 'shard', frame: s, img: im, ax: Math.round(im.w / 2), ay: Math.round(im.h / 2) });
  prev.push(im);
}
pack('chrono', items);
if (process.argv.includes('--preview')) preview('/tmp/legB/chrono-prev.png', [center], 3, 1, [12, 14, 24]);
