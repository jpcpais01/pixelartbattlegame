/**
 * HAMMER OF THE FIRST FORGE — weight, heat, the ring of struck metal.
 *
 * Shot list (real seconds; the sim is paused until RESUME):
 *  0.00  letterbox; the light turns to forge-orange; a ring of fire opens in the
 *        clouds above the enemy group and embers drift down.
 *  0.35  title card.
 *  0.45  the god's maul drops out of the ring and hangs, raised, over the
 *        target; its rune heats from orange to white while the camera leans in.
 *  1.30  RESUME. The swing (sim +30..+38): five painted angles, a smear of heat.
 *  +38t  IMPACT: flash, hitstop, shock, a molten crater that splits the floor,
 *        stone and sparks thrown up, nearby allies tempered in gold.
 *  +58t  the crater keeps burning (four pulses of molten light), the hammer
 *        lifts back into the sky, the light returns.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E } from '../../vfx';
import { CamRig, SimSync, Once, Mood, seg, sstep, lerp, hx, light, atlas, sprite, assetsOf, foesOf } from './_cineA';
import { Kind, put, ring, puff } from '../heroes/_kitB';
import { Epic } from './_epic';

const EMBER = hx('#ffb050');
const EMBER2 = hx('#c8300c');
const HOT = hx('#fff0b0');
const GOLD = hx('#ffd36a');
const GOLD2 = hx('#b06a10');
const IMPACT = 38;
/** swing angles baked in tools/pix2/props/forge.ts (raised -> impact) */
const ANG = [250, 228, 208, 188, 168];
/** strike face offset from the pivot at the impact angle (px), measured on the baked frame */
const FACE = { x: -182, y: 90 };

