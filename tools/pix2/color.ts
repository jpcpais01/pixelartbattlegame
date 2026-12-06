/**
 * Palettes for the frame-by-frame heroes. A pixel artist never shades by
 * darkening alone: shadows drift cooler (toward blue/violet) and lose a little
 * light, highlights drift warmer (toward yellow) and pick up saturation in the
 * mid tones. `ramp` builds such a hue-shifted ramp from one base colour so
 * every material reads like a hand-picked palette.
 */
export type RGB = [number, number, number];

export const hex = (h: string): RGB => {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

function rgb2hsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360 / 360;
  const f = (p: number, q: number, t: number) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  if (s === 0) return [l * 255, l * 255, l * 255].map(Math.round) as RGB;
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)) as RGB;
}

/** move hue `h` toward `target` by `k` degrees along the shorter arc */
function hueToward(h: number, target: number, k: number) {
  let d = ((target - h + 540) % 360) - 180;
  return h + Math.sign(d) * Math.min(Math.abs(d), k);
}

export interface RampOpts {
  /** hue drift per step in degrees (default 9) */
  shift?: number;
  /** lightness spread (default 1) */
  spread?: number;
  /** saturation of the darkest tone relative to base (default 1.05) */
  satDark?: number;
  /** saturation of the brightest tone relative to base (default 0.85) */
  satLight?: number;
  /** cool target hue for shadows (default 250, blue-violet) */
  cool?: number;
  /** warm target hue for lights (default 55, yellow) */
  warm?: number;
}

/**
 * 6 tones from darkest (0) to brightest (5); the base colour is tone 3.
 * tone 0 is the in-material line colour, 1 core shadow, 2 shadow, 3 base, 4 light, 5 highlight.
 */
export function ramp(base: string, o: RampOpts = {}): RGB[] {
  const [h, s, l] = rgb2hsl(hex(base));
  const sh = o.shift ?? 9, sp = o.spread ?? 1;
  const cool = o.cool ?? 250, warm = o.warm ?? 55;
  const steps = [-3, -2, -1, 0, 1, 2];
  return steps.map((k) => {
    if (k === 0) return hex(base);
    const hh = k < 0 ? hueToward(h, cool, -k * sh) : hueToward(h, warm, k * sh * 0.8);
    const dl = k < 0 ? [0, 0.1, 0.19, 0.27][-k] * sp : [0, 0.11, 0.21][k] * sp;
    const ll = k < 0 ? l - dl * (0.55 + l * 0.6) : l + dl * (1.15 - l * 0.5);
    const ss = k < 0 ? Math.min(1, s * (1 + (o.satDark ?? 1.05 - 1) * (-k / 3) + 0.04 * -k)) : s * (1 - (1 - (o.satLight ?? 0.85)) * (k / 2));
    return hsl2rgb(hh, Math.max(0, Math.min(1, ss)), Math.max(0.02, Math.min(0.97, ll)));
  });
}

/** explicit ramp from 6 hex strings */
export const tones = (...h: string[]): RGB[] => h.map(hex);

export const mixRGB = (a: RGB, b: RGB, k: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * k)) as RGB;
