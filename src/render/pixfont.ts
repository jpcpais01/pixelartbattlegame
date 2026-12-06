/**
 * Chunky outlined bitmap font for in-world numbers (damage, heals, gold).
 * Glyphs are 5x7; the atlas bakes a 1px dark outline and a 2-tone fill
 * (light top, base bottom) so numbers pop over any effect.
 */
import { type GL, type Tex, texFromImage } from './gl';

const G: Record<string, string[]> = {
  '0': ['.###.', '##.##', '##.##', '##.##', '##.##', '##.##', '.###.'],
  '1': ['.##..', '###..', '.##..', '.##..', '.##..', '.##..', '####.'],
  '2': ['.###.', '##.##', '...##', '..##.', '.##..', '##...', '#####'],
  '3': ['####.', '...##', '...##', '.###.', '...##', '...##', '####.'],
  '4': ['...##', '..###', '.####', '##.##', '#####', '...##', '...##'],
  '5': ['#####', '##...', '####.', '...##', '...##', '##.##', '.###.'],
  '6': ['.###.', '##...', '####.', '##.##', '##.##', '##.##', '.###.'],
  '7': ['#####', '...##', '..##.', '..##.', '.##..', '.##..', '.##..'],
  '8': ['.###.', '##.##', '##.##', '.###.', '##.##', '##.##', '.###.'],
  '9': ['.###.', '##.##', '##.##', '.####', '...##', '...##', '.###.'],
  '+': ['.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '!': ['.##..', '.##..', '.##..', '.##..', '.##..', '.....', '.##..'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.....', '.##..'],
  '%': ['##..#', '##.#.', '..#..', '.#...', '#.##.', '..##.', '.....'],
  '*': ['..#..', '..#..', '#####', '.###.', '.#.#.', '#...#', '.....'],
  // letters for in-world reaction words (SHATTER, MELT, BLIGHT)
  A: ['.###.', '##.##', '##.##', '#####', '##.##', '##.##', '##.##'],
  B: ['####.', '##.##', '##.##', '####.', '##.##', '##.##', '####.'],
  E: ['#####', '##...', '##...', '####.', '##...', '##...', '#####'],
  G: ['.####', '##...', '##...', '##.##', '##.##', '##.##', '.####'],
  H: ['##.##', '##.##', '##.##', '#####', '##.##', '##.##', '##.##'],
  I: ['####.', '.##..', '.##..', '.##..', '.##..', '.##..', '####.'],
  L: ['##...', '##...', '##...', '##...', '##...', '##...', '#####'],
  M: ['#...#', '##.##', '#####', '#.#.#', '#...#', '#...#', '#...#'],
  R: ['####.', '##.##', '##.##', '####.', '##.#.', '##.##', '##.##'],
  S: ['.####', '##...', '##...', '.###.', '...##', '...##', '####.'],
  T: ['#####', '.##..', '.##..', '.##..', '.##..', '.##..', '.##..'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};
const CHARS = Object.keys(G);
const CW = 7, CH = 9; // cell incl. outline

export interface PixFont {
  tex: Tex;
  rect(ch: string): [number, number, number, number] | null;
  width(s: string): number;
}

export function makePixFont(gl: GL): PixFont {
  const cv = document.createElement('canvas');
  cv.width = CHARS.length * CW;
  cv.height = CH;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(cv.width, cv.height);
  const put = (x: number, y: number, c: [number, number, number]) => {
    const i = (y * cv.width + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
  };
  CHARS.forEach((ch, ci) => {
    const g = G[ch];
    const ox = ci * CW + 1, oy = 1;
    const on = (x: number, y: number) => y >= 0 && y < 7 && x >= 0 && x < 5 && g[y][x] === '#';
    for (let y = -1; y < 8; y++) for (let x = -1; x < 6; x++) {
      if (on(x, y)) continue;
      if (on(x - 1, y) || on(x + 1, y) || on(x, y - 1) || on(x, y + 1) || on(x - 1, y - 1) || on(x + 1, y + 1) || on(x + 1, y - 1) || on(x - 1, y + 1)) put(ox + x, oy + y, [20, 12, 28]);
    }
    for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (on(x, y)) put(ox + x, oy + y, y < 3 ? [255, 255, 255] : [205, 205, 215]);
  });
  ctx.putImageData(img, 0, 0);
  const tex = texFromImage(gl, cv);
  return {
    tex,
    rect(ch) {
      const i = CHARS.indexOf(ch);
      return i < 0 ? null : [i * CW, 0, CW, CH];
    },
    width(s) {
      return s.length * (CW - 2) + 2;
    },
  };
}
