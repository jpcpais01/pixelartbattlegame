/**
 * THOUSAND BLADE TEMPEST — time-shattered blur of strikes.
 * Colour drains to a cold monochrome and the camera snaps onto the hero; a
 * single bright ting — the draw — and the frame itself cracks like glass as
 * time stops (a backward-turning clock-sigil, frozen motes). Twelve spectral
 * blades bloom in a ring around the hero. Time lurches back at a crawl: each
 * blade looses itself at a foe while a cyan afterimage of the hero blinks onto
 * it with a crossing X-cut, on the exact sim strike tick; every cut leaves a
 * hairline scar hanging in the air. After the twelfth, the hero "sheathes":
 * all the scars flare at once and shatter into falling glass as time resumes.
 *
 * Sim: legendary(u) -> untargetable 3.2 s; strikes at +30 + i*5 (i<12):
 * fx 'myriadStrike' {u, target, data.i} + damage.
 */
import type { LegendaryFx, FxCtx, LegEv, FxEv, Cinematic } from '../api';
import { E, type C3, type FxOut } from '../../vfx';
import { sheet, hasSheet, dirFor, dirCount, frameOf } from '../../../render/sprites';
import { Kind, CamRig, SimSync, Once, Mood, atlas, sprite, assetsOf, seg, sstep, lerp, clamp, hx, light, shapeAt, ca, foesOf, PPU, GROUND, HEIGHT, type Atlas } from './_cineA';

const ICE = hx('#c8f6ff');
const CYAN = hx('#4fd8ff');
const DEEP = hx('#2a4cc0');
const CRIM = hx('#ff3a5e');
const WHITE: C3 = [1, 1, 1];
const FIRST = 30, STEP = 5, N = 12;
const SLOW = 0.75;

// ------------------------------------------------------------------ shared state (strike fx <-> cinematic)
interface Cut { x: number; z: number; y: number; ang: number; len: number; t: number }
interface Storm { uid: number; cuts: Cut[]; time: number; shatter: number; last: { x: number; z: number; y: number } | null; done: boolean }
const storms = new Map<number, Storm>();

function stormOf(c: FxCtx, uid: number): Storm {
  let s = storms.get(uid);
  if (s && !s.done) return s;
  const st: Storm = { uid, cuts: [], time: 0, shatter: -1, last: null, done: false };
  storms.set(uid, st);
  s = st;
  // renders the hanging cuts until they shatter (lives in the vfx system: outlasts the cinematic)
  c.vfx.run({
    life: 14,
    update(dt) {
      st.time += dt;
      // no cinematic driving it (queued / skipped): shatter on its own after the last strike
      if (st.shatter < 0 && st.cuts.length >= N && st.time - st.cuts[st.cuts.length - 1].t > 0.9) st.shatter = st.time;
      if (st.shatter < 0 && st.cuts.length && st.time - st.cuts[st.cuts.length - 1].t > 2.5) st.shatter = st.time;
      if (st.shatter > 0 && st.time > st.shatter + 0.6) { st.done = true; this.life = 0; }
    },
    draw(out) {
      const flare = st.shatter > 0 ? 1 - seg(st.time, st.shatter + 0.12, st.shatter + 0.5) : 1;
      const hot = st.shatter > 0 ? 1 - seg(st.time, st.shatter, st.shatter + 0.15) : 0;
      for (const k of st.cuts) {
        const age = st.time - k.t;
        const grow = E.out(clamp(age / 0.08));
        const sx = c.cam.sx(k.x), sy = c.cam.sy(k.z, k.y);
        const L = k.len * grow;
        const a = flare * (age < 0.15 ? 1 : 0.42);
        if (a <= 0.02) continue;
        shapeAt(out.add, Kind.Beam, sx, sy, L, 2 + hot * 3, ca(hot > 0 ? WHITE : ICE, a), ca(hot > 0 ? CRIM : CYAN, 1), { rot: k.ang, p2: 0.2, inten: 0.7 + hot * 0.6, depth: c.cam.depth(k.z, 60) });
        shapeAt(out.fx, Kind.Square, sx, sy, L * 0.92, 1, ca(WHITE, a), ca(WHITE, 1), { rot: k.ang, inten: 0.9, depth: c.cam.depth(k.z, 61) });
      }
    },
  });
  return st;
}

