/**
 * Nyra, Dawnwing — Light.
 *  passive  Aegis Wings: two radiant wings fold around the shielded ally and a feathered dome shimmers
 *  attack   Sunlance: a thrown spear of light with a white-gold wake; a piercing glint jumps to the enemy behind
 *  ability  Judgement Spear: a giant spear streaks through the line, leaving a burning light seam on the ground
 *  special  Valkyrie's Descent: she rises in a pillar of light, the sky turns to dawn, then dives as a comet onto
 *           the target: impact flash, cross of light, feather storm, a blessing on nearby allies
 */
import type { HeroFx, ProjDraw } from '../api';
import {
  Kind, E, hexc, mixc, WHITE, DT, chest, pt, ring, repeatFx, converge, hexR, h1, beam, after, put,
  type C3, type FxCtx, type P3,
} from './_kitB';

const L0: C3 = hexc('#fffef0');
const L1: C3 = hexc('#fff2a8');
const L2: C3 = hexc('#ffb43a');
const L3: C3 = hexc('#a85a10');
const SKY: C3 = hexc('#bfe6ff');

function trail(p: { mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

function feathers(c: FxCtx, x: number, z: number, y: number, n: number, o: { speed?: [number, number]; up?: [number, number]; radius?: number; delay?: number } = {}) {
  c.vfx.burst({ x, z, y, n, speed: o.speed ?? [0.5, 1.6], up: o.up ?? [0.5, 1.6], life: [0.8, 1.4], size: [2, 3], colors: [L0, L1, mixc(L1, L2, 0.5)], kind: 'petal', gravity: 0.6, drag: 1.5, additive: false, radius: o.radius, delay: o.delay });
}

const sunlance: ProjDraw = {
  arc: 0.08,
  fly(c, p, dt, out) {
    put(out, 'add', Kind.Beam, p.x, p.z, p.y, 24, 5, L0, L2, { rot: p.ang, p2: 0.2, inten: 1.6 });
    put(out, 'add', Kind.Glow, p.x, p.z, p.y, 22, 14, L1, L3, { p1: 1.7, inten: 0.6 });
    trail(p, dt, 0.02, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.2], up: [-0.1, 0.2], life: [0.15, 0.3], size: [1, 2], colors: [L0, L1, L2], kind: 'glow', inten: 1.3 }));
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: L1, r: 1.2, i: 0.5, life: dt * 1.01 });
  },
  land(c, p) {
    c.vfx.shape({ kind: Kind.Sparkle, x: p.x, z: p.z + 0.05, y: p.y, w: E.lerp(20, 3, E.out), col: L0, col2: L1, life: 0.12, inten: 1.6 });
    c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 5, speed: [1, 2.4], up: [0, 1.5], life: [0.15, 0.3], size: [1, 2], colors: [L0, L1, L2], kind: 'spark', gravity: 3, inten: 1.6 });
  },
};

/** wings of light folding around a unit */
function wings(c: FxCtx, uid: number, life: number) {
  for (const side of [-1, 1]) {
    c.vfx.shape({ kind: Kind.Feather, layer: 'add', follow: uid, x: side * 0.3, z: 0.05, y: 1.0, w: E.lerp(10, 34, E.outBack), h: 14, rot: (k) => (side < 0 ? Math.PI : 0) + side * (0.5 - E.out(k) * 0.3), col: L0, col2: L2, alpha: E.fadeInOut(0.1, 0.6), life, inten: 1.2 });
  }
}

