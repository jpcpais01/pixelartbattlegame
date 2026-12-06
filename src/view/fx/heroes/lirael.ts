/**
 * Lirael, Crimsonveil — Blood.
 *  attack   Twin Crescents: crossing crimson crescents (X / double-arc / rising cross variety), cut lines, blood flecks
 *  ability  Crimson Waltz: blood vortex wind-up, two ground-skimming spin arcs (1 hex), splatter decal, petal storm;
 *           bloodLink: a chain of blood beads streams to each healed ally
 *  special  Blood Moon Requiem: the sky bleeds, a baked pixel blood moon rises over the board, crimson rays strike
 *           every enemy, then the moon pulses with each heal tick (4s) as essence rises from the bleeding
 */
import type { HeroFx } from '../api';
import {
  Kind, E, hexc, mixc, WHITE, DT, chest, head, pt, sAng, lerpP, ring, puff, repeatFx, shape2, crescent, converge, nextCount,
  hexR, atlas, sprite, h1, type C3, type FxCtx, type P3,
} from './_kitB';

const B0: C3 = hexc('#2a020c');
const B1: C3 = hexc('#5a0a1e');
const B2: C3 = hexc('#9a1033');
const B3: C3 = hexc('#ff4d6d');
const B4: C3 = hexc('#ff9aa8');
const B5: C3 = hexc('#ffe0e6');
const ROSE: C3 = hexc('#ff7a9a');
const ATLAS = '/art/fx/heroesB/atlas.png';
const ATLAS_J = '/art/fx/heroesB/atlas.json';

function flecks(c: FxCtx, p: P3, dir: number, n: number, spd = 2.2) {
  c.vfx.burst({ x: p.x, z: p.z, y: p.y, n, speed: [spd * 0.4, spd], up: [0.4, 2.2], dir, spread: 1.4, life: [0.3, 0.55], size: [1, 2], colors: [B3, B2, B1], kind: 'square', gravity: 8, drag: 1.5, additive: false });
}

function cutLine(c: FxCtx, p: P3, ang: number, len: number, delay = 0) {
  c.vfx.shape({ kind: Kind.Square, x: p.x, z: p.z + 0.02, y: p.y, w: E.lerp(len * 0.3, len, E.out), h: 1, rot: ang, col: B5, life: 0.07, delay, inten: 1.6, depthBias: 260 });
  c.vfx.shape({ kind: Kind.Square, layer: 'fx', x: p.x, z: p.z + 0.02, y: p.y, w: len, h: 1, rot: ang, col: B2, alpha: E.fadeOut(0.2), life: 0.16, delay: delay + 0.07, depthBias: 260 });
}

