/**
 * HEAVEN'S VERDICT — divine awe.
 * The world hushes and dims; a thread of light singles out the hero; the camera
 * tilts up as the sky tears open in a golden rift crowned by a turning halo,
 * god-rays pour down and feathers drift. A colossal winged greatsword descends
 * through the rift, hangs in judgement, then plunges onto the enemy formation
 * exactly on the sim's damage tick: white-gold detonation, cracked earth,
 * shockwaves. It stands embedded, then dissolves into motes over the
 * hallowed ground that keeps glowing for the 5 s heal.
 *
 * Sim: legendary(x, z = cluster centre) -> +36 ticks: 700 true dmg (3 hexes) + stun,
 * then 10 heal ticks every 15 ticks.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E, type C3 } from '../../vfx';
import { Kind, CamRig, SimSync, Once, Mood, atlas, sprite, assetsOf, seg, sstep, lerp, clamp, hx, light, shapeAt, ca, PPU, GROUND, HEIGHT } from './_cineOld';
import { Epic } from './_epic';

const GOLD = hx('#ffd36a');
const GOLD2 = hx('#ff9a2a');
const PALE = hx('#fff4cf');
const WHITE: C3 = [1, 1, 1];
const SKYB = hx('#9fe6ff');
const IMPACT_TICK = 36;
const SKY_Y = 8; // rift height above the target (units)
const PAN = -4; // camera tilt into the sky (world z units)

/** drifting feathers (persist past the cinematic) */
function feathers(c: FxCtx, x: number, z: number, n: number, spread: number, y0: [number, number], life = 4.5) {
  const F = Array.from({ length: n }, () => ({
    x: x + (c.vfx.rand() - 0.5) * spread * 2, z: z + (c.vfx.rand() - 0.5) * spread, y: y0[0] + c.vfx.rand() * (y0[1] - y0[0]),
    ph: c.vfx.rand() * 6.28, sp: 0.55 + c.vfx.rand() * 0.5, s: 4 + Math.round(c.vfx.rand() * 3), gold: c.vfx.rand() < 0.3,
  }));
  let tt = 0;
  c.vfx.run({
    life,
    update(dt) {
      tt += dt;
      for (const f of F) {
        f.y = Math.max(0.02, f.y - f.sp * dt * (0.6 + 0.4 * Math.sin(tt * 2.2 + f.ph) ** 2));
        f.x += Math.cos(tt * 1.7 + f.ph) * dt * 0.5;
      }
    },
    draw(out, k) {
      const a = k > 0.8 ? (1 - k) / 0.2 : 1;
      for (const f of F) {
        const sx = c.cam.sx(f.x), sy = c.cam.sy(f.z, f.y);
        const rot = Math.sin(tt * 2.2 + f.ph) * 0.9;
        shapeAt(out.fx, Kind.Feather, sx, sy, f.s * 2, f.s, ca((f.gold ? GOLD : PALE), a), ca((f.gold ? GOLD2 : GOLD), 1), { rot, depth: c.cam.depth(f.z, 50), inten: 1.15 });
      }
    },
  });
}

/** hallowed ground: the 5 s heal zone (outlives the cinematic) */
function hallowed(c: FxCtx, x: number, z: number) {
  const W = 3.3 * 2 * PPU;
  c.vfx.shape({ kind: Kind.Runes, layer: 'ground', flat: true, x, z, y: 0.02, w: W, p1: 0.25, p2: 5, col: GOLD, col2: PALE, alpha: E.fadeInOut(0.04, 0.85), inten: 1.5, life: 5.3 });
  c.vfx.shape({ kind: Kind.Ring, layer: 'ground', flat: true, x, z, y: 0.02, w: W * 0.62, p1: 2, col: PALE, col2: GOLD, alpha: E.fadeInOut(0.06, 0.8), inten: 1.6, life: 5.3 });
  c.vfx.shape({ kind: Kind.Glow, layer: 'add', flat: true, x, z, y: 0.05, w: W * 1.05, p1: 3.2, col: GOLD2, col2: GOLD2, alpha: (k) => (k < 0.05 ? k / 0.05 : 1 - k) * 0.3, inten: 0.3, depthBias: -60, life: 5.3 });
  c.vfx.light({ x, z, y: 1.2, col: GOLD, r: 3.4, i: (k) => (k < 0.1 ? 0.9 : 0.5 * (1 - k)), life: 5.3 });
  let acc = 0;
  c.vfx.run({
    life: 5.2,
    update(dt) {
      acc += dt;
      while (acc > 0.07) {
        acc -= 0.07;
        c.vfx.burst({ x, z, y: 0.1, n: 2, radius: 3.1, speed: [0, 0.1], up: [0.6, 1.4], life: [0.8, 1.4], size: [1, 2], colors: [WHITE, PALE, GOLD], kind: 'square', inten: 1.8 });
      }
    },
  });
}

