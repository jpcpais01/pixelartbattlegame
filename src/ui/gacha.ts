/**
 * Celestial Summons: the banner tab and the pull cinematic.
 *
 * The cinematic plays in a moonlit sky shrine (summonScene.ts) drawn at art
 * resolution under DOM cards:
 *   charge  crystals on the pillars ignite and beam into a star orb over the
 *           altar; the armillary rings and rune stones spin up; the orb's
 *           colour teases the best rarity (blue, then purple, then gold)
 *   burst   the orb squeezes and bursts; cards fly out of it into place
 *   cards   ornate backs flip in 3D one by one (tap to flip, Skip flips all);
 *           epics and legendaries charge up first, legendaries raise a pillar
 *   reveal  each new Epic/Legendary gets a showcase: rays, the hero animating
 *           large, its name typed out, a NEW stamp
 *   summary pull again or leave
 */
import { h, clear, U } from './core';
import { icon } from './icons';
import { sfx } from '../audio/sfx';
import { buzz } from './settings';
import { profile, onProfile, owns } from '../meta/profile';
import { pull, canPull, featured, legendaryChance, COST, RATES, PITY, DUPE_DUST, type PullResult, type Loot } from '../meta/gacha';
import { RARITY, type Cosmetic, type Rarity } from '../data/skins';
import { HEROES } from '../data/heroes';
import { cosArt, heroAnim, rarityTag, price, cosName, dialog, fmt, curIcon, previewBattle, type Hub, type HubTabImpl } from './meta';
import { COSMETIC, COSMETICS } from '../data/skins';
import { loadSkin } from '../render/sprites';
import { SummonScene, cardBack, cardFrame } from './summonScene';

