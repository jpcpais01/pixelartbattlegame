/**
 * Grimmet, the Runeforged golem. Forge orange inside blue rune-stone: every
 * blow grinds out gravel, Furnace Heart stokes the chest brighter as he takes
 * damage, Forge Beam opens the furnace into a white-hot beam (thicker the more
 * heat he stored), and Earthforge raises a ring of rune pillars from the
 * ground.
 */
import type { HeroFx } from '../api';
import { DT } from '../../../sim/battle';
import { ASSETS, Kind, E, hexc, mixc, WHITE, PPU, type C3, type FxCtx, chest, pt, shape, sheet, drawSpr, debris, dust, later, clamp01 } from './_kitA';
import { ring, beam, h1, converge } from './_kitB';

const FORGE: C3 = hexc('#ffb04a');
const FORGE2: C3 = hexc('#d8501c');
const HOT: C3 = hexc('#fff4c8');
const RUNE: C3 = hexc('#7ad8ff');
const RUNE2: C3 = hexc('#2a6ab8');
const STONE: C3 = hexc('#8a8a9a');

const heat = new Map<number, number>();

function gravel(c: FxCtx, x: number, z: number, y: number, n: number) {
  c.vfx.burst({ x, z, y, n, speed: [0.8, 2.2], up: [0.5, 2], life: [0.3, 0.6], size: [1, 2], colors: [STONE, mixc(STONE, [0.3, 0.3, 0.35], 0.5)], kind: 'square', gravity: 9, additive: false });
}

/** rune pillars rising out of the ground in a ring */
function pillars(c: FxCtx, x: number, z: number, R: number, n: number) {
  const S = sheet(c);
  const names = ['pillarA', 'pillarB', 'pillarC', 'pillarD'];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const px = x + Math.cos(a) * R, pz = z + Math.sin(a) * R * 0.85;
    const d = (i % 3) * 0.03 + h1(i) * 0.04;
    let t = -d;
    c.vfx.run({
      life: 1.5 + d,
      update: (dt) => { t += dt; },
      draw: (out) => {
        if (t < 0 || !S) return;
        const rise = E.outBack(clamp01(t / 0.16)), sink = t > 1.1 ? 1 - (t - 1.1) / 0.4 : 1;
        const r = S.r[names[i % 4]];
        if (r) drawSpr(out, S.tex, r, px, pz, 0, { reveal: Math.min(rise, sink), inten: 1.05, layer: 'fx', flash: t < 0.1 ? 0.6 : 0, flashCol: RUNE });
      },
    });
    later(c, d, () => { dust(c, px, pz, 3, { radius: 0.15, speed: [0.4, 1.2] }); gravel(c, px, pz, 0.2, 3); });
  }
}

