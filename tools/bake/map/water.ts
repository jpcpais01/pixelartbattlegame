/**
 * Canal water. The ground layer has a hole wherever the raymarch hit water;
 * the runtime draws, behind it:
 *   - flow tiles (sparse light streaks, two speeds) that scroll outward from the
 *     centre, so the canal visibly runs toward the island's edges
 *   - the water base: F frames of the surface = a raytraced reflection of the
 *     quay wall/stairs (wobbling row by row), tinted into the water palette,
 *     with a foam line at the wall foot, a dark lip under the near bank and
 *     churning foam where the spouts land
 * Output: water.png (+ _n) with the frames stacked, then the two tiles.
 */
import { type RGB, hex, mix } from '../color';
import { shade, type Img } from './shade';
import { materials, CANAL, SPOUTS, Z_WALL, CX, CANAL_END } from './scene';
import { PPU, GROUND, HEIGHT, type GBuf, type View } from './render';
import { hash2i, vnoise2 } from './lib';
import type { Pool } from './pool';
import { writePng, preview } from './io';

const W = ['#22385e', '#2d4c78', '#3d6a96', '#5a8fb8', '#8cc0dc', '#cdeef7', '#f4feff'].map(hex);
const DEEP = hex('#244a78');
const SKYREF = hex('#9db6d6');

export const WATER_FRAMES = 8;
export const TILE_W = 64;

