/**
 * The Store: daily gift, featured skins, Starshard packs (test purchases, no
 * real money), Summon Tickets for Gold, and the Stardust exchange.
 */
import { h } from './core';
import { icon } from './icons';
import { sfx } from '../audio/sfx';
import { profile, saveProfile, spend, owns, grant, dailyReady, claimDaily, claimWelcome, DAILY, WELCOME, today, type Currency } from '../meta/profile';
import { HERO_SKINS, AUG_SKINS, RARITY, type Cosmetic } from '../data/skins';
import { featured } from '../meta/gacha';
import { cosArt, cachedArt, price, rarityTag, cosName, burstText, dialog, fmt, curIcon, previewBtn, type Hub, type HubTabImpl } from './meta';

export const SKIN_PRICE = { shards: { epic: 980, legendary: 1980 }, dust: { epic: 300, legendary: 900 } } as const;

const PACKS = [
  { n: 300, bonus: 0, eur: '0.99', tag: '' },
  { n: 980, bonus: 80, eur: '4.99', tag: '' },
  { n: 1980, bonus: 260, eur: '9.99', tag: 'POPULAR' },
  { n: 3280, bonus: 600, eur: '19.99', tag: '' },
  { n: 6480, bonus: 1600, eur: '49.99', tag: 'BEST VALUE' },
  { n: 12960, bonus: 4000, eur: '99.99', tag: '' },
];

/** today's skin offers: the 3 featured legendaries + 3 epics (a full 2x3 grid) */
function offers(): Cosmetic[] {
  const day = today();
  let s = 0;
  for (const c of day) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  const epics = HERO_SKINS.filter((x) => x.rarity === 'epic');
  const pool = [...epics], pick: Cosmetic[] = [];
  for (let i = 0; i < 3 && pool.length; i++) { s = (s * 1103515245 + 12345) >>> 0; pick.push(pool.splice(s % pool.length, 1)[0]); }
  return [...featured(day), ...pick];
}

function buySkin(c: Cosmetic, cur: Currency, n: number, hub: Hub, from: HTMLElement) {
  if (owns(c.id)) return;
  dialog(hub.el, (close) => [
    cosArt(c, 120, 92),
    rarityTag(c.rarity),
    h('b', null, cosName(c)),
    h('span', { class: 'dim' }, c.line),
    previewBtn(c),
    h('div', { class: 'row' },
      h('button', { class: 'btn wide', onclick: () => { sfx.play('click', 0.6, 0.8); close(); } }, 'Cancel'),
      h('button', { class: 'btn gold wide' + (profile[cur] < n ? ' off' : ''), onclick: () => {
        if (!spend(cur, n)) { sfx.play('click', 1, 0.6); burstText(from, 'Not enough ' + (cur === 'dust' ? 'Stardust' : cur === 'shards' ? 'Starshards' : 'Gold'), '#ff4f6a'); close(); return; }
        grant(c.id); saveProfile();
        sfx.play('augment'); sfx.play('coin', 0.7);
        burstText(from, 'UNLOCKED', RARITY[c.rarity].glow);
        close(); hub.go('store');
      } }, price(cur, n))),
  ]);
}

function skinCard(c: Cosmetic, cur: Currency, n: number, hub: Hub) {
  const own = owns(c.id);
  const el: HTMLElement = h('button', { class: `mt-card r-${c.rarity}`, onclick: () => { sfx.play('click'); buySkin(c, cur, n, hub, el); } },
    h('div', { class: 'art' }, cosArt(c, 128, 92)),
    h('div', { class: 'badge' }, rarityTag(c.rarity)),
    own ? h('div', { class: 'own mini' }, 'OWNED') : null,
    h('div', { class: 'nm' }, c.name),
    h('div', { class: 'sub mini' }, c.kind === 'hero' ? cosName(c).split(' · ')[0].toUpperCase() : 'LEGENDARY CUTSCENE'),
    h('div', { class: 'ft' }, own ? h('span', { class: 'dim mini' }, 'IN COLLECTION') : price(cur, n)));
  return el;
}

