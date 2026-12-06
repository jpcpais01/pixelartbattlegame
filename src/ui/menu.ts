/**
 * Front-end screens: loading, main menu (over the live arena), mode select,
 * how-to-play, settings, credits and the in-game pause menu.
 */
import { h, clear } from './core';
import { icon } from './icons';
import { heroCanvas } from './art';
import type { Sheets } from './sheets';
import { settings, saveSettings, buzz } from './settings';
import { sfx } from '../audio/sfx';
import type { Mode, Variant } from '../game/game';
import { CLASSES, CLASS_IDS } from '../data/classes';
import { TIER_INFO } from '../data/augments';
import { installDraftStyle } from './draft';
import { openHub } from './hub';
import { installMetaStyle, walletBar } from './meta';
import { dailyReady, profile } from '../meta/profile';
import { preloadEquipped } from '../view/fx/skinned';

export function loadingScreen(parent: HTMLElement) {
  const bar = h('i');
  const el = h('div', { class: 'loading' },
    h('img', { class: 'logo', src: '/ui/logo.png', alt: 'Aetherfall Tactics' }),
    h('div', { class: 'load-bar' }, bar),
    h('div', { class: 'mini dim load-t' }, 'SUMMONING HEROES'));
  parent.appendChild(el);
  return {
    set(f: number) { bar.style.width = `${Math.round(f * 100)}%`; },
    done() { el.classList.add('out'); setTimeout(() => el.remove(), 400); },
  };
}

export interface MenuHost {
  sheets: Sheets;
  play(mode: Mode, variant: Variant): void;
  applySettings(): void;
}

let lastMode: Mode = '5v5';
let lastVariant: Variant = 'classic';

export function mainMenu(parent: HTMLElement, host: MenuHost) {
  installDraftStyle();
  let mode: Mode = lastMode;
  let variant: Variant = lastVariant;
  const blurb = (m: Mode) => variant === 'draft' ? (m === '5v5' ? '5 picks · one hero each' : '5 picks · two heroes each') : '';
  const syncBlurbs = () => el.querySelectorAll<HTMLElement>('.mode').forEach((x) => {
    const d = x.querySelector('.mode-d') as HTMLElement;
    d.textContent = blurb(x.dataset.mode as Mode);
    d.style.display = d.textContent ? '' : 'none';
  });
  const variantBtn = (v: Variant, label: string, tag?: string) =>
    h('button', { class: 'seg-b mvar' + (v === variant ? ' on' : ''), 'data-v': v, onclick: () => {
      variant = v; lastVariant = v; sfx.unlock(); sfx.play('click', 1, v === 'draft' ? 1.2 : 1);
      el.querySelectorAll<HTMLElement>('.mvar').forEach((x) => x.classList.toggle('on', x.dataset.v === v));
      syncBlurbs();
    } }, h('span', null, label), tag ? h('span', { class: 'mvar-tag mini' }, tag) : null);
  const modeCard = (m: Mode, name: string, sub: string, text: string, ic: string) =>
    h('button', { class: 'mode' + (m === mode ? ' sel' : ''), 'data-mode': m, onclick: () => { mode = m; lastMode = m; sfx.unlock(); sfx.play('click'); el.querySelectorAll('.mode').forEach((x) => x.classList.toggle('sel', (x as HTMLElement).dataset.mode === m)); } },
      h('span', { class: 'mode-ic' }, icon(ic, { scale: 2 })),
      h('span', { class: 'mode-t' },
        h('span', { class: 'mode-top' }, h('b', { class: 'mode-name' }, name), h('span', { class: 'mode-sub mono' }, sub)),
        h('span', { class: 'mode-d', style: text ? '' : 'display:none' }, text)),
      h('span', { class: 'mode-check' }));
  installMetaStyle();
  preloadEquipped();
  const el = h('div', { class: 'menu' },
    h('div', { class: 'menu-wallet' }, walletBar(() => openHub(parent, 'store', undefined))),
    h('div', { class: 'menu-top' },
      h('img', { class: 'logo', src: '/ui/logo.png', alt: 'Aetherfall Tactics' }),
      h('div', { class: 'tagline mini' }, 'DRAFT · FUSE · ASCEND')),
    h('div', { class: 'menu-bottom' },
      h('div', { class: 'modes' },
        modeCard('5v5', 'Skirmish', '5 v 5', blurb('5v5'), 'swords'),
        modeCard('10v10', 'Warfront', '10 v 10', blurb('10v10'), 'crown')),
      h('div', { class: 'seg mvars' }, variantBtn('classic', 'Classic'), variantBtn('draft', 'Draft', 'EXPERIMENTAL')),
      // meta: summons, store, collection
      h('div', { class: 'menu-row meta-row' },
        h('button', { class: 'btn summon mbtn', onclick: () => { sfx.unlock(); sfx.play('click'); openHub(parent, 'summon'); } }, icon('star', { color: '#1e0a3a' }), h('span', null, 'Summon')),
        h('button', { class: 'btn mbtn', onclick: () => { sfx.unlock(); sfx.play('click'); openHub(parent, 'store'); } }, icon('coin'), h('span', null, 'Store'), dailyReady() || !profile.welcome ? h('i', { class: 'meta-dot' }) : null),
        h('button', { class: 'btn mbtn', onclick: () => { sfx.unlock(); sfx.play('click'); openHub(parent, 'collection'); } }, icon('crown'), h('span', null, 'Collection'))),
      h('button', { class: 'btn gold big play', onclick: () => { sfx.unlock(); sfx.play('fight', 0.6); host.play(mode, variant); } }, icon('play', { color: '#3a1e08' }), h('b', { class: 't2b' }, 'Play')),
      h('div', { class: 'menu-row' },
        h('button', { class: 'btn mbtn', onclick: () => { sfx.unlock(); sfx.play('click'); howToPlay(host.sheets); } }, icon('book'), h('span', null, 'How to play')),
        h('button', { class: 'btn mbtn', onclick: () => { sfx.unlock(); sfx.play('click'); settingsPanel(host.sheets, host.applySettings); } }, icon('gear'), h('span', null, 'Settings')),
        h('button', { class: 'btn mbtn', onclick: () => { sfx.unlock(); sfx.play('click'); credits(host.sheets); } }, icon('scroll'), h('span', null, 'Credits'))),
      h('div', { class: 'ver mini dim' }, 'V0.1 · AN ORIGINAL GAME')));
  parent.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  return el;
}

