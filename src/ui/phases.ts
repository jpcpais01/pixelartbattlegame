/**
 * Full-screen phase moments: battle result banner, augment draft (with hero
 * targeting), game over, and the legendary cinematic title cards.
 */
import { earn, runReward, recordRun } from '../meta/profile';
import { h, clear, ordinal } from './core';
import { icon } from './icons';
import { heroCanvas } from './art';
import { HEROES, type HeroId } from '../data/heroes';
import { AUGS, TIER_INFO } from '../data/augments';
import type { Game, UnitInst } from '../game/game';
import type { Stage, VUnit } from '../view/stage';
import { Kind } from '../render/renderer';
import { sfx } from '../audio/sfx';
import { settings } from './settings';
import { hexc } from '../view/vfx';
import { installMetaStyle } from './meta';
import type { Callouts } from './typer';

// ------------------------------------------------------------------ result banner
export interface RoundResult {
  res: 'win' | 'loss' | 'draw';
  oppName: string;
  oppColor: string;
  dmgTaken: number;
  dmgDealt: number;
  hpBefore: number;
  hpAfter: number;
  income: { base: number; interest: number; streak: number; win: number };
  streak: number;
  /** draft mode has no gold */
  noGold?: boolean;
  /** the player's top damage dealers this fight */
  top?: { hero: HeroId; dmg: number; star: number }[];
}

export function resultBanner(parent: HTMLElement, r: RoundResult, onDone: () => void, fast: boolean, words?: Callouts) {
  const title = r.res === 'win' ? 'Victory' : r.res === 'loss' ? 'Defeat' : 'Draw';
  const col = r.res === 'win' ? '#ffd45a' : r.res === 'loss' ? '#ff5b70' : '#c9c0e8';
  const total = r.income.base + r.income.interest + r.income.streak + r.income.win;
  const hurt = r.hpAfter < r.hpBefore;
  const dur = fast ? 900 : 2700;
  // the title is typed in the rune face; one row of facts underneath, no box
  const el = h('div', { class: `result ${r.res}` },
    h('div', { class: 'res-glow' }),
    h('div', { class: 'res-facts' },
      h('span', { class: 'rf hp' + (hurt ? ' hurt' : '') }, icon('heart'), h('b', null, String(Math.max(0, r.hpAfter))), hurt ? h('span', { class: 'rf-d' }, `-${r.hpBefore - Math.max(0, r.hpAfter)}`) : null),
      r.noGold ? null : h('span', { class: 'rf gold' }, icon('coin'), h('b', null, `+${total}`)),
      r.streak >= 2 || r.streak <= -2 ? h('span', { class: 'rf streak ' + (r.streak > 0 ? 'win' : 'loss') }, icon(r.streak > 0 ? 'flame' : 'frost'), h('b', null, String(Math.abs(r.streak)))) : null),
    // who carried: the player's three biggest damage dealers, bars relative to the best
    r.top && r.top.length && r.top[0].dmg > 0 ? h('div', { class: 'res-top' }, r.top.map((t, i) => h('div', { class: 'rt', style: `--d:${0.75 + i * 0.12}s;--w:${Math.max(0.08, t.dmg / r.top![0].dmg)};--hc:${HEROES[t.hero].color}` },
      h('span', { class: 'rt-face' }, heroCanvas(t.hero, 20, 20)),
      h('span', { class: 'rt-bar' }, h('i')),
      h('b', { class: 'rt-n' }, String(t.dmg))))) : null);
  parent.appendChild(el);
  const y = Math.round(innerHeight * 0.4);
  el.style.setProperty('--ry', `${y}px`);
  words?.banner(title, col, { y, scale: 4, hold: dur / 1000 - 1.1, speed: 0.06 });
  sfx.play(r.res === 'win' ? 'victory' : r.res === 'loss' ? 'defeat' : 'chime');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    el.classList.add('out');
    words?.dismissAll('banner');
    setTimeout(() => { el.remove(); onDone(); }, 260);
  };
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => el.addEventListener('pointerdown', finish), 450);
  setTimeout(finish, dur);
}

// ------------------------------------------------------------------ augments
export interface AugHost {
  game: Game;
  stage: Stage;
  syncUnits(): void;
  floatText(t: string, at: { x: number; y: number } | null, cls?: string): void;
  done(applied?: boolean): void;
}



export class AugmentUI {
  el: HTMLElement;
  private step: 'pick' | 'target' | 'apply' = 'pick';
  private chosen = -1;
  private markers: HTMLElement[] = [];
  private markerLayer: HTMLElement;
  private onDown = (e: PointerEvent) => this.canvasDown(e);

