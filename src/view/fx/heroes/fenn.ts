/**
 * Fenn, Bogbrewer — Venom.
 *  passive  Toxin Tips: darts leave a dripping green poison on their mark
 *  attack   Venom Dart: a thin dart from his blowpipe with a green fume wake
 *  ability  Plague Flask: a corked flask spins through the air and smashes into a bubbling poison
 *           cloud that lingers 3s
 *  special  Miasma Bloom: a fat seed-pod lobs onto the enemy, bursts into a giant toxic flower and floods
 *           a wide area with rolling miasma for 4s
 */
import type { HeroFx, ProjDraw } from '../api';
import { Kind, E, hexc, mixc, DT, chest, pt, ring, puff, repeatFx, hexR, h1, put, type C3, type FxCtx } from './_kitB';

const V0: C3 = hexc('#f2ffd0');
const V1: C3 = hexc('#b8ff4a');
const V2: C3 = hexc('#4ac02a');
const V3: C3 = hexc('#1a5a20');
const PURP: C3 = hexc('#b45aff');
const PURP2: C3 = hexc('#4a1a7a');
const GAS: C3 = [0.5, 0.72, 0.3];
const GLASS: C3 = hexc('#cfe8e0');

function trail(p: { mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

function cloud(c: FxCtx, x: number, z: number, R: number, dur: number, big: boolean) {
  let t = 0;
  c.vfx.run({
    life: dur,
    update: (dt) => {
      t += dt;
      const rate = big ? 0.25 : 0.3;
      if (h1(t * 61) > rate) {
        const a = h1(t * 13) * 6.28, r = h1(t * 7) * R * 0.85;
        c.vfx.burst({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.7, y: 0.15, n: 1, speed: [0.1, 0.4], up: [0.1, 0.4], life: [0.8, 1.3], size: big ? [6, 11] : [5, 10], colors: [GAS, mixc(GAS, PURP2, 0.4)], kind: 'smoke', additive: false, drag: 1, swirl: 0.6 });
      }
      // bubbles pop up through the murk
      if (h1(t * 43) > 0.5) {
        const a = h1(t * 3) * 6.28, r = h1(t * 17) * R * 0.8;
        c.vfx.burst({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r * 0.7, y: 0.05, n: 1, speed: [0, 0.1], up: [0.6, 1.1], life: [0.4, 0.7], size: [1, 2], colors: [V0, V1], kind: 'glow', inten: 1.2 });
      }
    },
    draw: (out) => {
      const k = t / dur;
      const a = Math.min(1, t / 0.25) * (k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1);
      const w = R * 60 * 1.15;
      put(out, 'fx', Kind.Disc, x, z, 0.015, w, w * 0.383, V2, V3, { a: a * 0.34, p1: 2.5, bias: -40 });
      // a sickly rim marks where it's unsafe to stand
      put(out, 'add', Kind.Ring, x, z, 0.02, w, w * 0.383, V1, V2, { a: a, p1: 1, p2: 0.55 - 0.15 * Math.sin(t * 5), inten: 0.7, bias: -36 });
      put(out, 'add', Kind.Glow, x, z, 0.03, w * 1.1, w * 0.42, V1, V3, { p1: 1.4, a: a * (0.3 + 0.08 * Math.sin(t * 4)), inten: 0.55, bias: -35 });
      out.lights.push({ x: out.cam.sx(x), y: out.cam.sy(z, 0.3), z: 20, r: w * 0.9, col: V1, i: 0.25 * a });
    },
  });
}

const flask = (pod: boolean): ProjDraw => ({
  arc: pod ? 1.8 : 1.2,
  fly(c, p, dt, out) {
    const s = pod ? 18 : 9;
    put(out, 'fx', Kind.Orb, p.x, p.z, p.y, s, s, pod ? PURP2 : GLASS, pod ? PURP : V2, { inten: 1.0, bias: 2 });
    put(out, 'add', Kind.Glow, p.x, p.z, p.y, s * 2, s * 2, pod ? PURP : V1, V3, { p1: 1.6, inten: 0.4, bias: 1 });
    if (pod) put(out, 'add', Kind.Runes, p.x, p.z + 0.01, p.y, 30, 30, V1, V3, { p1: 0, p2: 2, rot: c.time * 5, inten: 0.6, bias: 3 });
    trail(p, dt, 0.03, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.2], up: [-0.3, 0.1], life: [0.3, 0.6], size: [1, 2], colors: [V1, V2], kind: 'glow', gravity: 2, inten: 1.2 }));
  },
});

