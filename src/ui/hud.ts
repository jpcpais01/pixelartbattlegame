/**
 * In-game HUD: top bar, synergy + standings rails, shop dock, drag & drop
 * between shop / bench / board, fusion + level feedback, battle overlay.
 */
import { h, U, clear, clamp } from './core';
import { icon } from './icons';
import { heroCanvas } from './art';
import { HEROES, type HeroId } from '../data/heroes';
import { CLASSES, CLASS_IDS, BREAKS, tierFor, type ClassId } from '../data/classes';
import { MODES, type Game, type UnitInst } from '../game/game';
import type { Stage, VUnit } from '../view/stage';
import { hexX, hexZ, benchX, BENCH_Z, COLS } from '../sim/hex';
import { sfx } from '../audio/sfx';
import { Kind } from '../render/renderer';
import { commonFx } from '../view/fx/common';
import { settings } from './settings';
import type { Sheets } from './sheets';

export interface HudHost {
  stage: Stage;
  game: Game;
  sheets: Sheets;
  fight(): void;
  openPause(): void;
  speed: number;
  setSpeed(s: number): void;
  fast: boolean;
}

const COST_COL = ['#9aa7bd', '#4fd189', '#3fa2ff', '#c46bff', '#ffb02e'];
export const costColor = (c: number) => COST_COL[c - 1] ?? '#ffffff';

type Drag =
  | { kind: 'unit'; inst: UnitInst; v: VUnit; x0: number; y0: number; t0: number; active: boolean; id: number; ghost?: HTMLElement | null }
  | { kind: 'shop'; slot: number; hero: HeroId; x0: number; y0: number; t0: number; active: boolean; id: number; el: HTMLElement; ghost: HTMLElement | null; v: VUnit; hold: number };

export class Hud {
  root: HTMLElement;
  private top!: HTMLElement;
  private traits!: HTMLElement;
  private stand!: HTMLElement;
  private dock!: HTMLElement;
  private shopEl!: HTMLElement;
  private econ!: HTMLElement;
  private fightBtn!: HTMLElement;
  private toastEl!: HTMLElement;
  private battleBar!: HTMLElement;
  private fx!: HTMLElement;
  private vus = new Map<number, VUnit>();
  private drag: Drag | null = null;
  private shopKey = '';
  private fusionSeen = 0;
  private lastLevel = 1;
  private goldShown = 0;
  private hpShown = 100;
  private dirty = true;
  timeLeft = 30;
  private timerMax = 30;
  private unsub: () => void;
  private pendingSpawn: number[] = [];
  mode: 'plan' | 'battle' | 'idle' = 'plan';

