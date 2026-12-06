/**
 * ECLIPSE OF THE BLACK SUN — dread, gravity, silence.
 * Sound drains away and colour bleeds out of the world. The camera tilts to a
 * pale sun over the enemy line; a black disc slides across it — totality —
 * and a violet corona tears open while the sky turns to a starred, blood-red
 * night. The black sun sinks low over the enemy formation and begins to feed:
 * the ground cracks, chunks of earth and stone tear loose and spiral up into
 * it, light is drawn out of every foe in thin streaks, space itself warps on
 * each gravity pulse (the sim pulls on +30/45/60/75 ticks). Then it implodes
 * to a pinpoint — a beat of black — and detonates (exactly on +100: damage,
 * silence, shred), flinging debris and a violet shockwave across the field.
 * Ash drifts upward as the light slowly returns.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E, type C3 } from '../../vfx';
import { Kind, CamRig, SimSync, Once, Mood, atlas, sprite, assetsOf, seg, sstep, lerp, clamp, hx, light, shapeAt, ca, foesOf, PPU, GROUND } from './_cineOld';
import { Epic } from './_epic';

const VOID: C3 = [0.015, 0.0, 0.03];
const VIOLET = hx('#7a38e0');
const LILAC = hx('#c8a4ff');
const BONE = hx('#fff4ff');
const BLOOD = hx('#8a1448');
const SUNW = hx('#fff2c8');
const SUNG = hx('#ffb84a');
const PULLS = [30, 45, 60, 75];
const COLLAPSE = 100;
const SUN_HI = 8.2; // where the eclipse happens (units above the target)
const SUN_LO = 3.6; // where it hangs while feeding
const R = 40; // disc radius (px) — matches the baked corona hole

interface Rock { key: string; x: number; z: number; y: number; x0: number; z0: number; t0: number; dur: number; ang: number; spin: number; gone: boolean }

function start(c: FxCtx, e: LegEv): Cinematic {
  const H = e.u, X = e.x, Z = e.z;
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const A = atlas(c, 'eclipse');
  const late = sim.ticks > 0;
  const T_SUN = late ? 0.05 : 0.35, T_ECL = late ? 0.2 : 0.75, T_TOTAL = late ? 0.6 : 1.45, T_RESUME = late ? 0.7 : 1.5;
  let tC = 99; // predicted collapse (real s)
  let boom = -1; // actual collapse
  let panBack = -1;
  const rocks: Rock[] = [];
  let rockAcc = 0;
  const hp0 = c.pos(H) ?? { x: 0, z: 2, y: 0 };
  const epic = new Epic(c, e, { col: VIOLET, col2: BLOOD, x: X, z: Z, r: 3, rays: 0, storm: { kind: 'ember', colors: [LILAC, VIOLET, BLOOD], rise: -0.8, rate: 30 } });
  const mood = new Mood(c, { darken: 0.72, desat: 0.5, sky: [[0.02, 0.0, 0.03], [0.4, 0.03, 0.1], [0.16, 0.05, 0.12], 1.2] }, 1.3);

  c.dir.letterbox(true);
  sim.set(0);
  c.sound('dark', 0.9, 0.42);
  // the caster darkens: a sinking vortex at its feet
  c.vfx.shape({ kind: Kind.Vortex, layer: 'add', flat: true, x: hp0.x, z: hp0.z, y: 0.03, w: E.lerp(20, 56, E.out), p1: 3, p2: 4, col: VIOLET, col2: BLOOD, inten: 1.2, alpha: E.fadeInOut(0.2, 0.6), life: 1.6 });
  c.vfx.burst({ x: hp0.x, z: hp0.z, y: 1.8, n: 20, radius: 0.7, speed: [0, 0.2], up: [-2, -1], life: [0.5, 0.9], size: [1, 2], colors: [LILAC, VIOLET, BLOOD], kind: 'square', inten: 1.6 });

  const sunY = (t: number) => (boom > 0 ? SUN_LO : lerp(SUN_HI, SUN_LO, sstep(seg(t, T_TOTAL + 0.35, T_TOTAL + 1.35))));

  const cine: Cinematic = {
    dur: 12,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      epic.update(dt);
      once.at('title', t > (late ? 0.1 : 0.55), () => c.dir.title('ECLIPSE OF THE BLACK SUN', 'all light is swallowed', '#c8a4ff', 2.3));
      once.at('ecl', t > T_ECL, () => c.sound('dark', 0.6, 0.6));
      once.at('total', t > T_TOTAL, () => {
        c.sound('zap', 0.5, 0.35);
        c.sound('dark', 0.9, 0.35);
        c.dir.shake(2, 0.5);
        c.dir.flash(BONE, 0.18, 0.25);
        c.dir.ca(0.8, 0.5);
      });
      once.at('resume', t > T_RESUME, () => sim.set(1));
      if (sim.speed > 0 && boom < 0) tC = t + sim.secTo(COLLAPSE);
      // gravity pulses on the sim's pull ticks
      PULLS.forEach((p, i) => once.at('pull' + i, sim.ticks >= p, () => pulse(c, X, Z, sunY(t), i)));
      once.at('implode', boom < 0 && t > tC - 0.32, () => { c.sound('beam', 0.6, 0.25); c.dir.speedLines(0.6, 0.35, X, Z); });
      if (boom < 0 && (sim.ticks >= COLLAPSE || t > tC + 0.3)) {
        boom = t;
        detonate(c, X, Z, SUN_LO);
        epic.impact(X, Z, 1, { col: LILAC, col2: VIOLET });
        for (const r of rocks) if (!r.gone) { r.gone = true; c.vfx.burst({ x: r.x, z: r.z, y: r.y, n: 6, speed: [2, 5], up: [-1, 3], life: [0.4, 0.9], size: [1, 3], colors: [[0.3, 0.26, 0.34], VIOLET], kind: 'shard', gravity: 6, additive: false }); }
        cine.dur = t + 1.9;
      }
      once.at('mood', boom > 0 && t > boom + 0.5, () => { mood.release(1.3); epic.finale(); });
      once.at('lbOut', boom > 0 && t > boom + 1.2, () => c.dir.letterbox(false));
      // ---------------------------------------------------------- debris torn loose
      const feeding = t > T_TOTAL + 0.6 && boom < 0;
      if (feeding) {
        rockAcc += dt;
        while (rockAcc > 0.11 && rocks.length < 34) {
          rockAcc -= 0.11;
          const a = Math.random() * Math.PI * 2, d = 1.2 + Math.random() * 2.6;
          const x0 = X + Math.cos(a) * d * 1.2, z0 = Z + Math.sin(a) * d * 0.8;
          const keys = ['rock0', 'rock1', 'rock2', 'rock3', 'slab0', 'slab1', 'slab2'];
          rocks.push({ key: keys[Math.floor(Math.random() * keys.length)], x: x0, z: z0, y: 0, x0, z0, t0: t, dur: 1.3 + Math.random() * 0.9, ang: a, spin: (Math.random() < 0.5 ? -1 : 1) * (1.5 + Math.random()), gone: false });
          c.vfx.burst({ x: x0, z: z0, y: 0.1, n: 5, speed: [0.3, 1], up: [0.5, 1.5], life: [0.4, 0.8], size: [3, 5], colors: [[0.32, 0.26, 0.3], [0.18, 0.14, 0.2]], kind: 'smoke', additive: false, drag: 2 });
        }
        // dust and light streaming inward
        if (Math.random() < 0.9) {
          const a = Math.random() * Math.PI * 2, d = 2.5 + Math.random() * 2.5;
          const px = X + Math.cos(a) * d, pz = Z + Math.sin(a) * d * 0.7, py = Math.random() * 2;
          const sy = sunY(t);
          const k = 1.1;
          c.vfx.burst({ x: px, z: pz, y: py, n: 1, dir: Math.atan2(Z - pz, X - px), spread: 0, speed: [Math.hypot(X - px, Z - pz) / k, Math.hypot(X - px, Z - pz) / k], up: [(sy - py) / k, (sy - py) / k], life: [k * 0.95, k], size: [1, 2], colors: [LILAC, VIOLET, BLOOD], kind: 'spark', inten: 1.7 });
        }
      }
      for (const r of rocks) {
        if (r.gone) continue;
        const k = clamp((t - r.t0) / r.dur);
        const sy = sunY(t);
        const kk = k * k;
        const sp = r.ang + r.spin * k * 2.4;
        const rad = (1 - kk) * Math.hypot(r.x0 - X, r.z0 - Z);
        r.x = X + Math.cos(sp) * rad;
        r.z = Z + Math.sin(sp) * rad * 0.8;
        r.y = lerp(0, sy, Math.pow(k, 1.6)) + Math.sin(k * Math.PI) * 0.6;
        if (k >= 1) r.gone = true;
      }
      // ---------------------------------------------------------- camera
      if (c.battle.winner !== null && boom > 0 && panBack < 0) panBack = t;
      const up = sstep(seg(t, T_SUN, T_SUN + 0.9));
      const down = boom > 0 ? (panBack > 0 ? sstep(seg(t, panBack, panBack + 0.35)) : sstep(seg(t, boom + 0.5, boom + 1.4))) : 0;
      const tilt = lerp(-3.6, -1.6, sstep(seg(t, T_TOTAL + 0.35, T_TOTAL + 1.35)));
      cam.pan(0, tilt * up * (1 - down));
      const creep = boom > 0 ? 0.1 * (1 - sstep(seg(t, boom, boom + 1))) : 0.07 * seg(t, T_TOTAL, tC);
      cam.zoom(1 + creep + 0.05 * sstep(seg(t, 0, 0.6)) * (1 - seg(t, T_SUN, T_SUN + 0.6)), t < T_SUN ? hp0.x : X, t < T_SUN ? hp0.z : Z);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const sy = sunY(t);
      const cx = c.cam.sx(X), cy = c.cam.sy(Z, sy);
      const D = boom < 0 && t < T_TOTAL + 0.4 ? 0.985 : 0.02;
      // ---------------------------------------------------------- the sun, then the eclipse
      const sunIn = seg(t, T_SUN, T_SUN + 0.4);
      if (sunIn > 0 && t < T_TOTAL + 0.2) {
        const cover = sstep(seg(t, T_ECL, T_TOTAL));
        const bright = 1 - cover * 0.85;
        shapeAt(out.add, Kind.Glow, cx, cy, 150 * bright + 40, 150 * bright + 40, ca(SUNG, sunIn * bright * 0.8), ca(BLOOD, 1), { p1: 1.8, inten: 0.8, depth: D });
        shapeAt(out.fx, Kind.Disc, cx, cy, R * 2, R * 2, ca(SUNW, sunIn), ca(SUNG, 1), { p1: 2, inten: 1.3, depth: D });
        // the moon slides across
        if (cover > 0) {
          const mx = cx + lerp(-R * 2.4, 0, cover), my = cy + lerp(R * 0.5, 0, cover);
          shapeAt(out.fx, Kind.Disc, mx, my, R * 2 - 1, R * 2 - 1, ca(VOID, 1), ca([0.12, 0.04, 0.16], 1), { p1: 1, inten: 1, depth: D - 0.001 });
        }
      }
      // ---------------------------------------------------------- the black sun
      if (t >= T_TOTAL && (boom < 0 || t < boom + 0.05)) {
        const k = seg(t, T_TOTAL, T_TOTAL + 0.35);
        const implode = boom < 0 ? sstep(seg(t, tC - 0.32, tC)) : 1;
        const sc = (0.4 + 0.6 * E.outBack(k)) * (1 - implode * 0.92);
        const fr = 'corona' + (Math.floor(t * 9) % 8);
        if (A && A.frames[fr]) {
          const f = A.frames[fr];
          const w = Math.round(f[2] * sc), h = Math.round(f[3] * sc);
          out.add.push({ tex: A.color, i: { x: Math.round(cx + f[4] * sc), y: Math.round(cy + f[5] * sc), w, h, u: f[0], v: f[1], uw: f[2], vh: f[3], col: [1, 1, 1, 1], col2: [1, 1, 1, 0], depth: D, inten: 0.95 + 0.35 * implode } });
        }
        // the void: black disc + faint event-horizon ring + slow inner swirl
        const rr = R * 2 * sc;
        shapeAt(out.fx, Kind.Disc, cx, cy, rr, rr, ca(VOID, 1), ca([0.22, 0.08, 0.3], 1), { p1: 1, depth: D - 0.001, inten: 1 });
        shapeAt(out.add, Kind.Vortex, cx, cy, rr * 0.9, rr * 0.9, ca(VIOLET, 0.35), ca(BLOOD, 1), { p1: 4, p2: 3, inten: 0.45, depth: D - 0.002 });
        // accretion disc: a tilted whirl of torn light around the void
        const acc = seg(t, T_TOTAL + 0.5, T_TOTAL + 1.3) * (1 - implode);
        if (acc > 0) shapeAt(out.add, Kind.Vortex, cx, cy + 2, rr * 3.2 * (0.6 + 0.4 * acc), rr * 0.75, ca(LILAC, 0.6 * acc), ca(BLOOD, 1), { p1: 6, p2: 2.5, inten: 0.7, depth: D + 0.001 });
        // diamond ring at totality
        const dr = 1 - seg(t, T_TOTAL, T_TOTAL + 0.6);
        if (dr > 0) shapeAt(out.add, Kind.Sparkle, cx + R * 0.7, cy - R * 0.7, 40 * dr + 8, 40 * dr + 8, ca(BONE, dr), ca(LILAC, 1), { inten: 2, depth: D - 0.003 });
        // pinpoint before the detonation
        if (implode > 0.6) shapeAt(out.add, Kind.Sparkle, cx, cy, 30 * implode, 30 * implode, ca(BONE, 1), ca(LILAC, 1), { inten: 2.2, depth: 0.019 });
        // light dragged out of every foe toward the sun
        if (t > T_TOTAL + 0.9 && boom < 0) {
          for (const u of foesOf(c, H)) {
            const p = c.pos(u.uid);
            if (!p) continue;
            const ux = c.cam.sx(p.x), uy = c.cam.sy(p.z, p.y + 0.9);
            const fl = 0.5 + 0.5 * Math.sin(t * 23 + u.uid * 2.1);
            const len = Math.hypot(cx - ux, cy - uy);
            shapeAt(out.add, Kind.Beam, (ux + cx) / 2, (uy + cy) / 2, len, 3, ca(LILAC, 0.55 * fl), ca(VIOLET, 1), { rot: Math.atan2(cy - uy, cx - ux), p2: 1, inten: 0.8, e3: u.uid, depth: c.cam.depth(p.z, 70) });
          }
        }
        // the ground under it fractures and glows from beneath
        const crack = seg(t, T_TOTAL + 0.8, tC);
        if (crack > 0) {
          const W = (120 + 120 * crack) * (1 - implode * 0.3);
          shapeAt(out.geo, Kind.Crack, c.cam.sx(X), c.cam.sy(Z, 0), W, W * GROUND, ca(LILAC, 1), ca(VIOLET, 1), { p1: 11, p2: 1, e0: 0.8, e3: 4.7, depth: 0.969 });
          light(c, out, X, Z, 0.5, VIOLET, 3.5, 0.5 + 0.8 * crack);
        }
      }
      // ---------------------------------------------------------- debris
      if (A) for (const r of rocks) {
        if (r.gone) continue;
        sprite(out, A, r.key, Math.round(c.cam.sx(r.x)), Math.round(c.cam.sy(r.z, r.y)), { layer: 'geo', depth: c.cam.depth(r.z, 30), emis: 0.15 });
      }
    },
    end(c) {
      cam.release();
      c.dir.letterbox(false);
      mood.release(0.8);
    },
  };
  return cine;
}

/** a gravity pulse: the world flinches toward the sun */
function pulse(c: FxCtx, X: number, Z: number, sy: number, i: number) {
  c.sound('dark', 0.7, 0.5 + i * 0.08);
  c.dir.shake(2 + i, 0.35);
  c.dir.ca(0.5 + i * 0.2, 0.3);
  c.dir.shock(X, Z, -(6 + i * 2), 120, 0.5);
  c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: X, z: Z, y: 0.04, w: E.lerp(260, 30, E.in), p1: 0.1, p2: E.lerp(0.2, 1, E.in), col: LILAC, col2: VIOLET, inten: 1.2, life: 0.5 });
  c.vfx.shape({ kind: Kind.Ring, layer: 'add', x: X, z: Z, y: sy, w: E.lerp(150, R * 2, E.in), p1: 2, p2: E.lerp(0.4, 0, E.in), col: BONE, col2: VIOLET, inten: 1.4, life: 0.4, depthBias: 200 });
}

