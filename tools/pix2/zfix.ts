/**
 * Layering stabiliser. Parts are ordered by a depth computed per frame from a few points, so two parts
 * at nearly the same depth can swap for a frame or two while they move: a hand pops behind a pauldron,
 * a thigh through the skirt. This finds, for one anim and facing, every pair of overlapping parts whose
 * order flips for one or two frames and flips back, and returns per-frame depth overrides that keep
 * the order the neighbouring frames agree on (moving the smaller set of layers, with their clipped
 * details). Frames are then drawn again with Painter.zo set.
 */
import { drawFrame, type Hero2 } from './hero';
import type { V3 } from './pose';
import type { Layer } from './paint';

interface Rec { z: Map<string, number>; parent: Map<string, string>; pairs: Map<string, number>; over: Map<string, number>; seq: string[] }

const EPS = 0.0007;

function record(H: Hero2, an: string, f: number, d: number, ST: Record<string, Record<string, V3[][]>>, zo?: Map<string, number>): Rec {
  const { P } = drawFrame(H, an, f, d, ST, undefined, undefined, undefined, undefined, zo);
  const W = H.W;
  const z = new Map<string, number>(), parent = new Map<string, string>(), pairs = new Map<string, number>(), over = new Map<string, number>();
  for (const L of P.layers) { z.set(L.key, L.z); if (L.clip) parent.set(L.key, L.clip.key); }
  const seq = P.layers.filter((L: Layer) => !L.clip).map((L: Layer) => L.key);
  const Ls = P.layers.filter((L: Layer) => !L.clip && L.x1 >= 0);
  const rank = new Map<Layer, number>();
  [...Ls].sort((a, b) => a.z - b.z || a.order - b.order).forEach((L, i) => rank.set(L, i));
  for (let i = 0; i < Ls.length; i++) for (let j = i + 1; j < Ls.length; j++) {
    const A = Ls[i], B = Ls[j];
    const x0 = Math.max(A.x0, B.x0), x1 = Math.min(A.x1, B.x1), y0 = Math.max(A.y0, B.y0), y1 = Math.min(A.y1, B.y1);
    if (x0 > x1 || y0 > y1) continue;
    let o = 0;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = y * W + x; if (A.mask[k] && B.mask[k]) o++; }
    if (o < 4) continue;
    const [a, b] = A.key < B.key ? [A, B] : [B, A];
    const k = a.key + '|' + b.key;
    pairs.set(k, rank.get(a)! > rank.get(b)! ? 1 : -1);
    over.set(k, o);
  }
  return { z, parent, pairs, over, seq };
}

/** desired order per frame: pair -> +1 (first key on top) / -1, for frames inside a short flip */
function wanted(recs: Rec[], loop: boolean, maxRun = 2) {
  const n = recs.length;
  const want: Map<string, number>[] = recs.map(() => new Map());
  const keys = new Set<string>();
  for (const r of recs) for (const k of r.pairs.keys()) keys.add(k);
  for (const k of keys) {
    const seq = recs.map((r) => r.pairs.get(k));
    for (let f = 0; f < n; f++) {
      const v = seq[f];
      if (v === undefined) continue;
      const at = (i: number) => (loop ? seq[((i % n) + n) % n] : i >= 0 && i < n ? seq[i] : undefined);
      // a run of length 1..maxRun starting at f, bounded by the same opposite value on both sides
      const before = at(f - 1);
      if (before === undefined || before === v) continue;
      for (let len = 1; len <= maxRun; len++) {
        let ok = true;
        for (let k2 = 0; k2 < len; k2++) if (at(f + k2) !== v) { ok = false; break; }
        if (!ok) break;
        const after = at(f + len);
        if (after === before) { for (let k2 = 0; k2 < len; k2++) want[(f + k2) % n].set(k, before); break; }
        if (after === undefined) break;
      }
    }
  }
  return want;
}

function children(r: Rec, key: string): string[] {
  const out: string[] = [];
  for (const [c, p] of r.parent) if (p === key) out.push(c, ...children(r, c));
  return out;
}

