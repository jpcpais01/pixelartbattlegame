/**
 * The summoning chamber: a moonlit sky shrine drawn at art resolution.
 *
 * A static layer (sky, nebula, moon, floating isles, the star gate arch,
 * terrace floor, the stepped altar and two crystal pillars) is painted once,
 * pixel by pixel with ordered dithering. Each frame adds the living parts:
 * aurora, twinkling and shooting stars, the gate's swirling portal, rune
 * stones orbiting the altar, an armillary of three tilted rings around a
 * growing star orb, crystal beams feeding it, and rising motes.
 *
 * `charge` (0..1) drives everything toward the burst; `tint` is the teased
 * rarity colour.
 */
export type RGB = [number, number, number];

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const bayer = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)];
const hex = (s: string): RGB => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const rgba = (c: RGB, a: number) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const SKY = ['#06041a', '#0d0930', '#1a1046', '#2c1858', '#4a2268'].map(hex);
const STONE = { ink: hex('#0a0716'), dk: hex('#221a3c'), md: hex('#33294f'), lt: hex('#4a3e70'), hi: hex('#6c5f9c'), mortar: hex('#181230') };
const GOLD: RGB = [240, 204, 128];
const TEAL: RGB = [70, 255, 210];
const INK_RGB: RGB = [10, 7, 22];

export class SummonScene {
  readonly W: number;
  readonly H: number;
  readonly cx: number;
  readonly orbY: number;
  readonly floorY: number;
  readonly altarY: number;
  readonly springY: number;
  readonly Ro: number;
  readonly Ri: number;
  private bg: HTMLCanvasElement;
  private stars: { x: number; y: number; p: number; big: boolean }[] = [];
  private shoot: { x: number; y: number; t: number; vx: number; vy: number } | null = null;
  private nextShoot = 1.5;
  private motes: { x: number; y: number; v: number; p: number; life: number }[] = [];
  private lit = [false, false];
  readonly crystals: { x: number; y: number }[];
  /** set by the owner each frame */
  charge = 0;
  tint: RGB = [79, 168, 255];
  /** 0 = rings in place, >0 seconds since the burst (rings fly apart) */
  burstT = -1;
  onIgnite: (i: number) => void = () => {};

  constructor(W: number, H: number) {
    this.W = W; this.H = H;
    this.cx = Math.round(W / 2);
    this.floorY = Math.round(H * 0.6);
    this.altarY = Math.round(H * 0.7);
    this.orbY = Math.round(H * 0.43);
    this.springY = Math.round(H * 0.34);
    this.Ro = Math.round(W * 0.37);
    this.Ri = Math.round(W * 0.29);
    const pw = 18, top = Math.round(H * 0.25);
    this.crystals = [{ x: Math.round(pw / 2 + 3), y: top - 9 }, { x: Math.round(W - pw / 2 - 3), y: top - 9 }];
    const r = rng(7);
    for (let i = 0; i < 46; i++) this.stars.push({ x: Math.floor(r() * W), y: Math.floor(r() * this.floorY * 0.85), p: r() * 6.28, big: r() < 0.18 });
    this.bg = this.paint();
  }

