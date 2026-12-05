/**
 * Signed-distance-field model builder + orthographic raymarcher that bakes
 * true pixel art: toon-banded hue-shifted ramps, self shadows, AO, rim light,
 * selective outlines and internal contour lines, plus a normal/emissive map
 * the game uses for dynamic lighting.
 */
import { type RGB, darken, mix, hex } from './color';
import { type M, type V3, mul, trans, rot, scaleM, inv, apply, ident } from './mat';

export const enum K {
  Sphere = 0,
  Ellipsoid = 1,
  RoundCone = 2,
  RoundBox = 3,
  Cylinder = 4,
  Torus = 5,
}

export interface Material {
  ramp: RGB[]; // 5 steps dark..light
  metal?: number; // specular strength 0..1
  emissive?: number; // 0..1, glows (ignores lighting, feeds bloom)
  /** returns a ramp offset (-1.5..1.5) from local + world position: texture detail */
  pattern?: (lx: number, ly: number, lz: number, wx: number, wy: number, wz: number) => number;
  outline?: RGB;
  /** lighting response: 0 = flat (cloth), 1 = full */
  sheen?: number;
  /** flat colour regardless of light (eyes etc) */
  flat?: number; // ramp index
}

export interface Prim {
  kind: K;
  p: Float64Array; // params
  inv: M; // world -> local (includes inverse scale)
  minS: number;
  group: number;
  k: number;
  sub: boolean;
  mat: number;
  cx: number;
  cy: number;
  cz: number;
  r: number;
}

export interface PrimOpts {
  rot?: V3;
  scale?: V3;
  group?: string;
  k?: number;
  sub?: boolean;
}

export type Pose = Record<string, V3 | undefined> & { _root?: V3; _rootRot?: V3 };

export interface Joint {
  parent: string | null;
  offset: V3;
}
export type Rig = Record<string, Joint>;

/** Builds the primitive list for one frame from a rig + pose. */
export class Builder {
  prims: Prim[] = [];
  world: Record<string, M> = {};
  groups = new Map<string, number>();
  matIndex: Map<string, number>;

  constructor(public rig: Rig, pose: Pose, yaw: number, matNames: string[], public scale = 1) {
    this.matIndex = new Map(matNames.map((n, i) => [n, i]));
    const rootT = pose._root ?? [0, 0, 0];
    const rootR = pose._rootRot ?? [0, 0, 0];
    const base = mul(rot(0, yaw, 0), mul(scaleM(scale, scale, scale), mul(trans(rootT[0], rootT[1], rootT[2]), rot(rootR[0], rootR[1], rootR[2]))));
    this.world['world'] = mul(rot(0, yaw, 0), scaleM(scale, scale, scale));
    this.world['ground'] = this.world['world'];
    // joints must be listed parent-first
    for (const [name, j] of Object.entries(rig)) {
      const parentM = j.parent ? this.world[j.parent] : base;
      if (!parentM) throw new Error(`joint ${name}: parent ${j.parent} missing`);
      const r = pose[name] ?? [0, 0, 0];
      this.world[name] = mul(parentM, mul(trans(j.offset[0], j.offset[1], j.offset[2]), rot(r[0], r[1], r[2])));
    }
  }

  /** world position of a point in joint space */
  pt(joint: string, p: V3 = [0, 0, 0]): V3 {
    return apply(this.world[joint], p);
  }

