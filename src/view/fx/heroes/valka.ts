/**
 * Valka, Frostbrand — Frost. Pixel harpoon bolts trailing rime, a chained ice
 * hook that drags its prey in, and Avalanche Breaker: she slams the launcher
 * down and a wave of baked ice-crystal spikes erupts through the cone, then
 * shatters into tumbling shards.
 */
import type { HeroFx, ProjDraw } from '../api';
import { DT } from '../../../sim/battle';
import {
  ASSETS, Kind, E, hexc, mixc, WHITE, GROUND, PPU, type C3, type FxCtx, type P3, type FxOut,
  chest, pt, sang, sheet, drawSpr, quad, line, sprFx, debris, groundRing, dust, later, alive, h1, shape,
} from './_kitA';
import { vexArc } from './vex';

const ICE: C3 = hexc('#9ee8ff');
const ICE2: C3 = hexc('#3f8cff');
const RIME: C3 = hexc('#e6fbff');
const DEEP: C3 = hexc('#1c3f8a');
const STEEL: C3 = hexc('#8a9cb8');
const STEEL2: C3 = hexc('#3a4a66');
const MIST: C3 = [0.74, 0.86, 0.96];

const ICE_BITS = ['iceA', 'iceB', 'iceC'];

function frostBurst(c: FxCtx, at: P3, n: number, speed = 2.4) {
  c.vfx.burst({ x: at.x, z: at.z, y: at.y, n, speed: [speed * 0.4, speed], up: [-0.5, 2.2], life: [0.2, 0.45], size: [1, 2], colors: [WHITE, RIME, ICE, ICE2], kind: 'spark', gravity: 5, drag: 3, inten: 1.4 });
}

/** an iron chain with rime glints between two world points (slight sag) */
function chainDraw(out: FxOut, a: P3, b: P3, t: number, slack: number) {
  const len = Math.hypot((b.x - a.x) * PPU, ((b.z - a.z) * GROUND - (b.y - a.y) * 0.82) * PPU);
  const n = Math.max(2, Math.floor(len / 3));
  let prev: P3 = a;
  for (let i = 1; i <= n; i++) {
    const f = i / n;
    const sag = Math.sin(Math.PI * f) * slack;
    const p = { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f - sag };
    const glint = (Math.floor(t * 20) + i) % 7 === 0;
    quad(out, 'fx', Kind.Square, p.x, p.z, p.y, i % 2 ? 2 : 1, i % 2 ? 1 : 2, glint ? RIME : i % 2 ? STEEL : STEEL2, STEEL2, { inten: glint ? 1.6 : 1 });
    prev = p;
  }
  void prev;
  line(out, 'add', a, b, 1, ICE2, { inten: 0.5, a: 0.5 });
}

const harpoon: ProjDraw = {
  arc: 0.05,
  fly(c, p, dt, out) {
    const S = sheet(c);
    if (S) drawSpr(out, S.tex, S.r.harpoon, p.x, p.z, p.y, { anchor: 'center', rot: p.ang, inten: 1.05 });
    // rime streak behind the bolt
    const back = { x: p.x - Math.cos(p.ang) * 0.4, z: p.z, y: p.y + Math.sin(p.ang) * 0.4 * 0.9 };
    line(out, 'add', back, p, 2, ICE, { inten: 0.8, a: 0.8 });
    p.mem.tr = (p.mem.tr ?? 0) + dt;
    if (p.mem.tr > 0.02) {
      p.mem.tr = 0;
      c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 1, speed: [0, 0.2], up: [-0.4, 0], life: [0.2, 0.4], size: [1, 1], colors: [WHITE, RIME, ICE], kind: 'square', inten: 1.1 });
    }
  },
  land(c, p) {
    const at = { x: p.x, z: p.z + 0.03, y: p.y };
    shape(c, { kind: Kind.Shock, x: at.x, z: at.z, y: at.y, w: E.lerp(6, 26, E.out), p1: 0.3, p2: E.lerp(0, 1, E.in), col: RIME, col2: ICE2, life: 0.2, inten: 1.3, e3: p.id });
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(16, 4, E.out), col: WHITE, col2: ICE, life: 0.12, inten: 1.8 });
    frostBurst(c, at, 6);
    debris(c, at.x, at.z, at.y, ICE_BITS, 3, { speed: [0.8, 1.8], up: [1, 2.5], life: [0.35, 0.6] });
    c.sound('ice', 0.25, 1.4);
  },
};

