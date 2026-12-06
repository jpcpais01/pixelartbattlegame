/**
 * Rune callouts: special-move names typed onto the screen in the Aether Rune
 * display face (tools/font/rune.ts).
 *
 * Every word is rendered per frame into an art-pixel canvas (CSS-upscaled
 * with integer device pixels), so each beat is a true pixel-art frame:
 *   type    letters arrive one by one behind a block caret; each one is cut in
 *           two halves that slide together (a sword-slice), flashes white with
 *           a tinted halo, kicks a couple of sparks and settles on its ramp
 *   glint   once typed, a diagonal light sweeps across the word
 *   out     letter by letter, each glyph folds row by row into its centre
 *           line, flares white and burns out, shedding embers
 * No box, no description: just the name.
 *
 * Driven by update(dt) from the app frame (so it is deterministic under
 * window.__frame stepping).
 */
import { U } from './core';
import { hex2rgb, lighten, darken } from './art';
import { runeGlyph, sheared, advance, SPACE, CAP } from '../../tools/font/rune';

type RGB = [number, number, number];
const INK: RGB = [7, 6, 13];

export interface RuneOpts {
  color: string;
  /** glyph pixel -> art pixels */
  scale: number;
  /** seconds per letter */
  speed?: number;
  /** seconds fully visible after the glint */
  hold?: number;
  /** dissolve seconds */
  out?: number;
  /** wrap width in art px */
  maxW?: number;
  /** slide distance of the slice halves, in glyph px */
  slice?: number;
}

interface Letter {
  glyph: string[];
  x: number; // art px (top-left of the sheared glyph cell)
  y: number;
  i: number;
  w: number;
}

interface Spark { x: number; y: number; vx: number; vy: number; t: number; life: number; c: RGB }

/** wrap upper-cased words into lines that fit `maxW` art px at `scale` */
function layout(text: string, scale: number, maxW: number) {
  const words = text.toUpperCase().split(/\s+/).filter(Boolean);
  const wordW = (w: string) => [...w].reduce((s, ch) => s + (runeGlyph(ch) ? advance(runeGlyph(ch)!) : SPACE), 0) * scale;
  const lines: string[][] = [];
  let cur: string[] = [];
  let curW = 0;
  for (const w of words) {
    const ww = wordW(w);
    const add = cur.length ? SPACE * scale + ww : ww;
    if (cur.length && curW + add > maxW) { lines.push(cur); cur = [w]; curW = ww; }
    else { cur.push(w); curW += add; }
  }
  if (cur.length) lines.push(cur);
  return { lines: lines.map((l) => l.join(' ')), widths: lines.map((l) => l.reduce((s, w, i) => s + wordW(w) + (i ? SPACE * scale : 0), 0)) };
}

/** widest single-line width (art px) for a text at scale 1 */
export function runeWidth(text: string) {
  return layout(text, 1, 1e9).widths[0] ?? 0;
}

export class RuneText {
  el: HTMLCanvasElement;
  /** canvas size in art px */
  w: number;
  h: number;
  t = 0;
  private g: CanvasRenderingContext2D;
  private img: ImageData;
  private letters: Letter[] = [];
  private sparks: Spark[] = [];
  private ramp: RGB[];
  private glow: RGB;
  readonly pad: number;
  private seed = 1;
  readonly typed: number;
  private outAt: number;
  readonly end: number;
  private spd: number;
  private outD: number;
  private slice: number;
  private cell: number;
  forcedOut = false;