/** shatter: every hanging cut bursts into falling glass */
function shatter(c: FxCtx, st: Storm) {
  if (st.shatter > 0) return;
  st.shatter = st.time;
  for (const k of st.cuts) {
    for (let j = -2; j <= 2; j++) {
      const d = (j / 2) * (k.len / PPU) * 0.45;
      c.vfx.burst({ x: k.x + Math.cos(k.ang) * d, z: k.z + (Math.sin(k.ang) * d) / GROUND * 0.0, y: k.y - (Math.sin(k.ang) * d) / HEIGHT, n: 3, speed: [0.3, 1.4], up: [0, 1.5], life: [0.5, 1.0], size: [1, 3], colors: [WHITE, ICE, CYAN, DEEP], kind: 'shard', gravity: 6, inten: 1.8 });
    }
  }
}

// ------------------------------------------------------------------ afterimages
function ghost(c: FxCtx, uid: number, x: number, z: number, fx: number, fz: number, life = 0.42, col: C3 = CYAN) {
  const h = c.hero(uid);
  if (!h || !hasSheet(h)) return;
  const sh = sheet(h);
  if (!sh.color) return;
  const tex = sh.color;
  const { d, flip } = dirFor(fx, fz, dirCount(sh.meta));
  const fr = frameOf(sh.meta, sh.meta.anims.attack ? 'attack' : 'idle', d, 0.62);
  c.vfx.run({
    life,
    draw(out, k) {
      const sx = Math.round(c.cam.sx(x)), sy = Math.round(c.cam.sy(z, 0));
      const ox = flip ? -(fr[2] + fr[4]) : fr[4];
      const a = 1 - k;
      out.add.push({ tex, keep: true, i: { x: sx + ox, y: sy + fr[5], w: fr[2], h: fr[3], u: fr[0], v: fr[1], uw: fr[2], vh: fr[3], flip, col: [col[0], col[1], col[2], a], col2: [ICE[0], ICE[1], ICE[2], 0.45], depth: c.cam.depth(z), inten: 0.95 } });
    },
  });
}