const hook: ProjDraw = {
  arc: 0.04,
  fly(c, p, _dt, out) {
    const S = sheet(c);
    const from = pt(c, p.src, 'tip');
    if (from) chainDraw(out, from, p, c.time, 0.05);
    if (S) drawSpr(out, S.tex, S.r.hook, p.x, p.z, p.y, { anchor: 'center', rot: p.ang, inten: 1.1 });
    quad(out, 'add', Kind.Glow, p.x, p.z, p.y, 14, 14, ICE, ICE2, { p1: 1.8, inten: 0.8 });
  },
  land(c, p) {
    frostBurst(c, { x: p.x, z: p.z, y: p.y }, 8, 3);
  },
};

/** an erupting ice spike field along the Avalanche cone */
function avalanche(c: FxCtx, uid: number, x: number, z: number, fx: number, fz: number) {
  const S = sheet(c);
  const base = Math.atan2(fz, fx);
  const spikes: { x: number; z: number; t0: number; name: string; flip: boolean; life: number }[] = [];
  let row = 0;
  for (let d = 0.55; d <= 3.4; d += 0.52, row++) {
    const half = 1.05; // acos(0.45) ~ 63deg
    const n = Math.max(1, Math.round((2 * half * d) / 0.85));
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0.5 : i / (n - 1);
      const jit = (h1(row * 31 + i * 7 + uid) - 0.5) * 0.18;
      const a = base + (f - 0.5) * 2 * half * 0.92 + jit;
      const dd = d + (h1(row * 13 + i + uid * 3) - 0.5) * 0.22;
      const big = h1(row * 7 + i * 3) ;
      const name = d < 1 ? (big > 0.5 ? 'spikeB' : 'spikeD') : d > 2.6 ? (big > 0.6 ? 'spikeA' : 'spikeB') : big > 0.72 ? 'spikeC' : big > 0.3 ? 'spikeA' : 'spikeB';
      spikes.push({ x: x + Math.cos(a) * dd, z: z + Math.sin(a) * dd, t0: 0.02 + d * 0.036 + h1(i + row * 5) * 0.03, name, flip: h1(i * 9 + row) > 0.5, life: 0.75 + h1(i + row * 17) * 0.25 });
    }
  }
  let t = 0;
  const shattered = new Set<number>();
  c.vfx.run({
    life: 1.4,
    update: (dt) => {
      t += dt;
      spikes.forEach((s, i) => {
        if (t >= s.t0 && t - dt < s.t0) {
          // eruption puff + frost patch on the ground
          c.vfx.burst({ x: s.x, z: s.z, y: 0.15, n: 3, speed: [0.4, 1.4], up: [0.6, 2], life: [0.2, 0.4], size: [1, 2], colors: [WHITE, RIME, ICE], kind: 'square', gravity: 6, inten: 1.17 });
          if (i % 2 === 0) shape(c, { kind: Kind.Disc, layer: 'ground', flat: true, x: s.x, z: s.z, y: 0, w: 18, h: 12, p1: 2, col: mixc(ICE, ICE2, 0.3), col2: ICE2, alpha: E.lerp(0.55, 0), inten: 0.25, life: 1.5, depthBias: 2 });
        }
        if (t >= s.t0 + s.life && !shattered.has(i)) {
          shattered.add(i);
          debris(c, s.x, s.z, 0.35, ICE_BITS, i % 2 ? 1 : 2, { speed: [0.5, 1.6], up: [1.2, 3], life: [0.4, 0.7] });
          if (i % 4 === 0) c.vfx.burst({ x: s.x, z: s.z, y: 0.3, n: 2, speed: [0.3, 0.8], up: [0.3, 0.8], life: [0.4, 0.8], size: [3, 5], colors: [MIST, mixc(MIST, ICE2, 0.3)], kind: 'smoke', drag: 3, additive: false, inten: 0.85 });
        }
      });
    },
    draw: (out) => {
      if (!S) return;
      for (const s of spikes) {
        const lt = t - s.t0;
        if (lt < 0 || lt > s.life + 0.12) continue;
        const rise = lt < 0.09 ? E.outBack(lt / 0.09) : 1;
        const sink = lt > s.life ? 1 - (lt - s.life) / 0.12 : 1;
        drawSpr(out, S.tex, S.r[s.name], s.x, s.z, 0, { reveal: Math.min(1, rise) * sink, flip: s.flip, flash: 0.8 - lt * 8, inten: 1.05 });
      }
    },
  });
  // the wave front of cold mist rolling out
  for (let i = 0; i < 6; i++) {
    const a = base + (i / 5 - 0.5) * 1.6;
    c.vfx.burst({ x: x + Math.cos(a) * 0.5, z: z + Math.sin(a) * 0.5, y: 0.15, n: 2, speed: [2.5, 4.2], dir: a, spread: 0.3, up: [0.1, 0.4], life: [0.4, 0.7], size: [3, 6], colors: [MIST, mixc(MIST, ICE2, 0.35)], kind: 'smoke', drag: 4, additive: false, inten: 0.8 });
  }
}

