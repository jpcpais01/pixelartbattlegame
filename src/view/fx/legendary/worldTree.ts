/**
 * BLOOM OF THE WORLD TREE — life, roots, warmth.
 *
 * Shot list (real seconds; the sim is paused until RESUME):
 *  0.00  letterbox; the light turns gold-green; the earth beside the hero's team
 *        splits and glows; motes of pollen rise; the camera leans in.
 *  0.35  title card.
 *  0.40  the trunk heaves out of the ground segment by segment (bark with a
 *        glowing heartwood vein), branches fork off, then the canopy swells
 *        and bursts into blossom.
 *  1.50  RESUME. Roots race across the ground toward every enemy (+42 ticks:
 *        damage and root), coiling around their feet while they are bound.
 *  +48t  six blossom pulses: petals rain over the allies, each healing beat a
 *        soft green ring under every ally.
 *  …     the tree sighs, sheds its last petals and sinks back into the earth.
 */
import type { LegendaryFx, FxCtx, LegEv, Cinematic } from '../api';
import { E, type C3, type FxOut } from '../../vfx';
import { CamRig, SimSync, Once, Mood, seg, sstep, lerp, hx, light, foesOf } from './_cineA';
import { Kind, put, h1 } from '../heroes/_kitB';

const BARK = hx('#4a2e1e');
const BARK2 = hx('#2a1810');
const VEIN = hx('#c8ff7a');
const VEIN2 = hx('#3aa04a');
const LEAF = hx('#2e8a3a');
const LEAF2 = hx('#123a1e');
const LEAF3 = hx('#5ab84a');
const BLOOM = hx('#ffb8d8');
const BLOOM2 = hx('#ff6aa8');
const GOLD = hx('#fff0a8');
const ROOT_TICK = 42;
const HEAL0 = 48;

interface Branch { y: number; ang: number; len: number; k0: number }

function start(c: FxCtx, e: LegEv): Cinematic {
  const X = e.x, Z = e.z;
  const cam = new CamRig(c);
  const sim = new SimSync(c, e);
  const once = new Once();
  const late = sim.ticks > 0;
  const T_GROW = late ? 0.05 : 0.4, T_FULL = late ? 0.5 : 1.35, T_RESUME = late ? 0.55 : 1.5;
  const TRUNK = 4.2; // world units tall
  const branches: Branch[] = [];
  for (let i = 0; i < 7; i++) branches.push({ y: 2.0 + i * 0.32, ang: (i % 2 ? 1 : -1) * (0.5 + h1(i * 3.1) * 0.6), len: 34 + h1(i * 7) * 26, k0: 0.45 + i * 0.07 });
  const blossoms: { dx: number; dy: number; r: number; k0: number }[] = [];
  for (let i = 0; i < 40; i++) {
    const a = h1(i * 1.7) * Math.PI * 2, r = Math.sqrt(h1(i * 2.9));
    blossoms.push({ dx: Math.cos(a) * r * 1.6, dy: Math.sin(a) * r * 0.9, r: 3 + h1(i * 5.3) * 4, k0: h1(i * 9.1) });
  }
  let sink = -1; // when the tree starts to go
  const mood = new Mood(c, { darken: 0.2, tint: [1.04, 1.06, 0.9], sky: [hx('#8ad0a0'), hx('#ffe8b0'), hx('#fff4e0'), 0.15] }, 0.6);

  c.dir.letterbox(true);
  sim.set(0);
  c.sound('quake', 0.6, 0.7);
  c.sound('holy', 0.4, 0.6);
  c.dir.shake(1.5, 1.2);
  c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: X, z: Z, y: 0.02, w: 150, p1: 10, p2: 1, col: VEIN, col2: VEIN2, inten: E.lerp(0.4, 1.3), alpha: E.fadeOut(0.3), life: 5, e3: X * 3 + Z });

  const growK = (t: number) => sstep(seg(t, T_GROW, T_FULL));
  const sinkK = (t: number) => (sink < 0 ? 0 : sstep(seg(t, sink, sink + 1.1)));

  const cine: Cinematic = {
    dur: 9,
    update(c, t, dt) {
      sim.update(dt);
      mood.update(t);
      once.at('title', t > (late ? 0.1 : 0.35), () => c.dir.title('BLOOM OF THE WORLD TREE', 'the old roots wake', '#c8ff9a', 2.3));
      once.at('crown', t > T_FULL, () => {
        c.sound('chime', 0.6, 0.7);
        c.sound('heal', 0.5, 0.8);
        c.vfx.burst({ x: X, z: Z, y: TRUNK + 0.6, n: 40, speed: [0.5, 2.5], up: [-0.5, 1.5], life: [1, 1.8], size: [2, 3], colors: [BLOOM, BLOOM2, GOLD], kind: 'petal', gravity: 1, additive: false, radius: 1.2 });
        c.vfx.shape({ kind: Kind.Glow, x: X, z: Z + 0.05, y: TRUNK + 0.5, w: E.lerp(40, 220, E.out), col: GOLD, col2: LEAF, alpha: E.fadeOut(0.2), life: 0.6, inten: 0.6 });
      });
      once.at('resume', t > T_RESUME, () => sim.set(1));
      // pollen while growing
      if (t > T_GROW && t < T_FULL + 0.3 && Math.random() < 0.7) c.vfx.burst({ x: X + (Math.random() - 0.5) * 2, z: Z + (Math.random() - 0.5) * 1.2, y: 0.1, n: 1, speed: [0, 0.2], up: [0.8, 1.6], life: [0.8, 1.2], size: [1, 1], colors: [GOLD, VEIN], kind: 'glow', inten: 1.4 });
      once.at('roots', sim.ticks >= ROOT_TICK - 6, () => roots(c, X, Z, e.u));
      for (let i = 0; i < 6; i++) once.at('heal' + i, sim.ticks >= HEAL0 + i * 15, () => bloomPulse(c, X, Z, e.u, i));
      once.at('sink', sim.ticks >= HEAL0 + 80 || c.battle.winner !== null && t > T_RESUME + 0.8, () => { sink = t; mood.release(1.2); c.sound('quake', 0.35, 1.2); });
      once.at('lbOut', sink > 0 && t > sink + 0.5, () => c.dir.letterbox(false));
      if (sink > 0 && t > sink + 1.2) cine.dur = Math.min(cine.dur, t + 0.05);
      // camera: lean toward the tree while it grows, then settle back over the field
      const lean = sstep(seg(t, 0, 0.6)) * (1 - sstep(seg(t, T_RESUME, T_RESUME + 0.8)));
      cam.zoom(1 + 0.1 * lean, lerp(0, X, 0.6), Z);
      cam.pan(0, -1.2 * sstep(seg(t, T_GROW, T_FULL)) * (1 - sstep(seg(t, T_RESUME, T_RESUME + 0.9))));
      if (t > cine.dur - 0.05) cam.release();
    },
    draw(c, t, out) {
      const g = growK(t) * (1 - sinkK(t));
      if (g <= 0.001) return;
      drawTree(c, out, X, Z, t, g, TRUNK, branches, blossoms, sinkK(t));
      light(c, out, X, Z, TRUNK * g, GOLD, 4, 0.6 * g);
    },
  };
  return cine;
}

