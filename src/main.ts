// Temporary engine test scene (replaced by the game boot once systems land).
import { Renderer, Kind, type DrawItem } from './render/renderer';
import { loadSheets, sheet, frameOf, dirFor } from './render/sprites';
import { Cam, PPU, GROUND } from './render/proj';

const canvas = document.getElementById('gl') as HTMLCanvasElement;
document.body.style.cssText = 'margin:0;background:#000;overflow:hidden';
const r = new Renderer(canvas);
const cam = new Cam();
function resize() {
  r.resize(innerWidth, innerHeight, devicePixelRatio || 1);
  cam.iw = r.iw;
  cam.ih = r.ih;
}
resize();
addEventListener('resize', resize);

await loadSheets(r.gl, ['garrick']);
const sh = sheet('garrick');

const HEX_W = 1.1, ROW_H = 0.953;
const units = Array.from({ length: 8 }, (_, i) => ({ col: i % 7, row: i < 4 ? 1 + (i % 2) : 5 + (i % 2), anim: ['idle', 'run', 'attack', 'cast', 'special', 'hit', 'death', 'victory'][i], ph: i * 0.13 }));

let last = performance.now();
const w = window as unknown as { __manual?: boolean; __frame?: (dt: number) => void };
function frame(dt: number) {
  r.time += dt;
  const T = r.time;
  const geo: DrawItem[] = [], fx: DrawItem[] = [], add: DrawItem[] = [];
  // board hexes
  for (let row = 0; row < 8; row++) for (let col = 0; col < 7; col++) {
    const x = (col + (row % 2) * 0.5 - 3.25) * HEX_W, z = (row - 3.5) * ROW_H;
    const sx = Math.round(cam.sx(x)), sy = Math.round(cam.sy(z));
    const hw = HEX_W * PPU * 0.5 - 1, hh = HEX_W * PPU * 0.5 * GROUND * 1.1;
    const mine = row >= 4;
    geo.push({ i: { x: sx - hw, y: sy - hh, w: hw * 2, h: hh * 2, kind: Kind.Disc, p1: 2, col: mine ? [0.36, 0.42, 0.5, 1] : [0.46, 0.38, 0.42, 1], col2: [0.2, 0.22, 0.3, 1], depth: 0.99 } });
  }
  // units
  const list = units.map((u) => ({ ...u, x: (u.col + (u.row % 2) * 0.5 - 3.25) * HEX_W, z: (u.row - 3.5) * ROW_H })).sort((a, b) => a.z - b.z);
  for (const u of list) {
    const ang = T * 0.4 + u.ph * 6;
    const { d, flip } = dirFor(Math.sin(ang), Math.cos(ang));
    const a = sh.meta.anims[u.anim];
    const dur = a.loop ? 0.8 : 1.0;
    const fr = frameOf(sh.meta, u.anim, d, ((T + u.ph) / dur) % 1);
    const sx = Math.round(cam.sx(u.x)), sy = Math.round(cam.sy(u.z));
    // blob shadow
    geo.push({ i: { x: sx - 11, y: sy - 4, w: 22, h: 8, kind: Kind.Disc, col: [0.1, 0.1, 0.16, 0.6], depth: 0.985 } });
    const ox = flip ? -(fr[2] + fr[4]) : fr[4];
    geo.push({ tex: sh.color, ntex: sh.nrm, i: { x: sx + ox, y: sy + fr[5], w: fr[2], h: fr[3], u: fr[0], v: fr[1], uw: fr[2], vh: fr[3], flip, depth: cam.depth(u.z) } });
  }
  // effects
  const cx = cam.sx(0), cy = cam.sy(0);
  add.push({ i: { x: cx - 40, y: cy - 30, w: 80, h: 60, kind: Kind.Runes, p1: 1, p2: 6, col: [1, 0.8, 0.3, 1], col2: [0.9, 0.5, 0.2, 1], inten: 1.6, depth: 0.95 } });
  add.push({ i: { x: cx - 16 + Math.sin(T) * 60, y: cy - 60, w: 32, h: 32, kind: Kind.Glow, col: [1, 0.6, 0.2, 1], col2: [0.8, 0.2, 0.1, 1], inten: 2.2, depth: 0.1 } });
  add.push({ i: { x: cx - 30, y: cy + 40, w: 60, h: 60, kind: Kind.Slash, p1: (T * 1.2) % 1, p2: 2.6, col: [0.6, 0.85, 1, 1], col2: [0.2, 0.4, 1, 1], inten: 2, rot: -0.6, depth: 0.1 } });
  add.push({ i: { x: cx - 70, y: cy - 110, w: 140, h: 10, kind: Kind.Lightning, p1: 2, col: [0.6, 0.85, 1, 1], col2: [0.3, 0.4, 1, 1], inten: 2, e3: 3, depth: 0.1 } });
  add.push({ i: { x: cx + 60, y: cy - 20, w: 20, h: 30, kind: Kind.Flame, col: [1, 0.7, 0.2, 1], col2: [0.9, 0.2, 0.1, 1], inten: 1.8, depth: 0.1 } });
  // lights
  r.lights = [
    { x: cx + Math.sin(T) * 60, y: cy - 44, z: 30, r: 110, col: [1, 0.55, 0.2], i: 1.4 },
    { x: cx + 70, y: cy, z: 20, r: 70, col: [1, 0.5, 0.15], i: 1.2 },
    { x: cx, y: cy, z: 10, r: 90, col: [1, 0.85, 0.4], i: 0.6 },
  ];
  r.post.amb = [0.82, 0.78, 0.9];
  r.render(geo, fx, add, []);
}
w.__frame = frame;
function loop(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!w.__manual) frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
