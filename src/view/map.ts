/**
 * Aetherfall Sanctum — the floating sky-island arena (v2).
 *
 * Static art is baked offline by tools/bake/map (SDF raymarch + toon shading,
 * the plaza painted pixel by pixel; no hexes in the ground) into one ground
 * texture drawn as a single quad behind all units. Behind it, through holes
 * left where the canal is, the animated water: reflection frames + two
 * scrolling flow-streak layers. Around it: falls, far islets, cloud banks and
 * drifting puffs (parallax by speed), swaying flora, crystal/obelisk/lantern
 * glows with dynamic lights, petals, motes, fireflies and birds.
 * The plan-phase hex overlay art is generated here at startup (pixel-exact,
 * aligned to the same world anchor) and drawn by `drawGrid`.
 * ~200-300 instanced quads per frame, 3 texture binds, <= 8 lights.
 */
import { Kind, type Renderer, type DrawItem, type RGBA } from '../render/renderer';
import { texFromImage, loadImage, type Tex } from '../render/gl';
import { PPU, GROUND, HEIGHT, PX } from '../render/proj';

/** time-of-day state the stage feeds the map (0 = day .. 1 = deep night) */
/** stage-driven mood: night/rain levels, `calm` between battles, and the bodies plaza doves keep clear of */
export const mapEnv = { night: 0, rain: 0, snow: 0, calm: true, avoid: [] as { x: number; z: number }[], /** draft games: plain paving over the bench pads */ noBench: false };

interface Dove { x: number; z: number; y: number; tx: number; tz: number; st: 'land' | 'ground' | 'fly'; t: number; next: number; pose: number; flip: boolean; coat: number; vx: number; vz: number; vy: number; ph: number }
import type { FxOut } from './vfx';
import { hexX, hexZ, BENCH_Z, BENCH, benchX, COLS, ROWS, HEX_W } from '../sim/hex';
import META from '../gen/map/map.json';
import { sfx } from '../audio/sfx';

export interface MapLayer {
  /** sky + ambient palette for the post pass */
  palette: { skyTop: [number, number, number]; skyBot: [number, number, number]; cloud: [number, number, number]; amb: [number, number, number]; skyDark?: number };
  /** draw ground + props + ambient life; called every frame */
  draw(out: FxOut, time: number, dt: number): void;
  /** world-z range the camera should keep in view (top of enemy area .. bench) */
  frame: { zTop: number; zBottom: number };
  /**
   * plan-phase placement overlay: thin hex grid over the player half, the
   * hovered cell (ok / blocked) and bench pad rings; `alpha` fades it (0..1)
   */
  drawGrid?(out: FxOut, alpha: number, hl: { col: number; row: number; ok: boolean } | null, benchHl: number, bench?: boolean): void;
}

interface Sheet { color: Tex; nrm: Tex }
type C3 = [number, number, number];

async function sheet(r: Renderer, name: string): Promise<Sheet> {
  const [c, n] = await Promise.all([loadImage(`/art/map/${name}.webp`), loadImage(`/art/map/${name}_n.webp`)]);
  return { color: texFromImage(r.gl, c), nrm: texFromImage(r.gl, n) };
}

const FR = META.frames as Record<string, number[][]>;
const CX = META.cx;
const AETHER: C3 = [0.45, 0.95, 1];
const AETHER_EDGE: RGBA = [0.12, 0.45, 0.75, 1];
const CLOUD_TINT: RGBA = [1, 1, 1, 1];
/** cloud-bank base tone (paint2d CLOUD_TONES[1]) */
const BANK_BASE: C3 = [0xc9 / 255, 0xb2 / 255, 0xcd / 255];

const SPRAY: RGBA = [0.8, 0.93, 0.98, 1];
/** horizontal throw of the side spills (px), same curve as falls.ts sideFall */
const sideArc = (d: number) => 18 * (1 - Math.exp(-Math.sqrt(Math.max(0, d)) / 5.2));

/** mist puff opacity over its life: quick fade in, solid, short dithered fade out (keeps the mist crisp) */
const puffA = (p: number) => (p < 0.1 ? p / 0.1 : p > 0.72 ? Math.max(0, (1 - p) / 0.28) : 1);

const hh = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// far islets (world position; v = variant, d = haze level 0 near / 1 far)
const ISLETS = [
  { x: CX - 3.0, y: 0.3, z: -12.2, v: 0, d: 1, ph: 0, fall: true },
  { x: CX + 3.2, y: 1.1, z: -12.8, v: 1, d: 1, ph: 2, fall: false },
  { x: CX - 7.6, y: 2.6, z: -12.0, v: 2, d: 1, ph: 4, fall: false },
  { x: CX - 10.6, y: 0.4, z: -6.0, v: 1, d: 1, ph: 1, fall: false },
  { x: CX + 11.6, y: -3.6, z: 2.6, v: 0, d: 0, ph: 3, fall: true },
  { x: CX - 3.5, y: -7.2, z: 5.0, v: 1, d: 0, ph: 5, fall: false },
  { x: CX + 4.0, y: -6.9, z: 6.0, v: 2, d: 0, ph: 2.5, fall: false },
];

// drifting puffs: screen-wrapped x phase, world height; front ones pass before the underside
const CLOUDS = [
  { x0: 0.1, sp: 2.2, y: -4.2, z: 5.2, v: 2, front: true, flip: false },
  { x0: 0.62, sp: 3.1, y: -3.0, z: 6.6, v: 1, front: true, flip: true },
  { x0: 0.35, sp: 1.5, y: -6.6, z: 4.0, v: 0, front: false, flip: false },
  { x0: 0.85, sp: 1.2, y: -7.6, z: 7.0, v: 2, front: false, flip: true },
  { x0: 0.5, sp: 1.0, y: 6.2, z: -12.6, v: 1, front: false, flip: false },
  { x0: 0.15, sp: 0.8, y: 7.4, z: -13.5, v: 0, front: false, flip: true },
  { x0: 0.75, sp: 0.6, y: 5.0, z: -11.0, v: 3, front: false, flip: false },
];

interface Mote { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; kind: 0 | 1 | 2; ph: number; /** size multiplier (gust petals are bigger, nearer the camera) */ s?: number }

// ------------------------------------------------------------------ plan-phase grid art (built once, white, tinted at draw time)

interface Region { u: number; v: number; w: number; h: number; x0: number; y0: number }
interface GridArt { tex: Tex; lines: Region; fill: Region[]; edge: Region[]; pad: Region }