  constructor(public host: AugHost, parent: HTMLElement) {
    this.el = h('div', { class: 'aug' });
    this.markerLayer = h('div', { class: 'aug-markers' });
    parent.append(this.el, this.markerLayer);
    this.renderPick(true);
    host.stage.r.canvas.addEventListener('pointerdown', this.onDown);
    const o = host.game.offer!;
    sfx.play(o.tier === 'legendary' ? 'legendary' : 'augment');
  }

  destroy() {
    this.host.stage.r.canvas.removeEventListener('pointerdown', this.onDown);
    this.el.remove();
    this.markerLayer.remove();
  }

  private get offer() { return this.host.game.offer!; }

  private card(i: number, deal: boolean) {
    const c = this.offer.cards[i];
    const a = AUGS[c.id];
    const t = TIER_INFO[a.tier];
    const el = h('div', { class: `acard t-${a.tier}` + (deal ? ' deal' : '') + (c.id === 'ascension' ? ' asc' : ''), style: `--ac:${t.color};--ac2:${t.color2};animation-delay:${deal ? 120 + i * 110 : 0}ms`, onclick: () => this.pick(i) },
      h('div', { class: 'acard-foil' }),
      a.tier === 'legendary' ? h('div', { class: 'embers' }, Array.from({ length: 9 }, (_, k) => h('i', { style: `left:${8 + k * 11}%;animation-delay:${(k * 0.37) % 2}s;animation-duration:${1.8 + (k % 3) * 0.5}s` }))) : null,
      h('div', { class: 'acard-gem' }, icon(a.icon, { color: t.color, scale: 2 })),
      h('div', { class: 'acard-txt' },
        h('b', { class: 'acard-name' }, a.name),
        h('p', { class: 'acard-desc' }, a.desc)),
      h('button', { class: 'btn icon-btn reroll' + (c.rerolled ? ' off' : ''), 'aria-label': 'Reroll card', onclick: (e: Event) => { e.stopPropagation(); this.reroll(i); } }, icon('reroll', { color: c.rerolled ? '#4a4070' : undefined })));
    return el;
  }

  private renderPick(deal: boolean) {
    this.step = 'pick';
    const o = this.offer;
    const t = TIER_INFO[o.tier];
    clear(this.el);
    this.el.className = 'aug pick t-' + o.tier;
    this.clearMarkers();
    // every offer gets the rune title in its tier colour (a plain grey kicker read as an afterthought)
    const special = true;
    this.el.append(
      h('div', { class: 'aug-scrim' }),
      h('div', { class: 'aug-head' + (special ? ' special' : ''), style: `--ac:${t.color};--ac2:${t.color2}` },
        special ? h('b', { class: 'aug-title rune-t' }, o.label.toUpperCase()) : h('span', { class: 'mini aug-kicker' }, 'AUGMENT')),
      h('div', { class: 'aug-cards' }, [0, 1, 2].map((i) => this.card(i, deal))),
      h('div', { class: 'aug-foot' + (deal ? ' deal' : '') }, h('button', { class: 'btn skip', onclick: () => this.skip() }, h('b', null, 'Skip'))));
  }

  private reroll(i: number) {
    const c = this.offer.cards[i];
    if (c.rerolled) return;
    this.host.game.rerollCard(i);
    sfx.play('reroll');
    const old = this.el.querySelectorAll('.acard')[i];
    const n = this.card(i, false);
    n.classList.add('flip');
    old.replaceWith(n);
  }

  private pick(i: number) {
    if (this.step !== 'pick') return;
    const units = this.host.game.units(this.host.game.me);
    if (!units.length) { this.skip(); return; }
    sfx.play('click', 1, 1.2);
    this.chosen = i;
    this.renderTarget();
  }

  private skip() {
    sfx.play('click');
    this.host.game.skipAugment();
    this.host.done();
  }

