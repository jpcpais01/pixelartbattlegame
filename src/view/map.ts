/**
 * Aetherfall Sanctum — the floating sky-island arena.
 *
 * Everything static is baked offline by tools/bake/map (same SDF + toon
 * pipeline as the heroes) into one ground texture drawn as a single quad
 * behind all units. On top of it, a small prop atlas animates the life of the
 * island: the hovering gate crystal, banners, swaying grass, looping
 * waterfalls, distant islets and birds; plus cheap procedural extras (crystal
 * glows and lights, canal glints, drifting petals and aether motes, cloud
 * wisps under the island). ~250 instanced quads per frame, 2 texture binds.
 */
import { Kind, type Renderer, type DrawItem } from '../render/renderer';
import { texFromImage, loadImage, type Tex } from '../render/gl';
import { PPU, HEIGHT } from '../render/proj';
import type { FxOut } from './vfx';
import { hexX, hexZ, BENCH_Z, COLS, HEX_W } from '../sim/hex';
import META from '../gen/map/map.json';

export interface MapLayer {
  /** sky + ambient palette for the post pass */
  palette: { skyTop: [number, number, number]; skyBot: [number, number, number]; cloud: [number, number, number]; amb: [number, number, number]; skyDark?: number };
  /** draw ground + props + ambient life; called every frame */
  draw(out: FxOut, time: number, dt: number): void;
  /** world-z range the camera should keep in view (top of enemy area .. bench) */
  frame: { zTop: number; zBottom: number };
}

interface Sheet { color: Tex; nrm: Tex }
type C3 = [number, number, number];

async function sheet(r: Renderer, name: string): Promise<Sheet> {
  const [c, n] = await Promise.all([loadImage(`/art/map/${name}.png`), loadImage(`/art/map/${name}_n.png`)]);
  return { color: texFromImage(r.gl, c), nrm: texFromImage(r.gl, n) };
}

const FR = META.frames as Record<string, number[][]>;
const AETHER: C3 = [0.45, 0.95, 1];
const AETHER_EDGE: C3 = [0.12, 0.45, 0.75];
const CLOUD_TINT: [number, number, number, number] = [0.97, 0.95, 0.97, 1];

/** tiny deterministic hash */
const hh = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// distant islets: world position + variant (kept clear of the board)
const ISLETS: { x: number; y: number; z: number; v: number; ph: number }[] = [
  { x: -3.3, y: 3.2, z: -8.2, v: 2, ph: 0 },
  { x: 3.6, y: 2.6, z: -8.0, v: 1, ph: 2 },
  { x: -8.3, y: 1.0, z: -3.6, v: 0, ph: 4 },
  { x: 8.5, y: 0.4, z: 0.6, v: 2, ph: 1 },
  { x: -8.0, y: -2.8, z: 4.6, v: 1, ph: 3 },
];

// drifting clouds: screen-wrapped x phase, world height
const CLOUDS = [
  { x0: 0.1, sp: 2.2, y: -3.2, z: 4.2, v: 2, front: true, flip: false },
  { x0: 0.62, sp: 3.1, y: -2.2, z: 5.6, v: 1, front: true, flip: true },
  { x0: 0.35, sp: 1.5, y: -5.6, z: 3.0, v: 0, front: false, flip: false },
  { x0: 0.85, sp: 1.2, y: -6.4, z: 6.0, v: 2, front: false, flip: true },
  { x0: 0.5, sp: 1.8, y: 4.6, z: -9.6, v: 1, front: false, flip: false },
  { x0: 0.15, sp: 0.9, y: -7.5, z: 8.5, v: 3, front: false, flip: false },
  { x0: 0.7, sp: 0.7, y: -8.6, z: 7.0, v: 3, front: false, flip: true },
];

