/**
 * G-buffer -> pixel art. Same rules as the hero baker (tools/bake/sdf.ts):
 * 5-step hue-shifted toon ramps, sky rim on top silhouettes, contour lines on
 * depth breaks and dark outlines around silhouettes; plus terrain extras
 * (band dithering, height haze) and the normal/emissive map the engine lights.
 */
import { type RGB, darken, mix, hex } from '../color';
import { type GBuf, UPY, UPZ, LIGHT } from './render';

export interface Mat {
  ramp: RGB[];
  /** ramp offset from world position/normal: texture detail */
  pattern?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number;
  emissive?: number;
  /** fixed ramp index regardless of light */
  flat?: number;
  /** lighting response 0 (flat) .. 1 (full) */
  sheen?: number;
  /** constant ramp offset */
  bias?: number;
  outline?: RGB;
  noLines?: boolean;
  noRim?: boolean;
  /** 0..1 how much height haze applies */
  haze?: number;
  /** ordered dither strength at band edges */
  dither?: number;
}

export interface ShadeOpts {
  /** depth break (ray units) that draws a contour on any surface */
  lineT?: number;
  /** depth break that draws a contour between different objects */
  lineObjT?: number;
  outline?: boolean;
  /** outline colour override */
  outlineCol?: RGB;
  haze?: { col: RGB; y0: number; y1: number; max: number };
  /** per pixel hook to tweak the final colour (x, y world) */
  post?: (i: number, c: RGB, g: GBuf) => RGB;
}

export interface Img {
  w: number;
  h: number;
  color: Uint8ClampedArray;
  nrm: Uint8ClampedArray;
  /** 1 where a contour line was drawn (painters keep these) */
  line?: Uint8Array;
}

const OUTLINE_BASE = hex('#120c1c');
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
export const bayer = (x: number, y: number) => (BAYER[(x & 3) + (y & 3) * 4] + 0.5) / 16;

export function shade(g: GBuf, mats: Mat[], so: ShadeOpts = {}): Img {
  const { w, h } = g;
  const N = w * h;
  const amb = LIGHT.ambient;
  const vidx = new Float32Array(N);
  const hit = (i: number) => g.obj[i] >= 0;
  for (let i = 0; i < N; i++) {
    if (!hit(i)) continue;
    const m = mats[g.mat[i]];
    const ao = g.ao[i], ndl = g.ndl[i], sh = g.sh[i];
    let val = amb * (0.55 + 0.45 * ao) + (1 - amb) * Math.max(0, ndl) * sh * (0.75 + 0.25 * ao);
    const sheen = m.sheen ?? 1;
    val = 0.5 + (val - 0.5) * sheen;
    val += Math.max(0, g.ny[i]) * 0.06;
    if (m.dither) val += (bayer(i % w, (i / w) | 0) - 0.5) * m.dither * 0.12;
    let idx = val < 0.2 ? 0 : val < 0.42 ? 1 : val < 0.68 ? 2 : val < 0.92 ? 3 : 4;
    let f: number = idx + (m.bias ?? 0);
    if (m.pattern) f += m.pattern(g.px[i], g.py[i], g.pz[i], g.nx[i], g.ny[i], g.nz[i]);
    if (m.flat !== undefined) f = m.flat;
    vidx[i] = f;
    void idx;
  }
  const fidx = new Float32Array(vidx);
  const lineM = new Uint8Array(N);
  const lineT = so.lineT ?? 0.16, lineObjT = so.lineObjT ?? 0.05;
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    const i = py * w + px;
    if (!hit(i)) continue;
    const m = mats[g.mat[i]];
    if (m.noLines) continue;
    let line = false;
    const nb = [i - 1, i + 1, i - w, i + w];
    const ok = [px > 0, px < w - 1, py > 0, py < h - 1];
    for (let k = 0; k < 4; k++) {
      if (!ok[k]) continue;
      const j = nb[k];
      if (!hit(j)) continue;
      const dd = g.t[i] - g.t[j];
      if (dd > lineT) line = true;
      else if (dd > lineObjT && g.obj[i] !== g.obj[j]) line = true;
    }
    if (line) {
      lineM[i] = 1;
      const v = Math.min(vidx[i] - 1.6, 0.2);
      fidx[i] = v < -0.5 ? -1 : v;
    }
  }
  const color = new Uint8ClampedArray(N * 4);
  const nrm = new Uint8ClampedArray(N * 4);
  for (let i = 0; i < N; i++) {
    if (!hit(i)) continue;
    const px = i % w, py = (i / w) | 0;
    const m = mats[g.mat[i]];
    let fi = fidx[i];
    if (!m.noRim && py > 0 && !hit(i - w) && g.ny[i] * UPY + g.nz[i] * UPZ > 0.15 && m.flat === undefined) fi = Math.max(fi, Math.min(4, Math.round(vidx[i]) + 1));
    let c: RGB = fi < 0 ? (m.outline ?? mix(darken(m.ramp[0], 0.8), OUTLINE_BASE, 0.4)) : m.ramp[Math.max(0, Math.min(4, Math.round(fi)))];
    if (so.haze && m.haze !== 0) {
      const H = so.haze;
      let a = Math.max(0, Math.min(1, (H.y0 - g.py[i]) / (H.y0 - H.y1))) * H.max * (m.haze ?? 1);
      a = Math.floor(a * 5 + bayer(px, py) * 0.95) / 5;
      if (a > 0) c = mix(c, H.col, Math.min(1, a));
    }
    if (so.post) c = so.post(i, c, g);
    color[i * 4] = c[0]; color[i * 4 + 1] = c[1]; color[i * 4 + 2] = c[2]; color[i * 4 + 3] = 255;
    const nvx = g.nx[i], nvy = g.ny[i] * UPY + g.nz[i] * UPZ;
    nrm[i * 4] = (nvx * 0.5 + 0.5) * 255;
    nrm[i * 4 + 1] = (nvy * 0.5 + 0.5) * 255;
    nrm[i * 4 + 2] = (m.emissive ?? 0) * 255;
    nrm[i * 4 + 3] = 255;
  }
  if (so.outline !== false) {
    const oc = new Uint8ClampedArray(color), on = new Uint8ClampedArray(nrm);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const i = py * w + px;
      if (hit(i)) continue;
      let best = -1, bd = 1e9;
      const nb: [number, boolean][] = [[i - 1, px > 0], [i + 1, px < w - 1], [i - w, py > 0], [i + w, py < h - 1]];
      for (const [j, ok] of nb) if (ok && hit(j) && g.t[j] < bd) { bd = g.t[j]; best = j; }
      if (best < 0) continue;
      const m = mats[g.mat[best]];
      let c: RGB = so.outlineCol ?? m.outline ?? mix(darken(m.ramp[0], 0.7), OUTLINE_BASE, 0.55);
      if (m.emissive && m.emissive > 0.5) c = m.ramp[1];
      oc[i * 4] = c[0]; oc[i * 4 + 1] = c[1]; oc[i * 4 + 2] = c[2]; oc[i * 4 + 3] = 255;
      on[i * 4] = nrm[best * 4]; on[i * 4 + 1] = nrm[best * 4 + 1];
      on[i * 4 + 2] = m.emissive && m.emissive > 0.5 ? nrm[best * 4 + 2] * 0.6 : 0;
      on[i * 4 + 3] = 255;
    }
    return { w, h, color: oc, nrm: on, line: lineM };
  }
  return { w, h, color, nrm, line: lineM };
}
