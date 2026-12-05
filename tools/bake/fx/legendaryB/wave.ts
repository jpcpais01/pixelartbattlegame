/**
 * Leviathan's Wake: a towering tidal wave face (2D painter), tileable along x
 * (period 128 px), seen from the front with its foaming lip curling toward
 * the viewer. Anims: roll 6f loop (water sliding down the face, lip churning).
 * Anchor = bottom centre of the tile.
 * Usage: npx tsx tools/bake/fx/legendaryB/wave.ts [--preview]
 */
import { pack, preview, blank, put, h2, n2, bayer, type Item, type Img } from './pack';

type RGB = [number, number, number];
const TW = 128, TH = 150;
// periodic value noise in x (period TW)
const pn = (x: number, y: number, s: number, fx: number) => {
  const per = TW / fx;
  const X = (((x / fx) % per) + per) % per;
  const xi = Math.floor(X), xf = X - xi;
  const u = xf * xf * (3 - 2 * xf);
  const yi = Math.floor(y), yf = y - yi, v = yf * yf * (3 - 2 * yf);
  const g = (a: number, b: number) => h2(((a % per) + per) % per, b, s);
  const a = g(xi, yi), b = g(xi + 1, yi), c = g(xi, yi + 1), d = g(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};

const deep: RGB[] = [[8, 22, 48], [12, 40, 72], [16, 66, 96], [26, 104, 128], [52, 150, 160], [110, 200, 200]];
const foam: RGB[] = [[120, 190, 210], [180, 228, 236], [236, 252, 255]];

const items: Item[] = [];
const prev: Img[] = [];
const F = 6;
for (let f = 0; f < F; f++) {
  const im = blank(TW, TH);
  const ph = f / F;
  for (let x = 0; x < TW; x++) {
    const crest = 26 + (pn(x, 0, 11, 16) - 0.5) * 16 + (pn(x, ph * 3, 12, 6) - 0.5) * 5;
    const lipH = 12 + pn(x, 1, 13, 8) * 8 + Math.sin((x / TW) * Math.PI * 6 + ph * Math.PI * 2) * 2;
    const yc = Math.round(crest), yl = Math.round(crest + lipH);
    for (let y = 0; y < TH; y++) {
      const bd = bayer(x, y);
      // spray above the crest
      if (y < yc) {
        const k = (yc - y) / 18;
        const sp = pn(x, y * 0.3 - ph * 6, 14, 3);
        if (k < 1 && sp > 0.55 + k * 0.4 && bd < 0.7 - k * 0.5) put(im, x, y, k < 0.4 ? foam[2] : foam[1], 0.35);
        continue;
      }
      // foaming lip (overhang), scalloped underside with drips
      if (y < yl) {
        const d = (y - yc) / Math.max(1, yl - yc);
        const n = pn(x, y * 0.25 + ph * 4, 15, 4);
        const c = d < 0.25 ? foam[2] : n > 0.55 ? foam[2] : n > 0.3 ? foam[1] : foam[0];
        if (d > 0.75 && bd > 0.75) put(im, x, y, deep[3], 0.1);
        else put(im, x, y, c, 0.4);
        continue;
      }
      // drips hanging from the lip
      const drip = pn(x, 7, 16, 2) > 0.72 ? Math.floor(pn(x, 8 + ph * 2, 17, 2) * 9) : 0;
      if (y < yl + drip && (x & 1) === 0) { put(im, x, y, foam[1], 0.3); continue; }
      // tube shadow under the lip
      const shadowH = 8;
      const fy = y - yl;
      if (fy < shadowH) { put(im, x, y, fy < 3 ? deep[0] : deep[1], 0); continue; }
      // the face: brightest just under the curl (light through the water), deep at the base
      const g = (y - yl - shadowH) / (TH - yl - shadowH);
      let lv = 4.2 - g * 4.4;
      const streak = pn(x, (y - ph * 22) * 0.06, 18, 2.5);
      lv += (streak - 0.5) * 1.8;
      // thin horizontal foam threads sliding down
      const thread = pn(x, (y - ph * 14) * 0.5, 19, 5);
      const base = TH - 14 - pn(x, 3 + ph * 2, 20, 6) * 6;
      if (y > base) {
        const n = pn(x, y * 0.4 + ph * 5, 21, 3);
        put(im, x, y, n > 0.6 ? foam[2] : n > 0.35 ? foam[1] : deep[3], 0.35);
        continue;
      }
      if (thread > 0.9 && g < 0.85) { put(im, x, y, g < 0.4 ? foam[1] : foam[0], 0.25); continue; }
      const li = Math.max(0, Math.min(5, Math.floor(lv + bd * 0.9)));
      put(im, x, y, deep[li], li >= 4 ? 0.15 : 0, 0.5, 0.5 + (1 - g) * 0.2);
    }
  }
  void n2;
  items.push({ anim: 'roll', frame: f, img: im, ax: TW / 2, ay: TH });
  prev.push(im);
}
pack('wave', items, { noTrim: true });
if (process.argv.includes('--preview')) preview('/tmp/legB/wave-prev.png', prev, 3, 3, [30, 30, 40]);