const fx: HeroFx = {
  projectiles: { sunlance },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      const tip = pt(c, e.u, 'tip');
      if (tip) c.vfx.shape({ kind: Kind.Glow, x: tip.x, z: tip.z + 0.03, y: tip.y, w: E.lerp(4, 14, E.in), col: L1, col2: L3, life: wind, inten: 0.6 });
      return;
    }
    if (e.slot === 'cast') {
      const tip = pt(c, e.u, 'tip') ?? { ...p, y: 1.6 };
      c.vfx.shape({ kind: Kind.Sparkle, x: tip.x, z: tip.z + 0.03, y: tip.y, w: E.lerp(4, 30, E.out), rot: (k) => k * 3, col: L0, col2: L1, alpha: E.fadeOut(0.8), life: wind, inten: 1.4 });
      converge(c, tip.x, tip.z, tip.y, 1.0, 10, wind, [L0, L1, L2], { kind: 'glow', size: [1, 2], swirl: 0.4, inten: 1.5, seed: e.t });
      c.sound('charge', 0.35, 1.5);
      return;
    }
    // special: pillar of dawn light as she rises
    c.dir.sky(hexc('#ffe8b0'), hexc('#ff9a5a'), hexc('#fff0d0'), 0.0, wind * 0.6, wind + 0.8, 1.0);
    c.vfx.shape({ kind: Kind.Beam, x: p.x, z: p.z + 0.02, y: 4, w: 240, h: E.lerp(4, 26, E.out), rot: Math.PI / 2, col: L0, col2: L2, p2: 0.5, alpha: E.fadeOut(0.6), life: wind * 0.7, inten: 1.0 });
    ring(c, p.x, p.z, L0, L2, 90, 0.5, { thick: 0.15, inten: 1.2 });
    feathers(c, p.x, p.z, 0.4, 14, { speed: [1, 2.5], up: [1, 3], radius: 0.3 });
    c.vfx.light({ x: p.x, z: p.z, y: 1.5, col: L1, r: 3.5, i: E.lerp(0.8, 0.2), life: wind });
    c.sound('charge', 0.5, 1.1);
    c.sound('whoosh', 0.6, 0.7);
  },

  impact(c, e) {
    if (e.slot === 'attack') c.sound('shoot', 0.28, 1.2 + h1(e.t) * 0.15);
  },

  fx: {
    aegisWings(c, e) {
      const t = e.target >= 0 ? e.target : e.u;
      wings(c, t, 0.9);
      c.vfx.shape({ kind: Kind.Ring, follow: t, x: 0, z: 0.04, y: 0.9, w: E.lerp(10, 44, E.outBack), h: E.lerp(10, 52, E.outBack), p1: 1, p2: 0.5, col: L0, col2: L1, alpha: E.fadeOut(0.5), life: 0.7, inten: 1.0 });
      const s = chest(c, e.u), q = chest(c, t);
      if (s && q && t !== e.u) beam(c, s, q, { col: L0, col2: L2, h: E.lerp(4, 1, E.in), life: 0.25, inten: 1.2 });
      if (q) feathers(c, q.x, q.z, q.y + 0.3, 4, { speed: [0.3, 0.8], up: [0.2, 0.6] });
      c.sound('spell', 0.3, 1.5);
    },

    lancePierce(c, e) {
      const a = chest(c, e.u), b = chest(c, e.target);
      if (!a || !b) return;
      beam(c, a, b, { col: L0, col2: L2, h: E.lerp(5, 1, E.in), life: 0.14, inten: 1.5 });
    },

    judgementSpear(c, e) {
      const ax = e.x, az = e.z, bx = e.data.tx, bz = e.data.tz;
      const tip = pt(c, e.u, 'tip');
      const y = tip?.y ?? 1.2;
      const fly = 0.35;
      let t = 0;
      const ang0 = Math.atan2((bz - az) * 0.766, bx - ax);
      c.vfx.run({
        life: fly,
        update: (dt) => {
          t += dt;
          const k = Math.min(1, t / fly);
          const x = ax + (bx - ax) * k, z = az + (bz - az) * k;
          c.vfx.burst({ x, z, y, n: 2, speed: [0, 0.4], up: [-0.2, 0.4], life: [0.2, 0.4], size: [1, 2], colors: [L0, L1, L2], kind: 'glow', inten: 1.4 });
        },
        draw: (out) => {
          const k = Math.min(1, t / fly);
          const x = ax + (bx - ax) * k, z = az + (bz - az) * k;
          put(out, 'add', Kind.Beam, x, z, y, 60, 9, L0, L2, { rot: ang0, p2: 0.2, inten: 1.8, bias: 4 });
          put(out, 'add', Kind.Glow, x, z, y, 70, 30, L1, L3, { p1: 1.6, inten: 0.6 });
          out.lights.push({ x: out.cam.sx(x), y: out.cam.sy(z, y), z: 20, r: 70, col: L1, i: 0.6 });
        },
      });
      // the seam of light burned into the ground behind it
      const n = 10;
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        const x = ax + (bx - ax) * k, z = az + (bz - az) * k;
        c.vfx.shape({ kind: Kind.Glow, layer: 'add', flat: true, x, z, y: 0.03, w: 26, col: L1, col2: L3, p1: 1.4, alpha: E.fadeOut(0.3), life: 0.9, delay: k * fly, inten: 0.8, depthBias: -30 });
        if (i % 2) c.vfx.burst({ x, z, y: 0.2, n: 2, speed: [0.2, 0.6], up: [0.6, 1.4], life: [0.3, 0.6], size: [1, 2], colors: [L0, L1, L2], kind: 'spark', inten: 1.4, delay: k * fly });
      }
      c.dir.shake(1.6, 0.12);
      c.sound('whoosh', 0.6, 1.1);
      c.sound('spell', 0.45, 1.3);
    },

    valkyrieDescent(c, e) {
      const x = e.x, z = e.z;
      const R = hexR(e.data.r ?? 1.5);
      const px = R * 60;
      c.dir.hitstop(0.08);
      c.dir.flash(L0, 0.22, 0.2);
      c.dir.shake(6, 0.4);
      c.dir.shock(x, z, 1.1, 190, 0.55);
      c.dir.zoom(1.08, x, z, 0.05, 0.15, 0.5);
      c.vfx.shape({ kind: Kind.Beam, x, z: z + 0.02, y: 3.5, w: 220, h: E.lerp(40, 2, E.in), rot: Math.PI / 2, col: L0, col2: L1, p2: 0.5, life: 0.35, inten: 1.0 });
      // a cross of light on the ground
      for (const r of [0, Math.PI / 2]) c.vfx.shape({ kind: Kind.Beam, layer: 'add', flat: true, x, z, y: 0.04, w: E.lerp(20, px * 2.6, E.out), h: E.lerp(14, 2, E.in), rot: r + Math.PI / 4, col: L0, col2: L2, p2: 0.3, life: 0.45, inten: 1.2 });
      ring(c, x, z, L0, L2, px * 1.4, 0.4, { thick: 0.14, inten: 1.3 });
      ring(c, x, z, L1, L3, px * 1.1, 0.6, { thick: 0.3, inten: 1.0, delay: 0.06 });
      c.vfx.shape({ kind: Kind.Sparkle, x, z: z + 0.05, y: 0.6, w: E.lerp(px * 1.4, 6, E.out), col: L0, col2: L1, life: 0.2, inten: 1.6 });
      c.vfx.shape({ kind: Kind.Runes, flat: true, x, z, y: 0.03, w: E.lerp(px, px * 1.3, E.out), p1: 1.5, p2: 4, col: L1, col2: L3, alpha: E.fadeOut(0.5), life: 1.4, inten: 0.9 });
      feathers(c, x, z, 0.6, 26, { speed: [1.5, 3.5], up: [1.5, 3.5], radius: 0.4 });
      c.vfx.burst({ x, z, y: 0.5, n: 24, speed: [2.5, 6], up: [0, 4], life: [0.25, 0.5], size: [1, 2], colors: [L0, L1, L2], kind: 'spark', gravity: 5, inten: 1.7, radius: 0.3 });
      c.vfx.light({ x, z: z + 0.5, y: 0.8, col: L1, r: R + 3, i: E.lerp(1, 0), life: 0.6 });
      c.sound('boom', 0.9, 0.9);
      c.sound('spell', 0.6, 0.7);
    },

    valkyrieBlessing(c, e) {
      const q = chest(c, e.target);
      if (!q) return;
      wings(c, e.target, 0.7);
      converge(c, q.x, q.z, q.y, 0.8, 8, 0.35, [L0, L1, SKY], { kind: 'glow', size: [1, 2], swirl: 0.4, inten: 1.4, seed: e.target });
      after(c, 0.3, () => ring(c, q.x, q.z, L0, L2, 36, 0.35, { thick: 0.2, inten: 0.9 }));
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at: P3 = { x: t.x, z: t.z + 0.03, y: t.y };
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(e.crit ? 24 : 12, 2, E.out), col: L0, col2: L1, life: 0.12, inten: 1.5, depthBias: 220 });
    if (e.dtype === 'magic') c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: 4, speed: [0.6, 1.6], up: [0.4, 1.4], life: [0.25, 0.45], size: [1, 2], colors: [WHITE, L1, L2], kind: 'star', gravity: 1, inten: 1.5 });
    if (e.crit) { c.dir.hitstop(0.035); c.sound('crit', 0.45, 1.2); } else c.sound('hit', 0.22, 1.2 + h1(e.t) * 0.3);
    return true;
  },

  idle(c, uid, dt) {
    // a slow fall of light motes off her wings
    const acc = (moteT.get(uid) ?? 0) + dt;
    if (acc < 0.28) { moteT.set(uid, acc); return; }
    moteT.set(uid, 0);
    const q = c.point(uid, h1(c.time * 7 + uid) > 0.5 ? 'wingL' : 'wingR') ?? c.point(uid, 'head');
    if (!q) return;
    c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.15], up: [-0.3, 0.1], life: [0.5, 0.9], size: [1, 1], colors: [L0, L1, L2], kind: 'glow', inten: 1.2 });
    void repeatFx;
  },
};

const moteT = new Map<number, number>();

export default fx;
