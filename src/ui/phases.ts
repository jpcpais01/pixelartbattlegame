/**
 * Full-screen phase moments: battle result banner, augment draft (with hero
 * targeting), game over, and the legendary cinematic title cards.
 */
import { h, clear, U, ordinal, p } from './core';
import { icon } from './icons';
import { heroCanvas } from './art';
import { HEROES, type HeroId } from '../data/heroes';
import { AUGS, TIER_INFO, type AugTier } from '../data/augments';
import type { Game, UnitInst } from '../game/game';
import type { Stage, VUnit } from '../view/stage';
import { Kind } from '../render/renderer';
import { sfx } from '../audio/sfx';
import { settings } from './settings';
import { hexc } from '../view/vfx';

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
}

export function resultBanner(parent: HTMLElement, r: RoundResult, onDone: () => void, fast: boolean) {
  const title = r.res === 'win' ? 'Victory' : r.res === 'loss' ? 'Defeat' : 'Draw';
  const total = r.income.base + r.income.interest + r.income.streak + r.income.win;
  const line = (label: string, v: number, cls = '') => v ? h('div', { class: 'inc ' + cls }, h('span', null, label), h('b', { class: 'mono' }, `+${v}`)) : null;
  const el = h('div', { class: `result ${r.res}` },
    h('div', { class: 'res-band' },
      h('div', { class: 'res-rays' }),
      h('div', { class: 'res-title' }, title.toUpperCase().split('').map((c, i) => h('span', { style: `animation-delay:${80 + i * 45}ms` }, c))),
      h('div', { class: 'res-sub' }, r.res === 'win'
        ? [h('span', null, 'You dealt '), h('b', { class: 'mono hot' }, String(r.dmgDealt)), h('span', null, ` to ${r.oppName}`)]
        : r.res === 'loss'
          ? [h('span', null, `${r.oppName} dealt `), h('b', { class: 'mono bad' }, String(r.dmgTaken)), h('span', null, ' to you')]
          : [h('span', null, 'Both sides take '), h('b', { class: 'mono' }, String(r.dmgTaken))])),
    h('div', { class: 'res-card panel' },
      h('div', { class: 'res-hp' }, icon('heart'), h('b', { class: 'mono' }, String(r.hpBefore)), h('span', { class: 'arrow' }, '→'), h('b', { class: 'mono ' + (r.dmgTaken ? 'bad' : '') }, String(Math.max(0, r.hpAfter))),
        r.streak >= 2 || r.streak <= -2 ? h('span', { class: 'res-streak ' + (r.streak > 0 ? 'win' : 'loss') }, icon(r.streak > 0 ? 'flame' : 'frost'), `${Math.abs(r.streak)} ${r.streak > 0 ? 'win' : 'loss'} streak`) : null),
      h('div', { class: 'res-inc' },
        h('div', { class: 'mini dim' }, 'NEXT ROUND INCOME'),
        line('Base', r.income.base), line('Interest', r.income.interest), line('Streak', r.income.streak, 'hot'), line('Win bonus', r.income.win, 'hot'),
        h('div', { class: 'inc total' }, h('span', null, 'Total'), h('b', { class: 'mono' }, icon('coin', { mini: true, color: '#ffc93a' }), `+${total}`)))),
    h('div', { class: 'tap mini' }, 'TAP TO CONTINUE'));
  parent.appendChild(el);
  sfx.play(r.res === 'win' ? 'victory' : r.res === 'loss' ? 'defeat' : 'chime');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    el.classList.add('out');
    setTimeout(() => { el.remove(); onDone(); }, 260);
  };
  requestAnimationFrame(() => el.classList.add('in'));
  setTimeout(() => el.addEventListener('pointerdown', finish), 450);
  setTimeout(finish, fast ? 900 : 3800);
}

// ------------------------------------------------------------------ augments
export interface AugHost {
  game: Game;
  stage: Stage;
  syncUnits(): void;
  floatText(t: string, at: { x: number; y: number } | null, cls?: string): void;
  done(applied?: boolean): void;
}

