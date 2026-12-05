/**
 * Oakheart, the Elder — Grove.
 *  passive  Deep Roots: while standing still and hurt, faint root rings glow at his feet and green motes rise
 *  attack   Branch Slam: heavy overhead slam (dust, crack, shock, leaves); alternating backhand swipe with a bark-brown
 *           crescent and a leaf shower
 *  ability  Thornwall: the ground trembles, glowing root veins spread, then baked pixel thorn-roots erupt in a radial
 *           wave across the 2-hex area with dirt bursts; a green shock ring marks the edge
 *  special  Grove of Ages: a bloom wave rolls out 3 hexes; pixel flowers and grass sprout and sway for 5s, pollen and
 *           fireflies drift up, and root pulses ripple out on every root tick (0s, 2s, 4s)
 */
import type { HeroFx } from '../api';
import {
  Kind, E, hexc, mixc, WHITE, DT, chest, sAng, lerpP, ring, puff, repeatFx, crescent, converge, nextCount,
  hexR, h1, put, atlas, sprite, after, type C3, type FxCtx, type P3, type Atlas,
} from './_kitB';

const G0: C3 = hexc('#123a16');
const G1: C3 = hexc('#2f9a3a');
const G2: C3 = hexc('#5ad24a');
const G3: C3 = hexc('#8dff6a');
const G4: C3 = hexc('#d8ffb0');
const BARK: C3 = hexc('#7a4a26');
const BARK2: C3 = hexc('#3a2414');
const DIRT: C3 = hexc('#8a7058');
const POLLEN: C3 = hexc('#fff2a0');
const PINK: C3 = hexc('#ff9ad5');
const ATLAS = '/art/fx/heroesB/atlas.png';
const ATLAS_J = '/art/fx/heroesB/atlas.json';

function leaves(c: FxCtx, p: P3, n: number, o: { speed?: [number, number]; up?: [number, number]; radius?: number; delay?: number; dir?: number; spread?: number } = {}) {
  c.vfx.burst({ x: p.x, z: p.z, y: p.y, n, speed: o.speed ?? [0.6, 1.8], up: o.up ?? [0.8, 2], dir: o.dir, spread: o.spread, life: [0.6, 1.1], size: [2, 3], colors: [G3, G2, G1], kind: 'petal', gravity: 1.4, drag: 2.5, radius: o.radius, delay: o.delay, inten: 1.0 });
}

/** a pixel-art sprite that plays frames over its life (true colours) */
function anim(c: FxCtx, A: Atlas | null, name: string, x: number, z: number, life: number, o: { y?: number; delay?: number; scale?: number; grow?: number; hold?: number; shrink?: number; flip?: boolean; layer?: 'fx' | 'add'; inten?: number; flash?: C3 } = {}) {
  if (!A) return;
  const n = A.fr[name]?.length ?? 1;
  let t = -(o.delay ?? 0);
  const grow = o.grow ?? 0.25, shrink = o.shrink ?? 0.25;
  c.vfx.run({
    life: life + (o.delay ?? 0),
    update: (dt) => { t += dt; },
    draw: (out) => {
      if (t < 0) return;
      let f: number;
      let a = 1;
      if (t < grow) f = (t / grow) * (n - 1);
      else if (t > life - shrink) { const k = (t - (life - shrink)) / shrink; f = (1 - k) * (n - 1); a = 1 - k * 0.5; }
      else f = n - 1;
      sprite(out, A, name, f, x, z, o.y ?? 0, { anchor: 'bottom', scale: o.scale, flip: o.flip, layer: o.layer ?? 'fx', inten: o.inten ?? 1, a, flash: o.flash, flashA: o.flash ? Math.max(0, 1 - t / 0.12) * 0.8 : 0 });
    },
  });
}

const regenT = new Map<number, number>();

