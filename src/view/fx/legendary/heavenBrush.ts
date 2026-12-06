/**
 * THE HEAVENLY BRUSHSTROKE — stillness, then three strokes and a seal.
 *
 * Shot list (real seconds; the sim is paused until RESUME):
 *  0.00  letterbox; the colour drains out of the world to rice-paper greys;
 *        ink drops fall upward into the sky.
 *  0.35  title card. The brush descends point-first out of the sky and
 *        hovers over the first stroke, a bead of ink swelling at its tip.
 *  1.30  RESUME. Three strokes (sim +26..+36, +38..+48, +50..+60): the brush
 *        drags across the enemy formation leaving a wet ink band that is fat
 *        where it lands and dry-brushed where it lifts; ink splashes fly.
 *  +92t  THE SEAL: a vermilion seal slams onto the centre; the strokes ignite
 *        red and every inked enemy flashes with a glyph. Colour floods back.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E, type C3, type FxOut } from '../../vfx';
import { CamRig, SimSync, Once, Mood, seg, sstep, lerp, hx, atlas, sprite, assetsOf, foesOf, UNDER_UNITS } from './_cineA';
import { Kind, h1, ring } from '../heroes/_kitB';
import { Epic } from './_epic';

const INK = hx('#0e0c16');
const INK2 = hx('#2a2438');
const RED = hx('#ff4a32');
const RED2 = hx('#8a1008');
const PAPER = hx('#f4ecd8');
const STROKES: [number, number][] = [[1, 0], [0.7071, 0.7071], [0.7071, -0.7071]];
const HALF = 4.5;
const S0 = 26, SLEN = 10, SGAP = 12, SEAL = 92;

function start(c: FxCtx, e: LegEv): Cinematic {
  const X = e.x, Z = e.z;
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const late = sim.ticks > 0;
  const T_DESC = late ? 0.05 : 0.35, T_RESUME = late ? 0.3 : 1.3;
  const mood = new Mood(c, { darken: 0.12, desat: 0.78, tint: [1.06, 1.03, 0.95], sky: [hx('#d8d0c0'), hx('#ece4d4'), hx('#ffffff'), 0.1] }, 0.5);
  const epic = new Epic(c, e, { col: RED, col2: RED2, x: X, z: Z, r: 3, rays: 2, storm: { kind: 'square', colors: [INK2, INK], rise: -0.5, rate: 16, size: [1, 2] } });
  let sealT = -1, end = -1;
  const inked = new Set<number>();
  c.dir.letterbox(true);
  sim.set(0);
  c.sound('legendary', 0.7, 0.95);
  c.sound('whoosh', 0.5, 0.5);
  const seg0 = (i: number) => ({ ax: X - STROKES[i][0] * HALF, az: Z - STROKES[i][1] * HALF, bx: X + STROKES[i][0] * HALF, bz: Z + STROKES[i][1] * HALF });
  // brush tip position (world + height) at sim time sk
  const tip = (sk: number, t: number) => {
    for (let i = 0; i < 3; i++) {
      const a = S0 + i * SGAP, s = seg0(i);
      if (sk < a) {
        // travelling (lifted) to this stroke's start from the previous end (or hovering before the first)
        const p = i === 0 ? null : seg0(i - 1);
        const k = i === 0 ? 1 : sstep(seg(sk, a - (SGAP - SLEN), a));
        const fx = p ? lerp(p.bx, s.ax, k) : s.ax, fz = p ? lerp(p.bz, s.az, k) : s.az;
        const y = i === 0 ? lerp(9, 0.25, sstep(seg(t, T_DESC, T_DESC + 0.7))) + 0.08 * Math.sin(t * 3) : 0.2 + Math.sin(k * Math.PI) * 1.2;
        return { x: fx, z: fz, y, draw: -1, k: 0 };
      }
      if (sk < a + SLEN) {
        const k = seg(sk, a, a + SLEN);
        const kk = 1 - (1 - k) * (1 - k * 0.4);
        return { x: lerp(s.ax, s.bx, kk), z: lerp(s.az, s.bz, kk), y: 0.04, draw: i, k: kk };
      }
    }
    const s = seg0(2);
    return { x: s.bx, z: s.bz, y: 0.2 + sstep(seg(sk, S0 + 2 * SGAP + SLEN, SEAL - 10)) * 9, draw: -1, k: 1 };
  };
  const prog = (i: number, sk: number) => { const k = seg(sk, S0 + i * SGAP, S0 + i * SGAP + SLEN); return 1 - (1 - k) * (1 - k * 0.4); };

  const cine: Cinematic = {
    dur: 10,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      epic.update(dt);
      once.at('title', t > (late ? 0.1 : 0.35), () => c.dir.title('THE HEAVENLY BRUSHSTROKE', 'heaven writes your name', '#ff5a40', 2.3));
      once.at('resume', t > T_RESUME, () => sim.set(1));
      // ink drops falling upward into the sky while time is held
      if (t < T_RESUME && Math.random() < 0.6) c.vfx.burst({ x: X + (Math.random() - 0.5) * 6, z: Z + (Math.random() - 0.5) * 3, y: 0.2, n: 1, speed: [0, 0.1], up: [2, 3.5], life: [0.8, 1.2], size: [2, 3], colors: [INK, INK2], kind: 'square', gravity: -1, additive: false });
      for (let i = 0; i < 3; i++) {
        once.at('s' + i, sim.ticks >= S0 + i * SGAP, () => {
          const s = seg0(i);
          c.sound('slash', 0.8, 0.55 + i * 0.08);
          c.sound('whoosh', 0.7, 0.7);
          c.dir.shake(2, 0.15);
          splash(c, s.ax, s.az, STROKES[i][0], STROKES[i][1], 18);
        });
        once.at('e' + i, sim.ticks >= S0 + i * SGAP + SLEN, () => {
          const s = seg0(i);
          splash(c, s.bx, s.bz, STROKES[i][0], STROKES[i][1], 8);
          epic.impact((s.ax + s.bx) / 2, (s.az + s.bz) / 2, 0.4, { col: INK2, col2: INK, debris: false });
          // remember who the stroke touched (for the glyph flash at the seal)
          for (const f of foesOf(c, e.u)) {
            const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
            const k = Math.max(0, Math.min(1, ((f.x - s.ax) * dx + (f.z - s.az) * dz) / l2));
            if (Math.hypot(f.x - (s.ax + dx * k), f.z - (s.az + dz * k)) < 0.9) inked.add(f.uid);
          }
        });
      }
      once.at('seal', sim.ticks >= SEAL, () => { sealT = t; seal(c, X, Z, inked); mood.release(0.9); epic.impact(X, Z, 1, { col: RED, col2: RED2 }); });
      once.at('end', (sealT > 0 && t > sealT + 1.4) || (c.battle.winner !== null && t > T_RESUME + 1.5), () => { end = t; mood.release(0.8); epic.finale(); });
      once.at('lb', end > 0 && t > end + 0.3, () => c.dir.letterbox(false));
      if (end > 0 && t > end + 1.2) cine.dur = Math.min(cine.dur, t + 0.05);
      const lean = sstep(seg(t, 0.2, 1)) * (1 - sstep(seg(sim.ticks, SEAL - 4, SEAL + 20)));
      cam.zoom(1 + 0.06 * lean, lerp(0, X, 0.5), lerp(0, Z, 0.5));
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const sk = sim.est;
      const fade = end > 0 ? 1 - seg(t, end, end + 1) : 1;
      const ign = sealT > 0 ? seg(t, sealT, sealT + 0.15) : 0;
      // the ink bands
      for (let i = 0; i < 3; i++) {
        const p = prog(i, sk);
        if (p <= 0) continue;
        inkBand(c, out, seg0(i), p, i, fade, ign, t);
      }
      // the brush
      const A = atlas(c, 'brush');
      const b = tip(sk, t);
      if (A && t > T_DESC && b.y < 8.5) {
        sprite(out, A, b.draw >= 0 ? 'lean' : 'upright', Math.round(c.cam.sx(b.x)), Math.round(c.cam.sy(b.z, b.y)), { layer: 'geo', depth: c.cam.depth(b.z - 0.2), emis: 0.25 });
        // a bead of ink at the tip while it hovers
        if (b.draw < 0 && sk < S0) out.fx.push(decal(c, b.x, b.z, 6 + 3 * Math.sin(t * 6), 7, INK, INK2, 1, c.cam.depth(b.z - 0.25), b.y - 0.1, false));
      }
      // the seal impression
      if (sealT > 0 && A) {
        sprite(out, A, 'seal', Math.round(c.cam.sx(X)), Math.round(c.cam.sy(Z, 0)), { layer: 'fx', depth: UNDER_UNITS - 0.005, inten: 1 + (1 - ign) * 0 });
      }
    },
  };
  return cine;
}

/** one raw ground (or billboard) quad in internal px, drawn 1:1 */
function decal(c: FxCtx, x: number, z: number, w: number, h: number, col: C3, col2: C3, a: number, depth: number, y = 0, flat = true, kind = Kind.Disc) {
  const sx = c.cam.sx(x), sy = c.cam.sy(z, y);
  const hh = flat ? h * 0.766 : h;
  return { keep: true, i: { x: Math.round(sx - w / 2), y: Math.round(sy - hh / 2), w: Math.round(w), h: Math.round(hh), kind, col: [col[0], col[1], col[2], a] as [number, number, number, number], col2: [col2[0], col2[1], col2[2], 1] as [number, number, number, number], rot: 0, p1: 0.25, p2: 0, p3: 0, e0: 0, e3: 0, depth, inten: 1 } };
}

