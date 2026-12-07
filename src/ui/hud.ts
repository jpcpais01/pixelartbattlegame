/**
 * In-game HUD.
 *
 * Plan:   slim top strip (menu · round timeline · health), compact synergy and
 *         standings rails, and one dock: level/XP · gold · roll · lock over the
 *         shop, with FIGHT as the single primary action above it.
 * Battle: almost nothing: a tiny alive-count pill and the speed toggle.
 *
 * Interaction: tap a card to recruit (it walks onto the board if there is
 * room), drag cards or heroes anywhere, tap a hero to select it and tap a
 * cell to move it, long-press for details. Undo covers buys, sells, moves
 * and XP within the planning phase.
 */
import { h, U, clear, clamp, append, fit } from './core';
import { icon } from './icons';
import { heroCanvas } from './art';
import { ensureTex } from '../render/sprites';
import { HEROES, type HeroId } from '../data/heroes';
import { CLASSES, CLASS_IDS, BREAKS, tierFor, type ClassId } from '../data/classes';
import { TIER_INFO, AUGS } from '../data/augments';
import { ELEMENTS } from '../data/elements';
import { MODES, type Game, type UnitInst } from '../game/game';
import type { Stage, VUnit } from '../view/stage';
import { hexX, hexZ, benchX, BENCH_Z, COLS } from '../sim/hex';
import { sfx } from '../audio/sfx';
import { Kind } from '../render/renderer';
import { commonFx } from '../view/fx/common';
import { settings, buzz, tipSeen, markTip } from './settings';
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
  /** results of past rounds, oldest first */
  history: ('win' | 'loss' | 'draw')[];
}

/** statuses worth naming on the battle inspect card: key, label, colour */
const STATUS_TAGS: [string, string, string][] = [
  ['burn', 'BURN', '#ff9a4a'], ['poison', 'POISON', '#a6f05a'], ['bleed', 'BLEED', '#ff5a5a'], ['chill', 'CHILL', '#8fdcff'],
  ['freeze', 'FROZEN', '#bfeaff'], ['stun', 'STUN', '#ffd45a'], ['root', 'ROOT', '#9ccf5a'], ['silence', 'SILENCE', '#c9a6ff'],
  ['mark', 'MARKED', '#ff6b8a'], ['taunt', 'TAUNT', '#ffb02e'], ['grievous', 'WOUND', '#d05050'], ['untargetable', 'HIDDEN', '#d8d0ff'],
];

const COST_COL = ['#9aa7bd', '#4fd189', '#3fa2ff', '#c46bff', '#ffb02e'];
export const costColor = (c: number) => COST_COL[c - 1] ?? '#ffffff';
const HOLD_MS = 450;

type Drag =
  | { kind: 'unit'; inst: UnitInst; v: VUnit; x0: number; y0: number; t0: number; active: boolean; id: number; ghost?: HTMLElement | null; hold: number }
  | { kind: 'shop'; slot: number; hero: HeroId; x0: number; y0: number; t0: number; active: boolean; id: number; el: HTMLElement; ghost: HTMLElement | null; v: VUnit; hold: number };

interface Snap {
  board: (UnitInst | null)[];
  bench: (UnitInst | null)[];
  shop: (HeroId | null)[];
  gold: number;
  xp: number;
  level: number;
  locked: boolean;
  pool: Record<string, number>;
  fusions: number;
}

export class Hud {
  root: HTMLElement;
  private top!: HTMLElement;
  private timeline!: HTMLElement;
  private hpEl!: HTMLElement;
  private traits!: HTMLElement;
  private stand!: HTMLElement;
  private vs!: HTMLElement;
  private speedBtn!: HTMLElement;
  private dock!: HTMLElement;
  private shopEl!: HTMLElement;
  private econ!: HTMLElement;
  private fightBtn!: HTMLElement;
  private unitsEl!: HTMLElement;
  private undoBtn!: HTMLElement;
  private toastEl!: HTMLElement;
  private selBar!: HTMLElement;
  private coach!: HTMLElement;
  private fx!: HTMLElement;
  private vus = new Map<number, VUnit>();
  private drag: Drag | null = null;
  private sel: UnitInst | null = null;
  private preview: HeroId | null = null;
  private shopKey = '';
  private fusionSeen = 0;
  private lastLevel = 1;
  private goldShown = 0;
  private hpShown = 100;
  private dirty = true;
  private undo: Snap[] = [];
  timeLeft = 30;
  private timerMax = 30;
  private unsub: () => void;
  private pendingSpawn: number[] = [];
  private tipId = '';
  mode: 'plan' | 'battle' | 'idle' = 'plan';

  constructor(public host: HudHost, parent: HTMLElement) {
    this.root = h('div', { class: 'hud plan' });
    parent.appendChild(this.root);
    this.build();
    const g = host.game;
    this.root.classList.toggle('draft', g.isDraft); // draft mode: no shop, gold or selling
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
    this.onKey = this.onKey.bind(this);
    cv.addEventListener('pointerdown', this.onCanvasDown);
    addEventListener('pointermove', this.onMove);
    addEventListener('pointerup', this.onUp);
    addEventListener('pointercancel', this.onUp);
    addEventListener('keydown', this.onKey);
  }

  destroy() {
    this.unsub();
    const cv = this.host.stage.r.canvas;
    cv.removeEventListener('pointerdown', this.onCanvasDown);
    removeEventListener('pointermove', this.onMove);
    removeEventListener('pointerup', this.onUp);
    removeEventListener('pointercancel', this.onUp);
    removeEventListener('keydown', this.onKey);
    this.root.remove();
    this.host.stage.planUnits = [];
    this.host.stage.benchUnits = [];
    this.host.stage.showGrid = false;
    this.host.stage.highlight = null;
    this.host.stage.benchHighlight = -1;
  }

  get game() { return this.host.game; }
  get stage() { return this.host.stage; }

  // ------------------------------------------------------------------ layout metrics (art px)
  metrics() {
    // landscape (PC): keep the shop dock under ~30% of the height so the board stays the focus
    const wide = U.w > U.h * 1.2;
    const W = Math.round(Math.min(U.w, 420, wide ? Math.max(236, 22 + (U.h * 0.3 - 62) / 0.26) : 420));
    const cardW = Math.floor((W - 10 - 4 * 3) / 5);
    const cardH = Math.round(cardW * 1.3);
    const dockH = 4 + 22 + 4 + cardH + 6;
    return { W, cardW, cardH, dockH, topH: 22, tabH: 24 };
  }

  reserveFor(mode: 'plan' | 'battle' | 'idle') {
    const m = this.metrics();
    const top = (m.topH + 6) * U.px + U.safe.top;
    if (mode === 'battle') return { top: 24 * U.px + U.safe.top, bottom: 26 * U.px + U.safe.bottom };
    if (this.game.isDraft) return { top, bottom: (m.tabH + 10) * U.px + U.safe.bottom };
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
    this.timeline = h('div', { class: 'tl' });
    this.hpEl = h('div', { class: 'hpc' });
    this.top = h('div', { class: 'topbar' },
      h('button', { class: 'btn icon-btn gear', 'aria-label': 'Menu', onclick: () => { sfx.play('click'); this.host.openPause(); } }, icon('gear')),
      this.timeline,
      this.hpEl);
    this.traits = h('div', { class: 'rail traits' });
    this.stand = h('button', { class: 'rail stand', 'aria-label': 'Standings', onclick: () => { sfx.play('click'); this.host.sheets.standings(); } });
    this.vs = h('div', { class: 'bvs' });
    this.insp = h('div', { class: 'binsp panel' });
    this.speedBtn = h('button', { class: 'btn speed', 'aria-label': 'Battle speed', onclick: () => this.cycleSpeed() });
    this.econ = h('div', { class: 'econ' });
    this.shopEl = h('div', { class: 'shop' });
    this.fightBtn = h('button', { class: 'fight', 'aria-label': 'Fight', onclick: () => this.fightClick() },
      h('span', { class: 'fight-in' }, icon('fight', { color: '#3a1e08' }), h('b', null, 'FIGHT'), h('span', { class: 'secs' }, '')),
      h('span', { class: 'fight-bar' }, h('i')));
    this.unitsEl = h('button', { class: 'units', 'aria-label': 'Heroes on the field', onclick: () => this.unitsHint() });
    this.undoBtn = h('button', { class: 'btn icon-btn undo', 'aria-label': 'Undo', onclick: () => this.doUndo() }, icon('undo'));
    this.dock = h('div', { class: 'dock' },
      h('div', { class: 'dock-top' }, this.unitsEl, this.fightBtn, this.undoBtn),
      h('div', { class: 'dock-body panel' }, this.econ, this.shopEl,
        h('div', { class: 'sellzone' }, h('div', { class: 'sell-in' }, icon('sell', { scale: 2 }), h('span', { class: 'sellv' }, '')))));
    this.toastEl = h('div', { class: 'toasts' });
    this.selBar = h('div', { class: 'selbar' });
    this.coach = h('div', { class: 'coach' });
    this.fx = h('div', { class: 'fxlayer' });
    r.append(this.top, this.traits, this.stand, this.vs, this.insp, this.speedBtn, this.dock, this.selBar, this.coach, this.toastEl, this.fx);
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
    if (mode !== 'plan') { this.cancelDrag(); this.select(null); this.undo = []; this.setTip(''); }
    if (mode !== 'battle') this.inspectUnit(-1);
    this.dirty = true;
  }