export function settingsPanel(sheets: Sheets, apply: () => void) {
  const toggle = (label: string, desc: string, get: () => boolean, set: (v: boolean) => void, ic?: string) => {
    const b = h('button', { class: 'tog' + (get() ? ' on' : ''), onclick: () => { set(!get()); saveSettings(); apply(); b.classList.toggle('on', get()); sfx.play('click', 1, get() ? 1.2 : 0.9); } }, h('i'));
    return h('div', { class: 'set-row' }, ic ? icon(ic) : null, h('div', { class: 'set-t' }, h('b', null, label), desc ? h('span', { class: 'dim' }, desc) : null), b);
  };
  const seg = (label: string, desc: string, opts: [string, number][], get: () => number, set: (v: number) => void) => {
    const wrap = h('div', { class: 'seg' });
    const draw = () => {
      clear(wrap);
      for (const [t, v] of opts) wrap.appendChild(h('button', { class: 'seg-b' + (get() === v ? ' on' : ''), onclick: () => { set(v); saveSettings(); apply(); sfx.play('click'); draw(); } }, t));
    };
    draw();
    return h('div', { class: 'set-row col' }, h('div', { class: 'set-t' }, h('b', null, label), desc ? h('span', { class: 'dim' }, desc) : null), wrap);
  };
  sheets.open([
    toggle('Sound', '', () => !settings.muted, (v) => { settings.muted = !v; }, 'sound'),
    toggle('Music', '', () => settings.music, (v) => { settings.music = v; }, 'sound'),
    seg('Effects volume', '', [['25%', 0.25], ['50%', 0.5], ['75%', 0.75], ['100%', 1]], () => settings.fxVol, (v) => { settings.fxVol = v; }),
    seg('Music volume', '', [['25%', 0.25], ['50%', 0.5], ['75%', 0.75], ['100%', 1]], () => settings.musicVol, (v) => { settings.musicVol = v; }),
    toggle('Screen shake', '', () => settings.shake, (v) => { settings.shake = v; }, 'shake'),
    toggle('Soft flashes', '', () => settings.reducedFx, (v) => { settings.reducedFx = v; }, 'eye'),
    toggle('Vibration', '', () => settings.haptics, (v) => { settings.haptics = v; if (v) buzz(20); }, 'bolt'),
    seg('Planning timer', '', [['20', 20], ['30', 30], ['45', 45], ['60', 60], ['OFF', 0]], () => settings.planTime, (v) => { settings.planTime = v; }),
    seg('Battle speed', '', [['1x', 1], ['2x', 2], ['3x', 3]], () => settings.battleSpeed, (v) => { settings.battleSpeed = v as 1 | 2 | 3; }),
  ], { title: 'Settings', cls: 'settings' });
}

