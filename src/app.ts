/**
 * The game app: boots the renderer + stage, then runs the flow
 * menu → plan → battle → result → augment → ... → game over.
 *
 * URL flags (debug / automation):
 *   ?fast            no planning timer, 4x battles, short banners
 *   ?play=5v5|10v10  skip the menu and start a run (add &draft for draft mode)
 *   ?seed=N          run seed      ?gold=N  starting gold (with ?fast)
 * Recording hooks (same as the lab): window.__manual = true stops the RAF
 * loop; window.__frame(dt) advances one frame. window.__app exposes the app.
 */
import { Renderer } from './render/renderer';
import { PPU, GROUND } from './render/proj';
import { loadSheets } from './render/sprites';
import { Stage } from './view/stage';
import { Battle, type UnitSpec } from './sim/battle';
import { HERO_IDS, type HeroId } from './data/heroes';
import { Rng } from './sim/rng';
import { classCounts } from './sim/traits';
import { Game, type Mode, type Variant } from './game/game';
import { DraftUI } from './ui/draft';
import { sfx, music } from './audio/sfx';
import { h, measure, U } from './ui/core';
import { installStyle } from './ui/style';
import { settings, saveSettings } from './ui/settings';
import { Sheets } from './ui/sheets';
import { Hud } from './ui/hud';
import { loadingScreen, mainMenu, pauseMenu } from './ui/menu';
import { AugmentUI, resultBanner, gameOverScreen, type RunStats } from './ui/phases';
import { Callouts } from './ui/typer';
import { TIER_INFO } from './data/augments';

/** opaque pages that cover the whole canvas once shown */
const COVERS = '.mt-screen.in, .pv-wrap.in, .gx.in';

type W = { __manual?: boolean; __frame?: (dt: number) => void; __stage?: Stage; __app?: App };

export async function startApp(canvas: HTMLCanvasElement, ui: HTMLElement) {
  installStyle();
  ui.classList.add('ui-root');
  measure(ui);
  const load = loadingScreen(ui);
  const r = new Renderer(canvas);
  const stage = new Stage(r);
  const resize = () => {
    r.resize(innerWidth, innerHeight, devicePixelRatio || 1);
    measure(ui);
    stage.layout();
  };
  resize();
  let prog = 0;
  await Promise.all([
    loadSheets(r.gl, [...HERO_IDS], (f) => { prog = f; load.set(f * 0.85); }),
    document.fonts.load(`10px Aether`).catch(() => null),
    document.fonts.load(`bold 10px Aether`).catch(() => null),
    document.fonts.load(`10px "Aether Mini"`).catch(() => null),
  ]);
  void prog;
  await stage.init();
  r.warm();
  load.set(1);
  const app = new App(r, stage, ui);
  addEventListener('resize', () => { resize(); app.onResize(); });
  load.done();
  app.boot();
}

class App {
  sheets: Sheets;
  hud: Hud | null = null;
  aug: AugmentUI | null = null;
  draft: DraftUI | null = null;
  /** the variant picked on the home screen (its demo arena matches it) */
  private menuVariant = 'classic';
  game!: Game;
  speed = 1;
  fast: boolean;
  /** rune callouts: special names, legendary titles, banners */
  words: Callouts;
  /** my result per finished round (timeline) */
  history: ('win' | 'loss' | 'draw')[] = [];
  private q = new URLSearchParams(location.search);
  private screen: 'menu' | 'game' | 'over' = 'menu';
  private menuEl: HTMLElement | null = null;
  private overEl: HTMLElement | null = null;
  private layer: HTMLElement;
  private quietWorld = true;
  private resTarget = { top: 60, bottom: 200 };
  private demo: Battle | null = null;
  private demoSeed = 1;
  stats: RunStats = { wins: 0, losses: 0, draws: 0, bestStreak: 0, fusions: 0, augments: 0, rerolls: 0, dealt: 0 };