const valka: HeroFx = {
  assets: ASSETS,

  act(c, e) {
    const wind = Math.max(0.1, (e.impact - e.t) * DT);
    if (e.slot === 'attack') {
      // frost condenses on the bolt head
      let t = -Math.max(0, wind - 0.22);
      c.vfx.run({
        life: wind + 0.02,
        update: (dt) => { t += dt; },
        draw: (out) => {
          if (t < 0) return;
          const p = pt(c, e.u, 'tip');
          if (!p) return;
          const k = Math.min(1, t / 0.22);
          quad(out, 'add', Kind.Sparkle, p.x, p.z + 0.02, p.y, 3 + k * 7, 3 + k * 7, WHITE, ICE, { inten: 1.4 + k * 0.4 });
        },
      });
      return;
    }
    const p = c.pos(e.u);
    if (!p) return;
    if (e.slot === 'cast') {
      shape(c, { kind: Kind.Runes, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(16, 40, E.outBack), p1: 1.8, p2: 3, col: ICE, col2: ICE2, alpha: E.fadeOut(0.8), life: wind + 0.2, inten: 0.9 });
      let t = 0;
      c.vfx.run({
        life: wind,
        update: (dt) => {
          t += dt;
          const q = pt(c, e.u, 'tip');
          if (q && c.vfx.rand() < 0.6) {
            const a = c.vfx.rand() * Math.PI * 2;
            c.vfx.burst({ x: q.x + Math.cos(a) * 0.5, z: q.z, y: q.y + Math.sin(a) * 0.4, n: 1, speed: [0, 0], up: [0, 0], life: [0.12, 0.2], size: [1, 1], colors: [WHITE, ICE], kind: 'square', inten: 1.17 });
          }
        },
        draw: (out) => {
          const q = pt(c, e.u, 'tip');
          if (!q) return;
          const k = t / wind;
          quad(out, 'add', Kind.Glow, q.x, q.z + 0.02, q.y, 8 + k * 12, 8 + k * 12, ICE, ICE2, { p1: 1.6, inten: 0.8 + k * 0.5 });
        },
      });
      c.vfx.light({ follow: e.u, x: 0, z: 0, y: 1, col: ICE, r: 1.6, i: E.lerp(0.1, 0.4), life: wind });
      c.sound('charge', 0.35, 1.3);
      return;
    }
    // Avalanche wind-up: a snow vortex spins up around her, the launcher ices over
    shape(c, { kind: Kind.Runes, layer: 'add', flat: true, follow: e.u, x: 0, z: 0, y: 0.03, w: E.lerp(20, 56, E.outBack), p1: -2.4, p2: 4, col: ICE, col2: ICE2, alpha: E.fadeOut(0.85), life: wind + 0.15, inten: 0.9 });
    c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.3, n: 22, speed: [0, 0.2], up: [0.4, 1.4], life: [0.4, wind], size: [1, 2], colors: [WHITE, RIME, ICE], kind: 'square', radius: 0.9, swirl: 2.8, inten: 1.17 });
    c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.2, n: 6, speed: [0, 0.2], up: [0.1, 0.4], life: [0.4, 0.7], size: [3, 5], colors: [MIST, mixc(MIST, ICE2, 0.3)], kind: 'smoke', radius: 0.7, swirl: 1.5, additive: false, inten: 0.8 });
    sprFx(c, 'spikeD', wind, (k) => {
      const q = pt(c, e.u, 'tip');
      return q ? { x: q.x, z: q.z + 0.03, y: q.y - 0.25, reveal: Math.min(1, k * 1.3), inten: 1.05, flash: k > 0.85 ? 0.6 : 0 } : null;
    });
    c.vfx.light({ follow: e.u, x: 0, z: 0, y: 1, col: ICE, r: 2.2, i: E.lerp(0.1, 0.45), life: wind });
    c.sound('charge', 0.55, 1.1);
    c.sound('ice', 0.3, 0.7);
  },

  impact(c, e) {
    if (e.slot === 'attack') {
      const q = pt(c, e.u, 'tip');
      if (q) {
        c.vfx.shape({ kind: Kind.Sparkle, x: q.x, z: q.z + 0.03, y: q.y, w: E.lerp(14, 2, E.out), col: WHITE, col2: ICE, life: 0.1, inten: 1.8 });
        c.vfx.burst({ x: q.x, z: q.z, y: q.y, n: 2, speed: [0.3, 0.8], up: [0, 0.4], life: [0.25, 0.45], size: [2, 4], colors: [MIST, mixc(MIST, ICE2, 0.3)], kind: 'smoke', drag: 3, additive: false, inten: 0.8 });
      }
      c.sound('shoot', 0.32, 0.8 + (e.t % 4) * 0.04);
      return;
    }
    if (e.slot === 'cast') c.sound('shoot', 0.5, 0.6);
  },

  projectiles: { harpoon, hook },

  fx: {
    hookChain(c, e) {
      const q = pt(c, e.u, 'tip');
      if (!q) return;
      c.vfx.shape({ kind: Kind.Sparkle, x: q.x, z: q.z + 0.03, y: q.y, w: E.lerp(22, 4, E.out), col: WHITE, col2: ICE, life: 0.16, inten: 1.8 });
      frostBurst(c, q, 6, 2);
      c.dir.shake(1, 0.08);
    },

    hookYank(c, e) {
      const t = chest(c, e.target);
      if (!t) return;
      // impact on the hooked
      c.vfx.shape({ kind: Kind.Sparkle, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(28, 4, E.out), col: WHITE, col2: ICE, life: 0.16, inten: 2 });
      shape(c, { kind: Kind.Shock, x: t.x, z: t.z + 0.03, y: t.y, w: E.lerp(8, 38, E.out), p1: 0.25, p2: E.lerp(0, 1, E.in), col: RIME, col2: ICE2, life: 0.25, inten: 1.3, e3: e.t });
      frostBurst(c, t, 10, 3);
      debris(c, t.x, t.z, t.y, ICE_BITS, 4, { speed: [0.8, 2], up: [1.5, 3] });
      c.dir.hitstop(0.05);
      c.dir.shake(2, 0.12);
      c.sound('hit', 0.5, 0.8);
      c.sound('ice', 0.35, 1.1);
      // the chain reels its prey in, then shatters
      const dur = 0.4;
      let tt = 0;
      c.vfx.run({
        life: dur,
        update: (dt) => { tt += dt; },
        draw: (out) => {
          const a = pt(c, e.u, 'tip'), b = chest(c, e.target);
          if (a && b) chainDraw(out, a, b, c.time, 0.02 + tt * 0.25);
        },
      });
      later(c, dur, () => {
        const a = pt(c, e.u, 'tip'), b = chest(c, e.target);
        if (!a || !b) return;
        for (let i = 0; i < 6; i++) {
          const f = (i + 0.5) / 6;
          c.vfx.burst({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, y: a.y + (b.y - a.y) * f, n: 2, speed: [0.3, 1], up: [0.5, 1.5], life: [0.2, 0.45], size: [1, 2], colors: [WHITE, RIME, STEEL], kind: 'square', gravity: 7, inten: 1.1 });
        }
        c.sound('ice', 0.2, 1.6);
      });
    },

    avalanche(c, e) {
      const fx = e.data.fx ?? 0, fz = e.data.fz ?? -1;
      const p = c.pos(e.u) ?? { x: e.x, z: e.z, y: 0 };
      // the slam
      const sx = p.x + fx * 0.3, sz = p.z + fz * 0.3;
      shape(c, { kind: Kind.Crack, layer: 'ground', flat: true, x: sx, z: sz, y: 0, w: 56, p1: 8, p2: 1, col: RIME, col2: ICE2, inten: E.lerp(1.4, 0), alpha: E.fadeOut(0.6), life: 1.4, e3: sx * 9 });
      groundRing(c, sx, sz, RIME, ICE2, 64, 0.35, { thick: 0.3 });
      debris(c, sx, sz, 0.1, ICE_BITS, 5, { speed: [1, 2.4], up: [2, 4] });
      dust(c, sx, sz, 5, { col: MIST, inten: 0.85 });
      c.dir.shake(3, 0.15);
      c.sound('quake', 0.5, 1.2);
      c.sound('ice', 0.7, 0.8);
      avalanche(c, e.u, p.x, p.z, fx, fz);
      // spikes reach the enemies: freeze impact beat
      later(c, 4 * DT, () => {
        const cx = p.x + fx * 1.8, cz = p.z + fz * 1.8;
        c.dir.hitstop(0.06);
        c.dir.shake(4, 0.25);
        c.dir.flash(RIME, 0.07, 0.15);
        c.dir.shock(cx, cz, 0.7, 150, 0.4);
        c.vfx.light({ x: cx, z: cz, y: 0.8, col: ICE, r: 3, i: E.lerp(0.45, 0), life: 0.5 });
        c.sound('boom', 0.5, 1.4);
      });
    },

    frostArmor(c, e) {
      const p = c.pos(e.u);
      if (!p) return;
      const dur = e.data.dur ?? 3;
      groundRing(c, p.x, p.z, RIME, ICE2, 50, 0.35, { thick: 0.22 });
      c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.9, n: 12, speed: [1.2, 2], up: [-0.3, 0.6], life: [0.25, 0.4], size: [1, 2], colors: [WHITE, RIME, ICE], kind: 'star', drag: 6, inten: 1.25 });
      c.sound('ice', 0.4, 1.2);
      // a ring of ice plates turns slowly around her shins
      const S = sheet(c);
      let t = 0;
      c.vfx.run({
        life: dur,
        update: (dt) => { t += dt; },
        draw: (out) => {
          if (!S || !alive(c, e.u)) return;
          const q = c.pos(e.u);
          if (!q) return;
          const grow = Math.min(1, t / 0.15);
          const fade = t > dur - 0.25 ? (dur - t) / 0.25 : 1;
          for (let i = 0; i < 5; i++) {
            const a = (i / 5) * Math.PI * 2 + t * 1.2;
            const r = 0.36;
            drawSpr(out, S.tex, S.r.spikeD, q.x + Math.cos(a) * r, q.z + Math.sin(a) * r * 0.75, q.y, { reveal: grow * fade * (0.75 + 0.25 * Math.sin(t * 5 + i)), flip: i % 2 === 0, inten: 1, bias: Math.sin(a) > 0 ? 6 : -6, alpha: 0.9 });
          }
          quad(out, 'add', Kind.Glow, q.x, q.z, q.y + 0.6, 30, 40, ICE, DEEP, { p1: 2, inten: 0.45 * fade });
        },
      });
      later(c, dur - 0.05, () => {
        const q = c.pos(e.u);
        if (q && alive(c, e.u)) debris(c, q.x, q.z, 0.3, ICE_BITS, 5, { speed: [0.8, 1.6], up: [1, 2.4] });
      });
    },

    stormwheelHit() { /* drawn by Vex */ },
    arc: vexArc, // Vex's chain arc is routed by the previous enemy
  },

  hit(c, e) {
    const t = chest(c, e.u);
    if (!t) return true;
    const at = { x: t.x + (h1(e.t + e.u) - 0.5) * 0.15, z: t.z + 0.03, y: t.y + (h1(e.t * 3) - 0.5) * 0.2 };
    if (e.dtype === 'magic') {
      c.vfx.shape({ kind: Kind.Glow, x: at.x, z: at.z, y: at.y, w: E.lerp(10, 26, E.out), col: ICE, col2: ICE2, alpha: E.fadeOut(0.2), life: 0.22, inten: 1.1 });
      frostBurst(c, at, e.amount > 250 ? 10 : 6, 2.6);
      return true;
    }
    c.vfx.shape({ kind: Kind.Sparkle, x: at.x, z: at.z, y: at.y, w: E.lerp(e.crit ? 24 : 12, 3, E.out), col: WHITE, col2: ICE, life: 0.11, inten: 2 });
    c.vfx.burst({ x: at.x, z: at.z, y: at.y, n: 2, speed: [0.3, 0.8], up: [0.6, 1.2], life: [0.4, 0.6], size: [1, 2], colors: [WHITE, ICE], kind: 'star', gravity: 1, inten: 1.17 });
    if (e.crit) {
      frostBurst(c, at, 8, 3.5);
      c.dir.hitstop(0.04);
      c.dir.shake(2, 0.1);
      c.sound('crit', 0.55);
    } else if (e.tag === 'attack') c.sound('hit', 0.28, 1 + (e.t % 5) * 0.04);
    return true;
  },

  idle(c, uid, dt) {
    // a few snowflakes always drift around her
    if (c.vfx.rand() > dt * 2.2) return;
    const p = c.pos(uid);
    if (!p) return;
    c.vfx.burst({ x: p.x + (c.vfx.rand() - 0.5) * 0.8, z: p.z + (c.vfx.rand() - 0.5) * 0.3, y: p.y + 1.5 + c.vfx.rand() * 0.4, n: 1, speed: [0.05, 0.2], up: [-0.45, -0.25], life: [0.9, 1.4], size: [1, 1], colors: [WHITE, RIME, ICE], kind: 'square', inten: 1.2 });
  },
};

void sang;
export default valka;