const fx: HeroFx = {
  projectiles: {
    venomDart: {
      arc: 0.12,
      fly(c, p, dt, out) {
        put(out, 'fx', Kind.Beam, p.x, p.z, p.y, 12, 2, V0, V2, { rot: p.ang, p2: 0, inten: 1.0, bias: 3 });
        put(out, 'add', Kind.Glow, p.x, p.z, p.y, 14, 6, V1, V3, { rot: p.ang, p1: 1.6, inten: 0.5, bias: 2 });
        trail(p, dt, 0.025, () => c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.15], up: [0, 0.2], life: [0.25, 0.4], size: [2, 3], colors: [GAS, mixc(GAS, V3, 0.5)], kind: 'smoke', additive: false, drag: 3 }));
      },
    },
    plagueFlask: flask(false),
    miasmaSeed: flask(true),
  },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    const h = pt(c, e.u, e.slot === 'cast' ? 'handR' : 'tip');
    if (e.slot === 'cast') {
      if (h) repeatFx(c, wind, 0.06, () => c.vfx.burst({ x: h.x, z: h.z + 0.02, y: h.y, n: 1, speed: [0, 0.2], up: [0.4, 0.8], life: [0.3, 0.5], size: [1, 2], colors: [V0, V1], kind: 'glow', inten: 1.3 }));
      c.sound('cast', 0.25, 1.4);
      return;
    }
    // special: toxic fumes boil up around him
    repeatFx(c, wind, 0.05, () => puff(c, p.x, p.z, 1, GAS, [4, 7], { speed: [0.3, 0.8], up: [0.3, 0.8], radius: 0.5 }));
    if (h) c.vfx.shape({ kind: Kind.Glow, x: h.x, z: h.z + 0.02, y: h.y, w: E.lerp(4, 24, E.in), col: V1, col2: PURP, life: wind, inten: 0.8 });
    c.sound('charge', 0.35, 0.8);
  },

  impact(c, e) {
    if (e.slot === 'attack') {
      const h = pt(c, e.u, 'tip');
      if (h) puff(c, h.x, h.z, 1, GAS, [2, 3], { y: h.y, speed: [0.2, 0.5] });
      c.sound('shoot', 0.18, 1.8 + h1(e.t) * 0.2);
    } else c.sound('whoosh', 0.35, e.slot === 'special' ? 0.7 : 1.4);
  },

  fx: {
    plagueFlask(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 1);
      c.dir.shake(1.2, 0.1);
      ring(c, x, z, V0, V2, R * 70, 0.35, { thick: 0.2 });
      c.vfx.burst({ x, z, y: 0.4, n: 10, speed: [1.5, 3], up: [0.5, 2], life: [0.3, 0.5], size: [1, 2], colors: [GLASS, V0], kind: 'shard', gravity: 8, inten: 1.2 });
      c.vfx.burst({ x, z, y: 0.3, n: 12, speed: [1, 2.6], up: [1, 2.5], life: [0.3, 0.6], size: [1, 2], colors: [V0, V1, V2], kind: 'square', gravity: 6, inten: 1.3 });
      puff(c, x, z, 10, GAS, [5, 9], { y: 0.4, speed: [0.8, 2], up: [0.3, 1], radius: 0.4, life: [0.6, 1] });
      cloud(c, x, z, R, e.data.dur ?? 3, false);
      c.vfx.light({ x, z: z + 0.3, y: 0.4, col: V1, r: 2, i: E.lerp(0.6, 0), life: 0.4 });
      c.sound('ice', 0.4, 1.8);
      c.sound('dark', 0.3, 1.4);
    },

    miasmaBloom(c, e) {
      const x = e.x, z = e.z, R = hexR(e.data.r ?? 2.5);
      c.dir.shake(2.4, 0.2);
      c.dir.shock(x, z, 0.5, 120, 0.4);
      // the pod splits into a huge toxic flower
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        c.vfx.shape({ kind: Kind.Petal, layer: 'fx', x: x + Math.cos(a) * 0.4, z: z + Math.sin(a) * 0.3, y: 0.3, w: E.lerp(8, 36, E.outBack), h: E.lerp(6, 22, E.outBack), rot: a, col: PURP, col2: PURP2, alpha: E.fadeOut(0.6), life: 1.2, delay: i * 0.02, inten: 1.0 });
      }
      c.vfx.shape({ kind: Kind.Glow, x, z, y: 0.5, w: E.lerp(30, R * 60 * 1.2, E.out), col: V1, col2: PURP2, alpha: E.fadeOut(0.2), life: 0.4, inten: 0.6 });
      ring(c, x, z, V0, V2, R * 70, 0.5, { thick: 0.15, inten: 1.2 });
      ring(c, x, z, PURP, PURP2, R * 55, 0.6, { thick: 0.3, inten: 0.9, delay: 0.08 });
      c.vfx.burst({ x, z, y: 0.4, n: 24, speed: [1.5, 4], up: [1, 3], life: [0.4, 0.8], size: [1, 2], colors: [V0, V1, PURP], kind: 'spark', gravity: 3, inten: 1.5, radius: 0.3 });
      c.vfx.burst({ x, z, y: 0.6, n: 10, speed: [0.5, 2], up: [1, 2.5], life: [1, 1.6], size: [2, 3], colors: [PURP, V1], kind: 'petal', gravity: 1.5, additive: false, radius: 0.5 });
      puff(c, x, z, 18, GAS, [7, 13], { y: 0.4, speed: [1.5, 3.2], up: [0.2, 0.8], radius: 0.6, life: [0.9, 1.4] });
      cloud(c, x, z, R, e.data.dur ?? 4, true);
      c.vfx.light({ x, z: z + 0.5, y: 0.5, col: V1, r: R + 1.5, i: E.lerp(0.8, 0), life: 0.6 });
      c.sound('boom', 0.5, 1.1);
      c.sound('dark', 0.5, 0.8);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return false;
    if (e.tag === 'poison') {
      if (h1(e.t + e.u) > 0.5) c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 2, speed: [0.2, 0.6], up: [0.3, 0.8], life: [0.3, 0.5], size: [1, 2], colors: [V0, V1, V2], kind: 'glow', inten: 1.2 });
      return true;
    }
    if (e.dtype !== 'phys') return false;
    c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 4, speed: [0.5, 1.6], up: [0, 1], life: [0.2, 0.4], size: [1, 2], colors: [V0, V1, V2], kind: 'square', gravity: 5, inten: 1.3 });
    c.sound(e.crit ? 'crit' : 'arrowhit', e.crit ? 0.4 : 0.18, 1.5 + h1(e.t) * 0.2);
    return true;
  },

  idle(c, uid, dt) {
    const acc = (fume.get(uid) ?? 0) + dt;
    if (acc < 0.45) { fume.set(uid, acc); return; }
    fume.set(uid, 0);
    const q = c.point(uid, 'handL') ?? c.point(uid, 'chest');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.1], up: [0.3, 0.6], life: [0.5, 0.8], size: [1, 2], colors: [V1, V2], kind: 'glow', inten: 1.1, drag: 1 });
  },
};

const fume = new Map<number, number>();

export default fx;
