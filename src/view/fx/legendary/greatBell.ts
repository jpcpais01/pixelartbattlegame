/**
 * TOLL OF THE GREAT BELL — a deep bronze voice, three times.
 *
 * Shot list (real seconds; the sim is paused until RESUME):
 *  0.00  letterbox; dusk gold light; a hush (the sound drops); temple motes.
 *  0.35  title card; the bell descends out of the sky over the enemy line and
 *        settles, hanging in the air, while the log striker swings back.
 *  1.30  RESUME. Three tolls (sim +36, +64, +92; the last is the loudest):
 *        the striker swings into the lotus seat, the bell flashes and rocks,
 *        visible sound rings roll out across the ground (stunning), dust
 *        jumps off the floor, every ally glows gold (cleanse + heal).
 *  …     the bell rises back into the sky; the light returns.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E } from '../../vfx';
import { CamRig, SimSync, Once, Mood, seg, sstep, lerp, hx, light, atlas, sprite, assetsOf } from './_cineA';
import { Kind, ring, puff } from '../heroes/_kitB';
import { Epic } from './_epic';

const GOLD = hx('#ffd890');
const GOLD2 = hx('#b0702a');
const BRONZE = hx('#e0a060');
const TOLLS = [36, 64, 92];
const HANG = 1.7; // world units the bell's mouth hangs above the ground

function start(c: FxCtx, e: LegEv): Cinematic {
  const X = e.x, Z = e.z;
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const late = sim.ticks > 0;
  const T_DESC = late ? 0.05 : 0.35, T_RESUME = late ? 0.3 : 1.3;
  const tm = c.team(e.u);
  const mood = new Mood(c, { darken: 0.3, desat: 0.2, tint: [1.1, 1.0, 0.86], sky: [hx('#2a1a38'), hx('#a8603a'), hx('#ffd0a0'), 0.4] }, 0.6);
  const epic = new Epic(c, e, { col: GOLD, col2: GOLD2, x: X, z: Z, r: 2.8, rays: 3, storm: { kind: 'glow', colors: [GOLD, BRONZE, GOLD2], rise: 0.7, rate: 22 } });
  let end = -1, rise = -1;
  const tollAt: number[] = [];
  c.dir.letterbox(true);
  sim.set(0);
  c.sound('legendary', 0.7, 0.75);
  c.sound('chime', 0.4, 0.5);

  const cine: Cinematic = {
    dur: 11,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      epic.update(dt);
      once.at('title', t > (late ? 0.1 : 0.35), () => c.dir.title('TOLL OF THE GREAT BELL', 'ten thousand shrines answer', '#ffd890', 2.3));
      once.at('settle', t > T_DESC + 0.6, () => { c.sound('quake', 0.4, 1.3); c.dir.shake(1.5, 0.2); puff(c, X, Z, 14, [0.8, 0.72, 0.6], [4, 8], { speed: [1.5, 3], radius: 1 }); });
      once.at('resume', t > T_RESUME, () => sim.set(1));
      if (t < T_RESUME + 3 && Math.random() < 0.4) c.vfx.burst({ x: X + (Math.random() - 0.5) * 7, z: Z + (Math.random() - 0.5) * 4, y: 0.2, n: 1, speed: [0, 0.2], up: [0.3, 0.8], life: [1.5, 2.2], size: [1, 1], colors: [GOLD, GOLD2], kind: 'glow', inten: 1.3 });
      TOLLS.forEach((tk, i) => once.at('toll' + i, sim.ticks >= tk, () => { tollAt[i] = t; toll(c, X, Z, tm, i); epic.impact(X, Z, i === 2 ? 1 : 0.45, { debris: i === 2 }); }));
      once.at('rise', sim.ticks >= TOLLS[2] + 24, () => { rise = t; c.sound('whoosh', 0.5, 0.6); });
      once.at('end', sim.ticks >= TOLLS[2] + 34 || (c.battle.winner !== null && t > T_RESUME + 1.5), () => { end = t; mood.release(1.2); epic.finale(); if (rise < 0) rise = t; });
      once.at('lb', end > 0 && t > end + 0.5, () => c.dir.letterbox(false));
      if (end > 0 && t > end + 1.3) cine.dur = Math.min(cine.dur, t + 0.05);
      const lean = sstep(seg(t, 0.2, 1)) * (1 - sstep(seg(sim.ticks, TOLLS[2] + 6, TOLLS[2] + 30)));
      cam.zoom(1 + 0.08 * lean, lerp(0, X, 0.6), lerp(0, Z, 0.6));
      cam.pan(0, -0.6 * lean);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const A = atlas(c, 'bell');
      if (!A || t < T_DESC) return;
      const desc = 1 - Math.pow(1 - seg(t, T_DESC, T_DESC + 0.6), 3);
      let y = lerp(10, HANG, desc) + 0.05 * Math.sin(t * 1.6);
      if (rise > 0) y += Math.pow(seg(t, rise, rise + 1), 2) * 10;
      if (y > 9.5) return;
      // the bell rocks after each toll: ring flash, then tilt right, left, settle
      let key = 'rest';
      const last = tollAt.length ? tollAt[tollAt.length - 1] : -9;
      const since = t - last;
      if (since < 0.12) key = 'ring';
      else if (since < 0.9) key = ['tiltR', 'rest', 'tiltL', 'rest'][Math.floor((since - 0.12) / 0.19) % 4];
      const sx = Math.round(c.cam.sx(X)), sy = Math.round(c.cam.sy(Z, y));
      sprite(out, A, key, sx, sy, { layer: 'geo', depth: c.cam.depth(Z + 0.3), emis: since < 0.5 ? 0.7 : 0.3 });
      // the striker: pulled back on its ropes, swinging into the lotus seat (left side, ~0.75 units up the body)
      const sy2 = Math.round(c.cam.sy(Z, y + 1.4));
      let back = 0.55;
      const next = TOLLS.find((tk) => sim.est < tk + 2);
      if (next !== undefined) {
        const k = seg(sim.est, next - 10, next);
        back = k < 1 ? 0.55 + Math.sin(k * Math.PI * 0.5) * 0.45 - (k > 0.6 ? (k - 0.6) * 2.5 : 0) : 0;
        if (sim.est >= next) back = 0;
      }
      if (rise < 0 || t < rise + 0.3) sprite(out, A, 'striker', sx - 204 - Math.round(back * 70), sy2, { layer: 'geo', depth: c.cam.depth(Z + 0.35), emis: 0.25 });
      light(c, out, X, Z, y + 1.2, GOLD, 4, 0.6 + (since < 0.4 ? 1.6 * (1 - since / 0.4) : 0));
    },
  };
  return cine;
}

function toll(c: FxCtx, X: number, Z: number, tm: number, i: number) {
  const big = i === 2;
  c.sound('clang', big ? 1 : 0.8, big ? 0.38 : 0.45);
  c.sound('quake', big ? 0.8 : 0.5, 0.5);
  c.sound('holy', 0.4, 0.7);
  c.dir.shake(big ? 6 : 3.5, big ? 0.4 : 0.25);
  if (big) c.dir.hitstop(0.08);
  c.dir.shock(X, Z, big ? 1.2 : 0.7, 1.3, 0.7);
  // visible sound: rings rolling out over the floor, and around the bell
  for (let k = 0; k < (big ? 4 : 3); k++) ring(c, X, Z, GOLD, GOLD2, 300 + k * 50, 0.8 + k * 0.12, { thick: 0.07, delay: k * 0.09 });
  c.vfx.shape({ kind: Kind.Ring, x: X, z: Z + 0.1, y: HANG + 1.3, w: E.lerp(80, 220, E.out), h: E.lerp(30, 90, E.out), p1: 1.5, col: GOLD, col2: GOLD2, alpha: E.fadeOut(0.3), life: 0.5, inten: 1.1 });
  c.vfx.shape({ kind: Kind.Glow, x: X, z: Z + 0.1, y: HANG + 1.3, w: E.lerp(60, 140, E.out), col: GOLD, col2: BRONZE, alpha: E.fadeOut(0.1), life: 0.3, inten: 0.8 });
  puff(c, X, Z, big ? 24 : 14, [0.82, 0.74, 0.62], [4, 8], { speed: [2, 4], radius: 1.5 });
  c.vfx.burst({ x: X - 1.1, z: Z, y: HANG + 1.4, n: 14, speed: [1, 3], up: [0, 2], life: [0.3, 0.6], size: [1, 2], colors: [GOLD, BRONZE], kind: 'spark', gravity: 4 });
  for (const a of c.battle.units) {
    if (!a.alive || a.team !== tm) continue;
    c.vfx.shape({ kind: Kind.Glow, follow: a.uid, x: 0, z: 0.02, y: 0.9, w: E.lerp(18, 44, E.out), col: GOLD, col2: GOLD2, alpha: E.fadeOut(0.3), life: 0.6, inten: 0.6 });
    c.vfx.burst({ follow: a.uid, x: 0, z: 0, y: 0.4, n: 5, speed: [0, 0.3], up: [1, 2], life: [0.5, 0.8], size: [1, 2], colors: [GOLD, GOLD2], kind: 'star', radius: 0.3 });
  }
}

const fx: LegendaryFx = { start, assets: assetsOf('bell') };
export default fx;
