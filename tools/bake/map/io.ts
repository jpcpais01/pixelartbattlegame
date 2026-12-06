/** PNG output helpers for the map baker. */
import fs from 'node:fs';
import { PNG } from 'pngjs';
import type { Img } from './shade';

export function writePng(path: string, w: number, h: number, data: Uint8ClampedArray) {
  const p = new PNG({ width: w, height: h });
  p.data.set(data);
  fs.writeFileSync(path, PNG.sync.write(p, { colorType: 6 }));
}

/** preview: composite colour over a flat sky colour, scaled up */
export function preview(path: string, img: Img, scale = 2, bg = [150, 160, 200]) {
  const W = img.w * scale, H = img.h * scale;
  const out = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const si = (((y / scale) | 0) * img.w + ((x / scale) | 0)) * 4, di = (y * W + x) * 4;
    const a = img.color[si + 3] > 0;
    out[di] = a ? img.color[si] : bg[0]; out[di + 1] = a ? img.color[si + 1] : bg[1]; out[di + 2] = a ? img.color[si + 2] : bg[2]; out[di + 3] = 255;
  }
  writePng(path, W, H, out);
}
