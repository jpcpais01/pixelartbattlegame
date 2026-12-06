/**
 * PHOENIX ASCENDANT — death, silence, then rebirth in a pillar of phoenix fire.
 *
 * Shot list (real seconds; triggered by the hero's would-be death, sim paused):
 *  0.00  DEATH: letterbox, the world drains to grey-black, camera pushes in close on
 *        the fallen hero (drawn ghostly by the sim's untargetable state); ash drifts
 *        up, a single crimson feather falls through the silence.
 *  0.90  first heartbeat — a faint red pulse in the chest; 1.35 second, stronger.
 *  1.70  IGNITION + RESUME: white-gold flash, a pillar of phoenix fire erupts from
 *        the ground to the top of the sky, the sky burns crimson-gold; title card.
 *  1.85  a colossal phoenix (baked sheet, ~230 px wingspan) rises out of the pillar,
 *        wings beating, raining fire-feathers; the camera pulls back to take it in.
 *  ~3.3  it folds its wings and dives into the hero.
 *  rebirth tick (+60 sim ticks, read from the sim): NOVA — flash, slow-mo, three
 *        fire rings sweep the 2-hex scorch radius, feathers blast outward, the hero
 *        stands with wings of flame (persistent for the rest of the combat).
 *  +1.2  afterglow, sky returns, letterbox out.
 */
import type { LegendaryFx, Cinematic, FxCtx } from '../api';
import type { FxOut } from '../../vfx';
import { E } from '../../vfx';
import { Cues, Kind, TOP, UNDER_UNITS, PPU, HEIGHT, GROUND, seg, lerp, clamp01, rgb, hash, quad, getSheet, drawFrame, frameAt, sheetAssets, yForScreen, letterH } from './_cineB';
import { Epic } from './_epic';

const WHITE = rgb('#ffffff');
const GOLD = rgb('#ffd060');
const FLAME = rgb('#ff8a24');
const RED = rgb('#e8301c');
const CRIMSON = rgb('#8a0e1c');
const ASH = rgb('#5a5258');
const ASH2 = rgb('#2a262c');

const IGNITE = 1.7;

/** flaming wings + scorch aura on the reborn hero, for the rest of the combat */
function attachWings(c: FxCtx, uid: number) {
  const battle = c.battle;
  let emit = 0;
  c.vfx.run({
    life: 600,
    update(dt) {
      const u = battle.byId.get(uid);
      if (!u || !u.alive || c.battle !== battle) { (this as unknown as { t: number }).t = 1e9; return; }
      emit += dt;
      if (emit > 0.09) {
        emit = 0;
        const p = c.pos(uid);
        if (p) c.vfx.burst({ x: p.x, z: p.z, y: p.y + 1.1, n: 1, speed: [0.1, 0.5], up: [0.8, 1.6], life: [0.4, 0.8], size: [1, 2], colors: [GOLD, FLAME, RED], kind: 'ember', radius: 0.45, inten: 2 });
      }
    },
    draw(out) {
      const u = battle.byId.get(uid);
      if (!u || !u.alive || c.battle !== battle) return;
      const S = getSheet(c, 'phoenix');
      const p = c.pos(uid);
      if (!S || !p) return;
      const cam = c.cam;
      const ch = c.point(uid, 'chest') ?? { x: p.x, z: p.z, y: p.y + 0.9 };
      const t = c.time;
      const fr = frameAt(S, 'wing', t * 1.6, true);
      const ax = cam.sx(p.x), ay = cam.sy(p.z, ch.y + 0.12);
      const d = cam.depth(p.z - 0.12);
      if (fr) {
        drawFrame(out, S, fr, ax + 2, ay, { layer: 'fx', depth: d, inten: 1.25 });
        drawFrame(out, S, fr, ax - 2, ay, { layer: 'fx', depth: d, inten: 1.25, flip: true });
      }
      // scorch aura: faint flame ring over the 2-hex radius, flaring on each burn tick
      const tick = battle.tick % 15;
      const fl = tick < 3 ? 1 - tick / 3 : 0;
      const R = 2.25 * PPU;
      out.add.push({ i: { x: Math.round(ax - R), y: Math.round(cam.sy(p.z) - R * GROUND), w: Math.round(R * 2), h: Math.round(R * 2 * GROUND), kind: Kind.Shock, p1: 0.06 + fl * 0.06, p2: 0.55 - fl * 0.4, col: [1, 0.55, 0.2, 1], col2: [0.7, 0.15, 0.08, 1], depth: UNDER_UNITS, inten: 1 + fl, e3: 4.2 } });
      out.lights.push({ x: ax, y: cam.sy(p.z), z: 40, r: 2.4 * PPU, col: [1, 0.55, 0.25], i: 1.1 + fl * 0.8 + Math.sin(t * 13) * 0.1 });
    },
  });
}

