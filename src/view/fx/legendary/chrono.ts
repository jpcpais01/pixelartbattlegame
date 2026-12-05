/**
 * CHRONO FRACTURE — the world freezes in glass; one heart keeps time.
 *
 * Shot list (real seconds; sim paused until RESUME):
 *  0.00  TOCK. Letterbox. A freeze-wave ripples out from the hero; behind it the
 *        floor frosts to glass, the world drains to cold monochrome, the sky turns
 *        to pewter, dust hangs motionless in the air. A colossal clock dial of
 *        luminous linework (baked) surfaces beneath the whole arena, its rune
 *        numerals glowing gold; its hands jolt and stop.
 *  0.45  title card. Rune glyphs begin orbiting the hero; a golden third hand —
 *        the hero's own time — starts to sweep the dial.
 *  1.00  RESUME (slight fast-forward): every frozen unit stays frozen (sim
 *        timestop) while the hero acts alone at triple speed trailing golden
 *        afterimages; each hit leaves glass cracks frozen on its victim and feeds a
 *        growing orb of stored time above the hero. The clock ticks.
 *  shatter ('chronoShatter' fx, +120 ticks): white flash, hit-stop, slow-mo —
 *        the cracks detonate, the dial splinters, glass shards burst from every
 *        unit and the sky; colour floods back in.
 *  +1.0  afterglow, letterbox out.
 */
import type { LegendaryFx, Cinematic, FxCtx, FxEv } from '../api';
import { E } from '../../vfx';
import {
  Cues, Kind, UNDER_UNITS, PPU, GROUND, HEIGHT, TOP, seg, lerp, clamp01, rgb, hash, quad, line, getSheet, drawFrame,
  sheetAssets, EvWatch, unitFrame, silhouette,
} from './_cineB';

const WHITE = rgb('#ffffff');
const ICE = rgb('#dff8ff');
const CYAN = rgb('#7fe6ff');
const STEEL = rgb('#3a6a8a');
const GOLD = rgb('#ffd36a');
const AMBER = rgb('#ff9a2a');
const HOT = rgb('#ff8a10');

const RESUME = 1.0;
const FAST = 1.3;

interface Live { shatterAt: number; cin: { dur: number } | null; cracks: { uid: number; dx: number; dy: number; s: number; r: number }[] }
const live: Live = { shatterAt: -1, cin: null, cracks: [] };
let clock = 0;