  // ------------------------------------------------------------ static layer
  private paint() {
    const { W, H, cx, floorY } = this;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d')!;
    const img = g.createImageData(W, H);
    const d = img.data;
    const set = (x: number, y: number, c: RGB) => {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = (y * W + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    };
    const get = (x: number, y: number): RGB => { const i = (y * W + x) * 4; return [d[i], d[i + 1], d[i + 2]]; };
    // sky with dithered bands and a violet horizon glow
    for (let y = 0; y < H; y++) {
      const f = Math.pow(y / floorY, 1.4) * (SKY.length - 1);
      for (let x = 0; x < W; x++) {
        const k = Math.min(SKY.length - 1, f);
        const i0 = Math.floor(k), fr = k - i0;
        let c = SKY[Math.min(SKY.length - 1, i0 + (fr > bayer(x, y) ? 1 : 0))];
        // nebula
        if (y < floorY) {
          const n = Math.sin(x * 0.045 + Math.sin(y * 0.031) * 2.2) + Math.sin(y * 0.052 + x * 0.013) + Math.sin((x + y) * 0.021 + 1.3) * 0.8;
          const m = (n - 1.2) / 1.4;
          if (m > bayer(x + 1, y + 2)) c = mix(c, x < W / 2 ? hex('#3c2a86') : hex('#1f4878'), 0.35 + 0.25 * clamp01(m));
          if (m > 0.75 + bayer(x, y) * 0.3) c = mix(c, hex('#8a6ad0'), 0.25);
        }
        set(x, y, c);
      }
    }
    const r = rng(11);
    for (let i = 0; i < 160; i++) {
      const x = Math.floor(r() * W), y = Math.floor(r() * floorY * 0.95);
      set(x, y, r() < 0.3 ? hex('#cfc8ff') : hex('#6f66aa'));
    }
    // moon
    const mx = Math.round(W * 0.8), my = Math.round(H * 0.1), mr = Math.max(12, Math.round(W * 0.075));
    const MOON = ['#2e2b5e', '#5d5a9c', '#a29ed8', '#e4e0ff', '#ffffff'].map(hex);
    const craters = [[-0.3, -0.2, 0.22], [0.25, 0.3, 0.16], [0.1, -0.45, 0.12], [-0.45, 0.35, 0.1]];
    for (let y = -mr - 4; y <= mr + 4; y++) for (let x = -mr - 4; x <= mr + 4; x++) {
      const dd = Math.hypot(x, y);
      if (dd > mr + 3.5) continue;
      if (dd > mr) { // halo
        if ((mr + 3.5 - dd) / 3.5 * 0.6 > bayer(mx + x, my + y)) set(mx + x, my + y, mix(get(mx + x, my + y), hex('#8a84d0'), 0.35));
        continue;
      }
      const nx = x / mr, ny = y / mr, nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      let l = clamp01(-0.62 * nx - 0.35 * ny + 0.7 * nz) * 1.05;
      for (const [cx0, cy0, cr] of craters) if (Math.hypot(nx - cx0, ny - cy0) < cr) l *= Math.hypot(nx - cx0 + 0.04, ny - cy0 + 0.04) < cr * 0.8 ? 0.72 : 1.08;
      const k = clamp01(l) * (MOON.length - 1) + (bayer(mx + x, my + y) - 0.5) * 0.8;
      set(mx + x, my + y, MOON[Math.max(0, Math.min(MOON.length - 1, Math.round(k)))]);
    }
    // horizon clouds
    for (let i = 0; i < 14; i++) {
      const px = r() * W, py = floorY - 6 - r() * 26, rx = 18 + r() * 30, ry = 5 + r() * 7;
      for (let y = Math.floor(py - ry); y <= py + ry; y++) for (let x = Math.floor(px - rx); x <= px + rx; x++) {
        const q = ((x - px) / rx) ** 2 + ((y - py) / ry) ** 2;
        if (q > 1 || y >= floorY || x < 0 || x >= W || y < 0) continue;
        if ((1 - q) * 2.2 < bayer(x, y)) continue;
        const top = (y - (py - ry)) / (ry * 2);
        set(x, y, top < 0.3 ? hex('#6a3f8e') : top < 0.6 ? hex('#4a2a72') : hex('#341f5a'));
      }
    }
    // floating isles
    const isle = (ix: number, iy: number, w: number, hh: number) => {
      for (let y = 0; y < hh; y++) {
        const half = Math.round((w / 2) * (y < 3 ? 1 - (3 - y) * 0.08 : Math.pow(1 - (y - 3) / (hh - 3), 0.8)) + Math.sin(y * 1.7 + ix) * 1.2);
        for (let x = -half; x <= half; x++) {
          const c = y === 0 ? hex('#5c4890') : y < 3 ? hex('#3e2f6c') : x > half * 0.3 ? hex('#1a1234') : hex('#241a44');
          set(Math.round(ix + x), Math.round(iy + y), c);
        }
      }
      // tiny trees and a glowing window
      for (let k = -1; k <= 1; k++) for (let t = 0; t < 4; t++) set(Math.round(ix + k * w * 0.25), Math.round(iy - 1 - t), hex('#2a1f4e'));
      set(Math.round(ix + 2), Math.round(iy + 4), hex('#ffd47a'));
    };
    isle(W * 0.14, H * 0.4, Math.max(22, W * 0.14), 22);
    isle(W * 0.9, H * 0.33, Math.max(16, W * 0.1), 16);
    isle(W * 0.62, H * 0.2, 12, 9);
    // terrace floor in perspective
    const vpY = H * 0.3;
    for (let y = floorY; y < H; y++) {
      const depth = (y - floorY) / (H - floorY);
      const row = Math.floor(Math.pow(depth, 0.7) * 14);
      const rowEdge = Math.floor(Math.pow((y + 1 - floorY) / (H - floorY), 0.7) * 14) !== row;
      for (let x = 0; x < W; x++) {
        const xb = cx + (x - cx) * (H - vpY) / (y - vpY);
        const col = Math.floor(xb / 20 + (row % 2) * 0.5);
        const colEdge = Math.floor((cx + (x + 1 - cx) * (H - vpY) / (y - vpY)) / 20 + (row % 2) * 0.5) !== col;
        let c = (col + row) % 2 ? STONE.md : STONE.dk;
        if (rowEdge || colEdge) c = STONE.mortar;
        else if ((x * 7 + y * 13) % 23 === 0) c = STONE.lt;
        // haze toward the horizon, vignette to the sides
        const haze = (1 - depth) * 0.55;
        if (haze > bayer(x, y)) c = mix(c, hex('#4a2a6e'), 0.45);
        const side = Math.abs(x - cx) / (W / 2);
        if (side * side * 0.8 > bayer(x + 2, y)) c = mix(c, STONE.ink, 0.45);
        set(x, y, c);
      }
    }
    // balustrade along the back edge (gap for the gate)
    for (let x = 0; x < W; x++) {
      if (Math.abs(x - cx) < this.Ri) continue;
      set(x, floorY - 7, STONE.hi); set(x, floorY - 6, STONE.lt); set(x, floorY - 5, STONE.dk);
      if (x % 7 === 0) for (let y = floorY - 4; y < floorY; y++) { set(x, y, STONE.lt); set(x + 1, y, STONE.md); set(x + 2, y, STONE.dk); }
      set(x, floorY, STONE.ink);
    }
    // gate arch
    const { Ro, Ri, springY } = this;
    for (let y = springY - Ro - 6; y <= floorY; y++) for (let x = cx - Ro - 4; x <= cx + Ro + 4; x++) {
      const dx = x - cx, dy = y - springY;
      let c: RGB | null = null;
      if (dy <= 0) {
        const dd = Math.hypot(dx, dy);
        if (dd >= Ri && dd <= Ro) {
          const a = Math.atan2(-dy, dx); // 0..pi
          const seg = (a / Math.PI) * 13;
          const key = Math.abs(a - Math.PI / 2) < 0.1;
          const rr = (dd - Ri) / (Ro - Ri);
          c = rr < 0.18 ? STONE.hi : rr > 0.86 ? STONE.dk : STONE.md;
          if (!key && seg - Math.floor(seg) < 0.07) c = STONE.mortar;
          if (key) c = rr < 0.18 ? hex('#8a7cc0') : STONE.lt;
          if (dd > Ro - 1) c = STONE.ink;
        } else if (Math.abs(dx) < 8 && dy > -Ro - 6 && dy < -Ro + 2 && dd > Ro) {
          c = dy < -Ro - 4 ? STONE.hi : STONE.lt; // keystone crown
        }
      } else {
        const ax = Math.abs(dx);
        if (ax >= Ri && ax <= Ro) {
          const rr = (ax - Ri) / (Ro - Ri);
          const course = Math.floor(dy / 9);
          c = rr < 0.18 ? STONE.hi : rr > 0.86 ? STONE.dk : STONE.md;
          if (dy % 9 === 0) c = STONE.mortar;
          else if (Math.floor(rr * 2 + (course % 2) * 0.5) !== Math.floor(((ax + 1 - Ri) / (Ro - Ri)) * 2 + (course % 2) * 0.5)) c = STONE.mortar;
          if (ax > Ro - 1) c = STONE.ink;
        }
        // capitals at the spring line
        if (dy >= 0 && dy < 4 && ax >= Ri - 3 && ax <= Ro + 3) c = dy === 0 ? STONE.hi : dy === 3 ? STONE.ink : STONE.lt;
      }
      if (c) set(x, y, c);
    }
    // portal interior: deep void
    for (let y = springY - Ri; y < floorY; y++) for (let x = cx - Ri; x < cx + Ri; x++) {
      const dx = x - cx, dy = y - springY;
      if (dy < 0 ? Math.hypot(dx, dy) < Ri : Math.abs(dx) < Ri) {
        const v = 1 - Math.hypot(dx / Ri, (dy - Ri * 0.3) / (Ri * 1.4));
        set(x, y, v * 1.5 > bayer(x, y) ? hex('#140c34') : hex('#0a0620'));
      }
    }
    // altar: three stepped drums
    const steps = [[0.42, 0, 7], [0.32, 7, 6], [0.22, 13, 6]];
    for (const [rf, off, hh] of steps) {
      const rx = Math.round(W * rf), ry = Math.round(rx * 0.3), top = this.altarY - off;
      for (let y = top - ry; y <= top + ry + hh; y++) for (let x = cx - rx; x <= cx + rx; x++) {
        const nx = (x - cx) / rx;
        if (Math.abs(nx) > 1) continue;
        const e = Math.sqrt(1 - nx * nx) * ry;
        if (y >= top - e && y <= top + e) {
          // top face
          const rim = y > top + e - 1.5;
          const ring = Math.abs(Math.hypot(nx, (y - top) / ry) - 0.72) < 0.05;
          set(x, y, rim ? STONE.hi : ring ? STONE.mortar : (Math.abs(nx) + (y - top) / ry * 0.3) * 0.7 > bayer(x, y) ? STONE.md : STONE.lt);
        } else if (y > top + e && y <= top + e + hh) {
          const k = y - (top + e);
          const shade = Math.abs(nx) > 0.75 ? STONE.dk : nx > 0.2 ? STONE.md : STONE.lt;
          set(x, y, k >= hh - 0.5 ? STONE.ink : k < 1 ? STONE.hi : (x - cx + 400) % 11 === 0 ? STONE.mortar : shade);
        }
      }
    }
    // pillars
    const ptop = Math.round(H * 0.25), pw = 18;
    const pillar = (x0: number, flip: boolean) => {
      for (let y = ptop; y < H; y++) {
        const cap = y - ptop < 6, base = y > H - 14;
        const w = cap || base ? pw + 6 : pw;
        const xs = x0 - (w - pw) / 2;
        for (let i = 0; i < w; i++) {
          const f = i / (w - 1);
          const lightSide = flip ? 1 - f : f; // lit toward the centre
          let c = lightSide > 0.78 ? STONE.hi : lightSide > 0.45 ? STONE.lt : lightSide > 0.15 ? STONE.md : STONE.dk;
          if (i === 0 || i === w - 1) c = STONE.ink;
          if (!cap && !base && (y - ptop) % 30 < 2) c = (y - ptop) % 30 === 0 ? STONE.hi : STONE.ink;
          if (!cap && !base && (i === 4 || i === w - 5) && (y - ptop) % 30 > 3) c = mix(c, STONE.ink, 0.4); // flutes
          if (cap && y === ptop) c = STONE.hi;
          set(Math.round(xs + i), y, c);
        }
      }
      // crystal cradle
      for (let k = 0; k < 4; k++) for (let i = -5 + k; i <= 5 - k; i++) set(Math.round(x0 + pw / 2 + i), ptop - 1 - k, k === 3 ? STONE.hi : STONE.lt);
    };
    pillar(3 - 0, false);
    pillar(W - 3 - pw, true);
    // foreground crystal clusters framing the bottom corners
    const shard = (bx: number, by: number, hgt: number, wid: number, lean: number, c: RGB, lt: RGB, dk: RGB) => {
      for (let k = 0; k < hgt; k++) {
        const f = k / hgt;
        const half = Math.max(0, wid * (f < 0.25 ? f / 0.25 : 1));
        const xc = bx + lean * (hgt - k);
        for (let dx = -Math.round(half); dx <= Math.round(half); dx++) {
          const e = Math.abs(dx) >= Math.round(half);
          set(Math.round(xc + dx), by - hgt + k, e ? INK_RGB : dx < 0 ? lt : dx === 0 ? c : dk);
        }
      }
    };
    const CR = { c: hex('#7a5cd6'), lt: hex('#b9a2ff'), dk: hex('#3c2a7a') };
    const r2 = rng(5);
    for (const side of [0, 1]) {
      for (let i = 0; i < 9; i++) {
        const near = i / 9;
        const bx = side ? W - 2 - near * W * 0.2 - r2() * 8 : 2 + near * W * 0.2 + r2() * 8, hgt = (1 - near * 0.65) * (70 + r2() * 70) * (H / 600), wid = (5 + r2() * 5 - near * 2) * Math.max(1, H / 700);
        const lean = (side ? -1 : 1) * (0.1 + r2() * 0.3);
        shard(bx, H + 8, hgt, wid, lean, CR.c, CR.lt, CR.dk);
      }
      // a rock mound under them
      for (let y = H - 14; y < H; y++) for (let x = 0; x < 80; x++) {
        const xx = side ? W - 1 - x : x;
        if ((y - (H - 14)) / 14 > x / 80 * 0.9 - 0.1 + bayer(xx, y) * 0.2) set(xx, y, STONE.dk);
      }
    }
    g.putImageData(img, 0, 0);
    return cv;
  }

  // ------------------------------------------------------------ live layer
  update(dt: number, t: number) {
    // motes rise from the floor
    if (Math.random() < 0.6 + this.charge) {
      this.motes.push({ x: Math.random() * this.W, y: this.floorY + Math.random() * (this.H - this.floorY), v: 6 + Math.random() * 12 + this.charge * 20, p: Math.random() * 6, life: 0 });
    }
    for (const m of this.motes) { m.life += dt; m.y -= m.v * dt; }
    this.motes = this.motes.filter((m) => m.life < 3 && m.y > 0);
    if (t > this.nextShoot) {
      this.nextShoot = t + 2.5 + Math.random() * 3;
      this.shoot = { x: Math.random() * this.W * 0.8, y: Math.random() * this.H * 0.2, t: 0, vx: 180, vy: 70 };
    }
    if (this.shoot) { this.shoot.t += dt; if (this.shoot.t > 0.6) this.shoot = null; }
    for (let i = 0; i < 2; i++) if (!this.lit[i] && this.charge > (i ? 0.38 : 0.2)) { this.lit[i] = true; this.onIgnite(i); }
    if (this.burstT >= 0) this.burstT += dt;
  }

  draw(g: CanvasRenderingContext2D, t: number) {
    const { W, H, cx, charge: ch, tint } = this;
    g.drawImage(this.bg, 0, 0);
    g.globalCompositeOperation = 'lighter';
    // aurora ribbons
    const ac = mix(TEAL, tint, 0.45 + ch * 0.4);
    for (let band = 0; band < 2; band++) {
      const base = H * (0.13 + band * 0.08);
      for (let x = 0; x < W; x += 1) {
        const y = base + Math.sin(x * 0.028 + t * 0.45 + band * 2) * 9 + Math.sin(x * 0.011 - t * 0.25 + band) * 12;
        const a = (0.05 + 0.05 * Math.sin(x * 0.05 + t * 1.3 + band * 3)) * (1 + ch * 1.5);
        for (let k = 0; k < 4; k++) {
          g.fillStyle = rgba(ac, a * (1 - k / 4));
          g.fillRect(x, Math.round(y + k * 5), 1, 5);
        }
      }
    }
    // twinkling stars
    for (const s of this.stars) {
      const a = 0.25 + 0.75 * Math.max(0, Math.sin(t * 1.6 + s.p));
      g.fillStyle = `rgba(230,225,255,${a})`;
      g.fillRect(s.x, s.y, 1, 1);
      if (s.big && a > 0.8) { g.fillStyle = `rgba(200,190,255,${(a - 0.8) * 3})`; g.fillRect(s.x - 1, s.y, 3, 1); g.fillRect(s.x, s.y - 1, 1, 3); }
    }
    if (this.shoot) {
      const s = this.shoot, k = s.t / 0.6;
      for (let i = 0; i < 14; i++) {
        g.fillStyle = `rgba(255,250,230,${(1 - i / 14) * (1 - k)})`;
        g.fillRect(Math.round(s.x + s.vx * s.t - i * 2.5), Math.round(s.y + s.vy * s.t - i), 1, 1);
      }
    }
    this.portal(g, t);
    // floor light pool and altar grooves
    const pool = g.createRadialGradient(cx, this.altarY - 6, 0, cx, this.altarY - 6, W * (0.35 + ch * 0.25));
    pool.addColorStop(0, rgba(tint, 0.18 + ch * 0.3));
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = pool; g.fillRect(0, this.floorY - 30, W, H);
    const rx = Math.round(W * 0.22 * 0.72), ry = Math.round(rx * 0.3 / 0.72 * 0.72);
    const grooveA = 0.25 + ch * 0.75;
    for (let i = 0; i < 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const lit = 0.5 + 0.5 * Math.sin(a * 3 - t * (2 + ch * 10));
      g.fillStyle = rgba(mix(tint, [255, 255, 255], lit * 0.4), grooveA * (0.4 + lit * 0.6));
      g.fillRect(Math.round(cx + Math.cos(a) * rx), Math.round(this.altarY - 13 + Math.sin(a) * ry), 1, 1);
    }
    for (const x of [20, W - 20]) {
      const cg = g.createRadialGradient(x, H - 30, 0, x, H - 30, 70);
      cg.addColorStop(0, rgba(mix([150, 110, 255], tint, 0.4), 0.22 + 0.08 * Math.sin(t * 2 + x)));
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = cg; g.fillRect(x - 70, H - 100, 140, 100);
    }
    // crystals on the pillars
    this.crystals.forEach((c, i) => this.crystal(g, c.x, c.y, this.lit[i], t, i));
    g.globalCompositeOperation = 'source-over';
    // the armillary, rune stones and orb
    const stones = this.stonePos(t);
    for (const s of stones) if (s.z < 0) this.stone(g, s.x, s.y, s.z);
    if (this.burstT < 0 || this.burstT < 0.8) this.rings(g, t, false);
    g.globalCompositeOperation = 'lighter';
    if (this.burstT < 0) this.orb(g, t);
    g.globalCompositeOperation = 'source-over';
    if (this.burstT < 0 || this.burstT < 0.8) this.rings(g, t, true);
    for (const s of stones) if (s.z >= 0) this.stone(g, s.x, s.y, s.z);
    g.globalCompositeOperation = 'lighter';
    // beams from the crystals into the orb
    if (this.burstT < 0) this.crystals.forEach((c, i) => {
      if (!this.lit[i] || ch < 0.3) return;
      const a = Math.min(1, (ch - 0.3) * 3);
      const N = 10;
      let px = c.x, py = c.y;
      for (let k = 1; k <= N; k++) {
        const f = k / N;
        const nx = c.x + (cx - c.x) * f + (k < N ? (Math.random() - 0.5) * 6 : 0);
        const ny = c.y + (this.orbY - c.y) * f - Math.sin(f * Math.PI) * 18 + (k < N ? (Math.random() - 0.5) * 6 : 0);
        this.line(g, px, py, nx, ny, rgba(tint, 0.55 * a));
        this.line(g, px, py + 1, nx, ny + 1, `rgba(255,255,255,${0.7 * a})`);
        px = nx; py = ny;
      }
    });
    // motes
    for (const m of this.motes) {
      const a = Math.min(1, m.life * 2) * (1 - m.life / 3);
      g.fillStyle = rgba(mix(tint, [255, 240, 200], 0.4), a * 0.8);
      g.fillRect(Math.round(m.x + Math.sin(m.life * 3 + m.p) * 3), Math.round(m.y), 1, 1);
    }
    g.globalCompositeOperation = 'source-over';
  }

  private line(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, c: string) {
    g.fillStyle = c;
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * (i / n)), Math.round(y0 + (y1 - y0) * (i / n)), 1, 1);
  }

  private portal(g: CanvasRenderingContext2D, t: number) {
    const { cx, springY, Ri, floorY, charge: ch, tint } = this;
    g.save();
    g.beginPath();
    g.arc(cx, springY, Ri - 1, Math.PI, 0);
    g.rect(cx - Ri + 1, springY, Ri * 2 - 2, floorY - springY);
    g.clip();
    const pcx = cx, pcy = springY + 4;
    const glow = g.createRadialGradient(pcx, pcy, 0, pcx, pcy, Ri * 1.3);
    glow.addColorStop(0, rgba(mix(tint, [255, 255, 255], 0.3), 0.35 + ch * 0.5));
    glow.addColorStop(0.5, rgba(tint, 0.12 + ch * 0.25));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow; g.fillRect(cx - Ri, springY - Ri, Ri * 2, floorY - springY + Ri);
    const spin = t * (0.6 + ch * 4);
    for (let arm = 0; arm < 3; arm++) for (let i = 0; i < 140; i++) {
      const f = i / 140;
      const a = arm * 2.094 + f * 7 - spin;
      const r = f * Ri * 1.1;
      const x = pcx + Math.cos(a) * r, y = pcy + Math.sin(a) * r * 0.9;
      g.fillStyle = rgba(mix(tint, [255, 255, 255], (1 - f) * 0.6), (1 - f) * (0.35 + ch * 0.5));
      g.fillRect(Math.round(x), Math.round(y), 1, 1);
    }
    // portal rays falling onto the altar
    for (let i = 0; i < 7; i++) {
      const a = Math.PI / 2 + (i - 3) * 0.16 + Math.sin(t * 0.7 + i) * 0.03;
      g.fillStyle = rgba(tint, (0.04 + ch * 0.06) * (0.6 + 0.4 * Math.sin(t * 2 + i * 1.7)));
      g.beginPath(); g.moveTo(pcx, pcy);
      g.lineTo(pcx + Math.cos(a - 0.05) * 400, pcy + Math.sin(a - 0.05) * 400);
      g.lineTo(pcx + Math.cos(a + 0.05) * 400, pcy + Math.sin(a + 0.05) * 400);
      g.fill();
    }
    g.restore();
    // keystone gem
    const gy = springY - this.Ro - 2;
    g.fillStyle = rgba(tint, 0.9);
    g.fillRect(cx - 1, gy - 2, 3, 5); g.fillRect(cx - 2, gy - 1, 5, 3);
    g.fillStyle = '#fff'; g.fillRect(cx, gy - 1, 1, 1);
    const kg = g.createRadialGradient(cx, gy, 0, cx, gy, 14 + ch * 10);
    kg.addColorStop(0, rgba(tint, 0.5)); kg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = kg; g.fillRect(cx - 30, gy - 30, 60, 60);
  }

  private crystal(g: CanvasRenderingContext2D, x: number, y: number, lit: boolean, t: number, i: number) {
    const bob = Math.round(Math.sin(t * 1.5 + i * 2) * 1.5);
    const c: RGB = lit ? mix(this.tint, [255, 255, 255], 0.25) : [70, 60, 120];
    const a = lit ? 0.95 : 0.6;
    // a faceted diamond 7 wide, 11 tall
    for (let k = 0; k < 11; k++) {
      const half = k < 5 ? k * 0.75 : (10 - k) * 0.6;
      for (let dx = -Math.round(half); dx <= Math.round(half); dx++) {
        const shade = dx < 0 ? 1 : dx === 0 ? 0.85 : 0.55;
        g.fillStyle = rgba(mix([0, 0, 0], c, shade), a);
        g.fillRect(x + dx, y - 5 + k + bob, 1, 1);
      }
    }
    if (lit) {
      g.fillStyle = '#fff'; g.fillRect(x - 1, y - 3 + bob, 1, 3);
      const gl = g.createRadialGradient(x, y + bob, 0, x, y + bob, 22 + this.charge * 18);
      gl.addColorStop(0, rgba(this.tint, 0.55)); gl.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gl; g.fillRect(x - 45, y - 45, 90, 90);
    }
  }

  private stonePos(t: number) {
    const { cx, W, charge: ch } = this;
    const out: { x: number; y: number; z: number }[] = [];
    const spin = t * (0.25 + ch * 1.6);
    const fly = this.burstT > 0 ? this.burstT * 2.5 : 0;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + spin;
      const R = W * (0.34 + fly * 0.3);
      const lift = 4 * Math.sin(t * 1.3 + i * 1.7) + ch * 34 + 14;
      out.push({ x: cx + Math.cos(a) * R, y: this.altarY - 6 - lift + Math.sin(a) * R * 0.28, z: Math.sin(a) });
    }
    return out;
  }

  private stone(g: CanvasRenderingContext2D, x: number, y: number, z: number) {
    const xs = Math.round(x), ys = Math.round(y);
    const rows = [1, 3, 5, 5, 5, 5, 3, 3, 1];
    const dim = z < 0 ? 0.65 : 1;
    rows.forEach((w, k) => {
      for (let i = 0; i < w; i++) {
        const dx = i - (w - 1) / 2;
        const c = k === 0 || (k === 1 && dx < 0) ? STONE.hi : dx < 0 ? STONE.lt : STONE.md;
        g.fillStyle = rgba(mix(STONE.ink, c, dim), 1);
        g.fillRect(Math.round(xs + dx * 2), ys + k * 2, 2, 2);
      }
    });
    // glowing rune
    g.globalCompositeOperation = 'lighter';
    const a = (0.5 + this.charge * 0.5) * dim;
    g.fillStyle = rgba(mix(this.tint, [255, 255, 255], 0.3), a);
    g.fillRect(xs, ys + 5, 1, 7); g.fillRect(xs - 2, ys + 7, 5, 1); g.fillRect(xs - 1, ys + 10, 3, 1);
    const gl = g.createRadialGradient(xs, ys + 8, 0, xs, ys + 8, 12);
    gl.addColorStop(0, rgba(this.tint, a * 0.4)); gl.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gl; g.fillRect(xs - 13, ys - 5, 26, 26);
    g.globalCompositeOperation = 'source-over';
  }

  /** armillary: three tilted rings with beads, drawn in two halves around the orb */
  private rings(g: CanvasRenderingContext2D, t: number, front: boolean) {
    const { cx, orbY, charge: ch } = this;
    const grow = clamp01(t / 0.9);
    const ex = this.burstT > 0 ? 1 + this.burstT * 5 : 1;
    const fade = this.burstT > 0 ? 1 - this.burstT / 0.8 : 1;
    const RING = [[30, 1.18, 0.35, 0.7], [23, 1.28, -0.7, -1.0], [38, 1.36, 1.25, 0.45]];
    for (const [R0, tilt, roll0, sp] of RING) {
      const R = R0 * (this.W / 290) * (0.5 + 0.5 * grow) * ex * (1 + ch * 0.15);
      const roll = roll0 + t * 0.12 * (1 + ch * 3);
      const cr = Math.cos(roll), sr = Math.sin(roll), ct = Math.cos(tilt), st = Math.sin(tilt);
      const N = Math.round(R * 7);
      const col = mix(GOLD, this.tint, 0.35);
      for (let i = 0; i < N; i++) {
        const u = (i / N) * Math.PI * 2;
        const z = Math.sin(u) * st;
        if (front !== z >= 0) continue;
        const X = Math.cos(u) * R, Y = Math.sin(u) * R * ct;
        const x = cx + X * cr - Y * sr, y = orbY + X * sr + Y * cr;
        g.fillStyle = rgba(front ? col : mix(col, [20, 14, 40], 0.55), (front ? 0.95 : 0.7) * grow * fade);
        g.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      // beads
      const off = t * sp * (1 + ch * 5);
      for (let b = 0; b < 2; b++) {
        const u = off + b * Math.PI;
        const z = Math.sin(u) * st;
        if (front !== z >= 0) continue;
        const X = Math.cos(u) * R, Y = Math.sin(u) * R * ct;
        const x = Math.round(cx + X * cr - Y * sr), y = Math.round(orbY + X * sr + Y * cr);
        g.fillStyle = rgba(front ? [255, 255, 255] : mix(this.tint, [0, 0, 0], 0.4), grow * fade);
        g.fillRect(x - 1, y - 1, 2, 2);
        if (front) { g.fillStyle = rgba(this.tint, 0.8 * grow * fade); g.fillRect(x - 1, y + 1, 2, 1); }
      }
    }
  }

  /** compress: 0..1 squeeze before the burst */
  compress = 0;
  private orb(g: CanvasRenderingContext2D, t: number) {
    const { cx, orbY, charge: ch, tint } = this;
    const flick = 1 + Math.sin(t * 40) * 0.08 * ch;
    const r = Math.max(1.5, (2 + ch * 8) * (this.W / 290) * flick * (1 - this.compress * 0.75));
    const R = 18 + ch * 70;
    const gl = g.createRadialGradient(cx, orbY, 0, cx, orbY, R);
    gl.addColorStop(0, rgba(mix(tint, [255, 255, 255], 0.5), 0.75));
    gl.addColorStop(0.35, rgba(tint, 0.3));
    gl.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gl; g.fillRect(cx - R, orbY - R, R * 2, R * 2);
    for (let y = -Math.ceil(r); y <= r; y++) {
      const w = Math.floor(Math.sqrt(Math.max(0, r * r - y * y)));
      g.fillStyle = rgba(mix(tint, [255, 255, 255], 1 - Math.abs(y) / r * 0.6), 1);
      g.fillRect(cx - w, orbY + y, w * 2 + 1, 1);
    }
    // anamorphic flare
    const fl = (20 + ch * 90) * (1 + this.compress);
    for (let k = 0; k < 2; k++) {
      const lg = g.createLinearGradient(cx - fl, 0, cx + fl, 0);
      lg.addColorStop(0, 'rgba(0,0,0,0)'); lg.addColorStop(0.5, rgba(k ? [255, 255, 255] : tint, 0.6 * (0.3 + ch))); lg.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = lg; g.fillRect(cx - fl, orbY - k, fl * 2, 1 + (1 - k));
    }
    const vf = fl * 0.35;
    g.fillStyle = rgba([255, 255, 255], 0.35 * ch); g.fillRect(cx, orbY - vf, 1, vf * 2);
  }
}