  constructor(text: string, public o: RuneOpts) {
    const s = Math.max(1, Math.round(o.scale));
    this.spd = o.speed ?? 0.035;
    this.outD = o.out ?? 0.35;
    this.slice = o.slice ?? 3;
    this.ramp = [lighten(o.color, 0.88), lighten(o.color, 0.6), lighten(o.color, 0.28), o.color, darken(o.color, 0.32)].map(hex2rgb);
    this.glow = hex2rgb(lighten(o.color, 0.15));
    const lay = layout(text, s, o.maxW ?? 1e9);
    this.cell = (CAP + 1) * s;
    const lineGap = 3 * s;
    const textW = Math.max(1, ...lay.widths) + 2 * s;
    const textH = lay.lines.length * this.cell + (lay.lines.length - 1) * lineGap;
    this.pad = 6 + s * 2;
    this.w = textW + this.pad * 2;
    this.h = textH + this.pad * 2;
    let i = 0;
    lay.lines.forEach((line, li) => {
      let x = this.pad + Math.floor((textW - 2 * s - lay.widths[li]) / 2);
      const y = this.pad + li * (this.cell + lineGap);
      for (const ch of line) {
        const g0 = runeGlyph(ch);
        if (!g0) { x += SPACE * s; continue; }
        this.letters.push({ glyph: sheared(g0), x, y, i: i++, w: advance(g0) * s });
        x += advance(g0) * s;
      }
    });
    this.typed = this.letters.length * this.spd + 0.12;
    this.outAt = this.typed + 0.42 + (o.hold ?? 0.6);
    this.end = this.outAt + this.outD + this.letters.length * 0.012 + 0.35;
    this.el = document.createElement('canvas');
    this.el.width = this.w;
    this.el.height = this.h;
    this.el.className = 'rune pxc';
    this.el.style.width = `calc(var(--px) * ${this.w})`;
    this.el.style.height = `calc(var(--px) * ${this.h})`;
    this.g = this.el.getContext('2d')!;
    this.img = this.g.createImageData(this.w, this.h);
    this.draw(0);
  }

  get done() { return this.t >= this.end; }
  get visible() { return this.t < this.outAt + this.outD; }

  /** start dissolving now (e.g. a newer callout needs the room) */
  dismiss(fast = 0.18) {
    if (this.t >= this.outAt) return;
    this.forcedOut = true;
    this.t = Math.max(this.t, this.typed);
    this.outAt = this.t;
    this.outD = fast;
    (this as { end: number }).end = this.outAt + this.outD + this.letters.length * 0.012 + 0.3;
  }

  private rnd() {
    this.seed = (this.seed * 1103515245 + 12345) & 0x7fffffff;
    return this.seed / 0x7fffffff;
  }

