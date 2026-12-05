/**
 * The arena. Placeholder procedural board until the baked map lands; the
 * interface is what the stage relies on.
 */
import { Kind } from '../render/renderer';
import type { Renderer } from '../render/renderer';
import type { FxOut } from './vfx';
import { COLS, ROWS, hexX, hexZ, HEX_W, BENCH, benchX, BENCH_Z } from '../sim/hex';
import { PPU, GROUND } from '../render/proj';

export interface MapLayer {
  /** sky + ambient palette for the post pass */
  palette: { skyTop: [number, number, number]; skyBot: [number, number, number]; cloud: [number, number, number]; amb: [number, number, number]; skyDark?: number };
  /** draw ground + props + ambient life; called every frame */
  draw(out: FxOut, time: number, dt: number): void;
  /** world-z range the camera should keep in view (top of enemy area .. bench) */
  frame: { zTop: number; zBottom: number };
}

export async function createMap(_r: Renderer): Promise<MapLayer> {
  return {
    palette: { skyTop: [0.24, 0.3, 0.62], skyBot: [0.95, 0.62, 0.52], cloud: [1, 0.86, 0.78], amb: [1, 0.97, 0.95] },
    frame: { zTop: hexZ(0) - 1.9, zBottom: BENCH_Z + 0.7 },
    draw(out) {
      const cam = out.cam;
      // island slab
      const cx = cam.sx(0), cy = cam.sy(0.4);
      out.geo.push({ i: { x: Math.round(cx - 150), y: Math.round(cy - 135), w: 300, h: 290, kind: Kind.Disc, p1: 3, col: [0.34, 0.5, 0.33, 1], col2: [0.22, 0.32, 0.24, 1], depth: 0.995 } });
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const sx = Math.round(cam.sx(hexX(c, r))), sy = Math.round(cam.sy(hexZ(r)));
        const hw = Math.round(HEX_W * PPU * 0.5) - 1, hh = Math.round(HEX_W * PPU * 0.5 * GROUND * 1.12);
        const mine = r >= 4;
        out.geo.push({ i: { x: sx - hw, y: sy - hh, w: hw * 2, h: hh * 2, kind: Kind.Disc, p1: 2, col: mine ? [0.58, 0.6, 0.62, 1] : [0.62, 0.56, 0.56, 1], col2: [0.36, 0.36, 0.42, 1], depth: 0.99 } });
      }
      for (let i = 0; i < BENCH; i++) {
        const sx = Math.round(cam.sx(benchX(i))), sy = Math.round(cam.sy(BENCH_Z));
        out.geo.push({ i: { x: sx - 13, y: sy - 8, w: 26, h: 16, kind: Kind.Disc, p1: 2, col: [0.45, 0.4, 0.36, 1], col2: [0.28, 0.24, 0.22, 1], depth: 0.99 } });
      }
    },
  };
}