function buildGridArt(r: Renderer): GridArt {
  const RC = HEX_W / Math.sqrt(3);
  const KX = PPU, KZ = PPU * GROUND;
  // world-pixel bounds of the player half (rows 4..7)
  // flat-top cells: circumradius RC (corners at +-x), half height HEX_W/2 (flat edges at +-z)
  const HZ = HEX_W / 2;
  const bx0 = Math.floor(hexX(0, 4) * KX - RC * KX) - 2, bx1 = Math.ceil(hexX(COLS - 1, 4) * KX + RC * KX) + 2;
  const by0 = Math.floor(hexZ(0, 4) * KZ - HZ * KZ) - 2, by1 = Math.ceil(hexZ(1, ROWS - 1) * KZ + HZ * KZ) + 2;
  const RW = bx1 - bx0 + 1, RH = by1 - by0 + 1;
  const padRX = 0.47 * KX, padRY = 0.47 * KZ;
  const PW = Math.ceil(padRX * 2) + 3, PH = Math.ceil(padRY * 2) + 3;
  const W = RW, H = RH * 9 + PH + 6;
  const px = new Uint8ClampedArray(W * H * 4);
  const set = (x: number, y: number, v: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 4;
    const c = Math.max(px[i], Math.round(v * 255));
    px[i] = px[i + 1] = px[i + 2] = c;
    px[i + 3] = 255;
  };
  const verts = (c: number, rr: number) => {
    const cx = hexX(c, rr) * KX, cz = hexZ(c, rr) * KZ;
    const r = RC * KX, h = (RC / 2) * KX, t = HZ * KZ;
    return [[cx - r, cz], [cx - h, cz - t], [cx + h, cz - t], [cx + r, cz], [cx + h, cz + t], [cx - h, cz + t]];
  };
  // one pixel per column (shallow) or row (steep), endpoints ordered so shared edges rasterise identically
  const line = (oy: number, a: number[], b: number[], v: number) => {
    if (a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])) [a, b] = [b, a];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    if (Math.abs(dx) >= Math.abs(dy)) {
      for (let x = Math.round(a[0]); x <= Math.round(b[0]); x++) {
        const t = Math.max(0, Math.min(1, (x - a[0]) / (dx || 1)));
        set(x - bx0, Math.round(a[1] + t * dy) - by0 + oy, v);
      }
    } else {
      // steep: walk rows top to bottom (the x-ordering above may leave dy < 0)
      if (a[1] > b[1]) [a, b] = [b, a];
      for (let y = Math.round(a[1]); y <= Math.round(b[1]); y++) {
        const t = Math.max(0, Math.min(1, (y - a[1]) / (b[1] - a[1] || 1)));
        set(Math.round(a[0] + t * (b[0] - a[0])) - bx0, y - by0 + oy, v);
      }
    }
  };
  const edgeKey = (a: number[], b: number[]) => [a, b].map((p) => `${Math.round(p[0] * 4)},${Math.round(p[1] * 4)}`).sort().join('|');
  const count = new Map<string, number>();
  for (let rr = 4; rr < ROWS; rr++) for (let c = 0; c < COLS; c++) {
    const V = verts(c, rr);
    for (let k = 0; k < 6; k++) { const key = edgeKey(V[k], V[(k + 1) % 6]); count.set(key, (count.get(key) ?? 0) + 1); }
  }
  // region 0: the grid (inner joints dimmer than the outer boundary, brighter vertices)
  for (let rr = 4; rr < ROWS; rr++) for (let c = 0; c < COLS; c++) {
    const V = verts(c, rr);
    for (let k = 0; k < 6; k++) line(0, V[k], V[(k + 1) % 6], count.get(edgeKey(V[k], V[(k + 1) % 6]))! > 1 ? 0.8 : 1);
  }
  for (let rr = 4; rr < ROWS; rr++) for (let c = 0; c < COLS; c++) for (const p of verts(c, rr)) set(Math.round(p[0]) - bx0, Math.round(p[1]) - by0, 1);
  // regions 1-8: per-cell fills (inset) and edges, split by (column, row) parity so a cell's rect holds only its own art
  for (let rr = 4; rr < ROWS; rr++) for (let c = 0; c < COLS; c++) {
    const par = (c & 1) + 2 * (rr & 1);
    const oyF = RH * (1 + par), oyE = RH * (5 + par);
    const cx = hexX(c, rr), cz = hexZ(c, rr);
    for (let y = by0; y <= by1; y++) for (let x = bx0; x <= bx1; x++) {
      const wx = Math.abs((x + 0.5) / KX - cx), wz = Math.abs((y + 0.5) / KZ - cz);
      const hz = HZ - 1.6 / KZ, R = RC - 1.6 / KX;
      if (wz <= hz && wx <= R - wz / Math.sqrt(3)) set(x - bx0, y - by0 + oyF, 1);
    }
    const V = verts(c, rr);
    for (let k = 0; k < 6; k++) line(oyE, V[k], V[(k + 1) % 6], 1);
  }
  // region 5: bench pad ring (1px ellipse outline)
  const pcx = Math.floor(PW / 2), pcy = Math.floor(PH / 2), poy = RH * 9 + 3;
  const inside = (x: number, y: number) => ((x - pcx) / padRX) ** 2 + ((y - pcy) / padRY) ** 2 <= 1;
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    if (inside(x, y) && (!inside(x + 1, y) || !inside(x - 1, y) || !inside(x, y + 1) || !inside(x, y - 1))) {
      const i = ((poy + y) * W + x) * 4;
      px[i] = px[i + 1] = px[i + 2] = 255; px[i + 3] = 255;
    }
  }
  const tex = texFromImage(r.gl, new ImageData(px, W, H));
  const reg = (k: number): Region => ({ u: 0, v: RH * k, w: RW, h: RH, x0: bx0, y0: by0 });
  return {
    tex,
    lines: reg(0),
    fill: [reg(1), reg(2), reg(3), reg(4)],
    edge: [reg(5), reg(6), reg(7), reg(8)],
    pad: { u: 0, v: poy, w: PW, h: PH, x0: -pcx, y0: -pcy },
  };
}

// ------------------------------------------------------------------ the map

