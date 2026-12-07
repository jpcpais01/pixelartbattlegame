/**
 * The home screen, built like a modern mobile lobby over the live arena:
 *
 *   title    logo + "tap to start" on first boot (also unlocks audio)
 *   top      commander plate (portrait, name, level, xp) + wallet
 *   rails    daily chest and today's featured summon (left), settings and
 *            credits (right), floating over the arena's edges
 *   bottom   mode card + big Play button, then the shared tab bar
 *
 * The mode card opens a full-screen battle select (Skirmish / Warfront,
 * Classic / Draft). `.menu-top` and `.menu-bottom` mark the bands the app
 * keeps clear of the arena.
 */
import { h, clear, p, U, fit, refit } from './core';
import { icon } from './icons';
import { faceCanvas, heroScale, frameCss, INK, lighten, darken, hex2rgb, rgb2hex, type FrameSpec } from './art';
import { F } from './style';
import { sfx } from '../audio/sfx';
import type { Mode, Variant } from '../game/game';
import { HEROES, HERO_IDS, type HeroId } from '../data/heroes';
import { sheet, hasSheet } from '../render/sprites';
import { installDraftStyle } from './draft';
import { openHub } from './hub';
import { installMetaStyle, walletBar, cosArt, rarityFrame, heroAnim, starfield } from './meta';
import { profile, saveProfile, levelOf, dailyReady, claimDaily, claimWelcome, DAILY, WELCOME, onProfile } from '../meta/profile';
import { featured } from '../meta/gacha';
import { RARITY } from '../data/skins';
import { preloadEquipped } from '../view/fx/skinned';
import { navBar, navHooks, type NavId } from './nav';
import { howToPlay, settingsPanel, credits, type MenuHost } from './menu';

const P = p;
const MODE_KEY = 'aetherfall.mode.v1';
let booted = false;

function loadPick(): { mode: Mode; variant: Variant } {
  try {
    const v = JSON.parse(localStorage.getItem(MODE_KEY) ?? '{}');
    return { mode: v.mode === '10v10' ? '10v10' : '5v5', variant: v.variant === 'draft' ? 'draft' : 'classic' };
  } catch { return { mode: '5v5', variant: 'classic' }; }
}
function savePick(o: { mode: Mode; variant: Variant }) {
  try { localStorage.setItem(MODE_KEY, JSON.stringify(o)); } catch { /* private mode */ }
}

const MODES: Record<Mode, { name: string; vs: string; ic: string; blurb: string; facts: [string, string][]; sky: [string, string]; heroes: HeroId[] }> = {
  '5v5': {
    name: 'Skirmish', vs: '5 V 5', ic: 'swords', blurb: 'Lean warbands, sharp and quick fights.',
    facts: [['unit', 'UP TO 5 HEROES'], ['crown', '8 COMMANDERS'], ['timer', 'QUICK RUNS']],
    sky: ['#ffb35c', '#7a2e5a'], heroes: ['grimmet', 'elowen', 'halvard', 'sayo', 'rook'],
  },
  '10v10': {
    name: 'Warfront', vs: '10 V 10', ic: 'crown', blurb: 'Full armies clash across the plaza.',
    facts: [['unit', 'UP TO 10 HEROES'], ['crown', '8 COMMANDERS'], ['fight', 'EPIC BATTLES']],
    sky: ['#ff6a8a', '#2a1e6a'], heroes: ['tomo', 'vesper', 'grimmet', 'sable', 'lumi', 'hilde', 'sayo', 'halvard', 'elowen', 'rook'],
  },
};
const VARIANTS: Record<Variant, { name: string; desc: string; tag?: string }> = {
  classic: { name: 'Classic', desc: 'Shop, reroll and fuse heroes every round.' },
  draft: { name: 'Draft', desc: 'Five picks before the match. Ascend heroes through augments.', tag: 'NEW' },
};

// ------------------------------------------------------------------ the screen
export function mainMenu(parent: HTMLElement, host: MenuHost) {
  installDraftStyle();
  installMetaStyle();
  installHomeStyle();
  preloadEquipped();
  const el = h('div', { class: 'menu home' });
  parent.appendChild(el);
  if (!booted && !new URLSearchParams(location.search).has('lobby')) titleScreen(el, () => lobby(el, parent, host, true));
  else lobby(el, parent, host, false);
  requestAnimationFrame(() => el.classList.add('in'));
  return el;
}

function titleScreen(el: HTMLElement, go: () => void) {
  el.classList.add('titling');
  let done = false;
  const start = () => {
    if (done) return;
    done = true;
    booted = true;
    sfx.unlock();
    sfx.play('fight', 0.45, 1.25);
    el.classList.add('leaving');
    setTimeout(() => { top.remove(); bot.remove(); hit.remove(); el.classList.remove('titling', 'leaving'); go(); }, 380);
  };
  const top = h('div', { class: 'ttl-top menu-top' },
    h('div', { class: 'ttl-logo' }, h('img', { class: 'logo', src: '/ui/logo.png', alt: 'Aetherfall Tactics' }), h('i', { class: 'ttl-sweep' })),
    h('div', { class: 'tagline mini' }, 'DRAFT · FUSE · ASCEND'));
  const bot = h('div', { class: 'ttl-bot menu-bottom' },
    h('div', { class: 'ttl-tap' }, h('i', { class: 'ttl-dia' }), h('b', null, 'TAP TO START'), h('i', { class: 'ttl-dia' })),
    h('div', { class: 'ver mini dim' }, 'V0.2 · AN ORIGINAL GAME'));
  const hit = h('button', { class: 'ttl-hit', 'aria-label': 'Start', onclick: start });
  el.append(top, bot, hit);
  const key = (e: KeyboardEvent) => { if (!el.isConnected) { removeEventListener('keydown', key); return; } if (e.key === 'Enter' || e.key === ' ') { removeEventListener('keydown', key); start(); } };
  addEventListener('keydown', key);
}

