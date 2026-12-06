/**
 * Pip, Sparkwhistle — Spark.
 *  passive  Overclock: every 4th attack lobs a sticky bomb that pulses red, then bursts in 1 hex
 *  attack   Pocket Bomb: a high-lobbed iron bomb with a spitting fuse and a smoke wake
 *  ability  Clockwork Barrage: gears spin up on his backpack, then 3 bombs volley out in a rhythm; the last one
 *           lands as a stunning electric blast
 *  special  Big Boom Contraption: a huge brass bomb arcs onto the target group, sits ticking inside a warning
 *           ring (faster and faster), then a full-screen blast: flash, hitstop, double shock, fire column,
 *           mushroom of smoke, sparks and debris flung outward
 */
import type { HeroFx, ProjDraw } from '../api';
import {
  Kind, E, hexc, DT, chest, pt, ring, puff, repeatFx, converge, hexR, h1, put, after,
  type C3, type FxCtx, type P3,
} from './_kitB';

const Y0: C3 = hexc('#fff6c8');
const Y1: C3 = hexc('#ffd23a');
const O1: C3 = hexc('#ff8a2a');
const O2: C3 = hexc('#d0401a');
const R0: C3 = hexc('#5a1408');
const IRON: C3 = hexc('#2c2a36');
const IRON2: C3 = hexc('#5a5870');
const BRASS: C3 = hexc('#c89a3a');
const BRASS2: C3 = hexc('#6a4a18');
const ZAP: C3 = hexc('#9ef0ff');
const ZAP2: C3 = hexc('#3a8cff');
const SMOKE: C3 = hexc('#4a4450');
const SMOKE2: C3 = hexc('#26222a');

function trail(p: { mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

/** a fizzing bomb body with a sparking fuse */
function bombBody(out: Parameters<NonNullable<ProjDraw['fly']>>[3], p: P3 & { id: number }, t: number, size: number, body: C3, body2: C3) {
  put(out, 'fx', Kind.Orb, p.x, p.z, p.y, size, size, body2, body, { inten: 1.0, bias: 2 });
  const fx = p.x + size * 0.012, fy = p.y + size * 0.022;
  const flick = 0.7 + 0.3 * Math.sin(t * 60 + p.id);
  put(out, 'add', Kind.Sparkle, fx, p.z + 0.01, fy, 7 * flick, 7 * flick, Y0, O1, { rot: t * 20, inten: 1.6, bias: 3 });
  put(out, 'add', Kind.Glow, fx, p.z, fy, 12, 12, Y1, O2, { p1: 1.8, inten: 0.5, bias: 3 });
}

function blast(c: FxCtx, x: number, z: number, r: number, big: boolean, zap = false) {
  const px = r * 60;
  const A = zap ? ZAP : Y1, B = zap ? ZAP2 : O2;
  c.vfx.shape({ kind: Kind.Glow, x, z, y: 0.4, w: E.lerp(px * 0.3, px * 0.9, E.out), col: Y0, col2: B, alpha: E.fadeOut(0.12), life: 0.18, inten: 0.6 });
  c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x, z: z + 0.02, y: (k) => 0.3 + k * 0.45, w: E.lerp(px * 0.3, px * 0.6, E.out), h: E.lerp(px * 0.4, px * 0.85, E.out), col: zap ? ZAP : Y1, col2: zap ? ZAP2 : O2, alpha: E.fadeOut(0.3), life: 0.38, inten: 1.0, e3: x * 3 + z });
  c.vfx.shape({ kind: Kind.Sparkle, x, z: z + 0.05, y: 0.45, w: E.lerp(px * 0.9, 4, E.out), col: Y0, col2: A, life: 0.14, inten: 1.6 });
  ring(c, x, z, A, B, px * 1.15, 0.3, { thick: 0.2, inten: 0.9 });
  c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, x, z, y: 0, w: px * 0.6, p1: 3, col: hexc('#1e1a1c'), col2: hexc('#3a2a24'), alpha: E.fadeOut(0.5), life: big ? 2 : 1.2, depthBias: 4 });
  c.vfx.burst({ x, z, y: 0.4, n: big ? 16 : 9, speed: [1.5, 3.8], up: [0.5, 3], life: [0.2, 0.45], size: [1, 2], colors: [Y0, A, B], kind: 'spark', gravity: 5, inten: 1.6 });
  c.vfx.burst({ x, z, y: 0.3, n: big ? 6 : 3, speed: [1, 2.5], up: [2, 4], life: [0.5, 0.8], size: [1, 2], colors: [IRON2, IRON], kind: 'shard', gravity: 10, additive: false });
  if (zap) for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + h1(x + i) * 1.5;
    c.vfx.shape({ kind: Kind.Lightning, x: x + Math.cos(a) * r * 0.4, z: z + Math.sin(a) * r * 0.3, y: 0.4, w: px * 0.8, h: 10, rot: a, col: ZAP, col2: ZAP2, p1: 3, alpha: E.fadeOut(0.3), life: 0.22, delay: i * 0.03, inten: 1.6, e3: i * 7.1 + x });
  }
  puff(c, x, z, big ? 7 : 4, [0.4, 0.37, 0.4], [4, 8], { y: 0.5, speed: [0.5, 1.4], up: [0.4, 1.1], delay: 0.06 });
  c.vfx.light({ x, z: z + 0.5, y: 0.4, col: zap ? ZAP : O1, r: r + 1.4, i: E.lerp(big ? 0.9 : 0.6, 0), life: 0.35 });
  c.dir.shake(big ? 2.4 : 1.1, big ? 0.14 : 0.08);
  c.sound('boom', big ? 0.5 : 0.3, big ? 1.25 : 1.7);
}