const fx: LegendaryFx = {
  assets: sheetAssets('phoenix'),
  start(c, e): Cinematic {
    const cue = new Cues();
    const uid = e.u;
    const u0 = c.battle.byId.get(uid);
    const p0 = c.pos(uid) ?? { x: e.x, z: e.z, y: 0 };
    let reborn = -1;
    let epic: Epic | null = null;
    let lastT = 0;
    let diveAt = 3.25;
    const fc: { t: number }[] = [];
    void fc;
    const cin: Cinematic = {
      dur: 7.5,
      update(c, t) {
        const p = c.pos(uid) ?? p0;
        epic?.update(Math.max(0, t - lastT));
        lastT = t;
        cue.at(t, 0, 'death', () => {
          c.dir.simSpeed(0);
          c.dir.letterbox(true);
          c.dir.darken(0.78, 0.35, IGNITE - 0.45, 0.25);
          c.dir.desat(0.9, 0.3, IGNITE - 0.35, 0.15);
          c.dir.zoom(1.9, p.x, p.z, 0.55, IGNITE - 0.55 + 0.1, 0.08);
          c.dir.slowmo(1, 0.01);
          c.sound('death', 0.7, 0.55);
          c.sound('dark', 0.4, 0.4);
          // the falling feather
          c.vfx.shape({ kind: Kind.Feather, x: (k) => p.x + 0.35 + Math.sin(k * 9) * 0.25, z: p.z + 0.2, y: (k) => lerp(2.4, 0.15, k), w: 13, h: 5, rot: (k) => Math.sin(k * 9) * 0.6 + 0.3, col: (k) => (k < 0.5 ? CRIMSON : ASH), col2: (k) => (k < 0.5 ? RED : ASH2), life: IGNITE + 0.1, inten: 1, layer: 'fx' });
        });
        // ash rising in the silence
        if (t < IGNITE && Math.floor(t * 14) !== Math.floor((t - 1 / 60) * 14)) {
          c.vfx.burst({ x: p.x, z: p.z, y: 0.3, n: 2, speed: [0, 0.2], up: [0.3, 0.7], life: [0.9, 1.6], size: [1, 2], colors: [ASH, ASH2], kind: 'square', additive: false, radius: 0.45 });
        }
        const beat = (k: string, at: number, s: number) => cue.at(t, at, k, () => {
          const ch = c.point(uid, 'chest') ?? { ...p, y: 0.9 };
          c.vfx.shape({ kind: Kind.Glow, x: ch.x, z: ch.z, y: ch.y, w: E.lerp(10, 40 * s, E.out), col: s > 1 ? FLAME : RED, col2: CRIMSON, alpha: E.fadeOut(0.2), life: 0.45, inten: 1.6 + s });
          c.vfx.shape({ kind: Kind.Ring, layer: 'add', flat: true, x: p.x, z: p.z, y: 0.02, w: E.lerp(16, 70 * s, E.out), p1: 1, p2: E.lerp(0, 1, E.in), col: s > 1 ? FLAME : RED, col2: CRIMSON, life: 0.5, inten: 1.4 });
          c.vfx.light({ x: ch.x, z: ch.z, y: ch.y, col: [1, 0.35, 0.2], r: 2 * s, i: E.lerp(1.5 * s, 0), life: 0.4 });
          c.sound('boom', 0.35 * s, 0.32);
          c.dir.shake(s, 0.1);
        });
        beat('beat1', 0.9, 1);
        beat('beat2', 1.35, 1.6);
        cue.at(t, IGNITE, 'ignite', () => {
          c.dir.simSpeed(1);
          c.dir.flash([1, 0.7, 0.4], 0.22, 0.25);
          c.dir.shake(7, 0.6);
          c.dir.shock(p.x, p.z, 1.2, 170, 0.6);
          c.dir.ca(1, 0.5);
          c.dir.sky(rgb('#2a0610'), rgb('#ff6a20'), rgb('#ffb060'), 0, 0.35, 3.1, 1.2);
          c.dir.tint([1.12, 0.98, 0.86], 0.3, 3.2, 1.1);
          c.dir.darken(0.35, 0.3, 3, 1);
          epic = new Epic(c, e, { col: FLAME, col2: CRIMSON, x: p.x, z: p.z, r: 2.4, rays: 2, invoke: 1.4, storm: { kind: 'ember', colors: [WHITE, GOLD, FLAME, RED], rise: 1.4, rate: 44 } });
          c.dir.title('PHOENIX ASCENDANT', 'from the ashes, reborn', '#ffb44a', 2.4);
          c.sound('boom', 1, 0.55);
          c.sound('roar', 0.8, 0.7);
          c.sound('holy', 0.7, 0.8);
          c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: p.x, z: p.z, y: 0, w: 90, p1: 11, p2: 1, col: GOLD, col2: RED, inten: E.lerp(2.5, 0.2), alpha: E.fadeOut(0.7), life: 4, e3: 3.3 });
          c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: p.x, z: p.z, y: 0.02, w: E.lerp(20, 160, E.out), p1: 0.25, p2: E.lerp(0, 1, E.in), col: GOLD, col2: RED, life: 0.6, inten: 2 });
          c.vfx.burst({ x: p.x, z: p.z, y: 0.2, n: 40, speed: [0.5, 2.5], up: [3, 9], life: [0.6, 1.3], size: [1, 3], colors: [WHITE, GOLD, FLAME, RED], kind: 'ember', gravity: 1, drag: 1.2, radius: 0.4, inten: 2.2 });
        });
        cue.at(t, IGNITE + 0.6, 'cry', () => { c.sound('roar', 0.7, 1.5); c.sound('whoosh', 0.6, 0.6); });
        cue.at(t, diveAt, 'dive', () => { c.sound('whoosh', 0.9, 0.8); c.dir.speedLines(0.8, 0.45, p.x, p.z); });
        // pillar embers
        if (t > IGNITE && t < diveAt + 0.4 && Math.floor(t * 30) !== Math.floor((t - 1 / 60) * 30)) {
          c.vfx.burst({ x: p.x, z: p.z, y: 0.3, n: 2, speed: [0, 0.4], up: [4, 9], life: [0.5, 1], size: [1, 2], colors: [WHITE, GOLD, FLAME], kind: 'ember', radius: 0.35, inten: 2 });
        }
        // falling fire-feathers while the phoenix hovers
        if (t > IGNITE + 0.4 && t < diveAt && Math.floor(t * 8) !== Math.floor((t - 1 / 60) * 8)) {
          const fx0 = p.x + (hash(Math.floor(t * 8), 1) - 0.5) * 6;
          c.vfx.shape({ kind: Kind.Feather, x: (k) => fx0 + Math.sin(k * 8) * 0.3, z: p.z + (hash(Math.floor(t * 8), 2) - 0.5) * 3, y: (k) => lerp(5, 0, k), w: 11, h: 4, rot: (k) => Math.sin(k * 8) * 0.7, col: GOLD, col2: RED, life: 1.4, inten: 1.6, alpha: E.fadeOut(0.7) });
        }
        // rebirth: synced to the sim's tick (mem.phoenix flips on the heal)
        const u = c.battle.byId.get(uid);
        if (reborn < 0 && u && u.mem.phoenix) {
          reborn = t;
          if (diveAt > t - 0.3) diveAt = t - 0.3;
          nova(c, uid);
          { const q = c.pos(uid); if (q && epic) { epic.at(q.x, q.z); epic.impact(q.x, q.z, 1, { col: GOLD, col2: RED }); epic.finale(0.8); } }
          attachWings(c, uid);
          cin.dur = t + 1.6;
        }
        if (reborn < 0 && (!u || !u.alive) && t > IGNITE + 0.2) { reborn = t; cin.dur = t + 0.8; }
      },
      draw(c, t, out) {
        const cam = c.cam;
        const p = c.pos(uid) ?? p0;
        // the pillar of phoenix fire
        if (t > IGNITE - 0.05) {
          const k = seg(t, IGNITE - 0.05, IGNITE + 0.15);
          const end = reborn > 0 ? 1 - seg(t, reborn, reborn + 0.5) : 1 - seg(t, diveAt + 0.6, diveAt + 1.2);
          const a = k * end;
          if (a > 0.02) {
            const gx = cam.sx(p.x), gy = cam.sy(p.z);
            // the pillar feeds the bird: it ends just under its body so the firebird reads on top
            const tb = t - (IGNITE + 0.12);
            const hy = yForScreen(cam, p.z, letterH(cam) + 98);
            const birdY = cam.sy(p.z, lerp(0.6, hy, E.out(clamp01(tb / 1.1))));
            const top = reborn < 0 && tb > 0 && t < diveAt ? Math.min(gy - 30, birdY + 18) : 0;
            const H = gy - top;
            const wob = Math.sin(t * 40) * 1.5;
            const d = cam.depth(p.z, 30);
            const W = 24 * a + wob;
            out.add.push({ i: { x: Math.round(gx - H / 2), y: Math.round(gy - H / 2 - W / 2), w: Math.round(H), h: Math.round(W), kind: Kind.Beam, rot: Math.PI / 2, col: [1, 0.62, 0.25, 1], col2: [0.75, 0.12, 0.04, 1], p2: 0.8, depth: d, inten: 0.75, e3: 2 } });
            out.add.push({ i: { x: Math.round(gx - H / 2), y: Math.round(gy - H / 2 - W * 0.22), w: Math.round(H), h: Math.round(W * 0.44), kind: Kind.Beam, rot: Math.PI / 2, col: [1, 0.92, 0.65, 1], col2: [1, 0.55, 0.15, 1], p2: 0.4, depth: d - 0.0005, inten: 0.8, e3: 5 } });
            // licking flame tongues climbing the pillar
            for (let i = 0; i < 7; i++) {
              const ph = (t * 1.4 + i / 7) % 1;
              const y = ph * H * 0.85;
              const fw = (22 - ph * 12) * a;
              out.add.push({ i: { x: Math.round(gx - fw / 2 + Math.sin(i * 2 + t * 6) * 6), y: Math.round(gy - y - fw * 1.6), w: Math.round(fw), h: Math.round(fw * 1.7), kind: Kind.Flame, col: [1, 0.55, 0.18, 1], col2: [0.75, 0.12, 0.04, 1], depth: d - 0.001, inten: 1.0, e3: i * 1.7 } });
            }
            out.add.push({ i: { x: Math.round(gx - 40 * a), y: Math.round(gy - 18 * a), w: Math.round(80 * a), h: Math.round(36 * a), kind: Kind.Glow, col: [1, 0.7, 0.35, 1], col2: [0.8, 0.2, 0.05, 1], p2: 1.4, depth: UNDER_UNITS, inten: 0.9 } });
            out.lights.push({ x: gx, y: gy, z: 50, r: 5 * PPU * a, col: [1, 0.55, 0.3], i: 1.3 * a });
          }
        }
        // the colossal phoenix
        const S = getSheet(c, 'phoenix');
        if (S && t > IGNITE + 0.12) {
          const tb = t - (IGNITE + 0.12);
          const rise = E.out(clamp01(tb / 1.1));
          const dk = reborn > 0 ? 1 : seg(t, diveAt, diveAt + 0.38);
          if (dk < 1) {
            const hy = yForScreen(cam, p.z, letterH(cam) + 98);
            const by = lerp(lerp(0.6, hy, rise), 1, E.in(dk)) + Math.sin(tb * 3) * 0.12;
            const sc = lerp(1, 0.2, E.in(dk));
            const ax = cam.sx(p.x), ay = cam.sy(p.z, by);
            const fr = frameAt(S, 'flap', tb * 0.85, true);
            const fadeIn = clamp01(tb / 0.35);
            const d = cam.depth(p.z, 90);
            // heat halo behind it
            const hw = Math.round(160 * sc * (0.6 + 0.4 * rise));
            out.add.push({ i: { x: Math.round(ax - hw / 2), y: Math.round(ay - hw * 0.4), w: hw, h: Math.round(hw * 0.8), kind: Kind.Glow, col: [1, 0.5, 0.2, 1], col2: [0.5, 0.06, 0.04, 1], p2: 2, depth: d + 0.002, inten: 0.6 * fadeIn } });
            if (fr) drawFrame(out, S, fr, ax, ay, { layer: 'fx', depth: d, scale: sc, col: [1, 1, 1, fadeIn], flash: [1, 0.95, 0.75, Math.max(1 - tb / 0.5, dk * 0.8)], inten: 1.05 });
            out.lights.push({ x: ax, y: cam.sy(p.z), z: by * PPU * HEIGHT, r: 7 * PPU, col: [1, 0.6, 0.3], i: 1.1 * fadeIn });
          }
        }
        // heartbeat glow at the chest during the silence
        if (t < IGNITE) {
          const ch = c.point(uid, 'chest') ?? { ...p, y: 0.9 };
          const g = seg(t, 0.85, IGNITE) * (0.6 + 0.4 * Math.sin(t * 9));
          const w = Math.round(4 + g * 10);
          if (g > 0.05) out.add.push({ i: { x: Math.round(cam.sx(ch.x) - w / 2), y: Math.round(cam.sy(ch.z, ch.y) - w / 2), w, h: w, kind: Kind.Glow, col: [1, 0.4, 0.2, 1], col2: [0.6, 0.05, 0.05, 1], depth: TOP, inten: 1 + g } });
        }
        void u0;
      },
    };
    return cin;
  },
};