function lobby(el: HTMLElement, parent: HTMLElement, host: MenuHost, fromTitle: boolean) {
  let pick = loadPick();
  if (fromTitle) el.classList.add('enter');
  // ---- top: commander plate + wallet
  const plate = commanderPlate(() => profileSheet(host));
  const top = h('div', { class: 'hm-top menu-top' }, plate, walletBar(() => openHub(parent, 'store', () => refreshNav()).go('store', 'shards'), ['gold', 'shards']));

  // ---- rails
  const chest = dailyChest(el);
  const feat = featuredCard(() => openHub(parent, 'summon'));
  const left = h('div', { class: 'hm-rail l' }, chest, feat);
  const right = h('div', { class: 'hm-rail r' },
    railBtn('gear', 'SETUP', () => settingsPanel(host.sheets, host.applySettings)),
    railBtn('scroll', 'INFO', () => credits(host.sheets)));

  // ---- bottom: mode card + play, tab bar
  const modeBox = h('button', { class: 'hm-mode', onclick: () => { sfx.unlock(); sfx.play('click'); modeSelect(parent, pick, (np) => { pick = np; savePick(np); drawMode(); }); } });
  const drawMode = () => {
    const m = MODES[pick.mode];
    clear(modeBox);
    modeBox.append(
      h('span', { class: 'hm-mode-ic' }, icon(m.ic, { scale: 2 })),
      h('span', { class: 'hm-mode-t' },
        h('span', { class: 'hm-mode-k mini' }, 'MODE'),
        fit(h('b', { class: 'hm-mode-n' }, m.name)),
        h('span', { class: 'hm-mode-s mini' }, `${m.vs} · ${VARIANTS[pick.variant].name.toUpperCase()}`)),
      h('i', { class: 'hm-mode-car' }));
    host.variant?.(pick.variant);
  };
  drawMode();
  const play = h('button', { class: 'btn gold hm-play', onclick: () => { sfx.unlock(); sfx.play('fight', 0.6); host.play(pick.mode, pick.variant); } },
    h('span', { class: 'hm-play-in' }, icon('play', { color: '#3a1e08', scale: 2 }), h('b', null, 'PLAY')));
  const go = (id: NavId) => {
    if (id === 'battle') return;
    if (id === 'codex') { howToPlay(host.sheets); return; }
    openHub(parent, id, () => refreshNav());
  };
  let nav = navBar('battle', go);
  const bottom = h('div', { class: 'hm-bottom menu-bottom' }, h('div', { class: 'hm-row' }, modeBox, play), nav);
  const refreshNav = () => { const n = navBar('battle', go); nav.replaceWith(n); nav = n; };
  navHooks.battle = undefined;
  navHooks.codex = () => howToPlay(host.sheets);
  const off = onProfile(() => { if (!el.isConnected) { off(); return; } refreshNav(); });

  el.append(top, left, right, bottom);
}

// ------------------------------------------------------------------ pieces
function railBtn(ic: string, label: string, fn: () => void) {
  return h('button', { class: 'hm-rb', onclick: () => { sfx.unlock(); sfx.play('click'); fn(); } }, icon(ic), h('span', { class: 'mini' }, label));
}

function commanderPlate(onTap: () => void) {
  const av = h('span', { class: 'hm-av' });
  const name = fit(h('b', { class: 'hm-name' }));
  const lv = h('b', { class: 'hm-lv' });
  const fill = h('i');
  const draw = () => {
    clear(av);
    av.appendChild(faceCanvas(profile.avatar in HEROES ? profile.avatar : 'halvard', 22, 22));
    name.textContent = profile.name || 'Commander';
    refit(name);
    const L = levelOf();
    lv.textContent = String(L.lv);
    fill.style.width = `${Math.round((L.into / L.need) * 100)}%`;
  };
  draw();
  const el = h('button', { class: 'hm-plate', 'aria-label': 'Commander profile', onclick: () => { sfx.unlock(); sfx.play('click'); onTap(); } },
    av, h('span', { class: 'hm-plate-t' }, name, h('span', { class: 'hm-xp' }, h('span', { class: 'hm-lv-b' }, h('span', { class: 'mini' }, 'LV'), lv), h('span', { class: 'hm-bar' }, fill))));
  const off = onProfile(() => { if (!el.isConnected) { off(); return; } draw(); });
  return el;
}