  private add(kind: K, joint: string, pos: V3, params: number[], extent: number, mat: string, o: PrimOpts = {}) {
    const jm = this.world[joint];
    if (!jm) throw new Error('no joint ' + joint);
    const mi = this.matIndex.get(mat);
    if (mi === undefined) throw new Error('no material ' + mat);
    const s = o.scale ?? [1, 1, 1];
    const r = o.rot ?? [0, 0, 0];
    const local = mul(trans(pos[0], pos[1], pos[2]), mul(rot(r[0], r[1], r[2]), scaleM(s[0], s[1], s[2])));
    const w = mul(jm, local);
    const c = apply(w, [0, 0, 0]);
    // world scale of the joint chain (uniform assumed for the joint part)
    const js = Math.hypot(w[0], w[4], w[8]);
    const maxS = Math.max(s[0], s[1], s[2]);
    const jointS = js / s[0];
    const minS = Math.min(s[0], s[1], s[2]) * jointS;
    const gname = o.group ?? `_${this.prims.length}`;
    let g = this.groups.get(gname);
    if (g === undefined) {
      g = this.groups.size;
      this.groups.set(gname, g);
    }
    const k = (o.k ?? 0) * jointS;
    this.prims.push({
      kind,
      p: new Float64Array(params.map((v) => v)),
      inv: inv(w),
      minS,
      group: g,
      k,
      sub: !!o.sub,
      mat: mi,
      cx: c[0],
      cy: c[1],
      cz: c[2],
      r: extent * maxS * jointS + k + 0.01,
    });
  }

  sphere(joint: string, pos: V3, r: number, mat: string, o?: PrimOpts) {
    this.add(K.Sphere, joint, pos, [r], r, mat, o);
  }
  ellip(joint: string, pos: V3, rr: V3, mat: string, o?: PrimOpts) {
    this.add(K.Ellipsoid, joint, pos, rr, Math.max(...rr), mat, o);
  }
  /** round cone between a and b (joint space), radii ra and rb */
  cone(joint: string, a: V3, b: V3, ra: number, rb: number, mat: string, o?: PrimOpts) {
    // stored relative to a; local frame = joint frame translated to a
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const len = Math.hypot(bx, by, bz);
    this.add(K.RoundCone, joint, a, [bx, by, bz, ra, rb], len + Math.max(ra, rb), mat, o);
  }
  box(joint: string, pos: V3, half: V3, round: number, mat: string, o?: PrimOpts) {
    this.add(K.RoundBox, joint, pos, [half[0], half[1], half[2], round], Math.hypot(...half), mat, o);
  }
  /** vertical (local y) cylinder, half height h */
  cyl(joint: string, pos: V3, r: number, h: number, round: number, mat: string, o?: PrimOpts) {
    this.add(K.Cylinder, joint, pos, [r, h, round], Math.hypot(r, h), mat, o);
  }
  /** torus in the local xz plane */
  torus(joint: string, pos: V3, R: number, r: number, mat: string, o?: PrimOpts) {
    this.add(K.Torus, joint, pos, [R, r], R + r, mat, o);
  }
}

// ---------------------------------------------------------------- distance