export function howToPlay(sheets: Sheets) {
  const pages: { t: string; ic: string; body: (HTMLElement | string)[] }[] = [
    { t: 'Recruit', ic: 'coin', body: [
      h('p', null, h('b', null, 'Tap'), ' a card to recruit: the hero walks straight onto the field if there is room. ', h('b', null, 'Drag'), ' it to place it exactly. ', h('b', null, 'Hold'), ' a card for details; its synergies light up while you press.'),
      h('p', null, h('b', { class: 'hot' }, 'Interest: '), 'every 10 gold you keep pays +1 per round (the pips under your gold, up to +5). Win or lose streaks pay too.'),
      h('p', null, h('b', { class: 'hot' }, 'Roll'), ' (2 gold) refreshes the shop. ', h('b', { class: 'hot' }, 'Lock'), ' keeps it for next round.'),
    ] },
    { t: 'Fuse', ic: 'star', body: [
      h('p', null, 'Three copies of a hero fuse into a stronger ', h('b', { class: 'hot' }, '2★'), '. Three 2★ make a ', h('b', { class: 'cyan' }, '3★'), '.'),
      h('div', { class: 'fuse-demo' }, heroCanvas('garrick', 24, 24), heroCanvas('garrick', 24, 24), heroCanvas('garrick', 24, 24), h('b', { class: 't2' }, '→'), heroCanvas('garrick', 30, 30)),
      h('p', null, 'A glowing shop card completes a fusion when you buy it.'),
    ] },
    { t: 'Deploy', ic: 'unit', body: [
      h('p', null, 'Drag heroes around, or ', h('b', null, 'tap'), ' one and tap a spot. The counter next to Fight shows heroes on the field / your ', h('b', { class: 'hot' }, 'level'), '.'),
      h('p', null, 'Tap the level bar to buy XP (4 gold). Sell by dragging a hero onto the shop, or tap it and press the coin. ', h('b', null, 'Undo'), ' takes back your last buy, sell or move.'),
      h('p', null, 'Melee heroes belong up front; ranged heroes behind them.'),
    ] },
    { t: 'Synergies', ic: 'rune', body: [
      h('p', null, 'Every hero has two classes. Fielding 1, 3, 5 or 7 units of a class unlocks stronger bonuses.'),
      h('div', { class: 'cls-strip' }, CLASS_IDS.map((c) => h('span', { class: 'tag', style: `--cc:${CLASSES[c].color}` }, icon(CLASSES[c].icon, { mini: true, color: CLASSES[c].color }), CLASSES[c].name))),
    ] },
    { t: 'Augments', ic: 'crystal', body: [
      h('p', null, 'After every round, pick one of three augments and give it to a hero. Each card can be rerolled once.'),
      h('div', { class: 'tier-strip' }, (Object.keys(TIER_INFO) as (keyof typeof TIER_INFO)[]).map((t) => h('span', { class: 'tier-chip', style: `--ac:${TIER_INFO[t].color}` }, TIER_INFO[t].name))),
      h('p', null, h('b', { class: 'leg' }, 'Legendary'), ' augments unleash a cinematic ultimate mid-battle. The gems on the round track mark special offerings: gold (4), legendary (8, 16), prismatic (12).'),
    ] },
    { t: 'Draft', ic: 'scroll', body: [
      h('p', null, h('b', { class: 'leg' }, 'Draft'), ' (experimental) swaps the shop for five picks before the match. Each pick deals three cards: tap one, tap again to draft it.'),
      h('p', null, 'Warfront cards are ', h('b', { class: 'hot' }, 'pacts'), ' of two heroes that share a class. Your whole warband fights every round: no gold, no rerolls.'),
      h('p', null, 'Heroes grow through ', h('b', { class: 'hot' }, 'Ascension'), ': every other augment offer holds a card that lifts one hero a star.'),
    ] },
    { t: 'Battle', ic: 'fight', body: [
      h('p', null, 'When the timer ends — or you press ', h('b', { class: 'hot' }, 'Fight'), ' — your heroes battle another player’s army automatically.'),
      h('p', null, 'Losers take damage for every surviving enemy. Last commander standing wins.'),
      h('p', null, 'Elements combine between heroes: fire on ice ', h('b', { class: 'hot' }, 'Melts'), ', a blow on a frozen foe ', h('b', { class: 'cyan' }, 'Shatters'), ' it, and fire on poison sets off a ', h('b', { class: 'hot' }, 'Blight'), ' burst.'),
      h('p', null, 'Tap any hero mid-fight to follow its health, mana and damage live.'),
      h('p', null, 'Tap the speed button for 1x, 2x or 3x. Keys: 1-5 buy, D roll, F XP, L lock, Space fight, Ctrl+Z undo.'),
    ] },
  ];
  let i = 0;
  const bodyEl = h('div', { class: 'howto-page' });
  const dots = h('div', { class: 'dots' });
  const tabs = h('div', { class: 'howto-tabs' });
  const draw = () => {
    clear(bodyEl);
    const pg = pages[i];
    bodyEl.append(h('div', { class: 'howto-h' }, icon(pg.ic, { scale: 2 }), h('b', { class: 't2' }, pg.t)), ...pg.body);
    clear(dots);
    pages.forEach((_, k) => dots.appendChild(h('i', { class: k === i ? 'on' : '' })));
    clear(tabs);
    pages.forEach((pp, k) => tabs.appendChild(h('button', { class: 'htab' + (k === i ? ' on' : ''), onclick: () => { i = k; sfx.play('click'); draw(); } }, icon(pp.ic, { color: k === i ? undefined : '#6e6496' }))));
  };
  draw();
  sheets.open([
    tabs, bodyEl,
    h('div', { class: 'sheet-actions' },
      h('button', { class: 'btn wide', onclick: () => { i = (i + pages.length - 1) % pages.length; sfx.play('click'); draw(); } }, icon('back'), h('b', null, 'Back')),
      dots,
      h('button', { class: 'btn gold wide', onclick: () => { if (i === pages.length - 1) { sheets.close(); return; } i++; sfx.play('click'); draw(); } }, h('b', null, 'Next'))),
  ], { title: 'How to play', cls: 'howto' });
  settings.seenHowTo = true;
  saveSettings();
}

