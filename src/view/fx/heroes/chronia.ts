/**
 * Chronia, Hourwarden — Time.
 *  passive  Second Chance: every 6s a clock face blooms over the most hurt ally and hands sweep back,
 *           returning part of what they just lost
 *  attack   Time Mote: a mote of golden sand that leaves ticking afterimages
 *  ability  Time Lock: a gilded clock dial seals around the target; its hands stop, the target greys and
 *           freezes, then the dial cracks
 *  special  Rewind: the world desaturates, a huge clock face spins backwards across the board, allies
 *           flicker back to how they were (even the recently fallen) and enemies are struck by the jolt
 */
import type { HeroFx, ProjDraw } from '../api';
import { Kind, E, hexc, DT, chest, pt, ring, repeatFx, h1, put, converge, after, type C3, type FxCtx } from './_kitB';

const T0: C3 = hexc('#fffbe8');
const T1: C3 = hexc('#ffe08a');
const T2: C3 = hexc('#d8a03a');
const T3: C3 = hexc('#5a3a1a');
const VIO: C3 = hexc('#b8a0ff');
const VIO2: C3 = hexc('#4a2a9a');

function trail(p: { mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

/** a clock face with two sweeping hands, drawn every frame */
function dial(c: FxCtx, o: { x: number; z: number; y: number; follow?: number; w: number; life: number; spin: (t: number) => number; flat?: boolean; inten?: number; delay?: number }) {
  let t = -(o.delay ?? 0);
  c.vfx.run({
    life: o.life + (o.delay ?? 0),
    update: (dt) => { t += dt; },
    draw: (out) => {
      if (t < 0) return;
      let x = o.x, z = o.z, y = o.y;
      if (o.follow !== undefined) {
        const p = c.pos(o.follow);
        if (!p) return;
        x += p.x; z += p.z; y += p.y;
      }
      const k = t / o.life;
      const a = Math.min(1, t / 0.15) * (k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1);
      const s = Math.min(1, t / 0.2);
      const w = o.w * (0.6 + 0.4 * s), h = o.flat ? w * 0.383 : w;
      const inten = o.inten ?? 1;
      put(out, 'add', Kind.Ring, x, z, y, w, h, T1, T3, { p1: 1, a: a * 0.9, inten: inten, bias: 150 });
      put(out, 'add', Kind.Runes, x, z + 0.005, y, w * 0.85, h * 0.85, T1, T2, { p1: 4, p2: 1, rot: -o.spin(t) * 0.1, a: a * 0.8, inten: inten, bias: 151 });
      const r = o.spin(t);
      // hands as thin beams from the centre
      const L = w * 0.36, L2 = w * 0.24;
      const hx = Math.cos(r - Math.PI / 2), hy = Math.sin(r - Math.PI / 2);
      const mx = Math.cos(r / 12 - Math.PI / 2), my = Math.sin(r / 12 - Math.PI / 2);
      const sq = o.flat ? 0.383 : 1;
      put(out, 'add', Kind.Beam, x + (hx * L) / 60, z + 0.01, y - (hy * L * sq) / 60 / 0.8, L, 2, T0, T1, { rot: Math.atan2(hy * sq, hx), p2: 0, a, inten: 1.6 * inten, bias: 152 });
      put(out, 'add', Kind.Beam, x + (mx * L2) / 60, z + 0.01, y - (my * L2 * sq) / 60 / 0.8, L2, 3, T0, T2, { rot: Math.atan2(my * sq, mx), p2: 0, a, inten: 1.6 * inten, bias: 152 });
    },
  });
}

const mote: ProjDraw = {
  arc: 0.25,
  fly(c, p, dt, out) {
    put(out, 'add', Kind.Orb, p.x, p.z, p.y, 7, 7, T0, T1, { inten: 1.4, bias: 3 });
    put(out, 'add', Kind.Glow, p.x, p.z, p.y, 18, 18, T1, T3, { p1: 1.6, inten: 0.5, bias: 2 });
    trail(p, dt, 0.04, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.1], up: [-0.4, -0.1], life: [0.3, 0.5], size: [1, 1], colors: [T0, T1, T2], kind: 'square', inten: 1.3 }));
  },
  land(c, p) {
    c.vfx.shape({ kind: Kind.Ring, x: p.x, z: p.z + 0.03, y: p.y, w: E.lerp(4, 20, E.out), p1: 0.6, col: T0, col2: T1, alpha: E.fadeOut(0.3), life: 0.2, inten: 1.2 });
  },
};