function packCard(pk: (typeof PACKS)[number], hub: Hub) {
  const el: HTMLElement = h('button', { class: 'mt-card r-' + (pk.n >= 6480 ? 'legendary' : pk.n >= 1980 ? 'epic' : 'rare'), onclick: () => {
    sfx.play('click');
    dialog(hub.el, (close) => [
      h('b', { class: 't2b' }, 'Test purchase'),
      h('div', { style: 'display:flex;align-items:center;gap:calc(var(--px)*3)' }, curIcon('shards', 2), h('b', { class: 't2b' }, fmt(pk.n + pk.bonus))),
      h('span', { class: 'mt-test mini' }, 'NO REAL MONEY · DEVELOPMENT BUILD'),
      h('span', { class: 'dim' }, `This is a test store: tapping Buy grants the Starshards for free. Real payments are not connected.`),
      h('div', { class: 'row' },
        h('button', { class: 'btn wide', onclick: () => { sfx.play('click', 0.6, 0.8); close(); } }, 'Cancel'),
        h('button', { class: 'btn gold wide', onclick: () => {
          close();
          profile.shards += pk.n + pk.bonus; saveProfile();
          sfx.play('levelup'); sfx.play('coin', 0.8, 1.2);
          burstText(el, '+' + fmt(pk.n + pk.bonus), '#d8b8ff');
        } }, h('b', null, 'Buy · €' + pk.eur))),
    ]);
  } },
    h('div', { class: 'art' }, packArt(pk.n)),
    pk.tag ? h('div', { class: 'badge' }, h('span', { class: 'mt-rt r-legendary' }, pk.tag)) : null,
    h('div', { class: 'nm' }, h('span', { class: 'mt-price' }, curIcon('shards'), h('b', null, fmt(pk.n)))),
    h('div', { class: 'sub mini' }, pk.bonus ? `+${fmt(pk.bonus)} BONUS` : ' '),
    h('div', { class: 'ft' }, h('b', { class: 'hot' }, '€' + pk.eur), h('span', { class: 'mt-test mini' }, 'TEST')));
  return el;
}

/** a heap of starshards: more crystals for bigger packs */
function packArt(n: number) {
  return cachedArt('pack|' + n, () => ({ cv: packArtPaint(n), wait: null }));
}
function packArtPaint(n: number) {
  const W = 128, H = 70;
  const cv = document.createElement('canvas');
  const k = Math.max(1, Math.round(window.devicePixelRatio || 1));
  cv.width = W * k; cv.height = H * k; cv.style.width = `calc(var(--px)*${W})`; cv.style.height = `calc(var(--px)*${H})`; cv.className = 'pxc';
  const g = cv.getContext('2d')!;
  const count = n >= 12960 ? 14 : n >= 6480 ? 11 : n >= 3280 ? 8 : n >= 1980 ? 6 : n >= 980 ? 4 : 2;
  // dark glow
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const dx = (x - W / 2) / (W * 0.5), dy = (y - H * 0.7) / (H * 0.7);
    const t = Math.max(0, 1 - Math.hypot(dx, dy));
    const q = Math.floor(t * 4 + ((x + y) & 1) * 0.5) / 4;
    g.fillStyle = `rgb(${18 + q * 60},${14 + q * 30},${34 + q * 90})`;
    g.fillRect(x * k, y * k, k, k);
  }
  // crystals: tall diamonds with a light side, dark side and a glint
  let seed = n;
  const r = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const list = Array.from({ length: count }, (_, i) => ({ x: W / 2 + (r() - 0.5) * Math.min(100, 20 + count * 7), s: 5 + r() * 5 + (i === 0 ? 4 : 0), y: H - 10 - r() * 8 })).sort((a, b) => a.y - b.y);
  for (const c of list) {
    const hh = Math.round(c.s * 2.2), w = Math.round(c.s);
    for (let y = 0; y < hh; y++) {
      const half = Math.round(w * (y < hh * 0.35 ? y / (hh * 0.35) : (hh - y) / (hh * 0.65)));
      for (let x = -half; x <= half; x++) {
        const edge = Math.abs(x) === half;
        g.fillStyle = edge ? '#1e0a3a' : x < 0 ? (y < hh * 0.35 ? '#f0e0ff' : '#c49aff') : (y < hh * 0.35 ? '#a06ae8' : '#6a32c0');
        g.fillRect(Math.round(c.x + x) * k, Math.round(c.y - hh + y) * k, k, k);
      }
    }
    g.fillStyle = '#ffffff';
    g.fillRect(Math.round(c.x - w * 0.4) * k, Math.round(c.y - hh * 0.75) * k, k, k * 2);
  }
  return cv;
}

