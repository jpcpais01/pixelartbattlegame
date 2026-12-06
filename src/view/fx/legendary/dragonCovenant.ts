/**
 * DRAGON'S COVENANT — primal might.
 * The sky bleeds crimson and the summoner's blood-oath sigil ignites. A vast
 * shadow sweeps across the battlefield on a gust of wind, a distant roar...
 * then the ancient wyrm dives out of the clouds, rears above the enemy line and
 * ROARS. Time slows; it swoops low and rakes the enemy formation left to right
 * with a river of fire — each foe erupts exactly on its sim damage tick — then
 * climbs away into the ember-raining sky, leaving the ground burning.
 *
 * Sim: legendary(side) -> foes sorted by x take 450 magic + burn at +54 + i*4 ticks.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E, type C3, type FxOut } from '../../vfx';
import { Kind, CamRig, SimSync, Once, Mood, atlas, sprite, assetsOf, seg, sstep, lerp, clamp, hx, light, shapeAt, ca, PPU, type Atlas } from './_cineOld';
import { Epic } from './_epic';

const FIRE1 = hx('#fff1a8');
const FIRE2 = hx('#ffb030');
const FIRE3 = hx('#ff5a14');
const FIRE4 = hx('#b01a10');
const EMBER = hx('#ff8a2a');
const BLOOD = hx('#ff3a24');
const ASH: C3 = [0.22, 0.16, 0.16];
const FIRST = 54, STEP = 4;
const SLOW = 0.7; // sim speed while the dragon is on stage

interface Foe { uid: number; tick: number; x: number; z: number; done: boolean; at?: number }

/** mouth position (internal px offset from the anchor) per action, measured on the baked frames */
function mouthOf(A: Atlas, key: string): [number, number] {
  const f = A.frames[key];
  if (!f) return [100, 20];
  const [, , w, h, ox, oy] = f;
  if (key.startsWith('breath')) return [ox + w - 10, oy + h * 0.62];
  if (key.startsWith('roar')) return [ox + w - 14, oy + h * 0.32];
  return [ox + w - 8, oy + h * 0.55];
}