  constructor(public r: Renderer, public stage: Stage, public ui: HTMLElement) {
    this.fast = this.q.has('fast');
    this.layer = h('div', { class: 'layer' });
    ui.appendChild(this.layer);
    this.words = new Callouts(ui);
    this.sheets = new Sheets(ui, {
      get game() { return app.screen === 'game' ? app.game : null; },
      buy: (slot) => this.hud?.buy(slot),
      // draft mode has no selling: no sell button on the hero sheet
      get sell() { return app.screen === 'game' && app.game?.isDraft ? undefined : (u: import('./game/game').UnitInst) => app.hud?.sellUnit(u); },
    });
    const app = this;
    // world sounds stay quiet behind the menu
    const baseCtx = stage.ctx.bind(stage);
    stage.ctx = () => {
      const c = baseCtx();
      if (this.quietWorld) c.sound = () => {};
      return c;
    };
    // reduced effects: soften the director
    const d = stage.director;
    const shake = d.shake, flash = d.flash, ca = d.ca;
    d.shake = (px, dur) => shake(settings.reducedFx ? px * 0.3 : px, dur);
    d.flash = (c, a, dur) => flash(c, settings.reducedFx ? a * 0.35 : a, dur);
    d.ca = (a, dur) => ca(settings.reducedFx ? 0 : a, dur);
    // legendary cinematics: just the name, typed big in the rune face (the subtitle is dropped on purpose)
    stage.onTitle = (n, _s, c, dur) => { if (this.screen === 'game') this.words.title(n, c, dur); };
    // hero specials are not named in battle (only legendary cinematics get a title)
    stage.onBattleEnd = () => this.battleEnded();
    stage.onOvertime = () => {
      if (this.screen !== 'game' || this.words.titleActive) return;
      this.words.banner('Overtime', '#ff8a5a', { y: Math.round(innerHeight * 0.2), scale: 2, hold: 0.6, speed: 0.05 });
    };
    this.applySettings();
    const w = window as unknown as W;
    w.__stage = stage;
    w.__app = this;
    w.__frame = (dt) => this.frame(dt);
    let last = performance.now();
    let errs = 0;
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      try {
        if (!w.__manual) this.frame(dt);
      } catch (err) {
        // keep the UI alive even if a world frame fails
        if (errs++ < 5) console.error(err);
      }
    };
    requestAnimationFrame(loop);
    addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
  }

  boot() {
    const play = this.q.get('play');
    if (play === '5v5' || play === '10v10') this.play(play, this.q.has('draft') ? 'draft' : 'classic');
    else this.menu();
  }

  applySettings() {
    sfx.setMuted(settings.muted);
    music.setEnabled(settings.music);
    sfx.setVolumes(settings.fxVol, settings.musicVol);
    this.stage.shakeScale = settings.shake ? 1 : 0;
  }

  onResize() {
    this.draft?.onResize();
    this.hud?.relayout();
    this.updateReserve();
  }

  // ------------------------------------------------------------------ frame
  /** when an opaque full-screen page (hub, battle preview, summon) has fully faded in, the world is hidden */
  private coverT = 0;
  private worldHidden(dt: number) {
    const c = this.ui.querySelector(COVERS);
    this.coverT = c ? this.coverT + dt : 0;
    return this.coverT > 0.5;
  }

  frame(dt: number) {
    const st = this.stage;
    // nothing of the world shows behind an opaque page: skip its update and its whole GPU frame
    // (the hub and the live preview otherwise paid for an invisible battle on every frame)
    if (this.worldHidden(dt)) { this.words.update(dt); return; }
    // glide the camera when the HUD's reserved space changes
    const rs = st.reserve;
    let moved = false;
    for (const k of ['top', 'bottom'] as const) {
      const d = this.resTarget[k] - rs[k];
      if (Math.abs(d) > 0.25) { rs[k] += d * Math.min(1, dt * 7); moved = true; }
      else if (d !== 0) { rs[k] = this.resTarget[k]; moved = true; }
    }
    if (moved) st.layout();
    const inBattle = !!st.battle && !st.battleDone;
    const sp = inBattle ? this.speed * (this.fast ? 4 : 1) : 1;
    st.update(dt * sp);
    this.hud?.update(dt);
    this.aug?.update();
    this.draft?.update(dt);
    this.words.update(dt);
    st.render(dt * sp);
  }

  private updateReserve() {
    if (this.screen === 'game' && this.hud) {
      const r = this.hud.reserveFor(this.hud.mode);
      // the board is width-bound on phones: hand the spare height to the sky so the bench sits on the dock
      const fr = this.stage.frame;
      const need = (fr.zBottom - fr.zTop) * PPU * GROUND * (this.r.scale / (devicePixelRatio || 1));
      const top = this.hud.mode === 'battle' ? r.top : Math.max(r.top, innerHeight - r.bottom - need - 2 * U.px);
      this.resTarget = { top, bottom: r.bottom };
    } else if (this.menuEl) {
      const top = this.menuEl.querySelector('.menu-top')!.getBoundingClientRect();
      const bot = this.menuEl.querySelector('.menu-bottom')!.getBoundingClientRect();
      this.resTarget = { top: Math.max(0, top.bottom - 8 * U.px), bottom: Math.max(0, innerHeight - bot.top - 6 * U.px) };
    }
  }

  // ------------------------------------------------------------------ menu
  menu() {
    this.screen = 'menu';
    music.play('calm');
    this.quietWorld = true;
    this.words.clear();
    this.sheets.close(true);
    this.hud?.destroy();
    this.hud = null;
    this.aug?.destroy();
    this.aug = null;
    this.draft?.destroy();
    this.draft = null;
    this.overEl?.remove();
    this.overEl = null;
    this.stage.endBattle();
    this.menuEl = mainMenu(this.layer, { sheets: this.sheets, play: (m, v) => this.play(m, v), variant: (v) => { this.menuVariant = v; this.stage.noBench = v === 'draft'; }, applySettings: () => this.applySettings() });
    requestAnimationFrame(() => this.updateReserve());
    this.startDemo();
  }

  private demoN = 0;
  private startDemo() {
    const rng = new Rng(this.demoSeed++ * 7919 + 13);
    const pick = () => rng.pick([...HERO_IDS]) as HeroId;
    const cells = [[3, 4], [2, 4], [4, 4], [1, 5], [5, 5]];
    const specs: UnitSpec[] = [];
    let uid = 1;
    for (const team of [0, 1] as const) {
      cells.forEach(([col, row]) => {
        const c = team === 0 ? { col, row } : { col: 6 - col, row: 7 - row };
        specs.push({ uid: uid++, hero: pick(), star: rng.next() < 0.3 ? 2 : 1, team, col: c.col, row: c.row, augments: [] });
      });
    }
    const tA = classCounts(specs.filter((s) => s.team === 0)), tB = classCounts(specs.filter((s) => s.team === 1));
    this.demo = new Battle(specs, this.demoSeed, { traits: [tA, tB] });
    this.stage.planUnits = [];
    this.stage.benchUnits = [];
    this.stage.noBench = this.menuVariant === 'draft';
    this.stage.startBattle(this.demo);
    // the title screen's demo fights drift through the island's moods: day, golden hour, dusk, night, storm, snow
    this.stage.setTimeOfDay([1, 3, 4, 5, 9, 12][this.demoN++ % 6]);
  }

  // ------------------------------------------------------------------ run
  play(mode: Mode, variant: Variant = 'classic') {
    this.draft?.destroy();
    this.draft = null;
    this.menuEl?.remove();
    this.menuEl = null;
    this.overEl?.remove();
    this.overEl = null;
    this.sheets.close(true);
    this.stage.endBattle();
    this.demo = null;
    this.hud?.destroy();
    this.screen = 'game';
    this.quietWorld = false;
    music.play('calm');
    const seed = this.q.has('seed') ? Number(this.q.get('seed')) : undefined;
    this.game = new Game(mode, seed, settings.name || 'You', variant);
    if (this.fast && this.q.has('gold')) { this.game.me.gold = Number(this.q.get('gold')); this.game.changed(); }
    this.stats = { wins: 0, losses: 0, draws: 0, bestStreak: 0, fusions: 0, augments: 0, rerolls: 0, dealt: 0 };
    this.history = [];
    this.words.clear();
    this.speed = settings.battleSpeed;
    this.hud = null;
    this.stage.noBench = this.game.isDraft;
    this.stage.layout();
    if (this.game.isDraft) {
      // the draft table sits over the empty arena; the HUD arrives with the warband
      this.resTarget = { top: 60 * U.px, bottom: 120 * U.px };
      this.draft = new DraftUI({ game: this.game, sheets: this.sheets, fast: this.fast, openPause: () => this.openPause(), done: () => this.draftDone() }, this.layer);
      return;
    }
    this.hud = new Hud(this, this.layer);
    this.hud.setMode('plan');
    this.hud.startTimer();
    this.updateReserve();
    this.roundSplash();
  }

  private draftDone() {
    this.draft?.destroy();
    this.draft = null;
    if (this.screen !== 'game' || this.game.phase !== 'plan') return;
    this.hud = new Hud(this, this.layer);
    this.hud.setMode('plan');
    this.hud.startTimer();
    this.updateReserve();
    const t = this.hud.summon(this.fast ? 0.02 : 0.16);
    setTimeout(() => { if (this.screen === 'game') this.roundSplash(); }, this.fast ? 50 : Math.round(t * 1000) + 150);
  }

  setSpeed(s: number) {
    this.speed = s;
    settings.battleSpeed = s as 1 | 2 | 3;
    saveSettings();
  }

  openPause() {
    pauseMenu(this.sheets, { resume: () => {}, quit: () => this.menu(), applySettings: () => this.applySettings() });
  }

  fight() {
    const g = this.game;
    if (!this.hud || g.phase !== 'plan') return;
    this.sheets.close(true);
    this.hud.cancelDrag();
    const b = g.startBattles();
    this.stage.startBattle(b);
    this.hud.setMode('battle');
    this.speed = settings.battleSpeed;
    this.updateReserve();
    sfx.play('fight');
    music.play('battle');
    const opp = g.players[g.battleOpp];
    this.fightSplash(opp?.name ?? 'Ghost', opp?.color ?? '#888');
  }

  private battleEnded() {
    if (this.screen === 'menu') {
      // only the demo that just ended may queue the next one (a game started and quit in between
      // already started a fresh demo; restarting it again cut that one short)
      const d = this.demo;
      setTimeout(() => { if (this.screen === 'menu' && this.demo === d) this.startDemo(); }, 2200);
      return;
    }
    if (this.screen !== 'game') return;
    setTimeout(() => this.afterBattle(), this.fast ? 250 : 1100);
  }

  private afterBattle() {
    const g = this.game, me = g.me;
    if (g.phase !== 'battle') return;
    // the result banner takes the centre: a legendary title still on screen bows out
    this.words.dismissAll('title');
    const hpBefore = me.hp;
    // who carried this fight (my side is team 0)
    const top = (this.stage.battle?.units ?? []).filter((u) => u.team === 0).sort((a, b) => b.dmgDealt - a.dmgDealt).slice(0, 3)
      .map((u) => ({ hero: u.hero, dmg: Math.round(u.dmgDealt), star: u.star }));
    // snapshot the warband: elimination clears the board inside finishBattles
    this.stats.team = g.units(g.me).filter((u) => g.me.board.includes(u)).map((u) => ({ hero: u.hero, star: u.star }));
    g.finishBattles();
    const opp = g.players[g.battleOpp];
    const res = me.lastResult ?? 'draw';
    this.history[g.round - 1] = res;
    if (res === 'win') { this.stats.wins++; this.stats.dealt += opp?.lastDamage ?? 0; }
    else if (res === 'loss') this.stats.losses++;
    else this.stats.draws++;
    this.stats.bestStreak = Math.max(this.stats.bestStreak, me.streak);
    music.play('calm');
    const income = { base: 5, interest: g.interest(me), streak: g.streakBonus(me), win: res === 'win' ? 1 : 0 };
    this.hud?.render();
    resultBanner(this.layer, {
      res, oppName: opp?.name ?? 'Ghost', oppColor: opp?.color ?? '#888', dmgTaken: me.lastDamage, dmgDealt: opp?.lastDamage ?? 0,
      hpBefore, hpAfter: me.hp, income, streak: me.streak, noGold: g.isDraft, top,
    }, () => this.afterResult(), this.fast, this.words);
  }

  private afterResult() {
    const g = this.game;
    this.stage.endBattle();
    if (g.phase === 'over') { this.gameOver(); return; }
    g.beginAugment();
    this.hud?.setMode('idle');
    this.updateReserve();
    this.hud?.syncUnits();
    this.aug = new AugmentUI({
      game: g, stage: this.stage,
      syncUnits: () => this.hud?.syncUnits(),
      floatText: (t, at, cls) => this.hud?.floatText(t, at, cls),
      done: (applied?: boolean) => this.augmentDone(!!applied),
    }, this.layer);
  }

  private augmentDone(applied: boolean) {
    if (applied) this.stats.augments++;
    this.aug?.destroy();
    this.aug = null;
    if (!this.hud) return;
    this.hud.setMode('plan');
    this.hud.startTimer();
    this.hud.render();
    this.updateReserve();
    this.roundSplash();
  }

  private gameOver() {
    const g = this.game;
    this.stats.fusions = g.fusions.length;
    this.hud?.destroy();
    this.hud = null;
    this.screen = 'over';
    music.play('calm');
    this.resTarget = { top: 40, bottom: 40 };
    this.overEl = gameOverScreen(this.layer, g, this.stats, () => this.play(g.mode, g.variant), () => this.menu());
  }

  /** "ROUND N" typed in the rune face; special augment rounds get a small tier kicker */
  private roundSplash() {
    const g = this.game;
    this.stage.setTimeOfDay(g.round);
    const fixed = g.fixedTier();
    const y = Math.round(innerHeight * 0.36);
    this.words.banner(`Round ${g.round}`, '#f1ecff', { y, scale: 3, hold: this.fast ? 0.1 : 0.55, speed: 0.045 });
    if (fixed) this.kicker(fixed.label.toUpperCase(), TIER_INFO[fixed.tier].color, y);
  }

  private fightSplash(opp: string, color: string) {
    const y = Math.round(innerHeight * 0.36);
    this.words.banner('Fight!', '#ffd45a', { y, scale: 4, hold: this.fast ? 0.05 : 0.35, speed: 0.04 });
    this.kicker('VS ' + opp.toUpperCase(), color, y);
  }

  private kicker(text: string, color: string, y: number) {
    const el = h('div', { class: 'kicker mini', style: `top:${y}px;color:${color}` }, text);
    this.layer.appendChild(el);
    setTimeout(() => el.remove(), this.fast ? 500 : 1600);
  }
}