function drawTree(c: FxCtx, out: FxOut, X: number, Z: number, t: number, g: number, H: number, branches: Branch[], blossoms: { dx: number; dy: number; r: number; k0: number }[], gone: number) {
  const h = H * g;
  const sway = Math.sin(t * 1.3) * 0.05;
  // trunk: stacked segments tapering upward, with the heartwood vein glowing through
  const N = 9;
  for (let i = 0; i < N; i++) {
    const k0 = i / N, k1 = (i + 1) / N;
    const y0 = h * k0, y1 = h * k1;
    if (y1 - y0 < 0.02) continue;
    const w = lerp(46, 20, k0);
    const xs = X + sway * k0 * k0 * 3;
    put(out, 'fx', Kind.Beam, xs, Z, (y0 + y1) / 2, (y1 - y0) * 30 * 0.82 + 3, w, BARK, BARK2, { rot: Math.PI / 2, p2: 0.7, inten: 1.0, bias: 20, e3: i });
    put(out, 'add', Kind.Beam, xs + 0.03, Z + 0.01, (y0 + y1) / 2, (y1 - y0) * 30 * 0.82 + 2, 3, VEIN, VEIN2, { rot: Math.PI / 2, p2: 0.8, a: 0.35, inten: 0.9, bias: 21 });
  }
  // flared roots at the base
  for (const s of [-1, 1]) put(out, 'fx', Kind.Beam, X + s * 0.45, Z + 0.02, 0.15, 30 * g, 10, BARK, BARK2, { rot: s * 0.35, p2: 0.6, inten: 1, bias: 22 });
  // branches
  for (const b of branches) {
    const k = seg(g, b.k0, b.k0 + 0.25);
    if (k <= 0 || b.y > h) continue;
    const L = b.len * k;
    const ax = X + sway * 2 + (Math.cos(b.ang - Math.PI / 2) * L) / 60;
    const ay = b.y * g + (L / 60) * 0.8;
    put(out, 'fx', Kind.Beam, ax, Z, ay, L, 6, BARK, BARK2, { rot: -Math.PI / 2 + b.ang, p2: 0.6, inten: 1, bias: 19 });
  }
  // canopy: layered leaf masses, then blossoms
  const ck = seg(g, 0.55, 1);
  if (ck > 0) {
    const cy = h + 0.4, cs = sstep(ck);
    const masses: [number, number, number, C3][] = [[-1.1, -0.2, 66, LEAF2], [1.1, -0.2, 66, LEAF2], [0, 0.4, 92, LEAF2], [-0.8, 0.3, 58, LEAF], [0.8, 0.3, 58, LEAF], [-0.3, -0.1, 70, LEAF], [0.4, 0.05, 66, LEAF], [-0.2, 0.7, 50, LEAF3], [0.5, 0.55, 40, LEAF3], [-0.7, 0.05, 36, LEAF3]];
    masses.forEach(([dx, dy, w, col], i) => {
      const ww = w * cs * (1 + Math.sin(t * 1.7 + i) * 0.03);
      put(out, 'fx', Kind.Orb, X + dx * cs + sway * 3, Z + 0.01 * i, cy + dy * cs, ww, ww * 0.72, col, LEAF2, { inten: 0.8, bias: 30 + i });
    });
    put(out, 'add', Kind.Glow, X, Z + 0.1, cy + 0.2, 220 * cs, 150 * cs, GOLD, LEAF, { p1: 1.6, a: 0.12, inten: 0.4, bias: 40 });
    for (let i = 0; i < blossoms.length; i++) {
      const bl = blossoms[i];
      const bk = seg(ck, 0.4 + bl.k0 * 0.5, 0.6 + bl.k0 * 0.5);
      if (bk <= 0) continue;
      const fall = gone * (1 + h1(i) * 2);
      put(out, 'fx', Kind.Petal, X + bl.dx * cs + sway * 3, Z + 0.12, cy + bl.dy * cs - fall, bl.r * 2 * bk, bl.r * 1.4 * bk, i % 3 ? BLOOM : GOLD, BLOOM2, { rot: i + t * 0.3, inten: 1.2, bias: 45 });
    }
    // falling petals while the tree stands
    if (Math.random() < 0.4 * ck) c.vfx.burst({ x: X + (Math.random() - 0.5) * 3, z: Z + (Math.random() - 0.5) * 1, y: cy, n: 1, speed: [0.2, 0.6], up: [-0.6, -0.2], life: [1.4, 2], size: [2, 3], colors: [BLOOM, BLOOM2], kind: 'petal', gravity: 0.3, additive: false, swirl: 1 });
  }
}

