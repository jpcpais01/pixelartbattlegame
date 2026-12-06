/**
 * REQUIEM OF FALLING STARS — the night sky is torn open.
 *
 * Shot list (real seconds; sim paused until RESUME):
 *  0.00  hush: letterbox, the world sinks into deep night (sky, ambient, cool tint),
 *        camera pushes in on the hero; starlight motes spiral into its hand, a
 *        star sigil wheels under its feet.
 *  0.55  title card.
 *  1.05  a lance of starlight shoots from the hand into the sky; camera pulls back.
 *  1.15  RESUME (sim speed 1): the sky TEARS — a jagged rift of white-hot edges
 *        opens over the enemy side, a cosmos of violet nebula and stars inside;
 *        constellation lines draw themselves across it.
 *  ~2.5  the rain (sim-timed, 'starfallStar' fx): 14 spinning star-shards fall
 *        from the rift, each landing exactly on its damage tick (9 ticks after the
 *        fx) with a crater, shock ring and a chime — the chimes play a falling
 *        requiem. Impact points are joined by glowing constellation lines etched
 *        into the ground. Mild slow motion for the whole rain.
 *  last  the 14th star is colossal: slow-mo, flash, crater, big shock.
 *  +0.9  afterglow: the rift seals, the sky returns, letterbox out.
 */
import type { LegendaryFx, FxCtx, FxEv, Cinematic } from '../api';
import type { FxOut } from '../../vfx';
import { E } from '../../vfx';
import { DT } from '../../../sim/battle';
import {
  Cues, Kind, UNDER_UNITS, GROUND, PPU, HEIGHT, seg, lerp, clamp01, rgb, hash, quad, line, letterH,
  yForScreen, getSheet, drawFrame, frameAt, sheetAssets, centroid, aliveFoes, stars,
} from './_cineB';
import { Epic } from './_epic';

let EPIC: Epic | null = null;

const WHITE = rgb('#ffffff');
const ICE = rgb('#cfe6ff');
const CYAN = rgb('#8ad8ff');
const BLUE = rgb('#5a7cff');
const VIOLET = rgb('#9a5aff');
const DEEP = rgb('#1a0c46');
const VOID = rgb('#07031a');
const MAG = rgb('#4a1060');
const TEAL = rgb('#0a2c58');

const RESUME = 1.15;
const SLOW = 0.82;
/** falling-requiem chime pitches (descending minor pentatonic) */
const NOTES = [1.5, 1.335, 1.189, 1.0, 0.891, 1.122, 1.0, 0.891, 0.749, 0.667, 0.749, 0.594, 0.5, 0.445];

interface Live {
  active: boolean;
  team: number;
  riftY: number;
  riftH: number;
  open: number;
  impacts: { x: number; z: number; t: number }[];
  last: number;
  clock: number;
}
const live: Live = { active: false, team: 0, riftY: 100, riftH: 26, open: 0, impacts: [], last: -1, clock: 0 };

/** the sky band between the letterbox and the far edge of the arena */
const riftDepth = (c: FxCtx) => c.cam.depth(-3.95);
function skyBand(c: FxCtx) {
  const top = letterH(c.cam);
  const bot = Math.max(top + 50, c.cam.sy(-3.95));
  return { top, bot, mid: top + (bot - top) * 0.42, half: (bot - top) / 2 };
}