function start(c: FxCtx, e: LegEv): Cinematic {
  const H = e.u, X = e.x, Z = e.z;
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const A = atlas(c, 'verdict');
  const late = sim.ticks > 0; // queued behind another cinematic: compress the opening
  const T_PAN = late ? 0.3 : 0.95, T_RIFT = late ? 0.4 : 1.05, T_SWORD = late ? 0.6 : 1.5, T_RESUME = late ? 0.9 : 2.0;
  let tI = 99; // impact (predicted until the sim resumes, then measured)
  let hit = -1; // real time of the actual impact
  let panBack = -1;
  let swordY = SKY_Y + 6;
  let trail: number[] = [];
  let hp = c.pos(H) ?? { x: 0, z: 2, y: 0 };
  const rays = Array.from({ length: 9 }, (_, i) => ({ a: (i - 4) * 0.13 + (c.vfx.rand() - 0.5) * 0.05, w: 8 + c.vfx.rand() * 12, ph: c.vfx.rand() * 6.28 }));

  c.dir.letterbox(true);
  const epic = new Epic(c, e, { col: GOLD, col2: GOLD2, x: X, z: Z, r: 2.6, rays: 5, storm: { kind: 'star', colors: [PALE, GOLD, GOLD2], rise: -0.7, rate: 22 } });
  const mood = new Mood(c, { darken: 0.62, desat: 0.25, sky: [[0.07, 0.05, 0.2], [0.62, 0.44, 0.3], [1, 0.84, 0.55], 0.35] }, 0.8);
  sim.set(0);
  c.sound('legendary', 0.75, 1.1);
  c.sound('chime', 0.5, 0.5);

  const cine: Cinematic = {
    dur: 9,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      epic.update(dt);
      once.at('mood', hit > 0 && t > hit + 0.9, () => { mood.release(1.1); epic.finale(); });
      hp = c.pos(H) ?? hp;
      // ---------------------------------------------------------- timeline
      once.at('title', t > (late ? 0.1 : 0.42), () => c.dir.title("HEAVEN'S VERDICT", 'the sky passes judgement', '#ffe08a', 2.1));
      once.at('motes', t > 0.05, () => {
        c.vfx.burst({ x: hp.x, z: hp.z, y: 0.1, n: 26, radius: 0.5, speed: [0, 0.1], up: [1.2, 2.6], life: [0.7, 1.3], size: [1, 2], colors: [WHITE, PALE, GOLD], kind: 'star', inten: 1.8 });
        c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: hp.x, z: hp.z, y: 0.03, w: E.lerp(10, 70, E.out), p1: 0.2, p2: E.lerp(0, 1, E.in), col: PALE, col2: GOLD, life: 0.7, inten: 1.6 });
      });
      once.at('rift', t > T_RIFT, () => {
        c.sound('holy', 0.9, 0.62);
        c.sound('quake', 0.35, 1.4);
        c.dir.shake(2, 0.5);
        feathers(c, X, Z, 26, 3.2, [4, 9], 4.6);
        c.vfx.burst({ x: X, z: Z - 0.2, y: SKY_Y, n: 18, speed: [1.2, 2.6], up: [-0.3, 0.3], life: [0.8, 1.4], size: [5, 8], colors: [[0.42, 0.34, 0.5], [0.3, 0.24, 0.38]], kind: 'smoke', additive: false, drag: 1.2 });
      });
      once.at('swordSnd', t > T_SWORD, () => c.sound('beam', 0.5, 0.45));
      once.at('resume', t > T_RESUME, () => {
        sim.set(1);
        tI = t + sim.secTo(IMPACT_TICK);
      });
      if (sim.speed > 0 && hit < 0) tI = Math.max(t + 0.02, t + sim.secTo(IMPACT_TICK));
      once.at('whoosh', hit < 0 && t > tI - 0.4, () => {
        c.sound('whoosh', 0.9, 0.55);
        c.dir.speedLines(0.9, 0.45, X, Z);
      });
      // impact on the actual damage tick (fallback: shortly after the prediction)
      if (hit < 0 && (sim.ticks >= IMPACT_TICK || t > tI + 0.25)) {
        hit = t;
        impact(c, X, Z);
        epic.impact(X, Z, 1, { col: PALE, col2: GOLD2 });
        cine.dur = t + 2.05;
      }
      once.at('lbOut', hit > 0 && t > hit + 1.45, () => c.dir.letterbox(false));
      // ---------------------------------------------------------- sword path
      if (hit < 0) {
        const kE = seg(t, T_SWORD, tI - 0.42);
        const kP = seg(t, tI - 0.42, tI);
        swordY = kP > 0 ? lerp(SKY_Y - 3.2, 0, kP * kP * kP) : lerp(SKY_Y + 0.6, SKY_Y - 3.2, E.out(kE));
        trail.unshift(swordY);
        if (trail.length > 5) trail.pop();
      } else {
        swordY = 0;
        trail = [];
      }
      // ---------------------------------------------------------- camera
      const panIn = sstep(seg(t, T_PAN, T_PAN + 0.8));
      // hold the tilt through the impact (the embedded sword framed whole), ease back as it dissolves;
      // hurry home if the battle is decided so the camera is never left offset
      if (c.battle.winner !== null && hit > 0 && panBack < 0) panBack = t;
      const panOut = hit < 0 ? 0 : panBack > 0 ? sstep(seg(t, panBack, panBack + 0.35)) : sstep(seg(t, hit + 1.15, hit + 1.85));
      cam.pan(0, PAN * panIn * (1 - panOut));
      let z = 1;
      if (t < T_PAN) z = 1 + 0.28 * sstep(seg(t, 0, 0.8));
      else if (hit < 0) z = lerp(1.28, 1.0, sstep(seg(t, T_PAN, T_PAN + 0.7))) + 0.06 * seg(t, tI - 0.5, tI);
      else z = 1 + 0.08 * (1 - sstep(seg(t, hit + 0.1, hit + 0.9)));
      const fx = t < T_PAN ? hp.x : X, fz = t < T_PAN ? hp.z : Z;
      cam.zoom(z, fx, fz);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const open = hit < 0 ? E.out(seg(t, T_RIFT, T_RIFT + 0.6)) : 1 - seg(t, hit + 0.1, hit + 0.9);
      // ---------------------------------------------------------- the chosen (light thread on the hero)
      const ch = seg(t, 0.05, 0.4) * (1 - seg(t, T_PAN + 0.2, T_PAN + 0.8));
      if (ch > 0) {
        const p = c.cam.sy(hp.z, 0), sx = c.cam.sx(hp.x);
        shapeAt(out.add, Kind.Beam, sx, p - 200, 400, 3 + 4 * ch, ca(GOLD, ch), ca(GOLD2, 1), { rot: Math.PI / 2, p2: 0.4, inten: 1.1, depth: c.cam.depth(hp.z, 60) });
        shapeAt(out.add, Kind.Glow, sx, p - 18, 46, 60, ca(GOLD, ch * 0.8), ca(GOLD2, 1), { p1: 1.6, inten: 0.8, depth: c.cam.depth(hp.z, 60) });
        light(c, out, hp.x, hp.z, 1.6, GOLD, 2.4, 0.9 * ch);
      }
      // ---------------------------------------------------------- the rift
      if (open > 0.01) {
        const rx = c.cam.sx(X), ry = c.cam.sy(Z, SKY_Y);
        const gy = c.cam.sy(Z, 0);
        const D = 0.985; // far sky: behind the arena's back wall, behind the sword
        // god rays fanning down onto the formation
        for (const r of rays) {
          const len = (gy - ry) * 1.15;
          const ang = Math.PI / 2 + r.a;
          const cx = rx + Math.cos(ang) * len * 0.5, cy = ry + Math.sin(ang) * len * 0.5;
          const fl = 0.55 + 0.45 * Math.sin(t * 2.3 + r.ph);
          shapeAt(out.add, Kind.Beam, cx, cy, len, r.w * open, ca(GOLD, 0.2 * open * fl), ca(GOLD2, 1), { rot: ang, p2: 0.7, inten: 0.45, e3: r.ph, depth: D });
        }
        // halo of runes behind the tear
        shapeAt(out.add, Kind.Runes, rx, ry, 170 * open, 170 * open, ca(GOLD, 0.9 * open), ca(PALE, 1), { p1: 0.35, p2: 5, inten: 1.3, depth: D });
        shapeAt(out.add, Kind.Ring, rx, ry, 128 * open, 128 * open, ca(PALE, 0.8 * open), ca(GOLD, 1), { p1: 1.5, inten: 1.2, depth: D });
        // the tear itself: glowing lens, jagged edges, white core
        shapeAt(out.add, Kind.Glow, rx, ry, 8 + 22 * open, 120, ca(GOLD, open * 0.75), ca(GOLD2, 1), { p1: 2.4, inten: 0.42, depth: D });
        shapeAt(out.add, Kind.Lightning, rx - 4 * open, ry, 120, 8, ca(PALE, open), ca(GOLD, 1), { rot: Math.PI / 2, p1: 1, e3: 3.1, inten: 1.6, depth: D });
        shapeAt(out.add, Kind.Lightning, rx + 4 * open, ry, 120, 8, ca(PALE, open), ca(SKYB, 1), { rot: Math.PI / 2, p1: 1, e3: 7.7, inten: 1.6, depth: D });
        shapeAt(out.fx, Kind.Square, rx, ry, 1 + Math.round(open), 96 * open, [1, 0.97, 0.85, 1], [1, 1, 1, 1], { inten: 1.05, depth: D });
        // judgement column + target sigil
        const tg = seg(t, T_SWORD, T_SWORD + 0.5) * (hit < 0 ? 1 : 0);
        if (tg > 0) {
          const near = hit < 0 ? seg(t, tI - 0.9, tI) : 0;
          const W = 3.3 * 2 * PPU * E.out(tg);
          shapeAt(out.add, Kind.Runes, rx, gy, W, W * GROUND, ca(GOLD, tg * (0.5 + 0.5 * near)), ca(PALE, 1), { p1: -0.5, p2: 4, inten: 1.2, depth: 0.9 });
          light(c, out, X, Z, 2, GOLD, 3.4, 0.3 + 0.8 * near);
        }
      }
      // ---------------------------------------------------------- the sword
      if (A && t > T_SWORD) {
        const fade = hit < 0 ? seg(t, T_SWORD, T_SWORD + 0.45) : 1 - seg(t, hit + 1.25, hit + 1.75);
        if (fade > 0.01) {
          const sx = Math.round(c.cam.sx(X));
          const depth = c.cam.depth(Z - 0.45, 0);
          const tipY = c.cam.sy(Z, swordY);
          const bury = hit > 0 ? Math.min(16, (t - hit) * 300) : 0;
          const plunge = hit < 0 ? seg(t, tI - 0.42, tI) : 0;
          const white = hit < 0 ? plunge * 0.2 : Math.max(0, 0.45 - (t - hit) * 2.6) + seg(t, hit + 1.2, hit + 1.75) * 0.9;
          const riftY = c.cam.sy(Z, SKY_Y);
          const topY = tipY + A.frames.sword[5];
          const cropTop = hit < 0 && plunge < 0.5 ? Math.max(0, riftY - topY) * (1 - plunge * 2) : 0;
          // motion ghosts during the plunge
          trail.forEach((y, i) => {
            if (i === 0 || i > 2 || plunge <= 0) return;
            sprite(out, A, 'sword', sx, c.cam.sy(Z, y), { layer: 'add', col: [GOLD[0], GOLD[1], GOLD[2], 0.45 - i * 0.15], col2: ca(GOLD2, 0.6), inten: 0.4, depth });
          });
          sprite(out, A, 'sword', sx, Math.round(tipY + bury), { layer: 'geo', col: [1, 1, 1, fade], col2: [1, 0.98, 0.88, clamp(white)], emis: 0.4, depth, cropBottom: bury, cropTop });
          // aura
          const midY = tipY - 100;
          shapeAt(out.add, Kind.Glow, sx, midY, 120, 240, ca(GOLD, fade * (0.25 + 0.3 * plunge)), ca(GOLD2, 1), { p1: 2.6, inten: 0.4, depth: depth + 0.002 });
          light(c, out, X, Z, Math.max(0.5, swordY), PALE, 3 + 1.5 * plunge, (0.5 + 0.7 * plunge) * fade * (hit > 0 ? 0.6 : 1));
          // dissolve motes
          if (hit > 0 && t > hit + 1.15 && t < hit + 1.75 && Math.random() < 0.9) {
            c.vfx.burst({ x: X + (Math.random() - 0.5) * 0.9, z: Z, y: Math.random() * 7, n: 3, speed: [0, 0.3], up: [0.8, 2], life: [0.5, 1], size: [1, 2], colors: [WHITE, PALE, GOLD], kind: 'square', inten: 2 });
          }
        }
      }
    },
    end(c) {
      cam.release();
      c.dir.letterbox(false);
    },
  };
  return cine;
}

