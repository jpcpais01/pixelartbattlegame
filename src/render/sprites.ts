/** Loads baked hero atlases and resolves animation frames. */
import { type GL, type Tex, texFromImage, loadImage } from './gl';
import type { FrameRect, SpriteMeta } from './spriteTypes';
import { SPRITES } from '../gen/sprites';

export interface SpriteSheet {
  meta: SpriteMeta;
  color: Tex;
  nrm: Tex;
  img: HTMLImageElement;
}

const sheets = new Map<string, SpriteSheet>();

export async function loadSheets(gl: GL, ids: string[], onProgress?: (f: number) => void): Promise<void> {
  let done = 0;
  await Promise.all(
    ids.map(async (id) => {
      const meta = SPRITES[id];
      if (!meta) throw new Error('no sprite meta for ' + id);
      const [c, n] = await Promise.all([loadImage(`/art/heroes/${id}.webp`), loadImage(`/art/heroes/${id}_n.webp`)]);
      sheets.set(id, { meta, color: texFromImage(gl, c), nrm: texFromImage(gl, n), img: c });
      onProgress?.(++done / ids.length);
    }),
  );
}

export function sheet(id: string): SpriteSheet {
  const s = sheets.get(id);
  if (!s) throw new Error('sheet not loaded: ' + id);
  return s;
}

export function hasSheet(id: string) {
  return sheets.has(id);
}

/**
 * Facing from a ground direction. Hand-drawn sheets have 8 true facings
 * (0=S 1=SE 2=E 3=NE 4=N 5=NW 6=W 7=SW); older baked sheets have 5 and
 * mirror the east ones for the west. `prev` adds hysteresis so a unit walking
 * along a sector boundary does not flicker between two facings.
 */
export function dirFor(fx: number, fz: number, n = 5, prev = -1): { d: number; flip: boolean } {
  // yaw: 0 = facing +z (toward viewer), 90 = +x
  const a0 = (Math.atan2(fx, fz) * 180) / Math.PI; // -180..180
  if (n === 8) {
    const a = (a0 + 360) % 360;
    if (prev >= 0) {
      const diff = Math.abs(((a - prev * 45 + 540) % 360) - 180);
      if (diff < 22.5 + 8) return { d: prev, flip: false };
    }
    return { d: Math.round(a / 45) % 8, flip: false };
  }
  const flip = a0 < 0;
  const d = Math.min(4, Math.round(Math.abs(a0) / 45));
  return { d, flip };
}

/** number of facings a sheet carries */
export const dirCount = (meta: SpriteMeta) => (meta.anims.idle ?? Object.values(meta.anims)[0]).dirs.length;

export function frameOf(meta: SpriteMeta, anim: string, d: number, t: number): FrameRect {
  const a = meta.anims[anim] ?? meta.anims.idle;
  const n = a.frames;
  let f: number;
  if (a.loop) f = Math.floor((((t % 1) + 1) % 1) * n) % n;
  else f = Math.min(n - 1, Math.max(0, Math.floor(t * n)));
  return a.dirs[d][f];
}
