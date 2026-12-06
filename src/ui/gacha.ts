/**
 * Celestial Summons: the banner tab and the pull cinematic.
 *
 * The cinematic is drawn on an art-resolution canvas (one canvas pixel = one
 * art pixel, scaled up crisp) under DOM cards:
 *   gather  a summoning circle draws itself, motes spiral in
 *   fall    comets streak into the circle; their colour teases the best
 *           rarity (blue, then purple, then gold with a shake)
 *   burst   white-out, shockwave, sparks
 *   cards   cards are dealt face down with a rarity glow and flip one by one
 *           (tap a card to flip it, Skip to flip all); epics burst, legendaries
 *           raise a pillar of light
 *   reveal  each new Epic/Legendary gets a full-screen showcase: rotating rays,
 *           the hero skin animating at 3x, its name typed out, a NEW stamp
 *   summary pull again or leave
 */
import { h, clear, U } from './core';
import { icon } from './icons';
import { sfx } from '../audio/sfx';
import { buzz } from './settings';
import { profile, onProfile } from '../meta/profile';
import { pull, canPull, featured, legendaryChance, COST, RATES, PITY, DUPE_DUST, type PullResult, type Loot } from '../meta/gacha';
import { RARITY, type Cosmetic, type Rarity } from '../data/skins';
import { HEROES } from '../data/heroes';
import { cosArt, heroAnim, rarityTag, price, cosName, dialog, fmt, curIcon, type Hub, type HubTabImpl } from './meta';
import { COSMETIC } from '../data/skins';
import { loadSkin } from '../render/sprites';

const P = (n: number) => `calc(var(--px) * ${n})`;
const RC: Record<Rarity, [number, number, number]> = { rare: [79, 168, 255], epic: [196, 107, 255], legendary: [255, 180, 58] };

// ------------------------------------------------------------------ banner tab
export const summonTab: HubTabImpl = {
  title: 'Summon', ic: 'star',
  render(body, hub) {
    installGachaStyle();
    const feat = featured();
    const hero = feat.find((f) => f.kind === 'hero')!;
    const others = feat.filter((f) => f !== hero);
    const left = Math.max(0, Math.floor((Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate() + 1) - Date.now()) / 60000));
    const banner = h('div', { class: 'gb-banner', style: `--bc:${hero.color};--bc2:${hero.color2}` },
      bannerFx(),
      h('div', { class: 'gb-side l' }, cosArt(others[0], 56, 66)),
      h('div', { class: 'gb-side r' }, cosArt(others[1], 56, 66)),
      h('div', { class: 'gb-hero' }, heroAnim(hero.id, 130, 128, { scale: 2, dir: 1, seq: ['idle', 'victory', 'idle', 'special'] }).el),
      h('div', { class: 'gb-text' },
        h('div', { class: 'gb-kick mini' }, 'FEATURED TODAY · RESETS IN ' + `${Math.floor(left / 60)}H ${left % 60}M`),
        h('b', { class: 'gb-title' }, 'Celestial Summons'),
        h('div', { class: 'gb-feat' }, rarityTag('legendary'), h('b', null, cosName(hero)))));
    const chance = legendaryChance();
    const pity = h('div', { class: 'gb-pity' },
      h('div', { class: 'mini dim' }, `LEGENDARY GUARANTEED IN ${PITY.hard - profile.pity.legendary} · EPIC IN ${Math.max(1, PITY.epic - profile.pity.epic)}`),
      h('div', { class: 'gb-bar' }, h('i', { style: `width:${Math.round((profile.pity.legendary / PITY.hard) * 100)}%` }), chance > RATES.legendary ? h('em', { class: 'mini' }, `${Math.round(chance * 100)}%`) : null));
    const go = (n: 1 | 10, pay: 'shards' | 'ticket') => {
      if (!canPull(n, pay)) {
        sfx.play('click', 1, 0.6);
        dialog(hub.el, (close) => [
          curIcon('shards', 2), h('b', null, 'Not enough Starshards'),
          h('span', { class: 'dim' }, 'Get more in the store: a daily gift and test packs are waiting.'),
          h('div', { class: 'row' }, h('button', { class: 'btn wide', onclick: close }, 'Close'), h('button', { class: 'btn gold wide', onclick: () => { close(); hub.go('store', 'shards'); } }, h('b', null, 'Store'))),
        ]);
        return;
      }
      const res = pull(n, pay)!;
      new PullShow(hub.el, res, () => hub.go('summon'), (again) => { if (again) go(n, canPull(n, pay) ? pay : 'shards'); });
    };
    const btns = h('div', { class: 'gb-btns' },
      h('button', { class: 'btn big wide gb-one', onclick: () => go(1, profile.tickets >= 1 ? 'ticket' : 'shards') },
        h('b', null, 'Summon ×1'), profile.tickets >= 1 ? price('ticket', 1) : price('shards', COST.one)),
      h('button', { class: 'btn summon big wide', onclick: () => go(10, profile.tickets >= 10 ? 'ticket' : 'shards') },
        h('b', null, 'Summon ×10'), profile.tickets >= 10 ? price('ticket', 10) : price('shards', COST.ten)));
    const rates = h('button', { class: 'gb-rates mini', onclick: () => { sfx.play('click'); ratesDialog(hub); } },
      h('span', { style: `color:${RARITY.legendary.glow}` }, `LEGENDARY ${RATES.legendary * 100}%`), h('span', { style: `color:${RARITY.epic.glow}` }, `EPIC ${RATES.epic * 100}%`), h('span', { style: `color:${RARITY.rare.glow}` }, `RARE ${Math.round((1 - RATES.legendary - RATES.epic) * 100)}%`), icon('info'));
    body.append(banner, rates, pity, btns, h('div', { class: 'mini dim gb-note' }, `A 10-SUMMON ALWAYS HOLDS AN EPIC OR BETTER · TICKETS: ${profile.tickets}`));
    if (profile.history.length) {
      body.append(h('div', { class: 'mt-sec mini' }, h('b', null, 'RECENT SUMMONS')));
      body.append(h('div', { class: 'gb-hist' }, profile.history.slice(0, 12).map((r) => {
        const c = COSMETIC[r.id];
        const rr = r.rarity as Rarity;
        return h('div', { class: `gb-h r-${rr}`, title: c ? c.name : r.id }, c ? cosArt(c, 30, 30) : h('i', { class: 'gb-loot' }, icon(r.id.includes('Gold') ? 'coin' : r.id.includes('Stardust') ? 'prism' : 'crystal')));
      })));
    }
  },
};