const fx: HeroFx = {
  assets: [ATLAS, ATLAS_J],

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    if (e.slot === 'cast') {
      // the earth trembles; root veins glow out from his feet
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, follow: e.u, x: 0, z: 0, y: 0, w: E.lerp(20, hexR(2) * 60 * 0.85, E.in), p1: 12, p2: 1, col: G3, col2: G0, inten: E.lerp(0.3, 1.3), life: wind + 0.05, e3: e.t });
      c.vfx.shape({ kind: Kind.Ring, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(40, 20, E.in), p1: 1, p2: 0.3, col: G3, col2: G1, life: wind, inten: 1 });
      repeatFx(c, wind, 0.07, () => {
        const q = c.pos(e.u);
        if (q) c.vfx.burst({ x: q.x, z: q.z, y: 0.05, n: 2, speed: [0.1, 0.4], up: [0.6, 1.2], life: [0.2, 0.35], size: [1, 2], colors: [DIRT, BARK2], kind: 'square', gravity: 6, radius: 1.6, additive: false });
      });
      c.dir.shake(1, wind);
      c.sound('quake', 0.35, 1.4);
      return;
    }
    // special: gathering of life — leaves spiral up around the elder, golden-green light in his branches
    const h = c.point(e.u, 'head') ?? { ...p, y: 1.8 };
    converge(c, p.x, p.z, 0.2, 1.8, 16, wind, [G3, G2, G1], { kind: 'petal', size: [2, 3], swirl: 0.9, yTo: h.y + 0.3, inten: 1.0, seed: e.t });
    converge(c, p.x, p.z, 0.2, 2.4, 12, wind * 0.9, [POLLEN, G3], { kind: 'square', size: [1, 1], swirl: -0.6, yTo: h.y, inten: 1.5, seed: e.t + 3 });
    c.vfx.shape({ kind: Kind.Glow, x: h.x, z: h.z + 0.05, y: h.y + 0.2, w: E.lerp(6, 34, E.in), col: G4, col2: G1, alpha: E.fadeOut(0.9), life: wind + 0.1, inten: 0.8 });
    c.vfx.shape({ kind: Kind.Runes, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(24, 80, E.outBack), p1: 0.8, p2: 4, col: G3, col2: G1, alpha: E.fadeOut(0.85), life: wind + 0.15, inten: 0.9 });
    c.vfx.light({ follow: e.u, x: 0, z: 0.5, y: 1.2, col: G3, r: 3, i: E.lerp(0.2, 0.8), life: wind });
    c.sound('charge', 0.4, 1.2);
    c.sound('heal', 0.4, 0.6);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const s = chest(c, e.u), t = chest(c, e.target), tp = c.pos(e.target);
    if (!s || !t || !tp) return;
    const n = nextCount('oak', e.u) % 2;
    const wdir = Math.atan2(t.z - s.z, t.x - s.x);
    if (n === 0) {
      // overhead slam: impact at the target's feet
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: tp.x, z: tp.z, y: 0, w: 36, p1: 8, p2: 0, col: BARK2, col2: BARK2, alpha: E.fadeOut(0.5), life: 0.9, e3: e.t });
      ring(c, tp.x, tp.z, G4, G2, 42, 0.25, { thick: 0.25, inten: 1.0 });
      c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.05, y: t.y - 0.2, w: E.lerp(18, 3, E.out), col: G4, col2: G2, life: 0.12, inten: 1.4, depthBias: 220 });
      puff(c, tp.x, tp.z, 6, [0.7, 0.62, 0.5], [3, 6]);
      c.vfx.burst({ x: tp.x, z: tp.z, y: 0.15, n: 6, speed: [1, 2.4], up: [1, 2.6], life: [0.35, 0.6], size: [1, 2], colors: [DIRT, BARK2], kind: 'square', gravity: 8, additive: false });
      leaves(c, { ...t, y: t.y + 0.3 }, 3, { speed: [0.3, 1] });
      c.dir.shake(1.5, 0.1);
      c.sound('hit', 0.4, 0.55);
      c.sound('quake', 0.22, 1.6);
    } else {
      // backhand swipe
      const ang = sAng(s, t);
      const at = lerpP(s, t, 0.75);
      crescent(c, at, ang + 1.4, { r: 21, span: 1.8, thick: 0.45, col: hexc('#c89a5a'), col2: BARK, life: 0.16, layer: 'fx' });
      crescent(c, at, ang + 1.4, { r: 21, span: 1.8, thick: 0.15, col: G4, col2: G2, life: 0.16, inten: 1.2 });
      leaves(c, t, 6, { dir: wdir, spread: 1.6, speed: [1.2, 2.6], up: [0.6, 1.8] });
      c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.05, y: t.y, w: E.lerp(14, 3, E.out), col: G4, col2: G2, life: 0.1, inten: 1.4, depthBias: 220 });
      c.sound('whoosh', 0.35, 0.7);
      c.sound('hit', 0.35, 0.7);
    }
  },

  fx: {
    thornwall(c, e) {
      const A = atlas(c, ATLAS, ATLAS_J);
      const x = e.x, z = e.z;
      const R = hexR(e.data.r ?? 2);
      // radial eruption: thorns on rings of increasing radius
      let k = 0;
      for (const [rr, cnt] of [[0.75, 6], [1.45, 9], [2.15, 12]] as [number, number][]) {
        for (let i = 0; i < cnt; i++) {
          const a = (i / cnt) * Math.PI * 2 + h1(k + x) * 0.5 + rr;
          const r = rr + (h1(k * 3.7 + z) - 0.5) * 0.35;
          const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * 0.95;
          const d = rr * 0.08 + h1(k * 2.1) * 0.04;
          const sc = 0.7 + h1(k * 5.3) * 0.45 - rr * 0.05;
          anim(c, A, 'thorn', px, pz, 0.95, { delay: d, scale: sc, grow: 0.12, shrink: 0.25, flip: Math.cos(a) < 0, flash: G4 });
          c.vfx.burst({ x: px, z: pz, y: 0.08, n: 2, speed: [0.4, 1.2], up: [1, 2.4], life: [0.3, 0.5], size: [1, 2], colors: [DIRT, BARK2], kind: 'square', gravity: 8, additive: false, delay: d });
          if (k % 3 === 0) puff(c, px, pz, 1, [0.66, 0.58, 0.46], [3, 5], { delay: d });
          k++;
        }
      }
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: R * 60 * 0.95, p1: 14, p2: 1, col: G3, col2: G0, inten: E.lerp(1.3, 0), alpha: E.fadeOut(0.5), life: 1.1, e3: x * 5 + z });
      ring(c, x, z, G3, G1, R * 60 * 1.05, 0.45, { thick: 0.12, inten: 1.0, delay: 0.1 });
      c.vfx.light({ x, z: z + 0.5, y: 0.4, col: G3, r: R + 0.5, i: E.lerp(0.6, 0), life: 0.5 });
      c.dir.shake(3, 0.2);
      c.dir.shock(x, z, 0.5, 120, 0.4);
      c.sound('quake', 0.6, 1.1);
      c.sound('shield', 0.4, 0.7);
    },

    grove(c, e) {
      const A = atlas(c, ATLAS, ATLAS_J);
      const dur = e.data.dur ?? 5;
      const x = e.x, z = e.z;
      const R = hexR(e.data.r ?? 3);
      // bloom wave + lush ground tint
      ring(c, x, z, G3, G1, R * 60 * 1.05, 0.7, { thick: 0.08, inten: 0.85 });
      ring(c, x, z, G2, G0, R * 60 * 0.8, 0.8, { thick: 0.16, inten: 0.5, delay: 0.1 });
      c.vfx.shape({ kind: Kind.Glow, layer: 'ground', flat: true, x, z, y: 0, w: (k) => R * 60 * Math.min(1, k * dur / 0.6) * 1.05, p1: 0.5, col: hexc('#3a7a2e'), col2: hexc('#2a5a26'), inten: 0, alpha: (k) => 0.42 * E.fadeInOut(0.04, 0.85)(k), life: dur + 0.4, depthBias: 3 });
      c.vfx.shape({ kind: Kind.Runes, flat: true, x, z, y: 0.03, w: E.lerp(40, R * 60 * 0.9, E.out), p1: 0.4, p2: 5, col: G2, col2: G1, alpha: E.fadeOut(0.3), life: 1.0, inten: 0.6 });
      // flowers and grass sprout as the wave passes (sized for a 3-hex area)
      const kinds = ['flower_pink', 'flower_white', 'flower_gold', 'flower_blue', 'grass', 'grass'];
      const N = 46;
      for (let i = 0; i < N; i++) {
        const a = h1(i * 1.37 + x) * Math.PI * 2;
        const r = Math.sqrt(h1(i * 2.91 + z)) * R * 0.95;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r * 0.92;
        const d = (r / R) * 0.55 + h1(i * 7.1) * 0.08;
        const nm = kinds[Math.floor(h1(i * 4.3) * kinds.length)];
        anim(c, A, nm, px, pz, dur - d + 0.2, { delay: d, grow: 0.3, shrink: 0.45, flip: h1(i * 9.1) > 0.5, inten: 1.0, scale: nm === 'grass' ? 1 : 1.25 });
      }
      // petals burst outward with the wave
      c.vfx.burst({ x, z, y: 0.6, n: 26, speed: [2, 4.5], up: [0.6, 2], life: [0.7, 1.2], size: [2, 3], colors: [WHITE, PINK, hexc('#ff6ab0')], kind: 'petal', gravity: 1.2, drag: 2, radius: 0.4, inten: 1.0 });
      leaves(c, { x, z, y: 0.5 }, 14, { speed: [2, 4], radius: 0.5 });
      c.vfx.light({ x, z: z + 0.6, y: 0.8, col: G3, r: R + 1, i: (k: number) => (k < 0.1 ? 0.5 : 0.18) * (1 - k), life: dur });
      // pollen + fireflies drift through the grove for its duration
      repeatFx(c, dur, 0.12, (i) => {
        const a = h1(i * 3.3 + 1) * 6.28, r = Math.sqrt(h1(i * 1.9 + 2)) * R * 0.9;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (i % 3 === 0) c.vfx.burst({ x: px, z: pz, y: 0.3, n: 1, speed: [0.05, 0.25], up: [0.3, 0.7], life: [1, 1.6], size: [1, 2], colors: [POLLEN, G3, G2], kind: 'glow', inten: 0.9 });
        else c.vfx.burst({ x: px, z: pz, y: 0.2, n: 1, speed: [0, 0.2], up: [0.4, 0.9], life: [0.8, 1.2], size: [1, 1], colors: [G4, POLLEN], kind: 'square', inten: 1.5 });
      });
      // root ticks at 0s, 2s, 4s: a vine pulse rolls outward
      for (const tt of [0, 2, 4]) {
        if (tt >= dur) continue;
        after(c, tt + 0.05, () => {
          c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0, w: R * 60, p1: 16, p2: 1, col: G3, col2: G0, inten: E.lerp(0.9, 0), alpha: E.fadeOut(0.4), life: 0.9, e3: tt + x });
          ring(c, x, z, G3, G1, R * 60 * 1.05, 0.6, { thick: 0.06, inten: 0.7, from: 0.15 });
          for (const u of c.battle.units) {
            if (!u.alive || u.team === c.team(e.u)) continue;
            const q = c.pos(u.uid);
            if (!q || Math.hypot(q.x - x, q.z - z) > R + 0.3) continue;
            anim(c, A, 'thorn', q.x - 0.22, q.z + 0.05, 0.7, { scale: 0.5, grow: 0.1, shrink: 0.2, flash: G4 });
            anim(c, A, 'thorn', q.x + 0.22, q.z + 0.02, 0.7, { scale: 0.45, grow: 0.12, shrink: 0.2, flip: true, delay: 0.04 });
          }
          c.sound('quake', 0.25, 1.8);
        });
      }
      c.dir.flash(G4, 0.06, 0.2);
      c.dir.shake(2, 0.2);
      c.dir.tint([0.96, 1.07, 0.94], 0.3, 1.0, 0.8);
      c.sound('holy', 0.6, 0.7);
      c.sound('heal', 0.5, 0.8);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at = { x: t.x + (h1(e.t + e.u) - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t * 3 + e.u) - 0.5) * 0.2 };
    if (e.dtype === 'magic') {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(14, 3, E.out), col: G4, col2: G2, life: 0.12, inten: 1.4, depthBias: 220 });
      leaves(c, at, 3, { speed: [0.6, 1.6] });
      return true;
    }
    if (e.crit) {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(24, 3, E.out), col: WHITE, col2: G3, life: 0.12, inten: 1.6, depthBias: 220 });
      c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: 8, speed: [1.5, 3.5], up: [0, 2], life: [0.3, 0.5], size: [1, 2], colors: [hexc('#c89a5a'), BARK, BARK2], kind: 'shard', gravity: 7, additive: false });
      c.dir.hitstop(0.05);
      c.dir.shake(2.5, 0.12);
      c.sound('crit', 0.55, 0.7);
    }
    return true;
  },

  idle(c, uid, dt, out) {
    // Deep Roots: rooted in place and hurt -> regenerating
    const u = c.battle.byId.get(uid);
    if (!u || u.hp >= u.maxHp || c.battle.tick - u.lastMoved <= 20) return;
    const p = c.pos(uid);
    if (!p) return;
    const T = c.time * 2 + uid;
    const pulse = 0.5 + 0.5 * Math.sin(T * 2);
    put(out, 'add', Kind.Ring, p.x, p.z, 0.03, 34 + pulse * 4, (34 + pulse * 4) * 0.766, G2, G1, { p1: 1, p2: 0.55 - pulse * 0.2, inten: 0.8, bias: -30 });
    const acc = (regenT.get(uid) ?? 0) + dt;
    regenT.set(uid, acc > 0.28 ? 0 : acc);
    if (acc > 0.28) {
      c.vfx.burst({ x: p.x, z: p.z, y: 0.1, n: 1, speed: [0, 0.15], up: [0.5, 1], life: [0.6, 1], size: [1, 1], colors: [G4, G3, G2], kind: 'square', radius: 0.45, inten: 1.4 });
    }
  },
};

void mixc;

export default fx;