/** order of a pair under a z map (ties fall back to creation order, which we don't have: treat as unchanged) */
function fixFrame(r: Rec, want: Map<string, number>): Map<string, number> | undefined {
  if (!want.size) return undefined;
  const z = new Map(r.z);
  const ord = (k: string) => { const [a, b] = k.split('|'); const za = z.get(a)!, zb = z.get(b)!; return za === zb ? r.pairs.get(k)! : za > zb ? 1 : -1; };
  const bad = () => { let s = 0; for (const [k, v] of want) if (ord(k) !== v) s++; for (const [k, v] of r.pairs) if (!want.has(k) && ord(k) !== v) s += 2; return s; };
  const move = (key: string, nz: number) => { z.set(key, nz); for (const c of children(r, key)) z.set(c, r.z.get(c)! + (z.get(key)! - r.z.get(key)!)); };
  // the part a layer belongs to: its neighbours in drawing order at nearly the same depth (an arm's upper, fore, hand...)
  const cluster = (key: string) => {
    const i = r.seq.indexOf(key), z0 = r.z.get(key)!;
    const out = [key];
    for (const dir of [-1, 1]) for (let j = i + dir; j >= 0 && j < r.seq.length; j += dir) { const k = r.seq[j]; if (Math.abs(r.z.get(k)! - z0) > 0.5) break; out.push(k); }
    return out;
  };
  const moveAll = (key: string, nz: number) => { const dz = nz - z.get(key)!; for (const k of cluster(key)) move(k, z.get(k)! + dz); };
  let score = bad();
  for (let it = 0; it < 12 && score > 0; it++) {
    let best: { s: number; z: Map<string, number> } | null = null;
    for (const [k, v] of want) {
      if (ord(k) === v) continue;
      const [a, b] = k.split('|');
      const [top, bot] = v === 1 ? [a, b] : [b, a];
      const lo = Math.min(...cluster(top).map((k) => z.get(k)!)), hi = Math.max(...cluster(bot).map((k) => z.get(k)!));
      for (const tryMove of [() => move(top, z.get(bot)! + EPS), () => move(bot, z.get(top)! - EPS),
        () => moveAll(top, z.get(top)! + (hi - lo) + EPS), () => moveAll(bot, z.get(bot)! - (hi - lo) - EPS)]) {
        const save = new Map(z);
        tryMove();
        const s = bad();
        if (!best || s < best.s) best = { s, z: new Map(z) };
        z.clear(); for (const [kk, vv] of save) z.set(kk, vv);
      }
    }
    if (!best || best.s >= score) break;
    score = best.s; z.clear(); for (const [kk, vv] of best.z) z.set(kk, vv);
  }
  const out = new Map<string, number>();
  for (const [k, v] of z) if (v !== r.z.get(k)) out.set(k, v);
  return out.size ? out : undefined;
}

/** per-frame overrides for one anim and facing; also returns how many flips were found and left */
export function stabilise(H: Hero2, an: string, d: number, ST: Record<string, Record<string, V3[][]>>) {
  const spec = H.anims[an];
  let zo: (Map<string, number> | undefined)[] = Array.from({ length: spec.frames }, () => undefined);
  if (spec.frames < 3) return { zo, found: 0 };
  let found = 0;
  for (let round = 0; round < 3; round++) {
    const recs = zo.map((m, f) => record(H, an, f, d, ST, m));
    const want = wanted(recs, spec.loop);
    const n = want.reduce((s, w) => s + w.size, 0);
    if (round === 0) found = n;
    if (!n) break;
    zo = recs.map((r, f) => {
      const add = fixFrame(r, want[f]);
      if (!add) return zo[f];
      const m = new Map(zo[f] ?? []);
      for (const [k, v] of add) m.set(k, v);
      return m;
    });
  }
  return { zo, found };
}

/** count remaining short flips with the overrides applied (for the audit) */
export function residual(H: Hero2, an: string, d: number, ST: Record<string, Record<string, V3[][]>>, zo: (Map<string, number> | undefined)[]) {
  const spec = H.anims[an];
  const recs = Array.from({ length: spec.frames }, (_, f) => record(H, an, f, d, ST, zo[f]));
  if (recs.length < 3) return [];
  const want = wanted(recs, spec.loop);
  const out: string[] = [];
  want.forEach((w, f) => { for (const k of w.keys()) out.push(`${an}:d${d}:f${f} ${k} ${recs[f].over.get(k)}px`); });
  return out;
}
