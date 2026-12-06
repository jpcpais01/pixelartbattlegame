/**
 * Kira, Windstep — Wind.
 *  passive  Flowing Strikes: wind ribbons trail her hands as her attack speed stacks; at max flow a gust
 *           bursts from her and ribbons keep circling her feet
 *  attack   Palm Strike: palm / knee / spinning kick variants, each a crisp air crescent plus a ring of
 *           displaced air on the target
 *  ability  Cyclone Kick: a whirling kick: ground vortex, three air crescents around her, dust thrown outward
 *  special  Eye of the Storm: a full tornado column on the target for 3s (layered vortices, debris and leaves
 *           orbiting, ground swirl), then a release blast that hurls everyone up
 */
import type { HeroFx } from '../api';
import {
  Kind, E, hexc, mixc, WHITE, DT, chest, pt, ring, puff, repeatFx, hexR, h1, put, crescent, sAng,
  type C3, type FxCtx,
} from './_kitB';

const W0: C3 = hexc('#f2fff8');
const W1: C3 = hexc('#9dffd8');
const W2: C3 = hexc('#2ac0a0');
const W3: C3 = hexc('#106a5a');
const DUST: C3 = [0.78, 0.74, 0.66];
const LEAF: C3 = hexc('#7ad04a');
const LEAF2: C3 = hexc('#3a7a2a');

function gust(c: FxCtx, x: number, z: number, y: number, ang: number, n: number) {
  for (let i = 0; i < n; i++) {
    c.vfx.burst({ x, z, y: y + (h1(i + x) - 0.5) * 0.3, n: 1, speed: [2, 3.5], dir: ang + (h1(i * 3 + z) - 0.5) * 0.8, spread: 0.2, up: [-0.2, 0.4], life: [0.15, 0.3], size: [1, 2], colors: [W0, W1, W2], kind: 'spark', drag: 3, inten: 1.2 });
  }
}

function vortex(c: FxCtx, x: number, z: number, y: number, w: number, life: number, o: { delay?: number; spin?: number; inten?: number; flat?: boolean; layer?: 'add' | 'fx' } = {}) {
  c.vfx.shape({ kind: Kind.Vortex, layer: o.layer ?? 'add', flat: o.flat, x, z, y, w, h: o.flat ? undefined : w * 0.45, rot: (k) => k * (o.spin ?? 14), p1: 3, p2: 0.5, col: W1, col2: W2, alpha: E.fadeInOut(0.15, 0.7), life, delay: o.delay, inten: o.inten ?? 1.0, e3: x * 3 + z });
}

