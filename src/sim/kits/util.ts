import type { Battle, Unit } from '../battle';
import { hexX, hexZ, neighbors, hexDist, type Cell } from '../hex';

/** ability power scaling (and Arcanist echo power) */
export const ap = (u: Unit) => (u.stat('ap') / 100) * (u.mem.power ?? 1);
/** per-star magic value scaled by AP */
export const mag = (u: Unit, arr: number[]) => u.v(arr) * ap(u);

/** free cell adjacent to `t`, preferring the side away from (fromCol, fromRow) or nearest to it */
export function cellBeside(b: Battle, t: { col: number; row: number }, from: { col: number; row: number }, behind: boolean): Cell | null {
  let best: Cell | null = null, bs = -1e9;
  const fx = hexX(from.col, from.row), fz = hexZ(from.col, from.row);
  for (const n of neighbors(t.col, t.row)) {
    if (!b.cellFree(n.col, n.row)) continue;
    // hex distance first; world distance breaks ties (several cells share a hex distance,
    // the straight-line one is the true "behind" / "in front")
    const d = hexDist(n.col, n.row, from.col, from.row) + Math.hypot(hexX(n.col, n.row) - fx, hexZ(n.col, n.row) - fz) * 0.01;
    const s = behind ? d : -d;
    if (s > bs) { bs = s; best = n; }
  }
  return best ?? b.freeCellNear(t.col, t.row);
}

/** enemies within `w` world units of the segment a->b */
export function enemiesOnSegment(b: Battle, u: Unit, ax: number, az: number, bx: number, bz: number, w = 0.75): Unit[] {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz || 1;
  return b.enemies(u).filter((e) => {
    const t = Math.max(0, Math.min(1, ((e.x - ax) * dx + (e.z - az) * dz) / l2));
    const px = ax + dx * t, pz = az + dz * t;
    return Math.hypot(e.x - px, e.z - pz) <= w;
  });
}

export const cellPos = (c: Cell) => ({ x: hexX(c.col, c.row), z: hexZ(c.col, c.row) });

/** step a unit one hex toward a point if a free neighbour is closer (pull effects) */
export function pullToward(b: Battle, e: Unit, col: number, row: number, dur = 0.3) {
  const d0 = hexDist(e.col, e.row, col, row);
  if (d0 <= 1) return;
  let best: Cell | null = null, bd = d0;
  for (const n of neighbors(e.col, e.row)) {
    if (!b.cellFree(n.col, n.row)) continue;
    const d = hexDist(n.col, n.row, col, row);
    if (d < bd) { bd = d; best = n; }
  }
  if (best && e.ccImmune <= 0) b.placeAt(e, best.col, best.row, 'pull', dur);
}

/** repeat fn every `every` seconds `n` times starting now */
export function repeat(b: Battle, n: number, every: number, fn: (i: number) => void) {
  fn(0);
  for (let i = 1; i < n; i++) b.schedule(Math.round(every * 30 * i), () => fn(i));
}