  update(dt: number) {
    this.t += dt;
    for (const p of this.sparks) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 18 * dt;
      p.vx *= 1 - dt * 2;
    }
    this.sparks = this.sparks.filter((p) => p.t < p.life);
    this.draw(dt);
  }

  private draw(dt: number) {
    const { w, h, t } = this;
    const s = Math.max(1, Math.round(this.o.scale));
    const d = this.img.data;
    d.fill(0);
    // ink layer: 0 empty, else ramp index + 1 (or 9 = white flash)
    const ink = new Uint8Array(w * h);
    const glow = new Uint8Array(w * h);
    let caretX = -1, caretY = 0;
    const glintOn = t >= this.typed && t < this.typed + 0.42;
    const gpos = glintOn ? ((t - this.typed) / 0.42) * (w + 40) - 20 : -999;
    for (const L of this.letters) {
      const lt = t - L.i * this.spd;
      if (lt < 0) {
        if (caretX < 0) { caretX = L.x; caretY = L.y; }
        continue;
      }
      // out progress for this letter
      const op = t < this.outAt ? 0 : Math.min(1, (t - this.outAt - L.i * 0.012) / Math.max(0.01, this.outD));
      if (op >= 1) continue;
      // pop frames
      const k = lt < 0.035 ? 0 : lt < 0.07 ? 1 : lt < 0.12 ? 2 : 3;
      const sl = k === 0 ? this.slice : k === 1 ? 1 : 0;
      const dy = k === 0 ? -s : k === 1 ? Math.min(1, s) : 0;
      const half = Math.floor(CAP / 2);
      // out: the glyph folds into its centre row (whole glyph rows at a time), flares white and is gone
      const keep = op <= 0 ? 99 : (1 - op) * (half + 1.5);
      const flare = op > 0.55;
      L.glyph.forEach((row, gy) => {
        if (Math.abs(gy - half) > keep) {
          // the row that just folded away sheds an ember
          if (op > 0 && Math.abs(gy - half) <= keep + 0.5 && this.rnd() < 0.18 && this.sparks.length < 50) {
            this.sparks.push({ x: L.x + this.rnd() * L.w, y: L.y + gy * s, vx: (this.rnd() - 0.5) * 16, vy: -8 - this.rnd() * 16, t: 0, life: 0.3 + this.rnd() * 0.3, c: this.rnd() < 0.5 ? [255, 255, 255] : this.ramp[1] });
          }
          return;
        }
        const dx = (gy <= half ? sl : -sl) * s;
        // folding rows slide toward the centre line
        const fold = op > 0 ? Math.round((half - gy) * s * Math.min(1, op * 1.6)) : 0;
        for (let gx = 0; gx < row.length; gx++) {
          if (row[gx] !== '#') continue;
          let ci: number;
          if (k <= 1 || flare) ci = 9;
          else {
            ci = gy <= 0 ? 0 : gy <= 2 ? 1 : gy <= 4 ? 2 : gy <= 6 ? 3 : 4;
            if (k === 2 || op > 0.2) ci = Math.max(0, ci - 2);
            // stroke tops catch the light
            if (gy > 0 && (L.glyph[gy - 1]?.[gx] ?? '.') !== '#' && ci > 0) ci--;
          }
          for (let by = 0; by < s; by++) for (let bx = 0; bx < s; bx++) {
            const x = L.x + gx * s + bx + dx, y = L.y + gy * s + by + dy + fold;
            if (x < 0 || y < 0 || x >= w || y >= h) continue;
            let c = ci === 9 ? 9 : ci + 1;
            if (glintOn) {
              const gd = x - (h - y) * 0.7 - gpos;
              if (gd >= 0 && gd < 2 + s) c = 9;
              else if (gd >= -2 * s && gd < 0 && c !== 9) c = Math.max(1, c - 2);
            }
            ink[y * w + x] = c;
            if (k <= 1) glow[y * w + x] = 1;
          }
        }
      });
      // sparks as each letter lands
      if (lt < dt + 1e-6 || (lt >= 0 && lt - dt < 0)) {
        for (let n = 0; n < 2; n++) {
          this.sparks.push({ x: L.x + L.w * this.rnd(), y: L.y + (this.rnd() < 0.5 ? 0 : this.cell), vx: (this.rnd() - 0.5) * 40, vy: -14 - this.rnd() * 22, t: 0, life: 0.25 + this.rnd() * 0.25, c: this.rnd() < 0.5 ? [255, 255, 255] : this.ramp[1] });
        }
      }
    }
    // caret: block cursor ahead of the typing, then two blinks
    const tLast = this.letters.length ? this.letters[this.letters.length - 1] : null;
    if (caretX < 0 && tLast && t < this.typed + 0.4) {
      const blink = Math.floor((t - this.typed) / 0.12) % 2 === 0;
      if (blink) { caretX = tLast.x + tLast.w + s; caretY = tLast.y; }
    }
    // composite
    const put = (i: number, c: RGB, a = 255) => { d[i * 4] = c[0]; d[i * 4 + 1] = c[1]; d[i * 4 + 2] = c[2]; d[i * 4 + 3] = a; };
    // halo: the arriving glyphs grow a dithered tinted rim (2 px past the outline) that hugs their shape
    const R = 3;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (ink[i] || ((x + y) & 1)) continue;
      let near = false;
      for (let oy = -R; oy <= R && !near; oy++) for (let ox = -R; ox <= R; ox++) {
        if (Math.abs(ox) + Math.abs(oy) > R + 1) continue;
        const X = x + ox, Y = y + oy;
        if (X >= 0 && Y >= 0 && X < w && Y < h && glow[Y * w + X]) { near = true; break; }
      }
      if (near) put(i, this.glow, 200);
    }
    // outline (8-neighbour) + drop shadow
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (ink[i]) continue;
      let near = false;
      for (let oy = -1; oy <= 1 && !near; oy++) for (let ox = -1; ox <= 1; ox++) {
        const X = x + ox, Y = y + oy;
        if (X >= 0 && Y >= 0 && X < w && Y < h && ink[Y * w + X]) { near = true; break; }
      }
      if (near) { put(i, INK); continue; }
      // shadow: ink somewhere 2..s+1 pixels above
      for (let k = 2; k <= s + 1; k++) {
        const Y = y - k;
        if (Y >= 0 && ink[Y * w + x]) { put(i, INK, 170); break; }
      }
    }
    for (let i = 0; i < w * h; i++) {
      const c = ink[i];
      if (!c) continue;
      put(i, c === 9 ? [255, 255, 255] : this.ramp[c - 1] ?? this.ramp[0]);
    }
    if (caretX >= 0) {
      const cw = Math.max(2, s + 1);
      for (let y = caretY + s; y < caretY + CAP * s + s; y++) for (let x = caretX; x < caretX + cw; x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        put(y * w + x, x === caretX ? [255, 255, 255] : this.ramp[1]);
      }
      for (let y = caretY + s - 1; y <= caretY + CAP * s + s; y++) for (const x of [caretX - 1, caretX + cw]) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = y * w + x;
        if (!d[i * 4 + 3]) put(i, INK);
      }
    }
    for (const p of this.sparks) {
      const x = Math.round(p.x), y = Math.round(p.y);
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const fade = 1 - p.t / p.life;
      if (fade < 0.3 && ((x + y) & 1)) continue;
      put(y * w + x, p.c);
    }
    this.g.putImageData(this.img, 0, 0);
  }
}

