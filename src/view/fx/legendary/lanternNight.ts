/**
 * NIGHT OF A HUNDRED LANTERNS — hush, warmth, a sky full of wishes.
 *
 * Shot list (real seconds; the sim is paused until RESUME):
 *  0.00  letterbox; dusk falls to deep night in half a second; fireflies of
 *        light gather in the caster's hands.
 *  0.30  the great lantern rises from the caster; title card.
 *  0.50  a hundred paper lanterns lift off around the caster's team, swaying
 *        as they climb, each with its own warm halo; the camera tilts up.
 *  1.40  RESUME. +34t the great lantern blooms: a warm wave of light washes
 *        over every ally (heal + haste).
 *  +34t  sixteen lanterns break formation one by one and dive into enemies,
 *        each bursting into a ring of paper fire (the hit lands 8 ticks later).
 *  …     the rest drift up out of frame; the night lifts.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E } from '../../vfx';
import { CamRig, SimSync, Once, Mood, EvWatch, seg, sstep, lerp, hx, light, atlas, sprite, assetsOf } from './_cineA';
import { Kind, put, h1, ring } from '../heroes/_kitB';
import { Epic, allyCentre } from './_epic';

const WARM = hx('#ffb060');
const WARM2 = hx('#c8401a');
const CREAM = hx('#fff0c0');
const COLS = ['red', 'gold', 'red', 'rose', 'gold'];
const N = 72;
const HEAL = 34;

interface Lantern { x: number; z: number; y0: number; t0: number; rise: number; sway: number; ph: number; col: string; dive?: { t: number; tx: number; tz: number; hit: boolean } }

function start(c: FxCtx, e: LegEv): Cinematic {
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const watch = new EvWatch(c);
  const late = sim.ticks > 0;
  const T_RISE = late ? 0.05 : 0.5, T_RESUME = late ? 0.3 : 1.4;
  const caster = c.pos(e.u) ?? { x: e.x, z: e.z, y: 0 };
  const tm = c.team(e.u);
  const allies = c.battle.units.filter((u) => u.alive && u.team === tm);
  // lanterns lift off around the allies and over our half of the board
  const L: Lantern[] = [];
  for (let i = 0; i < N; i++) {
    const a = allies[i % Math.max(1, allies.length)];
    const near = i < allies.length * 6;
    const bx = near && a ? a.x : (h1(i * 3.7) - 0.5) * 9;
    const bz = near && a ? a.z : (tm === 0 ? 1 : -1) * (0.6 + h1(i * 5.1) * 4);
    L.push({ x: bx + (h1(i * 1.3) - 0.5) * 1.6, z: bz + (h1(i * 2.9) - 0.5) * 1.2, y0: 0.4 + h1(i * 7.7) * 0.6, t0: T_RISE + h1(i * 4.3) * 0.9, rise: 0.9 + h1(i * 6.1) * 0.7, sway: 0.2 + h1(i * 8.3) * 0.25, ph: h1(i * 9.9) * 6.28, col: COLS[i % COLS.length] });
  }
  let end = -1, bloom = -1;
  const mood = new Mood(c, { darken: 0.62, desat: 0.2, tint: [1.08, 0.96, 0.9], sky: [hx('#070818'), hx('#1c1638'), hx('#3a2a58'), 0.85] }, 0.5);
  const ac = allyCentre(c, e.u, caster.x, caster.z);
  const epic = new Epic(c, e, { col: WARM, col2: WARM2, x: ac.x, z: ac.z, r: 3, rays: 2, storm: { kind: 'glow', colors: [CREAM, WARM, WARM2], rise: 0.8, rate: 18 } });
  c.dir.letterbox(true);
  sim.set(0);
  c.sound('legendary', 0.7, 1.15);
  c.sound('chime', 0.5, 0.8);

  const lanternY = (l: Lantern, t: number) => {
    // climb to a hovering band high over the board, then bob there
    const k = Math.min(1, Math.max(0, t - l.t0) / (0.9 + l.rise * 0.5));
    return lerp(l.y0, 4.6 + l.rise * 2.2, 1 - (1 - k) * (1 - k)) + 0.15 * Math.sin(t * 1.7 + l.ph);
  };
  const lanternX = (l: Lantern, t: number) => l.x + l.sway * Math.sin(t * 0.9 + l.ph) + Math.max(0, t - l.t0) * 0.12;

  const cine: Cinematic = {
    dur: 11,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      epic.update(dt);
      once.at('title', t > (late ? 0.1 : 0.3), () => c.dir.title('NIGHT OF A HUNDRED LANTERNS', 'every light a wish', '#ffc080', 2.4));
      once.at('rise', t > T_RISE, () => { c.sound('fire', 0.35, 1.3); c.sound('holy', 0.4, 0.9); });
      once.at('resume', t > T_RESUME, () => sim.set(1));
      once.at('bloom', sim.ticks >= HEAL, () => { bloom = t; heal(c, e.u); epic.impact(ac.x, ac.z, 0.6, { crack: false, debris: false, col: CREAM, col2: WARM }); });
      // dives: the sim names a lantern and a target 8 ticks before the hit
      watch.poll(c, (ev) => {
        if (ev.type !== 'fx' || ev.name !== 'lanternDive' || ev.u !== e.u) return;
        const tp = c.pos(ev.target);
        if (!tp) return;
        // the free lantern nearest above the target dives
        let best: Lantern | null = null, bd = 1e9;
        for (const l of L) {
          if (l.dive || t < l.t0 + 0.3) continue;
          const d = Math.abs(lanternX(l, t) - tp.x) + Math.abs(l.z - tp.z) * 0.6;
          if (d < bd) { bd = d; best = l; }
        }
        if (best) best.dive = { t, tx: tp.x, tz: tp.z, hit: false };
        c.sound('whoosh', 0.35, 1.5 + (ev.data.i ?? 0) * 0.02);
      });
      for (const l of L) if (l.dive && !l.dive.hit && t >= l.dive.t + DIVE) { burst(c, l.dive.tx, l.dive.tz); l.dive.hit = true; }
      once.at('end', sim.ticks >= HEAL + 110 || (c.battle.winner !== null && t > T_RESUME + 1.2), () => { end = t; mood.release(1.6); epic.finale(); });
      once.at('lb', end > 0 && t > end + 0.6, () => c.dir.letterbox(false));
      if (end > 0 && t > end + 1.6) cine.dur = Math.min(cine.dur, t + 0.05);
      // camera: tilt up with the rising lanterns, come back down for the dives
      const up = sstep(seg(t, T_RISE, T_RISE + 1)) * (1 - sstep(seg(sim.ticks, HEAL - 4, HEAL + 10)));
      cam.pan(0, -1.1 * up);
      cam.zoom(1 + 0.06 * up, caster.x * 0.5, caster.z * 0.5);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const A = atlas(c, 'lantern');
      // the great lantern: up from the caster to the sky over our half
      const gk = sstep(seg(t, late ? 0 : 0.3, T_RESUME + 0.4));
      const gy = lerp(1.2, 6.2, gk) + 0.1 * Math.sin(t * 1.3), gxw = caster.x * (1 - gk * 0.6), gz = caster.z;
      const flick = (k: number) => Math.floor(t * 9 + k * 7) % 4;
      const fade = end > 0 ? 1 - seg(t, end, end + 1.2) : 1;
      if (A && t > 0.25) {
        sprite(out, A, 'great' + flick(0), Math.round(c.cam.sx(gxw)), Math.round(c.cam.sy(gz, gy + (end > 0 ? (t - end) * 3 : 0))), { layer: 'fx', depth: c.cam.depth(gz, 60), inten: 1 });
        put(out, 'add', Kind.Glow, gxw, gz, gy + (end > 0 ? (t - end) * 3 : 0), 80, 90, WARM, WARM2, { a: 0.22 * fade + (bloom > 0 ? 0.4 * (1 - seg(t, bloom, bloom + 0.8)) : 0), inten: 0.6 });
        light(c, out, gxw, gz, gy, WARM, 5, 1.2 * fade);
      }
      // the hundred
      let lights = 0;
      for (let i = 0; i < L.length; i++) {
        const l = L[i];
        if (t < l.t0) continue;
        let x = lanternX(l, t), z = l.z, y = lanternY(l, t);
        if (end > 0) y += (t - end) * (2 + h1(i) * 2);
        if (l.dive) {
          const k = seg(t, l.dive.t, l.dive.t + DIVE);
          if (k >= 1) continue;
          const kk = k * k;
          x = lerp(x, l.dive.tx, kk); z = lerp(z, l.dive.tz, kk); y = lerp(y, 0.6, kk);
          put(out, 'add', Kind.Glow, x, z, y + 0.2, 24, 40, WARM, WARM2, { a: 0.6, inten: 1 });
        }
        if (y > 9) continue;
        if (A) sprite(out, A, l.col + flick(i), Math.round(c.cam.sx(x)), Math.round(c.cam.sy(z, y)), { layer: 'fx', depth: c.cam.depth(z, 50), inten: 1 });
        put(out, 'add', Kind.Glow, x, z, y, 22, 22, l.col === 'rose' ? hx('#ff8aa8') : WARM, WARM2, { a: 0.25, inten: 0.5, bias: 40 });
        if (lights < 10 && i % 9 === 0) { light(c, out, x, z, y, WARM, 2, 0.5); lights++; }
      }
    },
  };
  return cine;
}

const DIVE = 0.27;

function heal(c: FxCtx, uid: number) {
  c.sound('heal', 0.7, 0.9);
  c.sound('chime', 0.5, 1.1);
  const tm = c.team(uid);
  for (const a of c.battle.units) {
    if (!a.alive || a.team !== tm) continue;
    ring(c, a.x, a.z, CREAM, WARM, 60, 0.6);
    c.vfx.shape({ kind: Kind.Glow, follow: a.uid, x: 0, z: 0.02, y: 0.9, w: E.lerp(20, 50, E.out), col: CREAM, col2: WARM, alpha: E.fadeOut(0.3), life: 0.7, inten: 0.7 });
    c.vfx.burst({ follow: a.uid, x: 0, z: 0, y: 0.3, n: 10, speed: [0, 0.3], up: [1, 2.2], life: [0.6, 1], size: [1, 2], colors: [CREAM, WARM, WARM2], kind: 'ember', radius: 0.4, inten: 1.5 });
  }
}

function burst(c: FxCtx, x: number, z: number) {
  c.sound('fire', 0.5, 1.2);
  c.sound('boom', 0.35, 1.5);
  c.dir.shake(1.4, 0.12);
  ring(c, x, z, CREAM, WARM2, 70, 0.45, { thick: 0.2 });
  c.vfx.shape({ kind: Kind.Flame, x, z: z + 0.05, y: 0.6, w: 30, h: E.lerp(30, 60, E.out), col: WARM, col2: WARM2, alpha: E.fadeOut(0.3), life: 0.5, inten: 1 });
  c.vfx.burst({ x, z, y: 0.6, n: 14, speed: [1, 2.8], up: [1, 3], life: [0.4, 0.9], size: [2, 3], colors: [CREAM, WARM, WARM2], kind: 'petal', gravity: 3, additive: false });
  c.vfx.burst({ x, z, y: 0.6, n: 12, speed: [0.8, 2.4], up: [0.5, 2.5], life: [0.3, 0.6], size: [1, 2], colors: [CREAM, WARM], kind: 'ember', gravity: 2, inten: 1.8 });
  c.vfx.light({ x, z, y: 0.8, col: WARM, r: 2.5, i: E.lerp(1.6, 0), life: 0.4 });
}

const fx: LegendaryFx = { start, assets: assetsOf('lantern') };
export default fx;