const CURTAIN_STARS = stars(90, 21, 1, 0, 1);
/** the backdrop behind the far edge of the board becomes a starry night sky */
function drawCurtain(c: FxCtx, out: FxOut, a: number, t: number) {
  if (a <= 0.01) return;
  const cam = c.cam;
  const band = skyBand(c);
  const y0 = 0, y1 = band.bot + 6;
  const D = riftDepth(c) + 0.0005;
  for (let y = y0; y < y1; y += 2) {
    const g = (y - y0) / (y1 - y0);
    const fade = g < 0.7 ? 1 : 1 - (g - 0.7) / 0.3;
    const col: [number, number, number] = [lerp(0.02, 0.1, g), lerp(0.02, 0.06, g), lerp(0.08, 0.22, g)];
    quad(out.fx, 0, y, cam.iw, 2, col, D, { a: Math.min(0.97, a * fade) });
  }
  for (const s of CURTAIN_STARS) {
    const y = y0 + s.y * (y1 - y0) * 0.8;
    const x = s.x * cam.iw;
    const tw = 0.5 + 0.5 * Math.sin(t * 3 + s.ph * 5);
    if (a < 0.6) continue;
    if (s.b > 0.93) quad(out.add, x - 2, y - 2, 5, 5, ICE, D - 0.001, { kind: Kind.Sparkle, col2: BLUE, inten: 0.8 + tw });
    else quad(out.fx, x, y, 1, 1, s.b > 0.6 ? WHITE : CYAN, D - 0.001, { inten: 0.5 + tw * s.b });
  }
}

const RIFT_STARS = stars(70, 11, 1, -1, 1);

function drawRift(c: FxCtx, out: FxOut, k: number, t: number) {
  if (k <= 0.01) return;
  const cam = c.cam;
  const W = cam.iw;
  const y0 = live.riftY;
  const Hm = live.riftH;
  const D = riftDepth(c);
  const cx = W * 0.5, hw = W * 0.46;
  const tilt = -12;
  const fx = out.fx, add = out.add;
  const cols: { x: number; y: number; h: number }[] = [];
  for (let x = Math.round(cx - hw); x < cx + hw; x += 2) {
    const u = (x - cx) / hw;
    if (Math.abs(u) >= 1) continue;
    const prof = Math.pow(1 - u * u, 1.15);
    const n = 0.7 + 0.6 * (0.5 + 0.5 * Math.sin(x * 0.05 + 1.3) * Math.sin(x * 0.019 + 0.4));
    const seg3 = Math.floor(x / 4);
    const jt = (hash(seg3, 7) - 0.5) * 6 * prof * k;
    const jb = (hash(seg3, 9) - 0.5) * 6 * prof * k;
    const h = k * Hm * prof * n;
    const yc = y0 + u * tilt + Math.sin(x * 0.04 + 0.8) * 3;
    const top = yc - h - jt, bot = yc + h + jb;
    cols.push({ x, y: yc, h: Math.max(0, (bot - top) / 2) });
    if (bot - top < 1) continue;
    quad(add, x, top - 3, 2, bot - top + 6, [0.14, 0.06, 0.3], D, { inten: 1 });
    quad(fx, x, top, 2, bot - top, VOID, D);
    const neb = 0.5 + 0.5 * Math.sin(x * 0.021 + t * 0.4) * Math.cos(x * 0.009 - 1);
    const inner = [lerp(TEAL[0], MAG[0], neb), lerp(TEAL[1], MAG[1], neb), lerp(TEAL[2], MAG[2], neb)] as [number, number, number];
    const e = Math.min(4, (bot - top) / 3);
    if (bot - top > 6) {
      quad(fx, x, top + 1, 2, e, inner, D, { inten: 1.4 });
      quad(fx, x, bot - 1 - e, 2, e, inner, D, { inten: 1.4 });
      quad(fx, x, top + 1 + e, 2, e * 0.7, DEEP, D, { inten: 1.2 });
      quad(fx, x, bot - 1 - e * 1.7, 2, e * 0.7, DEEP, D, { inten: 1.2 });
    }
    quad(fx, x, top, 2, 1, WHITE, D, { inten: 2.2 });
    quad(fx, x, bot - 1, 2, 1, WHITE, D, { inten: 2.2 });
    quad(add, x, top - 1, 2, 1, VIOLET, D, { inten: 1.6 });
    quad(add, x, bot, 2, 1, VIOLET, D, { inten: 1.6 });
  }
  // fracture lines splitting off the tips of the tear
  for (const side of [-1, 1]) {
    const tipX = cx + side * hw, tipY = y0 + side * tilt;
    for (let b = 0; b < 3; b++) {
      let px = tipX, py = tipY;
      const len = (26 + hash(b, side + 4) * 30) * k;
      const ang = (side > 0 ? 0 : Math.PI) + (b - 1) * 0.55 + (hash(b, side) - 0.5) * 0.3;
      const steps = 5;
      for (let i = 0; i < steps; i++) {
        const a2 = ang + (hash(i + b * 9, side + 11) - 0.5) * 1.1;
        const nx = px + Math.cos(a2) * len / steps, ny = py + Math.sin(a2) * len / steps;
        line(add, px, py, nx, ny, i < 2 ? ICE : VIOLET, D, { inten: 1.6 - i * 0.2 });
        px = nx; py = ny;
      }
    }
  }
  // stars + constellation inside the tear
  const pts: [number, number, number][] = [];
  for (const s of RIFT_STARS) {
    const x = 6 + s.x * (W - 12);
    const col = cols[Math.max(0, Math.min(cols.length - 1, Math.round((x - 4) / 2)))];
    if (!col || col.h < 3) continue;
    const y = col.y + s.y * col.h * 0.8;
    if (Math.abs(y - col.y) > col.h - 2) continue;
    const tw = 0.5 + 0.5 * Math.sin(t * 5 + s.ph * 3);
    if (s.b > 0.86) {
      quad(add, x - 3, y - 3, 7, 7, ICE, D, { kind: Kind.Sparkle, col2: BLUE, inten: 1.2 + tw });
      pts.push([x, y, s.b]);
    } else quad(fx, x, y, 1, 1, s.b > 0.5 ? WHITE : CYAN, D, { inten: 0.8 + tw * (s.b > 0.5 ? 1.6 : 0.6) });
  }
  // constellation lines grow between the bright stars (left to right)
  pts.sort((a, b) => a[0] - b[0]);
  const lk = seg(t, RESUME + 0.45, RESUME + 1.4) * k;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (Math.abs(b[0] - a[0]) > 70) continue;
    const kk = clamp01(lk * (pts.length - 1) - i);
    if (kk <= 0) break;
    line(add, a[0], a[1], lerp(a[0], b[0], kk), lerp(a[1], b[1], kk), [0.35, 0.45, 0.9], D, { inten: 1.2 });
  }
}

