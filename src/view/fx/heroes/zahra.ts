/**
 * Zahra, Dunecaller — Sand.
 *  passive  Twin Spears: every 3rd throw a second javelin peels off toward a nearby foe
 *  attack   Javelin: a bronze javelin with a sand-dust wake
 *  ability  Sirocco Fan: three spinning javelins fan out in a sandstorm streak, chilling what they pierce
 *  special  Dune Collapse: the ground sinks into a whirling sand pit that drags enemies in and roots them,
 *           then erupts in a geyser of sand and stone
 */
import type { HeroFx, ProjDraw } from '../api';
import { Kind, E, hexc, mixc, DT, chest, pt, ring, puff, repeatFx, hexR, h1, put, type C3 } from './_kitB';

const G0: C3 = hexc('#fff4d2');
const G1: C3 = hexc('#ffd27a');
const G2: C3 = hexc('#e0962a');
const G3: C3 = hexc('#8a4a18');
const SAND: C3 = [0.86, 0.72, 0.5];
const BRONZE: C3 = hexc('#c88a3a');
const TEAL: C3 = hexc('#4ae0d0');

function trail(p: { mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

function drawJavelin(out: Parameters<ProjDraw['fly']>[3], x: number, z: number, y: number, ang: number, len: number, glow: number) {
  put(out, 'fx', Kind.Beam, x, z, y, len, 3, BRONZE, G3, { rot: ang, p2: 0, inten: 1.0, bias: 3 });
  const hx = x + Math.cos(ang) * len * 0.5 / 30, hy = y - Math.sin(ang) * len * 0.5 / 30 * 0.8;
  put(out, 'add', Kind.Sparkle, hx, z + 0.01, hy, 7, 7, G0, G1, { rot: ang, inten: 1.4 * glow, bias: 4 });
  put(out, 'add', Kind.Glow, x, z, y, len * 0.9, 10, G1, G2, { rot: ang, p1: 1.6, inten: 0.35 * glow, bias: 2 });
}

const jav = (big: boolean): ProjDraw => ({
  arc: big ? 0.5 : 0.35,
  fly(c, p, dt, out) {
    drawJavelin(out, p.x, p.z, p.y, p.ang, big ? 30 : 24, big ? 1.4 : 1);
    trail(p, dt, 0.03, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.3], up: [-0.2, 0.2], life: [0.25, 0.45], size: [2, 3], colors: [SAND, mixc(SAND, G3, 0.4)], kind: 'smoke', additive: false, drag: 3 }));
  },
  land(c, p) {
    c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 5, speed: [0.8, 2], up: [0.5, 1.5], life: [0.2, 0.4], size: [1, 2], colors: [G0, G1, SAND], kind: 'square', gravity: 6, inten: 1.2 });
  },
});