/** time until the next daily gift (UTC midnight), "HH:MM" */
function untilReset() {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
  const m = Math.max(0, Math.floor((next - now.getTime()) / 60000));
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

function dailyChest(screen: HTMLElement) {
  const lab = h('span', { class: 'mini' });
  const el = h('button', { class: 'hm-chest', 'aria-label': 'Daily gift' }, h('span', { class: 'hm-chest-ic' }, icon('chest', { scale: 2 })), lab);
  let busy = false;
  const draw = () => {
    const ready = !profile.welcome || dailyReady();
    el.classList.toggle('ready', ready);
    lab.textContent = !profile.welcome ? 'GIFT' : ready ? 'DAILY' : untilReset();
  };
  draw();
  const timer = setInterval(() => { if (!el.isConnected) clearInterval(timer); else draw(); }, 20000);
  el.addEventListener('click', () => {
    sfx.unlock();
    if (busy) return;
    const welcome = !profile.welcome;
    if (!welcome && !dailyReady()) { sfx.play('click', 0.7, 0.8); el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); return; }
    busy = true;
    sfx.play('buy', 1, 1.1);
    el.classList.add('open');
    const gold = welcome ? WELCOME.gold : DAILY.gold, shards = welcome ? WELCOME.shards : DAILY.shards;
    toast(screen, welcome ? 'Welcome gift' : 'Daily gift', [['crystal', '#b48aff', shards], ['coin', undefined, gold]]);
    fly(screen, el, 'shards', 'crystal', '#b48aff');
    fly(screen, el, 'gold', 'coin', undefined, 90);
    setTimeout(() => { if (welcome) claimWelcome(); else claimDaily(); sfx.play('coin', 1, 1.2); el.classList.remove('open'); busy = false; draw(); }, 760);
  });
  return el;
}

/** currency icons burst out of `from` and fly to the wallet chip */
function fly(screen: HTMLElement, from: HTMLElement, cur: string, ic: string, color?: string, delay = 0) {
  const a = from.getBoundingClientRect();
  const chip = document.querySelector(`.home .mt-chip[data-c="${cur}"]`) as HTMLElement | null;
  const b = chip?.getBoundingClientRect() ?? { left: innerWidth - 40, top: 10, width: 20, height: 10 };
  const sr = screen.getBoundingClientRect();
  for (let i = 0; i < 7; i++) {
    const d = icon(ic, { color, cls: 'hm-fly' });
    const x0 = a.left + a.width / 2 - sr.left, y0 = a.top + a.height / 2 - sr.top;
    const ang = (i / 7) * Math.PI * 2 + Math.random() * 0.6, r = (18 + Math.random() * 14) * U.px;
    d.style.left = `${x0}px`; d.style.top = `${y0}px`;
    screen.appendChild(d);
    const mid = `translate(${Math.cos(ang) * r}px,${Math.sin(ang) * r}px)`;
    const end = `translate(${b.left + b.width / 2 - sr.left - x0}px,${b.top + b.height / 2 - sr.top - y0}px) scale(.7)`;
    d.animate([{ transform: 'translate(0,0) scale(.4)', opacity: 0 }, { transform: mid + ' scale(1.2)', opacity: 1, offset: 0.35 }, { transform: end, opacity: 1 }],
      { duration: 720, delay: delay + i * 28, easing: 'cubic-bezier(.5,0,.6,1)', fill: 'both' }).onfinish = () => d.remove();
  }
}

function toast(screen: HTMLElement, title: string, items: [string, string | undefined, number][]) {
  const t = h('div', { class: 'hm-toast' },
    h('b', { class: 'hm-toast-h' }, title),
    h('div', { class: 'hm-toast-r' }, items.map(([ic, c, n]) => h('span', null, icon(ic, { color: c }), h('b', { class: 'mono' }, `+${n.toLocaleString('en-US')}`)))));
  screen.appendChild(t);
  setTimeout(() => t.classList.add('out'), 1700);
  setTimeout(() => t.remove(), 2100);
}

function featuredCard(onTap: () => void) {
  const f = featured()[0];
  const el = h('button', { class: 'hm-feat', 'aria-label': 'Featured summon', onclick: () => { sfx.unlock(); sfx.play('click'); onTap(); } },
    h('span', { class: 'hm-feat-art', style: frameCss('hm-feat-' + f.rarity, rarityFrame(f.rarity)) }, cosArt(f, 38, 48, { fill: true })),
    h('span', { class: 'hm-feat-rib mini' }, 'FEATURED'),
    h('span', { class: 'hm-feat-n mini', style: `color:${RARITY[f.rarity].color}` }, f.name.toUpperCase()));
  return el;
}