// ------------------------------------------------------------------ card art
const cache = new Map<string, string>();

function cardCanvas(w: number, h: number) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(w, h);
  const set = (x: number, y: number, c: RGB, a = 255) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const i = (y * w + x) * 4;
    img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = a;
  };
  return { cv, g, img, set };
}

const RAR: Record<string, { c: RGB; lt: RGB; dk: RGB }> = {
  rare: { c: [79, 168, 255], lt: [190, 230, 255], dk: [30, 70, 130] },
  epic: { c: [196, 107, 255], lt: [236, 200, 255], dk: [90, 40, 140] },
  legendary: { c: [255, 180, 58], lt: [255, 240, 170], dk: [150, 80, 20] },
};
const INK: RGB = [7, 6, 13];

function corners(set: (x: number, y: number, c: RGB) => void, w: number, h: number, ins: number, c: RGB, hi: RGB) {
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const ox = sx > 0 ? ins : w - 1 - ins, oy = sy > 0 ? ins : h - 1 - ins;
    for (let k = 0; k < 5; k++) { set(ox + sx * k, oy, c); set(ox, oy + sy * k, c); }
    set(ox + sx * 2, oy + sy * 2, hi);
    set(ox + sx, oy + sy, c);
  }
}

/** ornate pixel card back for a rarity, as a data URL */
export function cardBack(w: number, h: number, rarity: string): string {
  const key = `b${w}x${h}${rarity}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const R = RAR[rarity];
  const { cv, g, img, set } = cardCanvas(w, h);
  const top: RGB = [42, 32, 92], bot: RGB = [16, 12, 40];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c = mix(top, bot, y / h);
    if (((x + y) % 5 === 0 || (x - y + 1000) % 5 === 0) && x > 4 && y > 4 && x < w - 5 && y < h - 5) c = mix(c, R.dk, 0.55);
    if (x + y < 14 && bayer(x, y) < 0.4) c = mix(c, [255, 255, 255], 0.08);
    set(x, y, c);
  }
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    if (e === 0) set(x, y, INK);
    else if (e === 1) set(x, y, x === 1 || y === 1 ? R.lt : R.c);
    else if (e === 2) set(x, y, INK);
    else if (e === 4 && (x + y) % 2 === 0) set(x, y, mix(GOLD, R.c, 0.3));
  }
  corners(set, w, h, 4, GOLD, [255, 255, 255]);
  // medallion
  const mx = Math.floor(w / 2), my = Math.floor(h / 2), mr = Math.max(7, Math.floor(Math.min(w, h) * 0.3));
  for (let y = -mr - 3; y <= mr + 3; y++) for (let x = -mr - 3; x <= mr + 3; x++) {
    const d = Math.hypot(x, y);
    if (d <= mr - 0.5) set(mx + x, my + y, d > mr - 2.5 && (Math.round(Math.atan2(y, x) * mr) % 2 === 0) ? R.c : mix([14, 10, 34], R.dk, 0.3 * (1 - d / mr)));
    else if (d <= mr + 0.5) set(mx + x, my + y, GOLD);
    else if (d <= mr + 1.5) set(mx + x, my + y, INK);
    const a = Math.atan2(y, x);
    if (d > mr + 1.5 && d <= mr + 3.2 && Math.abs(((a / (Math.PI / 4)) % 1 + 1) % 1 - 0.5) > 0.42) set(mx + x, my + y, GOLD);
  }
  // four-point star
  for (let y = -mr; y <= mr; y++) for (let x = -mr; x <= mr; x++) {
    const ax = Math.abs(x), ay = Math.abs(y);
    const inV = ax / (mr * 0.2) + ay / (mr * 0.8) <= 1, inH = ax / (mr * 0.6) + ay / (mr * 0.18) <= 1;
    if (!inV && !inH) continue;
    const d = Math.hypot(x, y) / mr;
    set(mx + x, my + y, d < 0.18 ? [255, 255, 255] : d < 0.45 ? R.lt : R.c);
  }
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) set(mx + Math.round(dx * mr * 0.5), my + Math.round(dy * mr * 0.5), R.lt);
  // gems top and bottom
  for (const gy of [6, h - 7]) {
    for (let k = -2; k <= 2; k++) for (let j = -(2 - Math.abs(k)); j <= 2 - Math.abs(k); j++) set(mx + j, gy + k, Math.abs(j) + Math.abs(k) === 2 ? INK : R.c);
    set(mx - 0, gy - 1, [255, 255, 255]);
  }
  g.putImageData(img, 0, 0);
  const url = cv.toDataURL();
  cache.set(key, url);
  return url;
}

/** pixel frame overlay for a card face (transparent centre) */
export function cardFrame(w: number, h: number, rarity: string): string {
  const key = `f${w}x${h}${rarity}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const R = RAR[rarity];
  const { cv, g, img, set } = cardCanvas(w, h);
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    const e = Math.min(x, y, w - 1 - x, h - 1 - y);
    if (e === 0) set(x, y, INK);
    else if (e === 1) set(x, y, x === 1 || y === 1 ? R.lt : R.c);
    else if (e === 2) set(x, y, INK);
  }
  corners(set, w, h, 1, rarity === 'legendary' ? [255, 255, 255] : R.lt, [255, 255, 255]);
  if (rarity === 'legendary') {
    const mx = Math.floor(w / 2);
    // little crown on the top edge
    for (let x = -4; x <= 4; x++) { set(mx + x, 2, GOLD); set(mx + x, 3, INK); }
    for (const x of [-4, 0, 4]) { set(mx + x, 1, GOLD); set(mx + x, 0, [255, 255, 255]); }
  }
  g.putImageData(img, 0, 0);
  const url = cv.toDataURL();
  cache.set(key, url);
  return url;
}
