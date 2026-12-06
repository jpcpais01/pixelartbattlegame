/**
 * Placement of the animated grass tufts / flowers / ferns: [x, y, z, variant].
 * Dense along the plaza rim and the island edge, sparse in open meadow, a few
 * sprouting from weathered joints; never on the board's paving, the bench, the
 * canal, the stairs or under props.
 */
import { hash2 } from './lib';
import { groundAt } from './ground';
import { islandD2, CANAL, Z_WALL, Y_TERRACE, CX, STAIR, OBELISKS, LANTERNS, CLUSTERS, TREES, ARCH, RUBBLE, COLUMNS, MEADOW_TREES, BRAZIERS, RING_STONES, STONE_RING, FALLEN, BUSHES } from './scene';

export function floraSpots(): number[][] {
  const out: number[][] = [];
  let i = 0;
  for (let gz = -9.2; gz < 6.6; gz += 0.25) {
    for (let gx = CX - 10; gx < CX + 10; gx += 0.29) {
      i++;
      const x = gx + (hash2(i, 1.3) - 0.5) * 0.24, z = gz + (hash2(i, 2.7) - 0.5) * 0.2;
      const isl = islandD2(x, z);
      if (isl > -0.15) continue;
      if (z > CANAL.z0 - 0.35 && z < CANAL.z1 + 0.3) continue;
      const terrace = z < Z_WALL;
      if (Math.abs(x - CX) < STAIR.hw + 0.3 && z < -4.6) continue;
      if (terrace && Math.hypot((x - ARCH.x) / 2.0, (z - ARCH.z) / 0.8) < 1) continue;
      // tufts are drawn over the baked ground, so keep them out of every tall prop's screen footprint
      const behind = (px: number, pz: number, hw: number, h: number) => Math.abs(x - px) < hw && z > pz - h && z < pz + 0.4;
      if (OBELISKS.some((o) => behind(o.x, o.z, 0.5, 2.1))) continue;
      if (LANTERNS.some((o) => behind(o.x, o.z, 0.4, 1.6))) continue;
      if (CLUSTERS.some((c) => behind(c.x, c.z, 0.75 * c.s + 0.2, 1.9 * c.s + 0.4))) continue;
      if (TREES.some((t) => behind(t.x, t.z, 1.3, 4.2))) continue;
      if (COLUMNS.some((c) => behind(c.x, c.z, 0.5, c.h * 1.2 + 0.4))) continue;
      if (BRAZIERS.some((b) => behind(b.x, b.z, 0.35, 1.0))) continue;
      if (MEADOW_TREES.some((t) => behind(t.x, t.z, 1.0, 3.0 * t.s + 0.6))) continue;
      if (RING_STONES.some((r) => behind(r.x, r.z, 0.3, r.h * 1.3 + 0.2)) || Math.hypot(x - STONE_RING.x, (z - STONE_RING.z) / 0.8) < 0.45) continue;
      if (Math.abs(x - (FALLEN.x - 0.7)) < 1.0 && z > FALLEN.z - 1.0 && z < FALLEN.z + 0.75) continue;
      if (BUSHES.some((b) => Math.abs(x - b[0]) < b[2] * 1.5 && z > b[1] - b[2] * 2.6 && z < b[1] + b[2] * 1.1)) continue;
      if (RUBBLE.some((r) => Math.hypot(x - r[0], z - r[2]) < r[3] + 0.15)) continue;
      // keep the fighting area clean: no tufts inside the board footprint
      if (!terrace && Math.abs(x - CX) < 4.75 && z > -5.0 && z < 6.0) continue;
      const g = groundAt(x, z, terrace);
      let p = 0;
      if (g.kind === 'grass') p = -isl < 0.6 ? 0.32 : g.decay > 0.5 ? 0.2 : 0.07;
      else if (g.kind === 'stone' && g.decay > 0.6) p = 0.04;
      if (hash2(i, 9.1) > p) continue;
      const r = hash2(i, 5.5);
      const v = r < 0.16 ? 2 : r < 0.3 ? 3 : hash2(i, 6.6) < 0.5 ? 1 : 0;
      out.push([+x.toFixed(3), terrace ? Y_TERRACE : 0, +z.toFixed(3), v]);
    }
  }
  return out;
}
