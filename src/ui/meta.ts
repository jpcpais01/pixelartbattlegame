/**
 * Shared pieces of the meta screens (Summon, Store, Collection): the
 * stylesheet, currency chips, rarity frames, cosmetic artwork (hero skins
 * drawn from their UI atlas, animated previews from their battle atlas) and
 * the hub that hosts the three tabs.
 */
import { h, clear, p, U, fit, refit } from './core';
import { frameURL, INK, lighten, darken, heroScale, drawCardHero, cardFrame, HERO_REF, type FrameSpec } from './art';
import { icon, iconURL } from './icons';
import { sfx } from '../audio/sfx';
import { navBar, navHooks } from './nav';
import { profile, onProfile, type Currency } from '../meta/profile';
import { RARITY, COSMETIC, AUG_NAMES, type Cosmetic, type Rarity } from '../data/skins';
import { HEROES } from '../data/heroes';
import { sheet, hasSheet, loadSkin } from '../render/sprites';
import { loadImage } from '../render/gl';
import { SPRITES } from '../gen/sprites';
import type { SpriteMeta } from '../render/spriteTypes';
import type { Loot } from '../meta/gacha';

const P = (n: number) => `calc(var(--px) * ${n})`;

function frame(key: string, f: FrameSpec, fill = true) {
  const { url, slice } = frameURL('mt-' + key + (fill ? '' : ':o'), f);
  return `border-style:solid;border-color:transparent;border-width:${P(slice)};border-image:url(${url}) ${slice}${fill ? ' fill' : ''} / ${P(slice)} / 0 stretch;`;
}

const gems = (col: string) => (g: CanvasRenderingContext2D, n: number) => {
  for (const [x, y] of [[3, 3], [n - 4, 3], [3, n - 4], [n - 4, n - 4]]) {
    g.fillStyle = INK; g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5); g.fillRect(x - 1, y - 1, 3, 3);
    g.fillStyle = col; g.fillRect(x - 1, y, 3, 1); g.fillRect(x, y - 1, 1, 3);
    g.fillStyle = '#ffffff'; g.fillRect(x, y - 1, 1, 1);
  }
};

export function rarityFrame(r: Rarity): FrameSpec {
  const R = RARITY[r];
  return {
    rings: [{ c: INK }, { c: R.color, top: lighten(R.color, 0.5), bot: R.color2 }, { c: darken(R.color, 0.6) }],
    fill: '#120e22', chamfer: r === 'rare' ? 1 : 2, deco: r === 'legendary' ? gems(lighten(R.color, 0.3)) : undefined,
  };
}

export const CUR_ICON: Record<Currency | 'ticket', { ic: string; color?: string; name: string }> = {
  gold: { ic: 'coin', name: 'Gold' },
  shards: { ic: 'crystal', color: '#b48aff', name: 'Starshards' },
  dust: { ic: 'prism', color: '#8ff6ff', name: 'Stardust' },
  ticket: { ic: 'ticket', name: 'Summon Ticket' },
};

export const curIcon = (c: Currency | 'ticket', scale = 1) => icon(CUR_ICON[c].ic, { color: CUR_ICON[c].color, scale });
export const fmt = (n: number) => n.toLocaleString('en-US');

/** price tag: icon + amount */
export const price = (c: Currency | 'ticket', n: number) => h('span', { class: 'mt-price' }, curIcon(c), h('b', null, fmt(n)));

/** wallet chips, live */
export function walletBar(onShards?: () => void, only: Currency[] = ['gold', 'shards', 'dust']) {
  const chip = (c: Currency) => {
    const v = h('b', null, fmt(profile[c]));
    const el = h('div', { class: 'mt-chip', 'data-c': c }, curIcon(c), v, c === 'shards' && onShards ? h('button', { class: 'mt-plus', onclick: onShards }, '+') : null);
    return { el, v, c };
  };
  const chips = only.map(chip);
  const el = h('div', { class: 'mt-wallet' }, chips.map((c) => c.el));
  const shown: Record<string, number> = { gold: profile.gold, shards: profile.shards, dust: profile.dust };
  const off = onProfile(() => {
    for (const c of chips) {
      const to = profile[c.c];
      const from = shown[c.c];
      if (to === from) continue;
      shown[c.c] = to;
      c.el.classList.remove('bump'); void c.el.offsetWidth; c.el.classList.add(to > from ? 'bump' : 'spend');
      const t0 = performance.now();
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 600);
        c.v.textContent = fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
        if (k < 1 && el.isConnected) requestAnimationFrame(step);
      };
      step();
    }
  });
  const mo = new MutationObserver(() => { if (!el.isConnected) { off(); mo.disconnect(); } });
  requestAnimationFrame(() => { if (el.parentNode) mo.observe(document.body, { childList: true, subtree: true }); });
  return el;
}

// ------------------------------------------------------------------ artwork
function pxCanvas(w: number, h: number, exact = false) {
  // exact: one canvas px per device px (crisp whole-pixel sprites); otherwise ~1 per CSS px (lighter)
  const k = exact ? U.k : Math.max(1, Math.round((window.devicePixelRatio || 1) * 1));
  const cv = document.createElement('canvas');
  cv.width = w * k; cv.height = h * k;
  cv.style.width = P(w); cv.style.height = P(h);
  cv.className = 'pxc';
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  return { cv, g, k };
}

