/**
 * Visuals for the augment triggers that have no older shared effect (the rest
 * live with the shared named fx in ./common.ts). Small, readable moments: an
 * augment proc should be noticed without competing with the heroes' own kits.
 */
import { Kind } from '../../render/renderer';
import { GROUND } from '../../render/proj';
import { E, hexc, mixc, type C3 } from '../vfx';
import type { FxCtx, FxEv, P3 } from './api';

const WHITE: C3 = [1, 1, 1];
const STONE: C3 = hexc('#c8c0b0');
const STONE2: C3 = hexc('#6a6258');
const RUNE: C3 = hexc('#9ef6ff');
const RUNE2: C3 = hexc('#3a6cff');
const WARM: C3 = hexc('#ffc070');
const WARM2: C3 = hexc('#c8501a');
const MANA: C3 = hexc('#6ad0ff');
const MANA2: C3 = hexc('#2a4ac8');
const VIOLET: C3 = hexc('#b48aff');
const VIOLET2: C3 = hexc('#3a1a6a');
const RED: C3 = hexc('#ff5a4a');
const RED2: C3 = hexc('#8a1a1a');
const SAND: C3 = hexc('#ffe09a');
const SAND2: C3 = hexc('#b07a2a');
const FEATHER: C3 = hexc('#f4f0ff');

const chest = (c: FxCtx, uid: number): P3 | null => c.point(uid, 'chest') ?? (c.pos(uid) ? { ...c.pos(uid)!, y: c.pos(uid)!.y + 0.9 } : null);

function beamBetween(c: FxCtx, a: P3, b: P3, col: C3, col2: C3, h: number, life: number, kind = Kind.Beam) {
  const dx = b.x - a.x, dy = (b.z - a.z) * GROUND - (b.y - a.y) * 0.82;
  c.vfx.shape({ kind, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, y: (a.y + b.y) / 2, w: Math.hypot(dx, dy) * 30 + 4, h, rot: Math.atan2(dy, dx), p1: 1, p2: 0.6, col, col2, alpha: E.fadeOut(0.3), life, e3: a.x * 5 + b.z });
}

