/**
 * Morwen, Hollowveil — Shadow.
 *  passive  Grave Harvest: a pale soul wisp rises from a fallen enemy and spirals into her skull lantern
 *  attack   Raven Bolt: a shadow raven (flapping feather pair + violet wake) dives at the target
 *  ability  Hex of Withering: a violet hex sigil brands each victim's head for 3s while black ichor drips
 *           and motes are drained toward Morwen
 *  special  Night of Ravens: the sky goes to midnight, the moon glare rises, a murder of ravens sweeps
 *           across the battlefield and each enemy is struck by a diving raven; allies are mended by violet motes
 */
import type { HeroFx, ProjDraw } from '../api';
import {
  Kind, E, hexc, mixc, DT, chest, head, pt, ring, repeatFx, converge, h1, put, beam,
  type C3, type FxCtx, type P3,
} from './_kitB';

const V0: C3 = hexc('#f0d8ff');
const V1: C3 = hexc('#c77bff');
const V2: C3 = hexc('#7a3ad0');
const V3: C3 = hexc('#2a1040');
const INK: C3 = hexc('#120a1c');
const INK2: C3 = hexc('#3a2a4a');
const SOUL: C3 = hexc('#bfffe8');
const SOUL2: C3 = hexc('#4ad0a0');

function trail(p: { mem: Record<string, number> }, dt: number, every: number, fn: () => void) {
  p.mem.tr = (p.mem.tr ?? 0) + dt;
  while (p.mem.tr > every) { p.mem.tr -= every; fn(); }
}

type Out = Parameters<NonNullable<ProjDraw['fly']>>[3];

/** a pixel raven: body + two flapping feather wings, angled along its flight */
export function raven(out: Out, x: number, z: number, y: number, ang: number, t: number, s = 1, glow = true) {
  const flap = Math.sin(t * 22);
  put(out, 'fx', Kind.Feather, x, z, y, 14 * s, 6 * s, INK, INK2, { rot: ang, inten: 1.0, bias: 3 });
  const wy = 4 * s * flap;
  put(out, 'fx', Kind.Feather, x, z, y + (0.06 + wy * 0.012) * s, 16 * s, 5 * s, INK, INK2, { rot: ang - 1.2 - flap * 0.6, inten: 1.0, bias: 2 });
  put(out, 'fx', Kind.Feather, x, z, y - (0.02 + wy * 0.008) * s, 15 * s, 5 * s, INK, INK2, { rot: ang + 1.2 + flap * 0.6, inten: 1.0, bias: 4 });
  put(out, 'add', Kind.Square, x + Math.cos(ang) * 0.12 * s, z, y + 0.02, 2, 2, V0, V1, { inten: 2, bias: 5 });
  if (glow) put(out, 'add', Kind.Glow, x, z, y, 26 * s, 20 * s, V1, V3, { p1: 1.8, inten: 0.45, bias: 1 });
}

const ravenBolt: ProjDraw = {
  arc: 0.35,
  fly(c, p, dt, out) {
    raven(out, p.x, p.z, p.y, p.ang, c.time + p.id, 1);
    trail(p, dt, 0.03, () => {
      c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.2], up: [-0.2, 0.2], life: [0.25, 0.45], size: [1, 2], colors: [V1, V2, V3], kind: 'glow', inten: 1.0 });
      if (h1(p.mem.tr * 999 + p.id) > 0.75) c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0.1, 0.4], up: [0, 0.3], life: [0.5, 0.8], size: [2, 3], colors: [INK, INK2], kind: 'petal', gravity: 0.8, additive: false });
    });
    c.vfx.light({ x: p.x, z: p.z, y: p.y, col: V1, r: 1, i: 0.35, life: dt * 1.01 });
  },
  land(c, p) {
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z + 0.04, y: p.y, w: E.lerp(8, 24, E.out), col: V1, col2: V3, alpha: E.fadeOut(0.2), life: 0.2, inten: 0.9 });
    c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 5, speed: [0.6, 1.6], up: [0.2, 1.2], life: [0.4, 0.7], size: [2, 3], colors: [INK, INK2], kind: 'petal', gravity: 1.2, additive: false });
    c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 4, speed: [1, 2], up: [0, 1], life: [0.15, 0.3], size: [1, 2], colors: [V0, V1], kind: 'spark', inten: 1.4 });
  },
};