const smin = (a: number, b: number, k: number) => {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

let hitPrim = -1;

function primDist(pr: Prim, x: number, y: number, z: number): number {
  const m = pr.inv;
  const lx = m[0] * x + m[1] * y + m[2] * z + m[3];
  const ly = m[4] * x + m[5] * y + m[6] * z + m[7];
  const lz = m[8] * x + m[9] * y + m[10] * z + m[11];
  const p = pr.p;
  let d: number;
  switch (pr.kind) {
    case K.Sphere:
      d = Math.sqrt(lx * lx + ly * ly + lz * lz) - p[0];
      break;
    case K.Ellipsoid: {
      const ax = lx / p[0], ay = ly / p[1], az = lz / p[2];
      const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
      const bx = lx / (p[0] * p[0]), by = ly / (p[1] * p[1]), bz = lz / (p[2] * p[2]);
      const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
      d = k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(p[0], p[1], p[2]);
      break;
    }
    case K.RoundCone: {
      // iq sdRoundCone(p, a=0, b, r1, r2)
      const bx = p[0], by = p[1], bz = p[2], r1 = p[3], r2 = p[4];
      const l2 = bx * bx + by * by + bz * bz;
      const rr = r1 - r2;
      const a2 = l2 - rr * rr;
      const il2 = 1 / l2;
      const y2 = lx * bx + ly * by + lz * bz; // dot(pa, ba)
      const zz = y2 - l2;
      const xx = lx * l2 - bx * y2, xy = ly * l2 - by * y2, xz = lz * l2 - bz * y2;
      const x2 = xx * xx + xy * xy + xz * xz;
      const yq = y2 * y2 * l2;
      const zq = zz * zz * l2;
      const kk = Math.sign(rr) * rr * rr * x2;
      if (Math.sign(zz) * a2 * zq > kk) {
        const qx = lx - bx, qy = ly - by, qz = lz - bz;
        d = Math.sqrt(qx * qx + qy * qy + qz * qz) - r2;
      } else if (Math.sign(y2) * a2 * yq < kk) {
        d = Math.sqrt(lx * lx + ly * ly + lz * lz) - r1;
      } else {
        d = (Math.sqrt(x2 * a2 * il2) + y2 * rr) * il2 - r1;
      }
      break;
    }
    case K.RoundBox: {
      const qx = Math.abs(lx) - p[0] + p[3], qy = Math.abs(ly) - p[1] + p[3], qz = Math.abs(lz) - p[2] + p[3];
      const mx = qx > 0 ? qx : 0, my = qy > 0 ? qy : 0, mz = qz > 0 ? qz : 0;
      d = Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - p[3];
      break;
    }
    case K.Cylinder: {
      const dx = Math.sqrt(lx * lx + lz * lz) - p[0] + p[2];
      const dy = Math.abs(ly) - p[1] + p[2];
      const mx = dx > 0 ? dx : 0, my = dy > 0 ? dy : 0;
      d = Math.min(Math.max(dx, dy), 0) + Math.sqrt(mx * mx + my * my) - p[2];
      break;
    }
    case K.Torus: {
      const q = Math.sqrt(lx * lx + lz * lz) - p[0];
      d = Math.sqrt(q * q + ly * ly) - p[1];
      break;
    }
    default:
      d = 1e9;
  }
  return d * pr.minS;
}

/** Scene distance over a candidate list. Sets hitPrim to the prim giving the surface. */
function sceneDist(prims: Prim[], cand: Int32Array, nc: number, nGroups: number, gd: Float64Array, gp: Int32Array, x: number, y: number, z: number): number {
  for (let g = 0; g < nGroups; g++) {
    gd[g] = 1e9;
    gp[g] = -1;
  }
  for (let i = 0; i < nc; i++) {
    const pi = cand[i];
    const pr = prims[pi];
    const d = primDist(pr, x, y, z);
    const g = pr.group;
    if (pr.sub) {
      const k = pr.k;
      const cur = gd[g];
      if (k > 0) {
        const h = Math.max(k - Math.abs(-d - cur), 0) / k;
        gd[g] = Math.max(cur, -d) + h * h * k * 0.25;
      } else gd[g] = Math.max(cur, -d);
    } else {
      const cur = gd[g];
      if (d < cur) gp[g] = pi;
      gd[g] = smin(cur, d, pr.k);
    }
  }
  let best = 1e9;
  hitPrim = -1;
  for (let g = 0; g < nGroups; g++) {
    if (gd[g] < best) {
      best = gd[g];
      hitPrim = gp[g];
    }
  }
  return best;
}

// ---------------------------------------------------------------- render

export interface Camera {
  pitch: number; // degrees from horizontal
  ppu: number; // pixels per world unit
  w: number;
  h: number;
  ax: number; // anchor pixel of world origin
  ay: number;
}

export interface Light {
  dir: V3; // direction TO the light (normalised)
  ambient: number;
  shadows: boolean;
}

export const DEFAULT_LIGHT: Light = { dir: norm([-0.55, 0.85, 0.45]), ambient: 0.24, shadows: true };

export function norm(v: V3): V3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
}

export interface Frame {
  w: number;
  h: number;
  color: Uint8ClampedArray; // RGBA
  nrm: Uint8ClampedArray; // R,G = view normal xy, B = emissive, A = mask
}

export interface RenderOpts {
  outline?: boolean;
  innerLines?: boolean;
  rim?: boolean;
  outlineColor?: RGB;
  /** extra global ramp offset (e.g. hit flash) */
  bias?: number;
}