// zig-zag seam between the two halves (top edge of row 4): an aether current runs along it
const SEAM: [number, number][] = [];
{
  const R = HEX_W / Math.sqrt(3), z4 = hexZ(4);
  for (let c = 0; c < COLS; c++) {
    const x = hexX(c, 4);
    if (c === 0) SEAM.push([x - HEX_W / 2, z4 - R / 2]);
    SEAM.push([x, z4 - R], [x + HEX_W / 2, z4 - R / 2]);
  }
}
const SEAM_LEN = SEAM.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - SEAM[i - 1][0], p[1] - SEAM[i - 1][1]) : 0), 0);
function seamAt(d: number): [number, number] {
  for (let i = 1; i < SEAM.length; i++) {
    const a = SEAM[i - 1], b = SEAM[i];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (d <= l) return [a[0] + ((b[0] - a[0]) * d) / l, a[1] + ((b[1] - a[1]) * d) / l];
    d -= l;
  }
  return SEAM[SEAM.length - 1];
}

interface Mote { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; kind: 0 | 1; ph: number }

export async function createMap(r: Renderer): Promise<MapLayer> {
  const [ground, props] = await Promise.all([sheet(r, 'ground'), sheet(r, 'props')]);
  const G = META.ground;
  // the map owns the mood: soft bloom that leaves clouds alone and lets aether glow
  r.post.bloomThr = 1.05;

  const motes: Mote[] = [];
  let spawnAcc = 0;
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let birdT = 6;
  let birdRun: { y: number; dir: number; t0: number; n: number } | null = null;

  const spr = (out: DrawItem[], key: string, f: number, x: number, y: number, depth: number, col?: [number, number, number, number], flip = false, unlit = false) => {
    const n = FR[key].length;
    const fr = FR[key][((f % n) + n) % n];
    out.push({ tex: props.color, ntex: props.nrm, i: { x: x + (flip ? -(fr[2] + fr[4]) : fr[4]), y: y + fr[5], w: fr[2], h: fr[3], u: fr[0], v: fr[1], uw: fr[2], vh: fr[3], depth, col, flip, unlit } });
  };

  const map: MapLayer = {
    palette: { skyTop: [0.27, 0.42, 0.75], skyBot: [1.0, 0.78, 0.62], cloud: [0.97, 0.88, 0.85], amb: [1, 0.96, 0.93] },
    frame: { zTop: hexZ(0) - 1.9, zBottom: BENCH_Z + 0.75 },
    draw(out, time, dt) {
      const cam = out.cam;
      const t = time;
      const ox = Math.round(cam.sx(0)), oy = Math.round(cam.sy(0));
      const X = (x: number) => Math.round(cam.sx(x));
      const Y = (z: number, y = 0) => Math.round(cam.sy(z, y));
      const iw = cam.iw, ih = cam.ih;
      const onScreen = (sx: number, sy: number, m: number) => sx > -m && sx < iw + m && sy > -m && sy < ih + m;

      // ---- distant islets (behind the island)
      for (const s of ISLETS) {
        const bob = Math.round(Math.sin(t * 0.5 + s.ph) * 1.5);
        spr(out.geo, 'islet' + s.v, 0, X(s.x), Y(s.z, s.y) + bob, 0.995);
      }

      // ---- ground
      out.geo.push({ tex: ground.color, ntex: ground.nrm, i: { x: ox - G.ax, y: oy - G.ay, w: G.w, h: G.h, u: 0, v: 0, uw: G.w, vh: G.h, depth: 0.99 } });

      // ---- gate crystal: hovers, glows, lights the enemy back line
      const ac = META.archCrystal;
      const bob = Math.round(Math.sin(t * 1.4) * 2);
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
      spr(out.geo, 'archCrystal', 0, ox, oy + bob, cam.depth(ac.z + 0.3));
      const acx = cam.sx(ac.x), acy = cam.sy(ac.z, ac.y) + bob;
      out.add.push({ i: { x: Math.round(acx - 22), y: Math.round(acy - 22), w: 44, h: 44, kind: Kind.Glow, p1: 1.8, col: [AETHER[0], AETHER[1], AETHER[2], 1], col2: AETHER_EDGE.concat(1) as [number, number, number, number], inten: 0.35 + 0.2 * pulse, depth: cam.depth(ac.z + 0.3) } });
      out.lights.push({ x: acx, y: cam.sy(ac.z, 0), z: ac.y * PPU * HEIGHT + 8, r: 95, col: AETHER, i: 0.55 + 0.25 * pulse });

      // faint rune halo turning behind the crystal
      out.add.push({ i: { x: Math.round(acx - 27), y: Math.round(acy - 27), w: 54, h: 54, kind: Kind.Runes, p1: 0.25, p2: 3, col: [0.35, 0.8, 0.95, 1], col2: [0.2, 0.5, 0.8, 1], inten: 0.16 + 0.06 * pulse, depth: cam.depth(ac.z + 0.1) } });

      // ---- warm lanterns at the bench ends (the player's side)
      META.lanterns.forEach((l, i) => {
        const sx = cam.sx(l.x), sy = cam.sy(l.z, l.y);
        if (!onScreen(sx, sy, 40)) return;
        const fl = 0.85 + 0.1 * Math.sin(t * 7.3 + i * 2) + 0.05 * Math.sin(t * 13.1 + i);
        out.add.push({ i: { x: Math.round(sx - 13), y: Math.round(sy - 13), w: 26, h: 26, kind: Kind.Glow, p1: 2.4, col: [1, 0.85, 0.5, 1], col2: [0.85, 0.45, 0.15, 1], inten: 0.3 * fl, depth: cam.depth(l.z - 0.3) } });
        out.lights.push({ x: sx, y: cam.sy(l.z, 0), z: l.y * PPU * HEIGHT + 8, r: 58, col: [1, 0.72, 0.38], i: 0.45 * fl });
      });

      // ---- aether current: two bright pips run along the seam between the halves
      for (let k = 0; k < 2; k++) {
        const cyc = (t * 0.16 + k * 0.5) % 1;
        if (cyc > 0.55) continue;
        const dd = (cyc / 0.55) * SEAM_LEN;
        const [px, pz] = seamAt(k ? SEAM_LEN - dd : dd);
        const fade = Math.min(1, Math.sin((cyc / 0.55) * Math.PI) * 2.5);
        out.add.push({ i: { x: X(px) - 4, y: Y(pz) - 3, w: 8, h: 6, kind: Kind.Glow, p1: 1.4, col: [0.75, 1, 1, 1], col2: AETHER_EDGE.concat(1) as [number, number, number, number], inten: 0.7 * fade, depth: 0.975 } });
      }

      // ---- twinkles on the crystals
      for (let k = 0; k < 3; k++) {
        const slot = Math.floor(t * 1.6 + k * 0.33);
        const ph = (t * 1.6 + k * 0.33) % 1;
        const src = k === 0 ? META.archCrystal : META.clusters[slot % 2];
        const sx = cam.sx(src.x + (hh(slot * 3 + k) - 0.5) * 0.7), sy = cam.sy(src.z, src.y + (hh(slot * 5 + k) - 0.5) * 0.9) + (k === 0 ? bob : 0);
        const a = Math.sin(ph * Math.PI);
        if (a < 0.2) continue;
        const sz = a > 0.75 ? 7 : 5;
        out.add.push({ i: { x: Math.round(sx - sz / 2), y: Math.round(sy - sz / 2), w: sz, h: sz, kind: Kind.Sparkle, col: [0.85, 1, 1, 1], col2: [0.3, 0.8, 1, 1], inten: 0.9 * a, depth: cam.depth(src.z + 0.4) } });
      }

      // ---- banners on the gate
      META.banners.forEach((b, i) => {
        const f = Math.floor(t * 5 + i * 2.5) % 6;
        spr(out.geo, 'banner' + i, f, ox, oy, cam.depth(b.z));
      });

      // ---- crystal clusters: glow + light (only when on screen)
      META.clusters.forEach((c, i) => {
        const sx = cam.sx(c.x), sy = cam.sy(c.z, c.y);
        if (!onScreen(sx, sy, 60)) return;
        const p = 0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.9);
        const sz = Math.round(36 * c.s);
        out.add.push({ i: { x: Math.round(sx - sz / 2), y: Math.round(sy - sz / 2), w: sz, h: sz, kind: Kind.Glow, p1: 2.2, col: [AETHER[0], AETHER[1], AETHER[2], 1], col2: AETHER_EDGE.concat(1) as [number, number, number, number], inten: 0.22 + 0.12 * p, depth: cam.depth(c.z + 0.6) } });
        out.lights.push({ x: sx, y: cam.sy(c.z, 0), z: c.y * PPU * HEIGHT + 8, r: 70 * c.s, col: AETHER, i: 0.35 + 0.15 * p });
      });
      META.under.forEach((c, i) => {
        const sx = cam.sx(c.x), sy = cam.sy(c.z, c.y);
        if (!onScreen(sx, sy, 50)) return;
        const p = 0.5 + 0.5 * Math.sin(t * 1.3 + i * 2.3);
        const sz = Math.round(40 * c.s);
        out.add.push({ i: { x: Math.round(sx - sz / 2), y: Math.round(sy - sz / 2), w: sz, h: sz, kind: Kind.Glow, p1: 2.2, col: [AETHER[0], AETHER[1], AETHER[2], 1], col2: AETHER_EDGE.concat(1) as [number, number, number, number], inten: 0.2 + 0.12 * p, depth: 0.985 } });
      });

      // ---- waterfalls (looping frames)
      const wf = Math.floor(t * 14);
      for (const c of META.cascades) spr(out.geo, 'cascade', wf + (c.x > 0 ? 3 : 0), X(c.x), Y(c.z, c.y), cam.depth(c.z + 0.1));
      for (const c of META.sideFalls) spr(out.geo, 'sideFall', wf + (c.x > 0 ? 5 : 0), X(c.x), Y(c.z, c.y), 0.985, undefined, c.x > 0);
      for (const c of META.frontFalls) spr(out.geo, 'frontFall', wf + (c.x > 0 ? 2 : 0), X(c.x), Y(c.z, c.y), 0.985);

      // ---- canal glints flowing out toward both ends
      const cn = META.canal;
      for (let i = 0; i < 16; i++) {
        const dir = i & 1 ? 1 : -1;
        const span = dir > 0 ? cn.x1 : -cn.x0;
        const k = (hh(i) + t * (0.05 + hh(i + 9) * 0.04)) % 1;
        const x = dir * (0.8 + k * (span - 0.8));
        const z = cn.z0 + 0.1 + hh(i + 3) * (cn.z1 - cn.z0 - 0.2);
        const tw = Math.sin(t * 6 + i * 2.1);
        if (tw < -0.2) continue;
        out.fx.push({ i: { x: X(x), y: Y(z, cn.y), w: tw > 0.6 ? 3 : 2, h: 1, kind: Kind.Square, col: [0.86, 0.97, 1, 1], depth: 0.985 } });
      }

      // ---- grass tufts sway with a travelling gust
      const gust = t * 2.2;
      for (const f of META.flora) {
        const sx = X(f[0]), sy = Y(f[2], f[1]);
        if (!onScreen(sx, sy, 12)) continue;
        const w = Math.sin(gust - f[0] * 0.55 + f[2] * 0.2) + Math.sin(t * 1.3 + f[0]) * 0.4;
        const fr = w > 0.75 ? 2 : w > 0.1 ? 1 : w > -0.6 ? 0 : 3;
        spr(out.geo, 'tuft' + f[3], fr, sx, sy, cam.depth(f[2]), undefined, hh(f[0] * 7 + f[2]) > 0.5);
      }

      // ---- clouds drifting past the underside (front) and far below (behind)
      for (let i = 0; i < CLOUDS.length; i++) {
        const c = CLOUDS[i];
        const v = c.v, fw = FR.cloud[v][2];
        const span = iw + fw + 60;
        const x = ((c.x0 * span + t * c.sp) % span) - fw / 2 - 30;
        spr(out.geo, 'cloud', v, Math.round(x), Y(c.z, c.y), c.front ? 0.985 : 0.996, CLOUD_TINT, c.flip, true);
      }

      // ---- petals from the blossom trees + aether motes from the crystals
      spawnAcc += dt;
      while (spawnAcc > 0.22) {
        spawnAcc -= 0.22;
        if (motes.length > 40) break;
        if (rnd() < 0.55) {
          const tr = META.trees[rnd() < 0.5 ? 0 : 1];
          motes.push({ x: tr.x + (rnd() - 0.5) * 1.4, y: tr.y + (rnd() - 0.3) * 0.8, z: tr.z + (rnd() - 0.5) * 0.8, vx: (tr.x < 0 ? 0.35 : -0.35) + (rnd() - 0.5) * 0.3, vy: -0.18 - rnd() * 0.12, vz: 0.5 + rnd() * 0.35, t: 0, life: 9 + rnd() * 5, kind: 0, ph: rnd() * 6 });
        } else {
          const src = rnd() < 0.6 ? META.clusters[Math.floor(rnd() * META.clusters.length)] : META.archCrystal;
          motes.push({ x: src.x + (rnd() - 0.5) * 0.9, y: src.y - 0.6 + rnd() * 0.6, z: src.z + (rnd() - 0.5) * 0.5, vx: (rnd() - 0.5) * 0.12, vy: 0.22 + rnd() * 0.2, vz: (rnd() - 0.5) * 0.1, t: 0, life: 3 + rnd() * 2.5, kind: 1, ph: rnd() * 6 });
        }
      }
      for (let i = motes.length - 1; i >= 0; i--) {
        const m = motes[i];
        m.t += dt;
        if (m.t > m.life) { motes.splice(i, 1); continue; }
        const wob = Math.sin(m.t * 2.3 + m.ph);
        m.x += (m.vx + wob * (m.kind ? 0.05 : 0.25)) * dt;
        m.y += m.vy * dt;
        m.z += m.vz * dt;
        const k = m.t / m.life;
        const a = Math.min(1, m.t * 2, (1 - k) * 3);
        const sx = X(m.x), sy = Y(m.z, m.y);
        if (m.kind === 0) {
          out.fx.push({ i: { x: sx - 2, y: sy - 1, w: 4, h: 3, kind: Kind.Petal, rot: m.t * 2 + m.ph, col: [1, 0.78, 0.84, a], col2: [0.93, 0.55, 0.7, 1], depth: cam.depth(m.z, 60) } });
        } else {
          const tw = 0.6 + 0.4 * Math.sin(m.t * 9 + m.ph);
          out.add.push({ i: { x: sx - 1, y: sy - 1, w: 3, h: 3, kind: Kind.Glow, p1: 1, col: [0.7, 1, 1, 1], col2: AETHER_EDGE.concat(1) as [number, number, number, number], inten: 0.9 * a * tw, depth: cam.depth(m.z, 60) } });
        }
      }

      // ---- birds: a small flock crosses the upper sky now and then
      birdT -= dt;
      if (!birdRun && birdT <= 0) {
        birdRun = { y: 0.08 + rnd() * 0.16, dir: rnd() < 0.5 ? 1 : -1, t0: t, n: 3 + Math.floor(rnd() * 3) };
      }
      if (birdRun) {
        const el = t - birdRun.t0;
        const bx = birdRun.dir > 0 ? -20 + el * 22 : iw + 20 - el * 22;
        for (let i = 0; i < birdRun.n; i++) {
          const fx = Math.round(bx - birdRun.dir * (i * 7 + (i & 1) * 3));
          const fy = Math.round(ih * birdRun.y + (i & 1) * 4 + i * 2 + Math.sin(el * 2 + i) * 1.5);
          const f = Math.floor(el * 8 + i * 1.3) % 4;
          spr(out.fx, 'bird', f === 3 ? 1 : f, fx, fy, 0.996);
        }
        if (el * 22 > iw + 80) { birdRun = null; birdT = 14 + rnd() * 12; }
      }
    },
  };
  return map;
}