function start(c: FxCtx, e: LegEv): Cinematic {
  const H = e.u;
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const A = atlas(c, 'dragon');
  const tm = c.team(H);
  const foes: Foe[] = c.battle.units.filter((u) => u.alive && u.team !== tm).sort((a, b) => a.x - b.x)
    .map((u, i) => ({ uid: u.uid, tick: FIRST + i * STEP, x: u.x, z: u.z, done: false }));
  const north = tm === 0 ? -1 : 1; // which way the enemy side lies (screen up for the player)
  const hp0 = c.pos(H) ?? { x: 0, z: 2, y: 0 };
  let zLine = foes.length ? foes.reduce((s, f) => s + f.z, 0) / foes.length : north * 2;
  const late = sim.ticks > 0;
  const T_SHADOW = late ? 0.1 : 0.45, T_RESUME = late ? 0.3 : 1.0, T_DIVE = late ? 0.4 : 1.2, T_ROAR = late ? 0.9 : 1.9;
  let tFirst = 3.6, tLast = 4.3; // breath window (re-predicted from the live sim)
  let dragon = { x: -9, y: 9, z: zLine - 0.6, key: 'dive0', vis: 0 };
  let fireX = foes.length ? foes[0].x : 0;
  let fireOn = 0;
  let trailAcc = 0;
  let gone = -1;
  let panBack = -1;

  const fcz = foes.length ? foes.reduce((s, f) => s + f.x, 0) / foes.length : 0;
  const epic = new Epic(c, e, { col: FIRE2, col2: FIRE4, x: fcz, z: zLine, r: 3.2, rays: 2, storm: { kind: 'ember', colors: [FIRE1, FIRE2, FIRE3, FIRE4], rise: 1.2, rate: 40 } });
  c.dir.letterbox(true);
  const mood = new Mood(c, { darken: 0.66, tint: [1.08, 0.92, 0.86], sky: [[0.2, 0.02, 0.05], [0.98, 0.4, 0.12], [0.38, 0.16, 0.16], 0.2] }, 0.8);
  sim.set(0);
  c.sound('legendary', 0.75, 0.8);
  c.sound('dark', 0.7, 0.7);

  // blood-oath sigil under the summoner
  c.vfx.shape({ kind: Kind.Runes, layer: 'ground', flat: true, x: hp0.x, z: hp0.z, y: 0.02, w: E.lerp(10, 64, E.outBack), p1: 1.4, p2: 4, col: BLOOD, col2: FIRE2, inten: 1.6, alpha: E.fadeOut(0.8), life: 2.2 });
  c.vfx.shape({ kind: Kind.Flame, layer: 'add', x: hp0.x, z: hp0.z + 0.05, y: 0.7, w: E.lerp(10, 36, E.out), h: E.lerp(16, 54, E.out), col: FIRE2, col2: FIRE4, inten: 1.3, alpha: E.fadeOut(0.5), life: 1.4, e3: 2.2 });
  c.vfx.burst({ x: hp0.x, z: hp0.z, y: 0.2, n: 30, radius: 0.5, speed: [0, 0.2], up: [1.2, 3], life: [0.6, 1.2], size: [1, 2], colors: [FIRE1, FIRE2, FIRE3, FIRE4], kind: 'ember', inten: 2 });
  c.vfx.light({ x: hp0.x, z: hp0.z, y: 1, col: EMBER, r: 2.6, i: E.lerp(2.4, 0, E.out), life: 1.8 });

  const cine: Cinematic = {
    dur: 9,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      epic.update(dt);
      once.at('mood', gone > 0 && t > gone + 0.5, () => { mood.release(1.1); epic.finale(); });
      // live foe positions (they still move in slow motion)
      for (const f of foes) { const p = c.pos(f.uid); if (p) { f.x = p.x; f.z = p.z; } }
      const live = foes.filter((f) => !f.done);
      if (live.length) zLine = lerp(zLine, live.reduce((s, f) => s + f.z, 0) / live.length, Math.min(1, dt * 2));
      once.at('title', t > (late ? 0.05 : 0.4), () => c.dir.title("DRAGON'S COVENANT", 'an ancient oath is answered', '#ff8a4a', 2.2));
      once.at('shadow', t > T_SHADOW, () => {
        c.sound('whoosh', 0.9, 0.4);
        c.sound('roar', 0.45, 0.55);
        c.dir.shake(2, 0.9);
        // gust: dust swept across the field
        for (let i = 0; i < 3; i++) c.vfx.burst({ x: 3.5, z: north * (1 + i), y: 0.2, n: 14, radius: 1.5, dir: Math.PI * 0.92 + north * 0.2, spread: 0.3, speed: [3, 6], up: [0.1, 0.6], life: [0.5, 1], size: [3, 6], colors: [[0.6, 0.45, 0.4], [0.4, 0.3, 0.3]], kind: 'smoke', additive: false, drag: 1, delay: i * 0.12 });
      });
      once.at('resume', t > T_RESUME, () => sim.set(SLOW));
      if (sim.speed > 0 && foes.length) {
        const nxt = foes.find((f) => !f.done);
        if (nxt) {
          tFirst = foes[0].done ? tFirst : t + sim.secTo(foes[0].tick);
          tLast = t + sim.secTo(foes[foes.length - 1].tick);
        }
      }
      once.at('dive', t > T_DIVE, () => { c.sound('whoosh', 1, 0.6); c.dir.speedLines(0.7, 0.6, -1, zLine); });
      once.at('roar', t > T_ROAR, () => {
        c.sound('roar', 1, 0.7);
        c.sound('quake', 0.6, 0.8);
        c.dir.shake(7, 0.8);
        c.dir.ca(1.6, 0.5);
        c.dir.shock(dragon.x, zLine, 10, 160, 0.6);
        c.vfx.burst({ x: dragon.x + 1.2, z: dragon.z, y: dragon.y + 0.6, n: 40, speed: [1, 3.5], up: [-1, 2], life: [0.5, 1], size: [1, 2], colors: [FIRE1, FIRE2, FIRE3], kind: 'ember', inten: 2 });
      });
      once.at('breathSnd', t > tFirst - 0.45, () => { c.sound('beam', 0.8, 0.35); c.sound('boom', 0.6, 0.5); });
      // eruptions on each foe's actual damage tick
      for (const f of foes) {
        if (!f.done && sim.ticks >= f.tick) {
          f.done = true;
          erupt(c, f.x, f.z);
          epic.impact(f.x, f.z, f === foes[foes.length - 1] ? 1 : 0.35, { col: FIRE2, col2: FIRE4, debris: f === foes[foes.length - 1] });
        }
      }
      once.at('allDone', foes.length > 0 && foes.every((f) => f.done), () => { gone = t; sim.set(1); });
      if (!foes.length) once.at('noFoes', t > T_ROAR + 0.8, () => { gone = t; sim.set(1); });
      once.at('depart', gone > 0 && t > gone + 0.25, () => c.sound('roar', 0.6, 0.9));
      once.at('lbOut', gone > 0 && t > gone + 0.9, () => c.dir.letterbox(false));
      if (gone > 0 && cine.dur > gone + 1.6) cine.dur = gone + 1.6;

      // ---------------------------------------------------------- dragon choreography
      const fps = (n: number, f: number) => Math.floor(t * f) % n;
      const bStart = tFirst - 0.55, bEnd = gone > 0 ? gone + 0.05 : tLast + 0.2;
      fireOn = gone > 0 ? Math.max(0, 1 - (t - gone) * 6) : seg(t, tFirst - 0.35, tFirst - 0.2);
      if (t < T_DIVE) dragon = { x: -9, y: 10, z: zLine - 0.6, key: 'dive0', vis: 0 };
      else if (t < T_ROAR) {
        // dive out of the clouds, top-left -> above the left flank
        const k = E.out(seg(t, T_DIVE, T_ROAR));
        dragon = { x: lerp(-7.5, -0.6, k), y: lerp(10.5, 4.4, k), z: zLine - 0.6, key: 'dive' + fps(2, 6), vis: 1 };
      } else if (t < bStart) {
        // rear and roar, then swoop down toward the start of the strafe
        const k = sstep(seg(t, T_ROAR + 0.75, bStart));
        const x0 = (foes[0]?.x ?? -2) - 2.2;
        dragon = { x: lerp(-0.6, x0, k), y: lerp(4.4, 3.5, k), z: zLine - 0.6, key: t < T_ROAR + 0.75 ? 'roar' + fps(4, 8) : 'fly' + fps(8, 12), vis: 1 };
      } else if (t < bEnd) {
        // strafe: the fire point sweeps through each foe's x at its damage time
        fireX = sweepX(foes, t, tFirst, tLast, sim);
        const m = A ? mouthOf(A, 'breath0') : [100, 20];
        dragon = { x: fireX - (m[0] + 10) / PPU, y: 3.5, z: zLine - 0.6, key: 'breath' + fps(6, 12), vis: 1 };
      } else {
        // climb away to the top-right
        const k = seg(t, bEnd, bEnd + 1.3);
        dragon = { x: lerp(dragon.x, 9, k * k * 0.25 + k * 0.05), y: lerp(dragon.y, 11, k * k * 0.3), z: zLine - 0.6, key: 'fly' + fps(8, 13), vis: 1 };
      }
      // burning trail along the strafe
      if (fireOn > 0.5 && gone < 0) {
        trailAcc += dt;
        while (trailAcc > 0.09) {
          trailAcc -= 0.09;
          const gx = fireX + (Math.random() - 0.5) * 0.4, gz = zLine + (Math.random() - 0.5) * 0.9;
          c.vfx.shape({ kind: Kind.Flame, layer: 'add', x: gx, z: gz, y: 0.35, w: 14 + Math.random() * 8, h: 20 + Math.random() * 12, col: FIRE3, col2: FIRE4, inten: 0.95, alpha: E.fadeInOut(0.1, 0.5), life: 2.4 + Math.random(), e3: Math.random() * 9 });
          c.vfx.shape({ kind: Kind.Disc, layer: 'ground', flat: true, x: gx, z: gz, y: 0.01, w: 26, p1: 2, col: [0.08, 0.04, 0.04], col2: FIRE4, alpha: E.fadeOut(0.7), life: 4.5, inten: 0 });
        }
      }
      // ---------------------------------------------------------- camera
      const up = sstep(seg(t, T_SHADOW, T_DIVE + 0.3));
      if (c.battle.winner !== null && panBack < 0) panBack = t;
      const home = panBack > 0 ? sstep(seg(t, panBack, panBack + 0.35)) : gone > 0 ? sstep(seg(t, gone + 0.2, gone + 1.1)) : 0;
      const tiltZ = north < 0 ? lerp(-2.6, -2.0, sstep(seg(t, T_ROAR + 0.6, bStart))) : 1.2;
      // track the strafe sideways so the beast stays in frame
      const follow = gone > 0 ? 1 - home : sstep(seg(t, bStart - 0.3, bStart + 0.2));
      cam.pan(clamp((fireX - 1.6) * 0.55, -1.4, 1.4) * follow * (1 - home), tiltZ * up * (1 - home));
      const focusX = t < bStart ? dragon.x : fireX;
      cam.zoom(1 + (0.1 * sstep(seg(t, T_ROAR - 0.1, T_ROAR + 0.2)) - 0.04 * sstep(seg(t, T_ROAR + 0.7, bStart)) + 0.04 * fireOn) * (1 - home), focusX, zLine);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      if (!A) return;
      // the passing shadow (before the dragon is seen)
      const ks = seg(t, T_SHADOW, T_SHADOW + 0.95);
      if (ks > 0 && ks < 1) {
        const f = A.frames['fly' + (Math.floor(t * 10) % 8)];
        if (f) {
          const sx = lerp(c.cam.iw + 220, -260, ks), sy = c.cam.sy(north * 0.8, 0) + lerp(60, -120, ks);
          out.fx.push({ tex: A.color, i: { x: Math.round(sx + f[4] * 1.6), y: Math.round(sy + f[5] * 0.8), w: Math.round(f[2] * 1.6), h: Math.round(f[3] * 0.8), u: f[0], v: f[1], uw: f[2], vh: f[3], flip: true, col: [1, 1, 1, 0.8], col2: [0.05, 0.02, 0.06, 1], depth: 0.965 } });
        }
      }
      if (dragon.vis <= 0) return;
      const sx = c.cam.sx(dragon.x), sy = c.cam.sy(dragon.z, dragon.y);
      // ground shadow under the dragon
      const f = A.frames[dragon.key];
      if (f) {
        const gy = c.cam.sy(dragon.z, 0);
        const a = clamp(0.55 - dragon.y * 0.035, 0.2, 0.5);
        out.fx.push({ tex: A.color, i: { x: Math.round(sx + f[4]), y: Math.round(gy + f[5] * 0.45), w: f[2], h: Math.round(f[3] * 0.45), u: f[0], v: f[1], uw: f[2], vh: f[3], col: [1, 1, 1, a], col2: [0.06, 0.02, 0.05, 1], depth: 0.965 } });
      }
      sprite(out, A, dragon.key, Math.round(sx), Math.round(sy), { layer: 'geo', depth: 0.021, emis: 0.3 });
      // eye/maw glow + fire light on the beast
      const m = mouthOf(A, dragon.key);
      const mx = sx + m[0], my = sy + m[1];
      const roaring = dragon.key.startsWith('roar') || dragon.key.startsWith('breath');
      if (roaring) shapeAt(out.add, Kind.Glow, mx, my, 34, 30, ca(FIRE2, 0.9), ca(FIRE4, 1), { p1: 1.6, inten: 1.2, depth: 0.02 });
      light(c, out, dragon.x + m[0] / PPU, dragon.z + 0.8, dragon.y, EMBER, 3.5, roaring ? 1.0 : 0.45);
      // ---------------------------------------------------------- the river of fire
      if (fireOn > 0.02 && dragon.key.startsWith('breath')) breath(c, out, t, mx, my, fireX, zLine, fireOn);
    },
    end(c) {
      cam.release();
      c.dir.letterbox(false);
    },
  };
  return cine;
}

