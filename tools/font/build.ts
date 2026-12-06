/**
 * Builds the UI pixel fonts from tools/font/glyphs.ts into public/fonts/.
 *
 *   npx tsx tools/font/build.ts
 *
 * One glyph pixel = 100 font units, unitsPerEm 1000, so `font-size: 10px`
 * renders 1 glyph pixel per CSS px (use multiples for crisp scaling). Pixel
 * outlines are traced into proper contours (no overlapping squares) so the
 * glyphs rasterize without seams.
 */
import opentype from 'opentype.js';
import { writeFileSync, mkdirSync } from 'node:fs';
import { REGULAR, BOLD, MINI, type Glyph } from './glyphs';
import { RUNE, sheared, TRACK as RUNE_TRACK, SPACE as RUNE_SPACE } from './rune';

const PX = 100;

/** trace the boundary of a pixel set into closed contours (y up, font units) */
function trace(g: Glyph, baseRow: number): [number, number][][] {
  const h = g.length, w = Math.max(...g.map((r) => r.length));
  const on = (x: number, y: number) => y >= 0 && y < h && x >= 0 && x < w && g[y][x] === '#';
  // directed edges keyed by start vertex; vertices in grid coords (x right, y down)
  const edges = new Map<string, [number, number][]>();
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    const k = `${x0},${y0}`;
    if (!edges.has(k)) edges.set(k, []);
    edges.get(k)!.push([x1, y1]);
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!on(x, y)) continue;
    // keep ink on the right-hand side when walking (in y-down space)
    if (!on(x, y - 1)) add(x, y, x + 1, y);
    if (!on(x + 1, y)) add(x + 1, y, x + 1, y + 1);
    if (!on(x, y + 1)) add(x + 1, y + 1, x, y + 1);
    if (!on(x - 1, y)) add(x, y + 1, x, y);
  }
  const loops: [number, number][][] = [];
  while (edges.size) {
    const startKey = edges.keys().next().value as string;
    const [sx, sy] = startKey.split(',').map(Number);
    const loop: [number, number][] = [[sx, sy]];
    let cx = sx, cy = sy, px = sx, py = sy - 1;
    for (let guard = 0; guard < 10000; guard++) {
      const k = `${cx},${cy}`;
      const outs = edges.get(k);
      if (!outs || !outs.length) break;
      // at pinch points prefer the left turn (one contour through the pinch; renders cleanly)
      let pick = 0;
      if (outs.length > 1) {
        const dx = cx - px, dy = cy - py;
        const score = (o: [number, number]) => {
          const ox = o[0] - cx, oy = o[1] - cy;
          return dx * oy - dy * ox; // cross (y down): >0 = right turn
        };
        pick = score(outs[0]) <= score(outs[1]) ? 0 : 1;
      }
      const [nx, ny] = outs.splice(pick, 1)[0];
      if (!outs.length) edges.delete(k);
      px = cx; py = cy; cx = nx; cy = ny;
      if (cx === sx && cy === sy) break;
      loop.push([cx, cy]);
    }
    // drop collinear points
    const simp = loop.filter((p, i) => {
      const a = loop[(i - 1 + loop.length) % loop.length], b = loop[(i + 1) % loop.length];
      return !((a[0] === p[0] && p[0] === b[0]) || (a[1] === p[1] && p[1] === b[1]));
    });
    loops.push(simp.map(([x, y]) => [x * PX, (baseRow + 1 - y) * PX]));
  }
  return loops;
}

function makeFont(family: string, style: string, set: Record<string, Glyph>, opts: { baseRow: number; ascender: number; descender: number; space: number; track: number; alias?: (c: string) => string | null; shape?: (g: Glyph) => Glyph }) {
  const notdef = new opentype.Glyph({ name: '.notdef', unicode: 0, advanceWidth: 4 * PX, path: new opentype.Path() });
  const glyphs = [notdef];
  const space = new opentype.Glyph({ name: 'space', unicode: 32, advanceWidth: opts.space * PX, path: new opentype.Path() });
  glyphs.push(space);
  const nbsp = new opentype.Glyph({ name: 'nbsp', unicode: 160, advanceWidth: opts.space * PX, path: new opentype.Path() });
  glyphs.push(nbsp);
  const seen = new Set<number>([32, 160]);
  const addGlyph = (ch: string, g: Glyph) => {
    const code = ch.codePointAt(0)!;
    if (seen.has(code)) return;
    seen.add(code);
    const path = new opentype.Path();
    for (const loop of trace(opts.shape ? opts.shape(g) : g, opts.baseRow)) {
      loop.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
      path.close();
    }
    const w = Math.max(...g.map((r) => r.length));
    glyphs.push(new opentype.Glyph({ name: 'u' + code.toString(16).padStart(4, '0'), unicode: code, advanceWidth: (w + opts.track) * PX, path }));
  };
  for (const [ch, g] of Object.entries(set)) addGlyph(ch, g);
  if (opts.alias) {
    for (let c = 33; c < 127; c++) {
      const ch = String.fromCharCode(c);
      if (seen.has(c)) continue;
      const a = opts.alias(ch);
      if (a && set[a]) addGlyph(ch, set[a]);
    }
  }
  return new opentype.Font({ familyName: family, styleName: style, unitsPerEm: 10 * PX, ascender: opts.ascender * PX, descender: -opts.descender * PX, glyphs });
}

mkdirSync('public/fonts', { recursive: true });
const text = { baseRow: 6, ascender: 8, descender: 2, space: 3, track: 1 };
const out: [string, opentype.Font][] = [
  ['aether-regular.ttf', makeFont('Aether', 'Regular', REGULAR, text)],
  ['aether-bold.ttf', makeFont('Aether', 'Bold', BOLD, { ...text, space: 3 })],
  // display face: italic shear is baked into the outlines, the advance ignores the overhang
  ['aether-rune.ttf', makeFont('Aether Rune', 'Regular', RUNE, { baseRow: 8, ascender: 10, descender: 1, space: RUNE_SPACE, track: RUNE_TRACK, alias: (c) => c.toUpperCase(), shape: sheared })],
  ['aether-mini.ttf', makeFont('Aether Mini', 'Regular', MINI, { baseRow: 4, ascender: 6, descender: 1, space: 2, track: 1, alias: (c) => c.toUpperCase() })],
];
for (const [name, font] of out) {
  writeFileSync(`public/fonts/${name}`, Buffer.from(font.toArrayBuffer() as ArrayBuffer));
  console.log('wrote public/fonts/' + name, font.glyphs.length, 'glyphs');
}
