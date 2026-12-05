/**
 * Vex, Stormstrike — Storm. Spinning baked chakram sprites with ghost trails
 * that boomerang back to his hand, crisp pixel lightning, a thunder-blink
 * X-strike, and Stormwheel: both chakrams ricochet down the chain while
 * lightning drops on every enemy they touch.
 */
import type { HeroFx, ProjDraw } from '../api';
import { DT } from '../../../sim/battle';
import { hexDist } from '../../../sim/hex';
import type { Unit } from '../../../sim/battle';
import {
  ASSETS, Kind, E, hexc, mixc, WHITE, type C3, type FxCtx, type P3, type FxOut,
  chest, pt, sheet, drawSpr, quad, line, bolt, groundRing, alive, h1, shape, type Rect,
} from './_kitA';
import type { Tex } from '../../../render/gl';

const VOLT: C3 = hexc('#ffe95c');
const VOLT2: C3 = hexc('#ffb020');
const ARC: C3 = hexc('#4fd8ff');
const ARC2: C3 = hexc('#2a6cff');
const PALE: C3 = hexc('#eaffff');

const charged = new Map<number, boolean>();
const specialTgt = new Map<number, number>();

const frameOf = (t: number, seed: number) => 'chakram' + (Math.floor(t * 40 + seed) % 8);

function drawChakram(out: FxOut, S: { tex: Tex; r: Record<string, Rect> }, x: number, z: number, y: number, t: number, seed: number, inten = 1.05, layer: 'fx' | 'add' = 'fx', alpha = 1) {
  drawSpr(out, S.tex, S.r[frameOf(t, seed)], x, z, y, { anchor: 'center', inten, layer, alpha });
}

function zapBurst(c: FxCtx, at: P3, n: number, speed = 3) {
  c.vfx.burst({ x: at.x, z: at.z, y: at.y, n, speed: [speed * 0.4, speed], up: [-1, 2.5], life: [0.12, 0.3], size: [1, 2], colors: [WHITE, VOLT, ARC], kind: 'spark', gravity: 2, drag: 4, inten: 1.15 });
}

/** a short burst of forked arcs radiating from a point (drawn for `life` s) */
function crackle(c: FxCtx, at: () => P3 | null, life: number, n: number, reach: number, seed: number, cols: [C3, C3] = [PALE, ARC]) {
  let t = 0;
  c.vfx.run({
    life,
    update: (dt) => { t += dt; },
    draw: (out) => {
      const p = at();
      if (!p) return;
      const roll = Math.floor(t * 20);
      for (let i = 0; i < n; i++) {
        if (h1(seed + i * 17 + roll * 5) < 0.35) continue;
        const a = h1(seed * 3 + i * 7 + roll) * Math.PI * 2;
        const r = reach * (0.5 + 0.5 * h1(seed + i + roll * 11));
        const q = { x: p.x + Math.cos(a) * r, z: p.z + 0.02, y: p.y + Math.sin(a) * r * 0.8 };
        bolt(out, p, q, seed + i * 13, t, { col: cols[0], col2: cols[1], jag: 0.35, segs: 3, halo: 2, inten: 1.5, rate: 0.05 });
      }
    },
  });
}

/**
 * Vex's chain arc (every 3rd attack). The sim emits it with `u` = the previous
 * enemy in the chain, so the stage routes it by that enemy's hero; every
 * hero file in this set re-exports this handler as `arc`.
 */
