/**
 * 2.5D projection shared by everything world-side.
 * World: x right, z toward the viewer (south), y up. 1 unit = PPU art pixels.
 * The ground is seen at 50 deg (depth squash GROUND); heights use the
 * sprites' 35 deg bake (HEIGHT) so effects line up with baked limbs.
 */
export const PPU = 45;
/** art-pixel scale relative to the original 30 px/unit design: effect sizes, offsets and UI-in-world authored in
 * "old pixels" multiply by PX so they keep their world size at the higher sprite resolution */
export const PX = PPU / 30;
/** the px-per-unit hero effects are authored in (sizes then get scaled by PX when drawn) */
export const OPPU = 30;
export const GROUND = 0.766;
export const HEIGHT = 0.82;

export class Cam {
  x = 0;
  z = 0;
  iw = 300;
  ih = 600;
  /** vertical offset of the board centre on screen (fraction of height) */
  cy = 0.5;
  sx(x: number) {
    return (x - this.x) * PPU + this.iw / 2;
  }
  sy(z: number, y = 0) {
    return (z - this.z) * PPU * GROUND - y * PPU * HEIGHT + this.ih * this.cy;
  }
  /** screen -> ground */
  wx(sx: number) {
    return (sx - this.iw / 2) / PPU + this.x;
  }
  wz(sy: number) {
    return (sy - this.ih * this.cy) / (PPU * GROUND) + this.z;
  }
  /** depth value for the depth buffer: nearer (bigger z) => smaller depth */
  depth(z: number, bias = 0) {
    return Math.min(0.98, Math.max(0.02, 0.5 - (z - this.z) * 0.02 - bias * 0.0001));
  }
}
