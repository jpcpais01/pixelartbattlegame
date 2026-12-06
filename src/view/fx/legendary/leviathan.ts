/**
 * LEVIATHAN'S WAKE — the sea rises over the arena.
 *
 * Shot list (real seconds; sim paused until RESUME):
 *  0.00  the storm: letterbox, sky to slate-teal, slanting rain, a thunderclap; the
 *        camera pushes in on the hero as a tide-sigil wheels under it; the sea
 *        floods the arena — a translucent water sheet with drifting glints and
 *        ripples around every unit's feet.
 *  0.60  title card.
 *  1.00  RESUME. Beyond the enemy line a tidal wave (baked, tiled) towers out of the
 *        sea, foam lip curling, spray streaming from its crest, rumbling.
 *  ~1.9  it falls forward over the enemy formation…
 *  +45t  CRASH on the sim's wave tick: walls of foam, spray columns, shock and
 *        shake; the backwash drags the enemies back (the sim's knockback).
 *  …     the water darkens into a whirlpool under the strongest enemy; two pale
 *        eyes open beneath the surface.
 *  +95t  the LEVIATHAN erupts (baked sheet, ~200 px tall) exactly on its damage
 *        tick, flinging its prey into the air (sim knock-up) — slow-mo; it rears,
 *        roars at the sky, and crashes back into the deep.
 *  +1.2  the sea drains away, the storm clears, letterbox out.
 */
import type { LegendaryFx, Cinematic, FxCtx } from '../api';
import type { FxOut } from '../../vfx';
import { E } from '../../vfx';
import {
  Cues, Kind, UNDER_UNITS, TOP, PPU, GROUND, seg, lerp, clamp01, rgb, hash, quad, line, getSheet, drawFrame, frameAt, sheetAssets,
  aliveFoes, centroid, letterH,
} from './_cineB';
import { Epic } from './_epic';

const WHITE = rgb('#ffffff');
const FOAM = rgb('#dff6ff');
const SPRAY = rgb('#9fe0f0');
const SEA = rgb('#1a6a80');
const DEEPC = rgb('#0a2a40');
const GLOW = rgb('#6af0ff');

const RESUME = 1.0;

function rain(c: FxCtx, out: FxOut, t: number, a: number) {
  if (a <= 0.01) return;
  const cam = c.cam;
  const n = Math.round(90 * a);
  for (let i = 0; i < n; i++) {
    const sp = 380 + hash(i, 1) * 160;
    const ph = hash(i, 2);
    const y = ((t * sp + ph * cam.ih) % (cam.ih + 40)) - 20;
    const x = ((hash(i, 3) * (cam.iw + 60) - y * 0.25) % (cam.iw + 60) + cam.iw + 60) % (cam.iw + 60) - 30;
    line(out.add, x, y, x - 2.5, y + 9, [0.45, 0.6, 0.7], TOP, { inten: 0.8 });
  }
}

/** the flooded arena: dithered water sheet + drifting glints + foot ripples */
function water(c: FxCtx, out: FxOut, t: number, level: number, foamy: number, dir: number) {
  if (level <= 0.01) return;
  const cam = c.cam;
  const y0 = Math.max(0, cam.sy(-4.4)), y1 = Math.min(cam.ih, cam.sy(4.6));
  out.fx.push({ i: { x: 0, y: Math.round(y0), w: cam.iw, h: Math.round(y1 - y0), kind: Kind.Square, col: [SEA[0], SEA[1], SEA[2], 0.42 * level], depth: UNDER_UNITS + 0.003 } });
  const n = Math.round(70 * level);
  for (let i = 0; i < n; i++) {
    const z = -4.2 + hash(i, 5) * 8.6;
    const x = ((hash(i, 6) * 10 + t * (0.3 + hash(i, 7) * 0.4)) % 10) - 5;
    const sx = cam.sx(x), sy = cam.sy(z) + Math.sin(t * 2 + i) * 1.5;
    const len = 4 + hash(i, 8) * 9;
    const foam = foamy > 0 && z * dir > 0.3;
    quad(out.fx, sx, sy, len, 1, foam && hash(i, 9) < foamy ? FOAM : SPRAY, UNDER_UNITS + 0.002, { inten: 1.1 });
  }
  // ripple rings around every unit's feet
  for (const u of c.battle.units) {
    if (!u.alive) continue;
    const p = c.pos(u.uid);
    if (!p || p.y > 0.3) continue;
    const k = ((t * 0.9 + u.uid * 0.37) % 1);
    const w = Math.round(14 + k * 20);
    out.add.push({ i: { x: Math.round(cam.sx(p.x) - w / 2), y: Math.round(cam.sy(p.z) - (w * GROUND) / 2), w, h: Math.round(w * GROUND), kind: Kind.Ring, p1: 1, p2: k, col: [0.6, 0.9, 1, 1], col2: [0.3, 0.6, 0.8, 1], depth: UNDER_UNITS + 0.001, inten: level * 1.1 } });
  }
}