export function vexArc(c: FxCtx, e: { u: number; target: number; t: number }) {
  const a0 = chest(c, e.u), b0 = chest(c, e.target);
  if (!a0 || !b0) return;
  let t = 0;
  c.vfx.run({
    life: 0.16,
    update: (dt) => { t += dt; },
    draw: (out) => {
      const a = chest(c, e.u) ?? a0, b = chest(c, e.target) ?? b0;
      const k = Math.min(1, t / 0.05);
      const tip = { x: a.x + (b.x - a.x) * k, z: Math.max(a.z, b.z) + 0.04, y: a.y + (b.y - a.y) * k };
      bolt(out, { ...a, z: tip.z }, tip, e.t * 3 + e.u, t, { col: PALE, col2: ARC, jag: 0.22, halo: 2, forks: 1, inten: 1.4, a: t > 0.1 ? 1 - (t - 0.1) / 0.06 : 1 });
    },
  });
  c.vfx.shape({ kind: Kind.Sparkle, x: b0.x, z: b0.z + 0.04, y: b0.y, w: E.lerp(14, 3, E.out), col: WHITE, col2: ARC, life: 0.12, delay: 0.04, inten: 1.5 });
  c.sound('zap', 0.35, 1.3);
}

/** a lightning strike from the sky onto a unit */
function skyStrike(c: FxCtx, uid: number, seed: number, big: boolean) {
  const p = c.pos(uid);
  const ch = chest(c, uid);
  if (!p || !ch) return;
  const top = { x: p.x + (h1(seed) - 0.5) * 0.6, z: p.z + 0.02, y: 4.2 };
  const ground = { x: p.x, z: p.z + 0.02, y: 0.05 };
  let t = 0;
  const life = big ? 0.24 : 0.18;
  c.vfx.run({
    life,
    update: (dt) => { t += dt; },
    draw: (out) => {
      const k = t / life;
      if (k < 0.75 || Math.floor(t * 40) % 2 === 0) bolt(out, top, ground, seed, t, { col: PALE, col2: ARC2, jag: 0.12, core: 1, halo: big ? 3 : 2, forks: 3, inten: 1.25, rate: 0.04 });
    },
  });
  c.vfx.shape({ kind: Kind.Glow, x: ch.x, z: ch.z + 0.02, y: ch.y, w: E.lerp(10, big ? 30 : 20, E.out), col: VOLT, col2: ARC2, alpha: E.fadeOut(0.2), life: 0.18, inten: 0.75 });
  groundRing(c, p.x, p.z, ARC, ARC2, big ? 64 : 44, 0.3, { thick: 0.2, inten: 1.0 });
  shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x: p.x, z: p.z, y: 0, w: big ? 44 : 32, p1: 7, p2: 1, col: PALE, col2: ARC, inten: E.lerp(1.5, 0), alpha: E.fadeOut(0.4), life: 0.8, e3: seed });
  zapBurst(c, ch, big ? 12 : 6, big ? 4 : 3);
  c.vfx.light({ x: p.x, z: p.z, y: 1.5, col: ARC, r: 2.4, i: E.lerp(0.45, 0), life: 0.2 });
  c.dir.shake(big ? 4 : 2, big ? 0.22 : 0.1);
  c.sound('zap', big ? 0.7 : 0.5, 0.8 + h1(seed) * 0.4);
}