const fx: HeroFx = {
  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.12, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      const h = pt(c, e.u, e.variant === 1 ? 'footR' : 'handR');
      if (h) c.vfx.shape({ kind: Kind.Glow, x: h.x, z: h.z + 0.02, y: h.y, w: E.lerp(3, 10, E.in), col: W1, col2: W2, life: wind, inten: 0.5 });
      return;
    }
    if (e.slot === 'cast') {
      vortex(c, p.x, p.z, 0.04, 70, wind + 0.4, { flat: true, spin: -16, inten: 0.8 });
      c.sound('whoosh', 0.35, 1.3);
      return;
    }
    // special: the air thickens around Kira, leaves lift off the ground
    vortex(c, p.x, p.z, 0.04, 90, wind, { flat: true, spin: 20, inten: 0.9 });
    repeatFx(c, wind, 0.05, (i) => {
      const a = h1(i * 3.1) * 6.28;
      c.vfx.burst({ x: p.x + Math.cos(a) * 1.2, z: p.z + Math.sin(a) * 1.0, y: 0.1, n: 1, speed: [1, 1.6], dir: a + Math.PI * 0.6, spread: 0.2, up: [0.8, 1.8], life: [0.4, 0.7], size: [2, 3], colors: i % 3 ? [W0, W1] : [LEAF, LEAF2], kind: i % 3 ? 'spark' : 'petal', swirl: 2, additive: i % 3 !== 0, inten: 1.1 });
    });
    c.sound('charge', 0.35, 1.6);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target), s = c.pos(e.u);
    if (!t || !s) return;
    const sp = { x: s.x, z: s.z, y: t.y };
    const ang = sAng(sp, t);
    const at = { x: t.x - (t.x - s.x) * 0.2, z: t.z - (t.z - s.z) * 0.2 + 0.02, y: t.y };
    const v = e.variant;
    if (v === 2) {
      // spinning kick: a full air ring around the impact
      crescent(c, at, ang + 0.6, { r: 26, span: 2.6, thick: 0.25, col: W0, col2: W2, life: 0.18 });
      crescent(c, at, ang - 2.4, { r: 22, span: 2.2, thick: 0.2, col: W1, col2: W3, life: 0.2, delay: 0.03, mirror: true });
    } else {
      crescent(c, at, ang + (v ? -0.4 : 0.4), { r: v ? 22 : 16, span: v ? 2 : 1.5, thick: 0.3, col: W0, col2: W2, life: 0.15, mirror: v === 1 });
    }
    c.vfx.shape({ kind: Kind.Shock, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(6, v === 2 ? 34 : 24, E.out), p1: 0.2, p2: E.lerp(0, 1, E.in), col: W0, col2: W1, life: 0.18, inten: 1.0 });
    gust(c, t.x, t.z, t.y, Math.atan2(t.z - s.z, t.x - s.x), v === 2 ? 6 : 3);
    c.sound('whoosh', 0.22, 1.7 + v * 0.15);
  },

  fx: {
    kiraFlowMax(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      ring(c, p.x, p.z, W0, W2, 70, 0.4, { thick: 0.16, inten: 1.2 });
      vortex(c, p.x, p.z, 0.8, 40, 0.5, { spin: 20 });
      c.sound('spell', 0.3, 1.6);
    },

    cycloneKick(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 1) * 60;
      vortex(c, x, z, 0.04, R * 1.3, 0.5, { flat: true, spin: 26, inten: 1.2 });
      vortex(c, x, z, 0.6, R * 0.9, 0.35, { spin: 30, inten: 0.9 });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        crescent(c, { x: x + Math.cos(a) * 0.5, z: z + Math.sin(a) * 0.4, y: 0.7 }, a + Math.PI / 2, { r: 28, span: 2, thick: 0.28, col: W0, col2: W2, life: 0.22, delay: i * 0.04 });
      }
      ring(c, x, z, W1, W3, R * 1.4, 0.4, { thick: 0.2, inten: 1.2 });
      puff(c, x, z, 10, DUST, [3, 6], { speed: [1.8, 3], radius: 0.4 });
      c.vfx.burst({ x, z, y: 0.4, n: 18, speed: [2, 4], up: [0, 1.2], life: [0.2, 0.4], size: [1, 2], colors: [W0, W1, W2], kind: 'spark', swirl: 3, drag: 2, inten: 1.4, radius: 0.3 });
      c.dir.shake(1.4, 0.1);
      c.sound('whoosh', 0.55, 1.0);
      c.sound('hit', 0.3, 0.8);
    },

    eyeOfStorm(c, e) {
      const x = e.x, z = e.z, dur = e.data.dur ?? 3;
      const R = hexR(e.data.r ?? 2) * 60;
      let t = 0;
      c.vfx.run({
        life: dur,
        update: (dt) => {
          t += dt;
          // debris and leaves orbiting up the funnel
          if (h1(t * 91) > 0.35) {
            const a = t * 9 + h1(t * 13) * 6.28;
            c.vfx.burst({ x: x + Math.cos(a) * 1.4, z: z + Math.sin(a) * 1.1, y: 0.15, n: 1, speed: [1.6, 2.2], dir: a + Math.PI * 0.62, spread: 0.1, up: [1.4, 2.6], life: [0.5, 0.9], size: [1, 3], colors: h1(t * 7) > 0.5 ? [LEAF, LEAF2] : [DUST, mixc(DUST, [0.4, 0.38, 0.36], 0.6)], kind: h1(t * 7) > 0.5 ? 'petal' : 'shard', swirl: 3.5, drag: 0.5, gravity: -0.5, additive: false });
          }
          if (h1(t * 57) > 0.5) c.vfx.burst({ x, z, y: 0.2, n: 1, speed: [1.5, 2.5], up: [0.2, 0.6], life: [0.3, 0.5], size: [3, 6], colors: [DUST, mixc(DUST, [0.5, 0.48, 0.46], 0.5)], kind: 'smoke', swirl: 4, additive: false, drag: 2, radius: R / 60 * 0.6 });
        },
        draw: (out) => {
          const k = t / dur;
          const grow = Math.min(1, t / 0.3), fade = k > 0.88 ? 1 - (k - 0.88) / 0.12 : 1;
          const a = grow * fade;
          // ground swirl
          put(out, 'add', Kind.Vortex, x, z, 0.03, R * 1.4, R * 1.4 * 0.766 * 0.5, W1, W3, { rot: t * 12, p1: 5, p2: 1.8, p3: 0.62, a: a * 0.7, inten: 0.8, bias: -30 });
          // stacked funnel rings: narrow at the bottom, wide on top, each spinning
          for (let i = 0; i < 7; i++) {
            const h = i / 6;
            const w = (22 + h * h * 70) * grow;
            const sway = Math.sin(t * 3 + i * 0.7) * 0.12 * h;
            put(out, i % 2 ? 'add' : 'fx', Kind.Vortex, x + sway, z + 0.02, 0.25 + h * 2.4, w, w * 0.32, i % 2 ? W0 : W1, i % 2 ? W2 : W3, { rot: t * (16 - i) + i, p1: 6, p2: 1.6, p3: 0.74, a: a * (0.55 + 0.3 * (1 - h)), inten: i % 2 ? 0.9 : 1.0, e3: i * 3.3, bias: i });
          }
          put(out, 'add', Kind.Glow, x, z, 1.2, 70 * grow, 120 * grow, W1, W3, { p1: 1.6, a: a * 0.4, inten: 0.5 });
          out.lights.push({ x: out.cam.sx(x), y: out.cam.sy(z, 0.8), z: 20, r: 80, col: W1, i: 0.35 * a });
        },
      });
      repeatFx(c, dur, 0.5, () => c.sound('whoosh', 0.35, 0.7 + h1(c.time) * 0.2));
      c.dir.shake(1, 0.2);
    },

    stormRelease(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 2) * 60;
      c.dir.hitstop(0.05);
      c.dir.shake(3.5, 0.25);
      c.dir.shock(x, z, 0.8, 160, 0.5);
      ring(c, x, z, W0, W2, R * 1.6, 0.45, { thick: 0.16, inten: 1.3 });
      ring(c, x, z, W1, W3, R * 1.2, 0.6, { thick: 0.3, inten: 1.0, delay: 0.06 });
      c.vfx.shape({ kind: Kind.Beam, x, z: z + 0.02, y: 2.4, w: 140, h: E.lerp(30, 2, E.in), rot: Math.PI / 2, col: W0, col2: W1, p2: 0.6, life: 0.3, inten: 0.8 });
      c.vfx.burst({ x, z, y: 0.5, n: 26, speed: [2, 5], up: [2, 6], life: [0.4, 0.8], size: [1, 3], colors: [W0, W1, W2], kind: 'spark', swirl: 2, gravity: 3, inten: 1.4, radius: 0.5 });
      c.vfx.burst({ x, z, y: 0.3, n: 14, speed: [1, 3], up: [3, 6], life: [0.8, 1.3], size: [2, 3], colors: [LEAF, LEAF2], kind: 'petal', gravity: 2, additive: false, radius: 0.6 });
      puff(c, x, z, 14, DUST, [5, 10], { speed: [2, 4], radius: 0.8, life: [0.5, 0.9] });
      c.vfx.light({ x, z, y: 0.6, col: W1, r: 4, i: E.lerp(0.7, 0), life: 0.4 });
      c.sound('boom', 0.6, 1.3);
      c.sound('whoosh', 0.7, 0.6);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    if (e.tag === 'storm') {
      c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 2, speed: [1, 2], up: [0, 1], life: [0.15, 0.3], size: [1, 2], colors: [W0, W1], kind: 'spark', swirl: 3, inten: 1.2 });
      return true;
    }
    c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 22 : 12, 2, E.out), col: W0, col2: W1, life: 0.1, inten: 1.5, depthBias: 220 });
    c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: e.crit ? 7 : 3, speed: [1, 2.4], up: [0, 1.6], life: [0.12, 0.25], size: [1, 2], colors: [WHITE, W1, W2], kind: 'spark', gravity: 3, inten: 1.5 });
    if (e.crit) { c.dir.hitstop(0.035); c.sound('crit', 0.45, 1.3); } else c.sound('hit', 0.22, 1.4 + h1(e.t) * 0.3);
    return true;
  },

  idle(c, uid, dt) {
    const u = c.battle?.byId.get(uid);
    const flow = u?.mem.flow ?? 0;
    if (flow < 3) return;
    const acc = (wispT.get(uid) ?? 0) + dt;
    const every = 0.5 - flow * 0.045;
    if (acc < every) { wispT.set(uid, acc); return; }
    wispT.set(uid, 0);
    const p = c.pos(uid);
    if (!p) return;
    const a = h1(c.time * 17 + uid) * 6.28;
    c.vfx.burst({ x: p.x + Math.cos(a) * 0.35, z: p.z + Math.sin(a) * 0.3, y: 0.1, n: 1, speed: [0.8, 1.2], dir: a + Math.PI / 2, spread: 0.1, up: [0.5, 1], life: [0.3, 0.5], size: [1, 2], colors: [W0, W1, W2], kind: 'spark', swirl: 2.5, inten: 1.0 });
  },
};

const wispT = new Map<number, number>();

export default fx;