/** x of the fire point: passes each foe's x at its damage time */
function sweepX(foes: Foe[], t: number, tFirst: number, tLast: number, sim: SimSync): number {
  if (!foes.length) return 0;
  // times: done foes keep their real time; pending ones predicted from the sim
  for (const f of foes) if (f.done && f.at === undefined) f.at = t;
  const pts = foes.map((f) => ({ x: f.x, t: f.done ? f.at! : t + sim.secTo(f.tick) }));
  const lead = 0.35;
  const first = { x: foes[0].x - 1.4, t: tFirst - lead };
  const last = { x: foes[foes.length - 1].x + 1.6, t: Math.max(tLast, pts[pts.length - 1].t) + lead };
  const P = [first, ...pts, last];
  for (let i = 0; i < P.length - 1; i++) {
    if (t <= P[i + 1].t) return lerp(P[i].x, P[i + 1].x, clamp((t - P[i].t) / Math.max(0.01, P[i + 1].t - P[i].t)));
  }
  return last.x;
}

function breath(c: FxCtx, out: FxOut, t: number, mx: number, my: number, gxW: number, gzW: number, k: number) {
  const gx = c.cam.sx(gxW) + 4, gy = c.cam.sy(gzW, 0.2);
  const N = 11;
  for (let i = 0; i <= N; i++) {
    const u = i / N;
    const x = lerp(mx, gx, u) + Math.sin(t * 30 + i * 1.7) * 2 * u;
    const y = lerp(my, gy, u) - Math.sin(u * Math.PI) * 6;
    const s = lerp(8, 30, u) * (0.85 + 0.25 * Math.sin(t * 40 + i));
    const col = u < 0.25 ? FIRE1 : u < 0.6 ? FIRE2 : FIRE3;
    shapeAt(out.add, Kind.Flame, x, y, s, s * 1.15, ca(col, k), ca(u < 0.4 ? FIRE3 : FIRE4, 1), { e3: i * 3.7 + Math.floor(t * 12), inten: 0.95, depth: 0.022 });
  }
  const ang = Math.atan2(gy - my, gx - mx), len = Math.hypot(gx - mx, gy - my);
  shapeAt(out.add, Kind.Beam, (mx + gx) / 2, (my + gy) / 2, len, 9 * k, ca(FIRE2, k), ca(FIRE3, 1), { rot: ang, p2: 0.8, inten: 1.0, depth: 0.022 });
  // splash at the ground
  shapeAt(out.add, Kind.Flame, gx, gy - 12, 44, 52, ca(FIRE3, k), ca(FIRE4, 1), { e3: Math.floor(t * 10), inten: 0.95, depth: c.cam.depth(gzW, 60) });
  shapeAt(out.add, Kind.Glow, gx, gy, 80, 40, ca(FIRE3, 0.35 * k), ca(FIRE4, 1), { p1: 2.4, inten: 0.45, depth: c.cam.depth(gzW, 60) });
  light(c, out, gxW, gzW, 0.6, EMBER, 3.6, 1.1 * k);
  if (Math.random() < 0.8) {
    c.vfx.burst({ x: gxW, z: gzW, y: 0.2, n: 4, speed: [1, 3.5], up: [1.5, 4], life: [0.4, 0.9], size: [1, 2], colors: [FIRE1, FIRE2, FIRE3, FIRE4], kind: 'ember', gravity: 2, inten: 2 });
    c.vfx.burst({ x: gxW, z: gzW, y: 0.4, n: 1, speed: [0.2, 0.8], up: [0.8, 1.6], life: [0.8, 1.4], size: [5, 8], colors: [ASH, [0.12, 0.08, 0.1]], kind: 'smoke', additive: false, drag: 1 });
  }
}