function start(c: FxCtx, e: LegEv): Cinematic {
  const X = e.x, Z = e.z;
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const late = sim.ticks > 0;
  const T_DROP = late ? 0.05 : 0.45, T_RESUME = late ? 0.3 : 1.3;
  const mood = new Mood(c, { darken: 0.35, desat: 0.15, tint: [1.12, 0.96, 0.86], sky: [hx('#3a1a12'), hx('#a8481e'), hx('#ffb070'), 0.45] }, 0.6);
  let lift = -1, end = -1;
  const epic = new Epic(c, e, { col: EMBER, col2: EMBER2, x: X, z: Z, r: 2.6, rays: 3, storm: { kind: 'ember', colors: [HOT, EMBER, EMBER2], rise: -1, rate: 34 } });
  c.dir.letterbox(true);
  sim.set(0);
  c.sound('legendary', 0.75, 0.8);
  c.sound('fire', 0.5, 0.6);
  // the ring of fire in the clouds
  c.vfx.shape({ kind: Kind.Ring, x: X, z: Z, y: 7.5, w: E.lerp(40, 190, E.out), h: E.lerp(14, 60, E.out), p1: 1.6, col: EMBER, col2: EMBER2, alpha: E.fadeInOut(0.1, 0.8), life: 2.2, inten: 1.4 });
  c.vfx.shape({ kind: Kind.Glow, x: X, z: Z, y: 7.5, w: E.lerp(60, 240, E.out), h: E.lerp(20, 80, E.out), col: HOT, col2: EMBER2, alpha: E.fadeInOut(0.15, 0.6), life: 2, inten: 0.6 });

  const cine: Cinematic = {
    dur: 9,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      epic.update(dt);
      once.at('title', t > (late ? 0.1 : 0.35), () => c.dir.title('HAMMER OF THE FIRST FORGE', 'the anvil of the world rings', '#ffb050', 2.3));
      once.at('drop', t > T_DROP, () => { c.sound('whoosh', 0.7, 0.5); c.dir.shake(1, 0.3); });
      once.at('resume', t > T_RESUME, () => sim.set(1));
      // embers drifting down from the fire ring while it hangs
      if (t < T_RESUME + 1 && Math.random() < 0.8) c.vfx.burst({ x: X + (Math.random() - 0.5) * 3, z: Z + (Math.random() - 0.5) * 1.2, y: 6, n: 1, speed: [0, 0.3], up: [-1.6, -0.8], life: [1.2, 1.8], size: [1, 2], colors: [HOT, EMBER, EMBER2], kind: 'ember', gravity: 0.3, inten: 1.6 });
      once.at('swing', sim.ticks >= IMPACT - 9, () => { c.sound('whoosh', 0.9, 0.6); c.dir.speedLines(0.6, 0.35, X, Z); });
      once.at('impact', sim.ticks >= IMPACT, () => { impact(c, X, Z, e.u); epic.impact(X, Z, 1, { crack: false }); });
      for (let i = 0; i < 4; i++) once.at('molten' + i, sim.ticks >= 58 + i * 20, () => { molten(c, X, Z, i); epic.impact(X, Z, 0.25 + i * 0.05, { crack: false, debris: false }); });
      once.at('lift', sim.ticks >= IMPACT + 22, () => { lift = t; c.sound('whoosh', 0.5, 0.8); });
      once.at('end', sim.ticks >= 130 || (c.battle.winner !== null && t > T_RESUME + 1), () => { end = t; mood.release(1.2); epic.finale(); });
      once.at('lb', end > 0 && t > end + 0.5, () => c.dir.letterbox(false));
      if (end > 0 && t > end + 1.2) cine.dur = Math.min(cine.dur, t + 0.05);
      // camera: lean in toward the raised hammer, punch at the impact, settle back
      const lean = sstep(seg(t, 0.2, 1)) * (1 - sstep(seg(sim.ticks, IMPACT + 4, IMPACT + 30)));
      cam.zoom(1 + 0.12 * lean, lerp(0, X, 0.7), lerp(0, Z, 0.7));
      cam.pan(0, -0.9 * sstep(seg(t, T_DROP, T_RESUME)) * (1 - sstep(seg(sim.ticks, IMPACT - 8, IMPACT))));
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const A = atlas(c, 'forge');
      if (!A) return;
      const gx = c.cam.sx(X), gy = c.cam.sy(Z, 0);
      // swing from the side with more room on screen (mirrored when the target is right of centre)
      const fl = gx > c.cam.iw / 2 ? -1 : 1;
      // impact pivot: the striking face lands on the target at the impact angle
      const ipx = gx - FACE.x * fl, ipy = gy - FACE.y;
      // hang pivot: the raised hammer stands over the target, its head ~150 px up
      const hpx = gx + 67 * fl, hpy = gy + 34;
      // drop in from above, hang raised (a slow heave upward as it winds up)
      const drop = 1 - sstep(seg(t, T_DROP, T_DROP + 0.45));
      const heave = sstep(seg(t, T_DROP + 0.45, T_RESUME + 0.8)) * 10;
      // the swing: frames by sim ticks; afterwards hold the impact frame, then lift away
      const sk = sim.est;
      const sw = seg(sk, IMPACT - 8, IMPACT);
      let f = sk >= IMPACT ? 4 : Math.min(4, Math.floor(sw * 5));
      let px = lerp(hpx, ipx, sstep(sw)), py = lerp(hpy, ipy, sstep(sw)) - drop * 420 - heave * (1 - sw);
      let hot = sk >= IMPACT && sk < IMPACT + 18;
      if (lift > 0) {
        const k = seg(t, lift, lift + 0.6);
        f = Math.max(0, 4 - Math.floor(k * 5));
        hot = false;
        px = lerp(ipx, hpx, sstep(k));
        py = lerp(ipy, hpy, sstep(k)) - sstep(seg(t, lift + 0.35, lift + 1)) * 520;
      }
      if (t < T_DROP || py < -400) return;
      sprite(out, A, f === 4 && hot ? 'swing4hot' : 'swing' + f, Math.round(px), Math.round(py), { layer: 'geo', depth: c.cam.depth(Z + 0.6), emis: 0.35, flip: fl < 0 });
      // the rune's heat: a glow on the head that builds while it hangs, and the grip of the unseen god at the pivot
      const heat = sstep(seg(t, T_DROP + 0.3, T_RESUME + 0.9)) * (lift > 0 ? 0 : 1);
      const a = (ANG[f] * Math.PI) / 180;
      const hx2 = px + Math.cos(a) * 196 * fl, hy2 = py + Math.sin(a) * 196;
      out.add.push({ keep: true, i: { x: Math.round(hx2 - 40), y: Math.round(hy2 - 40), w: 70, h: 70, kind: Kind.Glow, col: [EMBER[0], EMBER[1], EMBER[2], 0.55 * heat], col2: [EMBER2[0], EMBER2[1], EMBER2[2], 1], depth: 0.02, inten: 0.5 + heat, rot: 0, p1: 0, p2: 0, p3: 0, e0: 0, e3: 0 } });
      out.add.push({ keep: true, i: { x: Math.round(px - 30), y: Math.round(py - 30), w: 60, h: 60, kind: Kind.Glow, col: [GOLD[0], GOLD[1], GOLD[2], 0.45], col2: [EMBER2[0], EMBER2[1], EMBER2[2], 1], depth: 0.02, inten: 0.6, rot: 0, p1: 0, p2: 0, p3: 0, e0: 0, e3: 0 } });
      light(c, out, X, Z, 1.5, EMBER, 4, 0.7 * heat + (hot ? 0.6 : 0));
      // the heat smear on the swing
      if (sk >= IMPACT - 8 && sk < IMPACT + 1) {
        for (let k = 0; k < f; k++) {
          const ak = (ANG[k] * Math.PI) / 180;
          const sx = px + Math.cos(ak) * 220 * fl, sy = py + Math.sin(ak) * 220;
          out.add.push({ keep: true, i: { x: Math.round(sx - 30), y: Math.round(sy - 30), w: 60, h: 60, kind: Kind.Glow, col: [EMBER[0], EMBER[1], EMBER[2], 0.35], col2: [EMBER2[0], EMBER2[1], EMBER2[2], 1], depth: 0.02, inten: 0.9, rot: 0, p1: 0, p2: 0, p3: 0, e0: 0, e3: 0 } });
        }
      }
      // the molten crater glows while it burns
      const mk = seg(sk, IMPACT, IMPACT + 4) * (1 - seg(sk, 120, 140));
      if (mk > 0) {
        put(out, 'add', Kind.Glow, X, Z, 0.05, 130 * mk, 60 * mk, EMBER2, EMBER2, { a: 0.16 + 0.06 * Math.sin(t * 7), inten: 0.45 });
        light(c, out, X, Z, 0.4, EMBER, 3.2, 0.8 * mk);
      }
    },
  };
  return cine;
}