const fx: LegendaryFx = {
  assets: sheetAssets('wave', 'leviathan'),
  start(c, e): Cinematic {
    const cue = new Cues();
    const uid = e.u;
    const team = c.team(uid) === 1 ? 1 : 0;
    const dir = team === 0 ? -1 : 1; // toward the enemy back line
    const bigId = e.data.target ?? -1;
    const p0 = c.pos(uid) ?? { x: 0, z: 2, y: 0 };
    const T0 = c.battle.tick;
    const foes = aliveFoes(c, team);
    const fc = centroid(foes, { x: 0, z: dir * 2 });
    const backZ = dir * 4.35; // the sea beyond the enemy line
    let crashAt = -1, eruptAt = -1, eruptX = e.x, eruptZ = e.z;
    let flip = false;
    const epic = new Epic(c, e, { col: GLOW, col2: DEEPC, x: fc.x, z: fc.z, r: 3, rays: 0 });
    let lastT = 0;
    const cin: Cinematic = {
      dur: 7.2,
      update(c, t) {
        epic.update(Math.max(0, t - lastT));
        lastT = t;
        const tick = c.battle.tick;
        cue.at(t, 0, 'storm', () => {
          c.dir.simSpeed(0);
          c.dir.letterbox(true);
          c.dir.darken(0.55, 0.6, 5, 1);
          c.dir.sky(rgb('#08141c'), rgb('#2a4450'), rgb('#3a5560'), 0.2, 0.6, 5, 1);
          c.dir.tint([0.78, 0.94, 1.06], 0.6, 5, 1);
          c.dir.zoom(1.5, p0.x, p0.z, 0.5, 0.35, 0.5);
          c.sound('legendary', 0.8, 0.7);
          c.sound('quake', 0.6, 0.5);
          c.vfx.shape({ kind: Kind.Runes, layer: 'add', flat: true, follow: uid, x: 0, z: 0, y: 0.03, w: E.lerp(16, 60, E.out), p1: -1.4, p2: 4, col: GLOW, col2: SEA, alpha: E.fadeInOut(0.1, 0.8), life: 2.2, inten: 1.6 });
          c.vfx.shape({ kind: Kind.Vortex, layer: 'add', flat: true, follow: uid, x: 0, z: 0, y: 0.02, w: 50, p1: 3, p2: 5, col: SPRAY, col2: SEA, alpha: E.fadeInOut(0.15, 0.7), life: 2, inten: 1.2 });
        });
        const thunder = (k: string, at: number) => cue.at(t, at, k, () => {
          c.dir.flash([0.8, 0.9, 1], 0.4, 0.18);
          c.sound('quake', 0.7, 0.8);
          c.sound('zap', 0.4, 0.4);
          const lx = (hash(at * 10, 1) - 0.5) * 6;
          c.vfx.shape({ kind: Kind.Lightning, x: lx, z: backZ, y: 6, w: 200, h: 24, rot: Math.PI / 2, p1: 2, col: rgb('#e6f6ff'), col2: rgb('#5a9ad8'), life: 0.16, e3: at * 9, depthBias: -400 });
        });
        thunder('th1', 0.28);
        thunder('th2', 3.1);
        cue.at(t, 0.6, 'title', () => c.dir.title("LEVIATHAN'S WAKE", 'the deep remembers', '#7fe8ff', 2.3));
        cue.at(t, RESUME, 'resume', () => {
          c.dir.simSpeed(1);
          c.sound('quake', 1, 0.4);
          c.sound('whoosh', 0.7, 0.4);
          c.dir.shake(2, 1.4);
        });
        // the wave crashes on the sim's wave tick
        if (crashAt < 0 && tick >= T0 + 45) {
          crashAt = t;
          crash(c, fc.x, fc.z, dir);
          epic.impact(fc.x, fc.z, 0.7, { col: FOAM, col2: SEA });
        }
        // the leviathan rises just before its damage tick
        if (eruptAt < 0 && tick >= T0 + 92) {
          eruptAt = t;
          const bp = c.pos(bigId);
          if (bp) { eruptX = bp.x; eruptZ = bp.z; }
          flip = eruptX > 0.3;
        }
        if (eruptAt > 0) {
          cue.at(t, eruptAt + 0.1, 'erupt', () => { erupt(c, eruptX, eruptZ); epic.at(eruptX, eruptZ); epic.impact(eruptX, eruptZ, 1, { col: GLOW, col2: SEA }); });
          cue.at(t, eruptAt + 0.95, 'roar', () => {
            c.sound('roar', 1, 0.45);
            c.sound('roar', 0.7, 0.3);
            c.dir.shake(5, 0.7);
            c.dir.ca(1, 0.6);
            c.dir.speedLines(0.6, 0.6, eruptX, eruptZ);
          });
          cue.at(t, eruptAt + 1.75, 'dive', () => {
            splash(c, eruptX + (flip ? -0.8 : 0.8), eruptZ + 0.3, 1.2);
            c.sound('boom', 0.8, 0.5);
            c.dir.shake(4, 0.3);
            epic.finale(0.8);
          });
          if (cin.dur > eruptAt + 3.0) cin.dur = eruptAt + 3.0;
        }
        if (eruptAt < 0 && t > 6.0) cin.dur = Math.min(cin.dur, t + 0.8);
      },
      draw(c, t, out) {
        const cam = c.cam;
        const endT = cin.dur;
        const out01 = 1 - seg(t, endT - 1.1, endT - 0.2);
        rain(c, out, t, seg(t, 0.05, 0.6) * out01);
        const level = seg(t, 0.15, 1.0) * out01;
        water(c, out, t, level, crashAt > 0 ? 0.8 * (1 - seg(t, crashAt + 1.2, crashAt + 2.5)) : 0, dir);
        // ---- the tidal wave
        const W = getSheet(c, 'wave');
        if (W && t > RESUME - 0.1) {
          const rise = E.out(seg(t, RESUME - 0.1, RESUME + 0.9));
          const fall = crashAt > 0 ? seg(t, crashAt - 0.45, crashAt + 0.25) : seg(t, RESUME + 0.9, RESUME + 1.6) * 0.6;
          const gone = crashAt > 0 ? seg(t, crashAt, crashAt + 0.3) : 0;
          if (gone < 1) {
            const baseZ = lerp(backZ, fc.z + dir * 0.2, E.in(fall));
            const by = cam.sy(baseZ);
            const sy = Math.max(0.05, rise * (1 - 0.55 * E.in(fall)) * (1 - gone));
            const fr0 = W.meta.anims.roll;
            const tw = 128;
            const d = cam.depth(baseZ, -5);
            for (let i = -1; i <= 1; i++) {
              const fr = fr0[Math.floor(t * 9 + i * 2 + 6) % fr0.length];
              drawFrame(out, W, fr, cam.iw / 2 + i * tw + Math.sin(t * 1.3 + i) * 3, by, { layer: 'geo', depth: d, sy, emis: 0.22, col: [1, 1, 1, 1 - gone] });
            }
            out.lights.push({ x: cam.iw / 2, y: by - 20, z: 60, r: 6 * PPU, col: [0.5, 0.85, 1], i: 0.8 * rise });
            // spray streaming from the crest
            if (Math.floor(t * 30) !== Math.floor((t - 1 / 60) * 30) && rise > 0.3) {
              const cy = by - 150 * sy + 18;
              const wx = cam.wx(hash(t * 100, 1) * cam.iw);
              const wy = (cam.sy(baseZ) - cy) / (PPU * 0.82);
              c.vfx.burst({ x: wx, z: baseZ, y: wy, n: 2, speed: [0.3, 1.2], up: [0.5, 2.5], life: [0.4, 0.8], size: [1, 3], colors: [FOAM, SPRAY], kind: 'square', gravity: 3, additive: false, dir: dir < 0 ? Math.PI / 2 : -Math.PI / 2, spread: 1.5 });
            }
          }
        }
        // ---- whirlpool + eyes under the surface before the eruption
        if (crashAt > 0) {
          const bp = c.pos(bigId) ?? { x: e.x, z: e.z, y: 0 };
          const wk = seg(t, crashAt + 0.5, crashAt + 1.3) * (eruptAt > 0 ? 1 - seg(t, eruptAt, eruptAt + 0.3) : 1);
          if (wk > 0.01) {
            const w = Math.round(90 * wk);
            const gx = cam.sx(bp.x), gy = cam.sy(bp.z);
            out.fx.push({ i: { x: gx - w / 2, y: Math.round(gy - (w * GROUND) / 2), w, h: Math.round(w * GROUND), kind: Kind.Disc, col: [DEEPC[0], DEEPC[1], DEEPC[2], 0.7], col2: [DEEPC[0], DEEPC[1], DEEPC[2], 1], depth: UNDER_UNITS + 0.0015 } });
            out.add.push({ i: { x: gx - w / 2, y: Math.round(gy - (w * GROUND) / 2), w, h: Math.round(w * GROUND), kind: Kind.Vortex, p1: 4, p2: 6, col: [0.5, 0.9, 1, 1], col2: [0.1, 0.4, 0.55, 1], depth: UNDER_UNITS + 0.001, inten: 1.3 } });
            const ek = seg(t, crashAt + 1.0, crashAt + 1.3);
            if (ek > 0) for (const s of [-1, 1]) quad(out.add, gx + s * 9 - 2 + (flip ? -6 : 6), gy + 8, 4, 2, [0.85, 1, 0.45], UNDER_UNITS, { inten: 1.6 * ek * (0.7 + 0.3 * Math.sin(t * 9)) });
          }
        }
        // ---- the leviathan
        const L = getSheet(c, 'leviathan');
        if (L && eruptAt > 0) {
          const k = (t - eruptAt) / 2.1;
          if (k < 1) {
            const fr = frameAt(L, 'erupt', k, false);
            // keep the whole serpent (≈221 px above the waterline) under the letterbox:
            // a back-row target makes it rise a little in front of its victim instead.
            const LSC = 0.9;
            const gx = cam.sx(eruptX);
            const need = letterH(cam) + 4 + 221 * LSC;
            const gy = Math.max(cam.sy(eruptZ), need);
            const zl = eruptZ + (gy - cam.sy(eruptZ)) / Math.max(1e-3, cam.sy(1) - cam.sy(0));
            if (fr) drawFrame(out, L, fr, gx, gy, { layer: 'geo', depth: cam.depth(zl - 0.45), flip, emis: 0.12, scale: LSC });
            out.lights.push({ x: gx, y: gy - 10, z: 120, r: 5 * PPU, col: [0.45, 0.95, 1], i: 1.4 * (1 - k) });
            // foam collar where the neck breaks the surface
            const cw = Math.round(64 + Math.sin(t * 20) * 3);
            out.fx.push({ i: { x: gx - cw / 2 + (flip ? -8 : 8), y: Math.round(gy - 9), w: cw, h: 18, kind: Kind.Smoke, col: [FOAM[0], FOAM[1], FOAM[2], 1], col2: [SPRAY[0], SPRAY[1], SPRAY[2], 1], depth: cam.depth(zl - 0.2), e3: t * 3 } });
          }
        }
        void clamp01;
      },
    };
    return cin;
  },
};