function ratesDialog(hub: Hub) {
  dialog(hub.el, (close) => [
    h('b', { class: 't2b' }, 'Summon rates'),
    h('div', { class: 'gb-rtab' },
      ...(['legendary', 'epic', 'rare'] as Rarity[]).map((r) => h('div', null, rarityTag(r), h('b', null, r === 'legendary' ? '2%' : r === 'epic' ? '15%' : '83%'),
        h('span', { class: 'dim' }, r === 'legendary' ? 'Legendary hero skins and cutscene skins' : r === 'epic' ? 'Epic hero skins' : 'Gold, Stardust or Starshards')))),
    h('span', { class: 'dim' }, `Legendary chance rises after ${PITY.soft} summons without one and is guaranteed by ${PITY.hard}. Half of all Legendaries are today's featured cosmetics. Every 10 summons hold an Epic or better. Duplicates turn into Stardust (${DUPE_DUST.epic} for Epic, ${DUPE_DUST.legendary} for Legendary).`),
    h('button', { class: 'btn gold wide', onclick: close }, h('b', null, 'Got it')),
  ]);
}

/** animated light behind the banner hero */
function bannerFx() {
  const W = 160, H = 110;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H; cv.className = 'gb-fx pxc';
  const g = cv.getContext('2d')!;
  const motes = Array.from({ length: 40 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 4 + Math.random() * 10, p: Math.random() * 6 }));
  const tick = (now: number) => {
    if (!cv.isConnected && now > 2000) return;
    const t = now / 1000;
    g.clearRect(0, 0, W, H);
    const cs = getComputedStyle(cv);
    const c = cs.getPropertyValue('--bc').trim() || '#ffd45a';
    g.globalCompositeOperation = 'lighter';
    const cx = W / 2, cy = H * 0.72;
    for (let i = 0; i < 12; i++) {
      const a = t * 0.15 + (i / 12) * Math.PI * 2;
      g.fillStyle = c; g.globalAlpha = 0.07 + 0.04 * Math.sin(t * 2 + i);
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a - 0.09) * 200, cy + Math.sin(a - 0.09) * 200); g.lineTo(cx + Math.cos(a + 0.09) * 200, cy + Math.sin(a + 0.09) * 200); g.fill();
    }
    g.globalAlpha = 1;
    for (const m of motes) {
      const y = (m.y - t * m.v) % H;
      const yy = y < 0 ? y + H : y;
      g.fillStyle = c; g.globalAlpha = 0.4 + 0.6 * Math.max(0, Math.sin(t * 3 + m.p));
      g.fillRect(Math.round(m.x + Math.sin(t + m.p) * 3), Math.round(yy), 1, 1);
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return cv;
}

// ------------------------------------------------------------------ the pull cinematic
type Part = { x: number; y: number; vx: number; vy: number; life: number; max: number; c: [number, number, number]; s: number; g: number };
type Comet = { x0: number; y0: number; t0: number; dur: number; s: number };

interface CardSlot { el: HTMLElement; res: PullResult; flipped: boolean; x: number; y: number; w: number; h: number }

const RUNE = [['.x.', 'xxx', '.x.'], ['x.x', '.x.', 'x.x'], ['xx.', 'x.x', '.xx'], ['.xx', 'x..', '.xx'], ['x..', 'xxx', '..x'], ['xxx', '.x.', 'x.x']];

export class PullShow {
  el: HTMLElement;
  private cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private W: number;
  private H: number;
  private t = 0;
  private last = performance.now();
  private parts: Part[] = [];
  private comets: Comet[] = [];
  private shake = 0;
  private flash = 0;
  private flashC: [number, number, number] = [255, 255, 255];
  private waves: { t: number; c: [number, number, number]; x: number; y: number; big: number }[] = [];
  private pillars: { x: number; y: number; t: number; c: [number, number, number] }[] = [];
  private phase: 'gather' | 'fall' | 'cards' | 'reveal' | 'done' = 'gather';
  private tease: Rarity = 'rare';
  private best: Rarity;
  private cards: CardSlot[] = [];
  private cardLayer: HTMLElement;
  private ui: HTMLElement;
  private flipAt = 0;
  private rays: { c: [number, number, number]; a: number } | null = null;
  private dead = false;
  private speed = 1;
  private shown = new Set<number>();