function impact(c: FxCtx, X: number, Z: number, uid: number) {
  c.sound('boom', 1, 0.55);
  c.sound('quake', 1, 0.6);
  c.sound('clang', 0.8, 0.5);
  c.dir.hitstop(0.12);
  c.dir.shake(7, 0.5);
  c.dir.flash(EMBER, 0.28, 0.18);
  c.dir.shock(X, Z, 1.2, 1.4, 0.6);
  c.dir.ca(0.6, 0.3);
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: X, z: Z, y: 0.02, w: 220, p1: 12, p2: 1, col: HOT, col2: EMBER2, inten: E.lerp(2.4, 0.9), alpha: E.fadeOut(0.75), life: 4.8, e3: X * 5 + Z });
  ring(c, X, Z, HOT, EMBER, 260, 0.5, { thick: 0.22 });
  ring(c, X, Z, EMBER, EMBER2, 300, 0.7, { thick: 0.1, delay: 0.06 });
  c.vfx.shape({ kind: Kind.Glow, x: X, z: Z + 0.1, y: 0.5, w: E.lerp(60, 200, E.out), h: E.lerp(30, 110, E.out), col: EMBER, col2: EMBER2, alpha: E.fadeOut(0.1), life: 0.35, inten: 1.1 });
  c.vfx.burst({ x: X, z: Z, y: 0.2, n: 46, speed: [1.5, 5.5], up: [1.5, 5], life: [0.6, 1.2], size: [2, 5], colors: [[0.5, 0.42, 0.36], [0.32, 0.26, 0.22]], kind: 'shard', gravity: 12, additive: false, radius: 0.5 });
  c.vfx.burst({ x: X, z: Z, y: 0.3, n: 50, speed: [2, 7], up: [1, 6], life: [0.4, 1], size: [1, 2], colors: [HOT, EMBER, EMBER2], kind: 'spark', gravity: 8, inten: 1.4 });
  c.vfx.light({ x: X, z: Z, y: 1, col: EMBER, r: 5, i: E.lerp(2.6, 0), life: 0.7 });
  puff(c, X, Z, 22, [0.5, 0.42, 0.38], [5, 10], { speed: [1.5, 3.5], radius: 1 });
  // tempered allies: a gold ring and a clang of armour
  const tm = c.team(uid);
  for (const a of c.battle.units) {
    if (!a.alive || a.team !== tm) continue;
    c.vfx.shape({ kind: Kind.Ring, follow: a.uid, flat: true, x: 0, z: 0, y: 0.04, w: E.lerp(18, 44, E.out), p1: 1.2, col: GOLD, col2: GOLD2, alpha: E.fadeOut(0.4), life: 0.7, delay: 0.15, inten: 1.2 });
    c.vfx.burst({ follow: a.uid, x: 0, z: 0, y: 1, n: 6, speed: [0.3, 1], up: [0.5, 1.5], life: [0.3, 0.6], size: [1, 2], colors: [HOT, GOLD, GOLD2], kind: 'star', delay: 0.15 });
  }
  for (const f of foesOf(c, uid)) if (Math.hypot(f.x - X, f.z - Z) < 2.4) c.vfx.burst({ follow: f.uid, x: 0, z: 0, y: 0.6, n: 8, speed: [1, 2.5], up: [1, 3], life: [0.3, 0.6], size: [1, 2], colors: [HOT, EMBER], kind: 'spark', gravity: 6 });
}