function splash(c: FxCtx, x: number, z: number, s: number) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    c.vfx.shape({ kind: Kind.Flame, x: x + Math.cos(a) * 0.5 * s, z: z + Math.sin(a) * 0.3 * s, y: 0.6 * s, w: 18 * s, h: E.lerp(20 * s, 60 * s, E.out), col: FOAM, col2: SEA, alpha: E.fadeOut(0.4), life: 0.6, inten: 1.1, layer: 'fx', e3: i * 2.1 });
  }
  c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x, z, y: 0.02, w: E.lerp(20, 120 * s, E.out), p1: 0.2, p2: E.lerp(0, 1, E.in), col: FOAM, col2: SEA, life: 0.5, inten: 0.9 });
  c.vfx.burst({ x, z, y: 0.3, n: Math.round(26 * s), speed: [1, 3.5], up: [3, 7], life: [0.5, 1.1], size: [1, 3], colors: [WHITE, FOAM, SPRAY], kind: 'square', gravity: 9, drag: 0.8, additive: false });
  c.vfx.burst({ x, z, y: 0.2, n: Math.round(8 * s), speed: [0.5, 1.5], up: [0.5, 1.5], life: [0.6, 1.1], size: [4, 8], colors: [FOAM, SPRAY], kind: 'smoke', additive: false, drag: 2, radius: 0.5 });
}