function shatter(c: FxCtx, e: FxEv) {
  live.shatterAt = clock;
  c.dir.flash([0.85, 0.95, 1], 0.3, 0.3);
  c.dir.hitstop(0.12);
  c.dir.slowmo(0.3, 0.55);
  c.dir.shake(8, 0.5);
  c.dir.ca(1.6, 0.5);
  c.sound('ice', 1, 0.5);
  c.sound('boom', 0.9, 0.8);
  c.sound('zap', 0.6, 0.4);
  c.sound('chime', 0.7, 0.35);
  const hero = c.pos(e.u);
  if (hero) c.dir.shock(hero.x, hero.z, 1.8, 220, 0.7);
  // screen-wide fracture lines across the board
  for (let i = 0; i < 3; i++) c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: (hash(i, 3) - 0.5) * 3, z: (hash(i, 4) - 0.5) * 3, y: 0, w: 260 - i * 50, p1: 12, p2: 1, col: ICE, col2: CYAN, inten: E.lerp(1.3, 0), alpha: E.fadeOut(0.4), life: 0.9, e3: i * 5.3 });
  // every crack frozen on a unit detonates
  for (const k of live.cracks) {
    const p = c.pos(k.uid);
    if (!p) continue;
    c.vfx.shape({ kind: Kind.Sparkle, x: p.x, z: p.z, y: 0.9, w: E.lerp(36, 6, E.out), col: WHITE, col2: CYAN, life: 0.25, inten: 1.6 });
  }
  live.cracks = [];
  // glass shards burst from every unit + the dial
  const S = getSheet(c, 'chrono');
  const shards: { x: number; z: number; y: number; vx: number; vz: number; vy: number; r: number; vr: number; f: number }[] = [];
  for (const u of c.battle.units) {
    if (!u.alive) continue;
    const p = c.pos(u.uid);
    if (!p || u.uid === e.u) continue;
    for (let i = 0; i < 6; i++) {
      const a = hash(u.uid * 13 + i, 1) * 6.283;
      const sp = 1.5 + hash(u.uid * 13 + i, 2) * 3;
      shards.push({ x: p.x, z: p.z, y: 0.5 + hash(u.uid + i, 3) * 1, vx: Math.cos(a) * sp, vz: Math.sin(a) * sp * 0.6, vy: 2 + hash(u.uid + i, 4) * 4, r: a, vr: (hash(i, u.uid) - 0.5) * 18, f: (u.uid + i) % 8 });
    }
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.283;
    const R = 3.4 + hash(i, 9) * 0.6;
    shards.push({ x: Math.cos(a) * R, z: Math.sin(a) * R * 0.9, y: 0.1, vx: Math.cos(a) * 2.5, vz: Math.sin(a) * 1.5, vy: 3 + hash(i, 8) * 3, r: a, vr: (hash(i, 7) - 0.5) * 14, f: i % 8 });
  }
  c.vfx.run({
    life: 1.4,
    update(dt) {
      for (const s of shards) {
        s.vy -= 9 * dt;
        s.x += s.vx * dt; s.z += s.vz * dt; s.y += s.vy * dt; s.r += s.vr * dt;
        if (s.y < 0) { s.y = 0; s.vy *= -0.3; s.vx *= 0.5; s.vz *= 0.5; s.vr *= 0.5; }
      }
    },
    draw(out, k) {
      if (!S) return;
      const cam = c.cam;
      for (const s of shards) {
        const fr = S.meta.anims.shard?.[s.f];
        if (!fr) continue;
        drawFrame(out, S, fr, cam.sx(s.x), cam.sy(s.z, s.y), { layer: 'fx', depth: cam.depth(s.z, 60), rot: s.r, col: [1, 1, 1, 1 - E.in(k)], inten: 1.4 });
      }
    },
  });
  c.vfx.burst({ x: hero?.x ?? 0, z: hero?.z ?? 0, y: 1, n: 40, speed: [2, 6], up: [1, 4], life: [0.3, 0.7], size: [1, 2], colors: [WHITE, ICE, CYAN], kind: 'shard', gravity: 6, drag: 1.5, inten: 2 });
  if (live.cin) live.cin.dur = Math.min(live.cin.dur, clock + 1.15);
}