/** the collapse, on the sim's damage tick */
function detonate(c: FxCtx, X: number, Z: number, sy: number) {
  c.dir.hitstop(0.12);
  c.dir.flash([0.02, 0, 0.04], 0.85, 0.18);
  c.dir.shake(10, 0.8);
  c.dir.shock(X, Z, 22, 260, 0.7);
  c.dir.ca(2, 0.5);
  c.sound('boom', 1, 0.55);
  c.sound('quake', 0.9, 0.7);
  c.sound('zap', 0.6, 0.5);
  const W = 260;
  // delayed bright bloom after the black beat
  c.vfx.run({ life: 0.2, update(_dt, k) { if (k > 0.6) c.dir.flash(LILAC, 0.32, 0.25); } });
  c.vfx.shape({ kind: Kind.Glow, layer: 'add', x: X, z: Z, y: sy, w: E.lerp(30, 220, E.out), p1: 1.6, col: LILAC, col2: VIOLET, inten: 1, alpha: E.fadeOut(0.15), life: 0.45, delay: 0.1 });
  for (let i = 0; i < 3; i++) {
    c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: X, z: Z, y: 0.04, w: E.lerp(30, W * (1 + i * 0.3), E.out), p1: 0.14 - i * 0.03, p2: E.lerp(0, 1, E.in), col: i === 0 ? LILAC : VIOLET, col2: BLOOD, inten: 1.0, life: 0.6 + i * 0.2, delay: 0.1 + i * 0.07, e3: i * 2.1 });
    if (i < 2) c.vfx.shape({ kind: Kind.Shock, layer: 'add', x: X, z: Z, y: sy, w: E.lerp(40, 200 + i * 90, E.out), p1: 0.08, p2: E.lerp(0, 1, E.in), col: VIOLET, col2: BLOOD, inten: 0.8, life: 0.5 + i * 0.15, delay: 0.1 + i * 0.05, e3: i * 5.3 });
  }
  c.vfx.shape({ kind: Kind.Vortex, layer: 'add', flat: true, x: X, z: Z, y: 0.05, w: E.lerp(60, 240, E.out), p1: 5, p2: 3, col: VIOLET, col2: BLOOD, inten: 1, alpha: E.fadeOut(0.3), life: 1.1, delay: 0.1 });
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: X, z: Z, y: 0.02, w: 280, p1: 14, p2: 1, col: LILAC, col2: VIOLET, inten: 1.1, alpha: E.fadeOut(0.5), life: 2.4, e3: 9.1 });
  c.vfx.light({ x: X, z: Z, y: 2, col: LILAC, r: 6, i: (k) => (k < 0.08 ? 0 : 1.6 * (1 - k)), life: 1 });
  c.vfx.burst({ x: X, z: Z, y: sy, n: 70, speed: [3, 8], up: [-4, 3], life: [0.4, 1], size: [1, 2], colors: [BONE, LILAC, VIOLET, BLOOD], kind: 'spark', drag: 1.5, inten: 2.2, delay: 0.1 });
  c.vfx.burst({ x: X, z: Z, y: 0.3, n: 30, speed: [2, 5], up: [2, 5], life: [0.6, 1.1], size: [1, 3], colors: [[0.2, 0.16, 0.24], [0.1, 0.08, 0.12]], kind: 'shard', gravity: 8, additive: false, delay: 0.1 });
  // ash rising for a while after
  let acc = 0;
  c.vfx.run({
    life: 2.4,
    update(dt) {
      acc += dt;
      while (acc > 0.03) {
        acc -= 0.03;
        c.vfx.burst({ x: X + (Math.random() - 0.5) * 6, z: Z + (Math.random() - 0.5) * 3.5, y: 0.1, n: 1, speed: [0, 0.2], up: [0.6, 1.4], life: [1, 1.8], size: [1, 2], colors: [[0.06, 0.04, 0.08], [0.18, 0.1, 0.22]], kind: 'square', additive: false });
      }
    },
  });
}

const fx: LegendaryFx = {
  start,
  assets: assetsOf('eclipse'),
};
void PPU;
export default fx;
