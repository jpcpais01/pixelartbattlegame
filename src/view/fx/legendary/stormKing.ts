/**
 * WRATH OF THE STORM KING — pressure, thunder, judgement.
 *
 * Shot list (real seconds; the sim is paused until RESUME):
 *  0.00  letterbox; the sky drains to bruised slate; a thunderhead rolls in over
 *        the enemy half (layered cloud banks lit from inside), rain slants down.
 *  0.40  title card; two vast pale eyes open in the cloud and a crown of
 *        lightning flickers above them.
 *  1.25  RESUME. Ten bolts hammer the enemy team (sim +45..+90, every 5 ticks):
 *        each a forked strike from the cloud, a flash, a scorch mark, a shiver.
 *  +105t the finale: the eyes narrow, the whole cloud lights up and a colossal
 *        bolt falls on the healthiest foe: white flash, hitstop, shock, crater.
 *  …     the storm breaks apart, the light returns.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic, FxEv } from '../api';
import { E, type C3 } from '../../vfx';
import { CamRig, SimSync, Once, Mood, seg, sstep, lerp, hx, light, shapeAt, ca } from './_cineA';
import { Kind, h1, ring, puff } from '../heroes/_kitB';

const CLOUD = hx('#2a2e3e');
const CLOUD2 = hx('#14161e');
const CLOUDL = hx('#5a6488');
const BOLT = hx('#f0f6ff');
const BOLT2 = hx('#6a8cff');
const EYE = hx('#e8f4ff');
const FIN = 105;

function start(c: FxCtx, e: LegEv): Cinematic {
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const late = sim.ticks > 0;
  const T_EYES = late ? 0.1 : 0.55, T_RESUME = late ? 0.3 : 1.25;
  // the storm hangs over the enemy half
  const side = e.data.side ?? 0;
  const CZ = side === 0 ? -2.6 : 2.6;
  let flashT = -9, end = -1;
  const mood = new Mood(c, { darken: 0.55, desat: 0.35, sky: [hx('#1a1e2a'), hx('#3a4258'), hx('#4a5470'), 1] }, 0.7);
  c.dir.letterbox(true);
  sim.set(0);
  c.sound('quake', 0.5, 0.5);
  c.sound('zap', 0.3, 0.5);

  const cine: Cinematic = {
    dur: 10,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      once.at('title', t > (late ? 0.1 : 0.4), () => c.dir.title('WRATH OF THE STORM KING', 'the sky answers', '#a8c8ff', 2.3));
      once.at('eyes', t > T_EYES, () => { c.sound('roar', 0.4, 0.45); c.dir.shake(1.5, 0.6); });
      once.at('resume', t > T_RESUME, () => sim.set(1));
      // ambient: rain + distant flicker
      for (let i = 0; i < 3; i++) {
        const x = -5 + Math.random() * 10, z = -5 + Math.random() * 10;
        c.vfx.shape({ kind: Kind.Beam, x: (k) => x - k * 0.4, z, y: (k) => 4 - k * 4, w: 10, h: 1, rot: 1.3, col: [0.7, 0.78, 0.95], col2: [0.4, 0.46, 0.6], alpha: 0.45, life: 0.35, inten: 0.6 });
      }
      if (Math.random() < dt * 1.5) flashT = t;
      once.at('fin', sim.ticks >= FIN - 8, () => { c.sound('charge', 0.6, 0.5); c.dir.speedLines(0.5, 0.3); });
      once.at('end', sim.ticks >= FIN + 30 || (c.battle.winner !== null && t > T_RESUME + 0.6), () => { end = t; mood.release(1.2); });
      once.at('lb', end > 0 && t > end + 0.5, () => c.dir.letterbox(false));
      if (end > 0 && t > end + 1.2) cine.dur = Math.min(cine.dur, t + 0.05);
      const push = sstep(seg(t, 0, 0.8)) * (1 - (end > 0 ? sstep(seg(t, end, end + 1)) : 0));
      cam.pan(0, CZ * 0.35 * push - 1.2 * push * (1 - sstep(seg(t, T_RESUME, T_RESUME + 0.7))));
      cam.zoom(1 + 0.05 * push, 0, CZ * 0.5);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const inK = sstep(seg(t, 0, 0.9)) * (end > 0 ? 1 - sstep(seg(t, end, end + 1.1)) : 1);
      if (inK <= 0.01) return;
      const flick = Math.max(0, 1 - (t - flashT) * 6);
      const finK = Math.max(0, 1 - Math.abs(sim.ticks - FIN) / 10);
      // cloud banks across the top of the screen, just under the letterbox
      const cam = c.cam, iw = cam.iw, top = Math.ceil(cam.ih * 0.14);
      const band = cam.ih * 0.2;
      for (let i = 0; i < 18; i++) {
        const row = i % 3;
        const cx = ((i * 0.37 + h1(i) * 0.2) % 1) * (iw + 80) - 40 + Math.sin(t * 0.4 + i) * 6;
        const cy = top + band * (0.15 + row * 0.3) * inK - (1 - inK) * 40;
        const w = (90 + h1(i * 3) * 70) * (0.7 + 0.3 * inK);
        shapeAt(out.fx, Kind.Smoke, cx, cy, w, w * 0.5, ca(row === 2 ? CLOUD : CLOUD2, 0.95 * inK), ca(CLOUDL, 1), { e3: i * 3.1 + t * 0.15, depth: 0.04 - row * 0.001, inten: 1 });
      }
      const glowI = 0.25 + flick * 0.6 + finK * 0.9;
      shapeAt(out.add, Kind.Glow, iw / 2, top + band * 0.35, iw * 1.3, band * 1.2, ca(CLOUDL, inK * glowI), ca(BOLT2, 1), { p1: 1.4, depth: 0.035, inten: 0.5 });
      // the eyes
      const ek = sstep(seg(t, T_EYES, T_EYES + 0.5)) * inK;
      if (ek > 0) {
        const narrow = 1 - 0.6 * finK;
        const ey = top + band * 0.42;
        for (const s of [-1, 1]) {
          const ex = iw / 2 + s * iw * 0.16;
          shapeAt(out.add, Kind.Glow, ex, ey, 70 * ek, 22 * ek * narrow, ca(EYE, ek), ca(BOLT2, 1), { p1: 1.6, depth: 0.03, inten: 0.9 });
          shapeAt(out.add, Kind.Orb, ex, ey, 20 * ek, 8 * ek * narrow, ca(EYE, ek), ca(BOLT, 1), { depth: 0.029, inten: 1.6 });
        }
        // crown of lightning flickering above the eyes
        for (let i = 0; i < 5; i++) {
          if (h1(Math.floor(t * 12) + i * 7) < 0.5) continue;
          shapeAt(out.add, Kind.Lightning, iw / 2 + (i - 2) * 22, ey - 26 - (2 - Math.abs(i - 2)) * 6, 34, 8, ca(BOLT, ek), ca(BOLT2, 1), { rot: Math.PI / 2, p1: 1, e3: Math.floor(t * 12) + i, depth: 0.028, inten: 1.5 });
        }
      }
      light(c, out, 0, CZ, 3, BOLT2, 8, inK * (0.15 + flick * 0.6 + finK));
    },
  };
  return cine;
}

function bolt(c: FxCtx, x: number, z: number, big: boolean, seed: number) {
  const top = 9, w = top * 30 * 0.82;
  c.vfx.shape({ kind: Kind.Lightning, x, z: z + 0.02, y: top / 2, w, h: big ? 40 : 20, rot: Math.PI / 2, p1: big ? 4 : 2, col: BOLT, col2: BOLT2, alpha: E.fadeOut(0.4), life: big ? 0.45 : 0.22, inten: big ? 2.2 : 1.7, e3: seed });
  if (big) c.vfx.shape({ kind: Kind.Beam, x, z: z + 0.01, y: top / 2, w, h: E.lerp(60, 4, E.in), rot: Math.PI / 2, col: BOLT, col2: BOLT2, p2: 0.4, life: 0.4, inten: 1.4 });
  c.vfx.shape({ kind: Kind.Glow, x, z, y: 0.5, w: E.lerp(big ? 120 : 50, big ? 200 : 80, E.out), col: BOLT, col2: BOLT2, alpha: E.fadeOut(0.1), life: big ? 0.35 : 0.2, inten: 0.7 });
  ring(c, x, z, BOLT, BOLT2, big ? 200 : 70, big ? 0.5 : 0.3, { thick: 0.14 });
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x, z, y: 0.02, w: big ? 160 : 60, p1: big ? 12 : 6, p2: 1, col: BOLT2, col2: hx('#1a1e3a'), inten: E.lerp(1.4, 0), alpha: E.fadeOut(0.5), life: big ? 2.5 : 1.4, e3: seed });
  c.vfx.burst({ x, z, y: 0.4, n: big ? 40 : 12, speed: [1.5, big ? 6 : 3.5], up: [0.5, 3], life: [0.2, 0.5], size: [1, 2], colors: [BOLT, BOLT2, [0.8, 0.9, 1] as C3], kind: 'spark', gravity: 4, inten: 1.8 });
  puff(c, x, z, big ? 12 : 3, [0.5, 0.52, 0.6], [4, 9], { speed: [1, big ? 3 : 1.6] });
  c.vfx.light({ x, z: z + 0.4, y: 1.5, col: BOLT, r: big ? 6 : 3, i: E.lerp(big ? 2 : 1.2, 0), life: big ? 0.4 : 0.2 });
}

const fx: LegendaryFx = {
  start,
  fx: {
    stormBolt(c, e: FxEv) {
      const p = c.pos(e.target);
      if (!p) return;
      bolt(c, p.x, p.z, false, (e.data.i ?? 0) * 7.3 + e.t);
      c.dir.shake(2.2, 0.12);
      c.dir.flash(BOLT, 0.06, 0.08);
      c.sound('zap', 0.6, 0.8 + h1(e.t) * 0.3);
      c.sound('boom', 0.3, 1.6);
    },
    stormFinale(c, e: FxEv) {
      const p = c.pos(e.target) ?? { x: e.x, z: e.z, y: 0 };
      bolt(c, p.x, p.z, true, e.t);
      c.dir.hitstop(0.1);
      c.dir.flash(BOLT, 0.35, 0.25);
      c.dir.shake(8, 0.5);
      c.dir.shock(p.x, p.z, 1.4, 220, 0.6);
      c.dir.ca(0.8, 0.35);
      c.sound('zap', 1, 0.45);
      c.sound('boom', 1, 0.6);
      c.sound('quake', 0.6, 0.8);
      void lerp;
    },
  },
};
export default fx;
