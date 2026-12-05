/**
 * Map baker maths: hashing, value noise, voronoi, and scalar SDF primitives.
 * Everything takes plain numbers (no vector allocations) so the raymarcher
 * stays fast in the inner loop.
 */

// ---------------------------------------------------------------- hashing / noise

const PERM = new Uint8Array(512);
{
  let s = 1337;
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
}

export function hash3i(ix: number, iy: number, iz: number): number {
  return PERM[(PERM[(PERM[ix & 255] + iy) & 511] + iz) & 511] / 255;
}
export function hash2i(ix: number, iz: number): number {
  return PERM[(PERM[ix & 255] + iz) & 511] / 255;
}
/** continuous hash of a float pair (for per-cell ids) */
export function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const fade = (t: number) => t * t * (3 - 2 * t);

export function vnoise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = fade(x - ix), fy = fade(y - iy), fz = fade(z - iz);
  const a = hash3i(ix, iy, iz), b = hash3i(ix + 1, iy, iz), c = hash3i(ix, iy + 1, iz), d = hash3i(ix + 1, iy + 1, iz);
  const e = hash3i(ix, iy, iz + 1), f = hash3i(ix + 1, iy, iz + 1), g = hash3i(ix, iy + 1, iz + 1), h = hash3i(ix + 1, iy + 1, iz + 1);
  const x1 = a + (b - a) * fx, x2 = c + (d - c) * fx, x3 = e + (f - e) * fx, x4 = g + (h - g) * fx;
  const y1 = x1 + (x2 - x1) * fy, y2 = x3 + (x4 - x3) * fy;
  return y1 + (y2 - y1) * fz;
}

export function vnoise2(x: number, z: number): number {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = fade(x - ix), fz = fade(z - iz);
  const a = hash2i(ix, iz), b = hash2i(ix + 1, iz), c = hash2i(ix, iz + 1), d = hash2i(ix + 1, iz + 1);
  const x1 = a + (b - a) * fx, x2 = c + (d - c) * fx;
  return x1 + (x2 - x1) * fz;
}

export function fbm3(x: number, y: number, z: number, oct = 3): number {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise3(x, y, z);
    n += a;
    x = x * 2.03 + 17.1; y = y * 2.03 + 3.3; z = z * 2.03 + 9.7;
    a *= 0.5;
  }
  return s / n;
}

export function fbm2(x: number, z: number, oct = 3): number {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise2(x, z);
    n += a;
    x = x * 2.03 + 17.1; z = z * 2.03 + 9.7;
    a *= 0.5;
  }
  return s / n;
}

/** 2D voronoi. Results land in the VOR object (F1, F2, cell centre and id). */
export const VOR = { f1: 0, f2: 0, cx: 0, cz: 0, id: 0 };
export function voronoi2(x: number, z: number, jitter = 0.85) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let f1 = 9, f2 = 9, cx = 0, cz = 0, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const gx = ix + i, gz = iz + j;
    const px = gx + 0.5 + (hash2i(gx, gz) - 0.5) * jitter;
    const pz = gz + 0.5 + (hash2i(gx + 91, gz + 37) - 0.5) * jitter;
    const d = Math.hypot(px - x, pz - z);
    if (d < f1) { f2 = f1; f1 = d; cx = px; cz = pz; id = hash2i(gx + 13, gz + 71); }
    else if (d < f2) f2 = d;
  }
  VOR.f1 = f1; VOR.f2 = f2; VOR.cx = cx; VOR.cz = cz; VOR.id = id;
  return VOR;
}

// ---------------------------------------------------------------- SDF primitives

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const sstep = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function smin(a: number, b: number, k: number) {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}
export function smax(a: number, b: number, k: number) {
  return -smin(-a, -b, k);
}

export function sdSphere(x: number, y: number, z: number, r: number) {
  return Math.sqrt(x * x + y * y + z * z) - r;
}

export function sdBox(x: number, y: number, z: number, bx: number, by: number, bz: number, r = 0) {
  const qx = Math.abs(x) - bx + r, qy = Math.abs(y) - by + r, qz = Math.abs(z) - bz + r;
  const mx = qx > 0 ? qx : 0, my = qy > 0 ? qy : 0, mz = qz > 0 ? qz : 0;
  return Math.sqrt(mx * mx + my * my + mz * mz) + Math.min(Math.max(qx, qy, qz), 0) - r;
}