const TIER_ORDER: AugTier[] = ['bronze', 'silver', 'gold', 'prismatic', 'legendary'];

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
    const el = h('div', { class: `acard t-${a.tier}` + (deal ? ' deal' : ''), style: `--ac:${t.color};--ac2:${t.color2};animation-delay:${deal ? 120 + i * 110 : 0}ms`, onclick: () => this.pick(i) },
      h('div', { class: 'acard-foil' }),
      a.tier === 'legendary' ? h('div', { class: 'embers' }, Array.from({ length: 9 }, (_, k) => h('i', { style: `left:${8 + k * 11}%;animation-delay:${(k * 0.37) % 2}s;animation-duration:${1.8 + (k % 3) * 0.5}s` }))) : null,
      h('div', { class: 'acard-gem' }, icon(a.icon, { color: t.color, scale: 2 })),
      h('div', { class: 'acard-txt' },
        h('div', { class: 'acard-tier mini' }, t.name.toUpperCase()),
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
    const special = o.label !== 'Choose an Augment';
    this.el.append(
      h('div', { class: 'aug-scrim' }),
      h('div', { class: 'aug-head' + (special ? ' special' : ''), style: `--ac:${t.color};--ac2:${t.color2}` },
        h('div', { class: 'mini dim' }, `ROUND ${this.host.game.round} COMPLETE`),
        h('b', { class: 'aug-title' }, o.label),
        h('div', { class: 'aug-hint' }, 'Pick one. Each card can be rerolled once.')),
      h('div', { class: 'aug-cards' }, [0, 1, 2].map((i) => this.card(i, deal))),
      h('div', { class: 'aug-foot' }, h('button', { class: 'btn skip', onclick: () => this.skip() }, h('b', null, 'Skip'))));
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
    const list = [...board, ...bench];
    this.el.append(
      h('div', { class: 'aug-mini', style: `--ac:${t.color};--ac2:${t.color2}` },
        h('button', { class: 'btn icon-btn', 'aria-label': 'Back', onclick: () => { sfx.play('click'); this.renderPick(false); } }, icon('back')),
        h('span', { class: 'acard-gem sm' }, icon(a.icon, { color: t.color })),
        h('div', { class: 'aug-mini-t' }, h('b', null, a.name), h('span', { class: 'mini', style: `color:${t.color}` }, t.name.toUpperCase()))),
      h('div', { class: 'aug-pickbar panel' },
        h('div', { class: 'aug-q' }, h('b', null, 'Choose a hero'), h('span', { class: 'dim' }, ' — tap a portrait or a hero on the board')),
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
    if (u) this.apply(u);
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
    h('div', { class: 'go-card panel' },
      h('div', { class: 'go-stats' }, stat('ROUNDS', g.round), stat('WINS', stats.wins), stat('BEST STREAK', stats.bestStreak), stat('FUSIONS', stats.fusions), stat('AUGMENTS', stats.augments), stat('DAMAGE DEALT', stats.dealt)),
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

// ------------------------------------------------------------------ legendary title cards
export function legendaryTitle(parent: HTMLElement, name: string, sub: string, color: string, dur: number) {
  const words = name.toUpperCase().split(' ');
  // pick the biggest integer scale where the words fit in <= 2 lines
  const maxW = (Math.min(U.w, 420) - 16) / U.px; // in art px
  const cw = 7.2; // bold glyph advance at 1x incl. tracking + letter-spacing
  let scale = 4;
  let lines: string[] = [];
  for (; scale >= 2; scale--) {
    lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (t.length * cw * scale <= maxW) cur = t;
      else { if (cur) lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    if (lines.length <= 2 && lines.every((l) => l.length * cw * scale <= maxW)) break;
  }
  let k = 0;
  const el = h('div', { class: 'ltitle', style: `--lc:${color};--ls:${scale};--dur:${dur}s` },
    h('div', { class: 'lt-band' }, h('div', { class: 'lt-glow' }), h('div', { class: 'lt-scan' })),
    h('div', { class: 'lt-kicker mini' }, h('i'), 'LEGENDARY', h('i')),
    h('div', { class: 'lt-name' }, lines.map((l) => h('div', { class: 'lt-line' }, l.split('').map((c) => h('span', { style: `animation-delay:${180 + (k++) * 28}ms` }, c === ' ' ? ' ' : c))))),
    h('div', { class: 'lt-sub' }, h('i'), h('span', null, sub), h('i')));
  parent.appendChild(el);
  // safety net: measured overflow steps the scale down
  const nm = el.querySelector('.lt-name') as HTMLElement;
  while (scale > 1 && nm.scrollWidth > (Math.min(U.w, 420) - 8)) { scale--; el.style.setProperty('--ls', String(scale)); }
  setTimeout(() => el.classList.add('out'), Math.max(600, dur * 1000 - 380));
  setTimeout(() => el.remove(), dur * 1000 + 50);
  void p;
  void TIER_ORDER;
}