export async function createMap(r: Renderer): Promise<MapLayer> {
  const [ground, water, props] = await Promise.all([sheet(r, 'ground'), sheet(r, 'water'), sheet(r, 'props')]);
  const G = META.ground;
  const WT = META.water;
  const grid = buildGridArt(r);
  // the map owns the mood: soft bloom that leaves clouds alone and lets aether glow
  r.post.bloomThr = 1.05;
  r.post.cloudShadow = 0.2;

  const motes: Mote[] = [];
  let spawnAcc = 0;
  // blossom gust state (start time, direction, spawn accumulator)
  let gustAt = -1, gustDir = 1, gustAcc = 0, gustSnd = false;
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let birdT = 5;
  const doves: Dove[] = [];
  let doveSfx = false;
  let calmT = 0;
  let birdRun: { y: number; dir: number; t0: number; n: number } | null = null;
  const flies = Array.from({ length: 7 }, (_, i) => ({ x: CX + (i & 1 ? 1 : -1) * (5.2 + hh(i) * 2.2), z: -3.5 + hh(i + 9) * 8.5, ph: hh(i + 3) * 6 }));

  const spr = (out: DrawItem[], key: string, f: number, x: number, y: number, depth: number, col?: RGBA, flip = false, unlit = false) => {
    const n = FR[key].length;
    const fr = FR[key][((f % n) + n) % n];
    out.push({ tex: props.color, ntex: props.nrm, i: { x: x + (flip ? -(fr[2] + fr[4]) : fr[4]), y: y + fr[5], w: fr[2], h: fr[3], u: fr[0], v: fr[1], uw: fr[2], vh: fr[3], depth, col, flip, unlit } });
  };

  const map: MapLayer = {
    palette: { skyTop: [0.27, 0.42, 0.75], skyBot: [1.0, 0.8, 0.66], cloud: [0.97, 0.9, 0.9], amb: [1, 0.97, 0.94] },
    frame: { zTop: hexZ(0, 0) - 1.75, zBottom: BENCH_Z + 0.75 },
    draw(out, time, dt) {
      const cam = out.cam;
      const t = time;
      const ox = Math.round(cam.sx(0)), oy = Math.round(cam.sy(0));
      const X = (x: number) => Math.round(cam.sx(x));
      const Y = (z: number, y = 0) => Math.round(cam.sy(z, y));
      const iw = cam.iw, ih = cam.ih;
      const onScreen = (sx: number, sy: number, m: number) => sx > -m && sx < iw + m && sy > -m && sy < ih + m;
      const lights: { l: FxOut['lights'][0]; p: number }[] = [];
      // light radii were authored at 30 px/unit; at night the island's own lights carry the scene
      const nk = 1 + mapEnv.night * 1.6;
      const light = (x: number, y: number, z: number, rad: number, col: C3, i: number, p: number) => {
        const r = rad * PX * (1 + mapEnv.night * 0.35);
        if (onScreen(x, y, r)) lights.push({ l: { x, y, z: z * PX, r, col, i: i * nk }, p });
      };

      // ---- far islets (behind everything), slow bob; the big ones trail a thin fall
      for (const s of ISLETS) {
        const bob = Math.round(Math.sin(t * 0.4 + s.ph) * 1.5);
        const sx = X(s.x), sy = Y(s.z, s.y) + bob;
        if (!onScreen(sx, sy, 90)) continue;
        spr(out.geo, 'islet' + s.v, s.d, sx, sy, 0.997 + s.d * 0.001);
        if (s.fall) spr(out.geo, 'isletFall', Math.floor(t * 12 + s.ph * 3), sx + Math.round((s.v === 0 ? 12 : 8) * (s.d ? 0.6 : 1)) * (s.x > CX ? -1 : 1), sy + 2, 0.997 + s.d * 0.001);
      }

      // ---- sea of clouds below the island: two banks drifting at different speeds (parallax)
      const bank = (v: number, y: number, z: number, sp: number, depth: number, tint: RGBA) => {
        const fw = FR.bank[v][2];
        const by = Y(z, y);
        if (by - FR.bank[v][3] > ih) return;
        const off = ((t * sp) % fw + fw) % fw;
        for (let x = -off; x < iw; x += fw) spr(out.geo, 'bank', v, Math.round(x), by, depth, tint, false, true);
        // the bank's body continues down to the bottom of the screen
        if (by < ih) out.geo.push({ i: { x: 0, y: by, w: iw, h: ih - by, kind: Kind.Square, col: [BANK_BASE[0] * tint[0], BANK_BASE[1] * tint[1], BANK_BASE[2] * tint[2], 1], depth, unlit: true } });
      };
      bank(1, -7.4, 4.0, 2.5, 0.999, [0.84, 0.82, 0.94, 1]);
      bank(0, -7.7, 6.5, 5, 0.9865, CLOUD_TINT);
      bank(2, -8.6, 7.6, 8, 0.986, [1.02, 1.0, 1.02, 1]);

      // ---- water: reflection frames + flow streaks scrolling outward from the centre (behind the ground's hole)
      {
        const wf = Math.floor(t * 7) % WT.frames;
        const wx = ox + WT.x, wy = oy + WT.y;
        out.geo.push({ tex: water.color, ntex: water.nrm, i: { x: wx, y: wy, w: WT.w, h: WT.h, u: 0, v: wf * WT.h, uw: WT.w, vh: WT.h, depth: 0.993 } });
        const split = ox + WT.split;
        for (let k = 0; k < 2; k++) {
          const sp = k ? 15 : 6.5;
          const ty = WT.tileY + k * (WT.h + 1);
          const segs: [number, number, number][] = [[wx, split, 1], [split, wx + WT.w, -1]];
          for (const [a, b, dir] of segs) {
            for (let x = a; x < b; x += WT.tileW) {
              const w = Math.min(WT.tileW, b - x);
              const u = ((((x - ox) + dir * t * sp) % WT.tileW) + WT.tileW) % WT.tileW;
              out.geo.push({ tex: water.color, ntex: water.nrm, i: { x, y: wy, w, h: WT.h, u: Math.floor(u), v: ty, uw: w, vh: WT.h, depth: 0.992 - k * 0.0005 } });
            }
          }
        }
      }

      // ---- koi in the canal: dim shapes gliding under the surface, now and then rising with a ripple.
      // Stateless (pure functions of time) so they cost nothing to keep.
      {
        const cz0 = META.canal.z0, cz1 = META.canal.z1;
        for (let f = 0; f < 4; f++) {
          const side = f % 2 ? 1 : -1, sp = 0.32 + f * 0.05;
          // ping-pong along the side's channel (1.3 .. 6.8 from the centre), turning at the ends
          const span = 5.5, ph = (t * sp / span + f * 0.37) % 2;
          const fwd = ph < 1, q = fwd ? ph : 2 - ph;
          const e = q * q * (3 - 2 * q) * 0.25 + q * 0.75;
          const x = side * (1.3 + e * span);
          const lane = cz0 + 0.3 + ((f * 0.61) % 1) * (cz1 - cz0 - 0.6);
          const z = lane + Math.sin(t * 1.7 + f * 2.1) * 0.12;
          const dx = (fwd ? 1 : -1) * side;
          const sx = X(x), sy = Y(z, META.canal.y);
          if (!onScreen(sx, sy, 20)) continue;
          // surfacing: one rise every ~9 s per fish, lasting 1.2 s
          const rp = (t / 9 + f * 0.29) % 1, rise = rp < 0.13 ? Math.sin((rp / 0.13) * Math.PI) : 0;
          const a = 0.7 + rise * 0.3;
          const koi: RGBA[] = f === 2 ? [[0.98, 0.96, 0.92, a], [0.95, 0.5, 0.2, a], [0.9, 0.88, 0.84, a]] : [[0.98, 0.55, 0.2, a], [0.95, 0.9, 0.85, a], [0.85, 0.36, 0.16, a]];
          for (let k = 0; k < 3; k++) {
            const wig = Math.round(Math.sin(t * 6 + f + k * 0.9) * (k === 2 ? 1 : 0));
            out.geo.push({ i: { x: sx - dx * k * 3 - 1, y: sy + wig - (k === 0 ? 0 : 0), w: k === 2 ? 2 : 3, h: k === 2 ? 2 : 3, kind: Kind.Square, col: koi[k], depth: 0.9915, unlit: true } });
            if (k === 2) out.geo.push({ i: { x: sx - dx * 9 - (dx < 0 ? 0 : 1), y: sy + wig - 1 + Math.round(Math.sin(t * 9 + f)), w: 2, h: 1, kind: Kind.Square, col: koi[2], depth: 0.9915, unlit: true } });
          }
          if (rise > 0) {
            const rk = Math.min(1, (rp / 0.13) * 1.3);
            const w = Math.round(6 + rk * 16);
            out.add.push({ i: { x: sx - (w >> 1), y: sy - Math.round(w * 0.22), w, h: Math.max(3, Math.round(w * 0.45)), kind: Kind.Ring, p1: 1, p2: rk, col: [0.85, 0.97, 1, 1], col2: [0.5, 0.8, 0.95, 1], inten: 0.6, depth: 0.9912 } });
          }
        }
      }

      // ---- ground
      out.geo.push({ tex: ground.color, ntex: ground.nrm, i: { x: ox - G.ax, y: oy - G.ay, w: G.w, h: G.h, u: 0, v: 0, uw: G.w, vh: G.h, depth: 0.99, ground: true } });
      if (mapEnv.noBench && FR.noBench) {
        const f = FR.noBench[0];
        out.geo.push({ tex: props.color, ntex: props.nrm, i: { x: ox + f[4], y: oy + f[5], w: f[2], h: f[3], u: f[0], v: f[1], uw: f[2], vh: f[3], depth: 0.989, ground: true } });
      }

      // ---- waterfalls: spouts into the canal, spills off both canal mouths, front spouts into the sky.
      // The sheets are baked loops (tools/bake/map/falls.ts); here they get drifting mist puffs and
      // flung droplets (stateless: every particle is a pure function of time).
      const wf = Math.floor(t * 15);
      META.cascades.forEach((c, i) => {
        const sx = X(c.x), sy = Y(c.z, c.y);
        spr(out.geo, 'cascade', wf + i * 5, sx, sy, cam.depth(c.z + 0.2));
        // a little spray mist rising off the churn
        for (let k = 0; k < 2; k++) {
          const p = (t * 0.45 + k * 0.5 + i * 0.27) % 1;
          const a = puffA(p);
          spr(out.fx, 'puff', 0, sx + Math.round((k ? 3 : -3) + Math.sin(t * 1.3 + k * 2 + i) * 1.5), sy + c.land - Math.round(p * 7), cam.depth(c.z + 0.3), [1, 1, 1, a], false, true);
        }
      });
      META.sideFalls.forEach((c, i) => {
        const dir = c.x < CX ? -1 : 1;
        const sx = X(c.x), sy = Y(c.z, c.y);
        if (!onScreen(sx, sy + 130, 160)) return;
        spr(out.geo, dir < 0 ? 'sideFallL' : 'sideFallR', wf + i * 7, sx, sy, 0.988);
        for (let k = 0; k < 5; k++) {
          const p = (t * 0.19 + k / 5 + i * 0.13) % 1;
          const d = 150 + hh(k * 3 + i) * 50 + p * 50;
          const cx = dir * (sideArc(d) + Math.min(7, d * 0.075) + sideArc(Math.max(0, d - 27)) - Math.min(5, d * 0.065)) / 2;
          const x = sx + Math.round(cx + dir * p * 10 + (hh(k + 7 + i) - 0.5) * 16 + Math.sin(t * 0.7 + k) * 2);
          const a = puffA(p);
          spr(out.fx, 'puff', Math.min(3, Math.floor(p * 3 + hh(k + i * 5) * 1.4)), x, sy + Math.round(d), 0.9879, [1, 1, 1, a], false, true);
        }
        // droplets flung off the brink
        for (let k = 0; k < 6; k++) {
          const p = (t * 0.9 + k / 6 + i * 0.31) % 1;
          if (p > 0.85) continue;
          const v = 7 + hh(k * 5 + i) * 9;
          const x = sx + Math.round(dir * (2 + p * v * 1.6));
          const y = sy + 1 + Math.round(hh(k * 7 + i * 3) * 24 + p * p * 46);
          out.geo.push({ i: { x, y, w: 1, h: 1, kind: Kind.Square, col: SPRAY, depth: 0.9879, unlit: true } });
        }
      });
      META.frontFalls.forEach((c, i) => {
        const sx = X(c.x), sy = Y(c.z, c.y);
        if (!onScreen(sx, sy + 90, 120)) return;
        spr(out.geo, 'frontFall', wf + i * 3, sx, sy, 0.988);
        // mist billowing where the column sinks into the sea of clouds
        for (let k = 0; k < 6; k++) {
          const p = (t * 0.17 + k / 6 + i * 0.4) % 1;
          const d = 128 + hh(k * 3 + i * 11) * 40 + p * 30;
          const x = sx + Math.round((hh(k + 3 + i) - 0.5) * 16 + (k & 1 ? 1 : -1) * p * 9);
          const a = puffA(p);
          spr(out.fx, 'puff', Math.min(3, 1 + Math.floor(p * 2.6 + hh(k + 9) * 0.8)), x, sy + Math.round(d), 0.9879, [1, 1, 1, a], false, true);
        }
        for (let k = 0; k < 4; k++) {
          const p = (t * 1.1 + k / 4 + i * 0.5) % 1;
          if (p > 0.8) continue;
          const side = k & 1 ? 1 : -1;
          const x = sx + Math.round(side * (3 + p * (5 + hh(k + i * 7) * 6)));
          const y = sy + Math.round(2 + p * 10 + p * p * 30);
          out.geo.push({ i: { x, y, w: 1, h: 1, kind: Kind.Square, col: SPRAY, depth: 0.9879, unlit: true } });
        }
      });

      // ---- gate crystal: hovers, glows, lights the terrace
      const ac = META.archCrystal;
      const bob = Math.round(Math.sin(t * 1.4) * 2);
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.1);
      spr(out.geo, 'archCrystal', 0, ox, oy + bob, cam.depth(ac.z + 0.3));
      const acx = cam.sx(ac.x), acy = cam.sy(ac.z, ac.y) + bob;
      out.add.push({ i: { x: Math.round(acx - 16), y: Math.round(acy - 16), w: 32, h: 32, kind: Kind.Glow, p1: 2.2, col: [AETHER[0], AETHER[1], AETHER[2], 1], col2: AETHER_EDGE, inten: 0.22 + 0.12 * pulse, depth: cam.depth(ac.z + 0.3) } });
      light(acx, cam.sy(ac.z, 0), ac.y * PPU * HEIGHT + 8, 70, AETHER, 0.24 + 0.1 * pulse, 2);

      // ---- banners on the gate
      META.banners.forEach((b, i) => spr(out.geo, 'banner' + i, Math.floor(t * 6 + i * 3), ox, oy, cam.depth(b.z)));

      // ---- rune obelisks on the halfway line: breathing glow + cool light
      META.obelisks.forEach((o, i) => {
        const sx = cam.sx(o.x), sy = cam.sy(o.z, o.y);
        const p = 0.5 + 0.5 * Math.sin(t * 1.6 + i * Math.PI);
        out.add.push({ i: { x: Math.round(sx - 6), y: Math.round(sy - 6), w: 12, h: 12, kind: Kind.Glow, p1: 1.6, col: [0.7, 1, 1, 1], col2: AETHER_EDGE, inten: 0.25 + 0.2 * p, depth: cam.depth(o.z + 0.3) } });
        light(sx, cam.sy(o.z, 0), o.y * PPU * HEIGHT * 0.6, 56, AETHER, 0.22 + 0.08 * p, 3);
      });

      // ---- terrace braziers: living fire, warm light, rising embers
      if (META.braziers) META.braziers.forEach((bz, i) => {
        const sx = cam.sx(bz.x), sy = cam.sy(bz.z, bz.y);
        if (!onScreen(sx, sy, 40)) return;
        const fl = 0.85 + 0.1 * Math.sin(t * 9.1 + i * 2) + 0.05 * Math.sin(t * 15.3 + i);
        const dep = cam.depth(bz.z + 0.05);
        out.add.push({ i: { x: Math.round(sx - 7), y: Math.round(sy - 27), w: 14, h: 29, kind: Kind.Flame, col: [1, 0.78, 0.38, 1], col2: [0.85, 0.28, 0.06, 1], inten: 0.95, e3: i * 7.1, depth: dep } });
        out.add.push({ i: { x: Math.round(sx - 3), y: Math.round(sy - 13), w: 6, h: 12, kind: Kind.Flame, col: [1, 0.97, 0.75, 1], col2: [1, 0.62, 0.2, 1], inten: 1.05, e3: i * 7.1 + 3, depth: dep - 0.0001 } });
        out.add.push({ i: { x: Math.round(sx - 16), y: Math.round(sy - 18), w: 32, h: 30, kind: Kind.Glow, p1: 2.2, col: [1, 0.75, 0.4, 1], col2: [0.9, 0.35, 0.1, 1], inten: 0.1 * fl, depth: dep + 0.0001 } });
        light(sx, cam.sy(bz.z, 0), bz.y * PPU * HEIGHT + 10, 64, [1, 0.62, 0.3], 0.34 * fl, 1);
        // embers
        for (let k = 0; k < 3; k++) {
          const ph = (t * 0.55 + k / 3 + i * 0.37) % 1;
          const ex = sx + Math.sin(t * 2.1 + k * 2.3 + i) * (2 + ph * 5), ey = sy - 12 - ph * 34;
          out.add.push({ i: { x: Math.round(ex - 1), y: Math.round(ey - 1), w: 2, h: 2, kind: Kind.Glow, p1: 1, col: [1, 0.8, 0.4, 1], col2: [1, 0.4, 0.1, 1], inten: 1.2 * (1 - ph), depth: dep - 0.0002 } });
        }
      });

      // ---- standing-stone ring: the altar's rune breathes, a cool light pools in the circle
      if (META.ring) {
        const rg = META.ring;
        const sx = cam.sx(rg.x), sy = cam.sy(rg.z, 0.12);
        if (onScreen(sx, sy, 60)) {
          const p = 0.5 + 0.5 * Math.sin(t * 1.1);
          out.add.push({ i: { x: Math.round(sx - 8), y: Math.round(sy - 6), w: 16, h: 12, kind: Kind.Glow, p1: 2, col: [0.7, 1, 1, 1], col2: AETHER_EDGE, inten: 0.16 + 0.14 * p, depth: cam.depth(rg.z + 0.2) } });
          light(sx, cam.sy(rg.z, 0), 14, 52, AETHER, 0.16 + 0.08 * p, 5);
        }
      }

      // ---- warm lanterns at the bench ends (the player's side)
      META.lanterns.forEach((l, i) => {
        const sx = cam.sx(l.x), sy = cam.sy(l.z, l.y);
        const fl = 0.85 + 0.1 * Math.sin(t * 7.3 + i * 2) + 0.05 * Math.sin(t * 13.1 + i);
        out.add.push({ i: { x: Math.round(sx - 9), y: Math.round(sy - 9), w: 18, h: 18, kind: Kind.Glow, p1: 2.4, col: [1, 0.85, 0.5, 1], col2: [0.85, 0.45, 0.15, 1], inten: 0.28 * fl, depth: cam.depth(l.z - 0.3) } });
        light(sx, cam.sy(l.z, 0), l.y * PPU * HEIGHT + 8, 48, [1, 0.72, 0.38], 0.26 * fl, 1);
      });

      // ---- crystal clusters: glow + light; glints that pop now and then
      META.clusters.forEach((c, i) => {
        const sx = cam.sx(c.x), sy = cam.sy(c.z, c.y);
        if (!onScreen(sx, sy, 60)) return;
        const p = 0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.9);
        const sz = Math.round(22 * c.s);
        out.add.push({ i: { x: Math.round(sx - sz / 2), y: Math.round(sy - sz / 2), w: sz, h: sz, kind: Kind.Glow, p1: 2.6, col: [AETHER[0], AETHER[1], AETHER[2], 1], col2: AETHER_EDGE, inten: 0.12 + 0.08 * p, depth: cam.depth(c.z + 0.6) } });
        light(sx, cam.sy(c.z, 0), c.y * PPU * HEIGHT + 8, 58 * c.s, AETHER, 0.22 + 0.08 * p, 4);
      });
      META.under.forEach((c, i) => {
        const sx = cam.sx(c.x), sy = cam.sy(c.z, c.y);
        if (!onScreen(sx, sy, 50)) return;
        const p = 0.5 + 0.5 * Math.sin(t * 1.3 + i * 2.3);
        const sz = Math.round(18 * c.s);
        out.add.push({ i: { x: Math.round(sx - sz / 2), y: Math.round(sy - sz / 2), w: sz, h: sz, kind: Kind.Glow, p1: 2.6, col: [AETHER[0], AETHER[1], AETHER[2], 1], col2: AETHER_EDGE, inten: 0.1 + 0.08 * p, depth: 0.985 } });
      });
      for (let k = 0; k < 3; k++) {
        const slot = Math.floor(t * 1.3 + k * 0.33);
        const ph = (t * 1.3 + k * 0.33) % 1;
        const src = k === 0 ? { ...META.archCrystal, y: META.archCrystal.y } : META.clusters[slot % META.clusters.length];
        const sx = cam.sx(src.x + (hh(slot * 3 + k) - 0.5) * 0.6), sy = cam.sy(src.z, src.y + (hh(slot * 5 + k) - 0.5) * 0.8) + (k === 0 ? bob : 0);
        const a = Math.sin(ph * Math.PI);
        if (a < 0.25) continue;
        const sz = a > 0.8 ? 7 : 5;
        out.add.push({ i: { x: Math.round(sx - sz / 2), y: Math.round(sy - sz / 2), w: sz, h: sz, kind: Kind.Sparkle, col: [0.85, 1, 1, 1], col2: [0.3, 0.8, 1, 1], inten: 0.8 * a, depth: cam.depth(src.z + 0.4) } });
      }

      // ---- canal glints riding the current
      const cn = META.canal;
      for (let i = 0; i < 10; i++) {
        const dir = i & 1 ? 1 : -1;
        const k = (hh(i) + t * (0.03 + hh(i + 9) * 0.03)) % 1;
        const x = CX + dir * (0.9 + k * 9);
        const z = cn.z0 + 0.25 + hh(i + 3) * (cn.z1 - cn.z0 - 0.35);
        const tw = Math.sin(t * 5 + i * 2.1);
        if (tw < 0.3) continue;
        const sx = X(x), sy = Y(z, cn.y);
        if (!onScreen(sx, sy, 4)) continue;
        out.add.push({ i: { x: sx - 1, y: sy - 1, w: 3, h: 3, kind: Kind.Sparkle, col: [0.9, 1, 1, 1], col2: [0.5, 0.8, 1, 1], inten: 0.5 * tw, depth: 0.989 } });
      }

      // ---- blossom gusts: every half minute or so a wind sweeps the island, streaming petals across the plaza
      if (gustAt < 0) gustAt = t + 12 + rnd() * 10;
      let gs = 0;
      if (t >= gustAt) {
        const k = (t - gustAt) / 3.6;
        if (k >= 1) { gustAt = t + 24 + rnd() * 22; gustDir = rnd() < 0.5 ? -1 : 1; }
        else {
          gs = Math.sin(Math.PI * k);
          if (k < 0.02 && !gustSnd) { gustSnd = true; sfx.play('whoosh', 0.1, 0.45); }
          gustAcc += dt * 26 * gs * (mapEnv.rain > 0.3 ? 0.3 : 1);
          while (gustAcc > 1) {
            gustAcc -= 1;
            if (motes.length > 110) break;
            motes.push({ x: -gustDir * (7.5 + rnd() * 1.5), y: 0.8 + rnd() * 2.4, z: -5.5 + rnd() * 11, vx: gustDir * (2.4 + rnd() * 1.4), vy: -0.12 - rnd() * 0.15, vz: 0.15 + (rnd() - 0.5) * 0.4, t: 0, life: 6 + rnd() * 2, kind: 0, ph: rnd() * 6, s: 1.4 + rnd() * 0.6 });
          }
        }
      } else gustSnd = false;
      // ---- grass tufts, flowers and ferns sway with a travelling gust
      const gust = t * 1.9;
      for (const f of META.flora) {
        const sx = X(f[0]), sy = Y(f[2], f[1]);
        if (!onScreen(sx, sy, 12)) continue;
        const w = Math.sin(gust - f[0] * 0.5 + f[2] * 0.2) * 0.8 * (1 - gs * 0.5) + Math.sin(t * 1.1 + f[0] * 1.7) * 0.35 + gustDir * gs * 0.9;
        // 6-frame lean cycle: map the wind value onto the loop's phase so it eases back and forth
        const fr = Math.round(((Math.asin(Math.max(-1, Math.min(1, w))) / Math.PI + 0.5) * 3 + 4.5)) % 6;
        spr(out.geo, 'tuft' + f[3], fr, sx, sy, cam.depth(f[2]), undefined, hh(f[0] * 7 + f[2]) > 0.5);
      }

      // ---- drifting puffs (front ones slide past the underside, back ones in the far sky)
      for (const c of CLOUDS) {
        const fw = FR.cloud[c.v][2];
        const span = iw + fw + 60;
        const x = ((c.x0 * span + t * c.sp) % span) - fw / 2 - 30;
        const sy = Y(c.z, c.y);
        if (sy < -20 || sy - 40 > ih) continue;
        spr(out.geo, 'cloud', c.v, Math.round(x), sy, c.front ? 0.985 : 0.996, CLOUD_TINT, c.flip, true);
      }

      // ---- petals from the blossom trees, aether motes from the crystals
      spawnAcc += dt;
      while (spawnAcc > 0.25) {
        spawnAcc -= 0.25;
        if (motes.length > 36) break;
        const r0 = rnd();
        if (r0 < 0.5) {
          const tr = META.trees[Math.floor(rnd() * META.trees.length)];
          motes.push({ x: tr.x + (rnd() - 0.5) * 1.4, y: tr.y + (rnd() - 0.3) * 0.8, z: tr.z + (rnd() - 0.5) * 0.8, vx: (tr.x < CX ? 0.3 : -0.3) + (rnd() - 0.5) * 0.3, vy: -0.2 - rnd() * 0.12, vz: 0.45 + rnd() * 0.3, t: 0, life: 9 + rnd() * 4, kind: 0, ph: rnd() * 6 });
        } else {
          const src = rnd() < 0.15 && META.ring ? { x: META.ring.x, y: 0.5, z: META.ring.z } : rnd() < 0.5 ? META.clusters[Math.floor(rnd() * META.clusters.length)] : rnd() < 0.5 ? META.archCrystal : META.obelisks[rnd() < 0.5 ? 0 : 1];
          motes.push({ x: src.x + (rnd() - 0.5) * 0.7, y: src.y - 0.5 + rnd() * 0.5, z: src.z + (rnd() - 0.5) * 0.4, vx: (rnd() - 0.5) * 0.12, vy: 0.2 + rnd() * 0.18, vz: (rnd() - 0.5) * 0.1, t: 0, life: 3 + rnd() * 2.5, kind: 1, ph: rnd() * 6 });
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
        if (!onScreen(sx, sy, 4)) continue;
        if (m.kind === 0) {
          const ps = m.s ?? 1, pw = Math.round(4 * ps), ph2 = Math.round(3 * ps);
          out.fx.push({ i: { x: sx - (pw >> 1), y: sy - (ph2 >> 1), w: pw, h: ph2, kind: Kind.Petal, rot: m.t * 2 + m.ph, col: [1, 0.78, 0.84, a], col2: [0.93, 0.55, 0.7, 1], depth: cam.depth(m.z, 60) } });
        } else {
          const tw = 0.6 + 0.4 * Math.sin(m.t * 9 + m.ph);
          out.add.push({ i: { x: sx - 1, y: sy - 1, w: 3, h: 3, kind: Kind.Glow, p1: 1, col: [0.7, 1, 1, 1], col2: AETHER_EDGE, inten: 0.8 * a * tw, depth: cam.depth(m.z, 60) } });
        }
      }

      // ---- fireflies over the meadows at the sides (slow figure-eights, soft blink)
      for (let i = 0; i < flies.length; i++) {
        const f = flies[i];
        const fx = f.x + Math.sin(t * 0.35 + f.ph) * 0.8, fz = f.z + Math.sin(t * 0.5 + f.ph * 2) * 0.5;
        const fy = 0.45 + Math.sin(t * 0.9 + f.ph) * 0.2;
        const sx = X(fx), sy = Y(fz, fy);
        if (!onScreen(sx, sy, 3)) continue;
        const blink = Math.max(0, Math.sin(t * 1.7 + f.ph * 5)) * (0.25 + 0.75 * mapEnv.night);
        if (blink < 0.15) continue;
        out.add.push({ i: { x: sx - 1, y: sy - 1, w: 3, h: 3, kind: Kind.Glow, p1: 1, col: [1, 1, 0.6, 1], col2: [0.6, 0.8, 0.2, 1], inten: 0.75 * blink, depth: cam.depth(fz, 40) } });
      }

      // ---- butterflies flutter over the meadows by day (they settle away as night falls)
      const dayK = (1 - mapEnv.night) * (1 - mapEnv.rain) * (1 - mapEnv.snow);
      if (dayK > 0.15) for (let i = 0; i < flies.length; i++) {
        const f = flies[i];
        const ph = f.ph + 2.1;
        const bx = f.x + Math.sin(t * 0.42 + ph) * 1.1 + Math.sin(t * 1.3 + ph * 3) * 0.15;
        const bz = f.z + 0.6 + Math.sin(t * 0.31 + ph * 2) * 0.8;
        const by = 0.35 + Math.abs(Math.sin(t * 2.6 + ph)) * 0.25;
        const sx = X(bx), sy = Y(bz, by);
        if (!onScreen(sx, sy, 4)) continue;
        const flap = Math.sin(t * 22 + ph * 7) > 0 ? 3 : 1;
        const pal: RGBA[] = [[1, 0.86, 0.35, dayK], [0.96, 0.62, 0.82, dayK], [0.62, 0.86, 1, dayK]];
        const col = pal[i % 3];
        const dep = cam.depth(bz, 40);
        out.fx.push({ i: { x: Math.round(sx) - flap, y: Math.round(sy) - 1, w: flap, h: 3, kind: Kind.Square, col, depth: dep } });
        out.fx.push({ i: { x: Math.round(sx) + 1, y: Math.round(sy) - 1, w: flap, h: 3, kind: Kind.Square, col, depth: dep } });
        out.fx.push({ i: { x: Math.round(sx), y: Math.round(sy) - 1, w: 1, h: 3, kind: Kind.Square, col: [0.2, 0.15, 0.2, dayK], depth: dep - 0.0001 } });
      }

      // ---- rain on stormy rounds: slanted streaks that land at scattered depths and splash
      const rain = mapEnv.rain;
      if (rain > 0.02) {
        const N = Math.round(360 * rain * Math.min(2, (iw * ih) / (450 * 975)));
        const ra = 0.62 * Math.min(1, rain * 1.4) * (1 - mapEnv.night * 0.25);
        for (let i = 0; i < N; i++) {
          const sp = 560 + hh(i * 3 + 1) * 180;
          const land = ih * (0.06 + hh(i * 7 + 2) * 0.96);
          const fall = (land + 40) / sp;
          const P = fall + 0.14;
          const tt = t + hh(i * 11 + 5) * P;
          const cyc = Math.floor(tt / P);
          const tc = tt - cyc * P;
          const x0 = Math.round(hh(i * 13 + cyc * 17.3) * (iw + 40) - 20);
          if (tc < fall) {
            const y = Math.round(-40 + tc * sp);
            const x = x0 - Math.round((land - y) * 0.2);
            if (y < -8 || x < -4 || x > iw + 4) continue;
            // one 1x10 streak per drop (it travels on the wind slant); a single quad keeps 300+ drops cheap
            out.fx.push({ i: { x, y: y - 10, w: 1, h: 10, kind: Kind.Square, col: [0.8, 0.88, 1, ra], depth: 0.02 } });
          } else {
            // splash: a short flat flick that widens and fades
            const k = (tc - fall) / 0.14;
            const ly = Math.round(land), sp2 = 1 + Math.round(k * 2);
            out.fx.push({ i: { x: x0 - sp2, y: ly - 1 - Math.round(Math.sin(k * 3.1) * 1.5), w: sp2 * 2 + 1, h: 1, kind: Kind.Square, col: [0.85, 0.92, 1, ra * (1 - k) * 0.8], depth: 0.02 } });
          }
        }
      }

      // ---- snow on hushed rounds: slow drifting flakes that settle for a moment and melt
      const snow = mapEnv.snow;
      if (snow > 0.02) {
        const N = Math.round(380 * snow * Math.min(2, (iw * ih) / (450 * 975)));
        const sa = Math.min(1, snow * 1.3);
        for (let i = 0; i < N; i++) {
          const sp = 26 + hh(i * 3 + 1) * 30;
          const land = ih * (0.08 + hh(i * 7 + 2) * 0.95);
          const fall = (land + 20) / sp;
          const P = fall + 0.9;
          const tt = t + hh(i * 11 + 5) * P;
          const cyc = Math.floor(tt / P);
          const tc = tt - cyc * P;
          const x0 = hh(i * 13 + cyc * 17.3) * (iw + 40) - 20;
          const big = hh(i * 5 + 3) < 0.3 ? 3 : 2;
          if (tc < fall) {
            const y = -20 + tc * sp;
            const x = Math.round(x0 + Math.sin(tc * 1.7 + i) * 6 + y * 0.08);
            if (x < -4 || x > iw + 4) continue;
            out.fx.push({ i: { x, y: Math.round(y), w: big, h: big, kind: Kind.Square, col: [0.96, 0.98, 1, sa * (big > 2 ? 0.95 : 0.75)], depth: 0.02 } });
          } else {
            const k = (tc - fall) / 0.9;
            const x = Math.round(x0 + Math.sin(fall * 1.7 + i) * 6 + land * 0.08);
            out.fx.push({ i: { x, y: Math.round(land), w: big, h: 1, kind: Kind.Square, col: [0.92, 0.95, 1, sa * 0.6 * (1 - k)], depth: 0.02 } });
          }
        }
      }

      // ---- plaza doves: flutter in between battles, peck and hop about, scatter from heroes and at the call to fight
      calmT = mapEnv.calm ? calmT + dt : 0;
      const near = (x: number, z: number, r: number) => mapEnv.avoid.some((a) => (a.x - x) * (a.x - x) + (a.z - z) * (a.z - z) < r * r);
      if (calmT > 2.5 && doves.length === 0) {
        const n = 3 + Math.floor(rnd() * 3);
        for (let i = 0; i < n && doves.length < n; i++) {
          let tx = 0, tz = 0, ok = false;
          for (let k = 0; k < 12 && !ok; k++) { tx = -3.8 + rnd() * 7.6; tz = -4.3 + rnd() * 6.5; ok = !near(tx, tz, 1.4); }
          if (!ok) continue;
          const side = rnd() < 0.5 ? -1 : 1;
          doves.push({ x: tx + side * 5, z: tz - 1.5, y: 3.2, tx, tz, st: 'land', t: -i * 0.35 - rnd() * 0.4, next: 0, pose: 0, flip: side > 0, coat: rnd() < 0.3 ? 1 : 0, vx: 0, vz: 0, vy: 0, ph: rnd() * 6 });
        }
      }
      let flushed = false;
      for (let i = doves.length - 1; i >= 0; i--) {
        const d = doves[i];
        d.t += dt;
        if (d.st === 'land') {
          if (d.t < 0) continue;
          const k = Math.min(1, d.t / 1.6), e = 1 - (1 - k) * (1 - k);
          const sx0 = d.tx + (d.flip ? 5 : -5), sz0 = d.tz - 1.5;
          d.x = sx0 + (d.tx - sx0) * e; d.z = sz0 + (d.tz - sz0) * e; d.y = 3.2 * (1 - e);
          if (k >= 1) { d.st = 'ground'; d.y = 0; d.next = 0.3 + rnd() * 0.8; d.t = 0; }
          if (!mapEnv.calm) { d.st = 'fly'; d.vx = d.flip ? -1.8 : 1.8; d.vz = -0.6; d.vy = 2.2; }
        } else if (d.st === 'ground') {
          if (!mapEnv.calm || near(d.x, d.z, 0.9)) {
            // take off away from whatever startled it (or just up and out)
            let ax = 0, az = 0;
            for (const a of mapEnv.avoid) { const dx = d.x - a.x, dz = d.z - a.z, l = dx * dx + dz * dz; if (l < 4) { ax += dx / (l + 0.1); az += dz / (l + 0.1); } }
            if (Math.abs(ax) + Math.abs(az) < 0.01) { ax = d.x < 0 ? -1 : 1; az = -0.5; }
            const l = Math.hypot(ax, az) || 1;
            d.vx = (ax / l) * 2.4; d.vz = (az / l) * 1.2 - 0.4; d.vy = 2.4 + rnd() * 0.8;
            d.flip = d.vx < 0; d.st = 'fly'; d.t = rnd() * 0.15; flushed = true;
            continue;
          }
          d.next -= dt;
          if (d.next <= 0) {
            const r = rnd();
            if (r < 0.45) { d.pose = 1; d.next = 0.25 + rnd() * 0.2; }
            else if (r < 0.7) { d.pose = 0; d.flip = !d.flip; d.next = 0.4 + rnd() * 0.8; }
            else if (r < 0.9) {
              const nx = d.x + (d.flip ? -0.18 : 0.18), nz = d.z + (rnd() - 0.5) * 0.12;
              if (!near(nx, nz, 1)) { d.x = nx; d.z = nz; }
              d.pose = 2; d.y = 0.06; d.next = 0.18;
            } else { d.pose = 0; d.next = 0.6 + rnd() * 1.2; }
          } else if (d.pose === 2 && d.next < 0.1) { d.y = 0; d.pose = 0; }
        } else {
          d.x += d.vx * dt; d.z += d.vz * dt; d.y += d.vy * dt; d.vy += 0.6 * dt;
          if (d.y > 6 || d.x < -9 || d.x > 9) { doves.splice(i, 1); continue; }
        }
        const sx = X(d.x), sy = Y(d.z, d.y);
        if (!onScreen(sx, sy, 12)) continue;
        const airborne = d.st !== 'ground';
        const f = airborne ? 3 + [0, 1, 2, 1][Math.floor((t + d.ph) * 14) % 4] : d.pose;
        const dep = airborne && d.y > 1.4 ? 0.03 : cam.depth(d.z);
        spr(airborne ? out.fx : out.geo, 'dove', d.coat * 6 + f, sx, sy, dep, undefined, d.flip);
        // a soft contact shadow under ground doves and low fliers
        if (d.y < 1.5) {
          const gy = Y(d.z, 0), a = 0.28 * (1 - d.y / 1.5);
          out.fx.push({ i: { x: sx - 3, y: gy, w: 6, h: 1, kind: Kind.Square, col: [0.1, 0.08, 0.14, a], depth: cam.depth(d.z) + 0.0005 } });
        }
      }
      if (flushed && !doveSfx) { doveSfx = true; sfx.play('whoosh', 0.14, 1.7); setTimeout(() => { doveSfx = false; }, 600); }

      // ---- birds: a small flock crosses the upper sky now and then
      birdT -= dt;
      if (!birdRun && birdT <= 0 && mapEnv.rain < 0.3) birdRun = { y: 0.1 + rnd() * 0.12, dir: rnd() < 0.5 ? 1 : -1, t0: t, n: 3 + Math.floor(rnd() * 3) };
      if (birdRun) {
        const el = t - birdRun.t0;
        const bx = birdRun.dir > 0 ? -20 + el * 20 : iw + 20 - el * 20;
        for (let i = 0; i < birdRun.n; i++) {
          const fx = Math.round(bx - birdRun.dir * (i * 8 + (i & 1) * 3));
          const fy = Math.round(ih * birdRun.y + (i & 1) * 4 + i * 2 + Math.sin(el * 2 + i) * 1.5);
          const f = Math.floor(el * 9 + i * 1.3) % 6;
          spr(out.fx, 'bird', [0, 1, 2, 3, 2, 1][f], fx, fy, 0.996, undefined, birdRun.dir < 0);
        }
        if (el * 20 > iw + 90) { birdRun = null; birdT = 16 + rnd() * 14; }
      }

      // ---- at most 8 map lights, most important first
      lights.sort((a, b) => a.p - b.p);
      for (const l of lights.slice(0, 8)) out.lights.push(l.l);
    },

    drawGrid(out, alpha, hl, benchHl, bench = true) {
      if (alpha <= 0.01) return;
      const cam = out.cam;
      const ox = Math.round(cam.sx(0)), oy = Math.round(cam.sy(0));
      // crisp opaque lines (dither-faded only while easing in/out), soft additive fill for the hovered cell
      const quad = (list: DrawItem[], rg: Region, x: number, y: number, w: number, h: number, du: number, dv: number, col: RGBA, inten: number, depth = 0.975) =>
        list.push({ tex: grid.tex, i: { x, y, w, h, u: rg.u + du, v: rg.v + dv, uw: w, vh: h, col, inten, depth } });
      const L = grid.lines;
      const a = alpha > 0.97 ? 1 : alpha;
      quad(out.fx, L, ox + L.x0, oy + L.y0, L.w, L.h, 0, 0, [1, 0.93, 0.72, a], 1);
      if (hl && hl.row >= 4) {
        const par = (hl.col & 1) + 2 * (hl.row & 1);
        const KX = PPU, KZ = PPU * GROUND, RC = HEX_W / Math.sqrt(3);
        const x0 = Math.floor(hexX(hl.col, hl.row) * KX - RC * KX) - 1, x1 = Math.ceil(hexX(hl.col, hl.row) * KX + RC * KX) + 1;
        const y0 = Math.floor(hexZ(hl.col, hl.row) * KZ - (HEX_W / 2) * KZ) - 1, y1 = Math.ceil(hexZ(hl.col, hl.row) * KZ + (HEX_W / 2) * KZ) + 1;
        const col: RGBA = hl.ok ? [0.4, 1, 0.55, a] : [1, 0.35, 0.3, a];
        const pulse = 0.85 + 0.15 * Math.sin(performance.now() / 160);
        quad(out.add, grid.fill[par], ox + x0, oy + y0, x1 - x0 + 1, y1 - y0 + 1, x0 - L.x0, y0 - L.y0, [col[0], col[1], col[2], 1], 0.26 * alpha * pulse, 0.974);
        quad(out.fx, grid.edge[par], ox + x0, oy + y0, x1 - x0 + 1, y1 - y0 + 1, x0 - L.x0, y0 - L.y0, col, 1, 0.973);
      }
      const P = grid.pad;
      for (let i = 0; bench && i < BENCH; i++) {
        const sx = Math.round(cam.sx(benchX(i))), sy = Math.round(cam.sy(BENCH_Z));
        const on = benchHl === i;
        quad(out.fx, P, sx + P.x0, sy + P.y0, P.w, P.h, 0, 0, on ? [0.4, 1, 0.55, a] : [0.95, 0.86, 0.62, a], 1);
      }
    },
  };
  return map;
}