/** one falling star, timed to land exactly on its damage tick */
function fallStar(c: FxCtx, e: FxEv) {
  const i = e.data.i ?? 0;
  const final = i >= 13;
  const S = getSheet(c, 'star');
  const cam = c.cam;
  const tx = e.x, tz = e.z;
  const flight = 9 * DT; // fx -> damage
  const spanX = (40 + hash(i, 2) * 30) / PPU * (hash(i, 4) > 0.5 ? 1 : -1) * (final ? 0.4 : 1);
  const sy0 = live.active ? live.riftY + (hash(i, 8) - 0.5) * live.riftH * 0.6 : letterH(cam) + 10;
  const fy = yForScreen(cam, tz, sy0);
  const fx0 = tx - spanX;
  const sc = final ? 2 : 1;
  const depth = cam.depth(tz, 70);
  let landed = false;
  let emit = 0;
  const posAt = (k: number) => {
    const kk = Math.pow(k, 1.25);
    return { x: lerp(fx0, tx, kk), z: tz, y: lerp(fy, 0.25, kk) };
  };
  c.sound('whoosh', final ? 0.8 : 0.35, final ? 0.45 : 1.6 + hash(i, 3) * 0.4);
  c.vfx.run({
    life: flight + (final ? 1.6 : 1.0),
    update(dt) {
      const t = (this as unknown as { t: number }).t;
      const k = clamp01(t / flight);
      if (!landed && k < 1) {
        emit += dt;
        if (emit > 0.03) {
          emit = 0;
          const p = posAt(k);
          c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: final ? 3 : 1, speed: [0, 0.4], up: [-0.5, 0.5], life: [0.25, 0.5], size: [1, 2], colors: [WHITE, CYAN, VIOLET], kind: 'star', inten: 2 });
        }
      }
      if (!landed && k >= 1) {
        landed = true;
        impact(c, tx, tz, i, final);
      }
    },
    draw(out) {
      const t = (this as unknown as { t: number }).t;
      const k = clamp01(t / flight);
      if (landed) return;
      const p = posAt(k);
      const sx = cam.sx(p.x), sy = cam.sy(p.z, p.y);
      const s0 = posAt(Math.max(0, k - 0.35));
      const bx = cam.sx(s0.x), by = cam.sy(s0.z, s0.y);
      const len = Math.hypot(sx - bx, sy - by);
      const ang = Math.atan2(sy - by, sx - bx);
      // trail: wide violet beam + white core
      out.add.push({ i: { x: Math.round((sx + bx) / 2 - len / 2), y: Math.round((sy + by) / 2 - 5 * sc), w: Math.round(len), h: 10 * sc, kind: Kind.Beam, rot: ang, col: [0.75, 0.85, 1, 1], col2: [0.35, 0.2, 0.8, 1], p2: 0.4, depth, inten: 1.15, e3: i * 3.1 } });
      line(out.add, bx + (sx - bx) * 0.3, by + (sy - by) * 0.3, sx, sy, WHITE, depth, { w: final ? 3 : 1, inten: 2.5 });
      out.add.push({ i: { x: Math.round(sx - 14 * sc), y: Math.round(sy - 14 * sc), w: 28 * sc, h: 28 * sc, kind: Kind.Glow, col: [0.8, 0.9, 1, 1], col2: [0.4, 0.3, 0.9, 1], p2: 1.8, depth, inten: 0.8 } });
      if (S) {
        const fr = frameAt(S, 'spin', t * 3, true);
        if (fr) drawFrame(out, S, fr, sx, sy, { layer: 'fx', depth: depth - 0.001, scale: sc, inten: 1.5 });
      }
      // ground reticle tightening on the landing spot
      const gx = cam.sx(tx), gy = cam.sy(tz);
      const rr = lerp(34, 12, k) * sc;
      out.add.push({ i: { x: Math.round(gx - rr), y: Math.round(gy - rr * GROUND), w: Math.round(rr * 2), h: Math.round(rr * 2 * GROUND), kind: Kind.Runes, p1: 3, p2: 3, col: [0.6, 0.7, 1, 1], col2: [0.4, 0.25, 0.9, 1], depth: UNDER_UNITS, inten: 1 + k } });
      out.lights.push({ x: sx, y: cam.sy(p.z, 0), z: p.y * PPU * HEIGHT + 8, r: (final ? 3 : 1.6) * PPU, col: [0.6, 0.65, 1], i: 0.5 + k * 0.5 });
    },
  });
}