/** a wet ink band from a to a + (b - a) * p: fat where it landed, dry-brushed where it lifts */
function inkBand(c: FxCtx, out: FxOut, s: { ax: number; az: number; bx: number; bz: number }, p: number, i: number, fade: number, ign: number, t: number) {
  const L = Math.hypot(s.bx - s.ax, (s.bz - s.az) * 0.766) * 45;
  const n = Math.max(2, Math.floor((L * p) / 5));
  const col = INK;
  // screen-space perpendicular (for the dry-brush lanes), in world units
  const sdx = s.bx - s.ax, sdz = (s.bz - s.az) * 0.766, sl = Math.hypot(sdx, sdz) || 1;
  const px = -sdz / sl / 45, pz = sdx / sl / 45 / 0.766;
  const depth = UNDER_UNITS - 0.002 - i * 0.0005;
  for (let j = 0; j <= n; j++) {
    const u = (j / n) * p; // along the stroke
    const x = lerp(s.ax, s.bx, u), z = lerp(s.az, s.bz, u);
    // pressure: lands heavy, swells, thins and frays toward the lift
    const jit = 0.88 + 0.24 * h1(j * 0.37 + i * 17);
    const w = (50 * (0.5 + 0.5 * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.8)) * (u > 0.78 ? Math.max(0.25, 1 - (u - 0.78) * 2.6) : 1) + 4) * jit;
    if (u < 0.72) {
      // wet body with a slightly lighter, glossy edge under it
      out.fx.push(decal(c, x, z, w + 4, (w + 4) * 0.62, INK2, INK2, 0.75 * fade, depth + 0.0004));
      out.fx.push(decal(c, x, z, w, w * 0.6, col, INK2, 0.95 * fade, depth));
    } else {
      // dry brush: separate bristle lanes that skip
      for (let q = -2; q <= 2; q++) {
        if (h1(j * 1.7 + q * 5.3 + i * 31) < 0.25 + (u - 0.72) * 1.6) continue;
        const o = q * w * 0.2;
        out.fx.push(decal(c, x + px * o, z + pz * o, w * 0.3, w * 0.22, col, INK2, 0.9 * fade, depth));
      }
    }
  }
  // the ignited strokes: a vermilion core burns along the ink
  if (ign > 0) {
    const m = Math.floor(n * 0.75);
    for (let j = 0; j <= m; j++) {
      const u = (j / n) * p;
      const w = 16 * (0.5 + 0.5 * Math.sin(Math.min(1, u * 1.1) * Math.PI * 0.8)) * fade;
      out.fx.push(decal(c, lerp(s.ax, s.bx, u), lerp(s.az, s.bz, u), w, w * 0.5, RED, RED2, ign * fade, depth - 0.0003));
    }
  }
  if (ign > 0) {
    for (let j = 0; j <= 6; j++) {
      const u = (j / 6) * p * 0.8;
      const x = lerp(s.ax, s.bx, u), z = lerp(s.az, s.bz, u);
      out.add.push(decal(c, x, z, 40, 22, RED, RED2, 0.18 * fade * (0.8 + 0.2 * Math.sin(t * 12 + j)), 0.5, 0.05, false, Kind.Glow));
    }
  }
}