export const AUG_FX: Record<string, (c: FxCtx, e: FxEv) => void> = {
  /** Cairnstone: stones circle up from the ground and lock into a ward */
  augCairn(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    c.vfx.shape({ kind: Kind.Runes, follow: e.u, flat: true, x: 0, z: 0.01, y: 0.03, w: E.lerp(20, 40, E.out), p1: 1, p2: 3, col: STONE, col2: STONE2, alpha: E.fadeOut(0.5), life: 0.7, inten: 0.9 });
    c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.1, n: 8, speed: [0, 0.2], up: [1.5, 2.5], life: [0.4, 0.6], size: [2, 3], colors: [STONE, STONE2], kind: 'shard', gravity: 6, additive: false, radius: 0.45 });
    c.sound('quake', 0.25, 1.6);
  },
  /** Resonance: a rune ring that grows a step with every cast */
  augResonance(c, e) {
    const n = Math.min(6, e.data.n ?? 1);
    c.vfx.shape({ kind: Kind.Runes, follow: e.u, flat: true, x: 0, z: 0.01, y: 0.03, w: E.lerp(16, 26 + n * 4, E.out), p1: 2, p2: 2, col: RUNE, col2: RUNE2, alpha: E.fadeOut(0.5), life: 0.6, inten: 1 });
    c.sound('chime', 0.25, 1 + n * 0.08);
  },
  /** Momentum at full stacks: red speed streaks off the hero */
  augMomentum(c, e) {
    const p = chest(c, e.u);
    if (!p) return;
    for (let i = 0; i < 3; i++) c.vfx.shape({ kind: Kind.Beam, follow: e.u, x: -0.3 + i * 0.3, z: 0.02, y: (k) => 0.4 + i * 0.25 + k * 0.6, w: 14, h: 3, rot: Math.PI / 2, p2: 0.5, col: RED, col2: RED2, alpha: E.fadeOut(0.3), life: 0.35, delay: i * 0.04 });
    c.sound('whoosh', 0.25, 1.6);
  },
  /** Lantern Ward: a warm thread of light to the ally and a paper-lantern glow around them */
  augLantern(c, e) {
    const a = chest(c, e.u), b = chest(c, e.target);
    if (!a || !b) return;
    beamBetween(c, a, b, WARM, WARM2, 4, 0.35);
    c.vfx.shape({ kind: Kind.Orb, follow: e.target, x: 0, z: 0.03, y: 0.85, w: E.lerp(24, 44, E.outBack), col: WARM, col2: WARM2, alpha: E.fadeInOut(0.1, 0.5), life: 0.6, inten: 0.3 });
    c.vfx.burst({ follow: e.target, x: 0, z: 0, y: 0.8, n: 6, speed: [0.2, 0.6], up: [0.4, 1], life: [0.4, 0.7], size: [1, 2], colors: [WHITE, WARM, WARM2], kind: 'ember', radius: 0.3 });
    c.sound('shield', 0.3, 1.2);
  },
  /** Featherstep: the hero blurs aside (afterimage + feathers) and the blow passes through */
  augFeather(c, e) {
    const p = chest(c, e.u);
    if (!p) return;
    c.vfx.shape({ kind: Kind.Glow, x: p.x, z: p.z + 0.03, y: p.y, w: E.lerp(20, 36, E.out), h: E.lerp(36, 50, E.out), col: FEATHER, col2: VIOLET, alpha: E.fadeOut(0.1), life: 0.25, inten: 0.6 });
    c.vfx.burst({ x: p.x, z: p.z, y: p.y, n: 5, speed: [0.6, 1.4], up: [0.2, 0.8], life: [0.5, 0.9], size: [2, 3], colors: [FEATHER, hexc('#c8c0e8')], kind: 'petal', gravity: 0.6, additive: false });
    c.sound('whoosh', 0.35, 1.8);
  },
  /** Echo Strike: a second, ghostly cut */
  augEcho(c, e) {
    const t = chest(c, e.target);
    if (!t) return;
    const [a] = c.colors(e.u);
    c.vfx.shape({ kind: Kind.Slash, x: t.x, z: t.z, y: t.y, w: 30, rot: 2.5, p1: E.lerp(0, 1, E.out), p2: 2.4, e0: 0.32, col: WHITE, col2: mixc(a, VIOLET, 0.5), life: 0.16, delay: 0.05 });
    c.sound('slash', 0.4, 1.4);
  },
  /** Brimming Chalice: mana wells back up in a blue fountain */
  augChalice(c, e) {
    c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 0.2, n: 12, speed: [0, 0.3], up: [1.6, 3], life: [0.4, 0.7], size: [1, 2], colors: [WHITE, MANA, MANA2], kind: 'star', radius: 0.35 });
    c.vfx.shape({ kind: Kind.Ring, follow: e.u, flat: true, x: 0, z: 0, y: 0.03, w: E.lerp(16, 38, E.out), p1: 1, col: MANA, col2: MANA2, alpha: E.fadeOut(0.4), life: 0.5, inten: 1 });
    c.sound('powerup', 0.25, 1.5);
  },
  /** Soul Lantern: a wisp carries the stolen life to the hurt ally */
  augSoul(c, e) {
    const a = chest(c, e.u), b = chest(c, e.target);
    if (!a || !b) return;
    c.vfx.shape({ kind: Kind.Orb, x: (k) => a.x + (b.x - a.x) * E.inOut(k), z: (k) => a.z + (b.z - a.z) * E.inOut(k), y: (k) => a.y + (b.y - a.y) * k + Math.sin(k * Math.PI) * 0.8, w: 8, col: hexc('#9affc8'), col2: hexc('#2a8a5a'), life: 0.45, inten: 1.4 });
    c.vfx.shape({ kind: Kind.Glow, follow: e.target, x: 0, z: 0.03, y: 0.9, w: E.lerp(16, 30, E.out), col: hexc('#9affc8'), col2: hexc('#2a8a5a'), alpha: E.fadeOut(0.2), life: 0.3, delay: 0.42, inten: 0.6 });
  },
  /** Shadowstep: sink into shadow here... */
  augShadowOut(c, e) {
    c.vfx.burst({ x: e.x, z: e.z, y: 0.5, n: 14, speed: [0.3, 1.2], up: [0.3, 1.2], life: [0.35, 0.7], size: [3, 6], colors: [VIOLET2, hexc('#1a1028')], kind: 'smoke', additive: false, radius: 0.3 });
    c.vfx.shape({ kind: Kind.Ring, flat: true, x: e.x, z: e.z, y: 0.03, w: E.lerp(36, 10, E.in), p1: 1.2, col: VIOLET, col2: VIOLET2, alpha: E.fadeOut(0.5), life: 0.3, inten: 1 });
    c.sound('blink', 0.4, 0.9);
  },
  /** ...and rise behind the prey */
  augShadowIn(c, e) {
    c.vfx.burst({ x: e.x, z: e.z, y: 0.6, n: 12, speed: [0.5, 1.5], up: [0.2, 1], life: [0.3, 0.6], size: [3, 5], colors: [VIOLET2, hexc('#1a1028')], kind: 'smoke', additive: false, radius: 0.2 });
    c.vfx.shape({ kind: Kind.Glow, x: e.x, z: e.z + 0.03, y: 0.9, w: E.lerp(14, 36, E.out), col: VIOLET, col2: VIOLET2, alpha: E.fadeOut(0.2), life: 0.3, inten: 0.8 });
  },
  /** Mirror Ward: a hexagonal pane flashes up and the spell comes back */
  augMirror(c, e) {
    const a = chest(c, e.u), b = chest(c, e.target);
    if (!a) return;
    c.vfx.shape({ kind: Kind.Orb, follow: e.u, x: 0, z: 0.04, y: 0.9, w: E.lerp(30, 46, E.outBack), col: hexc('#e8f4ff'), col2: hexc('#6a8cc8'), alpha: E.fadeInOut(0.05, 0.4), life: 0.4, inten: 0.4 });
    c.vfx.shape({ kind: Kind.Sparkle, follow: e.u, x: 0.2, z: 0.05, y: 1.3, w: E.lerp(8, 22, E.outBack), rot: 0.4, col: WHITE, col2: hexc('#9fb8ff'), alpha: E.fadeOut(0.4), life: 0.35, inten: 1.4 });
    if (b) beamBetween(c, a, b, hexc('#e8f4ff'), hexc('#6a8cc8'), 5, 0.25);
    c.sound('shield', 0.4, 1.6);
    c.sound('crit', 0.25, 1.8);
  },
  /** Mirror Rite: the spell's sigil echoes */
  augRite(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    const [a, b] = c.colors(e.u);
    c.vfx.shape({ kind: Kind.Runes, layer: 'add', flat: true, x: p.x, z: p.z, y: 0.03, w: E.lerp(30, 50, E.out), p1: -2.2, p2: 4, col: mixc(a, WHITE, 0.3), col2: b, alpha: E.fadeOut(0.5), life: 0.6 });
    c.vfx.burst({ x: p.x, z: p.z, y: 0.2, n: 12, speed: [0, 0.2], up: [1.5, 3], life: [0.4, 0.7], size: [1, 2], colors: [WHITE, a, b], kind: 'star', radius: 0.5 });
    c.sound('chime', 0.4, 1.35);
  },
  /** Skyfall Heart: a shooting star streaks down onto the target */
  augSkyfall(c, e) {
    const t = c.pos(e.target);
    if (!t) return;
    const sx = (e.data.i ?? 0) % 2 ? -1 : 1;
    c.vfx.shape({ kind: Kind.Orb, x: (k) => t.x + sx * 2.2 * (1 - k), z: t.z, y: (k) => 5 * (1 - k) + 0.4, w: 10, col: WHITE, col2: hexc('#9ef6ff'), life: 0.2, inten: 1.6 });
    c.vfx.shape({ kind: Kind.Beam, x: t.x + sx * 1.1, z: t.z, y: 2.7, w: 150, h: E.lerp(6, 1, E.out), rot: Math.atan2(5 * 0.82, sx * 2.2), p2: 0.5, col: WHITE, col2: hexc('#5ac8ff'), alpha: E.fadeOut(0.3), life: 0.32, inten: 1.3 });
    c.vfx.burst({ x: t.x, z: t.z, y: 0.4, n: 10, speed: [1, 3], up: [0.5, 2.5], life: [0.25, 0.5], size: [1, 2], colors: [WHITE, hexc('#9ef6ff'), hexc('#3a6cff')], kind: 'star', gravity: 3, delay: 0.18 });
    c.vfx.light({ x: t.x, z: t.z, y: 0.8, col: hexc('#9ef6ff'), r: 2.2, i: E.lerp(1.8, 0), life: 0.3 });
    c.sound('zap', 0.35, 1.6);
  },
  /** Hourglass of Ash: a ring of golden sand runs backward and the wounds close */
  augHourglass(c, e) {
    const p = c.pos(e.u);
    if (!p) return;
    c.vfx.shape({ kind: Kind.Runes, follow: e.u, flat: true, x: 0, z: 0.01, y: 0.03, w: E.lerp(50, 26, E.out), p1: -4, p2: 3, col: SAND, col2: SAND2, alpha: E.fadeOut(0.6), life: 0.9, inten: 1.2 });
    c.vfx.shape({ kind: Kind.Vortex, follow: e.u, x: 0, z: 0.03, y: 0.9, w: E.lerp(54, 20, E.in), p1: -3, p2: 4, col: SAND, col2: SAND2, alpha: E.fadeInOut(0.1, 0.6), life: 0.7, inten: 0.9 });
    c.vfx.burst({ follow: e.u, x: 0, z: 0, y: 1.4, n: 18, speed: [0, 0.2], up: [-2.5, -1.2], life: [0.4, 0.7], size: [1, 1], colors: [WHITE, SAND, SAND2], kind: 'glow', radius: 0.6, inten: 1.6 });
    c.dir.desat(0.25, 0.05, 0.15, 0.3);
    c.sound('chime', 0.5, 0.7);
    c.sound('holy', 0.35, 1.5);
  },
};