// ------------------------------------------------------------------ the strike (sim fx)
function strike(c: FxCtx, e: FxEv) {
  const st = stormOf(c, e.u);
  const i = e.data.i ?? 0;
  const tp = c.pos(e.target);
  if (!tp) return;
  const chest = c.point(e.target, 'chest') ?? { x: tp.x, z: tp.z, y: tp.y + 0.9 };
  // where the afterimage appears: beside the target, alternating sides
  const side = i % 2 ? 1 : -1;
  const gx = tp.x + side * 0.55, gz = tp.z + 0.08;
  ghost(c, e.u, gx, gz, -side, 0);
  // blink trail from the previous strike
  if (st.last) {
    const a = { x: c.cam.sx(st.last.x), y: c.cam.sy(st.last.z, st.last.y) }, b = { x: c.cam.sx(gx), y: c.cam.sy(gz, 0.8) };
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    c.vfx.shape({ kind: Kind.Beam, layer: 'add', x: (st.last.x + gx) / 2, z: (st.last.z + gz) / 2, y: (st.last.y + 0.8) / 2, w: len, h: E.lerp(6, 1, E.out), rot: ang, p2: 0.6, col: ICE, col2: DEEP, alpha: E.fadeOut(0.2), inten: 1.1, life: 0.28 });
  }
  st.last = { x: gx, z: gz, y: 0.8 };
  // crossing X-cut
  const base = (i * 1.3) % Math.PI;
  for (let j = 0; j < 2; j++) {
    c.vfx.shape({ kind: Kind.Slash, layer: 'add', x: chest.x, z: chest.z + 0.02, y: chest.y, w: 50, rot: base + j * 1.9, p1: E.lerp(0, 1, E.out), p2: 2.6, e0: 0.16, col: j ? ICE : WHITE, col2: j ? CRIM : CYAN, inten: 1.05, life: 0.18, delay: j * 0.05 });
  }
  // a hairline scar left hanging in the frozen air
  st.cuts.push({ x: chest.x, z: chest.z, y: chest.y, ang: base + 0.95 + (i % 3) * 0.2, len: 70 + (i % 4) * 22, t: st.time });
  c.vfx.burst({ x: chest.x, z: chest.z, y: chest.y, n: 8, speed: [2, 5], up: [-1.5, 2], life: [0.15, 0.3], size: [1, 2], colors: [WHITE, ICE, CYAN], kind: 'spark', drag: 3, inten: 1.4 });
  c.vfx.shape({ kind: Kind.Sparkle, layer: 'add', x: chest.x, z: chest.z + 0.03, y: chest.y, w: E.lerp(20, 4, E.out), col: WHITE, col2: CYAN, life: 0.12, inten: 1.2 });
  c.vfx.light({ x: chest.x, z: chest.z, y: chest.y, col: ICE, r: 1.6, i: E.lerp(0.55, 0, E.out), life: 0.18 });
  c.sound('slash', 0.75, 1 + i * 0.07);
  if (i % 3 === 2) c.sound('crit', 0.45, 1.2 + i * 0.04);
  c.dir.shake(2, 0.12);
  c.dir.flash(ICE, 0.04, 0.05);
}

// ------------------------------------------------------------------ cinematic
function bladeKey(ang: number) {
  // blade k points at screen angle -(90 + 22.5k) degrees
  const deg = (-ang * 180) / Math.PI - 90;
  return 'b' + ((Math.round(deg / 22.5) % 16) + 16) % 16;
}

