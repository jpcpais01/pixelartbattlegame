/**
 * Hero skins for the painter heroes. A skin is drawn by the hero's own file:
 * it swaps materials (palette) AND branches the drawing to change shapes
 * (helmets, weapons, capes, wings...). The bake sets the skin before drawing:
 *   tsx tools/pix2/bake.ts halvard@frost
 * A hero opts in with Hero2.skin(id), which sets its module-level skin state.
 */
import type { Mat } from './paint';
import type { RGB } from './color';

/** replace materials in place (heroes hold references to M.xxx), recomputing outline ink */
export function swapMats(M: Record<string, Mat>, swaps: Record<string, Mat>, INK: RGB) {
  for (const [k, m] of Object.entries(swaps)) {
    const t = M[k];
    if (!t) throw new Error('no material ' + k);
    const ink: RGB = m.ink ?? [Math.round(m.ramp[0][0] * 0.45 + INK[0] * 0.55), Math.round(m.ramp[0][1] * 0.45 + INK[1] * 0.55), Math.round(m.ramp[0][2] * 0.45 + INK[2] * 0.55)];
    Object.assign(t, { form: t.form, emis: undefined }, m, { ink });
  }
}
/** add new materials (only skins use them) with ink */
export function mats<T extends Record<string, Mat>>(m: T, INK: RGB): T {
  for (const v of Object.values(m)) if (!v.ink) v.ink = [Math.round(v.ramp[0][0] * 0.45 + INK[0] * 0.55), Math.round(v.ramp[0][1] * 0.45 + INK[1] * 0.55), Math.round(v.ramp[0][2] * 0.45 + INK[2] * 0.55)];
  return m;
}
