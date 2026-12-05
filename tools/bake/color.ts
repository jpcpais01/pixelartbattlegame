/**
 * Colour helpers for the baker: hue-shifted ramps (cool, saturated shadows,
 * warm, desaturated highlights), the core of the game's pixel-art look.
 */
export type RGB = [number, number, number];

export function hex(h: string): RGB {
  const n = parseInt(h.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function toHex(c: RGB): string {
  return '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

export function hsl(h: number, s: number, l: number): RGB {
  h = ((h % 360) + 360) % 360;
  s = Math.max(0, Math.min(1, s));
  l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}

export function toHsl(c: RGB): [number, number, number] {
  const r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
  }
  return [h, s, l];
}

/** Move hue `h` toward `target` by `amt` degrees along the short way. */
function hueToward(h: number, target: number, amt: number): number {
  let d = ((target - h + 540) % 360) - 180;
  const step = Math.sign(d) * Math.min(Math.abs(d), amt);
  return h + step;
}

/**
 * Build a 5-step ramp around a base colour (index 2 = base).
 * Shadows shift toward blue-violet and gain saturation; highlights shift
 * toward warm yellow and lose a little saturation.
 */
export function ramp(base: string | RGB, opts: { shift?: number; spread?: number; satShadow?: number; hiWarm?: number } = {}): RGB[] {
  const [h, s, l] = toHsl(typeof base === 'string' ? hex(base) : base);
  const shift = opts.shift ?? 14;
  const spread = opts.spread ?? 1;
  const hiWarm = opts.hiWarm ?? 1;
  const out: RGB[] = [];
  const steps = [-2, -1, 0, 1, 2];
  for (const k of steps) {
    let hh = h, ss = s, ll = l;
    if (k < 0) {
      hh = hueToward(h, 255, shift * -k);
      ss = Math.min(1, s * (1 + 0.12 * -k * (opts.satShadow ?? 1)) + 0.04 * -k);
      ll = l * Math.pow(0.66, -k * spread);
    } else if (k > 0) {
      hh = hueToward(h, 55, shift * k * 0.8 * hiWarm);
      ss = s * Math.pow(0.86, k);
      ll = l + (1 - l) * (1 - Math.pow(0.62, k * spread));
    }
    out.push(hsl(hh, ss, ll));
  }
  return out;
}

export function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function darken(c: RGB, f: number): RGB {
  const [h, s, l] = toHsl(c);
  return hsl(hueToward(h, 255, 20), Math.min(1, s + 0.1), l * f);
}