const chakram: ProjDraw = {
  arc: 0.1,
  fly(c, p, dt, out) {
    const S = sheet(c);
    if (!p.mem.init) {
      p.mem.init = 1;
      p.mem.ch = charged.get(p.src) ? 1 : 0;
      charged.delete(p.src);
      p.mem.px = p.x; p.mem.pz = p.z; p.mem.py = p.y;
      p.mem.qx = p.x; p.mem.qz = p.z; p.mem.qy = p.y;
    }
    if (!S) return;
    // ghost afterimages (last two positions)
    drawChakram(out, S, p.mem.qx, p.mem.qz, p.mem.qy, c.time - 0.05, p.id, 0.35, 'add');
    drawChakram(out, S, p.mem.px, p.mem.pz, p.mem.py, c.time - 0.025, p.id, 0.6, 'add');
    drawChakram(out, S, p.x, p.z, p.y, c.time, p.id);
    line(out, 'add', { x: p.mem.qx, z: p.mem.qz, y: p.mem.qy }, p, 1, VOLT, { inten: 0.9 });
    p.mem.acc = (p.mem.acc ?? 0) + dt;
    if (p.mem.acc > 0.025) {
      p.mem.acc = 0;
      p.mem.qx = p.mem.px; p.mem.qz = p.mem.pz; p.mem.qy = p.mem.py;
      p.mem.px = p.x; p.mem.pz = p.z; p.mem.py = p.y;
    }
    if (p.mem.ch) {
      quad(out, 'add', Kind.Glow, p.x, p.z, p.y, 18, 18, ARC, ARC2, { p1: 1.8, inten: 0.8 });
      const t = c.time;
      if (Math.floor(t * 30) % 2 === 0) {
        const a = h1(Math.floor(t * 30) + p.id) * Math.PI * 2;
        bolt(out, p, { x: p.x + Math.cos(a) * 0.35, z: p.z, y: p.y + Math.sin(a) * 0.3 }, p.id + Math.floor(t * 30), t, { col: PALE, col2: ARC, segs: 3, jag: 0.4, halo: 2, inten: 1.5 });
      }
    }
  },
  land(c, p) {
    const at = { x: p.x, z: p.z + 0.03, y: p.y };
    if (p.mem.ch) {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(30, 4, E.out), col: WHITE, col2: ARC, life: 0.16, inten: 2 });
      shape(c, { kind: Kind.Shock, x: at.x, z: at.z, y: at.y, w: E.lerp(8, 40, E.out), p1: 0.25, p2: E.lerp(0, 1, E.in), col: PALE, col2: ARC, life: 0.22, inten: 1.3, e3: p.id });
      crackle(c, () => chest(c, p.target), 0.2, 4, 0.55, p.id * 7);
      zapBurst(c, at, 10, 3.5);
      c.sound('zap', 0.45, 1.2);
    } else {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(16, 3, E.out), col: WHITE, col2: VOLT, life: 0.1, inten: 1.9 });
      zapBurst(c, at, 5, 2.6);
    }
    // the chakram boomerangs back to his hand
    const S = sheet(c);
    if (!S) return;
    const from = { ...at };
    let t = 0;
    const life = 0.22;
    c.vfx.run({
      life,
      update: (dt) => { t += dt; },
      draw: (out) => {
        if (!alive(c, p.src)) return;
        const hand = pt(c, p.src, 'handR');
        if (!hand) return;
        const k = E.inOut(t / life);
        const x = from.x + (hand.x - from.x) * k, z = from.z + (hand.z - from.z) * k, y = from.y + (hand.y - from.y) * k + Math.sin(Math.PI * k) * 0.35;
        drawChakram(out, S, x, z, y, c.time, p.id + 3, 0.9);
      },
    });
  },
};

/** replicate the sim's Stormwheel chain (deterministic, same battle state) */
function stormChain(c: FxCtx, uid: number): Unit[] {
  const b = c.battle;
  const u = b.byId.get(uid);
  if (!u) return [];
  const t = b.byId.get(specialTgt.get(uid) ?? -1);
  const first = t && t.alive ? t : b.nearestEnemy(u);
  if (!first) return [];
  const chain: Unit[] = [first];
  while (chain.length < 6) {
    const last = chain[chain.length - 1];
    const n = b.enemies(u).filter((e) => !chain.includes(e)).sort((x, y) => hexDist(x.col, x.row, last.col, last.row) - hexDist(y.col, y.row, last.col, last.row) || x.uid - y.uid)[0];
    if (!n) break;
    chain.push(n);
  }
  return chain;
}

