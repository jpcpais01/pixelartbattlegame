/**
 * Layering audit: finds parts that flicker through each other. For every anim and facing it records,
 * for each pair of overlapping layers, which one is drawn on top, and reports pairs whose order flips
 * and flips back within a few frames (a part popping in front of and behind another while moving),
 * plus single-frame pops. Usage: tsx tools/pix2/flicker.ts <hero[@skin]> [minOverlapPx=8]
 */
import { heroArg } from './heroes';
import { drawFrame, strandsFor } from './hero';
import type { Layer } from './paint';

const [hero = 'halvard', minO = '8'] = process.argv.slice(2);
const MIN = Number(minO);
const { H, key } = heroArg(hero);
const ST = strandsFor(H);
const W = H.W;
const base = (n: string) => n.replace(/\d+$/, '');
type Rec = Map<string, number>; // "a|b" (a<b by name) -> +1 a on top, -1 b on top
const issues: { an: string; d: number; f: number; a: string; b: string; px: number }[] = [];
for (const [an, spec] of Object.entries(H.anims)) {
  for (let d = 0; d < 8; d++) {
    const recs: Rec[] = [];
    const sizes: Map<string, number>[] = [];
    for (let f = 0; f < spec.frames; f++) {
      const { P } = drawFrame(H, an, f, d, ST);
      const Ls = P.layers.filter((L: Layer) => !L.clip && L.x1 >= 0);
      // painter order: z then creation order
      const rank = new Map<Layer, number>();
      [...Ls].sort((a, b) => a.z - b.z || a.order - b.order).forEach((L, i) => rank.set(L, i));
      const r: Rec = new Map(), sz = new Map<string, number>();
      for (let i = 0; i < Ls.length; i++) for (let j = i + 1; j < Ls.length; j++) {
        const A = Ls[i], B = Ls[j];
        if (A.name === B.name || base(A.name) === base(B.name)) continue;
        const x0 = Math.max(A.x0, B.x0), x1 = Math.min(A.x1, B.x1), y0 = Math.max(A.y0, B.y0), y1 = Math.min(A.y1, B.y1);
        if (x0 > x1 || y0 > y1) continue;
        let o = 0;
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * W + x; if (A.mask[k] && B.mask[k]) o++; }
        if (o < MIN) continue;
        const [a, b, s] = A.name < B.name ? [A, B, 1] : [B, A, -1];
        const k = a.name + '|' + b.name;
        r.set(k, (rank.get(a)! > rank.get(b)! ? 1 : -1));
        sz.set(k, o); void s;
      }
      recs.push(r); sizes.push(sz);
    }
    const n = recs.length;
    if (n < 3) continue;
    for (let f = 0; f < n; f++) {
      const prev = spec.loop ? recs[(f - 1 + n) % n] : f > 0 ? recs[f - 1] : null;
      const next = spec.loop ? recs[(f + 1) % n] : f < n - 1 ? recs[f + 1] : null;
      if (!prev || !next) continue;
      for (const [k, v] of recs[f]) {
        const p = prev.get(k), q = next.get(k);
        // a one-frame pop: the neighbours agree with each other and both disagree with this frame
        if (p !== undefined && q !== undefined && p === q && p !== v) {
          const [a, b] = k.split('|');
          issues.push({ an, d, f, a, b, px: sizes[f].get(k)! });
        }
      }
    }
  }
}
// group by pair
const g = new Map<string, { n: number; px: number; where: string[] }>();
for (const i of issues) {
  const k = base(i.a) + ' / ' + base(i.b);
  const e = g.get(k) ?? { n: 0, px: 0, where: [] };
  e.n++; e.px = Math.max(e.px, i.px); if (e.where.length < 6) e.where.push(`${i.an}:d${i.d}:f${i.f}`);
  g.set(k, e);
}
const out = [...g.entries()].sort((a, b) => b[1].n * b[1].px - a[1].n * a[1].px);
console.log(`${key}: ${issues.length} one-frame pops in ${g.size} pairs`);
for (const [k, e] of out.slice(0, 25)) console.log(`  ${String(e.n).padStart(4)} x  max ${String(e.px).padStart(4)}px  ${k}   e.g. ${e.where.join(' ')}`);
