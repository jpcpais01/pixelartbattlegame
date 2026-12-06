/**
 * Gorrum, Ironbelly — Steam.
 *  passive  Riveted Plates: every attack bolts on more plating; every 4 stacks a burst of steam vents
 *           from the chimney and plates flash
 *  attack   Steam Cannon: a glowing shell with a steam wake that bursts on impact and splashes a neighbour
 *  ability  Mortar Volley: chimney belches smoke, three shells arc high into the backline and explode
 *  special  Siege Cannon: he plants, the barrel glows white hot, then a massive shot tears a straight
 *           line across the board, scorching the ground and blasting everyone in its path back
 */
import type { HeroFx, ProjDraw } from '../api';
import { Kind, E, hexc, mixc, DT, chest, pt, ring, puff, repeatFx, hexR, h1, put, beam, type C3, type FxCtx, type P3 } from './_kitB';

const F0: C3 = hexc('#fff6d8');
const F1: C3 = hexc('#ffc84a');
const F2: C3 = hexc('#ff7a2a');
const F3: C3 = hexc('#8a2a0a');
const STEAM: C3 = [0.86, 0.86, 0.88];
const SOOT: C3 = [0.3, 0.28, 0.3];
const IRON: C3 = hexc('#3a3a48');
const COPPER: C3 = hexc('#c8763a');

function trail(p: { mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

function burst(c: FxCtx, x: number, z: number, y: number, R: number, big: boolean) {
  c.vfx.shape({ kind: Kind.Glow, x, z, y, w: E.lerp(R * 0.3, R, E.out), col: F0, col2: F2, alpha: E.fadeOut(0.12), life: 0.2, inten: 0.6 });
  c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x, z: z + 0.02, y: (k) => y + k * 0.4, w: E.lerp(R * 0.25, R * 0.5, E.out), h: E.lerp(R * 0.3, R * 0.7, E.out), col: F1, col2: F3, alpha: E.fadeOut(0.3), life: 0.35, inten: 1.0, e3: x * 3 + z });
  c.vfx.burst({ x, z, y, n: big ? 14 : 6, speed: [1.5, 3.5], up: [0.5, 3], life: [0.2, 0.45], size: [1, 2], colors: [F0, F1, F2], kind: 'spark', gravity: 5, inten: 1.6 });
  puff(c, x, z, big ? 8 : 3, STEAM, [4, 8], { y, speed: [0.5, 1.5], up: [0.4, 1.2] });
  if (big) {
    ring(c, x, z, F1, F3, R * 1.2, 0.35, { thick: 0.2 });
    c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: R, p1: 8, p2: 1, col: F2, col2: F3, inten: E.lerp(1.2, 0), alpha: E.fadeOut(0.6), life: 1.8, e3: x * 5 + z, depthBias: 5 });
  }
  c.vfx.light({ x, z: z + 0.3, y, col: F2, r: big ? 2.6 : 1.4, i: E.lerp(big ? 0.8 : 0.5, 0), life: 0.3 });
}

const shell = (size: number, arc: number): ProjDraw => ({
  arc,
  fly(c, p, dt, out) {
    put(out, 'fx', Kind.Orb, p.x, p.z, p.y, size, size, IRON, COPPER, { inten: 1.0, bias: 2 });
    put(out, 'add', Kind.Glow, p.x, p.z, p.y, size * 2.2, size * 2.2, F1, F3, { p1: 1.6, inten: 0.6, bias: 1 });
    trail(p, dt, 0.03, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.2], up: [0.1, 0.4], life: [0.4, 0.7], size: [2, 4], colors: [STEAM, mixc(STEAM, SOOT, 0.4)], kind: 'smoke', additive: false, drag: 2 }));
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: F2, r: 0.9, i: 0.35, life: dt * 1.01 });
  },
});