const P = (n: number) => `calc(var(--px) * ${n})`;
const hex3 = (hx: string): [number, number, number] => { const n = parseInt(hx.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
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
      h('button', { class: 'gb-hero', onclick: () => { sfx.play('click'); previewBattle(hero); } }, heroAnim(hero.id, 130, 128, { scale: 2, dir: 1, seq: ['idle', 'victory', 'idle', 'special'] }).el),
      h('div', { class: 'gb-text' },
        h('div', { class: 'gb-kick mini' }, 'FEATURED TODAY · RESETS IN ' + `${Math.floor(left / 60)}H ${left % 60}M`),
        h('b', { class: 'gb-title' }, 'Celestial Summons'),
        h('div', { class: 'gb-feat' }, rarityTag('legendary'), h('b', null, cosName(hero)))));
    const chance = legendaryChance();
    // pity meters: legendary track with the soft-pity mark, epic as ten pips
    const lp = profile.pity.legendary, ep = profile.pity.epic;
    const pity = h('div', { class: 'gb-pity' },
      h('div', { class: 'gb-prow' },
        h('span', { class: 'mini', style: `color:${RARITY.legendary.glow}` }, 'LEGENDARY'),
        h('div', { class: 'gb-bar' + (lp >= PITY.soft ? ' hot' : '') },
          h('i', { style: `width:${Math.round((lp / PITY.hard) * 100)}%` }),
          h('u', { style: `left:${Math.round((PITY.soft / PITY.hard) * 100)}%` }),
          chance > RATES.legendary ? h('em', { class: 'mini' }, `${Math.round(chance * 100)}%`) : null),
        h('b', { class: 'mini' }, `${PITY.hard - lp}`)),
      h('div', { class: 'gb-prow' },
        h('span', { class: 'mini', style: `color:${RARITY.epic.glow}` }, 'EPIC'),
        h('div', { class: 'gb-pips' }, Array.from({ length: PITY.epic }, (_, i) => h('i', { class: i < ep ? 'on' : i === PITY.epic - 1 ? 'goal' : '' }))),
        h('b', { class: 'mini' }, `${Math.max(1, PITY.epic - ep)}`)),
      h('div', { class: 'mini dim gb-pnote' }, `GUARANTEED LEGENDARY IN ${PITY.hard - lp} · EPIC OR BETTER IN ${Math.max(1, PITY.epic - ep)}`));
    // today's rate-up: tap any to watch it in a live battle
    const rateUp = h('div', { class: 'gb-feats' }, feat.map((c) => h('button', { class: `mt-card r-legendary gb-fc`, onclick: () => { sfx.play('click'); previewBattle(c); } },
      h('div', { class: 'art' }, cosArt(c, 74, 92)),
      owns(c.id) ? h('div', { class: 'own mini' }, 'OWNED') : null,
      h('i', { class: 'gb-play' }, icon('play')),
      h('div', { class: 'nm mini' }, c.name.toUpperCase()),
      h('div', { class: 'sub mini dim' }, c.kind === 'hero' ? HEROES[c.hero].name.toUpperCase() : 'CUTSCENE'))));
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
    body.append(banner, rates, btns, h('div', { class: 'mini dim gb-note' }, `A 10-SUMMON ALWAYS HOLDS AN EPIC OR BETTER · TICKETS: ${profile.tickets}`),
      h('div', { class: 'mt-sec mini' }, h('b', null, 'RATE-UP TODAY'), h('span', null, 'TAP TO WATCH IN BATTLE')), rateUp,
      h('div', { class: 'mt-sec mini' }, h('b', null, 'PITY')), pity,
      poolStrip());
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

/** everything in the pool, drifting past in two marquee rows (legendaries, then epics); owned ones are ticked */
function poolStrip() {
  const row = (r: 'legendary' | 'epic', dir: number) => {
    const items = COSMETICS.filter((c) => c.rarity === r);
    const tile = (c: Cosmetic) => h('button', { class: `gb-pt r-${r}` + (owns(c.id) ? ' own' : ''), title: c.name, onclick: () => { sfx.play('click'); previewBattle(c); } },
      cosArt(c, 40, 40), owns(c.id) ? h('i', { class: 'gb-tick' }, '✓') : null);
    // the track holds the list twice so the loop is seamless
    return h('div', { class: 'gb-mq' }, h('div', { class: 'gb-mq-t', style: `animation-duration:${items.length * 2.4}s;animation-direction:${dir > 0 ? 'normal' : 'reverse'}` }, [...items, ...items].map(tile)));
  };
  const all = COSMETICS.filter((c) => c.rarity !== 'rare');
  const have = all.filter((c) => owns(c.id)).length;
  return h('div', { class: 'gb-pool' },
    h('div', { class: 'mt-sec mini' }, h('b', null, 'IN THE POOL'), h('span', null, `${have}/${all.length} OWNED · TAP TO WATCH`)),
    row('legendary', 1), row('epic', -1));
}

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

interface CardSlot { el: HTMLElement; res: PullResult; flipped: boolean; x: number; y: number; w: number; h: number }


export class PullShow {
  el: HTMLElement;
  private cv: HTMLCanvasElement;
  private g: CanvasRenderingContext2D;
  private W: number;
  private H: number;
  private t = 0;
  private last = performance.now();
  private parts: Part[] = [];
  private scene: SummonScene;
  private burstAt = -1;
  private punch = 0;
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
    const cw = Math.min(66, Math.floor((U.w - 14 - 4 * 3) / 5));
    this.cardLayer = h('div', { class: 'gx-cards' + (res.length > 1 ? ' ten' : ' one'), style: `--cw:${cw};--ch:${Math.round(cw * 1.42)}` });
    this.ui = h('div', { class: 'gx-ui' });
    this.el = h('div', { class: 'gx', onclick: (e: Event) => { if (e.target === this.el || e.target === this.cv) this.tap(); } }, this.cv, this.cardLayer, this.ui);
    parent.appendChild(this.el);
    requestAnimationFrame(() => this.el.classList.add('in'));
    this.ui.appendChild(h('button', { class: 'btn gx-skip mini', onclick: () => this.skip() }, 'SKIP ›'));
    // preload skin art for the reveal
    for (const r of res) if (r.item.kind === 'hero') void loadSkin(r.item.id);
    this.scene = new SummonScene(this.W, this.H);
    this.scene.onIgnite = (i) => {
      const c = this.scene.crystals[i];
      this.burst(c.x, c.y, 26, this.col(this.tease), 60, 10, 1);
      sfx.play('zap', 0.7, 1.2 - i * 0.15);
    };
    sfx.play('charge', 0.9, 0.8);
    requestAnimationFrame(this.loop);
  }

  private get cx() { return this.W / 2; }
  private get cy() { return this.scene.orbY; }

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
    const t = this.t, sc = this.scene;
    if (this.phase === 'gather' && t > 1.5) { this.phase = 'fall'; sfx.play('whoosh', 0.8, 0.7); }
    if (this.phase === 'gather' || this.phase === 'fall') {
      sc.charge = Math.min(1, Math.max(0, (t - 0.3) / 2.3));
      sc.compress = Math.max(0, (t - 2.65) / 0.25);
      // energy motes spiralling into the orb
      const n = 1 + Math.floor(sc.charge * 3);
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2, r = 50 + Math.random() * 70;
        const x = this.cx + Math.cos(a) * r, y = this.cy + Math.sin(a) * r * 0.7;
        this.parts.push({ x, y, vx: (this.cx - x) * 1.6 - Math.sin(a) * 50, vy: (this.cy - y) * 1.6 + Math.cos(a) * 30, life: 0, max: 0.6, c: this.col(this.tease), s: 1, g: 0 });
      }
    } else sc.charge = Math.max(0.25, sc.charge - dt * 0.8);
    if (this.phase === 'fall') {
      // rarity tease
      if (this.tease === 'rare' && this.best !== 'rare' && t > 1.95) { this.tease = 'epic'; this.flash = 0.3; this.flashC = [196, 107, 255]; sfx.play('cast', 0.9, 0.8); this.shake = 2; this.waves.push({ t: 0, c: this.col('epic'), x: this.cx, y: this.cy, big: 0.4 }); }
      if (this.tease === 'epic' && this.best === 'legendary' && t > 2.4) { this.tease = 'legendary'; this.flash = 0.5; this.flashC = [255, 200, 90]; sfx.play('legendary', 0.9); this.shake = 5; buzz(40); this.waves.push({ t: 0, c: this.col('legendary'), x: this.cx, y: this.cy, big: 0.6 }); }
      if (t > 2.9) this.toCards();
    }
    const tc = this.col(this.tease);
    sc.tint = [sc.tint[0] + (tc[0] - sc.tint[0]) * Math.min(1, dt * 8), sc.tint[1] + (tc[1] - sc.tint[1]) * Math.min(1, dt * 8), sc.tint[2] + (tc[2] - sc.tint[2]) * Math.min(1, dt * 8)];
    sc.update(dt, t);
    for (const p of this.parts) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= 1 - dt * 1.5; p.vy *= 1 - dt * 1.2; }
    this.parts = this.parts.filter((p) => p.life < p.max);
    this.shake = Math.max(0, this.shake - dt * 10);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.punch = Math.max(0, this.punch - dt * 0.12);
    for (const w of this.waves) w.t += dt;
    this.waves = this.waves.filter((w) => w.t < 1.2);
    for (const pl of this.pillars) pl.t += dt;
    this.pillars = this.pillars.filter((p) => p.t < 1.6);
    // camera: slow dolly in while charging, punch on the burst
    const k = Math.min(1, this.t / 2.9);
    const zoom = this.burstAt < 0 ? 1.07 - 0.05 * (1 - (1 - k) * (1 - k)) : 1 + this.punch;
    this.cv.style.transform = `scale(${zoom.toFixed(4)})`;
    if (this.phase === 'cards' && this.t >= this.flipAt) this.flipNext(false);
  }

  private toCards() {
    if (this.phase === 'cards' || this.phase === 'reveal' || this.phase === 'done') return;
    this.phase = 'cards';
    this.speed = 1;
    this.burstAt = this.t;
    this.scene.burstT = 0;
    this.scene.compress = 0;
    this.punch = 0.06;
    const c = this.col(this.best);
    this.flash = 0.85; this.flashC = [255, 255, 255];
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
    /** a small card's label: the skin's name when each word fits a line (mini glyphs are 4 art px), else the hero's */
    const tenName = (c: Cosmetic, w: number) => {
      const per = Math.floor((w - 6) / 4);
      const n = c.name.toUpperCase();
      return n.split(' ').every((s) => s.length <= per) || c.kind !== 'hero' ? n : HEROES[c.hero].name.toUpperCase();
    };
    const ten = this.res.length > 1;
    this.res.forEach((r, i) => {
      const it = r.item;
      const cw = Math.min(66, Math.floor((U.w - 14 - 4 * 3) / 5));
      const w = ten ? cw : 116, hh = ten ? Math.round(cw * 1.42) : 162;
      const front = h('div', { class: 'gx-front' },
        h('div', { class: 'art' }, cosArt(it as Cosmetic | Loot, w - 6, ten ? Math.round(hh * 0.64) : 104)),
        h('div', { class: 'nm' + (ten ? ' mini' : '') }, it.kind === 'loot' ? `+${fmt((it as Loot).amount)}` : ten ? tenName(it as Cosmetic, w) : it.name),
        ten ? null : h('div', { class: 'sub mini' }, it.kind === 'hero' ? HEROES[it.hero].name.toUpperCase() : it.kind === 'aug' ? 'LEGENDARY CUTSCENE' : (it as Loot).name.toUpperCase()),
        r.isNew && it.kind !== 'loot' ? h('div', { class: 'gx-new mini' }, 'NEW') : null,
        r.dupe ? h('div', { class: 'gx-dupe mini' }, `+${r.dust}`, icon('prism', { color: '#8ff6ff' })) : null);
      front.style.setProperty('--frame', `url(${cardFrame(w, hh, r.rarity)})`);
      const back = h('div', { class: 'gx-back' });
      back.style.backgroundImage = `url(${cardBack(w, hh, r.rarity)})`;
      const el = h('div', { class: `gx-card wait r-${r.rarity}`, style: `--d:${i * 0.045}s;--rc:${RARITY[r.rarity].color};--rg:${RARITY[r.rarity].glow};--rot:${Math.round((Math.random() - 0.5) * 50)}deg` },
        h('div', { class: 'gx-flip' }, back, front));
      const slot: CardSlot = { el, res: r, flipped: false, x: 0, y: 0, w, h: hh };
      el.addEventListener('animationend', (e) => { if (e.animationName === 'gx-deal') el.classList.remove('go'); });
      el.addEventListener('click', (e) => { e.stopPropagation(); if (!slot.flipped) this.flip(slot, false); });
      this.cards.push(slot);
      this.cardLayer.appendChild(el);
    });
    requestAnimationFrame(() => {
      const base = this.el.getBoundingClientRect();
      const ox = base.left + (this.cx / this.W) * base.width, oy = base.top + (this.cy / this.H) * base.height;
      for (const c of this.cards) {
        const r = c.el.getBoundingClientRect();
        const mx = r.left + r.width / 2, my = r.top + r.height / 2;
        c.x = ((mx - base.left) / base.width) * this.W;
        c.y = ((my - base.top) / base.height) * this.H;
        c.el.style.setProperty('--fx', `${Math.round(ox - mx)}px`);
        c.el.style.setProperty('--fy', `${Math.round(oy - my)}px`);
        c.el.classList.remove('wait');
        c.el.classList.add('go');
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
    const r = c.res.rarity;
    const col = this.col(r);
    // epics and legendaries gather light before they turn
    const hold = quick ? 0 : r === 'legendary' ? 0.75 : r === 'epic' ? 0.35 : 0;
    if (hold) {
      c.el.classList.add('charge', r === 'legendary' ? 'ch-l' : 'ch-e');
      sfx.play('charge', 0.7, r === 'legendary' ? 0.9 : 1.3);
      const n = r === 'legendary' ? 40 : 16;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 40;
        const x = c.x + Math.cos(a) * d, y = c.y + Math.sin(a) * d;
        this.parts.push({ x, y, vx: (c.x - x) / hold, vy: (c.y - y) / hold, life: Math.random() * 0.2, max: hold, c: col, s: 1, g: 0 });
      }
      if (r === 'legendary') { this.shake = Math.max(this.shake, 2); buzz(20); }
    }
    setTimeout(() => this.turn(c), hold * 1000);
    const allDone = this.cards.every((x) => x.flipped);
    this.flipAt = this.t + hold + (quick ? 0.12 : r === 'legendary' ? 1.1 : r === 'epic' ? 0.55 : 0.22);
    if (allDone) setTimeout(() => this.reveals(), (hold + (quick ? 0.6 : 1.1)) * 1000);
  }

  private turn(c: CardSlot) {
    const r = c.res.rarity;
    const col = this.col(r);
    c.el.classList.remove('charge');
    c.el.classList.add('flip');
    setTimeout(() => {
      c.el.classList.add('face');
      if (r === 'legendary') {
        c.el.classList.add('pop');
        this.pillars.push({ x: c.x, y: c.y, t: 0, c: col });
        this.burst(c.x, c.y, 70, col, 120, 50, 1);
        this.burst(c.x, c.y, 24, [255, 255, 255], 80, 30, 1);
        this.waves.push({ t: 0, c: col, x: c.x, y: c.y, big: 0.5 });
        this.shake = Math.max(this.shake, 5); this.flash = Math.max(this.flash, 0.35); this.flashC = [255, 220, 140];
        sfx.play('holy', 0.9); buzz(50);
      } else if (r === 'epic') {
        c.el.classList.add('pop');
        this.burst(c.x, c.y, 36, col, 85, 40, 1);
        this.waves.push({ t: 0, c: col, x: c.x, y: c.y, big: 0.35 });
        sfx.play('chime', 0.9, 0.9); this.shake = Math.max(this.shake, 2);
      } else {
        this.burst(c.x, c.y, 12, col, 45, 40, 1);
        sfx.play('coin', 0.5, 1 + Math.random() * 0.2);
      }
    }, 200);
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
    const legend = r.rarity === 'legendary';
    // a legendary arrives as a silhouette rimmed in its own colour, then ignites
    const own = hex3(it.color);
    const sil = legend ? 0.95 : 0;
    this.rays = { c: legend ? own : col, a: 0 };
    this.flash = legend ? 0.35 : 0.8; this.flashC = [255, 255, 255];
    this.waves.push({ t: 0, c: col, x: this.cx, y: this.cy, big: 1.2 });
    this.burst(this.cx, this.cy, legend ? 40 : 50, col, 120, 30, 1);
    sfx.play(legend ? 'legendary' : 'augment', 0.9);
    const name = h('b', { class: 'gx-sc-name' });
    const art = it.kind === 'hero'
      ? heroAnim(it.id, Math.min(260, Math.floor(U.w)), 200, { scale: 3, dir: 1, seq: ['victory', 'idle', 'attack', 'idle'], fitH: true }).el
      : cosArt(it, 150, 120, { bg: false });
    const sc = h('div', { class: `gx-sc r-${r.rarity}`, style: `--rc:${RARITY[r.rarity].color};--rg:${RARITY[r.rarity].glow}`, onclick: () => {
      sfx.play('click', 0.6, 1.1);
      sc.classList.add('out'); this.rays = null;
      setTimeout(() => { sc.remove(); done(); }, 260);
    } },
      h('div', { class: 'gx-sc-art' + (sil ? ' sil' : '') }, art),
      h('div', { class: 'gx-sc-t' },
        h('div', { class: 'gx-sc-top' }, rarityTag(r.rarity), r.featured ? h('span', { class: 'mt-rt r-legendary' }, 'FEATURED') : null),
        name,
        h('div', { class: 'gx-sc-sub mini' }, it.kind === 'hero' ? `${HEROES[it.hero].name.toUpperCase()} · ${HEROES[it.hero].title.toUpperCase()}` : 'LEGENDARY CUTSCENE SKIN'),
        h('div', { class: 'gx-sc-line dim' }, it.line),
        r.dupe ? h('div', { class: 'gx-sc-dupe' }, 'Duplicate: ', icon('prism', { color: '#8ff6ff' }), h('b', null, `+${r.dust} Stardust`)) : h('div', { class: 'gx-stamp' }, 'NEW!'),
        h('button', { class: 'btn pv-btn gx-sc-watch', onclick: (e: Event) => { e.stopPropagation(); sfx.play('click'); previewBattle(it); } }, icon('play'), h('span', { class: 'mini' }, it.kind === 'aug' ? 'WATCH THE CUTSCENE' : 'WATCH IN BATTLE')),
        h('div', { class: 'gx-sc-tap mini' }, 'TAP TO CONTINUE')));
    this.ui.appendChild(sc);
    this.cardLayer.classList.add('gx-hide');
    requestAnimationFrame(() => sc.classList.add('in'));
    // type the name letter by letter (after the silhouette ignites)
    const full = it.name;
    let i = 0;
    let typer = 0 as unknown as ReturnType<typeof setInterval>;
    const typeName = () => { typer = setInterval(() => {
      i++;
      name.textContent = full.slice(0, i);
      if (i % 2) sfx.play('click', 0.25, 1.6 + Math.random() * 0.3);
      if (i >= full.length) clearInterval(typer);
    }, 55); };
    if (!sil) { typeName(); return; }
    sc.classList.add('hush');
    setTimeout(() => {
      if (!sc.isConnected) return;
      sc.querySelector('.gx-sc-art')!.classList.remove('sil');
      sc.classList.remove('hush');
      sc.classList.add('ignite');
      this.flash = 1; this.flashC = [255, 250, 230];
      this.punch = 0.04; this.shake = 4;
      this.waves.push({ t: 0, c: own, x: this.cx, y: this.cy, big: 1.8 });
      this.waves.push({ t: -0.12, c: col, x: this.cx, y: this.cy, big: 1.4 });
      this.burst(this.cx, this.cy, 110, own, 160, 30, 1.2);
      this.burst(this.cx, this.cy, 60, col, 90, 20, 1);
      sfx.play('victory', 0.55);
      buzz(40);
      typeName();
    }, 1100);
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
    const sx = this.shake ? Math.round((Math.random() - 0.5) * this.shake) : 0, sy = this.shake ? Math.round((Math.random() - 0.5) * this.shake) : 0;
    g.setTransform(1, 0, 0, 1, sx, sy);
    this.scene.draw(g, t);
    // dim the chamber once cards are out so they read clearly
    if (this.burstAt >= 0) {
      g.fillStyle = `rgba(5,4,12,${Math.min(0.5, (t - this.burstAt) * 0.8)})`;
      g.fillRect(-10, -10, W + 20, H + 20);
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
}

// ------------------------------------------------------------------ styles
let styled = false;
function installGachaStyle() {
  if (styled) return;
  styled = true;
  const el = document.createElement('style');
  el.textContent = `
.gb-banner{position:relative;height:${P(228)};margin-top:${P(4)};overflow:hidden;background:radial-gradient(ellipse 70% 55% at 50% 70%,color-mix(in srgb,var(--bc2) 40%,#1a1236),#0e0a22 75%);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} color-mix(in srgb,var(--bc) 70%,#000),inset 0 0 0 ${P(3)} var(--ink)}
.gb-fx{position:absolute;inset:0;width:100%;height:100%}
.gb-hero{position:absolute;left:50%;bottom:${P(66)};transform:translateX(-50%)}
.gb-side{position:absolute;bottom:${P(84)};display:flex;flex-direction:column;align-items:center;gap:${P(1)};opacity:.92}
.gb-side canvas{box-shadow:0 0 0 ${P(1)} var(--ink),0 0 0 ${P(2)} #ffb43a}
.gb-side.l{left:${P(6)};transform:rotate(-4deg)}
.gb-side.r{right:${P(6)};transform:rotate(4deg)}
.gb-side span{color:#fff0a8;text-shadow:0 ${P(1)} 0 var(--ink)}
.gb-text{position:absolute;left:0;right:0;bottom:0;padding:${P(16)} ${P(6)} ${P(5)};background:linear-gradient(180deg,rgba(7,6,13,0),rgba(7,6,13,.9) 45%);display:flex;flex-direction:column;align-items:center;gap:${P(2)}}
.gb-kick{color:var(--tx2);letter-spacing:${P(1)}}
.gb-title{font-family:'Aether Rune','Aether',monospace;font-size:${P(20)};line-height:${P(20)};color:#fff0b0;text-shadow:0 ${P(1)} 0 var(--ink),0 0 ${P(8)} rgba(255,180,58,.7)}
.gb-feat{display:flex;align-items:center;gap:${P(3)}}
.gb-rates{pointer-events:auto;display:flex;justify-content:center;align-items:center;gap:${P(6)};width:100%;margin-top:${P(5)}}
.gb-pity{display:flex;flex-direction:column;gap:${P(4)};padding:${P(5)} ${P(6)};background:#120e22;box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #2a2250}
.gb-prow{display:grid;grid-template-columns:${P(46)} 1fr ${P(16)};align-items:center;gap:${P(4)}}
.gb-prow>b{text-align:right;color:#fff}
.gb-pnote{text-align:center}
.gb-bar u{position:absolute;top:${P(-2)};bottom:${P(-2)};width:${P(1)};background:#fff0a8;box-shadow:0 0 ${P(3)} #ffb43a}
.gb-bar.hot i{animation:gbhot .8s ease-in-out infinite alternate}
@keyframes gbhot{to{filter:brightness(1.5)}}
.gb-pips{display:flex;gap:${P(2)}}
.gb-pips i{flex:1;height:${P(6)};background:#0d0a18;box-shadow:inset 0 0 0 ${P(1)} #3b3170}
.gb-pips i.on{background:linear-gradient(180deg,#e0a8ff,#a04aff);box-shadow:inset 0 0 0 ${P(1)} var(--ink)}
.gb-pips i.goal{box-shadow:inset 0 0 0 ${P(1)} #c46bff,0 0 ${P(4)} #c46bff}
.gb-feats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${P(4)}}
.gb-fc{position:relative;display:flex;flex-direction:column;align-items:center;gap:${P(1)};padding-bottom:${P(4)};cursor:pointer}
.gb-fc .art canvas{display:block}
.gb-fc .nm{color:#fff0c0;text-align:center;line-height:${P(7)};padding:${P(1)} ${P(2)} 0}
.gb-fc .sub{text-align:center}
.gb-fc .own{position:absolute;top:${P(3)};right:${P(3)};color:#9affc0}
.gb-play{position:absolute;left:50%;top:${P(44)};transform:translate(-50%,-50%);display:grid;place-items:center;width:${P(18)};height:${P(18)};background:rgba(7,6,13,.65);box-shadow:inset 0 0 0 ${P(1)} #ffe08a;opacity:.85}
.gb-pool{margin-bottom:${P(6)}}
.gb-mq{overflow:hidden;margin:0 ${P(-6)};padding:${P(2)} 0;-webkit-mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent)}
.gb-mq-t{display:flex;gap:${P(3)};width:max-content;animation:gbmq linear infinite}
@keyframes gbmq{to{transform:translateX(-50%)}}
.gb-pt{position:relative;border:0;padding:0;background:none;cursor:pointer;box-shadow:0 0 0 ${P(1)} var(--ink),0 0 0 ${P(2)} var(--hc);margin:${P(2)}}
.gb-pt.r-legendary{--hc:#ffb43a}.gb-pt.r-epic{--hc:#c46bff}
.gb-pt:not(.own) canvas{filter:saturate(.75) brightness(.85)}
.gb-tick{position:absolute;right:${P(1)};bottom:${P(1)};display:grid;place-items:center;width:${P(9)};height:${P(9)};font-style:normal;font-size:${P(8)};color:#fff;background:#2a8a4a;box-shadow:0 0 0 ${P(1)} var(--ink)}
.gb-hero{border:0;padding:0;background:none;cursor:pointer;pointer-events:auto}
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
.gx-cv{transform-origin:50% 55%}
.gx-card{position:relative;width:calc(var(--px)*var(--cw));height:calc(var(--px)*var(--ch));pointer-events:auto;perspective:${P(260)}}
.gx-card.wait{visibility:hidden}
.gx-card.go{animation:gx-deal .75s var(--d) cubic-bezier(.12,.85,.3,1.08) both}
.gx-cards.one .gx-card{width:${P(116)};height:${P(162)};perspective:${P(500)}}
@keyframes gx-deal{0%{transform:translate(var(--fx),var(--fy)) scale(.08) rotate(var(--rot));opacity:0;filter:brightness(4)}12%{opacity:1}70%{filter:brightness(1.4)}100%{transform:none;filter:none}}
.gx-flip{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .42s cubic-bezier(.3,1.35,.5,1)}
.gx-card.flip .gx-flip{transform:rotateY(180deg)}
.gx-back,.gx-front{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden}
.gx-front{transform:rotateY(180deg)}
.gx-back{background-size:100% 100%;image-rendering:pixelated;box-shadow:0 0 ${P(6)} color-mix(in srgb,var(--rc) 55%,transparent);animation:gx-float 2.4s ease-in-out infinite}
.gx-card:nth-child(2n) .gx-back{animation-delay:-1.2s}
.gx-card:nth-child(3n) .gx-back{animation-delay:-.6s}
@keyframes gx-float{50%{box-shadow:0 0 ${P(11)} color-mix(in srgb,var(--rc) 85%,transparent);filter:brightness(1.12)}}
.gx-back::after,.gx-front::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(115deg,transparent 38%,rgba(255,255,255,.5) 48%,rgba(255,255,255,.15) 52%,transparent 60%);background-size:320% 100%;background-position:110% 0;mix-blend-mode:screen}
.gx-back::after{animation:gx-shine 3.2s var(--d) ease-in-out infinite}
@keyframes gx-shine{0%,55%{background-position:110% 0}100%{background-position:-10% 0}}
.gx-card.charge{animation:gx-charge .12s steps(2) infinite}
.gx-card.charge .gx-back{filter:brightness(1.5);box-shadow:0 0 ${P(16)} var(--rc),0 0 ${P(4)} #fff}
.gx-card.ch-l.charge .gx-back{filter:brightness(1.9) saturate(1.3)}
@keyframes gx-charge{0%{transform:translate(${P(-1)},0) scale(1.06)}50%{transform:translate(${P(1)},${P(-1)}) scale(1.08)}}
.gx-card.pop{animation:gx-pop .55s cubic-bezier(.2,1.8,.4,1)}
@keyframes gx-pop{0%{transform:scale(1.25)}100%{transform:none}}
.gx-front{display:flex;flex-direction:column;background:linear-gradient(180deg,#1c1640,#100c24);padding:${P(3)}}
.gx-front::before{content:'';position:absolute;inset:0;background-image:var(--frame);background-size:100% 100%;image-rendering:pixelated;pointer-events:none;z-index:2}
.gx-front{box-shadow:0 0 ${P(8)} color-mix(in srgb,var(--rc) 60%,transparent)}
.gx-card.face .gx-front::after{animation:gx-shine1 .9s .15s ease-out both}
@keyframes gx-shine1{0%{background-position:110% 0}100%{background-position:-10% 0}}
.gx-card.r-legendary.face .gx-front::after{background-image:linear-gradient(115deg,transparent 34%,rgba(255,240,160,.55) 44%,rgba(160,255,240,.4) 50%,rgba(255,160,240,.45) 56%,transparent 66%);animation:gx-shine 2.4s .15s ease-in-out infinite}
.gx-front .art canvas{display:block}
.gx-front .nm{font-weight:700;text-align:center;white-space:nowrap;overflow:hidden;padding-top:${P(2)};position:relative;z-index:3}
.gx-front .nm.mini{font-weight:400;color:var(--rg);white-space:normal;line-height:1.15}
.gx-front .sub{text-align:center;color:var(--tx3);padding-top:${P(1)}}
.gx-card.r-legendary.face .gx-front{animation:gx-leg 1.6s ease-in-out infinite}
@keyframes gx-leg{50%{box-shadow:0 0 ${P(16)} #ffb43a,0 0 ${P(4)} #fff0a8}}
.gx-new{z-index:3;position:absolute;top:${P(1)};right:${P(1)};background:#ff4f6a;color:#fff;padding:${P(1)} ${P(2)};box-shadow:inset 0 0 0 ${P(1)} var(--ink)}
.gx-dupe{z-index:3;position:absolute;top:${P(1)};left:${P(1)};display:flex;align-items:center;gap:${P(1)};background:rgba(7,6,13,.85);color:#8ff6ff;padding:0 ${P(1)}}
.gx-sc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(6)};opacity:0;transition:opacity .25s;background:radial-gradient(ellipse 60% 40% at 50% 44%,transparent,rgba(5,4,10,.55))}
.gx-sc.in{opacity:1}
.gx-sc.out{opacity:0}
.gx-sc-art{position:relative;transform:scale(.6);transition:transform .5s cubic-bezier(.2,1.6,.4,1)}
.gx-sc.in .gx-sc-art{transform:none}
.gx-sc-art canvas{display:block;transition:filter .18s}
.gx-sc-art.sil canvas{filter:brightness(0) drop-shadow(0 0 calc(var(--px)*2) #fff) drop-shadow(0 0 calc(var(--px)*6) var(--rg))}
.gx-sc-art.sil{animation:gxsil 1.1s ease-in forwards}
@keyframes gxsil{0%{transform:scale(.7)}80%{transform:scale(.96)}92%{transform:scale(.9)}100%{transform:scale(1)}}
.gx-sc.hush .gx-sc-t,.gx-sc.hush .gx-sc-t *{opacity:0!important;visibility:hidden;animation-play-state:paused}
.gx-sc-t{transition:opacity .3s}
.gx-sc.ignite .gx-sc-art{animation:gxign .6s cubic-bezier(.2,1.8,.4,1)}
@keyframes gxign{0%{transform:scale(1.25);filter:brightness(3)}100%{transform:none;filter:none}}
.gx-sc-watch{pointer-events:auto;margin-top:${P(2)}}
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