export const storeTab: HubTabImpl = {
  title: 'Store', ic: 'coin',
  render(body, hub) {
    // gifts
    const gifts: HTMLElement[] = [];
    if (!profile.welcome) {
      const b: HTMLElement = h('button', { class: 'btn summon big wide', onclick: () => {
        if (claimWelcome()) { sfx.play('levelup'); burstText(b, `+${fmt(WELCOME.shards)}`, '#d8b8ff'); setTimeout(() => hub.go('store'), 500); }
      } }, icon('star', { color: '#ffffff' }), h('b', null, 'Claim welcome gift'));
      gifts.push(h('div', { class: 'mt-panel', style: 'display:flex;flex-direction:column;gap:calc(var(--px)*4);padding:calc(var(--px)*2);margin-top:calc(var(--px)*4)' },
        h('div', { style: 'display:flex;align-items:center;gap:calc(var(--px)*4)' }, curIcon('shards', 2), h('div', null, h('b', null, 'Welcome, Commander'), h('div', { class: 'dim' }, `${fmt(WELCOME.shards)} Starshards (20 summons) and ${fmt(WELCOME.gold)} Gold to start your collection.`))), b));
    }
    const ready = dailyReady();
    const db: HTMLElement = h('button', { class: 'btn ' + (ready ? 'gold' : 'off') + ' wide', onclick: () => {
      if (claimDaily()) { sfx.play('coin'); sfx.play('chime', 0.6); burstText(db, `+${DAILY.shards}`, '#d8b8ff'); setTimeout(() => { hub.go('store'); hub.renderNav(); }, 500); }
    } }, ready ? h('b', null, 'Claim') : h('span', { class: 'mini' }, 'COME BACK TOMORROW'));
    gifts.push(h('div', { class: 'mt-panel', style: 'display:flex;align-items:center;gap:calc(var(--px)*4);padding:calc(var(--px)*2);margin-top:calc(var(--px)*4)' },
      icon('trophy', { scale: 2 }),
      h('div', { style: 'flex:1' }, h('b', null, 'Daily gift'), h('div', { class: 'dim', style: 'display:flex;gap:calc(var(--px)*4)' }, price('shards', DAILY.shards), price('gold', DAILY.gold))),
      h('div', { style: 'width:calc(var(--px)*74);display:flex' }, db)));
    body.append(...gifts);

    body.append(h('div', { class: 'mt-sec mini' }, h('b', null, 'FEATURED TODAY')));
    body.append(h('div', { class: 'mt-grid' }, offers().map((c) => skinCard(c, 'shards', SKIN_PRICE.shards[c.rarity as 'epic' | 'legendary'], hub))));

    const ps = h('div', { class: 'mt-sec mini' }, h('b', null, 'STARSHARDS'), h('span', { class: 'mt-test' }, 'TEST STORE'));
    body.append(ps, h('div', { class: 'mt-grid3' }, PACKS.map((pk) => packCard(pk, hub))));
    if (hub.anchor === 'shards') requestAnimationFrame(() => ps.scrollIntoView({ block: 'start' }));

    body.append(h('div', { class: 'mt-sec mini' }, h('b', null, 'SUMMON TICKETS'), h('span', null, `YOU HAVE ${profile.tickets}`)));
    const tix = [[1, 2500], [10, 22000]] as const;
    body.append(h('div', { class: 'mt-grid' }, tix.map(([n, cost]) => {
      const el: HTMLElement = h('button', { class: 'mt-card r-' + (n === 10 ? 'epic' : 'rare'), onclick: () => {
        if (!spend('gold', cost)) { sfx.play('click', 1, 0.6); burstText(el, 'Not enough Gold', '#ff4f6a'); return; }
        profile.tickets += n; saveProfile(); sfx.play('buy'); burstText(el, `+${n} TICKET${n > 1 ? 'S' : ''}`, '#ffd45a'); setTimeout(() => hub.go('store'), 400);
      } },
        h('div', { class: 'art', style: 'display:grid;place-items:center;height:calc(var(--px)*44)' }, h('div', { style: 'display:flex;align-items:center;gap:calc(var(--px)*2)' }, curIcon('ticket', 3), h('b', { class: 't2b' }, '×' + n))),
        h('div', { class: 'nm' }, n === 1 ? 'Summon Ticket' : 'Ticket Bundle'),
        h('div', { class: 'sub mini' }, n === 1 ? 'ONE SUMMON' : 'TEN SUMMONS · SAVE 12%'),
        h('div', { class: 'ft' }, price('gold', cost)));
      return el;
    })));

    body.append(h('div', { class: 'mt-sec mini' }, h('b', null, 'STARDUST EXCHANGE'), h('span', null, 'FROM DUPLICATES')));
    const all: Cosmetic[] = [...HERO_SKINS.filter((c) => c.rarity === 'legendary'), ...AUG_SKINS, ...HERO_SKINS.filter((c) => c.rarity === 'epic')];
    const unowned = all.filter((c) => !owns(c.id));
    body.append(unowned.length ? h('div', { class: 'mt-grid' }, unowned.map((c) => skinCard(c, 'dust', SKIN_PRICE.dust[c.rarity as 'epic' | 'legendary'], hub)))
      : h('div', { class: 'dim', style: 'text-align:center' }, 'You own every cosmetic. Impressive.'));
  },
};