function splash(c: FxCtx, x: number, z: number, dx: number, dz: number, n: number) {
  c.vfx.burst({ x, z, y: 0.2, n, speed: [1, 3.5], up: [0.5, 2.5], life: [0.4, 0.8], size: [2, 4], colors: [INK, INK2], kind: 'square', gravity: 9, additive: false, dir: Math.atan2(dz, dx), spread: 1.2 });
}

function seal(c: FxCtx, X: number, Z: number, inked: Set<number>) {
  c.sound('boom', 1, 0.7);
  c.sound('clang', 0.6, 0.6);
  c.sound('holy', 0.4, 1.4);
  c.dir.hitstop(0.1);
  c.dir.shake(5, 0.35);
  c.dir.flash(RED, 0.3, 0.15);
  c.dir.shock(X, Z, 0.8, 1.2, 0.5);
  ring(c, X, Z, PAPER, RED, 260, 0.5, { thick: 0.16 });
  c.vfx.burst({ x: X, z: Z, y: 0.2, n: 24, speed: [2, 5], up: [0.3, 1.5], life: [0.3, 0.6], size: [1, 2], colors: [PAPER, RED], kind: 'spark', gravity: 4 });
  for (const uid of inked) {
    const p = c.pos(uid);
    if (!p) continue;
    c.vfx.shape({ kind: Kind.Runes, follow: uid, x: 0, z: 0.05, y: 1, w: E.lerp(16, 34, E.outBack), p1: 2, p2: 1, col: RED, col2: RED2, alpha: E.fadeOut(0.5), life: 0.9, inten: 1.4 });
    c.vfx.shape({ kind: Kind.Slash, follow: uid, x: 0, z: 0.06, y: 0.9, w: 40, rot: -0.7, p1: E.lerp(0, 1, E.out), p2: 2.4, e0: 0.32, col: PAPER, col2: RED, life: 0.2 });
    c.vfx.burst({ follow: uid, x: 0, z: 0, y: 0.9, n: 8, speed: [1, 2.5], up: [0.5, 2], life: [0.3, 0.6], size: [1, 3], colors: [INK, RED2], kind: 'square', gravity: 6, additive: false });
  }
}

const fx: LegendaryFx = { start, assets: assetsOf('brush') };
export default fx;