const vex: HeroFx = {
  assets: ASSETS,

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      if (e.variant === 1) {
        charged.set(e.u, true);
        crackle(c, () => pt(c, e.u, 'handR'), wind, 2, 0.3, e.t);
        c.sound('zap', 0.2, 1.6);
      }
      return;
    }
    if (e.slot === 'cast') {
      // static gathers on both blades
      crackle(c, () => pt(c, e.u, 'handR'), wind, 2, 0.35, e.t);
      crackle(c, () => pt(c, e.u, 'handL'), wind, 2, 0.35, e.t + 50);
      c.sound('charge', 0.3, 1.6);
      return;
    }
    // Stormwheel wind-up: both chakrams orbit him faster and faster, the sky turns
    specialTgt.set(e.u, e.target);
    const S = sheet(c);
    let t = 0;
    c.vfx.run({
      life: wind,
      update: (dt) => {
        t += dt;
        const q = chest(c, e.u);
        if (q && c.vfx.rand() < 0.5) zapBurst(c, q, 1, 1.5);
      },
      draw: (out) => {
        const q = chest(c, e.u);
        if (!q || !S) return;
        const k = t / wind;
        const spin = t * (5 + k * 16);
        const r = 0.35 + k * 0.25;
        const pts: P3[] = [0, Math.PI].map((o) => ({ x: q.x + Math.cos(spin + o) * r, z: q.z + Math.sin(spin + o) * r * 0.5, y: q.y + 0.1 + Math.sin(spin + o) * 0.1 }));
        pts.forEach((p, i) => drawChakram(out, S, p.x, p.z, p.y, c.time, i * 3, 1.05 + k * 0.3));
        if (k > 0.3) bolt(out, pts[0], pts[1], e.t, t, { col: PALE, col2: ARC, jag: 0.3, segs: 4, halo: 2, inten: 1.4, rate: 0.04 });
        quad(out, 'add', Kind.Glow, q.x, q.z, q.y, 30 + k * 20, 30 + k * 20, ARC, ARC2, { p1: 2.4, inten: 0.22 + k * 0.25, a: 0.7 });
      },
    });
    c.dir.sky([0.1, 0.12, 0.24], [0.32, 0.36, 0.5], [0.42, 0.45, 0.6], 0.25, wind * 0.6, wind + 1.2, 0.6);
    c.vfx.light({ follow: e.u, x: 0, z: 0, y: 1, col: ARC, r: 2, i: E.lerp(0.08, 0.3), life: wind, flicker: 0.6 });
    c.sound('charge', 0.55, 1.4);
    c.sound('zap', 0.3, 0.7);
  },

  impact(c, e) {
    if (e.slot === 'attack') { c.sound('whoosh', 0.3, 1.4 + (e.t % 3) * 0.05); return; }
    if (e.slot === 'special') c.sound('whoosh', 0.6, 1.1);
  },

  projectiles: { chakram },

  fx: {
    thunderBlinkOut(c, e) {
      const from = { x: e.x, z: e.z, y: 0.9 };
      // thunder takes him: a bolt where he stood
      const top = { x: e.x, z: e.z + 0.02, y: 3.6 }, bot = { x: e.x, z: e.z + 0.02, y: 0.05 };
      let t = 0;
      c.vfx.run({
        life: 0.16,
        update: (dt) => { t += dt; },
        draw: (out) => bolt(out, top, bot, e.t, t, { col: PALE, col2: ARC, jag: 0.12, core: 1, halo: 3, forks: 2, inten: 1.5 }),
      });
      groundRing(c, e.x, e.z, PALE, ARC, 40, 0.28, { thick: 0.25, inten: 1.2 });
      zapBurst(c, from, 10, 2.6);
      // the streak of lightning to where he lands
      let mt = 0;
      let dest: P3 | null = null;
      c.vfx.run({
        life: 0.22,
        update: (dt) => {
          mt += dt;
          if (!dest) {
            const m = c.battle.byId.get(e.u)?.motion;
            if (m) dest = { x: m.tx, z: m.tz, y: 0.9 };
          }
        },
        draw: (out) => { if (dest) bolt(out, from, dest, e.t + 7, mt, { col: VOLT, col2: ARC, jag: 0.2, halo: 2, inten: 1.6 }); },
      });
      c.sound('blink', 0.5, 1.3);
      c.sound('zap', 0.35, 1.1);
    },

    thunderstep(c, e) {
      const t = chest(c, e.target);
      if (!t) return;
      const at = { x: t.x, z: t.z + 0.04, y: t.y };
      // crossing chakram X-strike
      shape(c, { kind: Kind.Slash, x: at.x, z: at.z, y: at.y, w: 40, rot: -0.85, p1: E.lerp(0.05, 1, E.out), p2: 2.4, e0: 0.3, col: mixc(VOLT, WHITE, 0.5), col2: VOLT2, life: 0.16, inten: 1.8 });
      shape(c, { kind: Kind.Slash, x: at.x, z: at.z, y: at.y, w: 40, rot: Math.PI + 0.85, flip: true, p1: E.lerp(0.05, 1, E.out), p2: 2.4, e0: 0.3, col: mixc(ARC, WHITE, 0.5), col2: ARC2, life: 0.16, delay: 0.05, inten: 1.8 });
      crackle(c, () => chest(c, e.target), 0.3, 5, 0.7, e.t * 3);
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(34, 4, E.out), col: WHITE, col2: ARC, life: 0.16, delay: 0.05, inten: 2 });
      zapBurst(c, at, 14, 4);
      c.vfx.light({ x: at.x, z: at.z, y: at.y, col: ARC, r: 2, i: E.lerp(0.45, 0), life: 0.25 });
      c.dir.hitstop(0.06);
      c.dir.shake(2, 0.14);
      c.sound('slash', 0.5, 1.3);
      c.sound('zap', 0.55, 1);
      // +40% attack speed for 3 s: static dances over him
      let tt = 0;
      c.vfx.run({
        life: 3,
        update: (dt) => {
          tt += dt;
          if (!alive(c, e.u)) return;
          if (c.vfx.rand() < dt * 9) {
            const q = chest(c, e.u);
            if (q) c.vfx.burst({ x: q.x, z: q.z, y: q.y - 0.4, n: 1, speed: [0.2, 0.6], up: [0.5, 1.5], life: [0.15, 0.3], size: [1, 1], colors: [WHITE, VOLT, ARC], kind: 'spark', radius: 0.3, inten: 1.33 });
          }
        },
        draw: (out) => {
          if (!alive(c, e.u)) return;
          const q = chest(c, e.u);
          if (!q) return;
          const roll = Math.floor(tt * 12);
          if (h1(roll + e.u) < 0.4) {
            const a = h1(roll * 3 + e.u) * Math.PI * 2;
            const p0 = { x: q.x + Math.cos(a) * 0.3, z: q.z + 0.02, y: q.y + Math.sin(a) * 0.4 };
            const p1 = { x: q.x + Math.cos(a + 1.4) * 0.35, z: q.z + 0.02, y: q.y + Math.sin(a + 1.4) * 0.45 };
            bolt(out, p0, p1, roll, tt, { col: PALE, col2: ARC, segs: 3, jag: 0.4, halo: 2, inten: 1.3 });
          }
        },
      });
    },

    stormwheel(c, e) {
      const chain = stormChain(c, e.u);
      const S = sheet(c);
      if (!chain.length) return;
      const arrive = chain.map((_, i) => (4 + i * 4) * DT);
      const end = arrive[arrive.length - 1];
      const struck = new Set<number>();
      let t = 0;
      const origin = pt(c, e.u, 'handR') ?? chest(c, e.u) ?? { x: e.x, z: e.z, y: 0.9 };
      const posAt = (i: number): P3 | null => (i < 0 ? pt(c, e.u, 'handR') ?? origin : chest(c, chain[i].uid));
      const lastPos = new Map<number, P3>();
      const P = (i: number) => { const p = posAt(i); if (p) lastPos.set(i, p); return p ?? lastPos.get(i) ?? null; };
      c.vfx.run({
        life: end + 0.4,
        update: (dt) => {
          t += dt;
          chain.forEach((u, i) => {
            if (t >= arrive[i] && !struck.has(i)) {
              struck.add(i);
              if (u.alive || i === 0) skyStrike(c, u.uid, e.t * 13 + i * 7, i === chain.length - 1);
              if (i === chain.length - 1) { c.dir.hitstop(0.07); c.dir.flash(PALE, 0.08, 0.15); }
            }
          });
        },
        draw: (out) => {
          if (!S) return;
          // locate the leading chakram
          let i = 0;
          while (i < chain.length && t > arrive[i]) i++;
          if (i < chain.length) {
            const t0 = i === 0 ? 0 : arrive[i - 1];
            const k = (t - t0) / (arrive[i] - t0);
            const a = P(i - 1), b = P(i);
            if (a && b) {
              for (const [lag, off] of [[0, 0], [0.18, 0.12]] as const) {
                const kk = Math.max(0, k - lag);
                const x = a.x + (b.x - a.x) * kk, z = a.z + (b.z - a.z) * kk, y = a.y + (b.y - a.y) * kk + off;
                drawChakram(out, S, x, z, y, c.time, off * 50, 1.1);
                line(out, 'add', a, { x, z, y }, 1, lag ? ARC : VOLT, { inten: 1.1 });
              }
            }
          } else {
            // return flight to Vex
            const k = Math.min(1, (t - end) / 0.3);
            const a = P(chain.length - 1), b = pt(c, e.u, 'handR');
            if (a && b && alive(c, e.u)) {
              const x = a.x + (b.x - a.x) * E.inOut(k), z = a.z + (b.z - a.z) * E.inOut(k), y = a.y + (b.y - a.y) * k + Math.sin(Math.PI * k) * 0.5;
              drawChakram(out, S, x, z, y, c.time, 1, 0.9);
              drawChakram(out, S, x + 0.15, z, y + 0.12, c.time, 4, 0.9);
            }
          }
          // fading ricochet trails between already-struck links
          for (let j = 0; j < Math.min(i, chain.length); j++) {
            const age = t - arrive[j];
            if (age > 0.25) continue;
            const a = P(j - 1), b = P(j);
            if (a && b) line(out, 'add', a, b, 1, VOLT, { inten: 1.2 * (1 - age / 0.25) });
          }
        },
      });
    },

    stormwheelHit() { /* the Stormwheel timeline above draws every strike */ },
    arc: vexArc,
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at = { x: t.x + (h1(e.t + e.u) - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t * 5) - 0.5) * 0.2 };
    if (e.tag === 'lightning') return true; // the strike already sells it
    if (e.tag === 'arc') {
      c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(20, 4, E.out), col: WHITE, col2: ARC, life: 0.12, inten: 1.9 });
      crackle(c, () => chest(c, e.u), 0.15, 3, 0.45, e.t * 11 + e.u);
      zapBurst(c, at, 6, 2.6);
      return true;
    }
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(e.crit ? 26 : 13, 3, E.out), col: WHITE, col2: VOLT, life: 0.1, inten: 2 });
    zapBurst(c, at, e.crit ? 10 : 4, e.crit ? 3.8 : 2.6);
    if (e.crit) {
      shape(c, { kind: Kind.Slash, x: at.x, z: at.z, y: at.y, w: 38, rot: -0.6, p1: E.lerp(0, 1, E.out), p2: 2.2, e0: 0.25, col: WHITE, col2: VOLT2, life: 0.13, inten: 1.9 });
      c.dir.hitstop(0.045);
      c.dir.shake(2, 0.1);
      c.sound('crit', 0.55, 1.1);
    } else if (e.tag === 'attack') c.sound('hit', 0.28, 1.05 + (e.t % 5) * 0.05);
    return true;
  },

  idle(c, uid, dt) {
    // static occasionally snaps between his blades
    if (c.vfx.rand() > dt * 1.4) return;
    const h = pt(c, uid, c.vfx.rand() < 0.5 ? 'handR' : 'handL');
    if (!h) return;
    c.vfx.burst({ x: h.x, z: h.z + 0.02, y: h.y, n: 2, speed: [0.4, 1], up: [0, 1], life: [0.08, 0.18], size: [1, 1], colors: [WHITE, VOLT, ARC], kind: 'spark', inten: 1.33 });
  },
};

export default vex;