const fx: HeroFx = {
  projectiles: { steamShell: shell(7, 0.3), mortar: shell(11, 2.2) },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    const muzzle = pt(c, e.u, 'tip');
    if (e.slot === 'attack') {
      if (muzzle) c.vfx.shape({ kind: Kind.Glow, x: muzzle.x, z: muzzle.z + 0.02, y: muzzle.y, w: E.lerp(3, 12, E.in), col: F1, col2: F3, life: wind, inten: 0.6 });
      return;
    }
    const ch = pt(c, e.u, 'chimney');
    if (e.slot === 'cast') {
      if (ch) repeatFx(c, wind, 0.05, () => c.vfx.burst({ x: ch.x, z: ch.z + 0.02, y: ch.y + 0.1, n: 1, speed: [0, 0.2], up: [0.8, 1.4], life: [0.5, 0.8], size: [3, 6], colors: [SOOT, STEAM], kind: 'smoke', additive: false, drag: 1 }));
      c.sound('charge', 0.3, 0.8);
      return;
    }
    // special: planting, the barrel heats from red to white
    if (muzzle) {
      c.vfx.shape({ kind: Kind.Glow, x: muzzle.x, z: muzzle.z + 0.03, y: muzzle.y, w: E.lerp(4, 40, E.in), col: (k) => mixc(F2, F0, k), col2: F3, life: wind, inten: 1.0 });
      repeatFx(c, wind, 0.04, () => c.vfx.burst({ x: muzzle.x, z: muzzle.z, y: muzzle.y, n: 1, speed: [0.3, 1], up: [0.5, 1.5], life: [0.2, 0.4], size: [1, 1], colors: [F0, F1], kind: 'spark', gravity: 3, inten: 1.6 }));
    }
    repeatFx(c, wind, 0.06, () => puff(c, p.x, p.z, 1, STEAM, [4, 7], { speed: [0.5, 1.2], radius: 0.4 }));
    c.dir.shake(0.6, wind);
    c.sound('charge', 0.45, 0.6);
  },

  impact(c, e) {
    const muzzle = pt(c, e.u, 'tip');
    if (e.slot === 'attack') {
      if (muzzle) {
        c.vfx.shape({ kind: Kind.Sparkle, x: muzzle.x, z: muzzle.z + 0.03, y: muzzle.y, w: E.lerp(16, 3, E.out), col: F0, col2: F1, life: 0.1, inten: 1.6 });
        puff(c, muzzle.x, muzzle.z, 2, STEAM, [3, 5], { y: muzzle.y, speed: [0.3, 0.8] });
      }
      c.sound('boom', 0.18, 2.2 + h1(e.t) * 0.2);
    }
  },

  fx: {
    gorrumPlate(c, e) {
      const ch = pt(c, e.u, 'chimney') ?? pt(c, e.u, 'head');
      const p = c.pos(e.u);
      if (!p) return;
      c.vfx.shape({ kind: Kind.Glow, follow: e.u, x: 0, z: 0.02, y: 0.8, w: E.lerp(30, 56, E.out), col: COPPER, col2: F3, alpha: E.fadeOut(0.3), life: 0.4, inten: 0.6 });
      if (ch) puff(c, ch.x, ch.z, 5, STEAM, [4, 8], { y: ch.y + 0.1, speed: [0.3, 0.8], up: [1, 2] });
      c.sound('clang', 0.3, 0.8);
    },

    shellBurst(c, e) {
      burst(c, e.x, e.z, 0.6, 34, false);
    },

    mortarLaunch(c, e) {
      const ch = pt(c, e.u, 'tip');
      if (!ch) return;
      puff(c, ch.x, ch.z, 6, SOOT, [4, 8], { y: ch.y, speed: [0.4, 1.2], up: [0.6, 1.4] });
      c.sound('boom', 0.35, 1.2);
    },

    mortarBlast(c, e) {
      burst(c, e.x, e.z, 0.4, hexR(e.data.r ?? 1) * 60, true);
      c.dir.shake(1.6, 0.1);
      c.sound('boom', 0.45, 1.0 + h1(e.t) * 0.2);
    },

    siegeCannon(c, e) {
      const m = pt(c, e.u, 'tip') ?? { x: e.x, z: e.z, y: 0.8 };
      const end: P3 = { x: e.data.tx, z: e.data.tz, y: 0.7 };
      c.dir.hitstop(0.07);
      c.dir.shake(6, 0.4);
      c.dir.flash(F0, 0.15, 0.15);
      c.dir.ca(0.5, 0.25);
      c.dir.speedLines(0.8, 0.3, end.x, end.z);
      beam(c, m, end, { col: F0, col2: F1, h: E.lerp(26, 2, E.in), life: 0.4, inten: 2.0, pad: 20 });
      beam(c, m, end, { col: F1, col2: F3, h: E.lerp(50, 6, E.in), life: 0.5, inten: 0.8, noise: 0.8, pad: 30 });
      beam(c, { ...m, y: 0.03 }, { ...end, y: 0.03 }, { col: F3, col2: SOOT, h: 16, life: 2.4, alpha: E.fadeOut(0.6), inten: 1, layer: 'fx', noise: 0.9 });
      const len = Math.hypot(end.x - m.x, end.z - m.z);
      const n = Math.max(3, Math.round(len / 0.8));
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n;
        const x = m.x + (end.x - m.x) * k, z = m.z + (end.z - m.z) * k;
        c.vfx.burst({ x, z, y: 0.6, n: 3, speed: [0.5, 2], up: [0.5, 2.5], life: [0.3, 0.6], size: [1, 2], colors: [F0, F1, F2], kind: 'spark', gravity: 4, inten: 1.6, delay: k * 0.15 });
        puff(c, x, z, 2, STEAM, [5, 9], { y: 0.5, speed: [0.5, 1.5], delay: k * 0.15 });
      }
      // muzzle blast
      c.vfx.shape({ kind: Kind.Glow, x: m.x, z: m.z + 0.03, y: m.y, w: E.lerp(30, 100, E.out), col: F0, col2: F2, alpha: E.fadeOut(0.1), life: 0.25, inten: 0.8 });
      puff(c, m.x, m.z, 12, STEAM, [6, 12], { y: m.y, speed: [1, 3], up: [0.3, 1.2], radius: 0.3, life: [0.6, 1.1] });
      burst(c, end.x, end.z, 0.6, 70, true);
      c.vfx.light({ x: (m.x + end.x) / 2, z: (m.z + end.z) / 2 + 0.5, y: 0.8, col: F1, r: len / 2 + 1.5, i: E.lerp(1.0, 0), life: 0.5 });
      c.sound('boom', 1.0, 0.6);
      c.sound('beam', 0.5, 0.6);
    },
  },

  hit(c, e) {
    if (e.dtype !== 'phys') return false;
    const t = chest(c, e.u);
    if (!t) return true;
    c.sound(e.crit ? 'crit' : 'hit', e.crit ? 0.4 : 0.2, 0.9 + h1(e.t) * 0.2);
    return true;
  },

  idle(c, uid, dt) {
    const acc = (smoke.get(uid) ?? 0) + dt;
    if (acc < 0.3) { smoke.set(uid, acc); return; }
    smoke.set(uid, 0);
    const q = c.point(uid, 'chimney');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y + 0.1, n: 1, speed: [0, 0.1], up: [0.5, 0.8], life: [0.6, 0.9], size: [2, 4], colors: [SOOT, STEAM], kind: 'smoke', additive: false, drag: 1 });
  },
};

const smoke = new Map<number, number>();

export default fx;