/** rarity glow background (dithered radial light); built once per size/colours at 1x via ImageData, then scaled up */
const glowCache = new Map<string, HTMLCanvasElement>();
function glowBg(g: CanvasRenderingContext2D, w: number, h: number, k: number, c1: string, c2: string, cy = 0.62) {
  const key = `${w}x${h}|${c1}|${c2}|${cy}`;
  let src = glowCache.get(key);
  if (!src) {
    const a = hex(c1), b = hex(c2);
    const base = [18, 14, 34];
    const B = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    src = document.createElement('canvas');
    src.width = w; src.height = h;
    const sg = src.getContext('2d')!;
    const id = sg.createImageData(w, h);
    const d = id.data;
    const tgt = [0, 1, 2].map((i) => b[i] * 0.55 + a[i] * 0.25 - base[i]);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const dx = (x - w / 2) / (w * 0.62), dy = (y - h * cy) / (h * 0.72);
      let t = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy));
      t = Math.floor(t * 5 + B[y & 3][x & 3] / 16) / 5;
      const o = (y * w + x) * 4;
      d[o] = Math.round(base[0] + tgt[0] * t); d[o + 1] = Math.round(base[1] + tgt[1] * t); d[o + 2] = Math.round(base[2] + tgt[2] * t); d[o + 3] = 255;
    }
    sg.putImageData(id, 0, 0);
    if (glowCache.size > 200) glowCache.clear();
    glowCache.set(key, src);
  }
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, w * k, h * k);
}
function hex(c: string) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }

/**
 * Card art for a cosmetic (or loot): hero skins show their full-body card
 * frame, augment skins a big glowing sigil of the augment, loot its icon.
 */
/**
 * Card art is static, but painting it (per-pixel glow, sprites, icons) cost tens of ms per card, and a
 * store or collection page paints dozens: every page switch froze. Paint each look once, then hand out
 * copies (one drawImage each). Copies made while the first paint still waits on an image redraw after it.
 */
const artCache = new Map<string, { cv: HTMLCanvasElement; wait: Promise<unknown> | null }>();
function copyCanvas(src: HTMLCanvasElement) {
  const c = src.cloneNode(false) as HTMLCanvasElement;
  const paint = () => { const g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0); };
  paint();
  return { c, paint };
}
export function cachedArt(key: string, make: () => { cv: HTMLCanvasElement; wait: Promise<unknown> | null }): HTMLCanvasElement {
  key += '|' + Math.round(window.devicePixelRatio || 1);
  let e = artCache.get(key);
  if (!e) {
    e = make();
    const entry = e;
    artCache.set(key, entry);
    if (artCache.size > 400) artCache.delete(artCache.keys().next().value!);
    // a failed image leaves the art incomplete: forget it so the next page paints it again
    entry.wait?.then(() => { entry.wait = null; }, () => artCache.delete(key));
    return entry.cv;
  }
  const { c, paint } = copyCanvas(e.cv);
  e.wait?.then(paint, () => {});
  return c;
}

/** cards below the fold paint when they scroll near the view, so a long grid opens instantly */
const lazyIO = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver((es) => {
    for (const e of es) {
      if (!e.isIntersecting) continue;
      lazyIO!.unobserve(e.target);
      const job = lazyPaint.get(e.target);
      lazyPaint.delete(e.target);
      job?.paint();
    }
  }, { rootMargin: '50% 0px' })
  : null;
const lazyPaint = new Map<Element, { paint: () => void; t: number }>();
/** placeholders of pages thrown away before they scrolled into view: stop observing them */
function sweepLazy() {
  const now = performance.now();
  for (const [el, j] of lazyPaint) if (!el.isConnected && now - j.t > 3000) { lazyIO?.unobserve(el); lazyPaint.delete(el); }
}

export function cosArt(item: Cosmetic | Loot | { kind: 'default'; hero: string }, w: number, hh: number, o: { splash?: boolean; bg?: boolean; fill?: boolean } = {}) {
  if (!lazyIO) return cosArtNow(item, w, hh, o);
  // a blank canvas of the same size and class holds the place; the painted art replaces it on sight
  const { cv } = pxCanvas(w, hh);
  if (lazyPaint.size > 120) sweepLazy();
  lazyPaint.set(cv, { paint: () => { if (cv.isConnected) cv.replaceWith(cosArtNow(item, w, hh, o)); }, t: performance.now() });
  lazyIO.observe(cv);
  return cv;
}

function cosArtNow(item: Cosmetic | Loot | { kind: 'default'; hero: string }, w: number, hh: number, o: { splash?: boolean; bg?: boolean; fill?: boolean }) {
  const id = item.kind === 'default' ? 'default:' + item.hero : (item as { id: string }).id;
  // a hero skin whose sheet isn't loaded yet paints later: let that one through uncached
  if (item.kind === 'hero' && !hasSheet((item as Cosmetic & { kind: 'hero' }).id)) return cosArtPaint(item, w, hh, o).cv;
  return cachedArt(`cos|${id}|${w}x${hh}|${o.splash ? 1 : 0}|${o.bg === false ? 0 : 1}|${o.fill ? 1 : 0}`, () => cosArtPaint(item, w, hh, o));
}