  startTimer() {
    const t = this.host.fast ? 600 : settings.planTime;
    this.timerMax = t || 0;
    this.timeLeft = t || 0;
    this.undo = [];
  }

  // ------------------------------------------------------------------ per-frame
  update(dt: number) {
    const g = this.game, me = g.me;
    if (this.stage.inspect >= 0) {
      this.inspT += dt;
      if (this.inspT >= 0.1) { this.inspT = 0; this.renderInspect(); }
    }
    if (this.mode === 'plan' && this.timerMax > 0 && !this.host.sheets.isOpen()) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0 && !this.drag?.active) { this.timeLeft = 0; this.host.fight(); return; }
    }
    while (this.fusionSeen < g.fusions.length) this.celebrateFusion(g.fusions[this.fusionSeen++]);
    for (const u of this.stage.planUnits) this.lastPos.set(u.key, { x: u.x, z: u.z });
    for (const u of this.stage.benchUnits) this.lastPos.set(u.key, { x: u.x, z: u.z });
    if (this.lastPos.size > 96) this.lastPos.clear();
    if (me.level !== this.lastLevel) {
      if (me.level > this.lastLevel) this.levelUp();
      this.lastLevel = me.level;
    }
    if (this.sel && !g.units(me).includes(this.sel)) this.select(null);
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
    if (this.mode === 'plan') {
      const timed = this.timerMax > 0 && this.timerMax < 600;
      const secs = this.fightBtn.querySelector('.secs')!;
      const s = String(Math.ceil(this.timeLeft));
      const want = timed ? s : '';
      if (secs.textContent !== want) secs.textContent = want;
      const f = timed ? clamp(this.timeLeft / this.timerMax, 0, 1) : 1;
      (this.fightBtn.querySelector('.fight-bar i') as HTMLElement).style.width = `${(f * 100).toFixed(1)}%`;
      this.fightBtn.classList.toggle('urgent', timed && this.timeLeft < 6);
      this.placeSelBar();
      this.updateTips();
    }
    if (this.mode === 'battle') { this.renderBattleCounts(); this.battleTip(dt); }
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
      if (!(this.drag?.active && this.drag.kind === 'unit' && this.drag.v === v)) this.settle(v, hexX(i % COLS, 4 + Math.floor(i / COLS)), hexZ(i % COLS, 4 + Math.floor(i / COLS)), dt);
      plan.push(v);
    });
    me.bench.forEach((u, i) => {
      if (!u) return;
      const v = this.vunit(u, dt);
      seen.add(u.uid);
      if (!(this.drag?.active && this.drag.kind === 'unit' && this.drag.v === v)) this.settle(v, benchX(i), BENCH_Z, dt);
      if (this.mode === 'battle') v.y += this.cheer(u.uid, i);
      bench.push(v);
    });
    for (const k of [...this.vus.keys()]) if (!seen.has(k)) this.vus.delete(k);
    if (this.drag?.active && this.drag.kind === 'shop' && this.drag.v.alpha > 0) plan.push(this.drag.v);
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

  /**
   * move a planning unit to its spot: the first time it simply appears there; afterwards (moved, dropped,
   * swapped, benched) it hops over in a short arc and lands with a puff instead of teleporting
   */
  /** bench heroes in battle: a staggered little hop when an enemy falls, and a few bounces after a win */
  private cheer(uid: number, slot: number) {
    const st = this.stage, T = st.time;
    const lag = 0.05 * slot + ((uid * 0.37) % 1) * 0.06;
    let k = (T - st.benchCheer - lag) / 0.32;
    let h = 0.16;
    const won = st.battleDone && st.battle?.winner === 0;
    if (won && (k < 0 || k > 1)) { k = ((T - lag) / 0.36) % 1.6; h = 0.2; }
    return k > 0 && k < 1 ? Math.sin(Math.PI * k) * h : 0;
  }

  private settle(v: VUnit, tx: number, tz: number, dt: number) {
    const m = v as VUnit & { hop?: { fx: number; fz: number; tx: number; tz: number; t: number; d: number } | null; placed?: boolean };
    if (!m.placed) { m.placed = true; v.x = tx; v.z = tz; v.y = 0; return; }
    if (m.hop && (m.hop.tx !== tx || m.hop.tz !== tz)) m.hop = null;
    if (!m.hop && (Math.abs(v.x - tx) > 0.02 || Math.abs(v.z - tz) > 0.02)) {
      const dist = Math.hypot(tx - v.x, tz - v.z);
      m.hop = { fx: v.x, fz: v.z, tx, tz, t: 0, d: Math.min(0.34, 0.14 + dist * 0.05) };
    }
    const hp = m.hop;
    if (!hp) { v.x = tx; v.z = tz; v.y = 0; return; }
    hp.t += dt;
    const k = Math.min(1, hp.t / hp.d), e = k * k * (3 - 2 * k);
    const dist = Math.hypot(hp.tx - hp.fx, hp.tz - hp.fz);
    v.x = hp.fx + (hp.tx - hp.fx) * e;
    v.z = hp.fz + (hp.tz - hp.fz) * e;
    v.y = Math.sin(Math.PI * k) * Math.min(0.45, 0.12 + dist * 0.12);
    if (k >= 1) {
      m.hop = null;
      v.y = 0;
      this.stage.vfx.burst({ x: tx, z: tz + 0.02, y: 0.04, n: 5, speed: [0.3, 0.9], up: [0.1, 0.4], life: [0.25, 0.45], size: [2, 4], colors: [[0.86, 0.8, 0.7], [0.7, 0.65, 0.58]], kind: 'smoke', drag: 5, additive: false, radius: 0.15 });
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
    v.scale = u.augments.includes("giantform") ? 1.4 : 1;
    v.animT = (this.stage.time * 1.1 + ((u.uid * 0.37) % 1)) % 1;
    v.flash = Math.max(0, v.flash - dt * 2.5);
    // idle life between fights: now and then a hero glances aside for a moment, then squares up again
    const gm = v as VUnit & { gT?: number; gA?: number | null };
    const T = this.stage.time, base = Math.atan2(0.45, 0.9);
    if (gm.gT === undefined) gm.gT = T + 2 + ((u.uid * 0.61) % 1) * 6;
    if (T > gm.gT) {
      if (gm.gA == null) { gm.gA = base + (Math.random() < 0.5 ? -1 : 1) * (0.7 + Math.random() * 0.7); gm.gT = T + 1 + Math.random() * 1.4; }
      else { gm.gA = null; gm.gT = T + 4 + Math.random() * 8; }
    }
    const fa = this.drag?.active && this.drag.v === v ? base : gm.gA ?? base;
    v.fx = Math.sin(fa); v.fz = Math.cos(fa);
    // the selected hero breathes a soft highlight
    if (this.sel === u && !(this.drag?.active)) v.flash = Math.max(v.flash, 0.25 + 0.15 * Math.round(Math.sin(this.stage.time * 6) * 2) / 2);
    return v;
  }

  // ------------------------------------------------------------------ render
  render() {
    if (this.mode === 'battle') { this.renderVs(); this.renderSpeed(); return; }
    this.renderTop();
    this.renderTraits();
    this.renderStandings();
    this.renderEcon();
    this.renderShop();
    this.renderUnits();
    this.undoBtn.classList.toggle('show', this.undo.length > 0 && this.mode === 'plan');
  }

  private renderTop() {
    const g = this.game, me = g.me;
    // health + streak
    clear(this.hpEl);
    if (me.streak >= 2 || me.streak <= -2) {
      this.hpEl.append(h('span', { class: 'streak ' + (me.streak > 0 ? 'win' : 'loss'), title: `${Math.abs(me.streak)} ${me.streak > 0 ? 'win' : 'loss'} streak` },
        icon(me.streak > 0 ? 'flame' : 'frost'), h('b', null, String(Math.abs(me.streak)))));
    }
    this.hpEl.append(h('span', { class: 'hp chip' }, icon('heart'), h('b', { class: 'hp-v' }, String(Math.round(this.hpShown)))));
    // round timeline: a couple of past results, this round, the next few; special augment rounds glow
    clear(this.timeline);
    const hist = this.host.history;
    const r = g.round;
    const from = Math.max(1, r - 3), to = from + 6;
    for (let k = from; k <= to; k++) {
      const special = this.specialTier(k);
      if (k < r) {
        const res = hist[k - 1];
        this.timeline.appendChild(h('i', { class: 'tl-p ' + (res ?? 'draw') }));
      } else if (k === r) {
        this.timeline.appendChild(h('b', { class: 'tl-now' + (special ? ' sp' : ''), style: special ? `--ac:${TIER_INFO[special].color}` : '' }, String(r)));
      } else {
        this.timeline.appendChild(h('i', { class: 'tl-f' + (special ? ' sp' : ''), style: special ? `--ac:${TIER_INFO[special].color}` : '' }));
      }
    }
  }

  private specialTier(round: number) {
    if (round === 4) return 'gold' as const;
    if (round === 8 || round === 16) return 'legendary' as const;
    if (round === 12) return 'prismatic' as const;
    return null;
  }

  private renderTraits() {
    const g = this.game;
    const counts = g.classCountsOf(g.me);
    const add: Partial<Record<ClassId, number>> = {};
    if (this.preview) for (const c of HEROES[this.preview].classes) add[c] = 1;
    const list = CLASS_IDS.map((c) => ({ c, n: counts[c], p: add[c] ?? 0 }))
      .filter((x) => x.n + x.p > 0)
      .sort((a, b) => tierFor(b.n) - tierFor(a.n) || b.n - a.n);
    clear(this.traits);
    this.traits.classList.toggle('previewing', !!this.preview);
    for (const { c, n, p } of list) {
      const d = CLASSES[c];
      const t = tierFor(n), tp = tierFor(n + p);
      const next = BREAKS.find((b) => b > n + p);
      const up = p > 0 && tp > t;
      const row = h('button', { class: 'trait' + (n > 0 ? ' on' : '') + (t >= 1 ? ' hi' : '') + (t >= 3 ? ' max' : '') + (p ? ' pv' : '') + (up ? ' up' : ''), style: `--cc:${d.color}`, 'aria-label': d.name, onclick: () => { sfx.play('click'); this.host.sheets.classInfo(c); } },
        h('span', { class: 'hexb' }, icon(d.icon, { color: n > 0 || p ? d.color : '#6e6496' })),
        h('b', { class: 'tr-n' }, String(n + p)),
        next ? h('span', { class: 'tr-next' }, '/' + next) : null);
      this.traits.appendChild(row);
    }
    // elemental reactions this board can set off (two different heroes have to bring the elements)
    const els = g.me.board.filter((u): u is UnitInst => !!u).map((u) => ELEMENTS[u.hero] ?? []);
    const pair = (a: string, b: string) => els.some((x, i) => x.includes(a as never) && els.some((y, j) => j !== i && y.includes(b as never)));
    const rx: [string, string, string, string][] = [];
    if (pair('fire', 'frost')) rx.push(['MELT', 'flame', '#ffb07a', 'Melt: fire and frost from two of your heroes meet on a foe for a burst of magic damage.']);
    if (els.some((x) => x.includes('frost')) && els.length >= 2) rx.push(['SHATTER', 'frost', '#8fdcff', 'Shatter: another hero striking a foe your frost hero froze deals bonus true damage.']);
    if (pair('fire', 'venom')) rx.push(['BLIGHT', 'thorn', '#a6f05a', 'Blight: fire on a poisoned foe bursts, splashing nearby enemies.']);
    for (const [name, ic, col, tip] of rx) {
      this.traits.appendChild(h('button', { class: 'trait on rx', style: `--cc:${col}`, 'aria-label': name, onclick: () => { sfx.play('click'); this.toast(tip); } },
        h('span', { class: 'hexb' }, icon(ic, { color: col })),
        h('b', { class: 'mini rx-n' }, name)));
    }
  }

  private renderStandings() {
    const g = this.game;
    clear(this.stand);
    for (const pl of g.standings()) {
      const f = Math.max(0, pl.hp) / 100;
      this.stand.appendChild(h('span', { class: 'srow' + (pl.id === 0 ? ' me' : '') + (pl.alive ? '' : ' dead') },
        h('span', { class: 'sav', style: `--pc:${pl.color}` }),
        h('span', { class: 'sbar' }, h('i', { style: `width:${Math.round(f * 100)}%` }))));
    }
  }

  private renderEcon() {
    const g = this.game, me = g.me;
    const need = g.xpToNext(me);
    const maxed = me.level >= g.maxLevel;
    const interest = g.interest(me);
    const segs = Math.max(1, Math.round(need / 2));
    const filled = maxed ? segs : Math.floor(me.xp / 2);
    clear(this.econ);
    this.econ.append(
      h('button', { class: 'btn lvlb' + (maxed ? ' maxed' : me.gold < 4 ? ' off' : ''), 'aria-label': 'Buy XP', onclick: () => this.buyXp() },
        h('span', { class: 'lv-badge' }, h('span', { class: 'mini' }, 'LV'), h('b', null, String(me.level))),
        h('span', { class: 'lv-bar' + (segs > 12 ? ' fine' : '') }, Array.from({ length: segs }, (_, i) => h('i', { class: i < filled ? 'f' : '' }))),
        maxed ? h('span', { class: 'mini lv-max' }, 'MAX') : h('span', { class: 'cost' }, icon('up', { cls: 'upi' }), icon('coin', { mini: true, color: '#ffc93a' }), h('b', null, '4'))),
      h('div', { class: 'goldbox', title: 'Gold · interest' },
        h('div', { class: 'gold-main' }, icon('coin'), h('b', { class: 'gold-v' }, String(Math.round(this.goldShown)))),
        h('div', { class: 'interest' }, [0, 1, 2, 3, 4].map((i) => {
          const part = i === interest && interest < 5 ? (me.gold % 10) / 10 : 0;
          return h('i', { class: i < interest ? 'f' : '' }, part > 0 ? h('u', { style: `width:${Math.round(part * 100)}%` }) : null);
        }))),
      h('button', { class: 'btn rr' + (me.gold < 2 ? ' off' : ''), 'aria-label': 'Reroll shop', onclick: () => this.reroll() },
        icon('reroll'), h('span', { class: 'cost' }, icon('coin', { mini: true, color: '#ffc93a' }), h('b', null, '2'))),
      h('button', { class: 'btn icon-btn lockb' + (me.locked ? ' on' : ''), 'aria-label': me.locked ? 'Unlock shop' : 'Lock shop', onclick: () => this.toggleLock() }, icon(me.locked ? 'lock' : 'unlock')),
    );
    this.dock.classList.toggle('locked', me.locked);
  }

  private renderShop() {
    const g = this.game, me = g.me;
    const key = me.shop.join(',') + '|' + U.k;
    const m = this.metrics();
    if (key !== this.shopKey) {
      this.shopKey = key;
      // warm the battle atlases of what's on offer so a bought hero appears without a pop-in
      void ensureTex(me.shop.filter((x): x is HeroId => !!x));
      clear(this.shopEl);
      me.shop.forEach((hero, i) => {
        if (!hero) { this.shopEl.appendChild(h('div', { class: 'card empty' })); return; }
        const d = HEROES[hero];
        const port = heroCanvas(hero, m.cardW - 4, m.cardH - 4 - 12, { full: true });
        const el = h('div', { class: `card c${d.cost}`, 'data-slot': String(i), style: `--tc:${costColor(d.cost)};--hc:${d.color}` },
          h('div', { class: 'card-art' }, port, h('span', { class: 'card-cls' }, d.classes.map((c) => h('span', { class: 'cc', 'data-c': c, style: `--cc:${CLASSES[c].color}` }, icon(CLASSES[c].icon, { mini: true, color: CLASSES[c].color }))))),
          h('span', { class: 'card-cost' }, String(d.cost)),
          h('div', { class: 'card-copies' }),
          h('div', { class: 'card-foot' }, fit(h('span', { class: 'card-name' }, d.name))),
          h('div', { class: 'card-shine' }));
        el.addEventListener('pointerdown', (e) => this.onCardDown(e, i, el));
        el.addEventListener('contextmenu', (e) => e.preventDefault());
        this.shopEl.appendChild(el);
      });
    }
    // live state: affordability + copies + fusion readiness + synergy nudges
    const owned = g.units(me);
    const counts = g.classCountsOf(me);
    this.shopEl.querySelectorAll<HTMLElement>('.card[data-slot]').forEach((el) => {
      const i = Number(el.dataset.slot);
      const hero = me.shop[i];
      if (!hero) return;
      const c1 = owned.filter((u) => u.hero === hero && u.star === 1).length;
      const c2 = owned.filter((u) => u.hero === hero && u.star === 2).length;
      const fuse = c1 >= 2;
      el.classList.toggle('poor', me.gold < HEROES[hero].cost);
      // a class icon lights up when fielding this hero would complete that class's next bonus (3, 5 or 7)
      el.querySelectorAll<HTMLElement>('.cc').forEach((ic) => {
        const n = counts[ic.dataset.c as ClassId] ?? 0;
        ic.classList.toggle('hot', n >= 2 && BREAKS.includes(n + 1));
      });
      el.classList.toggle('fuse', fuse);
      el.classList.toggle('fuse3', fuse && c2 >= 2);
      const cp = el.querySelector('.card-copies')!;
      clear(cp);
      if (fuse) cp.append(h('span', { class: 'fuse-b' }, fuse && c2 >= 2 ? '★★★' : '★★'));
      else if (c1 > 0) cp.append(h('span', { class: 'copies' }, [0, 1].map((k) => h('i', { class: k < c1 ? 'f' : '' }))));
    });
  }

  private renderUnits() {
    const g = this.game, me = g.me;
    const n = g.boardCount(me), cap = me.level;
    const bench = me.bench.some(Boolean);
    clear(this.unitsEl);
    this.unitsEl.append(icon('unit'), h('b', null, String(n)), h('span', null, '/' + cap));
    this.unitsEl.classList.toggle('can', n < cap && bench);
    this.unitsEl.classList.toggle('full', n >= cap);
  }

  private renderVs() {
    const g = this.game, me = g.me;
    const opp = g.players[g.battleOpp];
    clear(this.vs);
    this.vs.append(
      h('span', { class: 'vs-c me', style: `--pc:${me.color}`, 'data-team': '0' }, ''),
      icon('swords', { cls: 'vs-x' }),
      h('span', { class: 'vs-c opp', style: `--pc:${opp?.color ?? '#888'}`, 'data-team': '1' }, ''),
      h('span', { class: 'vs-name mini', style: `color:${opp?.color ?? '#888'}` }, (opp?.name ?? 'Ghost').toUpperCase()));
    this.renderBattleCounts();
  }

  private renderSpeed() {
    clear(this.speedBtn);
    this.speedBtn.append(icon('speed'), h('b', null, `${this.host.speed}x`));
  }

  private cycleSpeed() {
    sfx.play('click');
    buzz(6);
    const s = this.host.speed >= 3 ? 1 : this.host.speed + 1;
    this.host.setSpeed(s);
    this.renderSpeed();
  }

  private renderBattleCounts() {
    const b = this.stage.battle;
    if (!b) return;
    for (const team of [0, 1]) {
      const el = this.vs.querySelector(`.vs-c[data-team="${team}"]`);
      if (!el) continue;
      const alive = b.units.filter((u) => u.team === team && u.alive).length;
      const s = String(alive);
      if (el.textContent !== s) el.textContent = s;
    }
  }

  // ------------------------------------------------------------------ undo
  private snapshot() {
    const g = this.game, me = g.me;
    this.undo.push({ board: [...me.board], bench: [...me.bench], shop: [...me.shop], gold: me.gold, xp: me.xp, level: me.level, locked: me.locked, pool: { ...g.pool }, fusions: g.fusions.length });
    if (this.undo.length > 20) this.undo.shift();
  }

  private doUndo() {
    const s = this.undo.pop();
    if (!s || this.mode !== 'plan') return;
    const g = this.game, me = g.me;
    me.board.splice(0, me.board.length, ...s.board);
    me.bench.splice(0, me.bench.length, ...s.bench);
    me.shop.splice(0, me.shop.length, ...s.shop);
    me.gold = s.gold;
    me.xp = s.xp;
    me.level = s.level;
    me.locked = s.locked;
    Object.assign(g.pool, s.pool);
    g.fusions.length = s.fusions;
    this.fusionSeen = Math.min(this.fusionSeen, s.fusions);
    this.lastLevel = me.level;
    this.shopKey = '';
    this.select(null);
    sfx.play('click', 0.8, 0.8);
    buzz(6);
    g.changed();
  }

  // ------------------------------------------------------------------ actions
  private fightClick() {
    if (this.mode !== 'plan') return;
    sfx.play('click');
    buzz(12);
    markTip('fight');
    this.host.fight();
  }

  private toggleLock() {
    const me = this.game.me;
    me.locked = !me.locked;
    sfx.play('click', 1, me.locked ? 0.8 : 1.1);
    buzz(6);
    this.game.changed();
    this.toast(me.locked ? 'Shop locked' : 'Shop unlocked', me.locked ? 'good' : '');
  }

  private buyXp() {
    const g = this.game;
    if (g.me.level >= g.maxLevel) { this.toast('Max level'); return; }
    if (g.me.gold < 4) { this.noGold(); return; }
    this.snapshot();
    g.buyXp(g.me);
    sfx.play('coin', 0.7, 1.2);
    buzz(8);
    this.pulse('.lvlb');
  }

  private reroll() {
    const g = this.game;
    if (g.me.gold < 2) { this.noGold(); return; }
    g.reroll(g.me);
    this.undo = []; // a reroll reveals new cards: no peeking back
    g.me.locked = false;
    sfx.play('reroll');
    buzz(8);
    this.shopKey = '';
    this.render();
    this.shopEl.querySelectorAll('.card').forEach((c, i) => {
      (c as HTMLElement).style.animationDelay = `${i * 35}ms`;
      c.classList.add('deal');
    });
  }

  private noGold(slot?: number) {
    this.toast('Not enough gold', 'bad');
    if (slot !== undefined) this.shake(`.card[data-slot="${slot}"]`);
    this.shake('.goldbox');
    sfx.play('click', 0.6, 0.6);
    buzz([10, 40, 10]);
  }

  /** best free board cell for a hero: melee in front, ranged behind, centre first */
  private bestCell(hero: HeroId) {
    const me = this.game.me;
    const ranged = HEROES[hero].stats.range > 1;
    for (const r of ranged ? [3, 2, 1, 0] : [0, 1, 2, 3]) for (const c of [3, 2, 4, 1, 5, 0, 6]) {
      const i = r * COLS + c;
      if (!me.board[i]) return i;
    }
    return -1;
  }

  buy(slot: number, to?: { board?: number; bench?: number }): UnitInst | null {
    const g = this.game, me = g.me;
    const hero = me.shop[slot];
    if (!hero) return null;
    if (me.gold < HEROES[hero].cost) { this.noGold(slot); return null; }
    const snap = this.undo.length;
    this.snapshot();
    const before = g.fusions.length;
    this.buySlot = slot;
    const u = g.buy(me, slot);
    if (!u) { this.undo.length = snap; this.toast('Bench full · sell or place', 'bad'); this.shake(`.card[data-slot="${slot}"]`); sfx.play('click', 0.6, 0.6); buzz([10, 40, 10]); return null; }
    sfx.play('buy');
    buzz(10);
    markTip('buy');
    const fused = g.fusions.length > before;
    if (!fused) {
      if (to?.board !== undefined) {
        if (!g.move(me, u, { board: to.board })) this.boardFull();
      } else if (to?.bench !== undefined) g.move(me, u, { bench: to.bench });
      else if (g.boardCount(me) < me.level) {
        // QoL: a tapped recruit walks straight onto the board when there is room
        const cell = this.bestCell(u.hero);
        if (cell >= 0) g.move(me, u, { board: cell });
      }
      this.pendingSpawn.push(u.uid);
    }
    return u;
  }

  sellUnit(u: UnitInst) {
    const g = this.game;
    if (g.isDraft) return;
    const v = g.sellValue(u);
    const view = this.vus.get(u.uid);
    const at = view ? this.stage.screenOf(view.x, view.z, 1) : null;
    this.snapshot();
    if (this.sel === u) this.select(null);
    g.sell(g.me, u);
    if (view) {
      // the hero dissolves into a pop of coins and gold motes instead of just vanishing
      const vfx = this.stage.vfx, G: [number, number, number] = [1, 0.84, 0.3], G2: [number, number, number] = [0.85, 0.5, 0.12];
      vfx.burst({ x: view.x, z: view.z, y: 0.5, n: 8 + Math.min(12, v * 2), speed: [0.6, 1.8], up: [2, 3.6], life: [0.5, 0.8], size: [2, 3], colors: [[1, 0.95, 0.6], G, G2], kind: 'square', gravity: 9, radius: 0.15, inten: 1.4 });
      vfx.burst({ x: view.x, z: view.z, y: 0.2, n: 14, speed: [0, 0.25], up: [0.8, 2], life: [0.4, 0.8], size: [1, 2], colors: [[1, 1, 0.85], G], kind: 'star', radius: 0.35, inten: 1.6 });
      vfx.shape({ kind: Kind.Glow, layer: 'add', x: view.x, z: view.z + 0.03, y: 0.7, w: (k) => 18 + 22 * k, h: (k) => 40 * (1 - k * 0.5), col: G, col2: G2, alpha: (k) => 1 - k, life: 0.35, inten: 1.1 });
      vfx.shape({ kind: Kind.Ring, layer: 'add', flat: true, x: view.x, z: view.z, y: 0.03, w: (k) => 14 + 30 * (1 - (1 - k) * (1 - k)), p1: 1, p2: (k) => k, col: G, col2: G2, life: 0.35, inten: 1.2 });
    }
    sfx.play('sell');
    buzz(10);
    setTimeout(() => sfx.play('coin', 0.8), 90);
    this.floatText(`+${v}`, at, 'goldf');
  }

  private boardFull() {
    const me = this.game.me;
    const maxed = me.level >= this.game.maxLevel;
    this.toast(maxed ? 'Field is full' : 'Field full · level up for more', 'bad');
    this.shake('.units');
    if (!maxed) this.pulse('.lvlb');
    sfx.play('click', 0.6, 0.6);
    buzz([10, 40, 10]);
  }

  private unitsHint() {
    const g = this.game, me = g.me;
    sfx.play('click');
    const n = g.boardCount(me);
    this.toast(n < me.level ? `${me.level - n} more can fight` : me.level >= g.maxLevel ? 'Field is full' : 'Level up to field more');
  }

  // ------------------------------------------------------------------ selection (tap to select, tap to place)
  private select(u: UnitInst | null) {
    if (this.sel === u) return;
    this.sel = u;
    const st = this.stage;
    if (!this.drag?.active) {
      st.showGrid = !!u;
      st.highlight = null;
      st.benchHighlight = -1;
    }
    clear(this.selBar);
    this.selBar.classList.toggle('show', !!u);
    if (!u) return;
    const val = this.game.sellValue(u);
    const precious = u.star >= 2 || u.augments.length > 0;
    let armed = false;
    const sell = h('button', { class: 'btn sb-sell', 'aria-label': 'Sell' }, icon('sell', { mini: false }), h('b', null, `+${val}`));
    sell.addEventListener('click', () => {
      // two-step confirm only for valuable heroes
      if (precious && !armed) { armed = true; sell.classList.add('armed'); clear(sell); sell.append(h('b', null, 'Sell?')); sfx.play('click', 0.8, 0.7); setTimeout(() => { if (armed && sell.isConnected) { armed = false; sell.classList.remove('armed'); clear(sell); sell.append(icon('sell'), h('b', null, `+${val}`)); } }, 2200); return; }
      this.sellUnit(u);
    });
    this.selBar.append(
      h('button', { class: 'btn icon-btn sb-info', 'aria-label': 'Details', onclick: () => { sfx.play('click'); const x = u; this.select(null); this.host.sheets.unitInfo(x); } }, icon('info')),
      sell);
    this.placeSelBar();
  }

  private placeSelBar() {
    if (!this.sel) return;
    const v = this.vus.get(this.sel.uid);
    if (!v) return;
    const s = this.stage.screenOf(v.x, v.z, 1.75);
    const r = this.selBar.getBoundingClientRect();
    const x = clamp(s.x - r.width / 2, 4, innerWidth - r.width - 4);
    const y = Math.max(U.safe.top + 4, s.y - r.height);
    this.selBar.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /** tap on the world with a hero selected: move it there */
  private placeSelected(x: number, y: number) {
    const u = this.sel;
    if (!u) return false;
    const g = this.game, me = g.me;
    const pk = this.stage.pick(x, y);
    let ok = false;
    if (pk.board && pk.board.row >= 4) {
      const idx = (pk.board.row - 4) * COLS + pk.board.col;
      if (me.board[idx] === u) { this.select(null); return true; }
      this.snapshot();
      ok = g.move(me, u, { board: idx });
      if (!ok) { this.undo.pop(); this.boardFull(); }
    } else if (pk.bench !== undefined) {
      if (me.bench[pk.bench] === u) { this.select(null); return true; }
      this.snapshot();
      ok = g.move(me, u, { bench: pk.bench });
      if (!ok) this.undo.pop();
    } else return false;
    if (ok) { sfx.play('place'); buzz(8); markTip('drag'); }
    this.select(null);
    this.syncUnits();
    return true;
  }

  // ------------------------------------------------------------------ feedback
  toast(msg: string, kind: 'bad' | 'good' | '' = '') {
    const last = this.toastEl.lastElementChild as HTMLElement | null;
    if (last && last.textContent === msg && !last.classList.contains('out')) { last.classList.remove('bump'); void last.offsetWidth; last.classList.add('bump'); return; }
    const t = h('div', { class: 'toast ' + kind }, msg);
    this.toastEl.appendChild(t);
    while (this.toastEl.children.length > 2) this.toastEl.firstChild!.remove();
    setTimeout(() => t.classList.add('out'), 1400);
    setTimeout(() => t.remove(), 1800);
  }

  private shake(sel: string) {
    const el = this.root.querySelector(sel) as HTMLElement | null;
    if (!el) return;
    el.classList.remove('nope');
    void el.offsetWidth;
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

  /** last ground spot of every plan/bench unit, so fused-away copies can fly from where they stood */
  private lastPos = new Map<number, { x: number; z: number }>();
  /** shop slot of the latest buy (a fusion's freshly bought copy flies in from its card) */
  private buySlot = -1;

  private celebrateFusion(f: { uid: number; star: number; hero: HeroId; from?: number[] }) {
    const donors = (f.from ?? []).map((id) => this.lastPos.get(id) ?? null);
    const shopFrom = (() => {
      const el = this.buySlot >= 0 ? this.root.querySelector(`.card[data-slot="${this.buySlot}"]`) : null;
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const { ix, iy } = this.stage.toInternal(r.left + r.width / 2, r.top + r.height * 0.35);
      return { x: this.stage.cam.wx(ix), z: this.stage.cam.wz(iy) };
    })();
    this.buySlot = -1;
    sfx.play('whoosh', 0.25, 1.4);
    requestAnimationFrame(() => {
      const v = this.vus.get(f.uid) ?? [...this.stage.planUnits, ...this.stage.benchUnits].find((u) => u.key === f.uid);
      const col = f.star === 3 ? [0.6, 1, 1] as [number, number, number] : [1, 0.85, 0.35] as [number, number, number];
      if (!v) return;
      const vfx = this.stage.vfx;
      // the copies that merge away stream into the survivor as comets of light (then the star-up flourish lands)
      const FLY = 0.34;
      let landAt = 0;
      donors.forEach((d, i) => {
        const from = d ?? shopFrom ?? { x: v.x + (i ? 1.2 : -1.2), z: v.z + 1.5 };
        const delay = i * 0.07;
        landAt = Math.max(landAt, delay + FLY);
        const P = (k: number) => {
          const e = k * k;
          return { x: from.x + (v.x - from.x) * e, z: from.z + (v.z - from.z) * e, y: 0.7 + Math.sin(Math.PI * k) * 1.1 };
        };
        vfx.burst({ x: from.x, z: from.z, y: 0.3, n: 8, speed: [0.3, 1], up: [0.5, 1.6], life: [0.25, 0.45], size: [1, 2], colors: [[1, 1, 1], col], kind: 'star', inten: 1.6, delay });
        for (let t = 0; t < 3; t++) {
          const lag = t * 0.045;
          vfx.shape({ kind: Kind.Glow, layer: 'add', x: (k) => P(Math.max(0, k - lag / FLY)).x, z: (k) => P(Math.max(0, k - lag / FLY)).z + 0.05, y: (k) => P(Math.max(0, k - lag / FLY)).y, w: 16 - t * 4, col: t ? col : [1, 1, 1], col2: col, life: FLY, delay, inten: 1.6 - t * 0.4 });
        }
      });
      const go = () => {
        sfx.play('fuse');
        buzz([12, 30, 20]);
        v.flash = 1.4;
        vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: v.x, z: v.z, y: 0.02, w: (k) => 10 + 50 * (1 - (1 - k) * (1 - k)), p1: 0.2, p2: (k) => k * k, col: [1, 1, 1], col2: col, life: 0.55, inten: 2 });
        vfx.shape({ kind: Kind.Beam, x: v.x, z: v.z + 0.01, y: 2.2, w: 90, h: (k) => 16 * (1 - k), rot: Math.PI / 2, col: [1, 1, 0.9], col2: col, p2: 0.4, life: 0.45, inten: 2 });
        vfx.burst({ x: v.x, z: v.z, y: 0.4, n: 34, speed: [0.4, 2.2], up: [1.5, 4], life: [0.5, 1], size: [1, 2], colors: [[1, 1, 1], col, [1, 0.6, 0.2]], kind: 'star', gravity: 4, drag: 1.5, inten: 2 });
        vfx.light({ x: v.x, z: v.z, y: 0.8, col, r: 3, i: 2, life: 0.6 });
        this.stage.director.flash([1, 0.95, 0.8], settings.reducedFx ? 0.08 : 0.18, 0.2);
        const s = this.stage.screenOf(v.x, v.z, 1.9);
        this.floatText('★'.repeat(f.star), s, f.star === 3 ? 'star3' : 'star2');
      };
      if (landAt > 0) setTimeout(go, landAt * 1000); else go();
    });
  }

  /** draft mode: the warband appears on the field one hero at a time, each in a pillar of its own colour */
  summon(stagger = 0.16) {
    this.syncUnits(0);
    const units = this.game.me.board.filter((u): u is UnitInst => !!u);
    const views = units.map((u) => this.vus.get(u.uid)).filter((v): v is VUnit => !!v);
    for (const v of views) v.alpha = 0;
    views.forEach((v, i) => setTimeout(() => {
      const d = HEROES[v.hero as HeroId];
      const col = [1, 0.85, 0.4] as [number, number, number];
      const n = parseInt(d.color.slice(1), 16);
      const hc = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] as [number, number, number];
      v.alpha = 1;
      v.flash = 1.3;
      const vfx = this.stage.vfx;
      vfx.shape({ kind: Kind.Beam, x: v.x, z: v.z + 0.01, y: 3, w: 110, h: (k) => 18 * (1 - k), rot: Math.PI / 2, col: [1, 1, 1], col2: hc, p2: 0.4, life: 0.5, inten: 2.2 });
      vfx.shape({ kind: Kind.Shock, layer: 'add', flat: true, x: v.x, z: v.z, y: 0.02, w: (k) => 8 + 44 * (1 - (1 - k) * (1 - k)), p1: 0.2, p2: (k) => k * k, col: [1, 1, 1], col2: hc, life: 0.5, inten: 2 });
      vfx.burst({ x: v.x, z: v.z, y: 0.3, n: 22, speed: [0.3, 1.8], up: [1.2, 3.5], life: [0.4, 0.9], size: [1, 2], colors: [[1, 1, 1], hc, col], kind: 'star', gravity: 4, drag: 1.5, inten: 2 });
      vfx.light({ x: v.x, z: v.z, y: 0.8, col: hc, r: 3, i: 2, life: 0.5 });
      sfx.play('place', 0.9, 0.9 + i * 0.05);
      if (i === views.length - 1) { sfx.play('powerup', 0.6); this.stage.director.flash([1, 0.95, 0.8], settings.reducedFx ? 0.06 : 0.14, 0.2); }
    }, (0.15 + i * stagger) * 1000));
    return 0.15 + views.length * stagger;
  }

  private levelUp() {
    sfx.play('levelup');
    buzz([8, 30, 8]);
    this.pulse('.lvlb');
    this.pulse('.units');
    const el = this.root.querySelector('.units') as HTMLElement | null;
    const r = el?.getBoundingClientRect();
    this.floatText('+1', r ? { x: r.left + r.width / 2, y: r.top - 4 * U.px } : null, 'lvlf');
    markTip('level');
    // the field answers: the placement grid breathes in and a ripple of light rolls across the empty cells
    this.stage.gridFlash = 1;
    const me = this.game.me, vfx = this.stage.vfx;
    const cx = hexX(3), cz = (hexZ(3, 4) + hexZ(3, 7)) / 2;
    for (let i = 0; i < COLS * 4; i++) {
      const col = i % COLS, row = 4 + Math.floor(i / COLS);
      const x = hexX(col, row), z = hexZ(col, row);
      const d = Math.hypot(x - cx, z - cz);
      const empty = !me.board[i];
      if (!empty) continue;
      vfx.shape({ kind: Kind.Glow, layer: 'add', flat: true, x, z, y: 0.03, w: (k) => 8 + 22 * Math.sqrt(k), h: (k) => 6 + 16 * Math.sqrt(k), col: [0.75, 1, 1], col2: [0.2, 0.55, 0.9], alpha: (k) => 1 - k, life: 0.5, delay: d * 0.06, inten: 0.8 });
      vfx.burst({ x, z, y: 0.05, n: 2, speed: [0, 0.1], up: [0.6, 1.4], life: [0.4, 0.7], size: [1, 2], colors: [[1, 1, 1], [0.6, 0.95, 1]], kind: 'star', radius: 0.3, inten: 1.4, delay: d * 0.06 + 0.05 });
    }
  }

  // ------------------------------------------------------------------ coach hints (first run only)
  private setTip(id: string, text = '', at: { x: number; y: number } | null = null, below = false) {
    if (id !== this.tipId) {
      this.tipId = id;
      clear(this.coach);
      this.coach.className = 'coach' + (id ? ' show' : '') + (below ? ' below' : '');
      if (id) this.coach.append(h('span', null, text), h('i'));
    }
    if (id && at) {
      const r = this.coach.getBoundingClientRect();
      const x = clamp(at.x - r.width / 2, 4, innerWidth - r.width - 4);
      const y = below ? at.y : at.y - r.height;
      this.coach.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
      this.coach.style.setProperty('--ax', `${Math.round(at.x - x)}px`);
    }
  }

  /** second battle onward, once: point at one of your heroes mid-fight to teach tap-to-inspect */
  private inspTipT = 0;
  private battleTip(dt: number) {
    const st = this.stage, b = st.battle;
    if (tipSeen('inspect') || this.host.fast || !b || st.battleDone || this.game.round < 2 || st.inspect >= 0) { if (this.tipId === 'inspect') this.setTip(''); return; }
    this.inspTipT += dt;
    if (this.inspTipT < 2.5) return;
    if (this.inspTipT > 7.5) { markTip('inspect'); this.setTip(''); return; }
    const u = b.units.find((x) => x.alive && x.team === 0);
    const p = u ? st.posOf(u.uid) : null;
    if (!p) { this.setTip(''); return; }
    this.setTip('inspect', 'Tap a hero to inspect', st.screenOf(p.x, p.z, p.y + 2.3));
  }

  private updateTips() {
    if (this.host.fast || this.host.sheets.isOpen() || this.drag?.active) { this.setTip(''); return; }
    const g = this.game, me = g.me;
    const owned = g.units(me).length;
    if (!tipSeen('buy') && owned === 0) {
      const card = this.shopEl.querySelector('.card[data-slot]:not(.poor)') as HTMLElement | null;
      if (card) {
        const r = card.getBoundingClientRect();
        this.setTip('buy', 'Tap to recruit', { x: r.left + r.width / 2, y: r.top - 2 * U.px });
        return;
      }
    }
    if (!tipSeen('drag') && g.round >= 2 && me.bench.some(Boolean) && g.boardCount(me) < me.level) {
      const u = me.bench.find(Boolean)!;
      const v = this.vus.get(u.uid);
      if (v && !this.sel) {
        const s = this.stage.screenOf(v.x, v.z, 1.9);
        this.setTip('drag', 'Drag onto the field', s);
        return;
      }
    }
    if (!tipSeen('level') && me.bench.some(Boolean) && g.boardCount(me) >= me.level && me.level < g.maxLevel && me.gold >= 4 && g.round >= 2) {
      const b = this.root.querySelector('.lvlb') as HTMLElement | null;
      if (b) {
        const r = b.getBoundingClientRect();
        this.setTip('level', 'Level up to field more', { x: r.left + r.width / 2, y: r.top - 2 * U.px });
        return;
      }
    }
    if (!tipSeen('fight') && tipSeen('buy') && g.round === 1 && g.boardCount(me) > 0) {
      const r = this.fightBtn.getBoundingClientRect();
      this.setTip('fight', 'Ready? Fight!', { x: r.left + r.width / 2, y: r.top - 2 * U.px });
      return;
    }
    this.setTip('');
  }

  // ------------------------------------------------------------------ keyboard (desktop)
  private onKey(e: KeyboardEvent) {
    if (this.mode === 'battle' && (e.key === 's' || e.key === 'S')) { this.cycleSpeed(); return; }
    if (this.mode !== 'plan' || this.host.sheets.isOpen()) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); this.doUndo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (this.game.isDraft && k !== ' ' && k !== 'enter' && k !== 'escape') return;
    if (k === 'd' || k === 'r') this.reroll();
    else if (k === 'f') this.buyXp();
    else if (k === 'l') this.toggleLock();
    else if (k === ' ' || k === 'enter') { e.preventDefault(); this.fightClick(); }
    else if (k === 'escape') this.select(null);
    else if (k >= '1' && k <= '5') this.buy(Number(k) - 1);
    else if (k === 'e' && this.sel) this.sellUnit(this.sel);
  }

  // ------------------------------------------------------------------ drag & drop
  private dockRect() {
    return (this.dock.querySelector('.dock-body') as HTMLElement).getBoundingClientRect();
  }
  private overDock(x: number, y: number) {
    if (this.game.isDraft) return false;
    const r = this.dockRect();
    return y >= r.top - 6 && x >= r.left - 20 && x <= r.right + 20;
  }

  // ------------------------------------------------------------------ battle inspect (tap a hero mid-fight)
  private insp!: HTMLElement;
  private inspT = 0;
  private inspGone = 0;

  private battleTap(e: PointerEvent) {
    const st = this.stage;
    if (!st.battle || this.host.sheets.isOpen()) return;
    const v = st.unitAt(e.clientX, e.clientY, st.battleVis.filter((u) => !u.dead && u.alpha > 0.1));
    const uid = v ? v.key : -1;
    if (uid < 0 || uid === st.inspect) { if (st.inspect >= 0) sfx.play('click', 0.5, 0.8); this.inspectUnit(-1); return; }
    sfx.play('click');
    buzz(6);
    markTip('inspect');
    if (this.tipId === 'inspect') this.setTip('');
    this.inspectUnit(uid);
  }

  private inspectUnit(uid: number) {
    this.stage.inspect = uid;
    this.inspT = 0;
    this.inspGone = 0;
    this.renderInspect(true);
  }

  /** compact live card for the inspected unit: portrait, stars, HP/shield, mana, damage so far, augments */
  private renderInspect(rebuild = false) {
    const st = this.stage, b = st.battle, el = this.insp;
    const u = b && st.inspect >= 0 ? b.byId.get(st.inspect) : undefined;
    el.classList.toggle('on', !!u);
    if (!u) { if (st.inspect >= 0) st.inspect = -1; return; }
    if (rebuild || el.dataset.uid !== String(u.uid)) {
      el.dataset.uid = String(u.uid);
      clear(el);
      el.style.setProperty('--tc', u.team === 0 ? '#5ad8ff' : '#ff6166');
      el.classList.toggle('foe', u.team !== 0);
      append(el, [
        h('div', { class: 'bi-head' },
          h('span', { class: 'bi-face' }, heroCanvas(u.hero, 22, 22)),
          h('div', { class: 'bi-n' },
            h('b', { class: 'mini' }, HEROES[u.hero].name.toUpperCase()),
            h('span', { class: 'bi-st' }, Array.from({ length: u.star }, () => icon('star', { mini: true, color: '#ffd45a' })))),
          h('span', { class: 'bi-side mini' }, u.team === 0 ? 'ALLY' : 'FOE')),
        h('div', { class: 'bi-bar hp' }, h('i'), h('em'), h('span', { class: 'mini' })),
        h('div', { class: 'bi-bar mp' }, h('i'), h('span', { class: 'mini' })),
        h('div', { class: 'bi-stats mini' }),
        h('div', { class: 'bi-fx' }),
        u.augments.length ? h('div', { class: 'bi-augs' }, u.augments.map((id) => { const a = AUGS[id]; return a ? icon(a.icon, { color: TIER_INFO[a.tier].color }) : null; })) : null,
      ]);
    }
    const max = Math.max(1, u.maxHp), sh = u.shield;
    const hpEl = el.querySelector('.bi-bar.hp') as HTMLElement, mpEl = el.querySelector('.bi-bar.mp') as HTMLElement;
    (hpEl.querySelector('i') as HTMLElement).style.width = `${(Math.max(0, u.hp) / max) * 100}%`;
    (hpEl.querySelector('em') as HTMLElement).style.width = `${Math.min(1, sh / max) * 100}%`;
    (hpEl.querySelector('span') as HTMLElement).textContent = `${Math.max(0, Math.round(u.hp))} / ${Math.round(max)}` + (sh > 0 ? ` +${Math.round(sh)}` : '');
    const mm = Math.max(1, u.stat('mana'));
    (mpEl.querySelector('i') as HTMLElement).style.width = `${Math.min(1, u.mana / mm) * 100}%`;
    (mpEl.querySelector('span') as HTMLElement).textContent = `${Math.round(u.mana)} / ${Math.round(mm)}`;
    const stats = el.querySelector('.bi-stats') as HTMLElement;
    stats.textContent = `DMG ${Math.round(u.dmgDealt)}` + (u.healed > 0 ? `  HEAL ${Math.round(u.healed)}` : '') + `  TAKEN ${Math.round(u.dmgTaken)}`;
    // active statuses as small coloured tags (rebuilt only when the set changes)
    const fxEl = el.querySelector('.bi-fx') as HTMLElement;
    const tags = STATUS_TAGS.filter(([k]) => u.has(k));
    const sig = tags.map((t) => t[0]).join(',');
    if (fxEl.dataset.sig !== sig) {
      fxEl.dataset.sig = sig;
      clear(fxEl);
      for (const [, name, col] of tags) fxEl.appendChild(h('span', { class: 'bi-tag mini', style: `--sc:${col}` }, name));
    }
    el.classList.toggle('dead', !u.alive);
    if (!u.alive) {
      // fallen: the card greys out, then closes on its own
      this.inspGone += 0.1;
      if (this.inspGone > 1.6) this.inspectUnit(-1);
    }
  }

  private onCanvasDown(e: PointerEvent) {
    if (this.mode === 'battle' && !this.drag) { this.battleTap(e); return; }
    if (this.mode !== 'plan' || this.drag || this.host.sheets.isOpen()) return;
    sfx.unlock();
    const st = this.stage;
    const v = st.unitAt(e.clientX, e.clientY, [...st.planUnits, ...st.benchUnits]);
    const inst = v ? this.game.units(this.game.me).find((u) => u.uid === v.key) : undefined;
    if (!v || !inst) {
      // tap-to-place for a selected hero, otherwise clear the selection
      if (this.sel && !this.placeSelected(e.clientX, e.clientY)) this.select(null);
      return;
    }
    const d: Drag = { kind: 'unit', inst, v, x0: e.clientX, y0: e.clientY, t0: performance.now(), active: false, id: e.pointerId, hold: 0 };
    d.hold = window.setTimeout(() => {
      if (this.drag === d && !d.active) {
        this.drag = null;
        sfx.play('click');
        buzz(10);
        this.select(null);
        this.host.sheets.unitInfo(inst);
      }
    }, HOLD_MS);
    this.drag = d;
  }

  private onCardDown(e: PointerEvent, slot: number, el: HTMLElement) {
    if (this.mode !== 'plan' || this.drag) return;
    sfx.unlock();
    e.preventDefault();
    const hero = this.game.me.shop[slot];
    if (!hero) return;
    this.select(null);
    const v: VUnit = {
      key: 900000 + slot, hero, star: 1, team: 0, x: 0, z: 0, y: 0.3, fx: 0.45, fz: 0.9, anim: 'idle', animT: 0, flash: 0, tint: [1, 1, 1], alpha: 0,
      bars: false, hp: 1, maxHp: 1, shield: 0, mana: 0, maxMana: 1, special: 0, specialReady: false, dead: false, augs: 0, lifted: true,
    };
    el.classList.add('press');
    // show which synergies this hero would advance while the finger is down
    this.preview = hero;
    this.renderTraits();
    const d: Drag = { kind: 'shop', slot, hero, x0: e.clientX, y0: e.clientY, t0: performance.now(), active: false, id: e.pointerId, el, ghost: null, v, hold: 0 };
    d.hold = window.setTimeout(() => {
      if (this.drag === d && !d.active) {
        el.classList.remove('press');
        this.drag = null;
        this.clearPreview();
        sfx.play('click');
        buzz(10);
        this.host.sheets.heroInfo(hero, { shopSlot: slot });
      }
    }, HOLD_MS);
    this.drag = d;
  }

  private clearPreview() {
    if (!this.preview) return;
    this.preview = null;
    this.renderTraits();
  }

  private onMove(e: PointerEvent) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const dist = Math.hypot(e.clientX - d.x0, e.clientY - d.y0);
    if (!d.active) {
      if (dist < 7) return;
      d.active = true;
      clearTimeout(d.hold);
      const m = this.metrics();
      if (d.kind === 'shop') {
        d.el.classList.add('lifted');
        d.ghost = h('div', { class: `ghost c${HEROES[d.hero].cost}`, style: `--tc:${costColor(HEROES[d.hero].cost)}` }, heroCanvas(d.hero, m.cardW - 4, m.cardW - 4));
        this.fx.appendChild(d.ghost);
      } else {
        this.select(null);
        d.v.lifted = true;
        this.root.classList.add('dragging-unit');
        d.ghost = h('div', { class: `ghost hide c${HEROES[d.inst.hero].cost}` }, heroCanvas(d.inst.hero, m.cardW - 4, m.cardW - 4));
        this.fx.appendChild(d.ghost);
        const val = this.game.sellValue(d.inst);
        const sv = this.root.querySelector('.sellv');
        if (sv) { clear(sv); sv.append(icon('coin'), h('b', null, `+${val}`)); }
        sfx.play('click', 0.5, 1.3);
        buzz(6);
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
    clearTimeout(d.hold);
    const st = this.stage;
    st.showGrid = !!this.sel;
    st.highlight = null;
    st.benchHighlight = -1;
    this.root.classList.remove('dragging-unit', 'sell-hot');
    const g = this.game, me = g.me;
    if (d.kind === 'shop') {
      d.el.classList.remove('press', 'lifted');
      d.ghost?.remove();
      this.clearPreview();
      if (!d.active) {
        if (performance.now() - d.t0 < HOLD_MS) this.buy(d.slot);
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
      // tap: select (tap again to deselect)
      sfx.play('click', 0.8, this.sel === d.inst ? 0.9 : 1.15);
      buzz(5);
      this.select(this.sel === d.inst ? null : d.inst);
      return;
    }
    if (this.overDock(e.clientX, e.clientY)) { this.sellUnit(d.inst); return; }
    const pk = st.pick(e.clientX, e.clientY);
    let ok = false;
    this.snapshot();
    if (pk.board && pk.board.row >= 4) {
      ok = g.move(me, d.inst, { board: (pk.board.row - 4) * COLS + pk.board.col });
      if (!ok) this.boardFull();
    } else if (pk.bench !== undefined) ok = g.move(me, d.inst, { bench: pk.bench });
    if (ok) { sfx.play('place'); buzz(8); markTip('drag'); }
    else this.undo.pop();
    this.syncUnits();
  }

  cancelDrag() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    clearTimeout(d.hold);
    if (d.kind === 'shop') { d.el.classList.remove('press', 'lifted'); d.ghost?.remove(); this.clearPreview(); }
    else { d.v.lifted = false; d.v.alpha = 1; d.ghost?.remove(); }
    this.stage.showGrid = false;
    this.stage.highlight = null;
    this.stage.benchHighlight = -1;
    this.root.classList.remove('dragging-unit', 'sell-hot');
  }

  /** for tests / automation */
  debugState() {
    const g = this.game;
    return { round: g.round, phase: g.phase, gold: g.me.gold, level: g.me.level, board: g.boardCount(g.me), bench: g.me.bench.filter(Boolean).length, mode: this.mode, maxLevel: MODES[g.mode].maxLevel, undo: this.undo.length, sel: this.sel?.uid ?? null };
  }
}

export type { ClassId };