/** a foe caught in the fire, on its damage tick */
function erupt(c: FxCtx, x: number, z: number) {
  c.dir.shake(4, 0.25);
  c.sound('boom', 0.55, 1.1 + Math.random() * 0.2);
  c.vfx.shape({ kind: Kind.Flame, layer: 'add', x, z: z + 0.05, y: 0.9, w: E.lerp(20, 44, E.out), h: E.lerp(30, 70, E.out), col: FIRE2, col2: FIRE4, inten: 1.1, alpha: E.fadeOut(0.4), life: 0.6, e3: x * 7 });
  c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x, z, y: 0.03, w: E.lerp(10, 70, E.out), p1: 0.22, p2: E.lerp(0, 1, E.in), col: FIRE2, col2: FIRE4, inten: 1.6, life: 0.45 });
  c.vfx.burst({ x, z, y: 0.6, n: 22, speed: [1.5, 4], up: [1, 4], life: [0.4, 0.9], size: [1, 2], colors: [FIRE1, FIRE2, FIRE3], kind: 'spark', gravity: 6, inten: 2.2 });
  c.vfx.light({ x, z, y: 1, col: FIRE2, r: 2.4, i: E.lerp(1.2, 0, E.out), life: 0.5 });
}

/** embers raining from the scorched sky after the dragon leaves (spawned by the end) */
function emberRain(c: FxCtx) {
  let acc = 0;
  c.vfx.run({
    life: 2.6,
    update(dt, k) {
      acc += dt;
      while (acc > 0.05) {
        acc -= 0.05;
        if (k > 0.8 && Math.random() < 0.5) continue;
        c.vfx.burst({ x: (Math.random() - 0.5) * 8, z: (Math.random() - 0.5) * 6, y: 6, n: 1, speed: [0.2, 0.6], up: [-2.2, -1.2], life: [1.6, 2.4], size: [1, 2], colors: [FIRE1, FIRE2, FIRE3, FIRE4], kind: 'ember', inten: 2 });
      }
    },
  });
}

const fxDef: LegendaryFx = {
  start(c, e) {
    const cin = start(c, e);
    const end0 = cin.end;
    cin.end = (c2) => { end0?.(c2); };
    const upd = cin.update;
    let rained = false;
    cin.update = (c2, t, dt) => {
      upd(c2, t, dt);
      if (!rained && t > cin.dur - 1.5) { rained = true; emberRain(c2); }
    };
    return cin;
  },
  assets: assetsOf('dragon'),
};
export default fxDef;