  private renderTarget() {
    this.step = 'target';
    const g = this.host.game;
    const c = this.offer.cards[this.chosen];
    const a = AUGS[c.id];
    const t = TIER_INFO[a.tier];
    clear(this.el);
    this.el.className = 'aug target t-' + a.tier;
    const board = g.me.board.filter((u): u is UnitInst => !!u);
    const bench = g.me.bench.filter((u): u is UnitInst => !!u);
    // Ascension (draft mode) can only lift heroes below 3 stars
    const list = [...board, ...bench].filter((u) => c.id !== 'ascension' || u.star < 3);
    this.el.append(
      h('div', { class: 'aug-mini', style: `--ac:${t.color};--ac2:${t.color2}` },
        h('button', { class: 'btn icon-btn', 'aria-label': 'Back', onclick: () => { sfx.play('click'); this.renderPick(false); } }, icon('back')),
        h('span', { class: 'acard-gem sm' }, icon(a.icon, { color: t.color })),
        h('div', { class: 'aug-mini-t' }, h('b', null, a.name), h('span', { class: 'mini', style: `color:${t.color}` }, t.name.toUpperCase()))),
      h('div', { class: 'aug-pickbar panel' },
        h('div', { class: 'aug-q' }, h('b', null, 'Give to')),
        h('div', { class: 'aug-heroes' }, list.map((u) => h('button', { class: 'ahero' + (board.includes(u) ? ' field' : ''), style: `--hc:${HEROES[u.hero].color}`, onclick: () => this.apply(u) },
          heroCanvas(u.hero, 34, 34),
          h('span', { class: 'ah-stars' }, '★'.repeat(u.star)),
          u.augments.length ? h('span', { class: 'ah-augs mini' }, `+${u.augments.length}`) : null,
          h('span', { class: 'ah-name mini' }, HEROES[u.hero].name.toUpperCase()))))));
    // world markers over every hero
    this.clearMarkers();
    for (const u of list) {
      const m = h('div', { class: 'amark', style: `--ac:${t.color}`, 'data-uid': String(u.uid) }, h('i'));
      this.markerLayer.appendChild(m);
      this.markers.push(m);
    }
  }

  private clearMarkers() {
    for (const m of this.markers) m.remove();
    this.markers = [];
  }

  update() {
    if (this.step !== 'target') return;
    const st = this.host.stage;
    const all = [...st.planUnits, ...st.benchUnits];
    for (const m of this.markers) {
      const v = all.find((u) => u.key === Number(m.dataset.uid));
      if (!v) { m.style.display = 'none'; continue; }
      const s = st.screenOf(v.x, v.z, 1.95);
      m.style.display = '';
      m.style.transform = `translate(${Math.round(s.x)}px, ${Math.round(s.y)}px)`;
    }
  }

  private canvasDown(e: PointerEvent) {
    if (this.step !== 'target') return;
    const st = this.host.stage;
    const v = st.unitAt(e.clientX, e.clientY, [...st.planUnits, ...st.benchUnits]);
    if (!v) return;
    const u = this.host.game.units(this.host.game.me).find((x) => x.uid === v.key);
    if (u && !(this.offer.cards[this.chosen]?.id === 'ascension' && u.star >= 3)) this.apply(u);
  }

  private apply(u: UnitInst) {
    if (this.step !== 'target') return;
    this.step = 'apply';
    const g = this.host.game;
    const st = this.host.stage;
    const c = this.offer.cards[this.chosen];
    const a = AUGS[c.id];
    const t = TIER_INFO[a.tier];
    const legendary = a.tier === 'legendary';
    const v = [...st.planUnits, ...st.benchUnits].find((x) => x.key === u.uid) as VUnit | undefined;
    const target = v ? st.screenOf(v.x, v.z, 1.0) : { x: innerWidth / 2, y: innerHeight / 2 };
    // fly the gem to the hero
    const gem = this.el.querySelector('.aug-mini .acard-gem') as HTMLElement | null;
    const from = gem?.getBoundingClientRect() ?? { left: innerWidth / 2, top: 80, width: 20, height: 20 };
    const fly = h('div', { class: 'aug-fly', style: `--ac:${t.color};left:${Math.round(from.left + from.width / 2)}px;top:${Math.round(from.top + from.height / 2)}px` }, icon(a.icon, { color: t.color, scale: 2 }));
    this.markerLayer.appendChild(fly);
    this.clearMarkers();
    this.el.classList.add('applying');
    requestAnimationFrame(() => {
      fly.style.transform = `translate(${Math.round(target.x - from.left - from.width / 2)}px, ${Math.round(target.y - from.top - from.height / 2)}px) scale(.6)`;
    });
    sfx.play('whoosh', 0.7);
    setTimeout(() => {
      fly.remove();
      sfx.play(legendary ? 'legendary' : 'augment', legendary ? 0.8 : 1);
      if (v) {
        const col = hexc(t.color), col2 = hexc(t.color2);
        const vfx = st.vfx;
        v.flash = 1.5;
        vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: v.x, z: v.z, y: 0.02, w: (k) => 12 + (legendary ? 90 : 56) * (1 - (1 - k) * (1 - k)), p1: 0.22, p2: (k) => k * k, col: [1, 1, 1], col2: col, life: 0.7, inten: 2.2 });
        vfx.shape({ kind: Kind.Beam, x: v.x, z: v.z + 0.01, y: 3, w: 120, h: (k) => (legendary ? 26 : 16) * (1 - k), rot: Math.PI / 2, col: [1, 1, 1], col2: col, p2: 0.4, life: 0.6, inten: 2.4 });
        vfx.burst({ x: v.x, z: v.z, y: 0.6, n: legendary ? 70 : 36, speed: [0.5, legendary ? 3.2 : 2.2], up: [1.5, 4.5], life: [0.5, 1.2], size: [1, 2], colors: [[1, 1, 1], col, col2], kind: 'star', gravity: 3, drag: 1.4, inten: 2.2 });
        vfx.light({ x: v.x, z: v.z, y: 1, col, r: legendary ? 5 : 3, i: 2.5, life: 0.9 });
        st.director.flash(col, settings.reducedFx ? 0.1 : legendary ? 0.45 : 0.25, 0.35);
        if (legendary && !settings.reducedFx) st.director.shake(3, 0.35);
        this.host.floatText(a.name, st.screenOf(v.x, v.z, 2.1), 'augf');
      }
      setTimeout(() => {
        g.applyAugment(this.chosen, u);
        this.host.done(true);
      }, legendary ? 900 : 650);
    }, 430);
  }
}