const fx: HeroFx = {
  projectiles: { javelin: jav(false), javelinTwin: jav(true) },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      if (e.variant) {
        const h = pt(c, e.u, 'tip');
        if (h) c.vfx.shape({ kind: Kind.Glow, x: h.x, z: h.z + 0.02, y: h.y, w: E.lerp(4, 14, E.in), col: G1, col2: G2, life: wind, inten: 0.6 });
      }
      return;
    }
    if (e.slot === 'cast') {
      // sand lifts and spirals around her hands
      repeatFx(c, wind, 0.04, (i) => {
        const a = i * 1.3;
        c.vfx.burst({ x: p.x + Math.cos(a) * 0.7, z: p.z + Math.sin(a) * 0.5, y: 0.2, n: 1, speed: [0.8, 1.3], dir: a + 2.2, spread: 0.1, up: [1, 1.8], life: [0.3, 0.5], size: [1, 2], colors: [G0, G1, SAND], kind: 'square', swirl: 3, inten: 1.0 });
      });
      c.sound('whoosh', 0.3, 0.9);
      return;
    }
    c.vfx.shape({ kind: Kind.Runes, follow: e.u, x: 0, z: 0.02, y: 0.04, flat: true, w: E.lerp(20, 80, E.out), rot: (k) => k * 4, p1: 0, p2: 3, col: G1, col2: G3, alpha: E.fadeInOut(0.2, 0.8), life: wind, inten: 0.9 });
    repeatFx(c, wind, 0.05, () => puff(c, p.x, p.z, 1, SAND, [3, 5], { speed: [0.6, 1.2], radius: 0.8 }));
    c.sound('charge', 0.35, 0.9);
  },

  impact(c, e) {
    if (e.slot === 'attack') c.sound('shoot', 0.25, 1.1 + h1(e.t) * 0.2);
    else if (e.slot === 'cast') c.sound('whoosh', 0.45, 1.2);
  },

  fx: {
    sandJavelin(c, e) {
      const sx = e.x, sz = e.z, tx = e.data.tx, tz = e.data.tz;
      const len = Math.hypot(tx - sx, tz - sz);
      const dur = len / 13;
      const delay = (e.data.i ?? 0) * 0.03;
      let t = -delay;
      c.vfx.run({
        life: dur + delay,
        update: (dt) => {
          t += dt;
          if (t < 0) return;
          const k = t / dur;
          const x = sx + (tx - sx) * k, z = sz + (tz - sz) * k;
          c.vfx.burst({ x, z, y: 1, n: 1, speed: [0.2, 0.6], up: [-0.1, 0.3], life: [0.3, 0.5], size: [3, 5], colors: [SAND, mixc(SAND, G3, 0.3)], kind: 'smoke', additive: false, drag: 2, swirl: 2 });
          if (h1(t * 50) > 0.5) c.vfx.burst({ x, z, y: 1, n: 1, speed: [0.5, 1.2], up: [0, 0.6], life: [0.2, 0.3], size: [1, 1], colors: [G0, TEAL], kind: 'spark', inten: 1.4 });
        },
        draw: (out) => {
          if (t < 0) return;
          const k = Math.min(1, t / dur);
          const x = sx + (tx - sx) * k, z = sz + (tz - sz) * k;
          const ang = Math.atan2((tz - sz) * 0.766, tx - sx);
          drawJavelin(out, x, z, 1, ang, 34, 1.6);
          put(out, 'add', Kind.Vortex, x, z + 0.01, 1, 22, 10, G1, G3, { rot: t * 30, p1: 2, p2: 0.4, a: 0.7, inten: 0.8, bias: 2 });
        },
      });
    },

    duneCollapse(c, e) {
      const x = e.x, z = e.z, dur = e.data.dur ?? 1.5;
      const R = hexR(e.data.r ?? 2) * 60;
      c.dir.shake(2, dur);
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: R * 1.2, p1: 10, p2: 1, col: G2, col2: G3, inten: E.lerp(0.6, 1.2), alpha: E.fadeOut(0.3), life: dur + 0.8, e3: x * 3 + z, depthBias: 5 });
      c.vfx.shape({ kind: Kind.Vortex, layer: 'add', flat: true, x, z, y: 0.02, w: E.lerp(R * 0.5, R * 1.05, E.out), rot: (k) => -k * 10, p1: 6, p2: 0.4, col: G1, col2: G3, alpha: (k) => 0.45 * E.fadeInOut(0.15, 0.85)(k), life: dur, inten: 0.6, depthBias: -20 });
      c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, x, z, y: 0, w: E.lerp(R * 0.3, R * 0.8, E.out), p1: 2, col: G3, col2: hexc('#3a200c'), alpha: E.fadeInOut(0.2, 0.8), life: dur + 0.2, depthBias: 3 });
      let t = 0;
      c.vfx.run({
        life: dur,
        update: (dt) => {
          t += dt;
          const a = t * 7 + h1(t * 9) * 6.28;
          const r = R / 60 * (0.9 - 0.3 * h1(t * 3));
          c.vfx.burst({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.7, y: 0.1, n: 1, speed: [1.2, 1.8], dir: a + Math.PI * 0.8, spread: 0.1, up: [0, 0.4], life: [0.4, 0.7], size: [3, 6], colors: [SAND, mixc(SAND, G3, 0.5)], kind: 'smoke', additive: false, swirl: -3, drag: 1 });
        },
      });
      c.sound('quake', 0.5, 1.2);
      c.sound('whoosh', 0.4, 0.6);
    },

    duneBurst(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 2) * 60;
      c.dir.hitstop(0.05);
      c.dir.shake(4, 0.25);
      c.dir.shock(x, z, 0.8, 150, 0.45);
      ring(c, x, z, G0, G2, R * 1.4, 0.4, { thick: 0.16, inten: 1.2 });
      c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x, z: z + 0.03, y: (k) => 0.6 + k * 1.3, w: E.lerp(30, 60, E.out), h: E.lerp(40, 110, E.out), col: G1, col2: G3, alpha: E.fadeOut(0.4), life: 0.6, inten: 0.8, e3: 5 });
      c.vfx.burst({ x, z, y: 0.3, n: 14, speed: [1.5, 3.5], up: [3, 6], life: [0.6, 1.0], size: [1, 3], colors: [BRONZE, G3, SAND], kind: 'shard', gravity: 11, additive: false, radius: 0.5 });
      c.vfx.burst({ x, z, y: 0.4, n: 20, speed: [1.5, 4], up: [1, 4], life: [0.3, 0.6], size: [1, 2], colors: [G0, G1, TEAL], kind: 'spark', gravity: 4, inten: 1.5, radius: 0.4 });
      puff(c, x, z, 16, SAND, [6, 12], { y: 0.5, speed: [1.5, 3.5], up: [0.8, 2], radius: 0.8, life: [0.6, 1.1] });
      c.vfx.light({ x, z: z + 0.5, y: 0.5, col: G1, r: 3, i: E.lerp(0.7, 0), life: 0.5 });
      c.sound('boom', 0.7, 0.9);
      c.sound('quake', 0.5, 0.8);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t || e.dtype !== 'phys') return false;
    c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 20 : 12, 2, E.out), col: G0, col2: G1, life: 0.12, inten: 1.5, depthBias: 220 });
    puff(c, t.x, t.z, 2, SAND, [2, 4], { y: t.y, speed: [0.4, 1] });
    c.sound(e.crit ? 'crit' : 'arrowhit', e.crit ? 0.4 : 0.22, 1.1 + h1(e.t) * 0.2);
    return true;
  },
  // the dune wind never quite drops: grains of sand skitter off her heels
  idle(c, uid, dt) {
    const acc = (idleT.get(uid) ?? 0) + dt;
    if (acc < 0.5) { idleT.set(uid, acc); return; }
    idleT.set(uid, h1(acc * 53 + uid) * 0.2);
    const q = c.point(uid, h1(uid + acc * 7) < 0.5 ? 'footL' : 'footR');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y + 0.04, n: 2, speed: [0.5, 1.1], up: [0.1, 0.4], dir: 0, spread: 0.5, life: [0.35, 0.6], size: [1, 1], colors: [SAND, G1, G2], kind: 'square', gravity: 2, drag: 1.5, additive: false });
  },
};

const idleT = new Map<number, number>();

export default fx;