/** vertical cylinder centred at origin, radius r, half height h, edge rounding rr */
export function sdCylY(x: number, y: number, z: number, r: number, h: number, rr = 0) {
  const dx = Math.sqrt(x * x + z * z) - r + rr;
  const dy = Math.abs(y) - h + rr;
  const mx = dx > 0 ? dx : 0, my = dy > 0 ? dy : 0;
  return Math.min(Math.max(dx, dy), 0) + Math.sqrt(mx * mx + my * my) - rr;
}

/** 2D signed distance to a pointy-top hexagon (vertices along +-z, flat sides at +-x), circumradius R */
export function sdHex2(x: number, z: number, R: number) {
  let u = Math.abs(z), v = Math.abs(x);
  const dt = -0.8660254 * u + 0.5 * v;
  if (dt < 0) { u += 2 * dt * 0.8660254; v -= 2 * dt * 0.5; }
  const a = R * 0.8660254;
  const cu = u - clamp(u, -0.57735 * a, 0.57735 * a), cv = v - a;
  return Math.sqrt(cu * cu + cv * cv) * (cv < 0 ? -1 : 1);
}

/** pointy-top hexagonal prism, circumradius R, half height h, bevel rr */
export function sdHexY(x: number, y: number, z: number, R: number, h: number, rr = 0) {
  const d2 = sdHex2(x, z, R - rr * 1.1547);
  const dx = d2 + rr, dy = Math.abs(y) - h + rr;
  const m1 = dx > 0 ? dx : 0, m2 = dy > 0 ? dy : 0;
  return Math.min(Math.max(dx, dy), 0) + Math.sqrt(m1 * m1 + m2 * m2) - rr;
}

export function sdCapsule(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r: number) {
  const pax = x - ax, pay = y - ay, paz = z - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
}

/** capsule with radius interpolating r1 (at a) to r2 (at b) — cheap approximation */
export function sdTaper(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number, r1: number, r2: number) {
  const pax = x - ax, pay = y - ay, paz = z - az;
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
  return (Math.sqrt(dx * dx + dy * dy + dz * dz) - (r1 + (r2 - r1) * h)) * 0.9;
}

export function sdEllipsoid(x: number, y: number, z: number, rx: number, ry: number, rz: number) {
  const ax = x / rx, ay = y / ry, az = z / rz;
  const k0 = Math.sqrt(ax * ax + ay * ay + az * az);
  const bx = x / (rx * rx), by = y / (ry * ry), bz = z / (rz * rz);
  const k1 = Math.sqrt(bx * bx + by * by + bz * bz);
  return k1 > 1e-9 ? (k0 * (k0 - 1)) / k1 : -Math.min(rx, ry, rz);
}

/** torus around the y axis */
export function sdTorusY(x: number, y: number, z: number, R: number, r: number) {
  const q = Math.sqrt(x * x + z * z) - R;
  return Math.sqrt(q * q + y * y) - r;
}

/** torus in the xy plane (faces the camera), e.g. an arch ring */
export function sdTorusZ(x: number, y: number, z: number, R: number, r: number) {
  const q = Math.sqrt(x * x + y * y) - R;
  return Math.sqrt(q * q + z * z) - r;
}

/** vertical cone: base radius rb at y=0, tip radius rt at y=h (h may be negative for hanging cones) */
export function sdConeY(x: number, y: number, z: number, rb: number, rt: number, h: number) {
  const ah = Math.abs(h);
  const yy = h >= 0 ? y : -y;
  const q = Math.sqrt(x * x + z * z);
  // 2D capped cone (iq) in (q, yy - ah/2)
  const hh = ah / 2, py = yy - hh;
  const k1x = rt, k1y = hh, k2x = rt - rb, k2y = 2 * hh;
  const cax = q - Math.min(q, py < 0 ? rb : rt), cay = Math.abs(py) - hh;
  const t = clamp(((k1x - q) * k2x + (k1y - py) * k2y) / (k2x * k2x + k2y * k2y), 0, 1);
  const cbx = q - k1x + k2x * t, cby = py - k1y + k2y * t;
  const s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
}

/** rotate (x,z) around y by angle a; returns via RX/RZ */
export const ROT = { x: 0, z: 0 };
export function rotY(x: number, z: number, a: number) {
  const c = Math.cos(a), s = Math.sin(a);
  ROT.x = c * x - s * z;
  ROT.z = s * x + c * z;
  return ROT;
}