const OUTLINE_BASE = hex('#0e0a17');

export function render(b: Builder, mats: Material[], cam: Camera, light: Light = DEFAULT_LIGHT, ro: RenderOpts = {}): Frame {
  const { w, h } = cam;
  const prims = b.prims.slice();
  // subtractions last so they carve finished unions
  const order = prims.map((_, i) => i).sort((a, c) => Number(prims[a].sub) - Number(prims[c].sub));
  const sorted = order.map((i) => prims[i]);
  const nG = b.groups.size;
  const gd = new Float64Array(nG);
  const gp = new Int32Array(nG);
  const all = new Int32Array(sorted.length).map((_, i) => i);
  const cand = new Int32Array(sorted.length);

  const ph = (cam.pitch * Math.PI) / 180;
  const dx = 0, dy = -Math.sin(ph), dz = -Math.cos(ph);
  const ux = 0, uy = Math.cos(ph), uz = -Math.sin(ph);
  const bx = 0, by = Math.sin(ph), bz = Math.cos(ph); // toward camera
  const FAR = 6;

  const N = w * h;
  const hit = new Uint8Array(N);
  const depth = new Float32Array(N).fill(1e9);
  const vidx = new Float32Array(N); // ramp index (float)
  const matId = new Int16Array(N).fill(-1);
  const grp = new Int16Array(N).fill(-1);
  const nvx = new Float32Array(N), nvy = new Float32Array(N), nvz = new Float32Array(N);
  const emis = new Float32Array(N);

  const L = light.dir;
  // half vector for specular (view = toward camera)
  const hvx = L[0] + bx, hvy = L[1] + by, hvz = L[2] + bz;
  const hl = Math.hypot(hvx, hvy, hvz);
  const Hx = hvx / hl, Hy = hvy / hl, Hz = hvz / hl;

  const shadowCand = new Int32Array(sorted.length);

  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const u = (px + 0.5 - cam.ax) / cam.ppu;
      const v = (cam.ay - (py + 0.5)) / cam.ppu;
      const ox = u * 1 + v * ux - dx * FAR;
      const oy = v * uy - dy * FAR;
      const oz = v * uz - dz * FAR;
      // candidates by bounding sphere
      let nc = 0;
      let tmin = 1e9, tmax = -1e9;
      for (let i = 0; i < sorted.length; i++) {
        const pr = sorted[i];
        const cx = ox - pr.cx, cy = oy - pr.cy, cz = oz - pr.cz;
        const bb = cx * dx + cy * dy + cz * dz;
        const cc = cx * cx + cy * cy + cz * cz - pr.r * pr.r;
        const disc = bb * bb - cc;
        if (disc < 0) continue;
        const sq = Math.sqrt(disc);
        const t0 = -bb - sq, t1 = -bb + sq;
        if (t1 < 0) continue;
        cand[nc++] = i;
        if (t0 < tmin) tmin = t0;
        if (t1 > tmax) tmax = t1;
      }
      if (nc === 0) continue;
      // need at least one non-sub candidate
      let anyU = false;
      for (let i = 0; i < nc; i++) if (!sorted[cand[i]].sub) anyU = true;
      if (!anyU) continue;
      let t = Math.max(0, tmin);
      let found = false;
      let x = 0, y = 0, z = 0;
      for (let s = 0; s < 96 && t < tmax; s++) {
        x = ox + dx * t;
        y = oy + dy * t;
        z = oz + dz * t;
        const d = sceneDist(sorted, cand, nc, nG, gd, gp, x, y, z);
        if (d < 0.0025) {
          found = true;
          break;
        }
        t += Math.max(d * 0.8, 0.0015);
      }
      if (!found || hitPrim < 0) continue;
      const hp = hitPrim;
      const i = py * w + px;
      hit[i] = 1;
      depth[i] = t;
      const pr = sorted[hp];
      matId[i] = pr.mat;
      grp[i] = pr.group;
      // normal (tetrahedron) using full candidate list for the pixel
      const e = 0.006;
      const d1 = sceneDist(sorted, cand, nc, nG, gd, gp, x + e, y - e, z - e);
      const d2 = sceneDist(sorted, cand, nc, nG, gd, gp, x - e, y - e, z + e);
      const d3 = sceneDist(sorted, cand, nc, nG, gd, gp, x - e, y + e, z - e);
      const d4 = sceneDist(sorted, cand, nc, nG, gd, gp, x + e, y + e, z + e);
      let nx = d1 - d2 - d3 + d4, ny = -d1 - d2 + d3 + d4, nz = -d1 + d2 - d3 + d4;
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl; ny /= nl; nz /= nl;
      const mat = mats[pr.mat];

      // AO (all prims, few samples)
      let occ = 0;
      let wgt = 1;
      for (let k = 1; k <= 4; k++) {
        const hh = 0.035 * k;
        const dd = sceneDist(sorted, all, all.length, nG, gd, gp, x + nx * hh, y + ny * hh, z + nz * hh);
        occ += (hh - dd) * wgt;
        wgt *= 0.6;
      }
      const ao = Math.max(0, Math.min(1, 1 - occ * 2.6));

      // shadow
      let sh = 1;
      const ndl = nx * L[0] + ny * L[1] + nz * L[2];
      if (light.shadows && ndl > 0) {
        const sx = x + nx * 0.02, sy = y + ny * 0.02, sz = z + nz * 0.02;
        let ns = 0;
        for (let q = 0; q < sorted.length; q++) {
          const p2 = sorted[q];
          if (p2.sub) continue;
          const cx = sx - p2.cx, cy = sy - p2.cy, cz = sz - p2.cz;
          const bb = cx * L[0] + cy * L[1] + cz * L[2];
          const cc = cx * cx + cy * cy + cz * cz - p2.r * p2.r;
          if (bb > 0 && cc > 0) continue;
          if (bb * bb - cc < 0) continue;
          shadowCand[ns++] = q;
        }
        if (ns > 0) {
          let st = 0.02;
          for (let s = 0; s < 28 && st < 2.5; s++) {
            const dd = sceneDist(sorted, shadowCand, ns, nG, gd, gp, sx + L[0] * st, sy + L[1] * st, sz + L[2] * st);
            if (dd < 0.002) {
              sh = 0;
              break;
            }
            sh = Math.min(sh, (10 * dd) / st);
            st += Math.max(dd, 0.01);
          }
          sh = Math.max(0, Math.min(1, sh));
        }
      }

      const sheen = mat.sheen ?? 1;
      const diff = Math.max(0, ndl) * sh;
      let val = light.ambient * (0.55 + 0.45 * ao) + (1 - light.ambient) * diff * (0.75 + 0.25 * ao);
      val = 0.5 + (val - 0.5) * sheen;
      // specular
      if (mat.metal) {
        const ndh = Math.max(0, nx * Hx + ny * Hy + nz * Hz);
        val += mat.metal * Math.pow(ndh, 24) * sh * 1.2;
      }
      // sky fill from above (soft)
      val += Math.max(0, ny) * 0.06;
      let idx = val < 0.2 ? 0 : val < 0.42 ? 1 : val < 0.68 ? 2 : val < 0.92 ? 3 : 4;
      let fidx: number = idx;
      if (mat.pattern) {
        const m2 = pr.inv;
        const lx = m2[0] * x + m2[1] * y + m2[2] * z + m2[3];
        const ly = m2[4] * x + m2[5] * y + m2[6] * z + m2[7];
        const lz = m2[8] * x + m2[9] * y + m2[10] * z + m2[11];
        fidx += mat.pattern(lx, ly, lz, x, y, z);
      }
      if (mat.flat !== undefined) fidx = mat.flat;
      vidx[i] = fidx + (ro.bias ?? 0);
      // view-space normal
      nvx[i] = nx; // right = +x
      nvy[i] = nx * ux + ny * uy + nz * uz;
      nvz[i] = nx * bx + ny * by + nz * bz;
      emis[i] = mat.emissive ?? 0;
    }
  }

  // ---------------- post: contour lines, rim, outline
  const color = new Uint8ClampedArray(N * 4);
  const nrm = new Uint8ClampedArray(N * 4);
  const finalIdx = new Float32Array(vidx);
  if (ro.innerLines !== false) {
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const i = py * w + px;
        if (!hit[i]) continue;
        let line = false;
        const nb = [i - 1, i + 1, i - w, i + w];
        const ok = [px > 0, px < w - 1, py > 0, py < h - 1];
        for (let k = 0; k < 4; k++) {
          if (!ok[k]) continue;
          const j = nb[k];
          if (!hit[j]) continue;
          const dd = depth[i] - depth[j]; // >0: I'm farther than neighbour
          if (dd > 0.16) line = true;
          else if (dd > 0.05 && grp[i] !== grp[j]) line = true;
        }
        if (line) finalIdx[i] = Math.min(vidx[i] - 1.6, 0.2) < -0.5 ? -1 : Math.min(vidx[i] - 1.6, 0.2);
      }
    }
  }
  for (let i = 0; i < N; i++) {
    if (!hit[i]) continue;
    const px = i % w, py = (i / w) | 0;
    const mat = mats[matId[i]];
    let fi = finalIdx[i];
    // rim from sky: top silhouette edge facing up
    if (ro.rim !== false && py > 0 && !hit[i - w] && nvy[i] > 0.15 && mat.flat === undefined) fi = Math.max(fi, Math.min(4, Math.round(vidx[i]) + 1));
    let c: RGB;
    if (fi < 0) c = mat.outline ?? mix(darken(mat.ramp[0], 0.8), OUTLINE_BASE, 0.4);
    else c = mat.ramp[Math.max(0, Math.min(4, Math.round(fi)))];
    color[i * 4] = c[0];
    color[i * 4 + 1] = c[1];
    color[i * 4 + 2] = c[2];
    color[i * 4 + 3] = 255;
    nrm[i * 4] = (nvx[i] * 0.5 + 0.5) * 255;
    nrm[i * 4 + 1] = (nvy[i] * 0.5 + 0.5) * 255;
    nrm[i * 4 + 2] = emis[i] * 255;
    nrm[i * 4 + 3] = 255;
    void px;
  }
  if (ro.outline !== false) {
    const out = new Uint8ClampedArray(color);
    const onrm = new Uint8ClampedArray(nrm);
    for (let py = 0; py < h; py++) {
      for (let px = 0; px < w; px++) {
        const i = py * w + px;
        if (hit[i]) continue;
        let best = -1;
        let bestD = 1e9;
        const nb: [number, boolean][] = [
          [i - 1, px > 0],
          [i + 1, px < w - 1],
          [i - w, py > 0],
          [i + w, py < h - 1],
        ];
        for (const [j, ok] of nb) {
          if (!ok || !hit[j]) continue;
          if (depth[j] < bestD) {
            bestD = depth[j];
            best = j;
          }
        }
        if (best < 0) continue;
        const mat = mats[matId[best]];
        let c: RGB = ro.outlineColor ?? mat.outline ?? mix(darken(mat.ramp[0], 0.7), OUTLINE_BASE, 0.55);
        if (mat.emissive && mat.emissive > 0.5) c = mat.ramp[1];
        out[i * 4] = c[0];
        out[i * 4 + 1] = c[1];
        out[i * 4 + 2] = c[2];
        out[i * 4 + 3] = 255;
        onrm[i * 4] = nrm[best * 4];
        onrm[i * 4 + 1] = nrm[best * 4 + 1];
        onrm[i * 4 + 2] = mat.emissive && mat.emissive > 0.5 ? nrm[best * 4 + 2] * 0.6 : 0;
        onrm[i * 4 + 3] = 255;
      }
    }
    return { w, h, color: out, nrm: onrm };
  }
  return { w, h, color, nrm };
}

export { ident };