// ------------------------------------------------------------------ profile sheet
function profileSheet(host: MenuHost) {
  const L = levelOf();
  const input = h('input', { class: 'pf-name', value: profile.name || 'Commander', maxlength: '14', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Commander name' }) as HTMLInputElement;
  input.addEventListener('change', () => { profile.name = input.value.trim().slice(0, 14) || 'Commander'; input.value = profile.name; saveProfile(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
  const big = h('div', { class: 'pf-big' });
  const drawBig = () => { clear(big); big.appendChild(heroAnim(profile.avatar, 64, 64, { scale: 2, seq: ['idle'], fitBox: true, solo: true, bg: [HEROES[profile.avatar].color, HEROES[profile.avatar].color2] }).el); };
  drawBig();
  const grid = h('div', { class: 'pf-grid' });
  const drawGrid = () => {
    clear(grid);
    for (const id of HERO_IDS) grid.appendChild(h('button', { class: 'pf-av' + (id === profile.avatar ? ' on' : ''), 'aria-label': HEROES[id].name, onclick: () => { if (id === profile.avatar) return; profile.avatar = id; saveProfile(); sfx.play('click', 1, 1.15); drawGrid(); drawBig(); } }, faceCanvas(id, 24, 24)));
  };
  drawGrid();
  const stat = (l: string, v: string | number) => h('div', { class: 'pf-stat' }, h('b', { class: 'mono' }, String(v)), h('span', { class: 'mini dim' }, l));
  host.sheets.open([
    h('div', { class: 'pf-head' }, big,
      h('div', { class: 'pf-id' },
        h('span', { class: 'mini dim' }, 'COMMANDER'), input,
        h('div', { class: 'pf-lv' }, h('span', { class: 'hm-lv-b' }, h('span', { class: 'mini' }, 'LV'), h('b', null, String(L.lv))),
          h('span', { class: 'hm-bar wide' }, h('i', { style: `width:${Math.round((L.into / L.need) * 100)}%` })),
          h('span', { class: 'mini dim' }, `${L.into}/${L.need}`)))),
    h('div', { class: 'pf-stats' }, stat('RUNS', profile.runs), stat('1ST PLACES', profile.firsts), stat('BEST', profile.best ? ordinalShort(profile.best) : '-'), stat('SKINS', profile.owned.length)),
    h('div', { class: 'sec-h mini' }, 'PORTRAIT'),
    grid,
  ], { title: 'Commander', cls: 'profile' });
}
const ordinalShort = (n: number) => n + (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH');

// ------------------------------------------------------------------ battle select
function modeSelect(parent: HTMLElement, cur: { mode: Mode; variant: Variant }, done: (p: { mode: Mode; variant: Variant }) => void) {
  let mode = cur.mode, variant = cur.variant;
  const close = (ok: boolean) => {
    if (ok) done({ mode, variant });
    el.classList.remove('in');
    setTimeout(() => el.remove(), 300);
  };
  const tiles = (Object.keys(MODES) as Mode[]).map((m) => {
    const d = MODES[m];
    const t = h('button', { class: 'ms-tile' + (m === mode ? ' on' : ''), 'data-m': m, onclick: () => {
      if (mode === m) return;
      mode = m; sfx.play('click', 1, m === '10v10' ? 0.9 : 1.1);
      tiles.forEach((x) => x.classList.toggle('on', x.dataset.m === m));
    } },
      h('span', { class: 'ms-art' }, modeArt(m)),
      h('span', { class: 'ms-vs' }, d.vs),
      h('span', { class: 'ms-info' },
        h('span', { class: 'ms-name' }, icon(d.ic), h('b', null, d.name)),
        h('span', { class: 'ms-blurb dim' }, d.blurb),
        h('span', { class: 'ms-facts' }, d.facts.map(([ic, l]) => h('span', { class: 'mini' }, icon(ic, { mini: false, color: '#b3a8d6' }), l)))),
      h('i', { class: 'ms-check' }));
    return t;
  });
  const vdesc = h('div', { class: 'ms-vdesc dim' }, VARIANTS[variant].desc);
  const vbtns = (Object.keys(VARIANTS) as Variant[]).map((v) => h('button', { class: 'seg-b ms-v' + (v === variant ? ' on' : ''), 'data-v': v, onclick: () => {
    variant = v; sfx.play('click', 1, v === 'draft' ? 1.2 : 1);
    vbtns.forEach((x) => x.classList.toggle('on', x.dataset.v === v));
    vdesc.textContent = VARIANTS[v].desc;
  } }, h('span', null, VARIANTS[v].name), VARIANTS[v].tag ? h('span', { class: 'ms-tag mini' }, VARIANTS[v].tag) : null));
  const el = h('div', { class: 'mt-screen ms' },
    starfield(),
    h('div', { class: 'mt-head ms-head' },
      h('button', { class: 'btn icon-btn', 'aria-label': 'Back', onclick: () => { sfx.play('click', 0.7, 0.85); close(false); } }, icon('back')),
      fit(h('b', { class: 'mt-title' }, 'Select battle')), h('span')),
    h('div', { class: 'ms-body' },
      h('div', { class: 'ms-tiles' }, tiles),
      h('div', { class: 'ms-rules' }, h('div', { class: 'sec-h mini' }, 'RULESET'), h('div', { class: 'seg' }, vbtns), vdesc)),
    h('div', { class: 'ms-foot' }, h('button', { class: 'btn gold big ms-ok', onclick: () => { sfx.play('click', 1, 1.1); close(true); } }, h('b', { class: 't2b' }, 'Confirm'))));
  parent.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
}

/**
 * Banner art for a mode tile: a smooth dusk sky, the island's rim, and the
 * mode's warband standing in ranks, cut from the heroes' card frames.
 */
function modeArt(m: Mode) {
  const d = MODES[m];
  // landscape sets the two tiles side by side (see the media query), so each gets half the row
  const land = U.w > U.h;
  const w = land ? Math.max(140, Math.min(300, Math.floor((Math.min(U.w, 560) - 12 - 6) / 2) - 2)) : Math.max(160, Math.min(U.w - 24, 300));
  const hh = land ? Math.max(56, Math.min(104, U.h - 220)) : Math.max(60, Math.min(104, Math.floor((U.h - 250) / 2 - 50)));
  const k = U.k;
  const cv = document.createElement('canvas');
  cv.width = w * k; cv.height = hh * k;
  cv.style.width = P(w); cv.style.height = P(hh);
  cv.className = 'pxc';
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const A = hex2rgb(d.sky[0]), B = hex2rgb(d.sky[1]), base = [14, 10, 30];
  const horizon = Math.round(hh * 0.62);
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
    let col: number[];
    if (y < horizon) {
      // sky: deep at the top, warm glow at the horizon behind the warband
      const t = y / horizon;
      const dx = (x - w * 0.5) / (w * 0.5);
      const glow = Math.max(0, 1 - Math.abs(dx) * 0.9) * t;
      col = [0, 1, 2].map((i) => base[i] + (B[i] - base[i]) * 0.55 * t + (A[i] - B[i]) * 0.5 * glow);
    } else {
      // plaza stone falling into shadow
      const t = (y - horizon) / (hh - horizon);
      col = [0, 1, 2].map((i) => [58, 48, 74][i] * (1 - t * 0.7));
      if (y === horizon) col = [0, 1, 2].map((i) => lighten(d.sky[0], 0.3) ? hex2rgb(lighten(d.sky[0], 0.2))[i] * 0.8 : 0);
    }
    g.fillStyle = rgb2hex(col[0], col[1], col[2]);
    g.fillRect(x * k, y * k, k, k);
  }
  // distant spires on the horizon
  g.fillStyle = darken(d.sky[1], 0.45);
  for (let i = 0; i < 9; i++) {
    const sx = Math.round(((i * 37 + 11) % 100) / 100 * w), sh = 6 + ((i * 13) % 9), sw = 3 + (i % 3);
    g.fillRect(sx * k, (horizon - sh) * k, sw * k, sh * k);
    g.fillRect((sx + 1) * k, (horizon - sh - 2) * k, Math.max(1, sw - 2) * k, 2 * k);
  }
  // warband in ranks: back rank first, smaller and dimmer
  const heroes = d.heroes;
  const ranks = heroes.length > 5 ? [heroes.slice(5), heroes.slice(0, 5)] : [heroes];
  ranks.forEach((rank, ri) => {
    const back = ranks.length > 1 && ri === 0;
    const footY = back ? horizon + 8 : hh - 3;
    const span = back ? w * 0.62 : w * 0.8;
    rank.forEach((id, i) => {
      if (!hasSheet(id)) return;
      const sh = sheet(id);
      const fr = sh.meta.card ?? sh.meta.portrait;
      const target = (back ? 0.5 : 0.78) * hh;
      // the size every hero shares; only a hero too tall for the sky steps down
      const room = (footY - (back ? 0 : 6)) * k;
      const sc = heroScale(id, room, Infinity, { fill: (target * k) / room, ref: 75 });
      const dw = Math.round(fr[2] * sc), dh = Math.round(fr[3] * sc);
      // centre hero forward, flanks fan out
      const n = rank.length, mid = (n - 1) / 2;
      const cx = w / 2 + (i - mid) * (span / Math.max(1, n - 1 || 1)) * (n === 1 ? 0 : 1);
      const lift = back ? 0 : Math.abs(i - mid) * 2;
      const x = Math.round(cx * k - dw / 2), y = Math.round((footY - lift) * k - dh);
      // contact shadow
      g.fillStyle = 'rgba(7,6,13,.45)';
      g.fillRect(Math.round(cx * k - dw * 0.28), Math.round((footY - lift) * k - k), Math.round(dw * 0.56), 2 * k);
      g.filter = back ? 'brightness(.55) saturate(.8)' : 'none';
      g.drawImage(sh.img, fr[0], fr[1], fr[2], fr[3], x, y, dw, dh);
      g.filter = 'none';
    });
  });
  return cv;
}

// ------------------------------------------------------------------ style
let installed = false;
function installHomeStyle() {
  if (installed) return;
  installed = true;
  const plate: FrameSpec = { rings: [{ c: 'rgba(7,6,13,.92)' }, { c: '#3b3170', top: '#6a5bb8', bot: '#211b42' }], fill: 'rgba(16,12,32,.88)', chamfer: 2 };
  const avF: FrameSpec = { rings: [{ c: INK }, { c: '#c9a04a', top: '#fff0b0', bot: '#7a5418' }, { c: INK }], fill: '#151127', chamfer: 2 };
  const lvF: FrameSpec = { rings: [{ c: INK }, { c: '#3fa2ff', top: '#9ad8ff', bot: '#1e4f9a' }], fill: '#163a78', chamfer: 1 };
  const rail: FrameSpec = { rings: [{ c: 'rgba(7,6,13,.92)' }, { c: '#40367f', top: '#7d6ec8', bot: '#231c4a' }], fill: 'rgba(24,19,48,.9)', chamfer: 2 };
  const chestF: FrameSpec = { rings: [{ c: INK }, { c: '#c9a04a', top: '#fff0b0', bot: '#7a5418' }, { c: '#3a2a12' }], fill: 'rgba(40,26,20,.92)', chamfer: 3 };
  const mode: FrameSpec = { rings: [{ c: INK }, { c: '#5d4fa0', top: '#9a8ae0', bot: '#2a2252' }, { c: '#100c1e' }], fill: 'rgba(22,17,44,.96)', chamfer: 2 };
  const msOn: FrameSpec = { rings: [{ c: INK }, { c: '#c9a04a', top: '#fff0b0', bot: '#7a5418' }, { c: '#ffd45a', top: '#ffe68f', bot: '#c47a1c' }, { c: INK }], fill: '#151127', chamfer: 3 };
  const msOff: FrameSpec = { rings: [{ c: INK }, { c: '#3b3170', top: '#5d4fa0', bot: '#211b42' }, { c: '#151127' }, { c: INK }], fill: '#151127', chamfer: 3 };
  const toastF: FrameSpec = { rings: [{ c: INK }, { c: '#c9a04a', top: '#fff0b0', bot: '#7a5418' }, { c: '#2a1f12' }], fill: 'rgba(20,15,38,.96)', chamfer: 3 };
  const el = document.createElement('style');
  el.textContent = `
.home{position:absolute;inset:0;opacity:0;transition:opacity .5s;pointer-events:none}
.home.in{opacity:1}
.home::before{content:'';position:absolute;inset:0;z-index:-1;pointer-events:none;background:linear-gradient(180deg,rgba(9,7,20,.88) 0,rgba(9,7,20,.35) ${P(46)},rgba(9,7,20,0) ${P(80)},rgba(9,7,20,0) 58%,rgba(9,7,20,.55) 72%,rgba(9,7,20,.94) 86%)}
.home.titling::before{background:radial-gradient(ellipse 90% 55% at 50% 45%,rgba(9,7,20,0) 0,rgba(9,7,20,.55) 100%),linear-gradient(180deg,rgba(9,7,20,.9) 0,rgba(9,7,20,.2) 30%,rgba(9,7,20,0) 50%,rgba(9,7,20,.5) 80%,rgba(9,7,20,.9) 100%)}

/* title */
.home .ttl-top{position:absolute;left:0;right:0;top:calc(var(--sat) + ${P(40)});display:flex;flex-direction:column;align-items:center;gap:${P(3)};animation:drop .9s cubic-bezier(.2,1.4,.4,1) both}
.ttl-logo{position:relative;overflow:hidden}
.ttl-logo .logo{width:${P(232)};height:${P(76)};filter:drop-shadow(0 ${P(2)} 0 rgba(7,6,13,.5))}
.ttl-sweep{position:absolute;inset:0;background:linear-gradient(100deg,transparent 0 42%,rgba(255,250,220,.55) 46%,transparent 50%);background-size:300% 100%;animation:ttl-sweep 4s steps(30) infinite;mix-blend-mode:soft-light;-webkit-mask:url(/ui/logo.png) center/100% 100%;mask:url(/ui/logo.png) center/100% 100%}
.home .ttl-bot{max-width:none;width:auto;animation:none;position:absolute;left:0;right:0;bottom:calc(var(--sab) + ${P(22)});display:flex;flex-direction:column;align-items:center;gap:${P(26)}}
.ttl-tap{display:flex;align-items:center;gap:${P(6)};color:var(--gold2);text-shadow:0 ${P(1)} 0 var(--ink),0 0 ${P(6)} rgba(255,200,90,.6);letter-spacing:${P(1)};animation:ttl-blink 1.6s steps(8) infinite}
.ttl-dia{width:${P(5)};height:${P(5)};background:var(--gold);transform:rotate(45deg);box-shadow:0 0 0 ${P(1)} var(--ink)}
.ttl-hit{position:absolute;inset:0;pointer-events:auto;z-index:5}
.home.leaving .ttl-top{animation:ttl-up .38s ease-in both}
.home.leaving .ttl-bot{opacity:0;transition:opacity .25s}
@keyframes ttl-sweep{0%{background-position:110% 0}60%,100%{background-position:-10% 0}}
@keyframes ttl-blink{0%,100%{opacity:1}50%{opacity:.35}}
@keyframes ttl-up{to{transform:translateY(${P(-60)});opacity:0}}

/* top bar */
.home .hm-top{flex-direction:row;animation:none;max-width:none;position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;justify-content:space-between;gap:${P(4)};padding:calc(var(--sat) + ${P(3)}) calc(var(--sar) + ${P(3)}) 0 calc(var(--sal) + ${P(3)});pointer-events:none}
.hm-top .mt-wallet{flex-wrap:nowrap;pointer-events:auto;flex-direction:column;align-items:flex-end;gap:${P(2)}}
.hm-plate{${frameCss('hm-plate', plate)}pointer-events:auto;display:flex;align-items:center;gap:${P(3)};padding:0 ${P(4)} 0 0;height:${P(26)};min-width:0;flex:0 1 auto}
.hm-av{${frameCss('hm-av', avF)}display:block;margin:${P(-3)} 0 ${P(-3)} ${P(-3)};flex:none}
.hm-av .pxc{display:block}
.hm-plate-t{display:flex;flex-direction:column;gap:${P(3)};min-width:0;text-align:left}
.hm-name{white-space:nowrap;overflow:hidden;text-overflow:clip;max-width:${P(84)};color:var(--tx)}
.hm-xp{display:flex;align-items:center;gap:${P(2)}}
.hm-lv-b{${frameCss('hm-lv', lvF)}display:inline-flex;align-items:center;gap:${P(1)};padding:0 ${P(2)};height:${P(12)};min-width:${P(20)};color:#fff;flex:none}
.hm-lv-b b{font-size:${P(10)};line-height:${P(10)};font-weight:700;white-space:nowrap}
.hm-lv-b .mini{line-height:${P(7)}}
.hm-lv-b .mini{color:#bfe6ff}
.hm-bar{display:block;overflow:hidden;width:${P(34)};height:${P(5)};background:#0b0918;box-shadow:inset 0 0 0 ${P(1)} var(--ink)}
.hm-bar.wide{width:auto;flex:1}
.hm-bar i{display:block;height:100%;background:linear-gradient(180deg,#bff0ff 0 34%,#3fa2ff 34% 70%,#1e6ad0 70%);box-shadow:inset 0 0 0 ${P(1)} var(--ink)}

/* rails */
.hm-rail{position:absolute;top:calc(var(--sat) + ${P(36)});display:flex;flex-direction:column;gap:${P(6)};pointer-events:none}
.hm-rail.l{left:calc(var(--sal) + ${P(3)});align-items:flex-start}
.hm-rail.r{right:calc(var(--sar) + ${P(3)});align-items:flex-end}
.hm-rb{${frameCss('hm-rail', rail)}pointer-events:auto;width:${P(28)};height:${P(28)};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(1)};color:var(--tx2);position:relative}
.hm-rb .mini{font-size:${P(10)};transform:scale(1);letter-spacing:0}
.hm-rb:active{transform:translateY(${P(1)})}
.hm-rb::after,.hm-chest::after,.hm-feat::after,.hm-plate::after{content:'';position:absolute;inset:min(0px,calc(50% - 22px))}
.hm-chest{${frameCss('hm-chest', chestF)}pointer-events:auto;position:relative;width:${P(40)};height:${P(38)};display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${P(1)};color:var(--tx2)}
.hm-chest-ic{display:block;height:${P(26)}}
.hm-chest.ready{color:var(--gold2)}
.hm-chest.ready .hm-chest-ic{animation:hm-wiggle 2.2s steps(1) infinite}
.hm-chest.ready::before{content:'';position:absolute;inset:${P(-4)};background:radial-gradient(circle,rgba(255,212,90,.45) 0,rgba(255,212,90,0) 65%);animation:hm-pulse 1.6s steps(8) infinite;pointer-events:none}
.hm-chest.open .hm-chest-ic{animation:hm-pop .5s steps(5)}
.hm-chest.nope{animation:hm-nope .3s steps(6)}
.hm-feat{pointer-events:auto;position:relative;display:flex;flex-direction:column;align-items:center;width:${P(46)}}
.hm-feat-art{display:block;line-height:0}
.hm-feat-art .pxc{display:block;margin:${P(-1)}}
.hm-feat-rib{position:absolute;top:${P(-4)};left:50%;transform:translateX(-50%);background:#ff4f6a;color:#fff;padding:${P(2)} ${P(2)} ${P(1)};box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 ${P(-2)} 0 #b8203a;white-space:nowrap}
.hm-feat-n{margin-top:${P(2)};text-align:center;max-width:${P(52)};padding:${P(2)} ${P(3)} ${P(1)};background:rgba(7,6,13,.82);box-shadow:inset 0 0 0 ${P(1)} var(--ink),0 ${P(1)} 0 var(--ink)}
@keyframes hm-wiggle{0%,80%,100%{transform:none}84%{transform:rotate(-8deg)}88%{transform:rotate(8deg)}92%{transform:rotate(-5deg)}96%{transform:rotate(4deg)}}
@keyframes hm-pulse{0%,100%{opacity:.5;transform:scale(.9)}50%{opacity:1;transform:scale(1.08)}}
@keyframes hm-pop{0%{transform:none}40%{transform:translateY(${P(-4)}) scale(1.2)}100%{transform:none}}
@keyframes hm-nope{0%,100%{transform:none}25%{transform:translateX(${P(-2)})}75%{transform:translateX(${P(2)})}}

/* bottom */
.home .hm-bottom{max-width:none;animation:none;position:absolute;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;gap:${P(14)};pointer-events:none}
.hm-row{display:flex;gap:${P(4)};width:100%;max-width:${P(340)};padding:0 calc(var(--sar) + ${P(5)}) 0 calc(var(--sal) + ${P(5)})}
.hm-mode{${frameCss('hm-mode', mode)}pointer-events:auto;flex:1 1 0;min-width:0;display:flex;align-items:center;gap:${P(3)};padding:0 ${P(2)} 0 0;height:${P(44)};text-align:left;position:relative}
.hm-mode:active{transform:translateY(${P(1)})}
.hm-mode-ic{width:${P(26)};height:${P(26)};flex:none;display:grid;place-items:center;margin-left:${P(-1)};background:radial-gradient(circle,#4a3d8e 0,#1a1533 72%);box-shadow:inset 0 0 0 ${P(1)} var(--ink)}
.hm-mode-t{display:flex;flex-direction:column;gap:${P(3)};min-width:0;flex:1}
.hm-mode-k{color:var(--tx3);letter-spacing:${P(1)}}
.hm-mode-n{font-size:${P(20)};line-height:${P(16)};color:var(--gold);white-space:nowrap}
.hm-mode-s{color:var(--tx2);white-space:nowrap}
.hm-mode-car{position:absolute;right:${P(4)};top:${P(4)};width:${P(5)};height:${P(5)};border-left:${P(1)} solid var(--tx2);border-top:${P(1)} solid var(--tx2);transform:rotate(45deg);margin-top:${P(1)}}
.hm-play{pointer-events:auto;flex:0 1 ${P(84)};min-width:${P(74)};height:${P(44)};min-height:0;padding:0;animation:hm-breath 2.4s steps(12) infinite}
.hm-play-in{display:flex;align-items:center;gap:${P(4)}}
.hm-play b{font-size:${P(20)};line-height:${P(20)};font-weight:700;letter-spacing:${P(1)}}
@keyframes hm-breath{0%,100%{filter:drop-shadow(0 0 ${P(2)} rgba(255,190,60,.35))}50%{filter:drop-shadow(0 0 ${P(7)} rgba(255,190,60,.8))}}
.hm-fly{position:absolute;z-index:30;margin:${P(-6)} 0 0 ${P(-6)};pointer-events:none}
.hm-toast{${frameCss('hm-toast', toastF)}position:absolute;z-index:29;left:50%;top:38%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:${P(5)};padding:${P(4)} ${P(10)};animation:hm-toast .35s cubic-bezier(.2,1.5,.4,1) both;transition:opacity .35s,transform .35s}
.hm-toast.out{opacity:0;transform:translate(-50%,-70%)}
.hm-toast-h{color:var(--gold);font-size:${P(20)};line-height:${P(18)}}
.hm-toast-r{display:flex;gap:${P(8)}}
.hm-toast-r span{display:flex;align-items:center;gap:${P(2)}}
@keyframes hm-toast{from{transform:translate(-50%,-50%) scale(.6);opacity:0}}

/* entrance after the title */
.home.enter .hm-top{animation:hm-in-top .5s cubic-bezier(.2,1.2,.4,1) both}
.home.enter .hm-rail.l{animation:hm-in-l .5s .12s cubic-bezier(.2,1.2,.4,1) both}
.home.enter .hm-rail.r{animation:hm-in-r .5s .12s cubic-bezier(.2,1.2,.4,1) both}
.home.enter .hm-bottom{animation:hm-in-bot .55s .05s cubic-bezier(.2,1.2,.4,1) both}
@keyframes hm-in-top{from{transform:translateY(-120%)}}
@keyframes hm-in-l{from{transform:translateX(-160%)}}
@keyframes hm-in-r{from{transform:translateX(160%)}}
@keyframes hm-in-bot{from{transform:translateY(100%)}}

/* profile sheet */
.pf-head{display:flex;gap:${P(6)};align-items:center}
.pf-big{${frameCss('hm-av', avF)}flex:none;line-height:0}
.pf-id{display:flex;flex-direction:column;gap:${P(4)};flex:1;min-width:0}
.pf-name{font:inherit;font-weight:700;font-size:${P(20)};line-height:${P(20)};height:${P(24)};color:var(--gold);background:#0b0918;border:0;box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #2e2659;padding:${P(2)} ${P(4)};width:100%;outline:none;pointer-events:auto;user-select:text;-webkit-user-select:text}
.pf-name:focus{box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} var(--gold3)}
.pf-lv{display:flex;align-items:center;gap:${P(3)}}
.pf-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:${P(3)}}
.pf-stat{${frameCss('inset', F.inset)}display:flex;flex-direction:column;align-items:center;gap:${P(3)};padding:${P(3)} 0}
.pf-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:${P(3)}}
.pf-av{pointer-events:auto;display:grid;place-items:center;padding:${P(2)};box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #2e2659;position:relative}
.pf-av.on{box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} var(--gold),0 0 ${P(4)} rgba(255,212,90,.5)}

/* battle select */
.ms-head{width:100%}
.ms-body{flex:1;width:100%;max-width:${P(340)};overflow-y:auto;display:flex;flex-direction:column;gap:${P(8)};padding:${P(4)} ${P(6)};position:relative;scrollbar-width:none}
.ms-tiles{display:grid;grid-auto-rows:1fr;gap:${P(8)}}
.ms-tile{${frameCss('ms-off', msOff)}pointer-events:auto;position:relative;display:flex;flex-direction:column;text-align:left;transition:filter .15s,transform .15s}
.ms-tile:not(.on){filter:saturate(.45) brightness(.72)}
.ms-tile.on{${frameCss('ms-on', msOn)}animation:ms-on .3s steps(4)}
.ms-art{display:block;line-height:0;margin:${P(-1)} ${P(-1)} 0;overflow:hidden}
.ms-art .pxc{width:100% !important}
.ms-vs{position:absolute;top:${P(4)};right:${P(4)};font-weight:700;font-size:${P(20)};line-height:${P(16)};color:#fff;text-shadow:0 ${P(1)} 0 var(--ink),${P(1)} 0 0 var(--ink),${P(-1)} 0 0 var(--ink),0 ${P(-1)} 0 var(--ink),0 ${P(2)} 0 var(--ink)}
.ms-tile.on .ms-vs{color:var(--gold2)}
.ms-info{display:flex;flex-direction:column;gap:${P(4)};padding:${P(5)} ${P(5)} ${P(5)}}
.ms-name{display:flex;align-items:center;gap:${P(4)}}
.ms-name b{font-size:${P(20)};line-height:${P(16)}}
.ms-tile.on .ms-name b{color:var(--gold)}
.ms-facts{display:flex;flex-wrap:wrap;gap:${P(3)} ${P(8)};color:var(--tx2)}
.ms-facts span{display:flex;align-items:center;gap:${P(2)}}
.ms-facts .ic{transform:scale(.8)}
.ms-check{position:absolute;left:${P(6)};top:${P(6)};width:${P(10)};height:${P(10)};transform:rotate(45deg);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} var(--line2)}
.ms-tile.on .ms-check{background:var(--gold);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #fff0b0}
.ms-rules{display:flex;flex-direction:column;gap:${P(4)}}
.ms-v{display:flex;align-items:center;justify-content:center;gap:${P(3)};height:${P(24)}}
.ms-tag{background:#ff4f6a;color:#fff;padding:${P(2)} ${P(2)} ${P(1)};box-shadow:inset 0 0 0 ${P(1)} var(--ink)}
.ms-vdesc{text-align:center;min-height:${P(20)}}
.ms-foot{width:100%;max-width:${P(340)};padding:${P(4)} ${P(6)} calc(var(--sab) + ${P(8)});position:relative}
.ms-ok{width:100%}
@keyframes ms-on{0%{transform:scale(.97)}60%{transform:scale(1.015)}100%{transform:none}}

@media (orientation:landscape){
  .hm-bottom{gap:${P(10)}}
  .ms-body,.ms-foot{max-width:${P(560)}}
  .ms-body{gap:${P(5)}}
  .ms-tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:${P(6)}}
  .ms-rules{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:${P(2)} ${P(8)}}
  .ms-rules .sec-h{grid-column:1/-1}
  .ms-vdesc{min-height:0;text-align:left}
  .ms-foot{padding-top:${P(2)};padding-bottom:calc(var(--sab) + ${P(4)})}
  .ttl-top{top:calc(var(--sat) + ${P(24)})}
}
`;
  document.head.appendChild(el);
}
