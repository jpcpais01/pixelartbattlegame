import type { Battle, Unit } from '../battle';
import { hexX, hexZ, clampArena, DIR16, type Cell, type P } from '../hex';

/** ability power scaling (and Arcanist echo power) */
export const ap = (u: Unit) => (u.stat('ap') / 100) * (u.mem.power ?? 1);
/** per-star magic value scaled by AP */
export const mag = (u: Unit, arr: number[]) => u.v(arr) * ap(u);

/**
 * A free spot touching `t`: directly behind it as seen from `from` (behind=true, for dashes
 * through a target) or on the near side (pulls). Falls back to the nearest free spot.
 */
export function spotBeside(b: Battle, t: P, from: P, behind: boolean, rad = 0.38, skip?: Unit): P {
  let dx = t.x - from.x, dz = t.z - from.z;
  const l = Math.sqrt(dx * dx + dz * dz) || 1;
  dx /= l; dz /= l;
  if (!behind) { dx = -dx; dz = -dz; }
  const tr = (t as Unit).rad ?? 0.38;
  const ring = tr + rad + 0.08;
  let best: P | null = null, bs = 1e9;
  for (const [ux, uz] of DIR16) {
    const q = clampArena({ x: t.x + ux * ring, z: t.z + uz * ring });
    if (!b.spotFree(q, rad, skip)) continue;
    const s = -(ux * dx + uz * dz); // prefer the requested side
    if (s < bs) { bs = s; best = q; }
  }
  return best ?? b.freeSpotNear({ x: t.x + dx * ring, z: t.z + dz * ring }, rad, skip);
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

/** drag a unit up to `step` world units toward p (never into contact closer than `stop`) */
export function pullToward(b: Battle, e: Unit, p: P, dur = 0.3, step = 1.1, stop = 0.9) {
  if (e.ccImmune > 0) return;
  const dx = p.x - e.x, dz = p.z - e.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d <= stop) return;
  const m = Math.min(step, d - stop);
  b.moveTo(e, e.x + (dx / d) * m, e.z + (dz / d) * m, 'pull', dur);
}

/** shove a unit `dist` world units along (dx, dz) */
export function pushAlong(b: Battle, e: Unit, dx: number, dz: number, dist: number, dur = 0.35) {
  if (e.ccImmune > 0) return;
  const l = Math.sqrt(dx * dx + dz * dz) || 1;
  b.moveTo(e, e.x + (dx / l) * dist, e.z + (dz / l) * dist, 'pull', dur);
}

/** repeat fn every `every` seconds `n` times starting now */
export function repeat(b: Battle, n: number, every: number, fn: (i: number) => void) {
  fn(0);
  for (let i = 1; i < n; i++) b.schedule(Math.round(every * 30 * i), () => fn(i));
}
