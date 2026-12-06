/**
 * ABYSSAL RIFT — hunger from below.
 *
 * Shot list (real seconds; the sim is paused until RESUME):
 *  0.00  letterbox; the world goes cold and violet; a hairline crack runs across
 *        the enemy formation and splits open into a churning void, its rim
 *        burning violet; motes are sucked into it.
 *  0.40  title card; a vast eye opens inside the rift and its slit pupil turns
 *        toward its prey.
 *  1.10  RESUME. Three pulses (+30/+50/+70 ticks): the rift inhales, shadow
 *        tendrils lash out to every enemy in reach and drag them in.
 *  +85t  a tendril seizes the healthiest foe and hauls it under (the unit is
 *        hidden while swallowed); the eye closes, the void churns and bulges.
 *  +160t the rift spits it back out in a geyser of violet fire, then seals.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E, type C3 } from '../../vfx';
import { CamRig, SimSync, Once, Mood, seg, sstep, hx, light, foesOf } from './_cineA';
import { Kind, put, h1, ring, puff, beam } from '../heroes/_kitB';

const VOID: C3 = [0.03, 0.0, 0.06];
const VOID2: C3 = hx('#1a0830');
const VIO = hx('#a04aff');
const VIO2 = hx('#4a12a0');
const LIL = hx('#e0c0ff');
const EYE = hx('#ffe07a');
const EYE2 = hx('#ff7a2a');
const PULSES = [30, 50, 70];
const GRAB = 85;
const SPIT = 160;

function start(c: FxCtx, e: LegEv): Cinematic {
  const X = e.x, Z = e.z;
  const prey = e.data.prey ?? -1;
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const late = sim.ticks > 0;
  const T_OPEN = late ? 0.05 : 0.25, T_EYE = late ? 0.2 : 0.55, T_RESUME = late ? 0.3 : 1.1;
  let close = -1;
  const mood = new Mood(c, { darken: 0.55, desat: 0.45, tint: [0.9, 0.82, 1.1] }, 0.6);
  c.dir.letterbox(true);
  sim.set(0);
  c.sound('dark', 0.8, 0.5);
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: X, z: Z, y: 0.02, w: E.lerp(20, 190, E.out), p1: 9, p2: 1, col: VIO, col2: VIO2, inten: 1.3, alpha: E.fadeOut(0.85), life: 9, e3: X * 5 + Z });

  const openK = (t: number) => sstep(seg(t, T_OPEN, T_OPEN + 0.6)) * (close > 0 ? 1 - sstep(seg(t, close, close + 0.7)) : 1);

  const cine: Cinematic = {
    dur: 12,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      once.at('title', t > (late ? 0.1 : 0.4), () => c.dir.title('ABYSSAL RIFT', 'something below is hungry', '#d0a0ff', 2.3));
      once.at('eye', t > T_EYE, () => { c.sound('roar', 0.5, 0.35); c.dir.shake(2, 0.5); });
      once.at('resume', t > T_RESUME, () => sim.set(1));
      const o = openK(t);
      // motes and dust sucked into the void
      if (o > 0.2 && Math.random() < 0.9) {
        const a = Math.random() * Math.PI * 2, d = 1.6 + Math.random() * 2.2;
        const px = X + Math.cos(a) * d, pz = Z + Math.sin(a) * d * 0.7;
        const k = 0.9;
        c.vfx.burst({ x: px, z: pz, y: 0.2 + Math.random() * 0.8, n: 1, dir: Math.atan2(Z - pz, X - px), spread: 0, speed: [Math.hypot(X - px, Z - pz) / k, Math.hypot(X - px, Z - pz) / k], up: [-0.3, 0], life: [k * 0.9, k], size: [1, 2], colors: [LIL, VIO, VIO2], kind: 'spark', inten: 1.6 });
      }
      PULSES.forEach((p, i) => once.at('pulse' + i, sim.ticks >= p, () => pulse(c, X, Z, e.u, i)));
      once.at('grab', sim.ticks >= GRAB - 3, () => grab(c, X, Z, prey));
      once.at('spit', sim.ticks >= SPIT, () => { spit(c, X, Z); close = t + 0.5; });
      once.at('rel', close > 0 && t > close, () => mood.release(1.1));
      once.at('lb', close > 0 && t > close + 0.4, () => c.dir.letterbox(false));
      if (close > 0 && t > close + 1.0) cine.dur = Math.min(cine.dur, t + 0.05);
      if (c.battle.winner !== null && close < 0 && t > T_RESUME + 0.5) close = t;
      const push = sstep(seg(t, 0, 0.7)) * (close > 0 ? 1 - sstep(seg(t, close, close + 0.9)) : 1);
      cam.zoom(1 + 0.12 * push - 0.04 * seg(t, T_RESUME, T_RESUME + 2), X, Z);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const o = openK(t);
      if (o <= 0.01) return;
      const W = 150 * o, Hh = W * 0.4;
      const breathe = 1 + 0.05 * Math.sin(t * 3) + (sim.ticks > GRAB && sim.ticks < SPIT ? 0.06 * Math.sin(t * 9) : 0);
      // the void itself, its rim and a churning vortex inside
      put(out, 'fx', Kind.Disc, X, Z, 0.012, W * 1.12 * breathe, Hh * 1.12 * breathe, VIO2, VOID2, { p1: 1.5, a: 0.9, bias: -45 });
      put(out, 'fx', Kind.Disc, X, Z, 0.014, W * breathe, Hh * breathe, VOID, VOID2, { p1: 2.5, bias: -44 });
      put(out, 'add', Kind.Vortex, X, Z, 0.016, W * 0.95, Hh * 0.95, VIO, VIO2, { rot: -t * 3, p1: 5, p2: 0.4, a: 0.55, inten: 0.8, bias: -43 });
      put(out, 'add', Kind.Ring, X, Z, 0.018, W * 1.05 * breathe, Hh * 1.05 * breathe, LIL, VIO, { p1: 1.2, a: 0.9, inten: 1.4, bias: -42 });
      // the eye
      const ek = sstep(seg(t, T_EYE, T_EYE + 0.4)) * (1 - (sim.ticks > GRAB ? sstep(seg(sim.ticks, GRAB, GRAB + 10)) : 0)) * (close > 0 ? 0 : 1);
      if (ek > 0.01) {
        const blink = Math.abs(Math.sin(t * 0.9)) > 0.985 ? 0.2 : 1;
        const eh = 26 * ek * blink * o;
        put(out, 'fx', Kind.Orb, X, Z + 0.02, 0.05, 64 * o, eh, EYE2, hx('#7a2a08'), { inten: 0.9, bias: -40 });
        put(out, 'fx', Kind.Orb, X, Z + 0.025, 0.05, 30 * o, eh * 0.85, EYE, EYE2, { inten: 1.0, bias: -39.5 });
        let lx = 0;
        const pp = prey >= 0 ? c.pos(prey) : null;
        if (pp) lx = Math.max(-1, Math.min(1, (pp.x - X) / 2)) * 14;
        put(out, 'fx', Kind.Square, X + lx / 30, Z + 0.03, 0.05, 7 * o, eh * 0.95, VOID, VOID, { inten: 0, bias: -39 });
        put(out, 'add', Kind.Glow, X, Z + 0.02, 0.06, 90 * o, eh * 2, EYE, EYE2, { p1: 1.6, a: 0.25 * ek, inten: 0.5, bias: -38 });
      }
      light(c, out, X, Z, 0.5, VIO, 4, 0.7 * o);
    },
  };
  return cine;
}

function pulse(c: FxCtx, X: number, Z: number, uid: number, i: number) {
  c.dir.shake(2.2, 0.2);
  c.dir.shock(X, Z, -0.6, 140, 0.4);
  c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: X, z: Z, y: 0.03, w: E.lerp(300, 40, E.in), p1: 0.1, p2: E.lerp(0, 1, E.in), col: LIL, col2: VIO, life: 0.4, inten: 1.2 });
  for (const f of foesOf(c, uid)) {
    if (Math.hypot(f.x - X, f.z - Z) > 4) continue;
    beam(c, { x: X, z: Z, y: 0.1 }, { x: f.x, z: f.z, y: 0.6 }, { col: VIO, col2: VIO2, h: E.lerp(10, 2, E.in), life: 0.35, inten: 1.0, kind: Kind.Lightning, p1: 2, e3: f.uid * 3 + i, layer: 'add' });
    beam(c, { x: X, z: Z, y: 0.05 }, { x: f.x, z: f.z, y: 0.4 }, { col: VOID2, col2: VOID, h: 7, life: 0.4, inten: 1, layer: 'fx', noise: 0.9, alpha: E.fadeOut(0.5) });
  }
  c.sound('dark', 0.6, 0.7 + i * 0.12);
  c.sound('whoosh', 0.4, 0.5);
}

function grab(c: FxCtx, X: number, Z: number, prey: number) {
  const p = c.pos(prey);
  if (!p) return;
  beam(c, { x: X, z: Z, y: 0.05 }, { x: p.x, z: p.z, y: 0.9 }, { col: VOID2, col2: VOID, h: 14, life: 0.5, inten: 1, layer: 'fx', noise: 1, alpha: E.fadeOut(0.6) });
  beam(c, { x: X, z: Z, y: 0.05 }, { x: p.x, z: p.z, y: 0.9 }, { col: LIL, col2: VIO, h: E.lerp(8, 1, E.in), life: 0.4, inten: 1.6, kind: Kind.Lightning, p1: 3, e3: prey });
  ring(c, X, Z, VIO, VIO2, 120, 0.5, { thick: 0.2 });
  c.vfx.burst({ x: X, z: Z, y: 0.2, n: 24, speed: [0.5, 2], up: [1, 3], life: [0.4, 0.8], size: [1, 2], colors: [LIL, VIO, VIO2], kind: 'spark', inten: 1.6 });
  c.dir.hitstop(0.06);
  c.dir.shake(3, 0.3);
  c.sound('dark', 0.9, 0.4);
  c.sound('roar', 0.5, 0.5);
}

function spit(c: FxCtx, X: number, Z: number) {
  c.dir.hitstop(0.08);
  c.dir.flash(LIL, 0.25, 0.2);
  c.dir.shake(6, 0.4);
  c.dir.shock(X, Z, 1.1, 200, 0.5);
  c.dir.ca(0.6, 0.3);
  c.vfx.shape({ kind: Kind.Flame, layer: 'fx', x: X, z: Z + 0.03, y: (k) => 0.8 + k * 1.6, w: E.lerp(40, 70, E.out), h: E.lerp(60, 140, E.out), col: VIO, col2: VIO2, alpha: E.fadeOut(0.3), life: 0.7, inten: 1.1, e3: 4 });
  c.vfx.shape({ kind: Kind.Beam, x: X, z: Z + 0.02, y: 2.4, w: 140, h: E.lerp(36, 2, E.in), rot: Math.PI / 2, col: LIL, col2: VIO, p2: 0.6, life: 0.4, inten: 1.2 });
  ring(c, X, Z, LIL, VIO, 230, 0.5, { thick: 0.14 });
  ring(c, X, Z, VIO, VIO2, 170, 0.65, { thick: 0.3, delay: 0.06 });
  c.vfx.burst({ x: X, z: Z, y: 0.5, n: 40, speed: [2, 6], up: [1, 5], life: [0.4, 0.9], size: [1, 2], colors: [LIL, VIO, EYE], kind: 'spark', gravity: 4, inten: 1.8, radius: 0.3 });
  c.vfx.burst({ x: X, z: Z, y: 0.3, n: 14, speed: [1.5, 4], up: [3, 6], life: [0.6, 1.1], size: [1, 3], colors: [[0.2, 0.14, 0.26], [0.12, 0.08, 0.16]], kind: 'shard', gravity: 11, additive: false, radius: 0.4 });
  puff(c, X, Z, 14, [0.3, 0.2, 0.38], [6, 12], { y: 0.6, speed: [1.5, 3.5], up: [0.5, 1.5], radius: 0.6, life: [0.7, 1.2] });
  c.vfx.light({ x: X, z: Z + 0.5, y: 0.8, col: VIO, r: 6, i: E.lerp(1.6, 0), life: 0.6 });
  c.sound('boom', 1, 0.55);
  c.sound('dark', 0.7, 0.9);
  void h1;
}

const fx: LegendaryFx = { start };
export default fx;
