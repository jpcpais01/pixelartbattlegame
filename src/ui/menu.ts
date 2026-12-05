/**
 * Front-end screens: loading, main menu (over the live arena), mode select,
 * how-to-play, settings, credits and the in-game pause menu.
 */
import { h, clear } from './core';
import { icon } from './icons';
import { heroCanvas } from './art';
import type { Sheets } from './sheets';
import { settings, saveSettings } from './settings';
import { sfx } from '../audio/sfx';
import type { Mode } from '../game/game';
import { CLASSES, CLASS_IDS } from '../data/classes';
import { TIER_INFO } from '../data/augments';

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
  play(mode: Mode): void;
  applySettings(): void;
}

let lastMode: Mode = '5v5';

export function mainMenu(parent: HTMLElement, host: MenuHost) {
  let mode: Mode = lastMode;
  const modeCard = (m: Mode, name: string, sub: string, text: string, ic: string) =>
    h('button', { class: 'mode' + (m === mode ? ' sel' : ''), 'data-mode': m, onclick: () => { mode = m; lastMode = m; sfx.unlock(); sfx.play('click'); el.querySelectorAll('.mode').forEach((x) => x.classList.toggle('sel', (x as HTMLElement).dataset.mode === m)); } },
      h('span', { class: 'mode-ic' }, icon(ic, { scale: 2 })),
      h('span', { class: 'mode-t' },
        h('span', { class: 'mode-top' }, h('b', { class: 'mode-name' }, name), h('span', { class: 'mode-sub mono' }, sub)),
        h('span', { class: 'mode-d' }, text)),
      h('span', { class: 'mode-check' }));
  const el = h('div', { class: 'menu' },
    h('div', { class: 'menu-top' },
      h('img', { class: 'logo', src: '/ui/logo.png', alt: 'Aetherfall Tactics' }),
      h('div', { class: 'tagline mini' }, 'DRAFT · FUSE · ASCEND')),
    h('div', { class: 'menu-bottom' },
      h('div', { class: 'modes' },
        modeCard('5v5', 'Skirmish', '5 v 5', 'Quick, punchy duels. Field up to five heroes.', 'swords'),
        modeCard('10v10', 'Warfront', '10 v 10', 'Grand armies. Level to ten and build deep synergies.', 'crown')),
      h('button', { class: 'btn gold big play', onclick: () => { sfx.unlock(); sfx.play('fight', 0.6); host.play(mode); } }, icon('play', { color: '#3a1e08' }), h('b', { class: 't2b' }, 'Play')),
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
    return h('div', { class: 'set-row' }, ic ? icon(ic) : null, h('div', { class: 'set-t' }, h('b', null, label), h('span', { class: 'dim' }, desc)), b);
  };
  const seg = (label: string, desc: string, opts: [string, number][], get: () => number, set: (v: number) => void) => {
    const wrap = h('div', { class: 'seg' });
    const draw = () => {
      clear(wrap);
      for (const [t, v] of opts) wrap.appendChild(h('button', { class: 'seg-b' + (get() === v ? ' on' : ''), onclick: () => { set(v); saveSettings(); apply(); sfx.play('click'); draw(); } }, t));
    };
    draw();
    return h('div', { class: 'set-row col' }, h('div', { class: 'set-t' }, h('b', null, label), h('span', { class: 'dim' }, desc)), wrap);
  };
  sheets.open([
    toggle('Sound', 'Procedural effects and interface sounds.', () => !settings.muted, (v) => { settings.muted = !v; }, 'sound'),
    toggle('Reduced effects', 'Softer screen shake and flashes.', () => settings.reducedFx, (v) => { settings.reducedFx = v; }, 'eye'),
    seg('Planning timer', 'Seconds to plan before the battle starts.', [['20', 20], ['30', 30], ['45', 45], ['60', 60], ['OFF', 0]], () => settings.planTime, (v) => { settings.planTime = v; }),
    seg('Battle speed', 'Default playback speed for battles.', [['1x', 1], ['2x', 2]], () => settings.battleSpeed, (v) => { settings.battleSpeed = v as 1 | 2; }),
  ], { title: 'Settings', cls: 'settings' });
}

export function howToPlay(sheets: Sheets) {
  const pages: { t: string; ic: string; body: (HTMLElement | string)[] }[] = [
    { t: 'Recruit', ic: 'coin', body: [
      h('p', null, 'Each round you earn gold. Spend it in the shop: tap a card to recruit, or drag it straight onto the board. Hold a card to read about the hero.'),
      h('p', null, h('b', { class: 'hot' }, 'Interest: '), 'every 10 gold you hold earns +1 more per round (up to +5). Win or lose streaks pay a bonus too.'),
      h('p', null, h('b', { class: 'hot' }, 'Roll'), ' (2 gold) refreshes the shop. ', h('b', { class: 'hot' }, 'Lock'), ' keeps it for next round.'),
    ] },
    { t: 'Fuse', ic: 'star', body: [
      h('p', null, 'Three copies of the same hero fuse automatically into a stronger ', h('b', { class: 'hot' }, '2★'), ' hero. Three 2★ make a ', h('b', { class: 'cyan' }, '3★'), '.'),
      h('div', { class: 'fuse-demo' }, heroCanvas('garrick', 24, 24), heroCanvas('garrick', 24, 24), heroCanvas('garrick', 24, 24), h('b', { class: 't2' }, '→'), heroCanvas('garrick', 30, 30)),
      h('p', null, 'Shop cards show pips for copies you already own.'),
    ] },
    { t: 'Deploy', ic: 'unit', body: [
      h('p', null, 'Drag heroes between your bench and the four rows of your board. Your ', h('b', { class: 'hot' }, 'level'), ' is how many heroes can fight.'),
      h('p', null, 'Buy XP (4 gold) to level up faster. Drag a hero onto the shop to sell it. Tap a hero for its full kit.'),
      h('p', null, 'Melee heroes belong up front; ranged heroes behind them.'),
    ] },
    { t: 'Synergies', ic: 'rune', body: [
      h('p', null, 'Every hero has two classes. Fielding 1, 3, 5 or 7 units of a class unlocks stronger bonuses.'),
      h('div', { class: 'cls-strip' }, CLASS_IDS.map((c) => h('span', { class: 'tag', style: `--cc:${CLASSES[c].color}` }, icon(CLASSES[c].icon, { mini: true, color: CLASSES[c].color }), CLASSES[c].name))),
    ] },
    { t: 'Augments', ic: 'crystal', body: [
      h('p', null, 'After every round, pick one of three augments and give it to a hero. Each card can be rerolled once.'),
      h('div', { class: 'tier-strip' }, (Object.keys(TIER_INFO) as (keyof typeof TIER_INFO)[]).map((t) => h('span', { class: 'tier-chip', style: `--ac:${TIER_INFO[t].color}` }, TIER_INFO[t].name))),
      h('p', null, h('b', { class: 'leg' }, 'Legendary'), ' augments unleash a unique cinematic ultimate mid-battle. Rounds 8 and 16 bring a Legendary Ascension.'),
    ] },
    { t: 'Battle', ic: 'fight', body: [
      h('p', null, 'When the timer ends — or you press ', h('b', { class: 'hot' }, 'Fight'), ' — your heroes battle another player’s army automatically.'),
      h('p', null, 'Losers take damage for every surviving enemy. Last commander standing wins.'),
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
      h('div', null, h('span', { class: 'mini dim' }, 'AUDIO'), h('b', null, 'Procedural WebAudio synthesis')),
      h('div', null, h('span', { class: 'mini dim' }, 'HEROES'), h('b', null, 'Ten champions, fifty augments'))),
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