function impact(c: FxCtx, x: number, z: number, i: number, final: boolean) {
  if (final) { EPIC?.at(x, z); EPIC?.impact(x, z, 1, { col: ICE, col2: VIOLET }); } else EPIC?.bump(0.6);
  const s = final ? 1.9 : 1;
  live.impacts.push({ x, z, t: live.clock });
  live.last = i;
  c.vfx.shape({ kind: Kind.Glow, x, z, y: 0.4, w: E.lerp(18 * s, 40 * s, E.out), col: ICE, col2: VIOLET, alpha: E.fadeOut(0.15), life: final ? 0.45 : 0.24, inten: 0.85, p2: 1.6 });
  c.vfx.shape({ kind: Kind.Sparkle, x, z, y: 0.6, w: E.lerp(30 * s, 8, E.out), col: WHITE, col2: CYAN, life: 0.18, inten: 1.3 });
  c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x, z, y: 0.02, w: E.lerp(20, 100 * s, E.out), p1: 0.22, p2: E.lerp(0, 1, E.in), col: ICE, col2: VIOLET, life: 0.45, inten: 1.8, e3: i * 2.3 });
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: 46 * s, p1: 9, p2: 1, col: rgb('#d8c8ff'), col2: rgb('#3a2070'), inten: E.lerp(2.2, 0.3), alpha: E.fadeOut(0.7), life: final ? 3.5 : 2.4, e3: i * 7.7 });
  c.vfx.shape({ kind: Kind.Runes, layer: 'ground', flat: true, x, z, y: 0, w: E.lerp(18 * s, 36 * s, E.out), p1: 1, p2: 3, col: ICE, col2: VIOLET, inten: E.lerp(1.8, 0), alpha: E.fadeOut(0.5), life: 1.4 });
  c.vfx.shape({ kind: Kind.Beam, x, z, y: 2 * s, w: 100 * s, h: 5 * s, rot: Math.PI / 2, col: ICE, col2: BLUE, p2: 0.3, alpha: E.fadeOut(0.2), life: 0.15, inten: 0.8 });
  c.vfx.burst({ x, z, y: 0.3, n: final ? 22 : 10, speed: [1, 3.5 * s], up: [1, 4], life: [0.35, 0.8], size: [1, 3], colors: [WHITE, ICE, VIOLET], kind: 'star', gravity: 6, drag: 2, inten: 1.4 });
  c.vfx.burst({ x, z, y: 0.2, n: final ? 18 : 8, speed: [2, 5 * s], up: [0.5, 2], life: [0.15, 0.35], size: [1, 2], colors: [WHITE, CYAN], kind: 'spark', gravity: 4, drag: 3 });
  c.vfx.burst({ x, z, y: 0.15, n: final ? 10 : 4, speed: [0.4, 1.2], up: [0.2, 0.6], life: [0.5, 1], size: [3, 6], colors: [rgb('#3a3060'), rgb('#20183a')], kind: 'smoke', additive: false, drag: 3, radius: 0.2 });
  c.vfx.light({ x, z, y: 0.8, col: [0.6, 0.6, 1], r: 2.2 * s, i: E.lerp(final ? 1.1 : 0.55, 0), life: final ? 0.8 : 0.35 });
  c.dir.shake(final ? 7 : 2.5, final ? 0.5 : 0.16);
  c.dir.shock(x, z, final ? 1.4 : 0.55, final ? 190 : 150, final ? 0.6 : 0.4);
  c.sound('boom', final ? 1 : 0.4, final ? 0.6 : 1.3);
  c.sound('chime', final ? 0.7 : 0.45, NOTES[Math.min(NOTES.length - 1, i)]);
  if (final) {
    c.dir.flash([0.75, 0.8, 1], 0.3, 0.3);
    c.dir.hitstop(0.08);
    c.dir.slowmo(0.3, 0.45);
    c.dir.ca(1.2, 0.4);
    c.sound('holy', 0.8, 0.7);
  }
}