const fx: HeroFx = {
  projectiles: { timeMote: mote },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    const h = pt(c, e.u, 'tip') ?? { ...p, y: 1.2 };
    if (e.slot === 'cast') {
      dial(c, { x: h.x, z: h.z + 0.03, y: h.y + 0.2, w: 30, life: wind + 0.1, spin: (t) => t * 30 });
      c.sound('chime', 0.3, 1.5);
      return;
    }
    c.dir.desat(0.65, wind * 0.7, 1.0, 0.5);
    c.dir.tint([1.05, 1.0, 1.12], wind * 0.7, 1.0, 0.5);
    converge(c, h.x, h.z, h.y, 1.8, 18, wind, [T0, T1, VIO], { kind: 'square', size: [1, 1], swirl: -0.8, inten: 1.5, seed: e.t });
    dial(c, { x: 0, z: 0, y: 0.04, follow: e.u, w: 120, life: wind + 0.3, spin: (t) => -t * 20, flat: true, inten: 0.8 });
    c.sound('charge', 0.4, 0.7);
    repeatFx(c, wind, 0.15, (i) => c.sound('hit', 0.12, 2.6 - i * 0.05));
  },

  impact(c, e) {
    if (e.slot === 'attack') c.sound('cast', 0.15, 1.8 + h1(e.t) * 0.2);
  },

  fx: {
    chroniaMend(c, e) {
      const t = chest(c, e.target), p = c.pos(e.target);
      if (!t || !p) return;
      dial(c, { x: 0, z: 0.05, y: t.y - p.y + 0.6, follow: e.target, w: 34, life: 0.9, spin: (k) => -k * 25 });
      c.vfx.shape({ kind: Kind.Glow, follow: e.target, x: 0, z: 0.03, y: t.y - p.y, w: E.lerp(20, 50, E.out), col: T1, col2: T3, alpha: E.fadeOut(0.4), life: 0.6, inten: 0.5 });
      c.sound('chime', 0.25, 1.8);
      c.sound('heal', 0.2, 1.4);
    },

    timeLock(c, e) {
      const t = chest(c, e.target), p = c.pos(e.target);
      if (!t || !p) return;
      const dur = e.data.dur ?? 2;
      dial(c, { x: 0, z: 0.06, y: t.y - p.y, follow: e.target, w: 64, life: dur, spin: (k) => (k < 0.25 ? k * 40 : 10) });
      ring(c, p.x, p.z, T1, T3, 60, 0.35, { thick: 0.2 });
      c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 10, speed: [1, 2.5], up: [0, 1.5], life: [0.3, 0.5], size: [1, 1], colors: [T0, T1, VIO], kind: 'square', inten: 1.5 });
      c.dir.hitstop(0.04);
      after(c, dur, () => {
        const q = chest(c, e.target);
        if (!q) return;
        c.vfx.shape({ kind: Kind.Crack, x: q.x, z: q.z + 0.06, y: q.y, w: 60, p1: 6, p2: 1, col: T0, col2: T2, alpha: E.fadeOut(0.3), life: 0.35, inten: 1.4, depthBias: 160 });
        c.vfx.burst({ x: q.x, z: q.z, y: q.y, n: 12, speed: [1.5, 3], up: [0.5, 2], life: [0.3, 0.6], size: [1, 2], colors: [T0, T1, T2], kind: 'shard', gravity: 6, inten: 1.4 });
        c.sound('ice', 0.35, 1.5);
      });
      c.sound('chime', 0.5, 0.9);
      c.sound('stun', 0.3, 1.2);
    },

    rewind(c, e) {
      const x = e.x, z = e.z, dur = e.data.dur ?? 1.2;
      c.dir.shock(x, z, 0.9, -160, 0.6);
      c.dir.ca(0.5, 0.4);
      c.dir.shake(2, 0.3);
      dial(c, { x, z, y: 0.05, w: 420, life: dur + 0.4, spin: (t) => -t * t * 30, flat: true, inten: 0.9 });
      dial(c, { x, z: z + 0.1, y: 2.4, w: 120, life: dur + 0.2, spin: (t) => -t * 40, inten: 1.0 });
      // sand flowing upward everywhere
      repeatFx(c, dur, 0.03, () => {
        const px = -4.3 + h1(c.time * 13.1) * 8.6, pz = -4.6 + h1(c.time * 7.7) * 9.2;
        c.vfx.burst({ x: px, z: pz, y: 0.1, n: 1, speed: [0, 0.1], up: [1.5, 2.5], life: [0.4, 0.7], size: [1, 1], colors: [T0, T1, VIO], kind: 'square', inten: 1.4 });
      });
      for (const u of c.battle.units) {
        if (!u.alive || u.team === c.team(e.u)) continue;
        after(c, 0.27, () => {
          const q = chest(c, u.uid);
          if (!q) return;
          c.vfx.shape({ kind: Kind.Ring, x: q.x, z: q.z + 0.04, y: q.y, w: E.lerp(10, 50, E.out), p1: 0.6, col: VIO, col2: VIO2, alpha: E.fadeOut(0.3), life: 0.3, inten: 1.3 });
          c.vfx.burst({ x: q.x, z: q.z, y: q.y, n: 6, speed: [1, 2.5], up: [0, 1.5], life: [0.25, 0.45], size: [1, 1], colors: [T0, VIO], kind: 'square', inten: 1.5 });
        });
      }
      after(c, 0.27, () => { c.dir.hitstop(0.05); c.dir.flash(T0, 0.12, 0.15); c.sound('boom', 0.4, 1.4); });
      c.sound('spell', 0.6, 0.6);
      repeatFx(c, dur, 0.1, (i) => c.sound('hit', 0.12, 2.8 - i * 0.12));
    },

    rewindAlly(c, e) {
      const p = c.pos(e.target);
      if (!p) return;
      // a ghost of the ally sliding back into them: stacked afterimage glows
      for (let i = 0; i < 3; i++) {
        c.vfx.shape({ kind: Kind.Glow, follow: e.target, x: 0.25 - i * 0.1, z: 0.03, y: 0.8, w: 30, h: 50, col: T1, col2: VIO2, alpha: E.fadeOut(0.3), life: 0.5, delay: i * 0.08, inten: 0.5 });
      }
      c.vfx.shape({ kind: Kind.Ring, follow: e.target, x: 0, z: 0.02, y: (k) => 1.6 - k * 1.5, w: 34, h: 12, p1: 1, col: T0, col2: T2, alpha: E.fadeOut(0.5), life: 0.6, inten: 1.1 });
      if (e.data.revive) {
        c.vfx.shape({ kind: Kind.Beam, x: p.x, z: p.z + 0.02, y: 2, w: 120, h: E.lerp(26, 2, E.in), rot: Math.PI / 2, col: T0, col2: T1, p2: 0.5, life: 0.5, inten: 1.0 });
        c.sound('holy', 0.5, 1.2);
      }
    },
  },

  hit(c, e) {
    if (e.tag === 'attack') {
      const t = chest(c, e.u);
      if (t) c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 4, speed: [0.5, 1.5], up: [0, 1], life: [0.2, 0.35], size: [1, 1], colors: [T0, T1], kind: 'square', inten: 1.4 });
      return true;
    }
    return false;
  },

  idle(c, uid, dt, out) {
    const q = c.point(uid, 'halo');
    if (!q) return;
    put(out, 'add', Kind.Runes, q.x, q.z + 0.01, q.y, 26, 10, T1, T3, { p1: 4, p2: 1, rot: c.time * 0.8, a: 0.55, inten: 0.8, bias: 2 });
    void dt;
  },
};

export default fx;