  constructor(parent: HTMLElement, private res: PullResult[], private onDone: () => void, private onAgain: (again: boolean) => void) {
    installGachaStyle();
    this.best = res.some((r) => r.rarity === 'legendary') ? 'legendary' : res.some((r) => r.rarity === 'epic') ? 'epic' : 'rare';
    this.W = Math.max(200, U.w); this.H = Math.max(360, U.h);
    this.cv = document.createElement('canvas');
    this.cv.width = this.W; this.cv.height = this.H;
    this.cv.className = 'gx-cv';
    this.g = this.cv.getContext('2d')!;
    const cw = Math.min(52, Math.floor((U.w - 14 - 4 * 3) / 5));
    this.cardLayer = h('div', { class: 'gx-cards' + (res.length > 1 ? ' ten' : ' one'), style: `--cw:${cw};--ch:${Math.round(cw * 1.42)}` });
    this.ui = h('div', { class: 'gx-ui' });
    this.el = h('div', { class: 'gx', onclick: (e: Event) => { if (e.target === this.el || e.target === this.cv) this.tap(); } }, this.cv, this.cardLayer, this.ui);
    parent.appendChild(this.el);
    requestAnimationFrame(() => this.el.classList.add('in'));
    this.ui.appendChild(h('button', { class: 'btn gx-skip mini', onclick: () => this.skip() }, 'SKIP ›'));
    // preload skin art for the reveal
    for (const r of res) if (r.item.kind === 'hero') void loadSkin(r.item.id);
    sfx.play('charge', 0.9, 0.8);
    // comets: one per pull (max 10), staggered
    const n = Math.min(10, res.length);
    for (let i = 0; i < n; i++) this.comets.push({ x0: this.W * (0.1 + Math.random() * 0.8), y0: -20 - Math.random() * 60, t0: 1.55 + i * 0.07, dur: 0.9 + Math.random() * 0.25, s: 1 + (i === 0 ? 1 : 0) });
    requestAnimationFrame(this.loop);
  }

  private get cx() { return this.W / 2; }
  private get cy() { return this.H * 0.44; }

  private tap() {
    if (this.phase === 'gather' || this.phase === 'fall') this.speed = 3;
    else if (this.phase === 'cards') this.flipNext(true);
  }

  private skip() {
    sfx.play('click', 0.7, 0.9);
    if (this.phase === 'gather' || this.phase === 'fall') { this.t = 3.2; this.toCards(); }
    if (this.phase === 'cards') for (const c of this.cards) if (!c.flipped) this.flip(c, true);
  }

  private loop = (now: number) => {
    if (this.dead) return;
    const dt = Math.min(0.05, (now - this.last) / 1000) * this.speed;
    this.last = now;
    this.t += dt;
    this.update(dt);
    this.draw();
    requestAnimationFrame(this.loop);
  };

  private col(r: Rarity) { return RC[r]; }