function impact(c: FxCtx, X: number, Z: number) {
  c.dir.flash([1, 0.93, 0.7], 0.3, 0.16);
  c.dir.shake(9, 0.7);
  c.dir.shock(X, Z, 16, 230, 0.65);
  c.dir.ca(1.4, 0.4);
  c.dir.hitstop(0.1);
  c.sound('boom', 1, 0.8);
  c.sound('holy', 1, 1);
  c.sound('quake', 0.8, 1);
  const W = 3.3 * 2 * PPU;
  // cracks + rings
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: X, z: Z, y: 0.02, w: W * 1.1, p1: 13, p2: 1, col: PALE, col2: GOLD, inten: 1.1, alpha: E.fadeOut(0.6), life: 2.6, e3: X * 3 + Z });
  for (let i = 0; i < 3; i++) c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: X, z: Z, y: 0.04, w: E.lerp(20, W * (1.05 + i * 0.25), E.out), p1: 0.12 - i * 0.025, p2: E.lerp(0, 1, E.in), col: i === 1 ? SKYB : GOLD, col2: GOLD2, inten: 1.05, life: 0.55 + i * 0.2, delay: i * 0.08, e3: i * 3.3 });
  // pillar of light bursting up from the blade
  c.vfx.shape({ kind: Kind.Beam, layer: 'add', x: X, z: Z, y: 5, w: 300, h: E.lerp(34, 2, E.out), rot: Math.PI / 2, p2: 0.5, col: GOLD, col2: GOLD2, inten: 1.1, alpha: E.fadeOut(0.2), life: 0.45 });
  c.vfx.shape({ kind: Kind.Glow, layer: 'add', x: X, z: Z, y: 0.4, w: E.lerp(30, 130, E.out), h: E.lerp(20, 70, E.out), p1: 2.4, col: GOLD, col2: GOLD2, inten: 0.7, alpha: E.fadeOut(0.1), life: 0.4 });
  c.vfx.light({ x: X, z: Z, y: 1, col: PALE, r: 5, i: E.lerp(1.3, 0, E.out), life: 0.9 });
  // debris + sparks + dust
  c.vfx.burst({ x: X, z: Z, y: 0.3, n: 90, speed: [2.5, 7], up: [1, 6], life: [0.4, 1.1], size: [1, 2], colors: [WHITE, PALE, GOLD, GOLD2], kind: 'spark', gravity: 7, drag: 1.5, inten: 2.2 });
  c.vfx.burst({ x: X, z: Z, y: 0.2, n: 26, speed: [1.5, 3.5], up: [2, 5], life: [0.6, 1.2], size: [1, 3], colors: [[0.55, 0.42, 0.3], [0.35, 0.26, 0.2]], kind: 'shard', gravity: 9, additive: false });
  c.vfx.burst({ x: X, z: Z, y: 0.15, n: 30, radius: 0.6, speed: [2, 4], up: [0.1, 0.6], life: [0.6, 1.1], size: [4, 8], colors: [[0.95, 0.88, 0.75], [0.7, 0.64, 0.6]], kind: 'smoke', additive: false, drag: 3 });
  feathers(c, X, Z, 34, 2.2, [0.6, 4.5], 4);
  hallowed(c, X, Z);
}

const fx: LegendaryFx = {
  start,
  assets: assetsOf('verdict'),
};
void HEIGHT;
export default fx;