function nova(c: FxCtx, uid: number) {
  const p = c.pos(uid);
  if (!p) return;
  const R = 2.3 * 2 * PPU;
  c.dir.flash([1, 0.8, 0.5], 0.25, 0.25);
  c.dir.hitstop(0.08);
  c.dir.slowmo(0.35, 0.55);
  c.dir.shake(8, 0.55);
  c.dir.shock(p.x, p.z, 1.6, 200, 0.6);
  c.dir.ca(1.4, 0.5);
  c.sound('boom', 1, 0.7);
  c.sound('holy', 0.9, 1);
  c.sound('roar', 0.6, 1.2);
  for (let i = 0; i < 3; i++) c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: p.x, z: p.z, y: 0.03, w: E.lerp(20, R * (1 - i * 0.12), E.out), p1: 0.18, p2: E.lerp(0, 1, E.in), col: i ? FLAME : GOLD, col2: RED, life: 0.55 + i * 0.12, delay: i * 0.07, inten: 1.3, e3: i * 3 });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    c.vfx.shape({ kind: Kind.Flame, x: (k) => p.x + Math.cos(a) * 2.2 * E.out(k), z: (k) => p.z + Math.sin(a) * 2.2 * E.out(k), y: 0.4, w: 16, h: 26, col: FLAME, col2: RED, alpha: E.fadeOut(0.5), life: 0.7, inten: 1.1, e3: i });
    c.vfx.shape({ kind: Kind.Feather, x: (k) => p.x + Math.cos(a) * 3.2 * E.out(k), z: (k) => p.z + Math.sin(a) * 3.2 * E.out(k), y: (k) => 1 + Math.sin(k * 3) * 0.8, w: 14, h: 5, rot: -a * GROUND, col: GOLD, col2: RED, alpha: E.fadeOut(0.6), life: 0.9, inten: 1.3 });
  }
  c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z, y: 0.9, w: E.lerp(24, 80, E.out), col: GOLD, col2: RED, alpha: E.fadeOut(0.1), life: 0.3, inten: 0.8 });
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: p.x, z: p.z, y: 0, w: R * 0.9, p1: 14, p2: 1, col: GOLD, col2: CRIMSON, inten: E.lerp(2.4, 0), alpha: E.fadeOut(0.6), life: 2.5, e3: 9.1 });
  c.vfx.burst({ x: p.x, z: p.z, y: 0.6, n: 50, speed: [2, 6], up: [1, 5], life: [0.4, 1], size: [1, 3], colors: [GOLD, FLAME, FLAME, RED], kind: 'ember', gravity: 3, drag: 2, inten: 1.5 });
  c.vfx.light({ x: p.x, z: p.z, y: 1, col: [1, 0.6, 0.3], r: 4, i: E.lerp(1.1, 0), life: 0.7 });
}

export default fx;
// silence unused-import lint for helpers kept for symmetry
void quad;
void ((o: FxOut) => o);