const lob = (size: number, every: number, body: C3, body2: C3, glow?: C3): ProjDraw => ({
  arc: size > 14 ? 1.6 : 1.0,
  fly(c, p, dt, out) {
    bombBody(out, { x: p.x, z: p.z, y: p.y, id: p.id }, c.time, size, body, body2);
    if (glow) {
      const pulse = 0.5 + 0.5 * Math.sin(c.time * 30);
      put(out, 'add', Kind.Glow, p.x, p.z, p.y, size * 2, size * 2, glow, O2, { p1: 1.6, inten: 0.3 + 0.5 * pulse, bias: 1 });
    }
    trail(p, dt, every, () => {
      c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.15], up: [0.1, 0.4], life: [0.35, 0.6], size: [2, 4], colors: [SMOKE, SMOKE2], kind: 'smoke', additive: false, drag: 2 });
      c.vfx.burst({ x: p.x, z: p.z, y: p.y + 0.15, n: 1, speed: [0.2, 0.8], up: [0.3, 1], life: [0.12, 0.25], size: [1, 1], colors: [Y0, Y1, O1], kind: 'spark', gravity: 3, inten: 1.6 });
    });
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: O1, r: 1, i: 0.4, life: dt * 1.01 });
  },
  land() { /* blasts are sim fx events */ },
});

const bomb = lob(8, 0.035, IRON, IRON2);
const stickyBomb = lob(10, 0.03, IRON, IRON2, hexc('#ff4a3a'));
const barrageBomb = lob(9, 0.03, BRASS2, BRASS);
const bigBomb: ProjDraw = {
  arc: 2.2,
  fly(c, p, dt, out) {
    const spin = c.time * 6;
    bombBody(out, { x: p.x, z: p.z, y: p.y, id: p.id }, c.time, 26, BRASS2, BRASS);
    put(out, 'add', Kind.Runes, p.x, p.z + 0.01, p.y, 34, 34, Y1, O2, { p1: 0, p2: 3, rot: spin, inten: 0.8, bias: 3 });
    trail(p, dt, 0.02, () => {
      c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.2], up: [0.1, 0.4], life: [0.5, 0.8], size: [4, 7], colors: [SMOKE, SMOKE2], kind: 'smoke', additive: false, drag: 2 });
      c.vfx.burst({ x: p.x, z: p.z, y: p.y + 0.3, n: 2, speed: [0.3, 1.2], up: [0.3, 1.4], life: [0.15, 0.3], size: [1, 2], colors: [Y0, Y1, O1], kind: 'spark', gravity: 3, inten: 1.6 });
    });
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: Y1, r: 1.8, i: 0.5, life: dt * 1.01 });
  },
  land(c, p) {
    c.dir.shake(1.5, 0.1);
    puff(c, p.x, p.z, 6, [0.5, 0.46, 0.44], [4, 7], { speed: [0.8, 1.8] });
    c.sound('hit', 0.5, 0.6);
  },
};

const fuses = new Map<string, number>();