  private burst(x: number, y: number, n: number, c: [number, number, number], sp = 60, g = 30, s = 1) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = sp * (0.3 + Math.random());
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - sp * 0.3, life: 0, max: 0.5 + Math.random() * 0.8, c, s: s + (Math.random() < 0.2 ? 1 : 0), g });
    }
  }

  private update(dt: number) {
    const t = this.t;
    if (this.phase === 'gather' && t > 1.5) { this.phase = 'fall'; sfx.play('whoosh', 0.8, 0.7); }
    if (this.phase === 'gather' || this.phase === 'fall') {
      // motes spiralling into the circle
      if (Math.random() < 0.9) {
        const a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 60;
        const x = this.cx + Math.cos(a) * r, y = this.cy + Math.sin(a) * r * 0.5;
        this.parts.push({ x, y, vx: (this.cx - x) * 1.2 - Math.sin(a) * 40, vy: (this.cy - y) * 1.2 + Math.cos(a) * 20, life: 0, max: 0.8, c: this.col(this.tease), s: 1, g: 0 });
      }
    }
    if (this.phase === 'fall') {
      // rarity tease
      if (this.tease === 'rare' && this.best !== 'rare' && t > 2.05) { this.tease = 'epic'; this.flash = 0.35; this.flashC = [196, 107, 255]; sfx.play('cast', 0.9, 0.8); this.shake = 2; }
      if (this.tease === 'epic' && this.best === 'legendary' && t > 2.45) { this.tease = 'legendary'; this.flash = 0.55; this.flashC = [255, 200, 90]; sfx.play('legendary', 0.9); this.shake = 5; buzz(40); }
      if (t > 2.9) this.toCards();
    }
    for (const p of this.parts) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 1 - dt * 1.5; p.vy *= 1 - dt * 1.2; }
    this.parts = this.parts.filter((p) => p.life < p.max);
    this.shake = Math.max(0, this.shake - dt * 10);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    for (const w of this.waves) w.t += dt;
    this.waves = this.waves.filter((w) => w.t < 1.2);
    for (const pl of this.pillars) pl.t += dt;
    this.pillars = this.pillars.filter((p) => p.t < 1.6);
    if (this.phase === 'cards' && this.t >= this.flipAt) this.flipNext(false);
  }

  private toCards() {
    if (this.phase === 'cards' || this.phase === 'reveal' || this.phase === 'done') return;
    this.phase = 'cards';
    this.speed = 1;
    const c = this.col(this.best);
    this.flash = 1; this.flashC = [255, 255, 255];
    this.shake = this.best === 'legendary' ? 9 : 5;
    this.waves.push({ t: 0, c, x: this.cx, y: this.cy, big: this.best === 'legendary' ? 1.6 : 1 });
    this.burst(this.cx, this.cy, this.best === 'legendary' ? 120 : 70, c, 140, 40, 1);
    this.burst(this.cx, this.cy, 30, [255, 255, 255], 90, 20, 1);
    sfx.play('boom', 0.8, this.best === 'legendary' ? 0.8 : 1);
    buzz(this.best === 'legendary' ? 80 : 30);
    this.deal();
    this.flipAt = this.t + 0.9;
  }

  private deal() {
    const ten = this.res.length > 1;
    this.res.forEach((r, i) => {
      const it = r.item;
      const cw = Math.min(52, Math.floor((U.w - 14 - 4 * 3) / 5));
      const w = ten ? cw : 116, hh = ten ? Math.round(cw * 1.42) : 162;
      const front = h('div', { class: 'gx-front' },
        h('div', { class: 'art' }, cosArt(it as Cosmetic | Loot, w - 6, ten ? Math.round(hh * 0.64) : 104)),
        h('div', { class: 'nm' + (ten ? ' mini' : '') }, it.kind === 'loot' ? `+${fmt((it as Loot).amount)}` : ten ? it.name.toUpperCase() : it.name),
        ten ? null : h('div', { class: 'sub mini' }, it.kind === 'hero' ? HEROES[it.hero].name.toUpperCase() : it.kind === 'aug' ? 'LEGENDARY CUTSCENE' : (it as Loot).name.toUpperCase()),
        r.isNew && it.kind !== 'loot' ? h('div', { class: 'gx-new mini' }, 'NEW') : null,
        r.dupe ? h('div', { class: 'gx-dupe mini' }, `+${r.dust}`, icon('prism', { color: '#8ff6ff' })) : null);
      const el = h('div', { class: `gx-card r-${r.rarity}`, style: `--d:${i * 0.05}s;--rc:${RARITY[r.rarity].color};--rg:${RARITY[r.rarity].glow}` },
        h('div', { class: 'gx-flip' }, h('div', { class: 'gx-back' }, h('i')), front));
      const slot: CardSlot = { el, res: r, flipped: false, x: 0, y: 0, w, h: hh };
      el.addEventListener('click', (e) => { e.stopPropagation(); if (!slot.flipped) this.flip(slot, false); });
      this.cards.push(slot);
      this.cardLayer.appendChild(el);
    });
    requestAnimationFrame(() => {
      for (const c of this.cards) {
        const r = c.el.getBoundingClientRect(), base = this.cv.getBoundingClientRect();
        c.x = ((r.left + r.width / 2 - base.left) / base.width) * this.W;
        c.y = ((r.top + r.height / 2 - base.top) / base.height) * this.H;
      }
    });
  }

  private flipNext(user: boolean) {
    const c = this.cards.find((x) => !x.flipped);
    if (!c) return;
    this.flip(c, user);
  }

  private flip(c: CardSlot, quick: boolean) {
    if (c.flipped) return;
    c.flipped = true;
    c.el.classList.add('flip');
    setTimeout(() => c.el.classList.add('face'), 170);
    const r = c.res.rarity;
    const col = this.col(r);
    setTimeout(() => {
      if (r === 'legendary') {
        this.pillars.push({ x: c.x, y: c.y, t: 0, c: col });
        this.burst(c.x, c.y, 60, col, 110, 50, 1);
        this.burst(c.x, c.y, 20, [255, 255, 255], 70, 30, 1);
        this.shake = Math.max(this.shake, 5); this.flash = Math.max(this.flash, 0.4); this.flashC = [255, 220, 140];
        sfx.play('holy', 0.9); buzz(50);
      } else if (r === 'epic') {
        this.burst(c.x, c.y, 34, col, 80, 40, 1);
        this.waves.push({ t: 0, c: col, x: c.x, y: c.y, big: 0.35 });
        sfx.play('chime', 0.9, 0.9); this.shake = Math.max(this.shake, 2);
      } else {
        this.burst(c.x, c.y, 10, col, 40, 40, 1);
        sfx.play('coin', 0.5, 1 + Math.random() * 0.2);
      }
    }, 170);
    const allDone = this.cards.every((x) => x.flipped);
    this.flipAt = this.t + (quick ? 0.12 : r === 'legendary' ? 0.95 : r === 'epic' ? 0.5 : 0.2);
    if (allDone) setTimeout(() => this.reveals(), quick ? 500 : 900);
  }

  /** showcase every new epic/legendary, then the summary */
  private reveals() {
    if (this.phase !== 'cards') return;
    this.phase = 'reveal';
    const q = this.res.map((r, i) => ({ r, i })).filter(({ r, i }) => r.rarity !== 'rare' && !this.shown.has(i));
    const next = () => {
      const n = q.shift();
      if (!n) { this.summary(); return; }
      this.shown.add(n.i);
      this.showcase(n.r, next);
    };
    next();
  }

  private showcase(r: PullResult, done: () => void) {
    const it = r.item as Cosmetic;
    const col = this.col(r.rarity);
    this.rays = { c: col, a: 0 };
    this.flash = 0.8; this.flashC = [255, 255, 255];
    this.waves.push({ t: 0, c: col, x: this.cx, y: this.cy, big: 1.2 });
    this.burst(this.cx, this.cy, r.rarity === 'legendary' ? 90 : 50, col, 120, 30, 1);
    sfx.play(r.rarity === 'legendary' ? 'legendary' : 'augment', 0.9);
    if (r.rarity === 'legendary') sfx.play('victory', 0.5);
    const name = h('b', { class: 'gx-sc-name' });
    const art = it.kind === 'hero'
      ? heroAnim(it.id, Math.min(260, Math.floor(U.w)), 200, { scale: 3, dir: 1, seq: ['victory', 'idle', 'attack', 'idle'], fitH: true }).el
      : cosArt(it, 150, 120, { bg: false });
    const sc = h('div', { class: `gx-sc r-${r.rarity}`, style: `--rc:${RARITY[r.rarity].color};--rg:${RARITY[r.rarity].glow}`, onclick: () => {
      sfx.play('click', 0.6, 1.1);
      sc.classList.add('out'); this.rays = null;
      setTimeout(() => { sc.remove(); done(); }, 260);
    } },
      h('div', { class: 'gx-sc-art' }, art),
      h('div', { class: 'gx-sc-t' },
        h('div', { class: 'gx-sc-top' }, rarityTag(r.rarity), r.featured ? h('span', { class: 'mt-rt r-legendary' }, 'FEATURED') : null),
        name,
        h('div', { class: 'gx-sc-sub mini' }, it.kind === 'hero' ? `${HEROES[it.hero].name.toUpperCase()} · ${HEROES[it.hero].title.toUpperCase()}` : 'LEGENDARY CUTSCENE SKIN'),
        h('div', { class: 'gx-sc-line dim' }, it.line),
        r.dupe ? h('div', { class: 'gx-sc-dupe' }, 'Duplicate: ', icon('prism', { color: '#8ff6ff' }), h('b', null, `+${r.dust} Stardust`)) : h('div', { class: 'gx-stamp' }, 'NEW!'),
        h('div', { class: 'gx-sc-tap mini' }, 'TAP TO CONTINUE')));
    this.ui.appendChild(sc);
    this.cardLayer.classList.add('gx-hide');
    requestAnimationFrame(() => sc.classList.add('in'));
    // type the name letter by letter
    const full = it.name;
    let i = 0;
    const typer = setInterval(() => {
      i++;
      name.textContent = full.slice(0, i);
      if (i % 2) sfx.play('click', 0.25, 1.6 + Math.random() * 0.3);
      if (i >= full.length) clearInterval(typer);
    }, 55);
  }

  private summary() {
    this.phase = 'done';
    clear(this.ui);
    this.cardLayer.classList.remove('gx-hide');
    const dust = this.res.reduce((s, r) => s + r.dust, 0);
    const n = this.res.length as 1 | 10;
    const again = canPull(n, profile.tickets >= n ? 'ticket' : 'shards');
    const bar = h('div', { class: 'gx-sum' },
      dust ? h('div', { class: 'gx-dust mini' }, 'DUPLICATES → ', icon('prism', { color: '#8ff6ff' }), `+${dust} STARDUST`) : null,
      h('div', { class: 'gx-sum-b' },
        h('button', { class: 'btn big wide', onclick: () => this.close(false) }, h('b', null, 'Done')),
        h('button', { class: 'btn summon big wide' + (again ? '' : ' off'), onclick: () => { if (again) this.close(true); else sfx.play('click', 1, 0.6); } },
          h('b', null, `Again ×${n}`), profile.tickets >= n ? price('ticket', n) : price('shards', n === 1 ? COST.one : COST.ten))));
    this.ui.appendChild(bar);
    requestAnimationFrame(() => bar.classList.add('in'));
  }

  private close(again: boolean) {
    sfx.play('click', 0.7, 0.9);
    this.el.classList.remove('in');
    setTimeout(() => { this.dead = true; this.el.remove(); }, 300);
    this.onDone();
    if (again) setTimeout(() => this.onAgain(true), 120);
  }

  // ---------------------------------------------------------------- canvas
  private draw() {
    const g = this.g, W = this.W, H = this.H, t = this.t;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    // backdrop: deep space with a slow vertical gradient, darker toward the edges
    const bg = g.createRadialGradient(this.cx, this.cy, 10, this.cx, this.cy, H * 0.75);
    const tc = this.col(this.tease);
    const lift = this.phase === 'gather' ? Math.min(1, t / 1.5) : 1;
    bg.addColorStop(0, `rgb(${30 + tc[0] * 0.12 * lift},${18 + tc[1] * 0.08 * lift},${54 + tc[2] * 0.12 * lift})`);
    bg.addColorStop(0.6, '#0e0a22');
    bg.addColorStop(1, '#05040a');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    const sx = this.shake ? Math.round((Math.random() - 0.5) * this.shake) : 0, sy = this.shake ? Math.round((Math.random() - 0.5) * this.shake) : 0;
    g.setTransform(1, 0, 0, 1, sx, sy);
    // stars
    for (let i = 0; i < 70; i++) {
      const x = (i * 97.13) % W, y = (i * 57.71 + i * i * 0.37) % H;
      const a = 0.3 + 0.7 * Math.max(0, Math.sin(t * 1.7 + i));
      g.fillStyle = `rgba(200,190,255,${a * 0.7})`;
      g.fillRect(Math.floor(x), Math.floor(y), 1, 1);
    }
    g.globalCompositeOperation = 'lighter';
    // reveal rays
    if (this.rays) {
      this.rays.a += 0.004;
      const c = this.rays.c;
      for (let i = 0; i < 16; i++) {
        const a = this.rays.a + (i / 16) * Math.PI * 2;
        g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${i % 2 ? 0.1 : 0.18})`;
        g.beginPath(); g.moveTo(this.cx, this.cy);
        g.lineTo(this.cx + Math.cos(a - 0.1) * H, this.cy + Math.sin(a - 0.1) * H);
        g.lineTo(this.cx + Math.cos(a + 0.1) * H, this.cy + Math.sin(a + 0.1) * H);
        g.fill();
      }
      const glow = g.createRadialGradient(this.cx, this.cy, 0, this.cx, this.cy, 120);
      glow.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},0.55)`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = glow; g.fillRect(0, 0, W, H);
    }
    // summoning circle
    if (this.phase === 'gather' || this.phase === 'fall' || (this.phase === 'cards' && t < 4.2)) {
      const fade = this.phase === 'cards' ? Math.max(0, 1 - (t - 3) / 1.2) : 1;
      this.circle(t, fade);
    }
    // comets
    if (this.phase === 'fall' || this.phase === 'gather') {
      for (const c of this.comets) {
        const k = (t - c.t0) / c.dur;
        if (k < 0 || k > 1) continue;
        const e = k * k;
        const x = c.x0 + (this.cx - c.x0) * e, y = c.y0 + (this.cy - c.y0) * e;
        const px = c.x0 + (this.cx - c.x0) * Math.max(0, (k - 0.12) ** 2), py = c.y0 + (this.cy - c.y0) * Math.max(0, (k - 0.12) ** 2);
        const col = this.col(this.tease);
        // trail
        const steps = 18;
        for (let i = 0; i < steps; i++) {
          const q = i / steps;
          const tx = x + (px - x) * q * 3, ty = y + (py - y) * q * 3;
          g.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},${(1 - q) * 0.7})`;
          const s = Math.max(1, Math.round((1 - q) * (4 + c.s)));
          g.fillRect(Math.round(tx - s / 2), Math.round(ty - s / 2), s, s);
        }
        const hg = g.createRadialGradient(x, y, 0, x, y, 10 + c.s * 4);
        hg.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},0.8)`);
        hg.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = hg; g.fillRect(x - 16, y - 16, 32, 32);
        g.fillStyle = '#ffffff';
        g.fillRect(Math.round(x - 1), Math.round(y - 1), 3 + c.s, 3 + c.s);
        if (Math.random() < 0.5) this.parts.push({ x, y, vx: (Math.random() - 0.5) * 20, vy: -10, life: 0, max: 0.4, c: col, s: 1, g: 20 });
      }
    }
    // shockwaves
    for (const w of this.waves) {
      const k = w.t / 1.2;
      const R = (20 + k * 160) * w.big;
      g.strokeStyle = `rgba(${w.c[0]},${w.c[1]},${w.c[2]},${(1 - k) * 0.8})`;
      g.lineWidth = Math.max(1, Math.round((1 - k) * 4));
      g.beginPath(); g.ellipse(w.x, w.y, R, R * 0.55, 0, 0, Math.PI * 2); g.stroke();
    }
    // pillars of light (legendary cards)
    for (const p of this.pillars) {
      const k = p.t / 1.6;
      const a = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
      const w = 10 + Math.sin(k * 20) * 2;
      const gr = g.createLinearGradient(p.x - w, 0, p.x + w, 0);
      gr.addColorStop(0, 'rgba(0,0,0,0)');
      gr.addColorStop(0.5, `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${a * 0.8})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(p.x - w, 0, w * 2, H);
      g.fillStyle = `rgba(255,255,255,${a * 0.7})`; g.fillRect(Math.round(p.x) - 1, 0, 2, H);
    }
    // particles (square pixels, additive)
    for (const p of this.parts) {
      const k = p.life / p.max;
      const a = k < 0.1 ? k / 0.1 : 1 - k;
      g.fillStyle = `rgba(${p.c[0]},${p.c[1]},${p.c[2]},${a})`;
      g.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
    }
    g.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (this.flash > 0.01) {
      g.fillStyle = `rgba(${this.flashC[0]},${this.flashC[1]},${this.flashC[2]},${Math.min(1, this.flash)})`;
      g.fillRect(0, 0, W, H);
    }
  }

  /** three rings of runes that draw themselves, spin and pulse with the teased rarity */
  private circle(t: number, fade: number) {
    const g = this.g, cx = this.cx, cy = this.cy;
    const c = this.col(this.tease);
    const grow = Math.min(1, t / 1.2);
    const pulse = 0.75 + 0.25 * Math.sin(t * (this.phase === 'fall' ? 14 : 5));
    const rings = [[86, 0.35], [64, -0.6], [40, 1.1]] as const;
    rings.forEach(([R, spin], ri) => {
      const span = Math.PI * 2 * Math.min(1, Math.max(0, grow * 1.4 - ri * 0.2));
      const N = Math.round(R * 4);
      for (let i = 0; i < N; i++) {
        const a = (i / N) * Math.PI * 2;
        if (a > span) break;
        const aa = a + t * spin * 0.4;
        const x = cx + Math.cos(aa) * R, y = cy + Math.sin(aa) * R * 0.5;
        g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.75 * fade * pulse})`;
        g.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      // runes on the middle and outer ring
      if (ri < 2) {
        const n = ri === 0 ? 12 : 8;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + t * spin * 0.4;
          if ((i / n) * Math.PI * 2 > span) break;
          const x = Math.round(cx + Math.cos(a) * (R - 7)), y = Math.round(cy + Math.sin(a) * (R - 7) * 0.5);
          const glyph = RUNE[(i + ri * 3) % RUNE.length];
          g.fillStyle = `rgba(${Math.min(255, c[0] + 60)},${Math.min(255, c[1] + 60)},${Math.min(255, c[2] + 60)},${fade * pulse})`;
          for (let yy = 0; yy < 3; yy++) for (let xx = 0; xx < 3; xx++) if (glyph[yy][xx] === 'x') g.fillRect(x - 1 + xx, y - 1 + yy, 1, 1);
        }
      }
    });
    // star sigil at the centre
    const s = 10 + (this.phase === 'fall' ? (t - 1.5) * 16 : 0);
    g.strokeStyle = `rgba(255,255,255,${0.6 * fade * grow})`;
    g.lineWidth = 1;
    g.beginPath();
    for (let i = 0; i <= 5; i++) {
      const a = -Math.PI / 2 + (i * 4 * Math.PI) / 5 + t * 0.3;
      const x = cx + Math.cos(a) * s, y = cy + Math.sin(a) * s * 0.5;
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.stroke();
    const glow = g.createRadialGradient(cx, cy, 0, cx, cy, 60 + (this.phase === 'fall' ? (t - 1.5) * 50 : 0));
    glow.addColorStop(0, `rgba(${c[0]},${c[1]},${c[2]},${0.5 * fade * grow})`);
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, this.W, this.H);
  }
}