function cosArtPaint(item: Cosmetic | Loot | { kind: 'default'; hero: string }, w: number, hh: number, o: { splash?: boolean; bg?: boolean; fill?: boolean }) {
  let wait: Promise<unknown> | null = null;
  const { cv, g, k } = pxCanvas(w, hh);
  const r: Rarity = item.kind === 'default' ? 'rare' : item.rarity;
  const col = item.kind === 'hero' || item.kind === 'aug' ? item.color : RARITY[r].color;
  const col2 = item.kind === 'hero' || item.kind === 'aug' ? item.color2 : RARITY[r].color2;
  if (o.bg !== false) glowBg(g, w, hh, k, col, item.kind === 'default' ? HEROES[item.hero as keyof typeof HEROES].color2 : col2);
  const drawHero = (key: string) => {
    if (!hasSheet(key)) return;
    const floor = cv.height - Math.round(k * 2);
    if (o.splash) {
      const fr = sheet(key).meta.splash;
      const sc = Math.min((cv.width - 2 * k) / fr[2], floor / fr[3]);
      const dw = Math.round(fr[2] * sc), dh = Math.round(fr[3] * sc);
      g.drawImage(sheet(key).img, fr[0], fr[1], fr[2], fr[3], Math.round((cv.width - dw) / 2), floor - dh, dw, dh);
      return;
    }
    // the size every hero shares (big heroes stay big, small ones small)
    // a showcase (one hero alone in its frame) fills the room; side by side, every hero shares one size
    const room = floor - k;
    drawCardHero(g, key, heroScale(key, room, cv.width - 2 * k, o.fill ? { fill: 0.96, ref: cardFrame(key)?.[3] ?? HERO_REF } : {}), cv.width / 2, floor, k, cv.width - k);
  };
  if (item.kind === 'default') drawHero(item.hero);
  else if (item.kind === 'hero') {
    if (hasSheet(item.id)) drawHero(item.id);
    else void loadSkin(item.id).then((ok) => { if (ok) drawHero(item.id); });
  } else if (item.kind === 'aug') {
    // a cutscene poster: rays in the skin's colours, the augment sigil hue-shifted like the cinematic, drifting motes, film perforations
    const W = cv.width, H = cv.height, cx = W / 2, cy = H * 0.46;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.2;
      g.fillStyle = item.color; g.globalAlpha = i % 2 ? 0.08 : 0.16;
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a - 0.13) * W, cy + Math.sin(a - 0.13) * W); g.lineTo(cx + Math.cos(a + 0.13) * W, cy + Math.sin(a + 0.13) * W); g.fill();
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    let seed = item.id.length * 97;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 26; i++) {
      g.fillStyle = item.garnish.colors[i % item.garnish.colors.length];
      const s = (rnd() < 0.2 ? 2 : 1) * k;
      g.fillRect(Math.floor(rnd() * w) * k, Math.floor(rnd() * hh) * k, s, s);
    }
    g.fillStyle = '#07060d';
    g.fillRect(0, 0, W, 5 * k); g.fillRect(0, H - 5 * k, W, 5 * k);
    g.fillStyle = 'rgba(255,255,255,0.35)';
    for (let x = 2; x < w - 2; x += 6) { g.fillRect(x * k, 1 * k, 3 * k, 3 * k); g.fillRect(x * k, H - 4 * k, 3 * k, 3 * k); }
    const aug = item;
    wait = loadImage(iconURL(AUG_ICON[aug.aug] ?? 'star')).then((img) => {
      const s = Math.max(1, Math.floor(Math.min(w * 0.5 / img.width, hh * 0.5 / img.height)));
      const dw = img.width * s * k, dh = img.height * s * k;
      g.filter = `${aug.mono ? `grayscale(1) sepia(1) saturate(3) hue-rotate(${aug.rot - 38}deg)` : `hue-rotate(${aug.rot}deg) saturate(${aug.sat})`} drop-shadow(0 0 ${3 * k}px ${aug.color})`;
      g.drawImage(img, Math.round((W - dw) / 2), Math.round(cy - dh / 2), dw, dh);
      g.filter = 'none';
    });
  } else {
    const name = (item as Loot).icon === 'coin' ? 'coin' : (item as Loot).icon === 'dust' ? 'prism' : 'crystal';
    const tint = (item as Loot).icon === 'dust' ? '#8ff6ff' : (item as Loot).icon === 'shard' ? '#b48aff' : undefined;
    wait = loadImage(iconURL(name, tint)).then((img) => {
      const s = Math.max(1, Math.floor(Math.min(w * 0.62 / img.width, hh * 0.5 / img.height)));
      const dw = img.width * s * k, dh = img.height * s * k;
      g.drawImage(img, Math.round((cv.width - dw) / 2), Math.round((cv.height - dh) / 2 - hh * 0.06 * k), dw, dh);
    });
  }
  return { cv, wait };
}

export const AUG_ICON: Record<string, string> = {
  firstForge: 'hammer', lanternNight: 'lantern', heavenBrush: 'brush', auroraCrown: 'snow', greatBell: 'bell', drownedMoon: 'moon',
  heavensVerdict: 'sword', dragonCovenant: 'dragon', blackSun: 'eclipse', starfall: 'star', phoenix: 'phoenix', leviathan: 'wave',
};