const fx: HeroFx = {
  projectiles: { raven: ravenBolt },

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    const lan = pt(c, e.u, 'lantern') ?? pt(c, e.u, 'tip') ?? { ...p, y: 1.4 };
    if (e.slot === 'attack') {
      c.vfx.shape({ kind: Kind.Glow, x: lan.x, z: lan.z + 0.03, y: lan.y, w: E.lerp(6, 16, E.in), col: V1, col2: V3, life: wind, inten: 0.7 });
      return;
    }
    if (e.slot === 'cast') {
      c.vfx.shape({ kind: Kind.Runes, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(16, 56, E.outBack), p1: 1.6, p2: 3, col: V1, col2: V3, alpha: E.fadeOut(0.85), life: wind + 0.25, inten: 1.0 });
      converge(c, lan.x, lan.z, lan.y, 1.1, 10, wind, [V0, V1, V2], { kind: 'glow', size: [1, 2], swirl: 0.7, inten: 1.4, seed: e.t });
      c.sound('cast', 0.4, 0.8);
      return;
    }
    // special: midnight falls
    c.dir.sky(hexc('#06040e'), hexc('#2a1440'), hexc('#3a2a5a'), 0.45, wind * 0.6, wind + 1.6, 1.0);
    c.dir.darken(0.35, wind * 0.5, wind + 1.2, 0.8);
    c.vfx.shape({ kind: Kind.Runes, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(20, 90, E.outBack), p1: 2.2, p2: 4, col: V1, col2: V3, alpha: E.fadeOut(0.85), life: wind + 0.4, inten: 1.1 });
    c.vfx.shape({ kind: Kind.Glow, x: lan.x, z: lan.z + 0.03, y: lan.y, w: E.lerp(10, 40, E.out), col: V0, col2: V2, life: wind + 0.2, inten: 0.8 });
    repeatFx(c, wind, 0.08, (i) => {
      const a = h1(i * 4.3 + e.t) * 6.28;
      c.vfx.burst({ x: p.x + Math.cos(a) * 1.3, z: p.z + Math.sin(a) * 1.1, y: 0.3 + h1(i) * 0.8, n: 1, speed: [1.2, 1.6], dir: a + Math.PI, spread: 0.1, up: [0.5, 1], life: [0.5, 0.7], size: [2, 3], colors: [INK, INK2], kind: 'petal', swirl: 1.5, additive: false });
    });
    c.sound('charge', 0.45, 0.6);
  },

  impact(c, e) {
    if (e.slot === 'attack') c.sound('shoot', 0.22, 0.7 + h1(e.t) * 0.1);
  },

  fx: {
    graveHarvest(c, e) {
      // a soul wisp rises from the fallen and spirals into Morwen's lantern
      const from: P3 = { x: e.x, z: e.z, y: 0.6 };
      let t = 0;
      const life = 0.9;
      c.vfx.run({
        life,
        update: (dt) => {
          t += dt;
          const q = c.point(e.u, 'lantern') ?? chest(c, e.u);
          if (!q) return;
          const k = E.inOut(Math.min(1, t / life));
          const sw = Math.sin(k * Math.PI) * 0.6;
          const x = from.x + (q.x - from.x) * k + Math.cos(k * 9) * sw * 0.4, z = from.z + (q.z - from.z) * k, y = from.y + (q.y - from.y) * k + sw;
          c.vfx.burst({ x, z, y, n: 1, speed: [0, 0.15], up: [0, 0.2], life: [0.2, 0.4], size: [1, 2], colors: [SOUL, SOUL2], kind: 'glow', inten: 1.5 });
        },
      });
      c.vfx.shape({ kind: Kind.Glow, x: e.x, z: e.z, y: 0.5, w: E.lerp(10, 30, E.out), col: SOUL, col2: SOUL2, alpha: E.fadeOut(0.2), life: 0.4, inten: 0.8 });
      setTimeoutFx(c, life, () => {
        const q = chest(c, e.u);
        if (!q) return;
        c.vfx.shape({ kind: Kind.Glow, follow: e.u, x: 0, z: 0.02, y: q.y - (c.pos(e.u)?.y ?? 0), w: E.lerp(30, 6, E.out), col: SOUL, col2: SOUL2, life: 0.3, inten: 1.0 });
        c.sound('spell', 0.25, 1.6);
      });
    },

    witherHex(c, e) {
      const dur = e.data.dur ?? 3;
      c.vfx.shape({ kind: Kind.Runes, follow: e.target, x: 0, z: 0.03, y: 1.9, w: E.lerp(30, 20, E.outBack), rot: (k) => k * 4, p1: 0, p2: 3, col: V1, col2: V3, alpha: E.fadeInOut(0.08, 0.85), life: dur, inten: 1.1 });
      c.vfx.shape({ kind: Kind.Ring, flat: true, follow: e.target, x: 0, z: 0, y: 0.03, w: 36, p1: 1, p2: 0.6, col: V2, col2: V3, alpha: E.fadeInOut(0.1, 0.85), life: dur, inten: 0.8 });
      const s = c.point(e.u, 'lantern') ?? chest(c, e.u), t = chest(c, e.target);
      if (s && t) beam(c, s, t, { col: V1, col2: V3, h: E.lerp(6, 1, E.in), life: 0.3, inten: 1.2, kind: Kind.Lightning, noise: 0.5 });
      repeatFx(c, dur, 0.12, (i) => {
        const q = chest(c, e.target);
        if (!q) return;
        c.vfx.burst({ x: q.x + (h1(i * 3.3) - 0.5) * 0.3, z: q.z, y: q.y + 0.2, n: 1, speed: [0, 0.1], up: [-0.6, -0.2], life: [0.4, 0.6], size: [1, 2], colors: [V3, INK], kind: 'square', gravity: 2, additive: false });
        if (i % 3 === 0) {
          c.vfx.burst({ x: q.x, z: q.z, y: q.y, n: 1, speed: [0.3, 0.6], up: [0.3, 0.6], life: [0.3, 0.5], size: [1, 2], colors: [V0, V1, V2], kind: 'glow', inten: 1.2 });
        }
      });
      c.sound('spell', 0.35, 0.6);
    },

    nightOfRavens(c, e) {
      const dur = e.data.dur ?? 1.4;
      // a murder of ravens sweeping across the battlefield (world-space band moving across x)
      const n = 26;
      let t = 0;
      c.vfx.run({
        life: dur + 0.4,
        update: (dt) => { t += dt; },
        draw: (out) => {
          for (let i = 0; i < n; i++) {
            const st = h1(i * 3.7) * 0.5;
            const k = (t - st) / (dur * 0.8);
            if (k < 0 || k > 1) continue;
            const row = (h1(i * 1.3) - 0.5) * 9;
            const x = -9 + k * 18 + Math.sin(k * 6 + i) * 0.5;
            const z = row + Math.sin(k * 4 + i * 2) * 0.4;
            const y = 2.2 + h1(i * 5.1) * 1.6 + Math.sin(k * 8 + i) * 0.25;
            raven(out, x, z, y, -0.15 + Math.sin(k * 6 + i) * 0.2, t * 1.3 + i, 1.1 + h1(i) * 0.5, i % 3 === 0);
          }
        },
      });
      // the moon glare high above
      c.vfx.shape({ kind: Kind.Glow, x: e.x || 0, z: -6, y: 7, w: E.lerp(40, 120, E.out), col: V0, col2: V2, alpha: E.fadeInOut(0.2, 0.8), life: dur + 0.8, inten: 0.6 });
      repeatFx(c, dur, 0.15, () => c.sound('whoosh', 0.3, 1.2 + h1(c.time * 3) * 0.4));
      c.sound('roar', 0.35, 1.9);
    },

    ravenStrike(c, e) {
      const t = chest(c, e.target);
      if (!t) return;
      // a raven dives from high above onto the victim
      let k0 = 0;
      const life = 0.22;
      const sx = t.x - 1.2, sy = t.y + 3;
      c.vfx.run({
        life,
        update: (dt) => { k0 += dt; },
        draw: (out) => {
          const k = E.in(Math.min(1, k0 / life));
          raven(out, sx + (t.x - sx) * k, t.z, sy + (t.y - sy) * k, -0.9, c.time * 2 + e.target, 1.3);
        },
      });
      setTimeoutFx(c, life, () => {
        c.vfx.shape({ kind: Kind.Glow, x: t.x, z: t.z + 0.04, y: t.y, w: E.lerp(10, 34, E.out), col: V1, col2: V3, alpha: E.fadeOut(0.2), life: 0.25, inten: 1.0 });
        c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.05, y: t.y, w: E.lerp(26, 3, E.out), col: V0, col2: V1, life: 0.14, inten: 1.5 });
        c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 7, speed: [0.8, 2], up: [0.3, 1.5], life: [0.5, 0.9], size: [2, 3], colors: [INK, INK2], kind: 'petal', gravity: 1.2, additive: false });
        const h = head(c, e.target);
        if (h) c.vfx.shape({ kind: Kind.Runes, follow: e.target, x: 0, z: 0.03, y: 1.8, w: 16, p1: 0, p2: 2, col: V2, col2: V3, alpha: E.fadeInOut(0.1, 0.8), life: 1.5, inten: 0.8 });
        c.dir.shake(0.8, 0.06);
        c.sound('hit', 0.3, 0.7);
      });
    },

    ravenMend(c, e) {
      const q = chest(c, e.target);
      if (!q) return;
      converge(c, q.x, q.z, q.y, 0.7, 8, 0.4, [V0, SOUL, SOUL2], { kind: 'glow', size: [1, 2], swirl: 0.5, inten: 1.3, seed: e.target });
      ring(c, q.x, q.z, SOUL, V2, 30, 0.4, { thick: 0.2, inten: 0.8, delay: 0.3 });
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    if (e.tag === 'wither') {
      c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 2, speed: [0.2, 0.6], up: [0.4, 0.9], life: [0.3, 0.5], size: [1, 2], colors: [V1, V2, V3], kind: 'glow', inten: 1.1 });
      return true;
    }
    if (e.tag === 'ravens') return true;
    c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(e.crit ? 20 : 12, 2, E.out), col: V0, col2: V1, life: 0.12, inten: 1.4, depthBias: 220 });
    c.sound(e.crit ? 'crit' : 'hit', e.crit ? 0.4 : 0.2, 0.9 + h1(e.t) * 0.2);
    return true;
  },

  idle(c, uid, dt) {
    // the skull lantern breathes violet light and sheds a mote now and then
    const acc = (moteT.get(uid) ?? 0) + dt;
    if (acc < 0.3) { moteT.set(uid, acc); return; }
    moteT.set(uid, 0);
    const q = c.point(uid, 'lantern');
    if (!q) return;
    c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.15], up: [0.2, 0.5], life: [0.5, 0.9], size: [1, 1], colors: [mixc(V0, V1, 0.5), V2, V3], kind: 'glow', inten: 1.2 });
    c.vfx.light({ x: q.x, z: q.z, y: q.y, col: V1, r: 1.2, i: 0.3, life: 0.32 });
  },
};

const moteT = new Map<number, number>();

function setTimeoutFx(c: FxCtx, delay: number, fn: () => void) {
  let t = 0, done = false;
  c.vfx.run({ life: delay + 0.1, update: (dt) => { t += dt; if (!done && t >= delay) { done = true; fn(); } } });
}

export default fx;