const fx: HeroFx = {
  projectiles: { bomb, stickyBomb, barrageBomb, bigBomb },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      const h = pt(c, e.u, 'handR') ?? { ...p, y: 0.8 };
      c.vfx.burst({ x: h.x, z: h.z, y: h.y + 0.1, n: e.variant ? 5 : 2, speed: [0.2, 0.8], up: [0.4, 1.2], life: [0.15, 0.3], size: [1, 1], colors: [Y0, Y1, O1], kind: 'spark', gravity: 3, inten: 1.6, delay: wind * 0.4 });
      return;
    }
    if (e.slot === 'cast') {
      // backpack gears whirr up: spinning gear sigils + sparks
      for (let i = 0; i < 2; i++) {
        c.vfx.shape({ kind: Kind.Runes, follow: e.u, x: i ? 0.18 : -0.16, z: 0.08, y: 1.05 + i * 0.25, w: E.lerp(4, 16 - i * 4, E.outBack), rot: (k) => (i ? -1 : 1) * k * 18, p1: 0, p2: 2, col: BRASS, col2: BRASS2, alpha: E.fadeOut(0.8), life: wind + 0.2, inten: 1.0 });
      }
      repeatFx(c, wind, 0.06, () => c.vfx.burst({ follow: e.u, x: 0, z: 0.1, y: 1.2, n: 1, speed: [0.5, 1.4], up: [0.6, 1.6], life: [0.15, 0.3], size: [1, 1], colors: [Y0, Y1, O1], kind: 'spark', gravity: 4, inten: 1.6 }));
      c.sound('charge', 0.3, 1.8);
      return;
    }
    // special: Pip hauls out the contraption — a brass glow grows over his head
    const h = c.point(e.u, 'head') ?? { ...p, y: 1.2 };
    c.vfx.shape({ kind: Kind.Orb, follow: e.u, x: 0, z: 0.03, y: h.y - p.y + 0.6, w: E.lerp(4, 22, E.outBack), col: BRASS, col2: BRASS2, life: wind, inten: 1.0 });
    c.vfx.shape({ kind: Kind.Runes, follow: e.u, x: 0, z: 0.04, y: h.y - p.y + 0.6, w: E.lerp(8, 36, E.outBack), rot: (k) => k * 8, p1: 0, p2: 3, col: Y1, col2: O2, alpha: E.fadeOut(0.85), life: wind, inten: 0.9 });
    converge(c, p.x, p.z, h.y + 0.6, 1.2, 12, wind, [Y0, Y1, O1], { kind: 'spark', size: [1, 2], swirl: 0.6, inten: 1.6, seed: e.t });
    c.sound('charge', 0.45, 1.2);
  },

  impact(c, e) {
    if (e.slot === 'attack') { c.sound('shoot', 0.25, 1.5 + h1(e.t) * 0.2); return; }
    if (e.slot === 'cast') c.sound('whoosh', 0.35, 1.6);
    if (e.slot === 'special') c.sound('whoosh', 0.55, 0.7);
  },

  fx: {
    bombBlast(c, e) {
      blast(c, e.x, e.z, hexR(e.data.r ?? 1) * 0.75, !!e.data.big, !!e.data.big);
      if (e.data.big) c.dir.hitstop(0.04);
    },

    bigBombFuse(c, e) {
      const fuse = e.data.fuse ?? 1;
      const R = hexR(e.data.r ?? 2) * 60;
      const key = e.x.toFixed(2) + e.z.toFixed(2);
      fuses.set(key, c.time);
      // warning ring that tightens and blinks faster
      c.vfx.shape({ kind: Kind.Ring, flat: true, x: e.x, z: e.z, y: 0.03, w: R, p1: 1, p2: (k) => 0.5 + 0.45 * Math.sin(k * k * 70), col: hexc('#ff4a3a'), col2: R0, life: fuse, inten: 1.0 });
      c.vfx.shape({ kind: Kind.Glow, flat: true, x: e.x, z: e.z, y: 0.02, w: R * 1.1, col: O2, col2: R0, p1: 1.2, alpha: (k) => 0.3 + 0.5 * k, life: fuse, inten: 0.5, depthBias: -30 });
      let t = 0;
      c.vfx.run({
        life: fuse,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const k = t / fuse;
          const wob = Math.sin(t * (20 + k * 60)) * 0.04 * k;
          // sits just in front of the group it landed in, so the bodies around it never hide the ticking bomb
          bombBody(out, { x: e.x + wob, z: e.z + 0.32, y: 0.3, id: 7 }, c.time, 28 + k * 4, BRASS2, BRASS);
          put(out, 'add', Kind.Glow, e.x, e.z + 0.32, 0.33, 50, 50, hexc('#ff4a3a'), R0, { p1: 1.6, inten: 0.2 + 0.6 * Math.max(0, Math.sin(t * (10 + k * 40))), bias: 1 });
        },
      });
      repeatFx(c, fuse, 0.25, (i) => c.sound('hit', 0.2, 2 + i * 0.1));
    },

    bigBoom(c, e) {
      const x = e.x, z = e.z;
      const R = hexR(e.data.r ?? 2);
      const px = R * 60;
      c.dir.hitstop(0.08);
      c.dir.flash(Y0, 0.18, 0.18);
      c.dir.shake(6, 0.4);
      c.dir.shock(x, z, 1.2, 200, 0.6);
      c.dir.ca(0.5, 0.25);
      c.vfx.shape({ kind: Kind.Glow, x, z, y: 0.6, w: E.lerp(60, px * 1.1, E.out), col: Y0, col2: O2, alpha: E.fadeOut(0.1), life: 0.2, inten: 0.5 });
      ring(c, x, z, Y1, O2, px * 1.3, 0.4, { thick: 0.14, inten: 1.1 });
      ring(c, x, z, O1, R0, px * 1.05, 0.55, { thick: 0.3, inten: 1.0, delay: 0.06 });
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2, r = 0.4 + h1(i * 3) * 0.6;
        c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.7, y: (k) => 0.4 + k * (0.7 + h1(i) * 0.6), w: E.lerp(16, 32, E.out), h: E.lerp(20, 44, E.out), col: i % 2 ? Y1 : O1, col2: O2, alpha: E.fadeOut(0.3), life: 0.55 + h1(i * 7) * 0.25, delay: i * 0.02, inten: 1.0, e3: i * 2.3 });
      }
      c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x, z: z + 0.05, y: (k) => 0.8 + k * 1.5, w: E.lerp(26, 48, E.out), h: E.lerp(40, 70, E.out), col: Y1, col2: O2, alpha: E.fadeOut(0.3), life: 0.65, inten: 1.0, e3: 3 });
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: px * 1.1, p1: 14, p2: 1, col: O1, col2: R0, inten: E.lerp(1.3, 0), alpha: E.fadeOut(0.6), life: 2.4, e3: x * 5 + z, depthBias: 5 });
      c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, x, z, y: 0, w: px * 0.6, p1: 3, col: hexc('#1a1618'), col2: hexc('#3a2a24'), alpha: E.fadeOut(0.7), life: 3, depthBias: 4 });
      // gears and springs fly everywhere
      c.vfx.burst({ x, z, y: 0.5, n: 16, speed: [2, 4.5], up: [2.5, 6], life: [0.6, 1.1], size: [1, 3], colors: [BRASS, BRASS2], kind: 'shard', gravity: 11, additive: false, radius: 0.3 });
      c.vfx.burst({ x, z, y: 0.5, n: 30, speed: [2.5, 6.5], up: [0, 4], life: [0.25, 0.55], size: [1, 2], colors: [Y0, Y1, O1], kind: 'spark', gravity: 6, inten: 1.7, radius: 0.3 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + 0.4;
        c.vfx.shape({ kind: Kind.Lightning, x: x + Math.cos(a) * 0.5, z: z + Math.sin(a) * 0.4, y: 0.5, w: px * 1.1, h: 12, rot: a, col: ZAP, col2: ZAP2, p1: 4, alpha: E.fadeOut(0.3), life: 0.3, delay: 0.04 + i * 0.03, inten: 1.5, e3: i * 9.3 });
      }
      puff(c, x, z, 16, [0.4, 0.36, 0.38], [6, 13], { y: 0.6, speed: [1, 3], up: [0.6, 1.6], radius: 0.6, life: [0.8, 1.4] });
      after(c, 0.12, () => puff(c, x, z, 8, [0.3, 0.27, 0.3], [9, 15], { y: 1.6, speed: [0.3, 1], up: [0.6, 1.2], radius: 0.3, life: [1, 1.6] }));
      c.vfx.light({ x, z: z + 0.8, y: 0.6, col: O1, r: R + 3, i: E.lerp(0.9, 0), life: 0.6 });
      c.sound('boom', 1.0, 0.75);
      c.sound('quake', 0.6, 1.1);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    if (e.dtype === 'magic') return false;
    c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 20 : 12, 2, E.out), col: Y0, col2: O1, life: 0.12, inten: 1.5, depthBias: 220 });
    c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: e.crit ? 8 : 4, speed: [1, 2.6], up: [0, 2], life: [0.15, 0.3], size: [1, 2], colors: [Y0, Y1, O1], kind: 'spark', gravity: 4, inten: 1.6 });
    puff(c, t.x, t.z, 2, [0.4, 0.37, 0.4], [3, 5], { y: t.y, speed: [0.2, 0.6] });
    c.sound(e.crit ? 'crit' : 'hit', e.crit ? 0.45 : 0.22, 1.3 + h1(e.t) * 0.3);
    return true;
  },

  idle(c, uid, dt) {
    // a wisp of steam from the backpack chimney now and then
    const acc = (steamT.get(uid) ?? 0) + dt;
    if (acc < 0.35) { steamT.set(uid, acc); return; }
    steamT.set(uid, 0);
    const q = c.point(uid, 'pack') ?? c.point(uid, 'head');
    if (!q) return;
    c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y + 0.15, n: 1, speed: [0, 0.1], up: [0.4, 0.7], life: [0.5, 0.8], size: [2, 3], colors: [hexc('#b8b0b8'), hexc('#6a6470')], kind: 'smoke', additive: false, drag: 1 });
  },
};

const steamT = new Map<number, number>();

export default fx;