const animImgs = new Map<string, Promise<HTMLImageElement>>();
/** battle atlases for previews, decoded once and kept for the session (a handful at most) */
function animImage(url: string) {
  let p = animImgs.get(url);
  if (!p) {
    if (animImgs.size > 12) animImgs.delete(animImgs.keys().next().value!);
    p = loadImage(url);
    animImgs.set(url, p);
  }
  return p;
}

/** a hero (or skin) animating in place from its battle atlas: idle, attack, special, victory */
export function heroAnim(key: string, w: number, hh: number, o: { scale?: number; dir?: number; seq?: string[]; bg?: [string, string]; fitH?: boolean; fitBox?: boolean; solo?: boolean } = {}) {
  const { cv, g, k } = pxCanvas(w, hh, true);
  let meta: SpriteMeta | null = null, img: HTMLImageElement | null = null;
  const hero = key.split('@')[0];
  const ready = (key.includes('@') ? loadSkin(key) : Promise.resolve(true)).then(async (ok) => {
    const kk = ok ? key : hero;
    meta = hasSheet(kk) ? sheet(kk).meta : SPRITES[hero];
    img = await animImage(`/art/heroes/${kk}.webp`);
    // fit the tallest/widest frame of the sequence inside the canvas
    let mh = 1, mw = 1;
    for (const an of seq) for (const d of meta.anims[an]?.dirs ?? []) for (const f of d) { mh = Math.max(mh, f[3]); mw = Math.max(mw, f[2]); }
    fitScale = Math.max(1, Math.min(o.scale ?? 2, Math.floor((hh - 10) / mh), o.fitH ? 99 : Math.floor(w / mw)));
    if (o.fitBox) {
      // every frame of every facing fits: whole device pixels, centred on the box, feet near the floor
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      // solo: one hero alone, never turned: fit its own facing and fill the box
      for (const an of seq) (meta.anims[an]?.dirs ?? []).forEach((d, di) => { if (o.solo && di !== (o.dir ?? 1) % (meta!.anims[an]?.dirs.length ?? 1)) return; for (const f of d) { x0 = Math.min(x0, f[4]); x1 = Math.max(x1, f[4] + f[2]); y0 = Math.min(y0, f[5]); y1 = Math.max(y1, f[5] + f[3]); } });
      // the size every hero shares, stepped down only when a frame would leave the box
      const fits = Math.min((cv.height - 4 * k) / (y1 - y0), (cv.width - 4 * k) / (x1 - x0));
      const shared = o.solo ? fits : hasSheet(hero) ? heroScale(hero, cv.height - 4 * k, Infinity, { fill: 0.78, crisp: false }) : fits;
      const dev = Math.max(1, Math.floor(Math.min(fits, shared)));
      box = { s: dev, ax: Math.round(cv.width / 2 - ((x0 + x1) / 2) * dev), ay: Math.round(cv.height - 3 * k - y1 * dev) };
    }
  });
  let box: { s: number; ax: number; ay: number } | null = null;
  let fitScale = o.scale ?? 2;
  const seq = o.seq ?? ['idle', 'idle', 'attack', 'idle', 'special', 'victory'];
  let i = 0, t = 0, last = performance.now(), dir = o.dir ?? 1, raf = 0;
  const tick = () => {
    raf = 0;
    if (!cv.isConnected) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (meta && img) {
      const an = meta.anims[seq[i]] ?? meta.anims.idle;
      t += dt * 11 / an.frames;
      if (t >= 1) { t = 0; i = (i + 1) % seq.length; if (seq[i] === 'idle' && i === 0) dir = o.dir ?? dir; }
      const a = meta.anims[seq[i]] ?? meta.anims.idle;
      const f = Math.min(a.frames - 1, Math.floor(t * a.frames));
      const fr = a.dirs[dir % a.dirs.length][f];
      g.clearRect(0, 0, cv.width, cv.height);
      const s = box ? box.s : fitScale * k;
      // feet anchored at the bottom centre
      const ax = box ? box.ax : cv.width / 2, ay = box ? box.ay : cv.height - 8 * k;
      g.drawImage(img, fr[0], fr[1], fr[2], fr[3], Math.round(ax + fr[4] * s), Math.round(ay + fr[5] * s), fr[2] * s, fr[3] * s);
    }
    raf = requestAnimationFrame(tick);
  };
  void ready.then(() => { if (!raf) raf = requestAnimationFrame(tick); });
  raf = requestAnimationFrame(tick);
  return { el: cv, turn(d: number) { dir = (dir + d + 8) % 8; } };
}

export function rarityTag(r: Rarity) {
  return h('span', { class: `mt-rt r-${r}` }, RARITY[r].name.toUpperCase());
}

export function cosName(c: Cosmetic) {
  return c.kind === 'hero' ? `${HEROES[c.hero].name} · ${c.name}` : `${AUG_NAMES[c.aug]} · ${c.name}`;
}
export { COSMETIC };