// ------------------------------------------------------------------ callout manager
interface Item {
  rt: RuneText;
  wrap: HTMLElement;
  kind: 'special' | 'title' | 'banner';
  uid?: number;
  anchor: () => { x: number; y: number } | null;
  last: { x: number; y: number };
  born: number;
}

/**
 * Places rune texts on screen. Hero specials hang above their caster (at most
 * two at once; a third pushes the oldest out, and repeats of the same hero
 * restart in place); legendary titles take the stage and clear the rest.
 */
export class Callouts {
  root: HTMLElement;
  private items: Item[] = [];
  private clock = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.className = 'callouts';
    parent.appendChild(this.root);
  }

  private add(rt: RuneText, kind: Item['kind'], anchor: Item['anchor'], uid?: number) {
    const wrap = document.createElement('div');
    wrap.className = 'callout ' + kind;
    wrap.appendChild(rt.el);
    this.root.appendChild(wrap);
    const a = anchor() ?? { x: innerWidth / 2, y: innerHeight / 2 };
    const it: Item = { rt, wrap, kind, uid, anchor, last: a, born: this.clock };
    this.items.push(it);
    this.place();
    return it;
  }

  get titleActive() {
    return this.items.some((i) => i.kind === 'title' && i.rt.visible);
  }

  /** a hero special: small, above the caster */
  special(text: string, color: string, uid: number, anchor: () => { x: number; y: number } | null) {
    if (this.titleActive) return;
    const same = this.items.find((i) => i.kind === 'special' && i.uid === uid && i.rt.visible);
    if (same) same.rt.dismiss(0.12);
    const live = this.items.filter((i) => i.kind === 'special' && i.rt.visible && !i.rt.forcedOut);
    if (live.length >= 2) live[0].rt.dismiss();
    const maxW = Math.min(U.w - 8, 220);
    const rt = new RuneText(text, { color, scale: 1, speed: 0.026, hold: 0.55, out: 0.28, maxW, slice: 3 });
    this.add(rt, 'special', anchor, uid);
  }

  /** a legendary cinematic name: big, centred */
  title(text: string, color: string, dur: number) {
    for (const i of this.items) if (i.kind !== 'title') i.rt.dismiss(0.12);
    const maxW = Math.min(U.w, 420) - 12;
    let scale = layout(text, 4, maxW).lines.length === 1 ? 4 : 3;
    while (scale > 1) {
      const lay = layout(text, scale, maxW);
      if (lay.lines.length <= 2 && Math.max(...lay.widths) <= maxW) break;
      scale--;
    }
    const n = text.replace(/\s/g, '').length;
    const speed = Math.min(0.05, (dur * 0.35) / Math.max(1, n));
    const rt = new RuneText(text, { color, scale, speed, hold: Math.max(0.3, dur - n * speed - 0.9), out: 0.4, maxW, slice: 4 });
    this.add(rt, 'title', () => ({ x: innerWidth / 2, y: Math.round(innerHeight * 0.3) }));
  }

  /** centred banner words (round splash, fight, victory) */
  banner(text: string, color: string, o: { y: number; scale?: number; hold?: number; speed?: number }) {
    const maxW = Math.min(U.w, 420) - 12;
    let scale = o.scale ?? 3;
    while (scale > 1 && layout(text, scale, maxW).lines.length > 1) scale--;
    const rt = new RuneText(text, { color, scale, speed: o.speed ?? 0.05, hold: o.hold ?? 0.5, out: 0.3, maxW, slice: 4 });
    return this.add(rt, 'banner', () => ({ x: innerWidth / 2, y: o.y }));
  }

  /** fade out everything except legendary titles (e.g. when a new screen takes over) */
  dismissAll(kind?: Item['kind']) {
    for (const i of this.items) if (!kind || i.kind === kind) i.rt.dismiss(0.15);
  }

  clear() {
    for (const i of this.items) i.wrap.remove();
    this.items = [];
  }

  update(dt: number) {
    this.clock += dt;
    for (const it of this.items) it.rt.update(dt);
    const dead = this.items.filter((i) => i.rt.done);
    for (const d of dead) d.wrap.remove();
    if (dead.length) this.items = this.items.filter((i) => !i.rt.done);
    this.place();
  }

  /** follow anchors, keep on screen, stack overlapping specials */
  private place() {
    const px = U.px;
    const placed: { l: number; r: number; t: number; b: number }[] = [];
    const order = [...this.items].sort((a, b) => a.born - b.born);
    for (const it of order) {
      const a = it.anchor();
      if (a) it.last = a;
      const W = it.rt.w * px, H = it.rt.h * px;
      let x = it.last.x - W / 2;
      let y = it.kind === 'special' ? it.last.y - H : it.last.y - H / 2;
      x = Math.max(U.safe.left - 4 * px, Math.min(innerWidth - W + 4 * px, x));
      if (it.kind === 'special') {
        const pad = it.rt.pad * px; // transparent margin inside the canvas around the glyphs
        const gap = 4 * px;
        for (let guard = 0; guard < 4; guard++) {
          const hit = placed.find((p) => x + pad < p.r - pad && x + W - pad > p.l + pad && y + pad < p.b - pad + gap && y + H - pad + gap > p.t + pad);
          if (!hit) break;
          y = hit.t + 2 * pad - H - gap;
        }
        y = Math.max(U.safe.top + 26 * px, y);
        placed.push({ l: x, r: x + W, t: y, b: y + H });
      }
      x = Math.round(x / px) * px;
      y = Math.round(y / px) * px;
      it.wrap.style.transform = `translate(${x}px, ${y}px)`;
    }
  }
}