const fx: LegendaryFx = {
  assets: sheetAssets('chrono'),
  fx: { chronoShatter: shatter },
  start(c, e): Cinematic {
    const cue = new Cues();
    const uid = e.u;
    const watch = new EvWatch(c);
    const p0 = c.pos(uid) ?? { x: e.x, z: e.z, y: 0 };
    const echoes: NonNullable<ReturnType<typeof unitFrame>>[] = [];
    let echoT = 0;
    live.shatterAt = -1;
    live.cracks = [];
    clock = 0;
    // dust frozen in the air
    const motes = Array.from({ length: 60 }, (_, i) => ({ x: (hash(i, 1) - 0.5) * 8, z: (hash(i, 2) - 0.5) * 7, y: 0.2 + hash(i, 3) * 2.6, b: hash(i, 4) }));
    const cin: Cinematic = {
      dur: 7,
      update(c, t, dt) {
        clock = t;
        cue.at(t, 0, 'freeze', () => {
          c.dir.simSpeed(0);
          c.dir.letterbox(true);
          c.dir.desat(0.42, 0.45, 20, 0.4);
          c.dir.tint([0.82, 0.92, 1.12], 0.45, 20, 0.4);
          c.dir.darken(0.3, 0.45, 20, 0.4);
          c.dir.sky(rgb('#4a5262'), rgb('#9aa4b0'), rgb('#c8d0d8'), 0, 0.45, 20, 0.4);
          c.dir.zoom(1.35, p0.x, p0.z, 0.35, 0.5, 0.5);
          c.dir.shock(p0.x, p0.z, 1.2, 260, 0.9);
          c.dir.ca(0.6, 0.4);
          c.sound('legendary', 0.8, 1.2);
          c.sound('chime', 0.9, 0.3);
          c.sound('boom', 0.6, 0.35);
          c.sound('ice', 0.6, 0.6);
          c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: p0.x, z: p0.z, y: 0.03, w: E.lerp(10, 520, E.out), p1: 0.05, p2: E.lerp(0, 1, E.in), col: ICE, col2: CYAN, life: 0.9, inten: 2 });
          c.vfx.shape({ kind: Kind.Ring, layer: 'add', x: p0.x, z: p0.z, y: 1, w: E.lerp(20, 300, E.out), p1: 2, p2: E.lerp(0, 1, E.in), col: WHITE, col2: CYAN, life: 0.5, inten: 2 });
        });
        cue.at(t, 0.45, 'title', () => c.dir.title('CHRONO FRACTURE', 'time obeys a single heart', '#9ef0ff', 2.3));
        cue.at(t, RESUME, 'resume', () => {
          c.dir.simSpeed(1);
          c.dir.slowmo(FAST, 3.3);
          c.sound('beam', 0.5, 1.6);
        });
        // the clock ticks (low tocks), quickening near the end
        const per = 0.5;
        if (t > RESUME && live.shatterAt < 0 && Math.floor(t / per) !== Math.floor((t - dt) / per)) c.sound('chime', 0.35, Math.floor(t / per) % 2 ? 0.42 : 0.5);
        // afterimages
        echoT += dt;
        if (echoT > 0.07 && live.shatterAt < 0) {
          echoT = 0;
          const f = unitFrame(c, uid);
          if (f) { echoes.unshift(f); if (echoes.length > 6) echoes.pop(); }
        }
        // hits on frozen enemies leave frozen cracks
        watch.poll(c, (ev) => {
          if (ev.type !== 'dmg' || ev.src !== uid || live.shatterAt >= 0 || ev.tag === 'chronoBurst') return;
          const n = live.cracks.filter((k) => k.uid === ev.u).length;
          if (n >= 5) return;
          live.cracks.push({ uid: ev.u, dx: (hash(live.cracks.length, 2) - 0.5) * 14, dy: -8 - hash(live.cracks.length, 3) * 22, s: 10 + hash(live.cracks.length, 4) * 10, r: hash(live.cracks.length, 5) * 9 });
          const p = c.pos(ev.u);
          if (p) {
            c.vfx.shape({ kind: Kind.Sparkle, x: p.x, z: p.z, y: 0.9, w: E.lerp(20, 5, E.out), col: WHITE, col2: GOLD, life: 0.18, inten: 1.4 });
            c.vfx.burst({ x: p.x, z: p.z, y: 0.9, n: 4, speed: [0.5, 1.5], up: [0, 1], life: [0.5, 1.2], size: [1, 2], colors: [ICE, CYAN], kind: 'shard', drag: 6, inten: 1.6 });
          }
          c.sound('ice', 0.3, 1.4 + n * 0.15);
        });
        // safety if the shatter never comes (hero died / battle ended)
        if (live.shatterAt < 0 && t > 6.0) cin.dur = Math.min(cin.dur, t + 0.6);
        if (live.shatterAt >= 0 && !cue.has('restore')) {
          cue.mark('restore');
          c.dir.desat(0.42, 0.01, 0, 0.5);
          c.dir.tint([0.82, 0.92, 1.12], 0.01, 0, 0.5);
          c.dir.darken(0.3, 0.01, 0, 0.6);
          c.dir.sky(rgb('#4a5262'), rgb('#9aa4b0'), rgb('#c8d0d8'), 0, 0.01, 0.1, 0.6);
        }
      },
      draw(c, t, out) {
        const cam = c.cam;
        const S = getSheet(c, 'chrono');
        const sh = live.shatterAt;
        const alive = sh < 0 ? 1 : 1 - seg(t, sh, sh + 0.25);
        const appear = E.out(seg(t, 0.05, 0.6));
        const a = appear * alive;
        const cx = cam.sx(0), cy = cam.sy(-0.1);
        // frosted glass floor spreading from the hero
        const fr = seg(t, 0, 0.7);
        if (fr > 0.01 && fr < 0.98 && sh < 0) {
          const R = E.out(fr) * 260;
          const hx = cam.sx(p0.x), hy = cam.sy(p0.z);
          out.add.push({ i: { x: Math.round(hx - R), y: Math.round(hy - R * GROUND), w: Math.round(R * 2), h: Math.round(R * 2 * GROUND), kind: Kind.Shock, p1: 0.04, p2: 0.2, col: [0.8, 0.95, 1, 1], col2: [0.4, 0.7, 0.9, 1], depth: UNDER_UNITS + 0.002, inten: 1.4 * (1 - fr), e3: 1.3 } });
        }
        if (S && a > 0.01) {
          const dial = S.meta.anims.dial?.[0];
          if (dial) drawFrame(out, S, dial, cx, cy, { layer: 'add', depth: UNDER_UNITS, inten: 0.62 * a + 0.5 * Math.max(0, 1 - t * 2) });
          // frozen hands (cyan) and the hero's sweeping hand (gold)
          const R = 124;
          const hand = (ang: number, len: number, w: number, col: [number, number, number], inten: number) => {
            const ex = cx + Math.sin(ang) * len, ey = cy - Math.cos(ang) * len * GROUND;
            line(out.add, cx, cy, ex, ey, col, UNDER_UNITS - 0.001, { w, inten: inten * a });
            quad(out.add, ex - 2, ey - 2, 5, 5, col, UNDER_UNITS - 0.001, { kind: Kind.Sparkle, col2: col, inten: inten * a * 1.4 });
          };
          const jolt = t < 0.3 ? Math.sin(t * 60) * 0.05 * (1 - t / 0.3) : 0;
          const spin = sh >= 0 ? (t - sh) * 30 : 0;
          hand(2.1 + jolt + spin, R * 0.5, 3, CYAN, 1.3);
          hand(-0.6 - jolt * 2 - spin * 1.7, R * 0.78, 2, ICE, 1.3);
          if (t > 0.45) hand(-1.2 + (t - 0.45) * 4.2, R * 0.9, 1, GOLD, 2.2);
          // rune glyphs orbiting the hero
          const p = c.pos(uid);
          if (p && sh < 0) {
            const ga = seg(t, 0.4, 0.9);
            for (let i = 0; i < 12; i++) {
              const g = S.meta.anims.glyph?.[i];
              if (!g) continue;
              const ang = (i / 12) * 6.283 + t * 1.3;
              const gx = p.x + Math.cos(ang) * 0.95 * ga, gz = p.z + Math.sin(ang) * 0.6 * ga;
              const gy = 0.9 + Math.sin(ang * 2 + t * 3) * 0.15;
              const front = Math.sin(ang) > 0;
              drawFrame(out, S, g, cam.sx(gx), cam.sy(gz, gy), { layer: 'fx', depth: cam.depth(p.z + (front ? 0.3 : -0.3)), inten: 1.9, col: [1, 1, 1, ga] });
            }
          }
        }
        // the image itself cracks like glass at the shatter
        if (sh >= 0 && t - sh < 0.45) {
          const hp = c.pos(uid) ?? p0;
          const ox = cam.sx(hp.x), oy = cam.sy(hp.z, 1);
          const fade = 1 - (t - sh) / 0.45;
          for (let i = 0; i < 14; i++) {
            let px = ox, py = oy;
            const base = (i / 14) * 6.283 + hash(i, 3) * 0.3;
            for (let j = 0; j < 6; j++) {
              const ang = base + (hash(i * 7 + j, 5) - 0.5) * 0.7;
              const len = 18 + hash(i + j * 3, 6) * 26;
              const nx = px + Math.cos(ang) * len, ny = py + Math.sin(ang) * len;
              line(out.add, px, py, nx, ny, j < 3 ? WHITE : ICE, TOP, { inten: 1.8 * fade, w: j < 2 ? 2 : 1 });
              px = nx; py = ny;
            }
          }
        }
        // golden afterimages fanning behind the hero
        if (sh >= 0 && t - sh > 0.2) echoes.length = 0;
        for (let i = 1; i < echoes.length; i++) {
          const f = echoes[i];
          const k = i / echoes.length;
          silhouette(out, cam, f, [HOT[0] * (1 - k * 0.4), HOT[1] * (1 - k * 0.6), HOT[2]], { dx: (i % 2 ? 1 : -1) * i * 2.5, dy: -i, depthBias: -20 - i, inten: 0.75 - k * 0.5 });
        }
        // the hero burns in colour: warm key light + stored-time orb
        const p = c.pos(uid);
        const u = c.battle.byId.get(uid);
        if (p && sh < 0) {
          out.lights.push({ x: cam.sx(p.x), y: cam.sy(p.z), z: 36, r: 2 * PPU, col: [1, 0.7, 0.3], i: 0.9 });
          // golden outline: the only thing in the world still burning with colour
          const cf = unitFrame(c, uid);
          // (global desat greys everything, so the colours are over-saturated to survive it)
          if (cf) {
            for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) silhouette(out, cam, cf, HOT, { dx: ox, dy: oy, depthBias: -3, inten: 1.3 + Math.sin(t * 10) * 0.15 });
            silhouette(out, cam, cf, HOT, { depthBias: 3, inten: 0.3 + Math.sin(t * 10) * 0.05 });
          }
          const store = (u?.mem.chronoStore ?? 0) as number;
          const s = Math.min(1, store / 2500);
          const w = Math.round(6 + s * 16 + Math.sin(t * 14) * 1.5);
          const oy = cam.sy(p.z, p.y + 2.25);
          if (t > RESUME) {
            out.add.push({ i: { x: Math.round(cam.sx(p.x) - w), y: Math.round(oy - w), w: w * 2, h: w * 2, kind: Kind.Glow, col: [1, 0.85, 0.5, 1], col2: [0.9, 0.45, 0.1, 1], depth: TOP, inten: 1.3 } });
            out.add.push({ i: { x: Math.round(cam.sx(p.x) - w / 2), y: Math.round(oy - w / 2), w, h: w, kind: Kind.Orb, col: [1, 0.95, 0.8, 1], col2: AMBER.concat(1) as [number, number, number, number], depth: TOP, inten: 1.6 } });
          }
        }
        // cracks frozen on struck units
        for (const k of live.cracks) {
          const q = c.pos(k.uid);
          if (!q) continue;
          const sx = cam.sx(q.x) + k.dx, sy = cam.sy(q.z, q.y) + k.dy;
          out.add.push({ i: { x: Math.round(sx - k.s / 2), y: Math.round(sy - k.s / 2), w: Math.round(k.s), h: Math.round(k.s), kind: Kind.Crack, p1: 6, p2: 1, col: [0.95, 1, 1, 1], col2: [0.4, 0.8, 1, 1], depth: cam.depth(q.z, 70), inten: 1.6, e3: k.r } });
        }
        // dust hanging in stopped time
        if (sh < 0) for (const m of motes) {
          const sx = cam.sx(m.x), sy = cam.sy(m.z, m.y);
          quad(out.add, sx, sy, 1, 1, m.b > 0.7 ? ICE : STEEL, cam.depth(m.z, 30), { inten: m.b > 0.7 ? 1.6 : 1 });
        }
        void HEIGHT;
      },
      end() {
        live.cin = null;
        live.cracks = [];
      },
    };
    live.cin = cin;
    return cin;
  },
};

export default fx;
// keep helpers referenced for tree-shaking clarity
void clamp01; void lerp;