/** fly a small "+N" burst from an element (purchases, claims) */
export function burstText(at: HTMLElement, text: string, color = '#ffd45a') {
  const r = at.getBoundingClientRect();
  const el = h('div', { class: 'mt-burst', style: `left:${r.left + r.width / 2}px;top:${r.top}px;color:${color}` }, text);
  document.body.querySelector('.ui-root')?.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

/** modal dialog inside a meta screen */
export function dialog(host: HTMLElement, body: (close: () => void) => (HTMLElement | null)[], cls = '') {
  const close = () => { wrap.classList.remove('in'); setTimeout(() => wrap.remove(), 220); };
  const wrap = h('div', { class: 'mt-dlg-wrap ' + cls }, h('div', { class: 'mt-dlg-scrim', onclick: () => { sfx.play('click', 0.6, 0.8); close(); } }), h('div', { class: 'mt-dlg' }, body(close)));
  host.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('in'));
  return close;
}

// ------------------------------------------------------------------ stylesheet
let styled = false;
export function installMetaStyle() {
  if (styled) return;
  styled = true;
  const d = document.createElement('canvas');
  d.width = d.height = 2;
  const dg = d.getContext('2d')!;
  dg.fillStyle = 'rgba(7,6,13,.5)'; dg.fillRect(0, 0, 1, 1); dg.fillRect(1, 1, 1, 1);
  const dither = d.toDataURL();
  const rar = (Object.keys(RARITY) as Rarity[]).map((r) => {
    const R = RARITY[r];
    return `.mt-card.r-${r}{${frame('card-' + r, rarityFrame(r))}--rc:${R.color};--rg:${R.glow}}
.mt-rt.r-${r}{color:${R.glow};background:${darken(R.color, 0.62)};box-shadow:inset 0 0 0 ${P(1)} ${R.color}}`;
  }).join('\n');
  const panel: FrameSpec = { rings: [{ c: INK }, { c: '#3b3170', top: '#5d4fa0', bot: '#2a2252' }, { c: '#0f0c1d' }], fill: 'rgba(22,18,41,0.96)', chamfer: 2 };
  const tab: FrameSpec = { rings: [{ c: INK }, { c: '#2e2659', top: '#40367f', bot: '#211b42' }], fill: 'rgba(20,16,38,0.95)', chamfer: 1 };
  const tabOn: FrameSpec = { rings: [{ c: INK }, { c: '#c9a04a', top: '#ffe08a', bot: '#7a5418' }], fill: '#3a2e5e', chamfer: 1 };
  const chip: FrameSpec = { rings: [{ c: 'rgba(7,6,13,.95)' }, { c: '#2e2659', top: '#40367f', bot: '#211b42' }], fill: 'rgba(14,11,28,0.9)', chamfer: 1 };
  const summon: FrameSpec = { rings: [{ c: INK }, { c: '#8a5ad8', top: '#d8b8ff', bot: '#4a1a8a' }, { c: '#b48aff', top: '#e8d8ff', bot: '#7a4ac8' }], fill: '#8a5ad8', chamfer: 1 };
  const el = document.createElement('style');
  el.textContent = `
.mt-screen{position:absolute;inset:0;z-index:7;pointer-events:auto;display:flex;flex-direction:column;align-items:center;opacity:0;transition:opacity .35s;overflow:hidden;touch-action:pan-y;background:radial-gradient(ellipse 120% 70% at 50% 0,#2a1d5c 0,#141030 48%,#07060d 100%)}
.mt-screen.in{opacity:1}
.mt-screen::before{content:'';position:absolute;inset:0;background:url(${dither});background-size:${P(2)} ${P(2)};image-rendering:pixelated;opacity:.35;pointer-events:none}
.mt-stars{position:absolute;inset:0;pointer-events:none;opacity:.9}
.mt-head{position:relative;width:100%;max-width:${P(420)};padding:calc(var(--sat) + ${P(4)}) ${P(5)} ${P(3)};display:flex;align-items:center;gap:${P(4)}}
.mt-title{font-weight:700;font-size:${P(20)};line-height:${P(20)};white-space:nowrap;overflow:hidden;min-width:0;text-shadow:0 ${P(1)} 0 var(--ink),0 0 ${P(6)} rgba(180,138,255,.5);flex:1}
.mt-wallet{display:flex;gap:${P(2)};justify-content:flex-end;flex-wrap:nowrap;flex:none}
@media (max-width:520px){.mt-head .mt-title{font-size:${P(10)};line-height:${P(10)};color:var(--gold);letter-spacing:${P(1)};text-transform:uppercase}}
.mt-chip{${frame('chip', chip)}display:flex;align-items:center;gap:${P(2)};height:${P(16)};padding:0 ${P(2)} 0 ${P(1)};position:relative}
.mt-chip b{font-weight:700;min-width:${P(14)};text-align:right}
.mt-chip.bump{animation:mt-bump .45s steps(5)}
.mt-chip.spend{animation:mt-spend .35s steps(4)}
@keyframes mt-bump{40%{transform:scale(1.15);filter:brightness(1.6)}}
@keyframes mt-spend{40%{transform:translateY(${P(1)});filter:brightness(.7)}}
.mt-plus{pointer-events:auto;width:${P(11)};height:${P(11)};display:grid;place-items:center;background:#5fe08a;color:var(--ink);font-weight:700;box-shadow:inset 0 0 0 ${P(1)} var(--ink);margin-left:${P(1)};line-height:1}
.mt-body{position:relative;flex:1;width:100%;max-width:${P(420)};overflow-y:auto;overflow-x:hidden;padding:${P(2)} ${P(5)} ${P(16)};-webkit-overflow-scrolling:touch;scrollbar-width:none}
.mt-body::-webkit-scrollbar{display:none}
.mt-nav{position:relative;width:100%;max-width:${P(420)};display:flex;gap:${P(2)};padding:${P(3)} ${P(5)} calc(var(--sab) + ${P(5)});background:linear-gradient(180deg,rgba(7,6,13,0),rgba(7,6,13,.9) 40%)}
.mt-tab{${frame('tab', tab)}flex:1;pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:${P(1)};padding:${P(2)} 0;color:var(--tx2);position:relative}
.mt-tab.on{${frame('tabOn', tabOn)}color:var(--gold2)}
.mt-tab .dot{position:absolute;right:${P(4)};top:${P(3)};width:${P(5)};height:${P(5)};background:#ff4f6a;box-shadow:inset 0 0 0 ${P(1)} var(--ink);animation:mt-blink 1s steps(2) infinite}
@keyframes mt-blink{50%{opacity:.4}}
.mt-sec{display:flex;align-items:center;gap:${P(3)};margin:${P(8)} 0 ${P(4)};color:var(--tx2);letter-spacing:${P(1)}}
.mt-sec::after{content:'';flex:1;height:${P(1)};background:linear-gradient(90deg,#3b3170,transparent)}
.mt-sec b{color:var(--tx);font-weight:700}
.mt-panel{${frame('panel', panel)}}
.mt-price{display:inline-flex;align-items:center;gap:${P(1)}}
.mt-price b{font-weight:700}
.mt-rt{display:inline-block;padding:${P(1)} ${P(3)} ${P(1)};font-family:'Aether Mini',monospace;font-size:${P(10)};line-height:${P(7)}}
.mt-card{position:relative;display:flex;flex-direction:column;pointer-events:auto;transition:transform .2s cubic-bezier(.2,1.5,.4,1)}
.mt-card:active{transform:scale(.97)}
.mt-card .art{position:relative;margin:${P(-3)} ${P(-3)} 0;overflow:hidden}
.mt-card .art canvas{display:block;width:100%!important;height:auto!important}
.mt-card .art::after{content:'';position:absolute;left:0;right:0;bottom:0;height:${P(1)};background:var(--ink)}
.mt-card.r-legendary .art::before{content:'';position:absolute;inset:0;z-index:1;pointer-events:none;background:linear-gradient(105deg,transparent 0 40%,rgba(255,240,180,.28) 40% 46%,transparent 46% 50%,rgba(255,255,255,.18) 50% 52%,transparent 52%);background-size:300% 100%;animation:shine 3s steps(24) infinite}
.mt-card .nm{font-weight:700;padding:${P(3)} ${P(2)} 0;overflow-wrap:anywhere;text-wrap:balance;text-align:center}
.mt-card .sub{color:var(--tx3);text-align:center;padding:${P(1)} ${P(2)} ${P(2)};text-wrap:balance}
.mt-card .ft{margin-top:auto}
.mt-card .ft{display:flex;justify-content:center;align-items:center;gap:${P(2)};padding:${P(1)} 0 ${P(1)}}
.mt-card .badge{position:absolute;z-index:2;top:${P(2)};left:${P(2)}}
.mt-card .own{position:absolute;z-index:2;top:${P(2)};right:${P(2)};color:#5fe08a;background:rgba(7,6,13,.8);padding:${P(1)} ${P(2)};box-shadow:inset 0 0 0 ${P(1)} #2a7a4a}
.mt-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${P(4)}}
.mt-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${P(3)}}
.btn.summon{${frame('summon', summon)}color:#1e0a3a;text-shadow:0 ${P(1)} 0 rgba(255,255,255,.4)}
.btn.summon::before{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(105deg,transparent 0 40%,rgba(255,255,255,.6) 40% 46%,transparent 46% 52%);background-size:300% 100%;animation:shine 2.6s steps(24) infinite;mix-blend-mode:soft-light}
.mt-burst{position:fixed;transform:translate(-50%,0);font-family:'Aether',monospace;font-weight:700;font-size:${P(20)};line-height:${P(20)};text-shadow:0 ${P(1)} 0 var(--ink),${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink);pointer-events:none;z-index:40;animation:mt-up 1.2s cubic-bezier(.2,1,.4,1) forwards}
@keyframes mt-up{0%{transform:translate(-50%,0) scale(.6);opacity:0}15%{transform:translate(-50%,${P(-8)}) scale(1.15);opacity:1}100%{transform:translate(-50%,${P(-34)});opacity:0}}
.mt-dlg-wrap{position:absolute;inset:0;z-index:30;display:grid;place-items:center;pointer-events:auto;opacity:0;transition:opacity .2s}
.mt-dlg-wrap.in{opacity:1}
.mt-dlg-scrim{position:absolute;inset:0;background:rgba(7,6,13,.72)}
.mt-dlg{${frame('dlg', { rings: [{ c: INK }, { c: '#a87a2a', top: '#ffe08a', bot: '#6a4316' }, { c: '#2a1f12' }, { c: '#1d1838' }], fill: '#151127', chamfer: 3, deco: gems('#ffd45a') })}position:relative;width:min(${P(250)},calc(100% - ${P(16)}));display:flex;flex-direction:column;align-items:center;gap:${P(5)};padding:${P(4)};transform:scale(.9);transition:transform .25s cubic-bezier(.2,1.5,.4,1);text-align:center}
.mt-dlg-wrap.in .mt-dlg{transform:none}
.mt-dlg .row{display:flex;gap:${P(4)};width:100%}
.mt-test{color:#5fe08a;letter-spacing:${P(1)}}
.go-reward{display:flex;align-items:center;gap:${P(3)};padding:${P(2)} ${P(6)};background:rgba(7,6,13,.7);box-shadow:inset 0 0 0 ${P(1)} #8a5a14;color:var(--gold);animation:rise .5s .35s both}
.menu-wallet{position:absolute;top:calc(var(--sat) + ${P(3)});right:${P(4)};z-index:2}
.meta-row .mbtn{position:relative}
.meta-dot{position:absolute;right:${P(4)};top:${P(3)};width:${P(5)};height:${P(5)};background:#ff4f6a;box-shadow:inset 0 0 0 ${P(1)} var(--ink);animation:mt-blink 1s steps(2) infinite}
${rar}
`;
  document.head.appendChild(el);
}