// ------------------------------------------------------------------ game over
export interface RunStats {
  wins: number;
  losses: number;
  draws: number;
  bestStreak: number;
  fusions: number;
  augments: number;
  rerolls: number;
  dealt: number;
  team?: { hero: HeroId; star: number }[];
}

/** gold earned by the run (spent in the store), granted once when the screen opens */
function runRewardChip(g: Game, stats: RunStats, place: number) {
  const gold = runReward({ wins: stats.wins, place, players: g.players.length, rounds: g.round });
  earn('gold', gold);
  const xp = recordRun({ wins: stats.wins, place, players: g.players.length, rounds: g.round });
  installMetaStyle(); // the store's stylesheet styles this strip (direct ?play links never opened the menu)
  return h('div', { class: 'go-reward' }, icon('coin'), h('b', { class: 'mono' }, `+${gold}`), h('span', { class: 'mini dim' }, 'GOLD'), icon('level', { color: '#7fd8ff' }), h('b', { class: 'mono' }, `+${xp}`), h('span', { class: 'mini dim' }, 'XP'));
}

export function gameOverScreen(parent: HTMLElement, g: Game, stats: RunStats, onAgain: () => void, onMenu: () => void) {
  const me = g.me;
  const place = me.alive ? 1 : me.place || 8;
  const titles = ['Champion of the Aether', 'Valiant Runner-up', 'Bronze Vanguard', 'Steadfast', 'Contender', 'Brave Challenger', 'Fallen Warden', 'Lesson Learned'];
  const live = g.units(me);
  const units = (live.length ? live : stats.team ?? []).slice().sort((a, b) => b.star - a.star || HEROES[b.hero].cost - HEROES[a.hero].cost).slice(0, 10);
  const top = place <= 4;
  const stat = (label: string, v: string | number) => h('div', { class: 'go-stat' }, h('b', { class: 'mono t2b' }, String(v)), h('span', { class: 'mini dim' }, label));
  const el = h('div', { class: 'gameover ' + (place === 1 ? 'first' : top ? 'top' : 'low') },
    h('div', { class: 'go-rays' }),
    h('div', { class: 'go-medal' }, icon(place === 1 ? 'crown' : top ? 'trophy' : 'skull', { scale: 3 })),
    h('div', { class: 'go-place' }, h('b', null, ordinal(place)), h('span', null, ' place')),
    h('div', { class: 'go-sub' }, titles[place - 1]),
    runRewardChip(g, stats, place),
    h('div', { class: 'go-card panel' },
      h('div', { class: 'go-stats' }, stat('ROUNDS', g.round), stat('WINS', stats.wins), stat('BEST STREAK', stats.bestStreak), stat(g.isDraft ? 'ASCENSIONS' : 'FUSIONS', stats.fusions)),
      units.length ? h('div', { class: 'sec-h mini' }, 'FINAL WARBAND') : null,
      units.length ? h('div', { class: 'go-team' }, units.map((u) => h('div', { class: 'go-u', style: `--hc:${HEROES[u.hero].color}` }, heroCanvas(u.hero, 28, 28), h('span', { class: 'ah-stars' }, '★'.repeat(u.star))))) : null),
    h('div', { class: 'go-actions' },
      h('button', { class: 'btn gold big', onclick: () => { sfx.play('click'); onAgain(); } }, icon('play', { color: '#3a1e08' }), h('b', null, 'Play again')),
      h('button', { class: 'btn big', onclick: () => { sfx.play('click'); onMenu(); } }, h('b', null, 'Main menu'))));
  parent.appendChild(el);
  requestAnimationFrame(() => el.classList.add('in'));
  sfx.play(place <= 4 ? 'victory' : 'defeat');
  return el;
}