function molten(c: FxCtx, X: number, Z: number, i: number) {
  // lava geysers burst through the cracks around the crater
  for (let j = 0; j < 3; j++) {
    const an = i * 2.1 + j * 2.09, r = 1.1 + 0.3 * Math.sin(i + j);
    const gx = X + Math.cos(an) * r, gz = Z + Math.sin(an) * r * 0.7;
    c.vfx.shape({ kind: Kind.Flame, x: gx, z: gz + 0.05, y: E.lerp(0.4, 1.1, E.out), w: E.lerp(10, 22, E.outBack), h: E.lerp(16, 64, E.out), col: HOT, col2: EMBER2, alpha: E.fadeOut(0.5), life: 0.8, delay: j * 0.12, inten: 1.5, e3: an });
    c.vfx.burst({ x: gx, z: gz, y: 0.3, n: 8, speed: [0.3, 1.2], up: [3, 6], gravity: 9, life: [0.5, 0.9], size: [1, 2], colors: [HOT, EMBER, EMBER2], kind: 'ember', inten: 1.8, delay: j * 0.12 });
  }
  c.sound('fire', 0.4, 0.8 + i * 0.05);
  c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: X, z: Z, y: 0.03, w: E.lerp(40, 190, E.out), p1: 0.18, p2: E.lerp(0, 1, E.in), col: EMBER, col2: EMBER2, life: 0.6, inten: 1.2 });
  c.vfx.burst({ x: X, z: Z, y: 0.1, n: 16, speed: [0.2, 1], up: [1.2, 2.6], life: [0.6, 1.1], size: [1, 2], colors: [HOT, EMBER, EMBER2], kind: 'ember', gravity: -0.4, radius: 1.4, inten: 1.8 });
}

const fx: LegendaryFx = { start, assets: assetsOf('forge') };
export default fx;