function start(c: FxCtx, e: LegEv): Cinematic {
  const H = e.u;
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const A = atlas(c, 'blades');
  const late = sim.ticks > 0;
  const T_DRAW = late ? 0.05 : 0.38, T_CRACK = late ? 0.15 : 0.58, T_RESUME = late ? 0.3 : 0.95;
  const st = stormOf(c, H);
  let hp = c.pos(H) ?? { x: e.x, z: e.z, y: 0 };
  const strikeT: number[] = new Array(N).fill(99);
  const launched: { k: number; t0: number; t1: number; to: number }[] = [];
  let fin = -1;
  let panBack = -1;
  const mood = new Mood(c, { desat: 0.85, darken: 0.35, tint: [0.82, 0.93, 1.15], sky: [[0.04, 0.07, 0.16], [0.25, 0.34, 0.52], [0.5, 0.6, 0.76], 0.4] }, 0.35);

  c.dir.letterbox(true);
  sim.set(0);
  c.sound('charge', 0.7, 1.3);
  c.sound('legendary', 0.45, 1.6);

  const ring = (k: number, t: number) => {
    const a = (k / N) * Math.PI * 2 + t * 0.6;
    return { x: hp.x + Math.cos(a) * 1.45, z: hp.z + Math.sin(a) * 0.9, y: 1.1 + Math.sin(a * 2 + t * 3) * 0.08, a };
  };

  const cine: Cinematic = {
    dur: 12,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      hp = c.pos(H) ?? hp;
      once.at('title', t > (late ? 0.05 : 0.3), () => c.dir.title('THOUSAND BLADE TEMPEST', 'time shatters', '#c8f6ff', 2.0));
      once.at('draw', t > T_DRAW, () => {
        c.sound('chime', 0.9, 2.2);
        c.sound('slash', 0.6, 0.6);
        c.vfx.shape({ kind: Kind.Beam, layer: 'add', x: hp.x, z: hp.z + 0.1, y: 0.9, w: E.lerp(20, 320, E.out), h: E.lerp(5, 1, E.in), rot: -0.08, p2: 0.2, col: WHITE, col2: CYAN, inten: 1.5, alpha: E.fadeOut(0.4), life: 0.3 });
      });
      once.at('crack', t > T_CRACK, () => {
        c.sound('ice', 0.9, 0.5);
        c.sound('zap', 0.5, 0.7);
        c.dir.flash(ICE, 0.35, 0.2);
        c.dir.ca(1.6, 0.4);
        c.dir.shock(hp.x, hp.z, 10, 180, 0.5);
        c.dir.speedLines(0.6, 0.4, hp.x, hp.z);
        for (let k = 0; k < N; k++) {
          const p = ring(k, t);
          c.vfx.shape({ kind: Kind.Sparkle, layer: 'add', x: p.x, z: p.z + 0.01, y: p.y, w: E.lerp(18, 4, E.out), col: WHITE, col2: CYAN, life: 0.3, delay: k * 0.03, inten: 2 });
        }
      });
      once.at('resume', t > T_RESUME, () => sim.set(SLOW));
      // predicted strike times and blade launches (arrive on the strike tick)
      if (sim.speed > 0) for (let k = 0; k < N; k++) if (sim.ticks < FIRST + k * STEP) strikeT[k] = t + sim.secTo(FIRST + k * STEP);
      for (let k = 0; k < N; k++) {
        once.at('launch' + k, sim.speed > 0 && t > strikeT[k] - 0.14, () => {
          const foes = foesOf(c, H);
          if (!foes.length) return;
          launched.push({ k, t0: t, t1: strikeT[k], to: foes[k % foes.length].uid });
          c.sound('whoosh', 0.35, 1.6 + k * 0.05);
        });
      }
      // finale: after the twelfth strike lands, the sheathe
      const lastDone = sim.ticks >= FIRST + (N - 1) * STEP;
      once.at('fin', lastDone || (t > strikeT[N - 1] + 0.4 && strikeT[N - 1] < 90) || (sim.speed > 0 && !foesOf(c, H).length), () => {
        fin = t + 0.32;
      });
      once.at('sheathe', fin > 0 && t > fin, () => {
        c.sound('chime', 1, 1.5);
        c.sound('boom', 0.7, 1.2);
        c.sound('ice', 0.7, 0.8);
        c.dir.flash(WHITE, 0.32, 0.22);
        c.dir.shake(5, 0.4);
        c.dir.ca(1.2, 0.35);
        shatter(c, st);
        mood.release(0.9);
        sim.set(1);
        cine.dur = t + 1.25;
      });
      once.at('lbOut', fin > 0 && t > fin + 0.7, () => c.dir.letterbox(false));
      // ---------------------------------------------------------- camera
      if (c.battle.winner !== null && panBack < 0) panBack = t;
      const z0 = 1 + 0.42 * E.out(seg(t, 0, 0.3));
      const back = sstep(seg(t, T_CRACK + 0.1, T_RESUME + 0.6));
      const out = fin > 0 ? sstep(seg(t, fin, fin + 0.8)) : 0;
      let z = lerp(z0, 1.08, back);
      if (fin > 0) z = lerp(1.14, 1, out);
      if (panBack > 0) z = lerp(z, 1, seg(t, panBack, panBack + 0.3));
      cam.zoom(z, hp.x, hp.z);
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const crackIn = seg(t, T_CRACK, T_CRACK + 0.12);
      const crackOut = fin > 0 ? seg(t, fin, fin + 0.25) : 0;
      // the frozen frame cracks like glass (screen-space, centred on the hero)
      if (crackIn > 0 && crackOut < 1) {
        const sx = c.cam.sx(hp.x), sy = c.cam.sy(hp.z, 0.9);
        const a = 1 - crackOut;
        // a sharp fracture on the crack beat, then it lingers faintly as scar lines in the frozen frame
        const hold = 0.16 + 0.84 * (1 - sstep(seg(t, T_CRACK + 0.12, T_CRACK + 0.75)));
        shapeAt(out.add, Kind.Crack, sx, sy, 380 * crackIn, 380 * crackIn, ca(ICE, a * hold * 0.7), ca(CYAN, 1), { p1: 8, p2: 0.4, e3: 7.3, inten: 0.6, depth: 0.02 });
        shapeAt(out.add, Kind.Crack, sx, sy, 200 * crackIn, 200 * crackIn, ca(WHITE, a * hold * 0.8), ca(DEEP, 1), { p1: 6, p2: 0, e3: 2.9, inten: 0.7, depth: 0.02 });
        // backward-turning clock sigil
        shapeAt(out.add, Kind.Runes, sx, c.cam.sy(hp.z, 0), 96, 96 * GROUND, ca(CYAN, 0.8 * a), ca(ICE, 1), { p1: -1.6, p2: 4, inten: 1.1, depth: 0.9 });
        shapeAt(out.add, Kind.Ring, sx, c.cam.sy(hp.z, 0), 70, 70 * GROUND, ca(ICE, 0.7 * a), ca(DEEP, 1), { p1: 1, inten: 1, depth: 0.9 });
        light(c, out, hp.x, hp.z, 1.2, ICE, 2.2, 0.45 * a);
      }
      if (!A) return;
      // the ring of spectral blades (those not yet loosed)
      const bloom = seg(t, T_CRACK, T_CRACK + 0.45);
      for (let k = 0; k < N; k++) {
        if (launched.some((l) => l.k === k)) continue;
        if (fin > 0) continue;
        const vis = clamp(bloom * N - k);
        if (vis <= 0) continue;
        const p = ring(k, t);
        const sx = c.cam.sx(p.x), sy = c.cam.sy(p.z, p.y);
        const ang = Math.atan2((p.z - hp.z) * GROUND, p.x - hp.x);
        sprite(out, A, bladeKey(ang), Math.round(sx), Math.round(sy), { layer: 'add', col: [1, 1, 1, vis], inten: 0.9, depth: c.cam.depth(p.z, 20) });
      }
      // loosed blades flying to their targets
      for (const l of launched) {
        const k = clamp((t - l.t0) / Math.max(0.05, l.t1 - l.t0));
        if (k >= 1) continue;
        const p0 = ring(l.k, l.t0);
        const tp = c.point(l.to, 'chest') ?? (c.pos(l.to) ? { ...c.pos(l.to)!, y: 0.9 } : null);
        if (!tp) continue;
        const x = lerp(p0.x, tp.x, k * k), z = lerp(p0.z, tp.z, k * k), y = lerp(p0.y, tp.y, k * k) + Math.sin(k * Math.PI) * 0.5;
        const sx = c.cam.sx(x), sy = c.cam.sy(z, y);
        const ex = c.cam.sx(tp.x), ey = c.cam.sy(tp.z, tp.y);
        const ang = Math.atan2(ey - sy, ex - sx);
        sprite(out, A, bladeKey(ang), Math.round(sx), Math.round(sy), { layer: 'add', col: [1, 1, 1, 1], inten: 1.1, depth: 0.03 });
        const bx = c.cam.sx(p0.x), by = c.cam.sy(p0.z, p0.y);
        const len = Math.hypot(sx - bx, sy - by);
        shapeAt(out.add, Kind.Beam, (sx + bx) / 2, (sy + by) / 2, len, 3, ca(ICE, 0.7), ca(DEEP, 1), { rot: ang, p2: 0.3, inten: 0.9, depth: 0.031 });
      }
    },
    end(c) {
      cam.release();
      c.dir.letterbox(false);
      mood.release(0.6);
      shatter(c, st);
    },
  };
  return cine;
}

const fx: LegendaryFx = {
  start,
  fx: { myriadStrike: strike },
  assets: assetsOf('blades'),
};
void (null as unknown as FxOut | Atlas);
export default fx;