const fx: HeroFx = {
  assets: [ATLAS, ATLAS_J],

  act(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const wind = Math.max(0.15, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      // blade glints just before the cut
      for (const nm of ['tip', 'tipL']) {
        const q = pt(c, e.u, nm);
        if (q) c.vfx.shape({ kind: Kind.Sparkle, x: q.x, z: q.z + 0.03, y: q.y, w: E.lerp(9, 0, E.in), col: WHITE, col2: B3, life: 0.14, delay: wind * 0.55, inten: 2.2 });
      }
      return;
    }
    if (e.slot === 'cast') {
      // blood gathers into a vortex at her feet, petals spiral in
      c.vfx.shape({ kind: Kind.Vortex, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(24, 62, E.out), p1: 3, p2: 3.5, col: B2, col2: B1, alpha: E.fadeInOut(0.2, 0.8), life: wind + 0.1, inten: 0.6 });
      converge(c, p.x, p.z, 0.3, 1.5, 14, wind, [ROSE, B3, B2], { kind: 'petal', size: [2, 3], swirl: 0.7, yTo: 0.8, inten: 1.4, seed: e.t });
      converge(c, p.x, p.z, 0.9, 1.2, 8, wind * 0.9, [B4, B3, B2], { kind: 'square', size: [1, 2], swirl: -0.5, yTo: 0.7, seed: e.t + 9, inten: 1.5 });
      c.vfx.light({ follow: e.u, x: 0, z: 0, y: 0.6, col: B3, r: E.lerp(1, 2), i: 0.6, life: wind + 0.1 });
      c.sound('cast', 0.4, 0.8);
      return;
    }
    // special: blood rises, the sky starts to bleed, every enemy is marked
    c.dir.sky(hexc('#1c0309'), hexc('#7a1426'), hexc('#5a1222'), 0.45, wind * 0.8, 2.2, 1.2);
    c.vfx.shape({ kind: Kind.Flame, follow: e.u, x: 0, z: 0.05, y: 0.9, w: 26, h: 46, col: B2, col2: B0, alpha: E.fadeInOut(0.25, 0.75), life: wind + 0.2, inten: 0.75, e3: 4 });
    repeatFx(c, wind, 0.05, () => {
      const q = c.pos(e.u);
      if (q) c.vfx.burst({ x: q.x, z: q.z, y: 0.1, n: 2, speed: [0, 0.3], up: [1.4, 3], life: [0.4, 0.7], size: [1, 2], colors: [B4, B3, B2], kind: 'ember', radius: 0.7, inten: 1.8 });
    });
    c.vfx.shape({ kind: Kind.Runes, flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(20, 70, E.outBack), p1: -1.5, p2: 4, col: B3, col2: B2, alpha: E.fadeOut(0.85), life: wind + 0.2, inten: 1.5 });
    for (const en of c.battle.units) {
      if (!en.alive || en.team === c.team(e.u)) continue;
      c.vfx.shape({ kind: Kind.Runes, flat: true, follow: en.uid, x: 0, z: 0, y: 0.03, w: E.lerp(10, 30, E.out), p1: 2, p2: 2, col: B3, col2: B1, alpha: E.fadeInOut(0.4, 0.9), life: wind, inten: 1.2 });
    }
    c.vfx.light({ follow: e.u, x: 0, z: 0.5, y: 0.6, col: B3, r: 3, i: E.lerp(0.2, 0.9), life: wind + 0.1 });
    c.sound('dark', 0.55, 1.1);
    c.sound('charge', 0.35, 0.8);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const s = chest(c, e.u), t = chest(c, e.target);
    if (!s || !t) return;
    const ang = sAng(s, t);
    const wdir = Math.atan2(t.z - s.z, t.x - s.x);
    const n = nextCount('lir', e.u) % 3;
    const at = lerpP(s, t, 0.82);
    if (n === 0) {
      // crossing X
      crescent(c, at, ang - 0.95, { r: 17, span: 1.5, thick: 0.34, col: B5, col2: B3, life: 0.13 });
      crescent(c, at, ang + 0.95, { r: 17, span: 1.5, thick: 0.34, col: B5, col2: B3, life: 0.13, delay: 0.06, mirror: true });
      cutLine(c, at, ang + 0.7, 20, 0.02);
      cutLine(c, at, ang - 0.7, 20, 0.08);
    } else if (n === 1) {
      // parallel double arc
      crescent(c, { ...at, y: at.y + 0.18 }, ang - 1.5, { r: 20, span: 1.3, thick: 0.3, col: B5, col2: B3, life: 0.12 });
      crescent(c, { ...at, y: at.y - 0.18 }, ang - 1.5, { r: 20, span: 1.3, thick: 0.3, col: B4, col2: B2, life: 0.12, delay: 0.05 });
      cutLine(c, { ...at, y: at.y + 0.1 }, ang + 0.15, 22, 0.02);
    } else {
      // rising cross: upward crescent + falling petals
      crescent(c, at, -Math.PI / 2 + 0.2, { r: 19, span: 1.7, thick: 0.36, col: B5, col2: B3, life: 0.14, mirror: true });
      crescent(c, at, ang, { r: 15, span: 1.4, thick: 0.3, col: B4, col2: B2, life: 0.12, delay: 0.07 });
      c.vfx.burst({ x: at.x, z: at.z, y: at.y + 0.2, n: 4, speed: [0.3, 1], up: [0.6, 1.4], life: [0.5, 0.8], size: [2, 3], colors: [ROSE, B3, B2], kind: 'petal', gravity: 1.6, drag: 2, inten: 1.3 });
    }
    flecks(c, t, wdir, 4);
    c.vfx.light({ x: t.x, z: t.z, y: t.y, col: B3, r: 1.3, i: 0.6, life: 0.15 });
    c.sound('slash', 0.38, 1.05 + n * 0.08);
    c.sound('slash', 0.3, 1.3, );
  },

  fx: {
    crimsonWaltz(c, e) {
      const p = c.pos(e.u) ?? { x: e.x, z: e.z, y: 0 };
      const R = hexR(1) * 30;
      // two spinning arcs that skim the ground ring of adjacent hexes
      shape2(c, { kind: Kind.Slash, follow: e.u, x: 0, z: 0.02, y: 0.75, w: R * 2.1, h: R * 2.1 * 0.62, rot: 0.4, p1: E.lerp(0.05, 1, E.out), p2: 6.2, e0: 0.13, col: B4, col2: B2, life: 0.24, inten: 1.1 });
      shape2(c, { kind: Kind.Slash, follow: e.u, x: 0, z: 0.02, y: 0.45, w: R * 1.9, h: R * 1.9 * 0.6, rot: 3.5, p1: E.lerp(0.05, 1, E.out), p2: 6.2, e0: 0.12, col: B3, col2: B1, life: 0.26, delay: 0.07, inten: 0.9 });
      shape2(c, { kind: Kind.Slash, layer: 'fx', follow: e.u, x: 0, z: 0.03, y: 0.6, w: R * 2.0, h: R * 2.0 * 0.6, rot: 2.0, p1: E.lerp(0.05, 1, E.out), p2: 6.2, e0: 0.2, col: B2, col2: B0, life: 0.3, delay: 0.03 });
      ring(c, p.x, p.z, B3, B1, R * 2.2, 0.35, { thick: 0.12, inten: 1.0 });
      // blood splatter decal
      c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: p.x, z: p.z, y: 0, w: R * 1.7, p1: 11, p2: 1, col: hexc('#c8243e'), col2: B1, inten: E.lerp(1.4, 0), alpha: E.fadeOut(0.5), life: 1.2, e3: p.x * 7 + e.t });
      c.vfx.burst({ x: p.x, z: p.z, y: 0.6, n: 10, speed: [1.6, 3.4], up: [0.4, 2], life: [0.5, 0.9], size: [2, 3], colors: [B3, B2, B1], kind: 'petal', gravity: 1.8, drag: 2.2, radius: 0.3, additive: false });
      c.vfx.burst({ x: p.x, z: p.z, y: 0.6, n: 6, speed: [1.6, 3], up: [0.4, 2], life: [0.4, 0.7], size: [2, 2], colors: [ROSE, B3], kind: 'petal', gravity: 1.8, drag: 2.2, radius: 0.3, inten: 1 });
      c.vfx.burst({ x: p.x, z: p.z, y: 0.7, n: 12, speed: [2, 4], up: [-0.5, 1.5], life: [0.15, 0.3], size: [1, 2], colors: [B4, B3, B2], kind: 'spark', gravity: 3, radius: 0.4, inten: 1.4 });
      c.vfx.light({ x: p.x, z: p.z + 0.6, y: 0.3, col: B3, r: 2.6, i: E.lerp(0.6, 0), life: 0.4 });
      c.dir.shake(2, 0.14);
      c.sound('whoosh', 0.55, 0.9);
      c.sound('slash', 0.5, 0.75);
    },

    bloodLink(c, e) {
      const life = 0.55;
      let t = 0;
      c.vfx.run({
        life: life + 0.05,
        update: (dt) => { t += dt; },
        draw: (out) => {
          const a = chest(c, e.u), b = chest(c, e.target);
          if (!a || !b) return;
          for (let i = 0; i < 6; i++) {
            const k = (t / life) * 1.35 - i * 0.07;
            if (k <= 0 || k >= 1) continue;
            const q = lerpP(a, b, E.inOut(k));
            const wob = Math.sin(k * Math.PI * 2 + i) * 0.18 * Math.sin(k * Math.PI);
            const sx = out.cam.sx(q.x), sy = out.cam.sy(q.z, q.y + wob + Math.sin(k * Math.PI) * 0.5);
            const sz = i === 0 ? 5 : 4 - i * 0.4;
            out.add.push({ i: { x: Math.round(sx - sz / 2), y: Math.round(sy - sz / 2), w: Math.round(sz), h: Math.round(sz), kind: Kind.Orb, col: [B4[0], B4[1], B4[2], 1], col2: [B2[0], B2[1], B2[2], 1], depth: out.cam.depth(q.z, 50), inten: 1.8 } });
            if (i === 0) out.add.push({ i: { x: Math.round(sx - 7), y: Math.round(sy - 7), w: 14, h: 14, kind: Kind.Glow, col: [B3[0], B3[1], B3[2], 1], col2: [B1[0], B1[1], B1[2], 1], p1: 1.8, depth: out.cam.depth(q.z, 49), inten: 1.1 } });
          }
        },
      });
      const b = chest(c, e.target);
      if (b) {
        c.vfx.shape({ kind: Kind.Glow, follow: e.target, x: 0, z: 0.02, y: b.y - (c.pos(e.target)?.y ?? 0), w: E.lerp(10, 34, E.out), col: B4, col2: B2, alpha: E.fadeOut(0.3), life: 0.3, delay: life * 0.72, inten: 1.4 });
        c.vfx.burst({ follow: e.target, x: 0, z: 0, y: 0.4, n: 6, speed: [0.2, 0.6], up: [0.8, 1.8], life: [0.4, 0.7], size: [2, 3], colors: [ROSE, B3, B2], kind: 'petal', gravity: 0.8, radius: 0.4, delay: life * 0.72, inten: 1.3 });
      }
    },

    bloodMoon(c, e) {
      const dur = e.data.dur ?? 4;
      const A = atlas(c, ATLAS, ATLAS_J);
      // moon sits in the sky behind the far edge of the board, drifting toward Lirael's side
      const p = c.pos(e.u) ?? { x: 0, z: 0, y: 0 };
      const mx = p.x * 0.2, mz = -3.0, my = 4.3;
      const life = dur + 0.9;
      const fade = (k: number) => (k < 0.08 ? k / 0.08 : k > 0.82 ? 1 - (k - 0.82) / 0.18 : 1);
      const rise = (k: number) => my - 1.3 * (1 - E.out(Math.min(1, k * life / 0.55)));
      // halo + corona behind the moon
      c.vfx.shape({ kind: Kind.Shock, x: mx, z: mz - 0.05, y: rise, w: (k) => 66 + Math.sin(k * life * 12.6) * 3, p1: 0.4, p2: 0.2, col: B3, col2: B1, alpha: fade, life, inten: 0.7, e3: 5, depthBias: 2590 });
      c.vfx.shape({ kind: Kind.Shock, x: mx, z: mz - 0.05, y: rise, w: (k) => 84 + Math.sin(k * life * 9) * 4, p1: 0.2, p2: 0.5, col: B2, col2: B1, alpha: fade, life, inten: 0.6, e3: 11, depthBias: 2590 });
      c.vfx.shape({ kind: Kind.Ring, x: mx, z: mz - 0.04, y: rise, w: (k) => 50 + Math.sin(k * life * 12.6) * 2, p1: 1, p2: 0.45, col: B4, col2: B3, alpha: fade, life, inten: 0.8, depthBias: 2604 });
      if (A) {
        c.vfx.run({
          life,
          draw: (out, k) => {
            const a = fade(k);
            if (a <= 0.02) return;
            sprite(out, A, 'moon', 0, mx, mz, rise(k), { layer: 'fx', a, inten: 1.15, bias: 2600 });
          },
        });
      } else {
        c.vfx.shape({ kind: Kind.Orb, layer: 'fx', x: mx, z: mz, y: rise, w: 38, col: B3, col2: B1, alpha: fade, life, inten: 1.3, depthBias: 2600 });
      }
      c.vfx.shape({ kind: Kind.Sparkle, x: mx, z: mz + 0.05, y: my, w: E.lerp(16, 64, E.out), col: B5, col2: B3, alpha: E.fadeOut(0.2), life: 0.25, delay: 0.3, inten: 1.4, depthBias: 2604 });
      // crimson rays to every enemy
      const enemies = c.battle.units.filter((u) => u.alive && u.team !== c.team(e.u));
      const moonP: P3 = { x: mx, z: mz, y: my };
      enemies.forEach((en, i) => {
        const t = chest(c, en.uid);
        if (!t) return;
        const d = 0.32 + i * 0.035;
        c.vfx.shape({
          kind: Kind.Beam, x: (moonP.x + t.x) / 2, z: Math.max(moonP.z, t.z) + 0.01, y: (moonP.y + t.y) / 2,
          w: Math.hypot((t.x - moonP.x) * 30, ((t.z - moonP.z) * 0.766 - (t.y - moonP.y) * 0.82) * 30), h: E.lerp(7, 1, E.in), rot: sAng(moonP, t),
          col: B4, col2: B2, p2: 0.5, alpha: E.fadeOut(0.4), life: 0.3, delay: d, inten: 1.7,
        });
        c.vfx.shape({ kind: Kind.Glow, follow: en.uid, x: 0, z: 0.03, y: t.y - (c.pos(en.uid)?.y ?? 0), w: E.lerp(8, 22, E.out), col: B3, col2: B1, alpha: E.fadeOut(0.3), life: 0.3, delay: d + 0.05, inten: 1.0 });
        c.vfx.shape({ kind: Kind.Runes, flat: true, follow: en.uid, x: 0, z: 0, y: 0.03, w: E.lerp(36, 26, E.out), p1: 2.5, p2: 2, col: B3, col2: B1, alpha: E.fadeOut(0.5), life: 0.9, delay: d, inten: 1.5 });
        flecks(c, t, h1(i) * 6.28, 6, 1.6);
      });
      c.dir.flash(B3, 0.16, 0.3);
      c.dir.ca(0.45, 0.3);
      c.dir.shake(2, 0.2);
      c.dir.hitstop(0.05);
      c.vfx.light({ x: mx, z: -3, y: 2, col: B3, r: 6, i: (k: number) => (k < 0.1 ? 0.6 : 0.3) * (1 - k), life: dur });
      c.sound('dark', 0.7, 0.8);
      c.sound('spell', 0.5, 0.7);
      // the requiem: every heal tick the moon pulses, essence rises from the bleeding and falls on allies
      repeatFx(c, dur - 0.1, 0.5, (i) => {
        c.vfx.shape({ kind: Kind.Ring, x: mx, z: mz - 0.02, y: my, w: E.lerp(44, 90, E.out), p1: 2, p2: E.lerp(0, 1, E.in), col: B4, col2: B2, life: 0.45, inten: 0.9, depthBias: 2604 });
        for (const u of c.battle.units) {
          if (!u.alive) continue;
          const q = c.pos(u.uid);
          if (!q) continue;
          if (u.team !== c.team(e.u)) {
            c.vfx.burst({ x: q.x, z: q.z, y: q.y + 0.9, n: 2, speed: [0, 0.2], up: [1.6, 2.6], life: [0.5, 0.8], size: [1, 2], colors: [B4, B3, B2], kind: 'glow', radius: 0.25, inten: 1.5 });
          } else if (i % 2 === 0) {
            c.vfx.shape({ kind: Kind.Beam, x: q.x, z: q.z + 0.02, y: q.y + 2.2, w: 60, h: E.lerp(5, 1), rot: Math.PI / 2, col: B4, col2: B2, p2: 0.6, alpha: E.fadeOut(0.3), life: 0.3, inten: 1.2 });
            c.vfx.burst({ x: q.x, z: q.z, y: q.y + 1.6, n: 3, speed: [0, 0.2], up: [-2, -1], life: [0.35, 0.5], size: [1, 2], colors: [B5, B4, B3], kind: 'star', radius: 0.3, inten: 1.6 });
          }
        }
      }, 0.5);
    },
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at = { x: t.x + (h1(e.t + e.u) - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t * 3 + e.u) - 0.5) * 0.25 };
    if (e.tag === 'bleed') {
      c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: 2, speed: [0.1, 0.4], up: [0, 0.6], life: [0.35, 0.55], size: [1, 2], colors: [B3, B2, B1], kind: 'square', gravity: 6, additive: false });
      c.vfx.shape({ kind: Kind.Glow, x: at.x, z: at.z, y: at.y, w: E.lerp(5, 11, E.out), col: B2, col2: B1, alpha: E.fadeOut(0.2), life: 0.16, inten: 0.9 });
      return true;
    }
    if (e.dtype === 'magic') {
      // waltz cuts
      const s = c.pos(e.src);
      const ang = s ? Math.atan2((t.z - s.z) * 0.766, t.x - s.x) : 0;
      crescent(c, at, ang + 1.2, { r: 12, span: 1.6, thick: 0.35, col: B5, col2: B3, life: 0.12, delay: 0.04 });
      flecks(c, at, s ? Math.atan2(t.z - s.z, t.x - s.x) : 0, 5);
      c.sound('hit', 0.3, 1.2);
      return true;
    }
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(e.crit ? 22 : 11, 3, E.out), col: B5, col2: B3, life: 0.1, inten: 1.5, depthBias: 260 });
    if (e.crit) {
      const s = c.pos(e.src);
      const ang = s ? Math.atan2((t.z - s.z) * 0.766, t.x - s.x) : 0;
      crescent(c, at, ang - 1.6, { r: 24, span: 1.2, thick: 0.4, col: B5, col2: B3, life: 0.14, delay: 0.03, inten: 1.5 });
      c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: 10, speed: [1, 3.5], up: [-0.5, 2], life: [0.15, 0.35], size: [1, 2], colors: [WHITE, B4, B3], kind: 'spark', gravity: 4 });
      c.dir.hitstop(0.045);
      c.dir.shake(2, 0.1);
      c.sound('crit', 0.55, 1.1);
    } else c.sound('hit', 0.28, 1 + h1(e.t) * 0.3);
    return true;
  },
  // a faint crimson haze curls off the twin blades
  idle(c, uid, dt) {
    const acc = (idleT.get(uid) ?? 0) + dt;
    if (acc < 0.32) { idleT.set(uid, acc); return; }
    idleT.set(uid, 0);
    const side = (flip.get(uid) ?? 0) ^ 1;
    flip.set(uid, side);
    const q = c.point(uid, side ? 'tipL' : 'tip');
    if (q) c.vfx.burst({ x: q.x, z: q.z + 0.02, y: q.y, n: 1, speed: [0, 0.12], up: [0.25, 0.55], life: [0.45, 0.75], size: [1, 1], colors: [B3, B4, B2], kind: 'glow', inten: 1.1, drag: 1.2 });
  },
};

const idleT = new Map<number, number>();
const flip = new Map<number, number>();

void head;
void puff;
void mixc;

export default fx;