/** twinkling pixel starfield for meta screens */
export function starfield() {
  const { cv, g, k } = pxCanvas(160, 300);
  cv.className = 'mt-stars pxc';
  cv.style.width = '100%'; cv.style.height = '100%';
  const stars = Array.from({ length: 90 }, () => ({ x: Math.random() * 160, y: Math.random() * 300, p: Math.random() * 6.28, s: Math.random() }));
  const tick = (t: number) => {
    if (!cv.isConnected) return;
    g.clearRect(0, 0, cv.width, cv.height);
    for (const s of stars) {
      const a = 0.35 + 0.65 * Math.max(0, Math.sin(t / 700 + s.p));
      g.fillStyle = s.s > 0.85 ? `rgba(255,224,160,${a})` : `rgba(190,170,255,${a * 0.8})`;
      g.fillRect(Math.floor(s.x) * k, Math.floor(s.y) * k, k, k);
      if (s.s > 0.93 && a > 0.8) { g.fillRect((Math.floor(s.x) - 1) * k, Math.floor(s.y) * k, k * 3, k); g.fillRect(Math.floor(s.x) * k, (Math.floor(s.y) - 1) * k, k, k * 3); }
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return cv;
}

// ------------------------------------------------------------------ hub
export type HubTab = 'summon' | 'store' | 'collection';
export interface HubTabImpl { render(body: HTMLElement, hub: Hub): void; title: string; ic: string }

export class Hub {
  el: HTMLElement;
  body: HTMLElement;
  private nav: HTMLElement;
  tab: HubTab;
  constructor(parent: HTMLElement, private tabs: Record<HubTab, HubTabImpl>, start: HubTab, private onClose: () => void) {
    installMetaStyle();
    this.tab = start;
    this.body = h('div', { class: 'mt-body' });
    this.nav = h('div', { class: 'mt-nav' });
    this.el = h('div', { class: 'mt-screen' },
      starfield(),
      h('div', { class: 'mt-head' },
        h('button', { class: 'btn icon-btn', 'aria-label': 'Back', onclick: () => { sfx.play('click', 0.7, 0.85); this.close(); } }, icon('back')),
        fit(h('b', { class: 'mt-title' }, '')),
        walletBar(() => this.go('store', 'shards'))),
      this.body, this.nav);
    parent.appendChild(this.el);
    this.go(start);
    const off = onProfile(() => { if (!this.el.isConnected) { off(); return; } this.renderNav(); });
    requestAnimationFrame(() => this.el.classList.add('in'));
  }
  /** scroll target inside the store (e.g. 'shards') */
  anchor: string | null = null;
  go(t: HubTab, anchor?: string) {
    this.tab = t;
    this.anchor = anchor ?? null;
    (this.el.querySelector('.mt-title') as HTMLElement).textContent = this.tabs[t].title;
    refit(this.el.querySelector('.mt-title') as HTMLElement);
    clear(this.body);
    this.body.scrollTop = 0;
    this.tabs[t].render(this.body, this);
    this.renderNav();
  }
  renderNav() {
    const n = navBar(this.tab, (id) => {
      if (id === 'battle') { if (navHooks.battle) navHooks.battle(); else this.close(); return; }
      if (id === 'codex') { navHooks.codex?.(); return; }
      if (id !== this.tab) this.go(id);
    });
    this.nav.replaceWith(n);
    this.nav = n;
  }
  close() {
    this.el.classList.remove('in');
    setTimeout(() => this.el.remove(), 350);
    this.onClose();
  }
}

export { p };

// ------------------------------------------------------------------ live battle preview
/**
 * "Watch in battle": a full-screen overlay running a small live battle in the
 * effects lab (an iframe on `?lab&preview&wear=<id>`) where the cosmetic is
 * worn. The lab page wears it in memory only (its profile is read-only), and
 * the previewed unit fires its ability and special early, so a hero skin's
 * kit, or a cutscene skin's whole cinematic, shows within a few seconds.
 */
export function previewBattle(c: Cosmetic, host: HTMLElement = document.getElementById('ui') ?? document.body) {
  const ids = Object.keys(HEROES);
  let seed = 0;
  for (const ch of c.id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const pickFrom = (pool: string[], n: number) => {
    const out: string[] = [];
    let s = seed || 1;
    while (out.length < n && pool.length) { s = (s * 1103515245 + 12345) >>> 0; out.push(pool.splice(s % pool.length, 1)[0]); }
    return out;
  };
  const lead = c.kind === 'hero' ? c.hero : 'halvard';
  const rest = ids.filter((i) => i !== lead);
  const allies = pickFrom(rest, 2), foes = pickFrom(rest, 3);
  const q = new URLSearchParams({ a: [lead, ...allies].join(','), b: foes.join(','), wear: c.id, seed: String(3 + (seed % 50)), spread: '' });
  if (c.kind === 'aug') q.set('aug', `${c.aug}@0`);
  const src = `${location.pathname}?lab&preview&${q.toString().replace(/=(&|$)/g, '$1')}`;
  installPreviewStyle();
  const frame = h('iframe', { class: 'pv-frame', src, title: 'Battle preview' }) as HTMLIFrameElement;
  const veil = h('div', { class: 'pv-veil' }, h('div', { class: 'pv-spin' }), h('span', { class: 'mini dim' }, 'SUMMONING THE ARENA'));
  frame.addEventListener('load', () => setTimeout(() => veil.classList.add('off'), 600));
  const close = () => {
    sfx.play('click', 0.6, 0.8);
    wrap.classList.remove('in');
    setTimeout(() => wrap.remove(), 240);
  };
  const wrap = h('div', { class: 'pv-wrap', style: `--pc:${c.color}` },
    frame, veil,
    h('div', { class: 'pv-top' },
      h('div', { class: 'pv-id' }, rarityTag(c.rarity), h('b', null, c.name),
        h('span', { class: 'mini dim' }, c.kind === 'hero' ? HEROES[c.hero].name.toUpperCase() + ' · LIVE PREVIEW' : (AUG_NAMES[c.aug] ?? c.aug).toUpperCase() + ' · CUTSCENE PREVIEW')),
      h('button', { class: 'btn icon-btn pv-x', onclick: close }, '✕')),
    h('div', { class: 'pv-hint mini' }, c.kind === 'hero' ? 'THE SKIN\'S SPECIAL FIRES IN A FEW SECONDS' : 'THE CUTSCENE ERUPTS A FEW SECONDS INTO THE FIGHT'));
  host.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('in'));
  return close;
}

/** small "watch in battle" button */
export function previewBtn(c: Cosmetic, label = 'Watch in battle') {
  return h('button', { class: 'btn pv-btn', onclick: (e: Event) => { e.stopPropagation(); sfx.play('click'); previewBattle(c); } }, icon('play', { scale: 1 }), h('span', { class: 'mini' }, label.toUpperCase()));
}

let pvStyled = false;
function installPreviewStyle() {
  if (pvStyled) return;
  pvStyled = true;
  const P = (n: number) => `calc(var(--px) * ${n})`;
  const st = document.createElement('style');
  st.textContent = `
.pv-wrap{position:fixed;inset:0;z-index:80;background:#07060d;pointer-events:auto;opacity:0;transform:scale(1.04);transition:opacity .22s,transform .22s}
.pv-wrap.in{opacity:1;transform:none}
.pv-frame{position:absolute;inset:0;width:100%;height:100%;border:0;display:block}
.pv-veil{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(6)};background:radial-gradient(ellipse at 50% 45%,color-mix(in srgb,var(--pc) 25%,#120e22),#07060d 70%);transition:opacity .5s}
.pv-veil.off{opacity:0;pointer-events:none}
.pv-spin{width:${P(14)};height:${P(14)};background:var(--pc);box-shadow:0 0 ${P(10)} var(--pc);animation:pvspin 1s steps(8) infinite}
@keyframes pvspin{to{transform:rotate(360deg)}}
.pv-top{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;justify-content:space-between;gap:${P(4)};padding:calc(env(safe-area-inset-top) + ${P(5)}) ${P(5)} ${P(14)};background:linear-gradient(180deg,rgba(7,6,13,.92),rgba(7,6,13,.6) 60%,rgba(7,6,13,0));pointer-events:none}
.pv-id{display:flex;flex-direction:column;align-items:flex-start;gap:${P(1)}}
.pv-id b{font-family:'Aether',monospace;font-size:${P(14)};line-height:${P(14)};color:#fff;text-shadow:0 ${P(1)} 0 var(--ink),0 0 ${P(6)} var(--pc)}
.pv-x{pointer-events:auto;min-width:${P(24)};min-height:${P(24)};padding:0;font-size:${P(12)}}
.pv-hint{position:absolute;left:0;right:0;bottom:calc(env(safe-area-inset-bottom) + ${P(8)});text-align:center;color:#d8d0ff;text-shadow:0 ${P(1)} 0 var(--ink);pointer-events:none;animation:pvhint 4s 1 forwards}
@keyframes pvhint{0%,70%{opacity:1}100%{opacity:0}}
.pv-btn{gap:${P(3)};min-height:${P(22)};padding:0 ${P(6)}}
`;
  document.head.appendChild(st);
}