const fx: LegendaryFx = {
  assets: sheetAssets('star'),
  fx: { starfallStar: fallStar },
  start(c, e): Cinematic {
    const cue = new Cues();
    const uid = e.u;
    const team = c.team(uid);
    const p0 = c.pos(uid) ?? { x: 0, z: 2, y: 0 };
    const band = skyBand(c);
    live.active = true;
    live.team = team;
    live.riftY = band.mid;
    live.riftH = Math.max(12, Math.min(30, band.half - 4));
    live.open = 0;
    live.impacts = [];
    live.last = -1;
    live.clock = 0;
    const foes = aliveFoes(c, team);
    const fc = centroid(foes, { x: 0, z: team === 0 ? -2 : 2 });
    // motes spiralling into the hand
    const motes = Array.from({ length: 40 }, (_, i) => ({ a: hash(i, 1) * 6.283, r: 1.4 + hash(i, 2) * 1.6, d: hash(i, 3) * 0.7, y: hash(i, 4) * 2.2 }));
    let closeAt = -1;
    const epic = (EPIC = new Epic(c, e, { col: CYAN, col2: VIOLET, x: fc.x, z: fc.z, r: 3.2, rays: 0, invoke: 0, storm: { kind: 'star', colors: [WHITE, ICE, VIOLET], rise: -1.2, rate: 14 } }));
    let lastT = 0, fin = false;
    const cin: Cinematic = {
      dur: 9,
      update(c, t) {
        live.clock = t;
        epic.update(Math.max(0, t - lastT));
        lastT = t;
        if (!fin && closeAt > 0 && t > closeAt) { fin = true; epic.finale(); }
        cue.at(t, 0, 'hush', () => {
          c.dir.simSpeed(0);
          c.dir.letterbox(true);
          c.dir.darken(0.72, 0.7, 5.2, 1.0);
          c.dir.sky(rgb('#03041a'), rgb('#140c38'), rgb('#241c4a'), 1, 0.9, 5, 1.2);
          c.dir.tint([0.86, 0.9, 1.14], 0.8, 5, 1.1);
          c.dir.zoom(1.65, p0.x, p0.z, 0.6, 0.45, 0.6);
          c.sound('legendary', 0.9, 0.8);
          c.sound('dark', 0.5, 0.6);
          c.vfx.shape({ kind: Kind.Runes, layer: 'add', flat: true, follow: uid, x: 0, z: 0, y: 0.03, w: E.lerp(14, 58, E.out), p1: 1.6, p2: 4, col: ICE, col2: VIOLET, alpha: E.fadeInOut(0.1, 0.8), life: 2.6, inten: 1.6 });
          c.vfx.light({ follow: uid, x: 0, z: 0, y: 1.2, col: [0.6, 0.7, 1], r: 3, i: E.lerp(0.5, 2.2), life: 1.3 });
        });
        cue.at(t, 0.55, 'title', () => c.dir.title('REQUIEM OF FALLING STARS', 'the night sky answers', '#c4d2ff', 2.3));
        cue.at(t, 1.02, 'lance', () => {
          const h = c.point(uid, 'handR') ?? { ...p0, y: 1.2 };
          c.vfx.shape({ kind: Kind.Beam, x: h.x, z: h.z, y: h.y + 9, w: 450, h: 6, rot: Math.PI / 2, col: ICE, col2: VIOLET, p2: 0.5, alpha: E.fadeOut(0.3), life: 1.0, inten: 1.2 });
          c.vfx.shape({ kind: Kind.Sparkle, x: h.x, z: h.z, y: h.y, w: E.lerp(40, 8, E.out), col: WHITE, col2: CYAN, life: 0.45, inten: 1.5 });
          c.vfx.burst({ x: h.x, z: h.z, y: h.y, n: 24, speed: [0.2, 0.8], up: [3, 7], life: [0.4, 0.8], size: [1, 2], colors: [WHITE, ICE, VIOLET], kind: 'star', inten: 2 });
          c.dir.flash([0.7, 0.75, 1], 0.18, 0.2);
          c.sound('beam', 0.8, 0.55);
        });
        cue.at(t, RESUME, 'tear', () => {
          c.dir.simSpeed(1);
          c.dir.shake(4, 0.5);
          c.dir.flash([0.6, 0.45, 1], 0.25, 0.3);
          c.dir.ca(0.8, 0.5);
          c.sound('boom', 0.9, 0.45);
          c.sound('dark', 0.8, 0.5);
          c.sound('zap', 0.4, 0.5);
        });
        cue.at(t, RESUME + 1.2, 'slow', () => c.dir.slowmo(SLOW, 6));
        // rift opening / closing
        if (t >= RESUME) {
          const ko = E.outBack(seg(t, RESUME, RESUME + 0.55));
          const kc = closeAt > 0 ? 1 - E.in(seg(t, closeAt, closeAt + 0.7)) : 1;
          live.open = ko * kc;
        }
        if (closeAt < 0 && live.last >= 13) closeAt = t + 0.55;
        // safety: rain interrupted (battle ended / no foes) -> close anyway
        if (closeAt < 0 && t > 8.0) closeAt = t;
        if (closeAt > 0 && cin.dur > closeAt + 1.0) cin.dur = closeAt + 1.0;
        void fc;
      },
      draw(c, t, out) {
        const cam = c.cam;
        // gathering motes (hush)
        const p = c.pos(uid);
        const hand = c.point(uid, 'handR');
        if (p && t < RESUME + 0.1) {
          for (const m of motes) {
            const k = seg(t, m.d, m.d + 0.75);
            if (k <= 0 || k >= 1) continue;
            const r = m.r * (1 - E.in(k));
            const a = m.a + k * 2.5;
            const hx = hand?.x ?? p.x, hz = hand?.z ?? p.z, hy = hand?.y ?? 1.2;
            const x = hx + Math.cos(a) * r, z = hz + Math.sin(a) * r * 0.6, y = lerp(m.y, hy, E.in(k));
            const sx = cam.sx(x), sy = cam.sy(z, y);
            quad(out.add, sx, sy, 1, 1, k > 0.6 ? WHITE : ICE, cam.depth(z, 60), { inten: 2.5 });
            quad(out.add, sx - 1, sy, 1, 1, VIOLET, cam.depth(z, 60), { inten: 1.2 });
          }
          if (hand) {
            const g = seg(t, 0.2, 1.0);
            const w = Math.round(6 + g * 16 + Math.sin(t * 30) * 2);
            out.add.push({ i: { x: Math.round(cam.sx(hand.x) - w / 2), y: Math.round(cam.sy(hand.z, hand.y) - w / 2), w, h: w, kind: Kind.Sparkle, col: [1, 1, 1, 1], col2: [0.5, 0.6, 1, 1], depth: cam.depth(hand.z, 80), inten: 2 + g } });
            out.lights.push({ x: cam.sx(hand.x), y: cam.sy(hand.z), z: hand.y * PPU * HEIGHT + 8, r: 3 * PPU, col: [0.6, 0.7, 1], i: 1 + g * 1.5 });
          }
        }
        const curtainA = seg(t, 0.1, 1.0) * (closeAt > 0 ? 1 - seg(t, closeAt + 0.3, closeAt + 1.0) : 1);
        drawCurtain(c, out, curtainA, t);
        drawRift(c, out, live.open, t);
        // light spill from the tear onto the far half of the arena
        if (live.open > 0.05) out.lights.push({ x: cam.iw / 2, y: cam.sy(fc.z - 1.5), z: 120, r: 8 * PPU, col: [0.55, 0.5, 1], i: 0.35 * live.open });
        // constellation etched into the battlefield between impacts
        const fade = closeAt > 0 ? 1 - seg(t, closeAt, closeAt + 0.9) : 1;
        const im = live.impacts;
        for (let i = 0; i < im.length; i++) {
          const a = im[i];
          const ga = cam.sx(a.x), gb = cam.sy(a.z);
          const age = t - a.t;
          const pulse = Math.max(0, 1 - age * 1.5);
          quad(out.add, ga - 4, gb - 3, 9, 7, ICE, UNDER_UNITS, { kind: Kind.Sparkle, col2: VIOLET, inten: (1 + pulse * 2) * fade });
          if (i === 0) continue;
          const b = im[i - 1];
          const k = clamp01(age / 0.25);
          const bx = cam.sx(b.x), by = cam.sy(b.z);
          if (fade > 0.05) line(out.add, bx, by, lerp(bx, ga, k), lerp(by, gb, k), [0.45, 0.5, 1].map((v) => v * fade) as [number, number, number], UNDER_UNITS, { inten: 1.4 });
        }
      },
      end() {
        live.active = false;
        live.open = 0;
      },
    };
    return cin;
  },
};

export default fx;