export async function bakeWater(pool: Pool, g: GBuf, view: View, waterMat: number, out: string, pv: boolean) {
  // bounding rect of the visible water
  let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
  for (let i = 0; i < g.w * g.h; i++) if (g.obj[i] >= 0 && g.mat[i] === waterMat) {
    const x = i % g.w, y = (i / g.w) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const sub: View = { w, h, ax: view.ax - x0, ay: view.ay - y0 };
  const rg = await pool.render({ mode: 'reflect' }, sub, { layers: ['ground'], reflectY: CANAL.y }, 4);
  const refl = shade(rg, materials(), { lineT: 0.5, lineObjT: 0.14 });
  const isW = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && g.mat[(y + y0) * g.w + x + x0] === waterMat && g.obj[(y + y0) * g.w + x + x0] >= 0;

  // spout landing points in water-rect pixels
  const land = SPOUTS.map((sx) => ({ x: Math.round(sx * PPU + sub.ax), y: Math.round((Z_WALL + 0.3) * PPU * GROUND - CANAL.y * PPU * HEIGHT + sub.ay) }));

  const F = WATER_FRAMES;
  const H = h * F + 2 * (h + 1);
  const color = new Uint8ClampedArray(Math.max(w, TILE_W * 2) * H * 4);
  const nrm = new Uint8ClampedArray(color.length);
  const WW = Math.max(w, TILE_W * 2);
  const put = (x: number, y: number, c: RGB, e = 0.06) => {
    const i = (y * WW + x) * 4;
    color[i] = c[0]; color[i + 1] = c[1]; color[i + 2] = c[2]; color[i + 3] = 255;
    nrm[i] = 128; nrm[i + 1] = 235; nrm[i + 2] = e * 255; nrm[i + 3] = 255;
  };
  for (let f = 0; f < F; f++) {
    const ph = (f / F) * Math.PI * 2;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (!isW(x, y)) continue;
      // distance below the far edge (wall foot) and above the near bank
      let up = 0; while (up < 6 && isW(x, y - up - 1)) up++;
      let dn = 0; while (dn < 6 && isW(x, y + dn + 1)) dn++;
      // reflection, wobbling sideways per row (stronger further from the wall)
      const amp = up < 2 ? 0 : 1;
      const wob = Math.round(Math.sin((y >> 1) * 1.7 + ph + Math.sin(x * 0.05 + ph) * 1.0) * amp);
      const rx = Math.max(0, Math.min(w - 1, x + wob));
      const ri = (y * w + rx) * 4;
      const hit = rg.obj[y * w + rx] >= 0;
      const rc: RGB = hit ? [refl.color[ri], refl.color[ri + 1], refl.color[ri + 2]] : SKYREF;
      let c = mix(rc, DEEP, hit ? 0.4 : 0.3);
      c = [c[0] * 0.86, c[1] * 0.95, c[2] * 1.08];
      // ripple rows: every few rows a calmer, lighter line
      const band = Math.sin(y * 2.3 + x * 0.06 - ph * 1) + vnoise2(x * 0.15 + f * 0.4, y * 0.8) * 1.2;
      if (band > 1.6) c = mix(c, W[4], 0.3);
      else if (band < -0.95) c = mix(c, W[1], 0.3);
      // foam where the water meets the wall foot
      if (up === 0) c = hash2i(x * 3 + f * 7, y + 1) > 0.25 ? W[5] : W[4];
      else if (up === 1 && hash2i(x * 5 + f * 3, y + 9) > 0.62) c = W[4];
      // dark lip under the near bank
      if (dn === 0) c = W[0];
      // toward the mouths the canal speeds up: brighter, smoother, with rapids streaking outward
      const ux = Math.abs((x - sub.ax) / PPU - CX);
      const dm = CANAL_END - ux;
      const kz = Math.max(0, Math.min(1, 1 - dm / 1.5));
      if (kz > 0 && up > 0 && dn > 0) {
        c = mix(c, W[3], 0.35 * kz);
        const u = ux * PPU;
        const lane = hash2i(y * 5 + 3, 17);
        if (lane > 0.35 - kz * 0.25) {
          const st = hash2i(y * 9 + 1, 5) * 32;
          const len = 3 + kz * 9 + hash2i(y, 23) * 4;
          // pattern moves outward 4 px a frame (8 frames = one 32 px period)
          if ((((u - 4 * f - st) % 32) + 32) % 32 < len) c = kz > 0.6 && lane > 0.75 ? W[5] : W[4];
        }
        // the last few px before the lip: glassy, then a bright roll where it tips
        if (dm < 0.2) c = mix(c, W[2], 0.5);
        if (dm < 0.07) c = hash2i(y * 3 + f * 7, x + f) > 0.4 ? W[5] : W[4];
      }
      // spout landing: churning foam ellipse with expanding rings
      for (const l of land) {
        const dx = (x - l.x) / 1.0, dy = (y - l.y) / 0.62;
        const d = Math.hypot(dx, dy);
        if (d < 5.5 && hash2i(x * 7 + f * 13, y * 3 + f) > d / 6.5) c = d < 3 ? W[6] : W[5];
        const ring = 6 + ((f / F) * 9);
        if (Math.abs(d - ring) < 0.6 && hash2i(x + f, y * 7) > 0.35) c = mix(c, W[5], 0.6);
      }
      put(x, f * h + y, c, 0.08);
    }
  }
  // flow tiles: two rows of TILE_W*2 (repeated so any offset in [0, TILE_W) can be sampled)
  for (let t = 0; t < 2; t++) {
    const ty = F * h + 1 + t * (h + 1);
    for (let y = 0; y < h; y++) {
      // lanes: short streaks; the fast tile is sparse and bright
      const lane = hash2i(y * 7 + t * 31, 3);
      if (lane < (t ? 0.45 : 0.25)) continue;
      const n = t ? 1 : 2;
      for (let k = 0; k < n; k++) {
        const sx = Math.floor(hash2i(y * 13 + k * 5 + t * 7, 11) * TILE_W);
        const len = t ? 2 + Math.floor(hash2i(y, k + 4) * 3) : 3 + Math.floor(hash2i(y + 9, k) * 7);
        for (let i = 0; i < len; i++) {
          const xx = (sx + i) % TILE_W;
          const c = t ? (i === 0 || i === len - 1 ? W[5] : W[6]) : i === 0 || i === len - 1 ? W[3] : W[4];
          put(xx, ty + y, c, t ? 0.2 : 0.1);
          put(xx + TILE_W, ty + y, c, t ? 0.2 : 0.1);
        }
      }
    }
  }
  writePng(`${out}/water.png`, WW, H, color);
  writePng(`${out}/water_n.png`, WW, H, nrm);
  if (pv) preview('/tmp/map3/water_preview.png', { w: WW, h: H, color, nrm } as Img, 2);
  return {
    // water rect relative to the world origin's screen point (same anchor as the ground)
    x: -sub.ax, y: -sub.ay, w, h, frames: F, tileW: TILE_W, tileY: F * h + 1, size: [WW, H],
    split: Math.round(CX * PPU), // flow splits at the plaza centre (x = CX)
  };
}