export function credits(sheets: Sheets) {
  sheets.open([
    h('img', { class: 'logo sm', src: '/ui/logo.png', alt: '' }),
    h('p', { class: 'center' }, 'An original pixel-art auto-battler.'),
    h('div', { class: 'cred' },
      h('div', null, h('span', { class: 'mini dim' }, 'ENGINE'), h('b', null, 'Custom WebGL2 pixel pipeline')),
      h('div', null, h('span', { class: 'mini dim' }, 'TYPE'), h('b', null, 'Aether & Aether Mini pixel fonts')),
      h('div', null, h('span', { class: 'mini dim' }, 'AUDIO'), h('b', null, 'Synthesised sound and score')),
      h('div', null, h('span', { class: 'mini dim' }, 'HEROES'), h('b', null, 'Twenty-five champions, sixty-nine augments'))),
    h('p', { class: 'center dim' }, 'Thanks for playing.'),
  ], { title: 'Credits', cls: 'credits' });
}

export function pauseMenu(sheets: Sheets, o: { resume(): void; quit(): void; applySettings(): void }) {
  sheets.open([
    h('div', { class: 'pause-list' },
      h('button', { class: 'btn gold big', onclick: () => { sfx.play('click'); sheets.close(); o.resume(); } }, icon('play', { color: '#3a1e08' }), h('b', null, 'Resume')),
      h('button', { class: 'btn big', onclick: () => { sfx.play('click'); howToPlay(sheets); } }, icon('book'), h('b', null, 'How to play')),
      h('button', { class: 'btn big', onclick: () => { sfx.play('click'); settingsPanel(sheets, o.applySettings); } }, icon('gear'), h('b', null, 'Settings')),
      h('button', { class: 'btn big danger', onclick: () => { sfx.play('click'); sheets.confirm('Leave the run?', 'Your current run will be lost.', 'Quit', o.quit); } }, icon('back'), h('b', null, 'Quit to menu'))),
  ], { title: 'Paused', cls: 'center pause' });
}
