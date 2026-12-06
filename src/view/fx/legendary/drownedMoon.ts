/**
 * TIDE OF THE DROWNED MOON — cold light, the sea where no sea should be.
 *
 * Shot list (real seconds; the sim is paused until RESUME):
 *  0.00  letterbox; night-blue; the camera tilts up as a vast wet moon rises
 *        over the far end of the board, a glittering path of light under it.
 *  0.40  title card.
 *  1.30  RESUME. Three waves (sim +40, +60, +80; each rolls in over the 10
 *        ticks before): a row of curling crests sweeps across the enemy half,
 *        a translucent sheet of water behind it, foam bursting off every enemy
 *        it hits; allies' mana glitters blue. The last wave is the biggest and
 *        leaves the enemies rooted in swirling eddies.
 *  …     the water drains, the moon sinks.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E } from '../../vfx';
import { CamRig, SimSync, Once, Mood, seg, sstep, lerp, hx, light, atlas, sprite, assetsOf, foesOf } from './_cineA';
import { Kind, h1, ring } from '../heroes/_kitB';
import { Epic, foeCentre } from './_epic';

const SEA = hx('#2a7ab0');
const SEA2 = hx('#0e3a68');
const FOAM = hx('#e8faff');
const MOON = hx('#cfe0f0');
const MANA = hx('#6ad0ff');
const WAVES = [40, 60, 80];
const ROLL = 12;

function start(c: FxCtx, e: LegEv): Cinematic {
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const late = sim.ticks > 0;
  const T_RESUME = late ? 0.3 : 1.3;
  const tm = c.team(e.u);
  // waves roll from the middle of the board toward the enemy back line
  const dir = tm === 0 ? -1 : 1;
  const Z0 = 0.3 * -dir, Z1 = 5.2 * dir;
  let end = -1;
  const mood = new Mood(c, { darken: 0.5, desat: 0.3, tint: [0.82, 0.92, 1.12], sky: [hx('#040c1c'), hx('#0c2440'), hx('#2a4a6a'), 0.8] }, 0.6);
  const fc = foeCentre(c, e.u, e.x, e.z);
  const epic = new Epic(c, e, { col: MANA, col2: SEA2, x: fc.x, z: fc.z, r: 3, rays: 2, storm: { kind: 'glow', colors: [FOAM, MANA, SEA], rise: -1.4, rate: 40, size: [1, 1] } });
  c.dir.letterbox(true);
  sim.set(0);
  c.sound('legendary', 0.7, 0.85);
  c.sound('dark', 0.4, 0.7);

  const cine: Cinematic = {
    dur: 10,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      epic.update(dt);
      once.at('title', t > (late ? 0.1 : 0.4), () => c.dir.title('TIDE OF THE DROWNED MOON', 'the sea remembers', '#8ad8ff', 2.3));
      once.at('resume', t > T_RESUME, () => sim.set(1));
      WAVES.forEach((tk, i) => {
        once.at('roll' + i, sim.ticks >= tk - ROLL, () => { c.sound('whoosh', 0.8, 0.45 + i * 0.05); });
        once.at('hit' + i, sim.ticks >= tk, () => { crash(c, e.u, tm, i); const p = foeCentre(c, e.u, fc.x, fc.z); epic.at(p.x, p.z); epic.impact(p.x, p.z, i === 2 ? 1 : 0.5, { col: FOAM, col2: SEA, crack: i === 2 }); });
      });
      once.at('end', sim.ticks >= WAVES[2] + 30 || (c.battle.winner !== null && t > T_RESUME + 1.2), () => { end = t; mood.release(1.4); epic.finale(); });
      once.at('lb', end > 0 && t > end + 0.5, () => c.dir.letterbox(false));
      if (end > 0 && t > end + 1.4) cine.dur = Math.min(cine.dur, t + 0.05);
      const up = sstep(seg(t, 0.1, 0.9)) * (1 - sstep(seg(t, T_RESUME - 0.2, T_RESUME + 0.5)));
      cam.pan(0, -1.2 * up);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const A = atlas(c, 'moon');
      if (!A) return;
      const fade = end > 0 ? 1 - seg(t, end, end + 1.2) : 1;
      // the moon, rising from behind the far wall; it sinks again at the end
      const rk = sstep(seg(t, 0, 1.1)) * (end > 0 ? 1 - sstep(seg(t, end, end + 1.2)) : 1);
      const mx = c.cam.iw * 0.5, my = c.cam.ih * 0.13 + (1 - rk) * 160;
      const f = A.frames.moon;
      if (f && rk > 0.01) {
        sprite(out, A, 'moon', Math.round(mx), Math.round(my), { layer: 'fx', depth: 0.985, inten: 1 });
        out.add.push({ keep: true, i: { x: Math.round(mx - 150), y: Math.round(my - 150), w: 300, h: 300, kind: Kind.Glow, col: [MOON[0], MOON[1], MOON[2], 0.22 * rk], col2: [SEA[0], SEA[1], SEA[2], 1], rot: 0, p1: 0, p2: 0, p3: 0, e0: 0, e3: 0, depth: 0.984, inten: 0.7 } });
        // a glittering path of moonlight down the board
        for (let i = 0; i < 14; i++) {
          const y = my + 100 + i * 26, w = 10 + i * 4 + 6 * Math.sin(t * 3 + i);
          out.add.push({ keep: true, i: { x: Math.round(mx - w / 2 + Math.sin(t * 2 + i * 1.7) * 6), y: Math.round(y), w: Math.round(w), h: 3, kind: Kind.Glow, col: [FOAM[0], FOAM[1], FOAM[2], 0.35 * rk * fade], col2: [MOON[0], MOON[1], MOON[2], 1], rot: 0, p1: 0, p2: 0, p3: 0, e0: 0, e3: 0, depth: 0.97, inten: 1 } });
        }
      }
      // waves
      const sk = sim.est;
      WAVES.forEach((tk, i) => {
        const k = seg(sk, tk - ROLL, tk + 6);
        if (k <= 0 || k >= 1) return;
        const z = lerp(Z0, Z1, k);
        const big = i === 2;
        const n = 7;
        // the sheet of water behind the crest
        for (let j = 0; j < 9; j++) {
          const x = -5 + j * 1.25;
          const zz = lerp(Z0, z, 0.55);
          const depthZ = lerp(Z0, z, 0.5);
          out.fx.push({ keep: true, i: { x: Math.round(c.cam.sx(x) - 40), y: Math.round(c.cam.sy(zz, 0) - Math.abs(z - Z0) * 45 * 0.766 * 0.5), w: 80, h: Math.round(Math.abs(z - Z0) * 45 * 0.766 + 10), kind: Kind.Disc, col: [SEA[0], SEA[1], SEA[2], 0.34 * (1 - k * 0.6)], col2: [SEA2[0], SEA2[1], SEA2[2], 1], rot: 0, p1: 0.4, p2: 0, p3: 0, e0: 0, e3: 0, depth: c.cam.depth(depthZ) + 0.2, inten: 1 } });
        }
        // the crests
        for (let j = 0; j < n; j++) {
          const x = -4.6 + (j + (i % 2) * 0.5) * (9.2 / (n - 1)) + Math.sin(t * 2 + j) * 0.1;
          const fr = big ? 2 : (j + i) % 2;
          const zz = z + (h1(j * 3.1 + i) - 0.5) * 0.4;
          sprite(out, A, 'wave' + fr, Math.round(c.cam.sx(x)), Math.round(c.cam.sy(zz, 0)), { layer: 'fx', depth: c.cam.depth(zz, 20), inten: 1, flip: (j % 2) === 1 });
        }
        light(c, out, 0, z, 0.8, SEA, 6, 0.8);
      });
      // eddies under rooted enemies after the last wave
      if (sk >= WAVES[2] && sk < WAVES[2] + 30) {
        for (const f of foesOf(c, e.u)) out.add.push({ keep: true, i: { x: Math.round(c.cam.sx(f.x) - 22), y: Math.round(c.cam.sy(f.z, 0) - 9), w: 44, h: 18, kind: Kind.Vortex, col: [FOAM[0], FOAM[1], FOAM[2], 0.6], col2: [SEA[0], SEA[1], SEA[2], 1], rot: t * 3, p1: 3, p2: 3, p3: 0, e0: 0, e3: 0, depth: 0.96, inten: 1 } });
      }
    },
  };
  return cine;
}

function crash(c: FxCtx, uid: number, tm: number, i: number) {
  const big = i === 2;
  c.sound('boom', big ? 0.8 : 0.5, 0.6);
  c.sound('ice', 0.35, 0.6);
  c.dir.shake(big ? 5 : 3, 0.3);
  for (const f of foesOf(c, uid)) {
    c.vfx.burst({ x: f.x, z: f.z, y: 0.4, n: big ? 18 : 12, speed: [1, 3], up: [1.5, 4], life: [0.4, 0.9], size: [2, 4], colors: [FOAM, MANA, SEA], kind: 'square', gravity: 9, additive: false });
    ring(c, f.x, f.z, FOAM, SEA, 60, 0.4, { thick: 0.2 });
  }
  for (const a of c.battle.units) {
    if (!a.alive || a.team !== tm) continue;
    c.vfx.burst({ follow: a.uid, x: 0, z: 0, y: 0.3, n: 5, speed: [0, 0.3], up: [1, 2], life: [0.5, 0.8], size: [1, 2], colors: [FOAM, MANA], kind: 'star', radius: 0.3 });
    c.vfx.shape({ kind: Kind.Glow, follow: a.uid, x: 0, z: 0.02, y: 1, w: E.lerp(14, 30, E.out), col: MANA, col2: SEA2, alpha: E.fadeOut(0.3), life: 0.4, inten: 0.5 });
  }
}

const fx: LegendaryFx = { start, assets: assetsOf('moon') };
export default fx;