  constructor(public host: HudHost, parent: HTMLElement) {
    this.root = h('div', { class: 'hud plan' });
    parent.appendChild(this.root);
    this.build();
    const g = host.game;
    this.fusionSeen = g.fusions.length;
    this.lastLevel = g.me.level;
    this.goldShown = g.me.gold;
    this.hpShown = g.me.hp;
    const l = () => { this.dirty = true; };
    g.listeners.add(l);
    this.unsub = () => g.listeners.delete(l);
    const cv = host.stage.r.canvas;
    this.onCanvasDown = this.onCanvasDown.bind(this);
    this.onMove = this.onMove.bind(this);
    this.onUp = this.onUp.bind(this);
    cv.addEventListener('pointerdown', this.onCanvasDown);
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);
  }

  destroy() {
    this.unsub();
    const cv = this.host.stage.r.canvas;
    cv.removeEventListener('pointerdown', this.onCanvasDown);
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerup', this.onUp);
    removeEventListener('pointercancel', this.onUp);
    this.root.remove();
    this.host.stage.planUnits = [];
    this.host.stage.benchUnits = [];
    this.host.stage.showGrid = false;
  }

  get game() { return this.host.game; }
  get stage() { return this.host.stage; }

  // ------------------------------------------------------------------ layout metrics (art px)
  /** HUD heights (art px, without safe areas) used for stage.reserve */
  metrics() {
    const W = Math.min(U.w, 420);
    const cardW = Math.floor((W - 10 - 4 * 3) / 5);
    const cardH = Math.round(cardW * 1.36);
    const dockH = 4 + 24 + 4 + cardH + 6;
    return { W, cardW, cardH, dockH, topH: 30, tabH: 15 };
  }

  reserveFor(mode: 'plan' | 'battle' | 'idle') {
    const m = this.metrics();
    const top = (m.topH + 4) * U.px + U.safe.top;
    if (mode === 'battle') return { top: top + 6 * U.px, bottom: 30 * U.px + U.safe.bottom };
    return { top, bottom: (m.dockH + m.tabH + 2) * U.px + U.safe.bottom };
  }

  // ------------------------------------------------------------------ build
  private build() {
    const r = this.root;
    clear(r);
    const m = this.metrics();
    r.style.setProperty('--cw', String(m.cardW));
    r.style.setProperty('--ch', String(m.cardH));
    r.style.setProperty('--dw', String(m.W));
    this.top = h('div', { class: 'topbar' });
    this.traits = h('div', { class: 'rail traits' });
    this.stand = h('div', { class: 'rail stand', onclick: () => { sfx.play('click'); this.host.sheets.standings(); } });
    this.econ = h('div', { class: 'econ' });
    this.shopEl = h('div', { class: 'shop' });
    this.fightBtn = h('button', { class: 'fight', onclick: () => this.fightClick() },
      h('span', { class: 'fight-in' }, icon('fight', { scale: 1 }), h('b', null, 'FIGHT'), h('span', { class: 'secs mono' }, '')),
      h('span', { class: 'fight-bar' }, h('i')));
    this.dock = h('div', { class: 'dock' },
      this.fightBtn,
      h('div', { class: 'dock-body panel' }, this.econ, this.shopEl, h('div', { class: 'sellzone' }, h('div', { class: 'sell-in' }, icon('sell', { scale: 2 }), h('b', { class: 't2' }, 'SELL'), h('span', { class: 'sellv' }, '')))));
    this.toastEl = h('div', { class: 'toasts' });
    this.battleBar = h('div', { class: 'battlebar' });
    this.fx = h('div', { class: 'fxlayer' });
    r.append(this.top, this.traits, this.stand, this.dock, this.battleBar, this.toastEl, this.fx);
    this.shopKey = '';
    this.dirty = true;
  }

  relayout() {
    this.build();
    this.render();
  }

  setMode(mode: 'plan' | 'battle' | 'idle') {
    this.mode = mode;
    this.root.classList.toggle('plan', mode === 'plan');
    this.root.classList.toggle('battle', mode === 'battle');
    this.root.classList.toggle('idle', mode === 'idle');
    if (mode !== 'plan') this.cancelDrag();
    this.dirty = true;
  }

  startTimer() {
    const t = this.host.fast ? 600 : settings.planTime;
    this.timerMax = t || 0;
    this.timeLeft = t || 0;
  }

  // ------------------------------------------------------------------ per-frame
  update(dt: number) {
    const g = this.game, me = g.me;
    if (this.mode === 'plan' && this.timerMax > 0 && !this.host.sheets.isOpen()) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0 && !this.drag?.active) { this.timeLeft = 0; this.host.fight(); return; }
    }
    // fusion events
    while (this.fusionSeen < g.fusions.length) this.celebrateFusion(g.fusions[this.fusionSeen++]);
    if (me.level !== this.lastLevel) {
      if (me.level > this.lastLevel) this.levelUp();
      this.lastLevel = me.level;
    }
    if (this.dirty) { this.dirty = false; this.render(); }
    // tickers
    this.goldShown += (me.gold - this.goldShown) * Math.min(1, dt * 12);
    if (Math.abs(me.gold - this.goldShown) < 0.5) this.goldShown = me.gold;
    this.hpShown += (me.hp - this.hpShown) * Math.min(1, dt * 6);
    if (Math.abs(me.hp - this.hpShown) < 0.5) this.hpShown = me.hp;
    const gv = this.root.querySelector('.gold-v');
    if (gv) gv.textContent = String(Math.round(this.goldShown));
    const hv = this.root.querySelector('.hp-v');
    if (hv) hv.textContent = String(Math.max(0, Math.round(this.hpShown)));
    // timer
    if (this.mode === 'plan') {
      const secs = this.fightBtn.querySelector('.secs')!;
      const s = Math.ceil(this.timeLeft);
      secs.textContent = this.timerMax > 0 && this.timerMax < 600 ? String(s) : '';
      const f = this.timerMax > 0 && this.timerMax < 600 ? clamp(this.timeLeft / this.timerMax, 0, 1) : 1;
      (this.fightBtn.querySelector('.fight-bar i') as HTMLElement).style.width = `${(f * 100).toFixed(1)}%`;
      this.fightBtn.classList.toggle('urgent', this.timerMax > 0 && this.timerMax < 600 && this.timeLeft < 6);
    }
    if (this.mode === 'battle') this.renderBattleCounts();
    this.syncUnits(dt);
  }

  /** world unit views for the plan board + bench */
  syncUnits(dt = 0) {
    const g = this.game, me = g.me, st = this.stage;
    const plan: VUnit[] = [], bench: VUnit[] = [];
    const seen = new Set<number>();
    me.board.forEach((u, i) => {
      if (!u) return;
      const v = this.vunit(u, dt);
      seen.add(u.uid);
      if (!(this.drag?.active && this.drag.kind === 'unit' && this.drag.v === v)) {
        v.x = hexX(i % COLS, 4 + Math.floor(i / COLS));
        v.z = hexZ(4 + Math.floor(i / COLS));
        v.y = 0;
      }
      plan.push(v);
    });
    me.bench.forEach((u, i) => {
      if (!u) return;
      const v = this.vunit(u, dt);
      seen.add(u.uid);
      if (!(this.drag?.active && this.drag.kind === 'unit' && this.drag.v === v)) {
        v.x = benchX(i);
        v.z = BENCH_Z;
        v.y = 0;
      }
      bench.push(v);
    });
    for (const k of [...this.vus.keys()]) if (!seen.has(k)) this.vus.delete(k);
    if (this.drag?.active && this.drag.kind === 'shop' && this.drag.v.alpha > 0) plan.push(this.drag.v);
    // the dragged unit draws last (on top)
    if (this.drag?.active && this.drag.kind === 'unit') {
      const v = this.drag.v;
      const a = plan.indexOf(v), b = bench.indexOf(v);
      if (a >= 0) { plan.splice(a, 1); plan.push(v); }
      if (b >= 0) { bench.splice(b, 1); plan.push(v); }
    }
    st.planUnits = plan;
    st.benchUnits = bench;
    if (this.pendingSpawn.length) {
      const ids = this.pendingSpawn;
      this.pendingSpawn = [];
      for (const id of ids) if (seen.has(id)) commonFx.spawn(st.ctx(), id, 0);
    }
  }

  private vunit(u: UnitInst, dt: number): VUnit {
    let v = this.vus.get(u.uid);
    if (!v) {
      v = {
        key: u.uid, hero: u.hero, star: u.star, team: 0, x: 0, z: 0, y: 0, fx: 0.45, fz: 0.9, anim: 'idle', animT: 0, flash: 0, tint: [1, 1, 1], alpha: 1,
        bars: false, hp: 1, maxHp: 1, shield: 0, mana: 0, maxMana: 1, special: 0, specialReady: false, dead: false, augs: 0,
      };
      this.vus.set(u.uid, v);
    }
    v.star = u.star;
    v.augs = u.augments.length;
    v.animT = (this.stage.time * 1.1 + ((u.uid * 0.37) % 1)) % 1;
    v.flash = Math.max(0, v.flash - dt * 2.5);
    return v;
  }

  // ------------------------------------------------------------------ render
  render() {
    this.renderTop();
    if (this.mode !== 'battle') {
      this.renderTraits();
      this.renderStandings();
      this.renderEcon();
      this.renderShop();
    } else this.renderBattleBar();
  }

  private renderTop() {
    const g = this.game, me = g.me;
    const t = this.top;
    clear(t);
    const fixed = g.fixedTier();
    if (this.mode === 'battle') {
      const opp = g.players[g.battleOpp];
      t.append(
        h('div', { class: 'vs' },
          h('div', { class: 'vs-side me' }, h('span', { class: 'sw', style: `background:${me.color}` }), h('b', { class: 'vs-name' }, 'You'), h('span', { class: 'vs-n mono', 'data-team': '0' }, '')),
          h('div', { class: 'vs-mid' }, h('span', { class: 'mini dim' }, `ROUND ${g.round}`), h('b', { class: 'vs-x' }, 'VS')),
          h('div', { class: 'vs-side opp' }, h('span', { class: 'vs-n mono', 'data-team': '1' }, ''), h('b', { class: 'vs-name' }, opp?.name ?? 'Ghost'), h('span', { class: 'sw', style: `background:${opp?.color ?? '#888'}` }))),
      );
      return;
    }
    t.append(
      h('button', { class: 'btn icon-btn', 'aria-label': 'Menu', onclick: () => { sfx.play('click'); this.host.openPause(); } }, icon('gear')),
      h('div', { class: 'round' },
        h('b', { class: 'round-n' }, `Round ${g.round}`),
        h('span', { class: 'round-sub mini' + (fixed ? ' hot' : '') }, fixed ? fixed.label.toUpperCase() : this.mode === 'plan' ? 'PLANNING' : '')),
      h('div', { class: 'stats' },
        me.streak <= -2 || me.streak >= 2 ? h('div', { class: 'streak ' + (me.streak > 0 ? 'win' : 'loss') }, icon(me.streak > 0 ? 'flame' : 'frost'), h('b', { class: 'mono' }, String(Math.abs(me.streak)))) : null,
        h('div', { class: 'hp chip' }, icon('heart'), h('b', { class: 'hp-v mono' }, String(Math.round(this.hpShown))))),
    );
  }

  private renderTraits() {
    const counts = this.game.classCountsOf(this.game.me);
    const list = CLASS_IDS.map((c) => ({ c, n: counts[c], t: tierFor(counts[c]) }))
      .filter((x) => x.n > 0)
      .sort((a, b) => b.t - a.t || b.n - a.n);
    clear(this.traits);
    for (const { c, n, t } of list) {
      const d = CLASSES[c];
      const next = BREAKS.find((b) => b > n);
      const row = h('button', { class: 'trait' + (t >= 0 ? ' on' : '') + (t >= 2 ? ' hi' : '') + (t >= 3 ? ' max' : ''), style: `--cc:${d.color}`, onclick: () => { sfx.play('click'); this.host.sheets.classInfo(c); } },
        h('span', { class: 'hexb' }, icon(d.icon, { color: t >= 0 ? d.color : '#6e6496' })),
        h('span', { class: 'tr-body' },
          h('span', { class: 'tr-top' }, h('b', { class: 'tr-n mono' }, String(n)), h('span', { class: 'tr-name' }, d.name)),
          h('span', { class: 'pips' }, BREAKS.map((b, i) => h('i', { class: n >= b ? 'f' + (i === t ? ' cur' : '') : '' }))),
          next ? null : null));
      this.traits.appendChild(row);
    }
    if (!list.length) this.traits.appendChild(h('div', { class: 'trait-empty mini dim' }, 'PLACE HEROES', h('br'), 'TO FORM SYNERGIES'));
  }

  private renderStandings() {
    const g = this.game;
    clear(this.stand);
    const st = g.standings();
    for (const pl of st) {
      const f = Math.max(0, pl.hp) / 100;
      this.stand.appendChild(h('div', { class: 'srow' + (pl.id === 0 ? ' me' : '') + (pl.alive ? '' : ' dead') },
        h('span', { class: 'sav', style: `--pc:${pl.color}` }, pl.alive ? h('span', { class: 'mini' }, pl.name.slice(0, 1).toUpperCase()) : icon('skull', { mini: false, cls: 'sk' })),
        h('span', { class: 'sbar' }, h('i', { style: `width:${Math.round(f * 100)}%` })),
        h('b', { class: 'shp mono' }, pl.alive ? String(pl.hp) : '')));
    }
  }

  private renderEcon() {
    const g = this.game, me = g.me;
    const need = g.xpToNext(me);
    const maxed = me.level >= g.maxLevel;
    const onBoard = g.boardCount(me);
    const interest = g.interest(me);
    clear(this.econ);
    this.econ.append(
      h('button', { class: 'btn ebtn xpb' + (me.gold < 4 || maxed ? ' off' : ''), onclick: () => this.buyXp() },
        icon('xp'), h('span', { class: 'eb-t' }, h('b', null, 'XP'), h('span', { class: 'cost mono' }, icon('coin', { mini: true, color: '#ffc93a' }), '4'))),
      h('div', { class: 'lvl' },
        h('div', { class: 'lvl-top' },
          h('b', { class: 'lvl-n' }, `Lv ${me.level}`),
          h('span', { class: 'units mono' + (onBoard < me.level && me.bench.some(Boolean) ? ' warn' : '') }, icon('unit', { mini: false, cls: 'u-ic' }), `${onBoard}/${me.level}`)),
        h('div', { class: 'xpbar' }, h('i', { style: `width:${maxed ? 100 : Math.round((me.xp / Math.max(1, need)) * 100)}%` }), h('span', { class: 'mini' }, maxed ? 'MAX' : `${me.xp}/${need}`))),
      h('div', { class: 'goldbox' },
        h('div', { class: 'gold-main' }, icon('coin'), h('b', { class: 'gold-v t2b' }, String(Math.round(this.goldShown)))),
        h('div', { class: 'interest', title: 'Interest' }, [0, 1, 2, 3, 4].map((i) => h('i', { class: i < interest ? 'f' : '' })))),
      h('button', { class: 'btn ebtn rr' + (me.gold < 2 ? ' off' : ''), onclick: () => this.reroll() },
        icon('reroll'), h('span', { class: 'eb-t' }, h('b', null, 'Roll'), h('span', { class: 'cost mono' }, icon('coin', { mini: true, color: '#ffc93a' }), '2'))),
      h('button', { class: 'btn ebtn lockb' + (me.locked ? ' on' : ''), 'aria-label': 'Lock shop', onclick: () => { me.locked = !me.locked; sfx.play('click', 1, me.locked ? 0.8 : 1.1); g.changed(); } }, icon(me.locked ? 'lock' : 'unlock')),
    );
  }

  private renderShop() {
    const g = this.game, me = g.me;
    const key = me.shop.join(',') + '|' + U.k;
    const m = this.metrics();
    if (key !== this.shopKey) {
      this.shopKey = key;
      clear(this.shopEl);
      me.shop.forEach((hero, i) => {
        if (!hero) { this.shopEl.appendChild(h('div', { class: 'card empty' })); return; }
        const d = HEROES[hero];
        const port = heroCanvas(hero, m.cardW - 4, m.cardH - 4 - 21);
        const el = h('div', { class: `card c${d.cost}`, 'data-slot': String(i), style: `--tc:${costColor(d.cost)};--hc:${d.color}` },
          h('div', { class: 'card-art' }, port, h('span', { class: 'card-cls' }, d.classes.map((c) => icon(CLASSES[c].icon, { mini: true, color: CLASSES[c].color })))),
          h('div', { class: 'card-copies' }),
          h('div', { class: 'card-foot' },
            h('span', { class: 'card-name' }, d.name),
            h('span', { class: 'card-cost mono' }, icon('coin', { mini: true, color: '#ffc93a' }), String(d.cost))),
          h('div', { class: 'card-shine' }));
        el.addEventListener('pointerdown', (e) => this.onCardDown(e, i, el));
        this.shopEl.appendChild(el);
      });
    }
    // live state: affordability + copies
    const owned = g.units(me);
    this.shopEl.querySelectorAll<HTMLElement>('.card[data-slot]').forEach((el) => {
      const i = Number(el.dataset.slot);
      const hero = me.shop[i];
      if (!hero) return;
      const c1 = owned.filter((u) => u.hero === hero && u.star === 1).length;
      const c2 = owned.filter((u) => u.hero === hero && u.star === 2).length;
      el.classList.toggle('poor', me.gold < HEROES[hero].cost);
      el.classList.toggle('fuse', c1 >= 2);
      const cp = el.querySelector('.card-copies')!;
      clear(cp);
      if (c1 > 0 || c2 > 0) {
        cp.append(h('span', { class: 'copies' }, [0, 1].map((k) => h('i', { class: k < c1 ? 'f' : '' })), c1 >= 2 ? h('b', { class: 'mini' }, c2 >= 2 ? '★★★' : '★★') : null));
      }
    });
  }

  private renderBattleBar() {
    clear(this.battleBar);
    const counts = this.game.classCountsOf(this.game.me);
    const act = CLASS_IDS.filter((c) => tierFor(counts[c]) >= 0).sort((a, b) => tierFor(counts[b]) - tierFor(counts[a]));
    this.battleBar.append(
      h('div', { class: 'bb-traits' }, act.map((c) => h('span', { class: 'bb-t', style: `--cc:${CLASSES[c].color}` }, icon(CLASSES[c].icon, { color: CLASSES[c].color }), h('b', { class: 'mono' }, String(counts[c]))))),
      h('button', { class: 'btn speed', onclick: () => { sfx.play('click'); this.host.setSpeed(this.host.speed === 1 ? 2 : 1); this.renderBattleBar(); } }, icon('speed'), h('b', { class: 'mono' }, `${this.host.speed}x`)),
    );
  }

  private renderBattleCounts() {
    const b = this.stage.battle;
    if (!b) return;
    for (const team of [0, 1]) {
      const el = this.top.querySelector(`.vs-n[data-team="${team}"]`);
      if (!el) continue;
      const alive = b.units.filter((u) => u.team === team && u.alive).length;
      const tot = b.units.filter((u) => u.team === team).length;
      const s = `${alive}/${tot}`;
      if (el.textContent !== s) el.textContent = s;
    }
  }

  // ------------------------------------------------------------------ actions
  private fightClick() {
    if (this.mode !== 'plan') return;
    sfx.play('click');
    this.host.fight();
  }

  private buyXp() {
    const g = this.game;
    if (g.me.level >= g.maxLevel) { this.toast('Max level reached'); return; }
    if (!g.buyXp(g.me)) { this.toast('Not enough gold', 'bad'); sfx.play('click', 0.6, 0.6); return; }
    sfx.play('coin', 0.7, 1.2);
    this.pulse('.xpbar');
  }

  private reroll() {
    const g = this.game;
    if (!g.reroll(g.me)) { this.toast('Not enough gold', 'bad'); sfx.play('click', 0.6, 0.6); return; }
    g.me.locked = false;
    sfx.play('reroll');
    this.shopKey = '';
    this.render();
    this.shopEl.querySelectorAll('.card').forEach((c, i) => {
      (c as HTMLElement).style.animationDelay = `${i * 35}ms`;
      c.classList.add('deal');
    });
  }

  buy(slot: number, to?: { board?: number; bench?: number }): UnitInst | null {
    const g = this.game, me = g.me;
    const hero = me.shop[slot];
    if (!hero) return null;
    if (me.gold < HEROES[hero].cost) { this.toast('Not enough gold', 'bad'); this.shake(slot); sfx.play('click', 0.6, 0.6); return null; }
    const before = g.fusions.length;
    const u = g.buy(me, slot);
    if (!u) { this.toast('Bench is full', 'bad'); this.shake(slot); sfx.play('click', 0.6, 0.6); return null; }
    sfx.play('buy');
    const fused = g.fusions.length > before;
    if (!fused && to) {
      if (to.board !== undefined) {
        if (!g.move(me, u, { board: to.board })) this.toast(`Board is full (${g.boardCount(me)}/${me.level})`, 'bad');
      } else if (to.bench !== undefined) g.move(me, u, { bench: to.bench });
    }
    if (!fused) this.pendingSpawn.push(u.uid);
    return u;
  }

  sellUnit(u: UnitInst) {
    const g = this.game;
    const v = g.sellValue(u);
    const view = this.vus.get(u.uid);
    const at = view ? this.stage.screenOf(view.x, view.z, 1) : null;
    g.sell(g.me, u);
    sfx.play('sell');
    setTimeout(() => sfx.play('coin', 0.8), 90);
    this.floatText(`+${v}`, at, 'goldf');
  }

  // ------------------------------------------------------------------ feedback
  toast(msg: string, kind: 'bad' | 'good' | '' = '') {
    const t = h('div', { class: 'toast ' + kind }, msg);
    this.toastEl.appendChild(t);
    while (this.toastEl.children.length > 2) this.toastEl.firstChild!.remove();
    setTimeout(() => t.classList.add('out'), 1500);
    setTimeout(() => t.remove(), 1900);
  }

  private shake(slot: number) {
    const el = this.shopEl.querySelector(`.card[data-slot="${slot}"]`);
    if (!el) return;
    el.classList.remove('nope');
    void (el as HTMLElement).offsetWidth;
    el.classList.add('nope');
  }

  private pulse(sel: string) {
    const el = this.root.querySelector(sel) as HTMLElement | null;
    if (!el) return;
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
  }

  floatText(text: string, at: { x: number; y: number } | null, cls = '') {
    const pos = at ? { ...at } : { x: innerWidth / 2, y: innerHeight * 0.6 };
    const m = 30 * U.px;
    pos.x = clamp(pos.x, m, innerWidth - m);
    const el = h('div', { class: 'float ' + cls, style: `left:${Math.round(pos.x)}px;top:${Math.round(pos.y)}px` }, text);
    this.fx.appendChild(el);
    setTimeout(() => el.remove(), 1200);
  }

  private celebrateFusion(f: { uid: number; star: number; hero: HeroId }) {
    sfx.play('fuse');
    // find it next frame (after sync)
    requestAnimationFrame(() => {
      const v = this.vus.get(f.uid) ?? [...this.stage.planUnits, ...this.stage.benchUnits].find((u) => u.key === f.uid);
      const col = f.star === 3 ? [0.6, 1, 1] as [number, number, number] : [1, 0.85, 0.35] as [number, number, number];
      if (v) {
        v.flash = 1.4;
        const vfx = this.stage.vfx;
        vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: v.x, z: v.z, y: 0.02, w: (k) => 10 + 50 * (1 - (1 - k) * (1 - k)), p1: 0.2, p2: (k) => k * k, col: [1, 1, 1], col2: col, life: 0.55, inten: 2 });
        vfx.shape({ kind: Kind.Beam, x: v.x, z: v.z + 0.01, y: 2.2, w: 90, h: (k) => 16 * (1 - k), rot: Math.PI / 2, col: [1, 1, 0.9], col2: col, p2: 0.4, life: 0.45, inten: 2 });
        vfx.burst({ x: v.x, z: v.z, y: 0.4, n: 34, speed: [0.4, 2.2], up: [1.5, 4], life: [0.5, 1], size: [1, 2], colors: [[1, 1, 1], col, [1, 0.6, 0.2]], kind: 'star', gravity: 4, drag: 1.5, inten: 2 });
        vfx.light({ x: v.x, z: v.z, y: 0.8, col, r: 3, i: 2, life: 0.6 });
        this.stage.director.flash([1, 0.95, 0.8], settings.reducedFx ? 0.1 : 0.25, 0.25);
        const s = this.stage.screenOf(v.x, v.z, 1.9);
        this.floatText('★'.repeat(f.star), s, f.star === 3 ? 'star3' : 'star2');
      }
      this.toast(`${HEROES[f.hero].name} fused to ${f.star}★`, 'good');
    });
  }

  private levelUp() {
    sfx.play('levelup');
    this.pulse('.lvl');
    this.toast(`Level ${this.game.me.level} — ${this.game.me.level} heroes on the field`, 'good');
  }

  // ------------------------------------------------------------------ drag & drop
  private dockRect() {
    return (this.dock.querySelector('.dock-body') as HTMLElement).getBoundingClientRect();
  }
  private overDock(x: number, y: number) {
    const r = this.dockRect();
    return y >= r.top - 6 && x >= r.left - 20 && x <= r.right + 20;
  }

  private onCanvasDown(e: PointerEvent) {
    if (this.mode !== 'plan' || this.drag || this.host.sheets.isOpen()) return;
    sfx.unlock();
    const st = this.stage;
    const v = st.unitAt(e.clientX, e.clientY, [...st.planUnits, ...st.benchUnits]);
    if (!v) return;
    const inst = this.game.units(this.game.me).find((u) => u.uid === v.key);
    if (!inst) return;
    this.drag = { kind: 'unit', inst, v, x0: e.clientX, y0: e.clientY, t0: performance.now(), active: false, id: e.pointerId };
  }

  private onCardDown(e: PointerEvent, slot: number, el: HTMLElement) {
    if (this.mode !== 'plan' || this.drag) return;
    sfx.unlock();
    e.preventDefault();
    const hero = this.game.me.shop[slot];
    if (!hero) return;
    const v: VUnit = {
      key: 900000 + slot, hero, star: 1, team: 0, x: 0, z: 0, y: 0.3, fx: 0.45, fz: 0.9, anim: 'idle', animT: 0, flash: 0, tint: [1, 1, 1], alpha: 0,
      bars: false, hp: 1, maxHp: 1, shield: 0, mana: 0, maxMana: 1, special: 0, specialReady: false, dead: false, augs: 0, lifted: true,
    };
    el.classList.add('press');
    const d: Drag = { kind: 'shop', slot, hero, x0: e.clientX, y0: e.clientY, t0: performance.now(), active: false, id: e.pointerId, el, ghost: null, v, hold: 0 };
    d.hold = window.setTimeout(() => {
      if (this.drag === d && !d.active) {
        // long press: info
        el.classList.remove('press');
        this.drag = null;
        sfx.play('click');
        this.host.sheets.heroInfo(hero, { shopSlot: slot });
      }
    }, 420);
    this.drag = d;
  }

  private onMove(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dist = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
    if (!d.active) {
      if (dist < 7) return;
      d.active = true;
      if (d.kind === 'shop') {
        clearTimeout(d.hold);
        d.el.classList.add('lifted');
        const m = this.metrics();
        d.ghost = h('div', { class: `ghost c${HEROES[d.hero].cost}`, style: `--tc:${costColor(HEROES[d.hero].cost)}` }, heroCanvas(d.hero, m.cardW - 4, m.cardW - 4));
        this.fx.appendChild(d.ghost);
      } else {
        d.v.lifted = true;
        this.root.classList.add('dragging-unit');
        const m = this.metrics();
        d.ghost = h('div', { class: `ghost hide c${HEROES[d.inst.hero].cost}` }, heroCanvas(d.inst.hero, m.cardW - 4, m.cardW - 4));
        this.fx.appendChild(d.ghost);
        const val = this.game.sellValue(d.inst);
        const sv = this.root.querySelector('.sellv');
        if (sv) { clear(sv); sv.append(icon('coin'), h('b', { class: 't2b' }, `+${val}`)); }
        sfx.play('click', 0.5, 1.3);
      }
      this.stage.showGrid = true;
    }
    const st = this.stage;
    const pk = st.pick(e.clientX, e.clientY);
    const overDock = this.overDock(e.clientX, e.clientY);
    st.highlight = null;
    st.benchHighlight = -1;
    if (!overDock) {
      if (pk.board && pk.board.row >= 4) st.highlight = { ...pk.board, ok: this.canPlace(d, (pk.board.row - 4) * COLS + pk.board.col) };
      else if (pk.bench !== undefined) st.benchHighlight = pk.bench;
    }
    if (d.kind === 'unit') {
      d.v.x = pk.wx;
      d.v.z = pk.wz + 0.25;
      d.v.y = 0.35;
      d.v.alpha = overDock ? 0 : 1;
      this.root.classList.toggle('sell-hot', overDock);
      if (d.ghost) {
        d.ghost.style.transform = `translate(${Math.round(e.clientX)}px, ${Math.round(e.clientY)}px)`;
        d.ghost.classList.toggle('hide', !overDock);
      }
    } else {
      const inWorld = !overDock;
      d.v.alpha = inWorld ? 0.85 : 0;
      d.v.x = pk.wx;
      d.v.z = pk.wz + 0.25;
      if (d.ghost) {
        d.ghost.style.transform = `translate(${Math.round(e.clientX)}px, ${Math.round(e.clientY)}px)`;
        d.ghost.classList.toggle('hide', inWorld);
      }
    }
  }

  private canPlace(d: Drag, idx: number) {
    const me = this.game.me;
    const occupant = me.board[idx];
    if (d.kind === 'unit') {
      if (me.board.includes(d.inst)) return true;
      return !!occupant || this.game.boardCount(me) < me.level;
    }
    return !occupant ? this.game.boardCount(me) < me.level : true;
  }

  private onUp(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    const st = this.stage;
    st.showGrid = false;
    st.highlight = null;
    st.benchHighlight = -1;
    this.root.classList.remove('dragging-unit', 'sell-hot');
    const g = this.game, me = g.me;
    if (d.kind === 'shop') {
      clearTimeout(d.hold);
      d.el.classList.remove('press', 'lifted');
      d.ghost?.remove();
      if (!d.active) {
        if (performance.now() - d.t0 < 420) this.buy(d.slot);
        return;
      }
      if (this.overDock(e.clientX, e.clientY)) return;
      const pk = st.pick(e.clientX, e.clientY);
      if (pk.board && pk.board.row >= 4) this.buy(d.slot, { board: (pk.board.row - 4) * COLS + pk.board.col });
      else if (pk.bench !== undefined) this.buy(d.slot, me.bench[pk.bench] ? undefined : { bench: pk.bench });
      else this.buy(d.slot);
      return;
    }
    // unit
    d.v.lifted = false;
    d.v.alpha = 1;
    d.ghost?.remove();
    if (!d.active) {
      sfx.play('click');
      this.host.sheets.unitInfo(d.inst);
      return;
    }
    if (this.overDock(e.clientX, e.clientY)) { this.sellUnit(d.inst); return; }
    const pk = st.pick(e.clientX, e.clientY);
    let ok = false;
    if (pk.board && pk.board.row >= 4) {
      ok = g.move(me, d.inst, { board: (pk.board.row - 4) * COLS + pk.board.col });
      if (!ok) this.toast(`Board is full (${g.boardCount(me)}/${me.level}) — level up`, 'bad');
    } else if (pk.bench !== undefined) ok = g.move(me, d.inst, { bench: pk.bench });
    if (ok) sfx.play('place');
    this.syncUnits();
  }

  cancelDrag() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    if (d.kind === 'shop') { clearTimeout(d.hold); d.el.classList.remove('press', 'lifted'); d.ghost?.remove(); }
    else { d.v.lifted = false; d.v.alpha = 1; d.ghost?.remove(); }
    this.stage.showGrid = false;
    this.stage.highlight = null;
    this.stage.benchHighlight = -1;
    this.root.classList.remove('dragging-unit', 'sell-hot');
  }

  /** for tests / automation */
  debugState() {
    const g = this.game;
    return { round: g.round, phase: g.phase, gold: g.me.gold, level: g.me.level, board: g.boardCount(g.me), bench: g.me.bench.filter(Boolean).length, mode: this.mode, maxLevel: MODES[g.mode].maxLevel };
  }
}

export type { ClassId };
