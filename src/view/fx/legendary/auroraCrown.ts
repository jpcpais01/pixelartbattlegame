/**
 * CROWN OF THE AURORA — the north sky comes down to the board.
 *
 * Shot list (real seconds; the sim is paused until RESUME):
 *  0.00  letterbox; the world cools and darkens; curtains of aurora unroll
 *        across the sky (green to teal to violet, slowly rippling).
 *  0.35  title card; an ice crown forms over the caster's head.
 *  0.60  a frost sigil opens under every enemy (the warning).
 *  1.30  RESUME. +36t ice spires burst out of the ground under every enemy
 *        (frozen), allies are wrapped in a pale aurora shell.
 *  +84t  the spires crack; +90t they shatter: shards, flash, cold wind.
 *  …     the aurora fades, the crown melts into light.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E, type C3 } from '../../vfx';
import { CamRig, SimSync, Once, Mood, seg, sstep, hx, light, atlas, sprite, assetsOf, foesOf } from './_cineA';
import { Kind, h1, ring } from '../heroes/_kitB';
import { Epic, foeCentre } from './_epic';

const AUR: C3[] = [hx('#4affa8'), hx('#3ae0d8'), hx('#6a9aff'), hx('#b46bff')];
const ICE = hx('#c8f4ff');
const ICE2 = hx('#3a86c8');
const WHITE: C3 = [1, 1, 1];
const RISE = 36, CRACK = 84, SHATTER = 90;

function start(c: FxCtx, e: LegEv): Cinematic {
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const late = sim.ticks > 0;
  const T_RESUME = late ? 0.3 : 1.3;
  const tm = c.team(e.u);
  // the spires stand where each enemy is when they rise (the frozen do not move)
  const spires = new Map<number, { x: number; z: number; v: number }>();
  let end = -1;
  const mood = new Mood(c, { darken: 0.48, desat: 0.25, tint: [0.84, 0.95, 1.12], sky: [hx('#06101e'), hx('#10263a'), hx('#2a4a5a'), 0.8] }, 0.6);
  const fc = foeCentre(c, e.u, e.x, e.z);
  const epic = new Epic(c, e, { col: ICE, col2: ICE2, x: fc.x, z: fc.z, r: 3, rays: 4, storm: { kind: 'glow', colors: [WHITE, ICE, ICE2], rise: -0.6, rate: 36, size: [1, 1] } });
  c.dir.letterbox(true);
  sim.set(0);
  c.sound('legendary', 0.7, 1.25);
  c.sound('ice', 0.5, 0.6);
  c.sound('holy', 0.35, 1.3);

  const cine: Cinematic = {
    dur: 10,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      epic.update(dt);
      once.at('title', t > (late ? 0.1 : 0.35), () => c.dir.title('CROWN OF THE AURORA', 'the north sky kneels', '#9af6ff', 2.3));
      once.at('sigils', t > (late ? 0.1 : 0.6), () => {
        c.sound('ice', 0.4, 1.2);
        for (const f of foesOf(c, e.u)) c.vfx.shape({ kind: Kind.Runes, layer: 'ground', flat: true, follow: f.uid, x: 0, z: 0, y: 0.02, w: E.lerp(10, 44, E.outBack), p1: 1.5, p2: 3, col: ICE, col2: ICE2, inten: 1.4, alpha: E.fadeInOut(0.1, 0.85), life: 1.5 + T_RESUME });
      });
      once.at('resume', t > T_RESUME, () => sim.set(1));
      once.at('rise', sim.ticks >= RISE, () => {
        c.sound('ice', 1, 0.7);
        c.sound('quake', 0.6, 1.2);
        c.dir.shake(4, 0.3);
        c.dir.flash(ICE, 0.25, 0.15);
        epic.impact(fc.x, fc.z, 0.5, { debris: false });
        for (const f of foesOf(c, e.u)) {
          spires.set(f.uid, { x: f.x, z: f.z, v: f.uid % 3 });
          c.vfx.burst({ x: f.x, z: f.z, y: 0.2, n: 14, speed: [1, 3], up: [1, 3.5], life: [0.4, 0.8], size: [1, 3], colors: [WHITE, ICE, ICE2], kind: 'shard', gravity: 9 });
          ring(c, f.x, f.z, ICE, ICE2, 70, 0.4, { thick: 0.2 });
        }
        for (const a of c.battle.units) if (a.alive && a.team === tm) c.vfx.shape({ kind: Kind.Orb, follow: a.uid, x: 0, z: 0.03, y: 0.85, w: E.lerp(30, 54, E.outBack), col: AUR[1], col2: AUR[2], alpha: E.fadeInOut(0.1, 0.7), life: 1.2, inten: 0.35 });
      });
      once.at('crack', sim.ticks >= CRACK, () => c.sound('ice', 0.6, 1.5));
      once.at('shatter', sim.ticks >= SHATTER, () => {
        c.sound('ice', 1, 1.1);
        c.sound('boom', 0.6, 1.4);
        c.sound('crit', 0.4, 1.4);
        c.dir.shake(5, 0.3);
        c.dir.hitstop(0.08);
        c.dir.flash(WHITE, 0.3, 0.12);
        epic.impact(fc.x, fc.z, 1, { col: WHITE, col2: ICE });
        for (const s of spires.values()) {
          c.vfx.burst({ x: s.x, z: s.z, y: 0.9, n: 26, speed: [1.5, 4.5], up: [0.5, 3.5], life: [0.4, 0.9], size: [2, 4], colors: [WHITE, ICE, ICE2], kind: 'shard', gravity: 9, drag: 1.2 });
          c.vfx.shape({ kind: Kind.Sparkle, x: s.x, z: s.z + 0.05, y: 1, w: E.lerp(20, 60, E.outBack), rot: 0.4, col: WHITE, col2: ICE, alpha: E.fadeOut(0.3), life: 0.35, inten: 1.6 });
          ring(c, s.x, s.z, ICE, ICE2, 110, 0.45, { thick: 0.14 });
        }
        spires.clear();
      });
      once.at('end', sim.ticks >= SHATTER + 24 || (c.battle.winner !== null && t > T_RESUME + 1.2), () => { end = t; mood.release(1.4); epic.finale(); });
      once.at('lb', end > 0 && t > end + 0.5, () => c.dir.letterbox(false));
      if (end > 0 && t > end + 1.4) cine.dur = Math.min(cine.dur, t + 0.05);
      // camera: look up into the aurora, come back down as the spires rise
      const up = sstep(seg(t, 0.1, 0.9)) * (1 - sstep(seg(sim.ticks, RISE - 12, RISE)));
      cam.pan(0, -1.4 * up);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const fade = end > 0 ? 1 - seg(t, end, end + 1.2) : 1;
      const k = sstep(seg(t, 0, 0.8)) * fade;
      // aurora curtains across the sky: tall soft columns whose height and hue ripple
      if (k > 0.01) {
        const W = c.cam.iw, top = c.cam.ih * 0.3;
        for (let i = 0; i < 26; i++) {
          const u = i / 25;
          const x = u * W;
          const wave = Math.sin(u * 7 + t * 0.9) * 0.5 + Math.sin(u * 13 - t * 1.4) * 0.3;
          const h = (150 + wave * 60) * k;
          const col = AUR[Math.floor(Math.abs(u * 2.2 + Math.sin(t * 0.3 + i) * 0.4 + h1(i) * 0.5)) % 3];
          const y = top - wave * 26;
          out.add.push({ keep: true, i: { x: Math.round(x - 24), y: Math.round(y - h / 2), w: 48, h: Math.round(h), kind: Kind.Glow, col: [col[0], col[1], col[2], 0.2 * k], col2: [AUR[1][0] * 0.5, AUR[1][1] * 0.5, AUR[1][2] * 0.6, 1], rot: 0, p1: 0, p2: 0, p3: 0, e0: 0, e3: 0, depth: 0.015, inten: 0.8 } });
          // the bright lower hem
          out.add.push({ keep: true, i: { x: Math.round(x - 12), y: Math.round(y + h * 0.35), w: 24, h: 8, kind: Kind.Glow, col: [AUR[0][0], AUR[0][1], AUR[0][2], 0.5 * k], col2: [AUR[1][0], AUR[1][1], AUR[1][2], 1], rot: 0, p1: 0, p2: 0, p3: 0, e0: 0, e3: 0, depth: 0.015, inten: 1.1 } });
        }
      }
      const A = atlas(c, 'aurora');
      if (!A) return;
      // the crown over the caster
      const p = c.pos(e.u);
      if (p && t > (late ? 0 : 0.35)) {
        const ck = sstep(seg(t, late ? 0 : 0.35, late ? 0.3 : 0.9)) * fade;
        if (ck > 0.05) {
          const y = p.y + 2.2 + 0.08 * Math.sin(t * 2) + (1 - ck) * 0.6;
          sprite(out, A, 'crown', Math.round(c.cam.sx(p.x)), Math.round(c.cam.sy(p.z, y)), { layer: 'fx', depth: c.cam.depth(p.z, 70), inten: 1 });
          light(c, out, p.x, p.z, y, AUR[1], 2.5, 1 * ck);
        }
      }
      // spires: rise out of the ground (cropped from the bottom), then crack
      const sk = sim.est;
      for (const s of spires.values()) {
        const rk = 1 - Math.pow(1 - seg(sk, RISE, RISE + 4), 2);
        const key = 'spire' + s.v + (sk >= CRACK ? 'x' : '');
        const f = A.frames[key];
        if (!f) continue;
        const h = f[3];
        const crop = Math.round(h * (1 - rk));
        sprite(out, A, key, Math.round(c.cam.sx(s.x)), Math.round(c.cam.sy(s.z, 0)) + crop, { layer: 'geo', depth: c.cam.depth(s.z + 0.15), emis: 0.45, cropBottom: crop });
        light(c, out, s.x, s.z, 1, ICE, 1.8, 0.6 * rk);
      }
    },
  };
  return cine;
}

const fx: LegendaryFx = { start, assets: assetsOf('aurora') };
export default fx;