const fx: HeroFx = {
  assets: ASSETS,

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') return;
    const h = pt(c, e.u, 'heart') ?? chest(c, e.u);
    if (e.slot === 'cast') {
      // the furnace door grinds open: heat shimmer and sparks pulled into the chest
      if (h) {
        shape(c, { kind: Kind.Glow, layer: 'add', x: h.x, z: h.z + 0.04, y: h.y, w: E.lerp(10, 50, E.in), col: HOT, col2: FORGE2, life: wind, inten: 0.8 });
        converge(c, h.x, h.z + 0.03, h.y, 1.1, 10, wind, [HOT, FORGE, FORGE2], { kind: 'ember', size: [1, 2] });
      }
      c.vfx.light({ follow: e.u, x: 0, z: 0, y: 1, col: FORGE, r: 2.5, i: E.lerp(0.1, 0.7, E.in), life: wind });
      c.sound('charge', 0.4, 0.7);
      return;
    }
    // Earthforge: runes light up along his arms, the ground starts to hum
    shape(c, { kind: Kind.Runes, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.02, w: E.lerp(40, 160, E.out), p1: 0.4, p2: 5, col: RUNE, col2: RUNE2, alpha: E.fadeInOut(0.2, 0.9), life: wind + 0.2, inten: 1 });
    c.dir.shake(1, wind);
    c.sound('quake', 0.3, 0.8);
  },

  impact(c, e) {
    if (e.slot !== 'attack') return;
    const t = chest(c, e.target);
    if (!t) return;
    shape(c, { kind: Kind.Shock, layer: 'add', x: t.x, z: t.z + 0.04, y: t.y, w: E.lerp(10, 38, E.out), p1: 0.35, p2: E.lerp(0, 1, E.in), col: HOT, col2: FORGE2, life: 0.2, inten: 1.3 });
    gravel(c, t.x, t.z, t.y, 6);
    c.dir.shake(1.2, 0.08);
    c.sound('hit', 0.35, 0.7);
  },

  fx: {
    furnaceStoke(c, e) {
      heat.set(e.u, e.data.k ?? 0);
      const h = pt(c, e.u, 'heart');
      if (!h) return;
      shape(c, { kind: Kind.Glow, layer: 'add', x: h.x, z: h.z + 0.04, y: h.y, w: E.lerp(30, 6, E.out), col: HOT, col2: FORGE, life: 0.3, inten: 1.2 });
      c.vfx.burst({ x: h.x, z: h.z, y: h.y, n: 4, speed: [0.3, 1], up: [0.6, 1.4], life: [0.3, 0.5], size: [1, 1], colors: [HOT, FORGE], kind: 'ember', inten: 1.5 });
      c.sound('fire', 0.2, 0.8);
    },

    forgeBeam(c, e) {
      heat.set(e.u, 0);
      const s = pt(c, e.u, 'heart') ?? chest(c, e.u);
      if (!s) return;
      const k = Math.min(1, e.data.heat ?? 0);
      const to = { x: e.data.tx, z: e.data.tz, y: 0.6 };
      const w = 1 + k * 0.9;
      c.dir.shake(2.5 + k * 2, 0.3);
      c.dir.hitstop(0.04 + k * 0.03);
      beam(c, s, to, { col: WHITE, col2: HOT, h: E.lerp(12 * w, 2, E.in), life: 0.45, inten: 2.2, noise: 0.25 });
      beam(c, s, to, { col: FORGE, col2: FORGE2, h: E.lerp(30 * w, 6, E.in), life: 0.55, inten: 1.1, noise: 0.7 });
      beam(c, s, to, { col: RUNE, col2: RUNE2, h: E.lerp(4, 40 * w, E.out), alpha: E.fadeOut(0.2), life: 0.4, inten: 0.6, noise: 0.9 });
      // scorched line and molten splatter at the far end
      const L = Math.hypot(to.x - s.x, to.z - s.z), n = Math.round(L / 0.35);
      for (let i = 1; i <= n; i++) {
        const q = i / n, x = s.x + (to.x - s.x) * q, z = s.z + (to.z - s.z) * q;
        shape(c, { kind: Kind.Glow, layer: 'add', flat: true, x, z, y: 0.02, w: 26 * w, col: FORGE, col2: FORGE2, p1: 1.4, alpha: E.fadeOut(0.3), life: 1.0, delay: q * 0.06, inten: 0.7 });
      }
      c.vfx.burst({ x: to.x, z: to.z, y: 0.5, n: 14, speed: [1, 3], up: [1, 3], life: [0.3, 0.6], size: [1, 2], colors: [HOT, FORGE, FORGE2], kind: 'ember', gravity: 7, inten: 1.7 });
      c.vfx.light({ x: (s.x + to.x) / 2, z: (s.z + to.z) / 2, y: 0.8, col: FORGE, r: 3 + k * 2, i: E.lerp(0.6, 0), life: 0.5 });
      c.sound('beam', 0.55, 0.7 - k * 0.1);
      c.sound('fire', 0.4, 0.8);
    },

    earthforge(c, e) {
      const x = e.x, z = e.z, R = (e.data.r ?? 2) * 1.1;
      c.dir.shake(5, 0.35);
      c.dir.hitstop(0.07);
      c.dir.shock(x, z, 1, 6, 0.6);
      ring(c, x, z, WHITE, RUNE2, R * PPU * 2.4, 0.5, { thick: 0.2, inten: 2 });
      ring(c, x, z, FORGE, FORGE2, R * PPU * 1.8, 0.6, { thick: 0.14, delay: 0.08 });
      shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0.01, w: R * PPU * 1.6, col: hexc('#2a2430'), col2: FORGE, alpha: E.fadeOut(0.5), life: 2.6, p1: 0.7, e3: x * 3 + z });
      shape(c, { kind: Kind.Runes, layer: 'add', flat: true, x, z, y: 0.02, w: R * PPU * 2, p1: 0.4, p2: 7, col: RUNE, col2: RUNE2, alpha: E.fadeOut(0.4), life: 1.2, inten: 1.1 });
      pillars(c, x, z, R * 0.75, 8);
      dust(c, x, z, 18, { radius: 0.9, speed: [1.5, 3.5] });
      debris(c, x, z, 0.1, ['rockA', 'rockB', 'rockC', 'rockD'], 10, { speed: [1.5, 3.5], up: [3, 5.5] });
      c.vfx.light({ x, z, y: 1, col: RUNE, r: 4.5, i: E.lerp(0.6, 0, E.out), life: 0.8 });
      c.sound('quake', 0.7, 0.7);
      c.sound('boom', 0.5, 0.6);
    },
  },

  hit(c, e) {
    if (e.dtype !== 'magic') return false;
    const t = chest(c, e.u);
    if (!t) return false;
    c.vfx.burst({ x: t.x, z: t.z, y: t.y, n: 4, speed: [0.6, 1.6], up: [0.4, 1.4], life: [0.25, 0.45], size: [1, 1], colors: [HOT, FORGE, FORGE2], kind: 'ember', gravity: 5, inten: 1.6 });
    return true;
  },

  idle(c, uid, dt, out) {
    // the furnace heart glows brighter as heat is stored; embers leak from it
    const h = c.point(uid, 'heart');
    if (!h) return;
    const k = heat.get(uid) ?? 0;
    const fl = 0.8 + 0.2 * Math.sin(c.time * 9 + uid);
    out.add.push({ i: { x: Math.round(out.cam.sx(h.x) - 8 - k * 6), y: Math.round(out.cam.sy(h.z + 0.04, h.y) - 8 - k * 6), w: Math.round(16 + k * 12), h: Math.round(16 + k * 12), kind: Kind.Glow, col: [HOT[0], HOT[1], HOT[2], 0.6 + k * 0.4], col2: [FORGE2[0], FORGE2[1], FORGE2[2], 1], p1: 1.5, inten: (0.5 + k * 0.8) * fl, depth: out.cam.depth(h.z + 0.04, 60) } });
    if (c.vfx.rand() < dt * (1 + k * 6)) c.vfx.burst({ x: h.x, z: h.z + 0.02, y: h.y, n: 1, speed: [0, 0.15], up: [0.3, 0.7], life: [0.3, 0.5], size: [1, 1], colors: [HOT, FORGE, FORGE2], kind: 'ember', inten: 1.5 });
  },
};

export default fx;