// ------------------------------------------------------------------ styles
let styled = false;
function installGachaStyle() {
  if (styled) return;
  styled = true;
  const el = document.createElement('style');
  el.textContent = `
.gb-banner{position:relative;height:${P(178)};margin-top:${P(4)};overflow:hidden;background:radial-gradient(ellipse 70% 55% at 50% 70%,color-mix(in srgb,var(--bc2) 40%,#1a1236),#0e0a22 75%);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} color-mix(in srgb,var(--bc) 70%,#000),inset 0 0 0 ${P(3)} var(--ink)}
.gb-fx{position:absolute;inset:0;width:100%;height:100%}
.gb-hero{position:absolute;left:50%;bottom:${P(40)};transform:translateX(-50%)}
.gb-side{position:absolute;bottom:${P(66)};display:flex;flex-direction:column;align-items:center;gap:${P(1)};opacity:.92}
.gb-side canvas{box-shadow:0 0 0 ${P(1)} var(--ink),0 0 0 ${P(2)} #ffb43a}
.gb-side.l{left:${P(6)};transform:rotate(-4deg)}
.gb-side.r{right:${P(6)};transform:rotate(4deg)}
.gb-side span{color:#fff0a8;text-shadow:0 ${P(1)} 0 var(--ink)}
.gb-text{position:absolute;left:0;right:0;bottom:0;padding:${P(16)} ${P(6)} ${P(5)};background:linear-gradient(180deg,rgba(7,6,13,0),rgba(7,6,13,.9) 45%);display:flex;flex-direction:column;align-items:center;gap:${P(2)}}
.gb-kick{color:var(--tx2);letter-spacing:${P(1)}}
.gb-title{font-family:'Aether Rune','Aether',monospace;font-size:${P(20)};line-height:${P(20)};color:#fff0b0;text-shadow:0 ${P(1)} 0 var(--ink),0 0 ${P(8)} rgba(255,180,58,.7)}
.gb-feat{display:flex;align-items:center;gap:${P(3)}}
.gb-rates{pointer-events:auto;display:flex;justify-content:center;align-items:center;gap:${P(6)};width:100%;margin-top:${P(5)}}
.gb-pity{display:flex;flex-direction:column;align-items:center;gap:${P(2)};margin-top:${P(5)}}
.gb-bar{position:relative;width:100%;height:${P(6)};background:#0d0a18;box-shadow:inset 0 0 0 ${P(1)} #3b3170}
.gb-bar i{display:block;height:100%;background:linear-gradient(90deg,#c46bff,#ffb43a);box-shadow:inset 0 0 0 ${P(1)} var(--ink)}
.gb-bar em{position:absolute;right:${P(2)};top:${P(-1)};font-style:normal;color:#fff0a8}
.gb-btns{display:flex;gap:${P(4)};margin-top:${P(6)}}
.gb-btns .btn{flex-direction:column;gap:${P(1)};min-height:${P(38)}}
.gb-note{text-align:center;margin-top:${P(4)}}
.gb-hist{display:flex;flex-wrap:wrap;gap:${P(2)}}
.gb-h{width:${P(32)};height:${P(32)};display:grid;place-items:center;box-shadow:inset 0 0 0 ${P(1)} var(--ink);background:#120e22;position:relative}
.gb-h::after{content:'';position:absolute;inset:0;box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} var(--hc)}
.gb-h.r-rare{--hc:#4fa8ff}.gb-h.r-epic{--hc:#c46bff}.gb-h.r-legendary{--hc:#ffb43a}
.gb-rtab{display:flex;flex-direction:column;gap:${P(3)};width:100%;text-align:left}
.gb-rtab>div{display:grid;grid-template-columns:${P(56)} ${P(22)} 1fr;align-items:center;gap:${P(3)}}

.gx{position:absolute;inset:0;z-index:20;pointer-events:auto;opacity:0;transition:opacity .3s;overflow:hidden;background:#05040a}
.gx.in{opacity:1}
.gx-cv{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated}
.gx-ui{position:absolute;inset:0;pointer-events:none}
.gx-ui>*{pointer-events:auto}
.gx-skip{position:absolute;right:${P(5)};top:calc(var(--sat) + ${P(5)});min-height:${P(16)};padding:0 ${P(5)};opacity:.85}
.gx-cards{position:absolute;left:0;right:0;top:calc(var(--sat) + ${P(40)});bottom:calc(var(--sab) + ${P(64)});display:grid;place-content:center;pointer-events:none;transition:opacity .35s,transform .35s}
.gx-cards.gx-hide{opacity:0;transform:scale(.92)}
.gx-cards.ten{grid-template-columns:repeat(5,calc(var(--px)*var(--cw)));gap:${P(6)} ${P(3)}}
.gx-card{position:relative;width:calc(var(--px)*var(--cw));height:calc(var(--px)*var(--ch));pointer-events:auto;animation:gx-deal .5s var(--d) cubic-bezier(.2,1.3,.4,1) both}
.gx-cards.one .gx-card{width:${P(116)};height:${P(162)}}
@keyframes gx-deal{0%{transform:translateY(${P(-60)}) scale(.3) rotate(12deg);opacity:0}60%{opacity:1}}
.gx-flip{position:absolute;inset:0;transform-style:preserve-3d}
.gx-card.flip .gx-flip{animation:gx-flip .34s cubic-bezier(.35,0,.3,1.2)}
@keyframes gx-flip{0%{transform:scaleX(1)}50%{transform:scaleX(0) scaleY(1.08)}100%{transform:scaleX(1)}}
.gx-back,.gx-front{position:absolute;inset:0}
.gx-card.face .gx-back,.gx-card:not(.face) .gx-front{visibility:hidden}
.gx-back{background:linear-gradient(160deg,#2a2052,#120e26);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} var(--rc),inset 0 0 0 ${P(3)} var(--ink),0 0 ${P(10)} color-mix(in srgb,var(--rc) 70%,transparent);animation:gx-pulse 1s steps(4) infinite}
.gx-back i{position:absolute;left:50%;top:50%;width:${P(22)};height:${P(22)};transform:translate(-50%,-50%) rotate(45deg);background:color-mix(in srgb,var(--rc) 22%,transparent);box-shadow:inset 0 0 0 ${P(1)} var(--rc),0 0 0 ${P(3)} rgba(7,6,13,.6),0 0 0 ${P(4)} color-mix(in srgb,var(--rc) 50%,transparent)}
.gx-cards.one .gx-back i{width:${P(46)};height:${P(46)}}
.gx-back::before{content:'';position:absolute;inset:${P(5)};box-shadow:inset 0 0 0 ${P(1)} color-mix(in srgb,var(--rc) 45%,transparent)}
.gx-back::after{content:'✦';position:absolute;inset:0;display:grid;place-items:center;color:var(--rg);font-size:${P(20)};text-shadow:0 0 ${P(6)} var(--rc)}
@keyframes gx-pulse{50%{filter:brightness(1.35)}}
.gx-front{display:flex;flex-direction:column;background:#120e22;box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} var(--rc),inset 0 0 0 ${P(3)} var(--ink),0 0 ${P(8)} color-mix(in srgb,var(--rc) 60%,transparent);padding:${P(3)}}
.gx-front .art canvas{display:block}
.gx-front .nm{font-weight:700;text-align:center;white-space:nowrap;overflow:hidden;padding-top:${P(2)}}
.gx-front .nm.mini{font-weight:400;color:var(--rg)}
.gx-front .sub{text-align:center;color:var(--tx3);padding-top:${P(1)}}
.gx-card.r-legendary.face .gx-front{animation:gx-leg 1.6s steps(8) infinite}
@keyframes gx-leg{50%{box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #fff0a8,inset 0 0 0 ${P(3)} var(--ink),0 0 ${P(14)} #ffb43a}}
.gx-new{position:absolute;top:${P(1)};right:${P(1)};background:#ff4f6a;color:#fff;padding:${P(1)} ${P(2)};box-shadow:inset 0 0 0 ${P(1)} var(--ink)}
.gx-dupe{position:absolute;top:${P(1)};left:${P(1)};display:flex;align-items:center;gap:${P(1)};background:rgba(7,6,13,.85);color:#8ff6ff;padding:0 ${P(1)}}
.gx-sc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(6)};opacity:0;transition:opacity .25s;background:radial-gradient(ellipse 60% 40% at 50% 44%,transparent,rgba(5,4,10,.55))}
.gx-sc.in{opacity:1}
.gx-sc.out{opacity:0}
.gx-sc-art{position:relative;transform:scale(.6);transition:transform .5s cubic-bezier(.2,1.6,.4,1)}
.gx-sc.in .gx-sc-art{transform:none}
.gx-sc-art canvas{display:block}
.gx-sc-t{display:flex;flex-direction:column;align-items:center;gap:${P(3)};text-align:center;padding:0 ${P(10)}}
.gx-sc-top{display:flex;gap:${P(3)}}
.gx-sc-name{font-family:'Aether Rune','Aether',monospace;font-size:${P(30)};line-height:${P(30)};min-height:${P(30)};color:var(--rg);text-shadow:0 ${P(1)} 0 var(--ink),${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 0 ${P(10)} var(--rc)}
.gx-sc-sub{color:var(--tx2);letter-spacing:${P(1)}}
.gx-sc-line{max-width:${P(240)}}
.gx-sc-dupe{display:flex;align-items:center;gap:${P(2)};color:#8ff6ff}
.gx-stamp{font-weight:700;font-size:${P(20)};line-height:${P(20)};color:#fff;background:#ff4f6a;padding:${P(2)} ${P(6)};box-shadow:inset 0 0 0 ${P(1)} var(--ink),0 ${P(2)} 0 var(--ink);transform:rotate(-6deg);animation:gx-stamp .5s .35s cubic-bezier(.2,1.8,.4,1) both}
@keyframes gx-stamp{0%{transform:rotate(-6deg) scale(3);opacity:0}100%{transform:rotate(-6deg) scale(1);opacity:1}}
.gx-sc-tap{color:var(--tx3);animation:mt-blink 1.2s steps(2) infinite;margin-top:${P(4)}}
.gx-sum{position:absolute;left:0;right:0;bottom:0;padding:${P(6)} ${P(6)} calc(var(--sab) + ${P(8)});display:flex;flex-direction:column;align-items:center;gap:${P(4)};transform:translateY(100%);transition:transform .35s cubic-bezier(.2,1.2,.4,1);background:linear-gradient(180deg,rgba(5,4,10,0),rgba(5,4,10,.92) 35%)}
.gx-sum.in{transform:none}
.gx-sum-b{display:flex;gap:${P(4)};width:100%;max-width:${P(320)}}
.gx-sum-b .btn{flex-direction:column;gap:${P(1)};min-height:${P(36)}}
.gx-dust{display:flex;align-items:center;gap:${P(2)};color:#8ff6ff}
`;
  document.head.appendChild(el);
}
void onProfile;