function crash(c: FxCtx, cx: number, cz: number, dir: number) {
  c.dir.shake(7, 0.6);
  c.dir.flash([0.75, 0.95, 1], 0.22, 0.22);
  c.dir.hitstop(0.06);
  c.dir.ca(0.8, 0.4);
  c.sound('boom', 1, 0.5);
  c.sound('whoosh', 1, 0.3);
  c.sound('quake', 0.8, 0.6);
  for (let i = 0; i < 7; i++) {
    const x = -3.3 + i * 1.1;
    c.dir.shock(x, cz, 0.5, 150, 0.45);
    splash(c, x, cz + dir * 0.4 + (hash(i, 3) - 0.5) * 0.8, 0.9);
  }
  // foam wall rolling through the enemy rows
  for (let i = 0; i < 12; i++) {
    const x = -3.6 + i * 0.66;
    c.vfx.shape({ kind: Kind.Smoke, layer: 'fx', x, z: (k) => cz - dir * 0.8 + dir * 1.8 * E.out(k), y: 0.35, w: E.lerp(22, 34, E.out), col: SPRAY, col2: rgb('#3f8fa8'), alpha: E.fadeOut(0.25), life: 0.85, e3: i * 1.7 });
  }
  void cx;
}

function erupt(c: FxCtx, x: number, z: number) {
  c.dir.flash([0.7, 0.95, 1], 0.25, 0.22);
  c.dir.hitstop(0.08);
  c.dir.slowmo(0.4, 0.6);
  c.dir.shake(8, 0.6);
  c.dir.shock(x, z, 1.5, 200, 0.6);
  c.sound('boom', 1, 0.4);
  c.sound('roar', 0.9, 0.6);
  splash(c, x, z, 1.6);
  c.vfx.shape({ kind: Kind.Beam, x, z, y: 3, w: 160, h: 30, rot: Math.PI / 2, col: FOAM, col2: SEA, p2: 0.6, alpha: E.fadeOut(0.2), life: 0.45, inten: 1.2, layer: 'fx' });
  c.vfx.light({ x, z, y: 1, col: [0.5, 0.95, 1], r: 4, i: E.lerp(1.6, 0), life: 0.6 });
}

export default fx;
void clamp01;