/** roots race along the ground from the tree to every enemy, then coil around them */
function roots(c: FxCtx, X: number, Z: number, uid: number) {
  c.sound('quake', 0.7, 0.9);
  c.dir.shake(3, 0.4);
  for (const f of foesOf(c, uid)) {
    const len = Math.hypot(f.x - X, (f.z - Z) * 0.766);
    const ang = Math.atan2((f.z - Z) * 0.766, f.x - X);
    const d = len * 0.04;
    c.vfx.shape({ kind: Kind.Beam, layer: 'fx', x: (k) => X + (f.x - X) * 0.5 * sstep(Math.min(1, k * 3)), z: (k) => Z + (f.z - Z) * 0.5 * sstep(Math.min(1, k * 3)), y: 0.05, w: (k) => len * 30 * sstep(Math.min(1, k * 3)), h: 8, rot: ang, p2: 0.9, col: BARK, col2: BARK2, alpha: E.fadeOut(0.75), life: 2.6, delay: d, inten: 1 });
    c.vfx.shape({ kind: Kind.Lightning, x: (X + f.x) / 2, z: (Z + f.z) / 2 + 0.01, y: 0.08, w: len * 30, h: 10, rot: ang, p1: 2, col: VEIN, col2: VEIN2, alpha: E.fadeOut(0.3), life: 0.5, delay: d + 0.15, inten: 1.2, e3: f.x * 7 + f.z });
    c.vfx.shape({ kind: Kind.Ring, follow: f.uid, x: 0, z: 0.02, y: (k) => 0.15 + 0.5 * Math.abs(Math.sin(k * 9)), w: 30, h: 10, p1: 1.4, col: BARK, col2: VEIN2, layer: 'fx', alpha: E.fadeInOut(0.1, 0.85), life: 2.1, delay: d + 0.2, inten: 1 });
    c.vfx.burst({ x: f.x, z: f.z, y: 0.1, n: 6, speed: [0.5, 1.5], up: [1, 2.5], life: [0.4, 0.7], size: [1, 3], colors: [[0.45, 0.32, 0.22], [0.3, 0.22, 0.16]], kind: 'shard', gravity: 9, additive: false, delay: d + 0.2 });
  }
}

function bloomPulse(c: FxCtx, X: number, Z: number, uid: number, i: number) {
  const tm = c.team(uid);
  c.sound('heal', 0.25, 1.1 + i * 0.06);
  for (const a of c.battle.units) {
    if (!a.alive || a.team !== tm) continue;
    c.vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, follow: a.uid, x: 0, z: 0, y: 0.03, w: E.lerp(10, 44, E.out), p1: 0.2, p2: E.lerp(0, 1, E.in), col: VEIN, col2: VEIN2, life: 0.5, inten: 1.0 });
    c.vfx.burst({ x: a.x, z: a.z, y: 2.2, n: 3, speed: [0, 0.3], up: [-1, -0.5], life: [0.8, 1.2], size: [2, 3], colors: [BLOOM, BLOOM2, GOLD], kind: 'petal', gravity: 0.5, additive: false, radius: 0.5 });
  }
  void X; void Z;
}

const fx: LegendaryFx = { start };
export default fx;
