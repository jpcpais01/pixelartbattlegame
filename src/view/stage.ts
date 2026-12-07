/**
 * The stage: owns the camera, map, unit sprites, VFX, director (camera/post
 * timeline), in-world overlay (bars, numbers) and the live battle playback.
 */
const SKIN_EMIS = 0.5;
import { Renderer, Kind, type DrawItem, type RGBA } from '../render/renderer';
import { Cam, PPU, PX, GROUND, HEIGHT } from '../render/proj';
import { sheet, dirFor, dirCount, frameOf, hasSheet, touch, ensureTex, skinKey } from '../render/sprites';
import { unitSkin, skinAura } from './fx/skinned';
import type { FrameRect } from '../render/spriteTypes';
import { makePixFont, type PixFont } from '../render/pixfont';
import { texFromImage, loadImage, type Tex } from '../render/gl';
import { Vfx, hexc, type C3, type FxOut, E } from './vfx';
import { createMap, mapEnv, type MapLayer } from './map';
import type { Battle, SimEvent, Unit } from '../sim/battle';
import { DT } from '../sim/battle';
import { HEROES, type HeroId } from '../data/heroes';
import { hexX, hexZ, benchX, BENCH_Z, BENCH, nearestCell, HEX_W } from '../sim/hex';
import type { Director, FxCtx, ProjState, ActEv, HeroFx, Cinematic } from './fx/api';
import { HERO_FX, LEGENDARY_FX } from './fx/registry';
import { commonFx } from './fx/common';
import MAP_META from '../gen/map/map.json';
import { sfx, music } from '../audio/sfx';

export interface VUnit {
  key: number;
  hero: HeroId;
  star: number;
  team: 0 | 1;
  x: number;
  z: number;
  y: number;
  fx: number;
  fz: number;
  anim: string;
  animT: number;
  flash: number;
  /** colour of the hit flash (damage type); white when absent */
  flashCol?: [number, number, number];
  tint: [number, number, number];
  alpha: number;
  bars: boolean;
  hp: number;
  maxHp: number;
  shield: number;
  mana: number;
  maxMana: number;
  special: number;
  specialReady: boolean;
  dead: boolean;
  lifted?: boolean;
  frozen?: boolean;
  /** sprite scale (Giantform grows the hero) */
  scale?: number;
  augs: number;
}

interface UState {
  hitT: number;
  /** hit flash colour by damage type (gold crits, violet magic): coloured flashes read better than white blobs */
  hitCol?: [number, number, number];
  /** death knock: the fallen body skids a little away from whoever felled it */
  dieDx?: number;
  dieDz?: number;
  /** when the unit began its victory cheer */
  vicT?: number;
  /** HP bar: lagging damage trail, its hold start, last seen hp and draw time */
  trail?: number;
  trailHold?: number;
  barHp?: number;
  barT?: number;
  hitK?: number;
  holdT?: number;
  lastStep?: number;
  deathT: number;
  lastFrame: FrameRect | null;
  lastPts: Record<string, [number, number]> | null;
  lastFlip: boolean;
  lastScale?: number;
  idlePh: number;
  runPh?: number;
  runAt?: number;
  lastDir?: number;
  face?: number;
  faceT?: number;
}

/** sim fx names that are elemental reactions, with the word and colour shown over the target */
const REACT_WORDS: Record<string, [string, C3]> = {
  shatter: ['SHATTER', [0.72, 0.95, 1]],
  melt: ['MELT', [1, 0.72, 0.45]],
  blight: ['BLIGHT', [0.7, 1, 0.38]],
};

interface Num {
  x: number;
  z: number;
  y: number;
  text: string;
  col: C3;
  t: number;
  life: number;
  big: boolean;
  vx: number;
  heal?: number;
  dmg?: number;
  dt?: string;
  /** a reaction word (letters get a pixel of spacing) */
  word?: boolean;
  amt?: number;
}

interface Track {
  from: number;
  to: number;
  t: number;
  inD: number;
  hold: number;
  outD: number;
}

/** slowest the battle runs under a cinematic (slow motion instead of a hard pause) */
const CINE_MIN_SPEED = 0.1;
/** run-cycle loops per world unit travelled (one loop = two strides) */
const RUN_CYCLE_PER_UNIT = 0.81;
/** how fast a unit visibly turns (rad/s): turns sweep through the in-between facings */
const TURN_RATE = 11;
const TEAM_COL: [C3, C3] = [[0.35, 0.85, 1], [1, 0.38, 0.4]];
/** contact shadow width (art px) per hero footprint */
const SHADOW_W: Record<string, number> = { halvard: 24, elowen: 20, rook: 22, hilde: 24, sayo: 22, tomo: 30, vesper: 22, grimmet: 32, sable: 24, lumi: 22 };

const DOT_SLOT: Record<string, number> = { burn: 0, bleed: 1, poison: 2, phys: 3, magic: 4, true: 5 };
const DOT_COL: Record<string, C3> = { burn: [1, 0.6, 0.25], bleed: [1, 0.38, 0.38], poison: [0.6, 0.95, 0.35] };

/** storm puddle spots on the plaza: world x, z and size (units) */
const PUDDLES: [number, number, number][] = [
  [-3.2, -3.6, 1.2], [2.6, -2.4, 0.9], [-1.5, 0.9, 0.8], [3.4, 1.8, 1.1], [-3.6, 2.9, 1.0],
  [0.9, 3.9, 0.9], [1.6, -4.3, 0.8], [-0.4, -2.0, 0.7], [-2.5, -0.7, 0.6], [2.1, 0.3, 0.6],
];

export class Stage {
  cam = new Cam();
  vfx: Vfx;
  map!: MapLayer;
  font: PixFont;
  time = 0;
  battle: Battle | null = null;
  private evIdx = 0;
  private acc = 0;
  private us = new Map<number, UState>();
  private nums: Num[] = [];
  /** the final kill of the current battle already got its slow-motion beat */
  private finalBlow = false;
  private projs = new Map<number, ProjState & { end: number; t0: number; src0: number }>();
  private pendingImpacts: ActEv[] = [];
  private cine: { c: Cinematic; t: number; hurry?: boolean } | null = null;
  private cineQueue: { ev: Extract<SimEvent, { type: 'legendary' }> }[] = [];
  /** units the plan view shows (set by the app each frame) */
  planUnits: VUnit[] = [];
  benchUnits: VUnit[] = [];
  /** reserved screen space in CSS px (HUD) */
  reserve = { top: 80, bottom: 200, left: 0, right: 0 };
  highlight: { col: number; row: number; ok: boolean } | null = null;
  benchHighlight = -1;
  /** draft games have no bench: plain paving over the pads, no pad rings, no bench picking */
  noBench = false;
  /** the strip of ground the camera frames (board + bench; kept in draft so both look alike) */
  get frame() {
    return this.map?.frame ?? { zTop: -5, zBottom: 5.5 };
  }
  showGrid = false;
  battleDone = false;
  /** stage time of the last enemy death (bench heroes hop in support) */
  benchCheer = -9;
  onTitle: (name: string, sub: string, color: string, dur: number) => void = () => {};
  onBattleEnd: () => void = () => {};
  /** overtime began (damage ramps, healing fades) */
  onOvertime?: () => void;
  // ui: a hero's special just started (name callouts)
  onSpecial?: (uid: number, heroId: string) => void;
  // director state
  private shakeAmp = 0;
  /** user setting: 0 disables screen shake */
  shakeScale = 1;
  private shakeT = 0;
  private flashC: C3 = [1, 1, 1];
  private flashA = 0;
  private flashD = 0.1;
  private hitstopT = 0;
  private lastStop = -9;
  private slowT = 0;
  private slowS = 1;
  private slowD = 1;
  private boltT = 4;
  simSpeedV = 1;
  private caT = 0;
  private caA = 0;
  private zoomTr: (Track & { x: number; z: number }) | null = null;
  private darkTr: Track | null = null;
  private desatTr: Track | null = null;
  /** latest special caster (desat spotlight) */
  private focusU = -1;
  private focusT = -99;
  private keepU = -1;
  private tintTr: (Track & { col: C3 }) | null = null;
  private skyTr: (Track & { top: C3; bot: C3; cloud: C3; dark: number }) | null = null;
  private letter = 0;
  private letterTo = 0;
  private speedT = 0;
  private speedA = 0;
  private speedX = 0;
  private speedZ = 0;
  private shocks: { x: number; z: number; s: number; v: number; t: number; d: number }[] = [];
  zoomNow = 1;
  focusNow: [number, number] = [0.5, 0.5];
  private camBaseZ = 0;

  constructor(public r: Renderer) {
    this.vfx = new Vfx((uid) => this.posOf(uid));
    this.font = makePixFont(r.gl);
  }

  async init() {
    const urls = new Set<string>();
    for (const f of [...Object.values(HERO_FX), ...Object.values(LEGENDARY_FX)]) for (const a of f.assets ?? []) urls.add(a);
    await Promise.all([
      createMap(this.r).then((m) => { this.map = m; }),
      ...[...urls].map(async (u) => {
        try {
          if (u.endsWith('.json')) this.assets.set(u, await (await fetch(u)).json());
          else this.assets.set(u, texFromImage(this.r.gl, await loadImage(u)));
        } catch (err) { console.warn('asset failed', u, err); }
      }),
    ]);
    this.layout();
  }
  private assets = new Map<string, unknown>();

  // ------------------------------------------------------------------ layout
  layout() {
    const r = this.r;
    this.cam.iw = r.iw;
    this.cam.ih = r.ih;
    const dpr = r.sw / Math.max(1, r.canvas.clientWidth || innerWidth);
    const k = dpr / r.scale; // css px -> internal px
    const top = this.reserve.top * k, bottom = this.reserve.bottom * k;
    const { zTop, zBottom } = this.frame;
    // fit [zTop, zBottom] into [top, ih-bottom]
    const avail = r.ih - top - bottom;
    const need = (zBottom - zTop) * PPU * GROUND;
    const midZ = (zTop + zBottom) / 2;
    this.cam.cy = 0.5;
    // too tall for the gap (landscape plan): keep the bench on the dock and let the sky headroom above the top row go
    const midY = top + avail / 2 - Math.max(0, need - avail) * 0.5;
    // sy(z) = (z - cam.z)*PPU*GROUND + ih/2 => choose cam.z so sy(midZ) = midY
    this.camBaseZ = midZ - (midY - r.ih / 2) / (PPU * GROUND);
    this.cam.z = this.camBaseZ;
    this.cam.x = 0; // board centre
  }

  // ------------------------------------------------------------------ battle
  /** drop any running cinematic cleanly and put the camera back */
  private resetCinema() {
    if (this.cine && this.battle) { try { this.cine.c.end?.(this.ctx()); } catch (err) { console.warn(err); } }
    this.cine = null;
    this.cineQueue = [];
    this.letterTo = 0;
    this.zoomTr = null;
    this.darkTr = this.desatTr = this.tintTr = this.skyTr = null;
    this.layout();
  }

  startBattle(b: Battle) {
    void ensureTex(b.units.map((u) => u.hero));
    // and the skins the player's units wear (skinKey starts loading any that are missing)
    void ensureTex(b.units.map((u) => skinKey(u.hero, unitSkin(u.hero, u.team))).filter((k) => k.includes('@')));
    this.resetCinema();
    this.healAcc.clear();
    this.dotAcc.clear();
    this.multiKill.clear();
    this.lastStand.clear();
    this.battle = b;
    this.evIdx = 0;
    this.acc = 0;
    this.us.clear();
    this.projs.clear();
    this.pendingImpacts = [];
    this.scars = [];
    this.prints = []; this.splashes = [];
    this.nums = [];
    this.battleDone = false;
    this.finalBlow = false;
    this.cine = null;
    this.cineQueue = [];
    this.simSpeedV = 1;
    this.vfx.clear();
    // spawn-in flourish
    for (const u of b.units) commonFx.spawn(this.ctx(), u.uid, u.team);
  }

  endBattle() {
    this.resetCinema();
    this.scars = [];
    this.prints = []; this.splashes = [];
    this.battle = null;
    this.vfx.clear();
    this.projs.clear();
    this.nums = [];
    this.cine = null;
    this.letterTo = 0;
    this.simSpeedV = 1;
    this.zoomTr = null;
  }

  /** visual feet position of a battle unit */
  posOf(uid: number): { x: number; z: number; y: number } | null {
    const b = this.battle;
    if (!b) {
      const p = this.planUnits.find((u) => u.key === uid) ?? this.benchUnits.find((u) => u.key === uid);
      return p ? { x: p.x, z: p.z, y: p.y } : null;
    }
    const u = b.byId.get(uid);
    if (!u) return null;
    return this.unitVisual(u);
  }

  private simT() {
    return (this.battle?.tick ?? 0) + this.acc / DT;
  }

  private unitVisual(u: Unit) {
    const T = this.simT();
    // free movement: interpolate between the last two sim ticks
    const al = Math.max(0, Math.min(1, this.acc / DT));
    let x = u.px + (u.x - u.px) * al, z = u.pz + (u.z - u.pz) * al, y = 0;
    const m = u.motion;
    if (m && T < m.end) {
      const k = Math.max(0, Math.min(1, (T - m.start) / Math.max(1, m.end - m.start)));
      const e = m.kind === 'walk' ? k : m.kind === 'blink' ? (k < 0.5 ? 0 : 1) : E.out(k);
      x = m.fx + (m.tx - m.fx) * e;
      z = m.fz + (m.tz - m.fz) * e;
      if (m.arc > 0) y = Math.sin(Math.PI * k) * m.arc;
      if (m.kind === 'walk') y = Math.abs(Math.sin(k * Math.PI)) * 0.04;
    }
    if (!u.alive) {
      const st = this.us.get(u.uid);
      if (st && st.deathT >= 0 && st.dieDx !== undefined) {
        const k = Math.min(1, (this.time - st.deathT) / 0.32), e = 1 - (1 - k) * (1 - k) * (1 - k);
        x += st.dieDx * e; z += (st.dieDz ?? 0) * e; y += Math.sin(Math.PI * k) * 0.12;
      }
    }
    const ku = u.statuses.get('knockup');
    if (ku) {
      const st = ku.until - Math.round(ku.until - T);
      void st;
      const dur = Math.max(1, ku.until - (this.us.get(u.uid)?.hitT ?? 0));
      void dur;
      const rem = Math.max(0, ku.until - T);
      const total = 24;
      const kk = Math.min(1, rem / total);
      y += Math.sin(Math.PI * Math.min(1, kk)) * 0.9;
    }
    return { x, z, y };
  }

  private heroFx(uid: number): HeroFx | undefined {
    const u = this.battle?.byId.get(uid);
    return u ? HERO_FX[u.hero] : undefined;
  }

  /** the FX context handed to effect authors */
  ctx(): FxCtx {
    const self = this;
    return {
      vfx: this.vfx,
      dir: this.director,
      cam: this.cam,
      battle: this.battle!,
      time: this.time,
      pos: (uid) => this.posOf(uid),
      point: (uid, name) => this.pointOf(uid, name),
      hero: (uid) => this.battle?.byId.get(uid)?.hero ?? this.planUnits.find((u) => u.key === uid)?.hero ?? null,
      team: (uid) => this.battle?.byId.get(uid)?.team ?? -1,
      facing: (uid) => {
        const u = this.battle?.byId.get(uid);
        return { fx: u?.fx ?? 0, fz: u?.fz ?? -1 };
      },
      colors: (uid) => {
        const h = self.battle?.byId.get(uid)?.hero;
        const d = h ? HEROES[h] : null;
        return [hexc(d?.color ?? '#ffffff'), hexc(d?.color2 ?? '#888888')];
      },
      sound: (name, vol, pitch) => sfx.play(name, vol, pitch),
      ticksToSec: (t) => t * DT,
      tex: (url) => (this.assets.get(url) as Tex | undefined) ?? null,
      json: <T,>(url: string) => (this.assets.get(url) as T | undefined) ?? null,
    };
  }

  pointOf(uid: number, name: string) {
    const p = this.posOf(uid);
    if (!p) return null;
    const st = this.us.get(uid);
    const pts = st?.lastPts;
    const v = pts?.[name] ?? pts?.chest;
    if (!v) return { x: p.x, z: p.z, y: p.y + 0.9 };
    const k = st!.lastScale ?? 1;
    const px = (st!.lastFlip ? -v[0] : v[0]) * k;
    return { x: p.x + px / PPU, z: p.z + 0.01, y: p.y - (v[1] * k) / (PPU * HEIGHT) };
  }

  // ------------------------------------------------------------------ director
  director: Director = {
    // shake is deliberately tamed: big fights are already busy, so only real impacts move the camera, and gently
    shake: (px, dur) => {
      const a = px * 0.35 * this.shakeScale * PX;
      if (a < 0.9) return;
      this.shakeAmp = Math.min((this.cine ? 3 : 2) * PX, Math.max(this.shakeAmp, a));
      this.shakeT = Math.max(this.shakeT, Math.min(dur, 0.35));
    },
    flash: (col, a, dur) => { this.flashC = col; this.flashA = Math.max(this.flashA, a); this.flashD = dur; },
    // small hit-stops freeze only the two bodies involved (see 'dmg'); the whole battle pauses only for
    // big moments, and never twice within 0.6 s, so a crowded fight doesn't stutter
    hitstop: (dur) => {
      if (!this.cine && (dur < 0.06 || this.time - this.lastStop < 0.6)) return;
      this.lastStop = this.time;
      this.hitstopT = Math.max(this.hitstopT, dur);
    },
    slowmo: (s, dur) => { this.slowS = s; this.slowT = this.slowD = Math.max(0.01, dur); },
    shock: (x, z, s, v = 140, d = 0.45) => { if (this.shocks.length < 4) this.shocks.push({ x, z, s: s * (this.cine ? 0.7 : 0.45), v, t: 0, d }); },
    ca: (a, dur) => { if (!this.cine) return; this.caA = Math.max(this.caA, a * 0.4); this.caT = Math.max(this.caT, dur); },
    zoom: (to, x, z, dur, hold, back = 0.5) => {
      // outside cinematics keep camera pushes subtle (fractional zoom shimmers pixel art)
      if (!this.cine) to = 1 + (to - 1) * 0.4;
      this.zoomTr = { from: this.zoomNow, to, t: 0, inD: dur, hold, outD: back, x, z };
    },
    darken: (a, i, h, o) => { this.darkTr = { from: 0, to: a, t: 0, inD: i, hold: h, outD: o }; },
    desat: (a, i, h, o) => {
      this.desatTr = { from: 0, to: a, t: 0, inD: i, hold: h, outD: o };
      // the special's caster keeps its colour inside a soft spotlight while the world greys out
      this.keepU = this.time - this.focusT < 2.5 ? this.focusU : -1;
    },
    letterbox: (on) => { this.letterTo = on ? 1 : 0; },
    speedLines: (a, dur, x = 0, z = 0) => { this.speedA = a; this.speedT = dur; this.speedX = x; this.speedZ = z; },
    tint: (col, i, h, o) => { this.tintTr = { from: 0, to: 1, t: 0, inD: i, hold: h, outD: o, col }; },
    sky: (top, bot, cloud, dark, i, h, o) => { this.skyTr = { from: 0, to: 1, t: 0, inD: i, hold: h, outD: o, top, bot, cloud, dark }; },
    title: (n, s, c, d) => this.onTitle(n, s, c, d),
    // never fully stop the world during a cinematic: a dead-still battlefield reads as a freeze/loading hitch
    simSpeed: (s) => { this.simSpeedV = this.cine ? Math.max(s, CINE_MIN_SPEED) : s; },
  };

  private trackV(tr: Track | null, dt: number): number {
    if (!tr) return 0;
    tr.t += dt;
    const { t, inD, hold, outD, from, to } = tr;
    if (t < inD) return from + (to - from) * E.inOut(t / Math.max(0.001, inD));
    if (t < inD + hold) return to;
    if (t < inD + hold + outD) return to + (from - to) * E.inOut((t - inD - hold) / Math.max(0.001, outD));
    return from;
  }

  // ------------------------------------------------------------------ update
  update(rawDt: number) {
    let dt = rawDt;
    this.lastDt = rawDt;
    // hitstop freezes battle time but not the director
    const stopped = this.hitstopT > 0;
    if (stopped) this.hitstopT -= rawDt;
    if (this.slowT > 0) {
      // ease back to full speed over the last 40% instead of snapping
      const k = Math.min(1, this.slowT / (this.slowD * 0.4));
      this.slowT -= rawDt;
      dt *= 1 - (1 - this.slowS) * k;
    }
    const bdt = stopped ? 0 : dt;
    this.time += bdt;
    // storms: a lightning flash now and then, thunder rolling in a beat later
    if (mapEnv.rain > 0.6) {
      this.boltT -= rawDt;
      if (this.boltT <= 0) {
        this.boltT = 7 + Math.random() * 9;
        this.director.flash([0.82, 0.88, 1], 0.2, 0.16);
        setTimeout(() => { this.director.flash([0.82, 0.88, 1], 0.12, 0.1); }, 140);
        setTimeout(() => sfx.play('quake', 0.32, 0.55 + Math.random() * 0.15), 500 + Math.random() * 900);
      }
    }
    // cinematic (real time)
    if (this.cine) {
      // a queued legendary (or an over-long one) plays the rest of the current cutscene at 3x so nothing stalls
      const rate = this.cine.hurry || this.cine.t > 6 ? 3 : 1;
      this.cine.t += rawDt * rate;
      const c = this.ctx();
      let broke = false;
      try { this.cine.c.update(c, this.cine.t, rawDt * rate); } catch (err) { console.warn(err); broke = true; }
      if (broke || this.cine.t >= this.cine.c.dur) {
        try { this.cine.c.end?.(c); } catch (err) { console.warn(err); }
        this.cine = null;
        this.simSpeedV = 1;
        this.letterTo = 0;
        this.startNextCine();
      }
    }
    // sim
    const b = this.battle;
    // overtime pressure on screen: ramps in over 3 s, breathes, and lets go when the battle ends
    {
      const ot = b && !this.battleDone && b.winner === null && b.tick > b.ot ? Math.min(1, (b.tick - b.ot) * DT / 3) : 0;
      const want = ot * (0.42 + 0.14 * Math.sin(this.time * 3.6));
      this.r.post.danger += (want - this.r.post.danger) * Math.min(1, dt * 4);
    }
    if (b && !this.battleDone) {
      this.acc += bdt * this.simSpeedV;
      let guard = 0;
      while (this.acc >= DT && guard++ < 8 && !this.battleDone) {
        this.acc -= DT;
        b.step();
        if (b.tick === b.ot + 1 && b.winner === null) this.onOvertime?.();
        this.consumeEvents();
        if (this.cineBreak) { this.cineBreak = false; this.acc = 0; break; }
      }
      if (b.winner !== null && !this.battleDone) {
        this.battleDone = true;
        this.acc = 0;
        // MVP: the winners' top damage dealer still standing gets a spotlight and a word
        if (b.winner === 0 || b.winner === 1) {
          let best: (typeof b.units)[number] | null = null;
          for (const u of b.units) if (u.alive && u.team === b.winner && (!best || u.dmgDealt + u.healed * 0.5 > best.dmgDealt + best.healed * 0.5)) best = u;
          if (best) {
            commonFx.mvp(this.ctx(), best.uid);
            const who = best.uid;
            setTimeout(() => { if (this.battle === b) this.word(who, 'MVP', [1, 0.85, 0.4]); }, 350);
            // nobody on the winning side fell: a flawless win earns its own word over the MVP
            const side = b.units.filter((u) => u.team === b.winner);
            if (side.length >= 3 && side.every((u) => u.alive)) setTimeout(() => { if (this.battle === b) this.word(who, 'FLAWLESS', [0.62, 0.95, 1]); }, 700);
          }
        }
        // survivors hurl comets at the losers' camp: mine into the enemy gate, theirs down onto my dock
        if (b.winner === 0 || b.winner === 1) {
          const from = b.units.filter((u) => u.alive && u.team === b.winner).map((u) => ({ uid: u.uid, star: u.star }));
          const ac = MAP_META.archCrystal;
          const to = b.winner === 0 ? { x: ac.x, z: ac.z + 0.05, y: ac.y } : { x: 0, z: (this.map?.frame.zBottom ?? 6) + 0.4, y: 0.2 };
          if (from.length) commonFx.survivorStrike(this.ctx(), from, to, b.winner);
        }
        this.onBattleEnd();
      }
    }
    // projectiles
    this.updateProjs(bdt);
    this.vfx.update(bdt);
    for (const n of this.nums) n.t += rawDt;
    this.nums = this.nums.filter((n) => n.t < n.life);
    this.updateDirector(rawDt);
  }

  private startNextCine() {
    // play at most one queued cutscene; older ones were already resolved by the sim, so skip them
    while (this.cineQueue.length > 1) this.cineQueue.shift();
    const n = this.cineQueue.shift();
    if (!n) return;
    const L = LEGENDARY_FX[n.ev.aug];
    if (!L) return;
    const c = this.ctx();
    try { this.cine = { c: L.start(c, n.ev), t: 0 }; } catch (err) { console.warn(err); this.cine = null; }
    if (this.cine) music.duck(0.35, Math.max(1, this.cine.c.dur - 0.5));
  }

  private consumeEvents() {
    const b = this.battle!;
    const evs = b.events;
    for (; this.evIdx < evs.length; this.evIdx++) this.onEvent(evs[this.evIdx]);
    // impacts due
    if (this.pendingImpacts.length) {
      const due = this.pendingImpacts.filter((e) => e.impact <= b.tick);
      if (due.length) {
        this.pendingImpacts = this.pendingImpacts.filter((e) => e.impact > b.tick);
        const c = this.ctx();
        for (const e of due) {
          const u = b.byId.get(e.u);
          if (!u || !u.alive) continue;
          const hf = HERO_FX[u.hero];
          sfx.setPan((this.cam.sx(u.x) / Math.max(1, this.r.iw)) * 2 - 1);
          // a hero with its own fx draws its own cast/special: the generic flare (90 px glow + a light at 2x)
          // stacked on top of it and blew the moment out white
          if (hf?.impact) hf.impact(c, e);
          else if (!hf || e.slot === 'attack') commonFx.impact(c, e);
          if (e.slot === 'special') this.scar(c, e, u);
        }
      }
    }
  }

  /**
   * battle scars: a special leaves its mark on the plaza where it landed, a scorched patch with hairline
   * cracks that hold an ember of the hero's colour, then weather away over several seconds
   */
  private scars: { x: number; z: number; w: number; t0: number; life: number }[] = [];
  private scar(c: FxCtx, e: ActEv, u: Unit) {
    const t = this.battle?.byId.get(e.target);
    const p = t && t.team !== u.team ? { x: t.x, z: t.z } : { x: u.x, z: u.z };
    if (this.scars.length >= 8) this.scars.shift();
    const life = 7;
    this.scars.push({ x: p.x, z: p.z, w: 1.5 + ((e.t * 7) % 5) * 0.08, t0: this.time, life });
    const [a] = c.colors(u.uid);
    const ink: C3 = [0.16 + a[0] * 0.12, 0.13 + a[1] * 0.1, 0.14 + a[2] * 0.1];
    c.vfx.shape({ kind: Kind.Crack, layer: 'ground', flat: true, x: p.x, z: p.z, y: 0, w: 46, p1: 7, p2: (k: number) => (k < 0.22 ? 1 : 0), col: ink, col2: a, inten: E.lerp(1.1, 0, (k) => Math.min(1, k * 4.5)), alpha: E.fadeOut(0.6), life, e3: e.t * 0.37 + u.uid, depthBias: 3 });
  }
  /** snow rounds: each footfall presses a small cool print into the fresh dusting, which fills back in */
  private prints: { x: number; z: number; t0: number }[] = [];
  /** storm rounds: ripples where a hero's foot lands in a puddle */
  private splashes: { x: number; z: number; t0: number }[] = [];
  private inPuddle(x: number, z: number) {
    for (const [px, pz, ps] of PUDDLES) { const dx = (x - px) / (ps * 0.42), dz = (z - pz) / (ps * 0.3); if (dx * dx + dz * dz < 1) return true; }
    return false;
  }
  private snowCover = 0;
  private footprint(x: number, z: number) {
    if (this.prints.length >= 90) this.prints.shift();
    this.prints.push({ x, z, t0: this.time });
  }
  private drawPrints() {
    const life = 3.2;
    this.prints = this.prints.filter((p) => this.time - p.t0 < life);
    for (const p of this.prints) {
      const k = (this.time - p.t0) / life;
      const fade = (k < 0.5 ? 1 : 1 - (k - 0.5) / 0.5) * Math.min(1, this.snowCover * 3);
      const m = (v: number) => 1 - (1 - v) * fade;
      const sx = Math.round(this.cam.sx(p.x)), gy = Math.round(this.cam.sy(p.z, 0));
      this.mulItems.push({ i: { x: sx - 3, y: gy - 2, w: 6, h: 4, kind: Kind.Disc, p1: 2, col: [m(0.78), m(0.82), m(0.92), 1], col2: [m(0.88), m(0.9), m(0.96), 1], depth: 0.989 } });
    }
  }
  private drawScars() {
    this.scars = this.scars.filter((s) => this.time - s.t0 < s.life);
    for (const s of this.scars) {
      const k = (this.time - s.t0) / s.life;
      const fade = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      const m = (v: number) => 1 - (1 - v) * fade;
      const sx = Math.round(this.cam.sx(s.x)), gy = Math.round(this.cam.sy(s.z, 0));
      const w = Math.round(s.w * PPU) & ~1, h = Math.max(4, Math.round(w * GROUND * 0.5) & ~1);
      this.mulItems.push({ i: { x: sx - w / 2, y: gy - h / 2, w, h, kind: Kind.Disc, p1: 3, col: [m(0.8), m(0.77), m(0.76), 1], col2: [m(0.9), m(0.88), m(0.87), 1], depth: 0.988 } });
    }
  }

  private onEvent(e: SimEvent) {
    const b = this.battle!;
    const c = this.ctx();
    // sounds from this event pan to where it happened
    const eu = 'u' in e && typeof e.u === 'number' ? b.byId.get(e.u) : undefined;
    const ex = eu ? eu.x : 'x' in e && typeof e.x === 'number' ? e.x : null;
    if (ex !== null) sfx.setPan((this.cam.sx(ex) / Math.max(1, this.r.iw)) * 2 - 1);
    switch (e.type) {
      case 'act': {
        const u = b.byId.get(e.u);
        if (!u) break;
        const hf = HERO_FX[u.hero];
        if (e.slot === 'special') { this.focusU = e.u; this.focusT = this.time; }
        if (hf?.act) hf.act(c, e);
        else commonFx.act(c, e);
        this.pendingImpacts.push(e);
        if (e.slot === 'special') commonFx.specialFlourish(c, e);
        if (e.slot === 'special') this.onSpecial?.(e.u, u.hero); // ui:
        break;
      }
      case 'proj': {
        const src = b.byId.get(e.u);
        const from = (src && this.pointOf(e.u, 'tip')) || { x: e.x, z: e.z, y: e.y };
        const tgt = e.target >= 0 ? b.byId.get(e.target) : null;
        const to = tgt ? this.unitVisual(tgt) : { x: e.tx, z: e.tz, y: 0 };
        const p: ProjState & { end: number; t0: number; src0: number } = {
          id: e.id, kind: e.kind, src: e.u, target: e.target, x: from.x, z: from.z, y: from.y, fx: from.x, fz: from.z, fy: from.y,
          tx: to.x, tz: to.z, ty: tgt ? 0.8 : 0.1, k: 0, ang: 0, data: e.data ?? {}, mem: {}, end: e.end, t0: e.t, src0: e.u,
        };
        this.projs.set(e.id, p);
        break;
      }
      case 'dmg': {
        const u = b.byId.get(e.u);
        if (!u) break;
        const st = this.state(e.u);
        const src = b.byId.get(e.src);
        // damage-over-time ticks don't flinch or flash (only real blows do); crits/big hits flash harder
        if (!(e.tag === 'burn' || e.tag === 'bleed' || e.tag === 'poison')) {
          st.hitT = this.time;
          st.hitK = e.crit || e.amount >= u.maxHp * 0.12 ? 0.55 : 0.32;
          st.hitCol = e.crit ? [1, 0.8, 0.5] : e.dtype === 'magic' ? [0.84, 0.7, 1] : e.dtype === 'true' ? [1, 1, 1] : [1, 0.95, 0.88];
          // impact freeze: victim and striker hold their pose for a beat on heavy blows
          if (e.crit || e.amount >= u.maxHp * 0.12) {
            st.holdT = this.time + 0.075;
            if (src && (e.tag === 'attack' || src.melee)) this.state(src.uid).holdT = this.time + 0.05;
          }
        }
        const hf = src ? HERO_FX[src.hero] : undefined;
        const custom = hf?.hit?.(c, e);
        if (!custom) commonFx.hit(c, e);
        // impact layer for basic attacks, by what was hit: armour rings, bodies thud, arrows thunk
        if (e.tag === 'attack' && !e.crit && src) {
          const armored = u.def.classes.includes('ironclad');
          const k = (e.t * 7 + e.u) % 5;
          if (!src.melee && src.def.classes.includes('hunter')) sfx.play('arrowhit', 0.42, 0.9 + k * 0.05);
          else if (armored && k < 2) sfx.play('clang', 0.32, 0.92 + k * 0.08);
          else sfx.play('hit', src.melee ? 0.4 : 0.26, 0.88 + k * 0.06);
        }
        if (!this.showNumbers) break;
        if (e.tag === 'burn' || e.tag === 'bleed' || e.tag === 'poison') this.dotNumber(e.u, e.amount, e.tag, u.maxHp);
        else if (!e.crit && b.units.length > 12 && e.amount < u.maxHp * 0.025) this.dotNumber(e.u, e.amount, e.dtype, u.maxHp);
        else this.dmgNumber(e.u, e.amount, e.dtype, !!e.crit);
        break;
      }
      case 'heal':
        // in a 10v10 brawl, trickle heals gather until they reach ~5% of max health (green digits buried the fight)
        if (this.showNumbers) this.healNumber(e.u, e.amount, b.units.length > 12 ? Math.max(25, (b.byId.get(e.u)?.maxHp ?? 0) * 0.05) : 25);
        commonFx.heal(c, e.u, e.amount);
        break;
      case 'shield':
        commonFx.shield(c, e.u, e.amount);
        break;
      case 'status':
        commonFx.status(c, e.u, e.kind, (e.end - e.t) * DT);
        break;
      case 'death': {
        const ds = this.state(e.u);
        ds.deathT = this.time;
        const dv = b.byId.get(e.u), ks = b.byId.get(e.src);
        if (dv && ks && ks !== dv) {
          const dx = dv.x - ks.x, dz = dv.z - ks.z, l = Math.hypot(dx, dz) || 1;
          const push = dv.mem.giant ? 0.18 : 0.42;
          ds.dieDx = (dx / l) * push; ds.dieDz = (dz / l) * push;
        } else { ds.dieDx = 0; ds.dieDz = 0; }
        // on a snowy plaza the fall throws up a spray of powder along the skid
        if (dv && this.snowCover > 0.2) {
          this.vfx.burst({ x: dv.x + ds.dieDx * 0.8, z: dv.z + ds.dieDz * 0.8 + 0.02, y: 0.05, n: 9, speed: [0.3, 1.1], up: [0.3, 0.9], life: [0.45, 0.8], size: [2, 4], colors: [[0.97, 0.98, 1], [0.84, 0.89, 0.97]], kind: 'smoke', drag: 4, additive: false, radius: 0.25 });
          for (let i = 0; i < 3; i++) this.footprint(dv.x + ds.dieDx * (0.3 + i * 0.3), dv.z + ds.dieDz * (0.3 + i * 0.3));
        }
      }
        commonFx.death(c, e.u);
        {
          // final blow: the last unit of a team falls, so the battle's ending gets a beat of slow motion
          const v = b.byId.get(e.u);
          // the player's bench cheers when one of the enemy falls (hud reads benchCheer)
          if (v && v.team === 1) this.benchCheer = this.time;
          if (v && !this.finalBlow && !this.cine && !b.units.some((o) => o.alive && o.team === v.team)) {
            this.finalBlow = true;
            c.dir.slowmo(0.3, 0.55);
            c.dir.zoom(1.15, v.x, v.z, 0.12, 0.45, 0.5);
            c.dir.shock(v.x, v.z, 0.35);
            sfx.play('boom', 0.35, 0.8);
          }
          // multi-kills: a hero felling foes in quick succession gets a word over its head
          const ks = b.byId.get(e.src);
          if (v && ks && ks.alive && ks.team !== v.team) {
            const mk = this.multiKill.get(ks.uid);
            const n = mk && this.time - mk.t < 2.6 ? mk.n + 1 : 1;
            this.multiKill.set(ks.uid, { n, t: this.time });
            if (n >= 2) {
              const w = n === 2 ? 'DOUBLE' : n === 3 ? 'TRIPLE' : 'RAMPAGE';
              const who = ks.uid;
              setTimeout(() => { if (this.battle === b) this.word(who, w, n >= 4 ? [1, 0.45, 0.35] : [1, 0.8, 0.35]); }, 120);
              sfx.play('crit', 0.3, 1 + n * 0.12);
            }
          }
          // last stand: one hero left against a crowd
          if (v && !this.finalBlow) {
            const mine = b.units.filter((o) => o.alive && o.team === v.team);
            const theirs = b.units.filter((o) => o.alive && o.team !== v.team).length;
            if (mine.length === 1 && theirs >= 3 && !this.lastStand.has(v.team)) {
              this.lastStand.add(v.team);
              const who = mine[0].uid;
              setTimeout(() => { if (this.battle === b && b.byId.get(who)?.alive) this.word(who, 'LAST STAND', [1, 0.55, 0.4]); }, 300);
              sfx.play('holy', 0.25, 0.7);
            }
          }
        }
        break;
      case 'revive':
        this.state(e.u).deathT = -1;
        commonFx.revive(c, e.u);
        break;
      case 'motion':
        if (e.kind !== 'walk') commonFx.motion(c, e.u, e.kind);
        break;
      case 'fx': {
        const word = REACT_WORDS[e.name];
        if (word && e.target >= 0) this.word(e.target, word[0], word[1]);
        // each reaction has its own two-layer sting so it is heard as well as seen
        if (word) {
          if (e.name === 'shatter') { sfx.play('ice', 0.55, 1.35); sfx.play('crit', 0.35, 1.2); }
          else if (e.name === 'melt') { sfx.play('fire', 0.45, 0.8); sfx.play('whoosh', 0.3, 0.7); }
          else if (e.name === 'blight') { sfx.play('dark', 0.5, 1.1); sfx.play('boom', 0.25, 1.3); }
        }
        const src = e.u >= 0 ? b.byId.get(e.u) : undefined;
        const h = src ? HERO_FX[src.hero]?.fx?.[e.name] : undefined;
        if (h) { h(c, e); break; }
        // legendary-owned fx names
        for (const L of Object.values(LEGENDARY_FX)) {
          const f = L.fx?.[e.name];
          if (f) { f(c, e); return; }
        }
        // chained hero fx are emitted from the previous target (e.g. arcs, ricochets): route by name
        for (const H of Object.values(HERO_FX)) {
          const f = H.fx?.[e.name];
          if (f) { f(c, e); return; }
        }
        commonFx.named(c, e);
        break;
      }
      case 'legendary': {
        if (LEGENDARY_FX[e.aug]) {
          this.cineQueue.push({ ev: e });
          if (this.cine) this.cine.hurry = true;
          else this.startNextCine();
          // stop stepping immediately so the cinematic opens on this exact frame
          if (this.cine) { this.simSpeedV = CINE_MIN_SPEED; this.cineBreak = true; }
        }
        break;
      }
      case 'end':
        break;
    }
  }

  private state(uid: number): UState {
    let s = this.us.get(uid);
    if (!s) { s = { hitT: -9, deathT: -1, lastFrame: null, lastPts: null, lastFlip: false, idlePh: (uid * 0.37) % 1 }; this.us.set(uid, s); }
    return s;
  }

  /** heals tick often: merge into one rising number per unit instead of a stack of tiny ones */
  private healNumber(uid: number, amount: number, min = 25) {
    const live = this.nums.find((n) => n.heal === uid && n.t < 0.45);
    if (live) {
      live.amt = (live.amt ?? 0) + amount;
      live.text = '+' + live.amt;
      return;
    }
    const pend = (this.healAcc.get(uid) ?? 0) + amount;
    if (pend < min) { this.healAcc.set(uid, pend); return; }
    this.healAcc.delete(uid);
    this.number(uid, '+' + pend, [0.45, 1, 0.5], false);
    const n = this.nums[this.nums.length - 1];
    if (n) { n.heal = uid; n.amt = pend; }
  }
  private healAcc = new Map<number, number>();
  /** damage and heal numbers over units (João 2026-12-06: off; the fight reads from bars, hits and words) */
  showNumbers = false;
  /** recent kills per hero (multi-kill words) and teams already given a LAST STAND word this battle */
  private multiKill = new Map<number, { n: number; t: number }>();
  private lastStand = new Set<number>();

  /**
   * damage numbers: hits on the same unit within a short window fold into one rising number that
   * re-pops as it grows (a flurry reads as one tally, not a stack of digits); crits always pop on their own
   */
  private dmgNumber(uid: number, amount: number, dtype: string, crit: boolean) {
    const col: C3 = dtype === 'phys' ? (crit ? [1, 0.6, 0.2] : [1, 0.92, 0.85]) : dtype === 'magic' ? [0.75, 0.55, 1] : [1, 1, 1];
    // crits fold into a live crit tally on the same unit too (a crit flurry used to print 53! 53! 53!)
    const tag = crit ? dtype + '!' : dtype;
    const live = this.nums.find((n) => n.dmg === uid && n.dt === tag && n.t < 0.35);
    if (live) {
      live.amt = (live.amt ?? 0) + amount;
      live.text = String(live.amt) + (crit ? '!' : '');
      live.big = crit || live.amt >= 350;
      live.t = Math.min(live.t, 0.06);
      return;
    }
    this.number(uid, String(amount) + (crit ? '!' : ''), col, crit || amount >= 350);
    const n = this.nums[this.nums.length - 1];
    if (n) { n.dmg = uid; n.dt = tag; n.amt = amount; }
  }

  /**
   * damage-over-time ticks (and, in crowded 10v10 fights, chip hits) gather quietly per unit and only print
   * once they add up to something worth reading, in the status colour: fewer tiny digits, same information
   */
  private dotNumber(uid: number, amount: number, kind: string, maxHp: number) {
    const key = uid * 8 + (DOT_SLOT[kind] ?? 7);
    const live = this.nums.find((n) => n.dmg === uid && n.dt === kind && n.t < 0.5);
    if (live) {
      live.amt = (live.amt ?? 0) + amount;
      live.text = String(live.amt);
      return;
    }
    const pend = (this.dotAcc.get(key) ?? 0) + amount;
    if (pend < Math.max(20, maxHp * 0.04)) { this.dotAcc.set(key, pend); return; }
    this.dotAcc.delete(key);
    const col: C3 = DOT_COL[kind] ?? (kind === 'phys' ? [1, 0.92, 0.85] : kind === 'magic' ? [0.75, 0.55, 1] : [1, 1, 1]);
    this.number(uid, String(pend), col, false);
    const n = this.nums[this.nums.length - 1];
    if (n) { n.dmg = uid; n.dt = kind; n.amt = pend; }
  }
  private dotAcc = new Map<number, number>();

  /** reaction word over a unit's head: centred, a touch higher than damage numbers */
  private word(uid: number, text: string, col: C3) {
    const p = this.posOf(uid);
    if (!p) return;
    const stacked = this.nums.filter((n) => n.word && n.t < 0.4 && Math.abs(n.x - p.x) < 1.2 && Math.abs(n.z - p.z) < 0.8).length;
    this.nums.push({ x: p.x, z: p.z, y: p.y + 2.45 + stacked * 0.5, text, col, t: 0, life: 1.05, big: true, vx: 0, word: true });
  }

  private number(uid: number, text: string, col: C3, big: boolean) {
    const p = this.posOf(uid);
    if (!p) return;
    // heals drift to the right of the unit, damage to the left, so a hit and a heal never print over each other;
    // numbers landing together on one unit stack upward by a full line
    const heal = text[0] === '+';
    const stacked = this.nums.filter((n) => n.t < 0.25 && Math.abs(n.z - p.z) < 0.6 && Math.abs(n.x - p.x) < 0.9 && (n.text[0] === '+') === heal).length;
    // a crowded fight keeps at most ~20 numbers in the air: the oldest small one makes room
    if (this.nums.length >= 20) {
      const i = this.nums.findIndex((n) => !n.big && !n.word);
      if (i >= 0) this.nums.splice(i, 1);
    }
    this.nums.push({ x: p.x + (heal ? 0.55 : -0.2) + (Math.random() - 0.5) * 0.25, z: p.z, y: p.y + 1.5 + stacked * 0.45, text, col, t: 0, life: big ? 1.1 : 0.85, big, vx: heal ? 0.1 + Math.random() * 0.25 : -0.05 - Math.random() * 0.3 });
  }

  private updateProjs(dt: number) {
    const b = this.battle;
    if (!b) return;
    const T = this.simT();
    const c = this.ctx();
    const out = this.out;
    for (const [id, p] of this.projs) {
      const tgt = p.target >= 0 ? b.byId.get(p.target) : null;
      if (tgt && tgt.alive) {
        const v = this.unitVisual(tgt);
        p.tx = v.x; p.tz = v.z; p.ty = v.y + 0.8;
      }
      const k = Math.max(0, Math.min(1, (T - p.t0) / Math.max(1, p.end - p.t0)));
      const hf = this.heroFx(p.src0)?.projectiles?.[p.kind] ?? commonFx.projectiles[p.kind] ?? commonFx.projectiles.default;
      const arc = hf.arc ?? 0.15;
      const nx = p.fx + (p.tx - p.fx) * k, nz = p.fz + (p.tz - p.fz) * k;
      const ny = p.fy + (p.ty - p.fy) * k + Math.sin(Math.PI * k) * arc * Math.hypot(p.tx - p.fx, p.tz - p.fz);
      const sdx = (nx - p.x) * PPU, sdy = (nz - p.z) * PPU * GROUND - (ny - p.y) * PPU * HEIGHT;
      if (Math.abs(sdx) + Math.abs(sdy) > 0.01) p.ang = Math.atan2(sdy, sdx);
      p.x = nx; p.z = nz; p.y = ny; p.k = k;
      if (out) hf.fly(c, p, dt, out);
      if (k >= 1 || (T >= p.end)) {
        hf.land?.(c, p);
        this.projs.delete(id);
      }
    }
  }

  private updateDirector(dt: number) {
    const P = this.r.post;
    // shake
    if (this.shakeT > 0) {
      this.shakeT -= dt;
      const a = this.shakeAmp * Math.min(1, this.shakeT * 4);
      // smooth low-frequency wobble instead of per-frame random jitter
      const T = this.time * 38;
      P.shake = [Math.round(Math.sin(T) * a), Math.round(Math.sin(T * 1.37 + 1.3) * a * 0.6)];
      if (this.shakeT <= 0) this.shakeAmp = 0;
    } else P.shake = [0, 0];
    // flash
    this.flashA = Math.max(0, this.flashA - dt / Math.max(0.02, this.flashD));
    P.flash = [this.flashC[0], this.flashC[1], this.flashC[2], this.flashA];
    // ca
    if (this.caT > 0) { this.caT -= dt; P.ca = this.caA * Math.min(1, this.caT * 3); } else { P.ca = 0; this.caA = 0; }
    // zoom
    let zoom = 1, fx = 0.5, fy = 0.5;
    if (this.zoomTr) {
      const z = this.trackV(this.zoomTr, dt);
      zoom = this.zoomTr.from === this.zoomTr.to ? 1 : 1 + (z - 1);
      const sx = this.cam.sx(this.zoomTr.x), sy = this.cam.sy(this.zoomTr.z, 0.8);
      const w = Math.min(1, Math.max(0, (zoom - 1) / Math.max(0.001, this.zoomTr.to - 1)));
      fx = 0.5 + (sx / this.r.iw - 0.5) * w * 1.0;
      fy = 0.5 + ((1 - sy / this.r.ih) - 0.5) * w * 1.0;
      if (this.zoomTr.t > this.zoomTr.inD + this.zoomTr.hold + this.zoomTr.outD) this.zoomTr = null;
    }
    this.zoomNow = zoom;
    this.focusNow = [fx, fy];
    P.zoom = zoom;
    P.focus = [fx, fy];
    // ambient dims / tints
    const pal = this.todPalette(dt);
    const dark = this.trackV(this.darkTr, dt);
    const ds = this.trackV(this.desatTr, dt);
    const ti = this.trackV(this.tintTr, dt);
    const sk = this.trackV(this.skyTr, dt);
    const amb = pal.amb.map((v) => v * (1 - dark)) as [number, number, number];
    P.amb = amb;
    P.desat = ds;
    {
      const kp = ds > 0.01 && this.keepU >= 0 && this.battle?.byId.get(this.keepU)?.alive ? this.posOf(this.keepU) : null;
      P.keep = kp ? [this.cam.sx(kp.x), this.cam.sy(kp.z, kp.y + 0.9), 58] : [0, 0, 0];
      if (!kp && ds <= 0.01) this.keepU = -1;
    }
    const tc = this.tintTr?.col ?? [1, 1, 1];
    P.tint = [1 + (tc[0] - 1) * ti, 1 + (tc[1] - 1) * ti, 1 + (tc[2] - 1) * ti];
    const sTr = this.skyTr;
    const mix3 = (a: number[], b2: number[], t: number) => a.map((v, i) => v + (b2[i] - v) * t) as [number, number, number];
    P.skyTop = sTr ? mix3(pal.skyTop, sTr.top, sk) : pal.skyTop;
    P.skyBot = sTr ? mix3(pal.skyBot, sTr.bot, sk) : pal.skyBot;
    P.cloud = sTr ? mix3(pal.cloud, sTr.cloud, sk) : pal.cloud;
    P.skyDark = (pal.skyDark ?? 0) + (sTr ? sTr.dark * sk : 0);
    // letterbox
    this.letter += (this.letterTo - this.letter) * Math.min(1, dt * 6);
    P.letter = this.letter;
    // speed lines
    if (this.speedT > 0) {
      this.speedT -= dt;
      P.speedLines = this.speedA * Math.min(1, this.speedT * 3);
      const sx = this.cam.sx(this.speedX) / this.r.iw, sy = 1 - this.cam.sy(this.speedZ, 1) / this.r.ih;
      P.speedCenter = [sx, sy];
    } else P.speedLines = 0;
    // shocks
    for (const s of this.shocks) s.t += dt;
    this.shocks = this.shocks.filter((s) => s.t < s.d);
    P.shocks = this.shocks.map((s) => ({ x: this.cam.sx(s.x), y: this.cam.sy(s.z), r: s.v * s.t + 4, s: s.s * (1 - s.t / s.d) }));
  }

  // ------------------------------------------------------------------ units
  private battleUnits(): VUnit[] {
    const b = this.battle!;
    const T = this.simT();
    const out: VUnit[] = [];
    for (const u of b.units) {
      const st = this.state(u.uid);
      if (!u.alive && st.deathT >= 0 && this.time - st.deathT > 2.2) continue;
      if (!u.alive && st.deathT < 0) st.deathT = this.time;
      const v = this.unitVisual(u);
      let anim = 'idle', animT = (this.time * 1.1 + st.idlePh) % 1;
      const frozen = u.has('freeze') || u.has('timestop');
      if (!u.alive) {
        anim = 'death';
        animT = Math.min(0.999, (this.time - st.deathT) / 0.9);
      } else if (u.action) {
        const a = u.action;
        anim = a.slot === 'attack' ? (a.variant > 0 && sheet(u.hero)?.meta.anims.attack2 ? 'attack2' : 'attack') : a.slot === 'cast' ? 'cast' : 'special';
        animT = Math.max(0, Math.min(0.999, (T - a.start) / Math.max(1, a.end - a.start)));
      } else if ((u.motion && T < u.motion.end && (u.motion.kind === 'walk' || u.motion.kind === 'dash')) || (!u.motion && b.tick - u.lastMoved <= 2 && u.vx * u.vx + u.vz * u.vz > 0.2)) {
        anim = 'run';
        // stride phase follows distance travelled so feet don't skate (dashes: a fast, low stride)
        const m = u.motion && T < u.motion.end ? u.motion : null;
        const spd = m ? Math.hypot(m.tx - m.fx, m.tz - m.fz) / Math.max(DT, (m.end - m.start) * DT) * (m.kind === 'dash' ? 0.55 : 1) : Math.sqrt(u.vx * u.vx + u.vz * u.vz);
        st.runPh = (st.runPh ?? st.idlePh) + spd * Math.max(0, T - (st.runAt ?? T)) * DT * (sheet(u.hero)?.meta.runCycle ?? RUN_CYCLE_PER_UNIT) / (u.mem.giant ? 1.4 : 1);
        animT = ((st.runPh % 1) + 1) % 1;
        // a little dust kicked up on each footfall (dashes trail more)
        const step = Math.floor(st.runPh * 2);
        if (st.lastStep !== undefined && step !== st.lastStep && !u.mem.flying) {
          const dash = !!m && m.kind === 'dash';
          // storm rounds: wet stone flicks up droplets instead of dust
          const wet = mapEnv.rain > 0.5;
          this.vfx.burst({ x: v.x - u.fx * 0.12, z: v.z - u.fz * 0.12 + 0.02, y: 0.04, n: dash ? 3 : 1, speed: [0.05, dash ? 0.5 : 0.25], up: [0.05, 0.3], size: wet ? [1, dash ? 3 : 2] : [2, dash ? 5 : 4], life: wet ? [0.18, 0.32] : [0.3, 0.55], colors: mapEnv.snow > 0.3 ? [[0.96, 0.97, 1], [0.82, 0.87, 0.95]] : wet ? [[0.78, 0.86, 0.96], [0.62, 0.72, 0.86]] : [[0.86, 0.8, 0.7], [0.7, 0.65, 0.58]], kind: 'smoke', drag: 5, additive: false, radius: 0.1 });
          // a foot landing in a storm puddle splashes: a taller spray and a ring spreading from the heel
          if (wet && this.splashes.length < 24 && this.inPuddle(v.x, v.z)) {
            this.splashes.push({ x: v.x, z: v.z, t0: this.time });
            this.vfx.burst({ x: v.x, z: v.z + 0.02, y: 0.04, n: dash ? 6 : 4, speed: [0.2, dash ? 0.8 : 0.55], up: [0.4, 0.9], size: [1, 2], life: [0.25, 0.4], colors: [[0.82, 0.9, 1], [0.6, 0.72, 0.9]], kind: 'smoke', drag: 2, gravity: 4, additive: false, radius: 0.08 });
          }
          if (this.snowCover > 0.15) this.footprint(v.x + (step % 2 ? 0.07 : -0.07) * u.fz, v.z - (step % 2 ? 0.07 : -0.07) * u.fx * 0.5);
          if (step % 2 === 0) { const sn = this.snowCover > 0.2; sfx.play('step', (dash ? 0.18 : 0.08) * (sn ? 1.25 : 1), (0.9 + (u.uid % 5) * 0.05) * (sn ? 0.76 : 1)); } // snow: a lower, muffled crunch
        }
        st.lastStep = step;
      } else if (u.has('knockup') || (this.time - st.hitT < 0.22 && !u.has('stun'))) {
        anim = 'hit';
        animT = u.has('knockup') ? 0.5 : Math.min(0.999, (this.time - st.hitT) / 0.22);
      } else if (this.battleDone && b.winner === u.team) {
        anim = 'victory';
        // play the cheer through once from rest, then rock back and forth over its tail: most victory poses
        // rise into a held flourish, so wrapping the loop snapped them back to the start pose every cycle
        if (st.vicT === undefined) st.vicT = this.time;
        const e = (this.time - st.vicT) * 0.9, tail = 0.55;
        if (e < 1) animT = Math.min(0.999, e);
        else {
          const q = ((e - 1) / (2 * tail)) % 1;
          animT = Math.min(0.999, 1 - (q < 0.5 ? q * 2 : 2 - q * 2) * tail);
        }
      }
      if (anim !== 'victory') st.vicT = undefined;
      st.runAt = T;
      if ((frozen || this.time < (st.holdT ?? 0)) && st.lastFrame && u.alive) anim = '__hold';
      const flash = Math.max(0, 1 - (this.time - st.hitT) / 0.08) * (st.hitK ?? 0.4);
      let tint: [number, number, number] = [1, 1, 1];
      if (u.has('freeze')) tint = [0.72, 0.9, 1.08];
      else if (u.has('chill')) tint = [0.85, 0.95, 1.12];
      else if (u.has('poison')) tint = [0.9, 1.06, 0.86];
      if (u.has('timestop')) tint = [0.7, 0.7, 0.78];
      let alpha = 1;
      if (!u.alive) alpha = Math.max(0, 1 - Math.max(0, this.time - st.deathT - 1.3) / 0.8);
      if (u.has('untargetable')) alpha = Math.min(alpha, 0.55);
      if (u.mem.swallowed) alpha = 0;
      out.push({
        key: u.uid, hero: u.hero, star: u.star, team: u.team, x: v.x, z: v.z, y: v.y, fx: u.fx, fz: u.fz, anim, animT, flash, flashCol: st.hitCol, tint, alpha,
        bars: u.alive && !u.mem.swallowed, hp: u.hp, maxHp: u.maxHp, shield: u.shield, mana: u.mana, maxMana: u.stat('mana'), special: u.special, specialReady: u.specialUsed < u.specialMax,
        dead: !u.alive, frozen, augs: u.augments.length, scale: u.mem.giant ? 1.4 : 1,
      });
    }
    return out;
  }

  // ------------------------------------------------------------------ input helpers
  /** screen (css px) -> internal px */
  toInternal(cx: number, cy: number) {
    const rect = this.r.canvas.getBoundingClientRect();
    const ix = ((cx - rect.left) / rect.width) * this.r.iw;
    const iy = ((cy - rect.top) / rect.height) * this.r.ih;
    return { ix, iy };
  }
  /** what's under a screen point: board cell (player half), bench slot, or nothing */
  pick(cx: number, cy: number): { board?: { col: number; row: number }; bench?: number; wx: number; wz: number } {
    const { ix, iy } = this.toInternal(cx, cy);
    const wx = this.cam.wx(ix), wz = this.cam.wz(iy);
    if (!this.noBench && Math.abs(wz - BENCH_Z) < 0.6) {
      const i = Math.round(wx / 0.98 + (BENCH - 1) / 2);
      if (i >= 0 && i < BENCH && Math.abs(benchX(i) - wx) < 0.55) return { bench: i, wx, wz };
    }
    const c = nearestCell(wx, wz);
    const d = Math.hypot(hexX(c.col, c.row) - wx, hexZ(c.col, c.row) - wz);
    if (d < HEX_W * 0.62) return { board: c, wx, wz };
    return { wx, wz };
  }
  /** unit (plan or bench) under a screen point, using sprite bounds */
  unitAt(cx: number, cy: number, list: VUnit[]): VUnit | null {
    const { ix, iy } = this.toInternal(cx, cy);
    let best: VUnit | null = null, bd = 1e9;
    for (const u of list) {
      const sx = this.cam.sx(u.x), sy = this.cam.sy(u.z, u.y);
      if (ix < sx - 14 * PX || ix > sx + 14 * PX || iy < sy - 44 * PX || iy > sy + 6 * PX) continue;
      const d = Math.abs(ix - sx) + Math.abs(iy - (sy - 18 * PX)) * 0.5 - u.z * 0.01;
      if (d < bd) { bd = d; best = u; }
    }
    return best;
  }
  screenOf(x: number, z: number, y = 0) {
    const ix = this.cam.sx(x), iy = this.cam.sy(z, y);
    const rect = this.r.canvas.getBoundingClientRect();
    return { x: rect.left + (ix / this.r.iw) * rect.width, y: rect.top + (iy / this.r.ih) * rect.height };
  }

  // ------------------------------------------------------------------ draw
  private out: FxOut | null = null;
  private mulItems: DrawItem[] = [];
  /** battle units as last drawn (for tap-to-inspect) and the inspected uid (-1 none) */
  battleVis: VUnit[] = [];
  inspect = -1;
  private cineBreak = false;

  /** storm rounds: puddles darken into the plaza (wet multiply decal + a cool sheen) with rain rings popping on them */
  private drawPuddles(out: FxOut, rain: number) {
    const cam = this.cam, T = this.time;
    const k = Math.min(1, rain * 1.25);
    for (let i = 0; i < PUDDLES.length; i++) {
      const [px, pz, ps] = PUDDLES[i];
      const sx = Math.round(cam.sx(px)), sy = Math.round(cam.sy(pz, 0));
      const w = Math.round(ps * PPU * (0.55 + 0.45 * k)) & ~1, h = Math.max(4, Math.round(w * GROUND * 0.62) & ~1);
      const dk = 1 - 0.16 * k, dk2 = 1 - 0.08 * k;
      const lobes: [number, number, number][] = [[0, 0, 1], [0.32, -0.12, 0.62], [-0.3, 0.1, 0.55]];
      for (const [ox, oz, sc] of lobes) {
        const lw = Math.round(w * sc) & ~1, lh = Math.max(4, Math.round(h * sc) & ~1);
        const lx = sx + Math.round(ox * w * (i % 2 ? -1 : 1)), ly = sy + Math.round(oz * h * 2);
        this.mulItems.push({ i: { x: lx - lw / 2, y: ly - lh / 2, w: lw, h: lh, kind: Kind.Disc, p1: 2, col: [dk * 0.9, dk * 0.95, dk * 1.04, 1], col2: [dk2, dk2, dk2 * 1.03, 1], depth: 0.987 } });
        // the pool mirrors the storm sky: a cool additive wash inside the rim
        out.add.push({ i: { x: lx - lw / 2 + 2, y: ly - lh / 2 + 1, w: lw - 4, h: lh - 2, kind: Kind.Disc, p1: 0, col: [0.07 * k, 0.09 * k, 0.15 * k, 1], col2: [0.07 * k, 0.09 * k, 0.15 * k, 1], depth: 0.975 } });
      }
      // sky sheen: a pale streak across the upper half of the pool
      out.add.push({ i: { x: sx - Math.round(w * 0.28), y: sy - Math.round(h * 0.22), w: Math.round(w * 0.4), h: 1, kind: Kind.Square, col: [0.75 * k, 0.8 * k, 0.95 * k, 1], depth: 0.97 } });
      // rain rings: two staggered ripples per pool
      for (let j = 0; j < 2; j++) {
        const per = 0.85 + ((i * 7 + j * 3) % 5) * 0.09;
        const ph = (T / per + i * 0.37 + j * 0.5) % 1;
        const cyc = Math.floor(T / per + i * 0.37 + j * 0.5);
        const hx = ((Math.sin((cyc + 1) * 12.9898 + i * 78.233 + j * 3.1) * 43758.5453) % 1 + 1) % 1;
        const hz = ((Math.sin((cyc + 1) * 39.346 + i * 11.135 + j * 7.7) * 24634.6345) % 1 + 1) % 1;
        const rx = sx + Math.round((hx - 0.5) * w * 0.6), ry = sy + Math.round((hz - 0.5) * h * 0.5);
        const rw = (4 + Math.round(ph * Math.min(18, w * 0.4))) & ~1, rh = Math.max(2, Math.round(rw * 0.42) & ~1);
        out.add.push({ i: { x: rx - rw / 2, y: ry - rh / 2, w: rw, h: rh, kind: Kind.Ring, p1: 1, p2: Math.min(1, 0.1 + ph * 0.9), col: [0.55 * k, 0.62 * k, 0.8 * k, 1], col2: [0.4 * k, 0.46 * k, 0.62 * k, 1], depth: 0.969 } });
      }
    }
  }

  private drawSplashes(out: FxOut, k: number) {
    const cam = this.cam, T = this.time;
    this.splashes = this.splashes.filter((sp) => T - sp.t0 < 0.7);
    for (const sp of this.splashes) {
      const ph = (T - sp.t0) / 0.7, a = (1 - ph) * k;
      const rw = (6 + Math.round(ph * 22)) & ~1, rh = Math.max(2, Math.round(rw * 0.42) & ~1);
      const sx = Math.round(cam.sx(sp.x)), sy = Math.round(cam.sy(sp.z, 0));
      out.add.push({ i: { x: sx - rw / 2, y: sy - rh / 2, w: rw, h: rh, kind: Kind.Ring, p1: 1, p2: Math.min(1, 0.15 + ph * 0.85), col: [0.85 * a, 0.92 * a, 1.1 * a, 1], col2: [0.55 * a, 0.62 * a, 0.8 * a, 1], depth: 0.968 } });
    }
  }

  render(rawDt: number) {
    const geo: DrawItem[] = [], fx: DrawItem[] = [], add: DrawItem[] = [], over: DrawItem[] = [];
    const out: FxOut = { geo, fx, add, lights: [], cam: this.cam };
    this.out = out;
    this.r.time = this.time;
    this.r.camX = this.cam.x * PPU;
    this.r.camY = this.cam.z * PPU * GROUND;
    // doves on the plaza keep clear of heroes and leave when a battle starts
    mapEnv.calm = !this.battle;
    // snow rounds: a dusting gathers on the plaza over the first eight seconds or so and thaws fast after
    this.snowCover = Math.max(0, Math.min(0.5, this.snowCover + rawDt * (mapEnv.snow > 0.5 ? 1 / 16 : -1 / 3)));
    this.r.post.snowCover = this.snowCover;
    mapEnv.noBench = this.noBench;
    mapEnv.avoid = this.battle ? this.battle.units.filter((u) => u.alive).map((u) => ({ x: u.x, z: u.z })) : [...this.planUnits, ...this.benchUnits].map((u) => ({ x: u.x, z: u.z }));
    this.map.draw(out, this.time, rawDt);
    if (mapEnv.rain > 0.04) { this.drawPuddles(out, mapEnv.rain); if (this.splashes.length) this.drawSplashes(out, Math.min(1, mapEnv.rain * 1.25)); }
    if (this.scars.length) this.drawScars();
    if (this.prints.length) this.drawPrints();
    // board overlays (plan)
    this.drawGrid(geo);
    const units = this.battle ? this.battleUnits() : this.planUnits;
    this.battleVis = this.battle ? units : [];
    const all = [...units, ...this.benchUnits];
    for (const u of all) this.drawUnit(u, geo, over, fx);
    // everything from here on is effect art authored at 30 px/unit: scaled by PX about each item's centre
    const g0 = geo.length, f0 = fx.length, a0 = add.length;
    // hero idle flourishes
    if (this.battle) {
      const c = this.ctx();
      for (const u of this.battle.units) if (u.alive) { HERO_FX[u.hero]?.idle?.(c, u.uid, rawDt, out); skinAura(c, u.uid, rawDt); }
      commonFx.statusDraw(c, out, this.battle, (uid) => this.posOf(uid));
    }
    commonFx.starAura(this.ctx(), out, all);
    this.vfx.draw(out);
    if (this.cine?.c.draw) this.cine.c.draw(this.ctx(), this.cine.t, out);
    if (PX !== 1) { scaleItems(geo, g0); scaleItems(fx, f0); scaleItems(add, a0); }
    // glow budget: when additive effects pile up (stacked specials in a 10v10 brawl) the glow ceiling eases
    // down so they read as bright colour, not as a white blowout; a lone effect keeps its full punch
    {
      // a big additive glow (a heal bloom, a moon halo, an ember bed under a special) spreads its light over
      // many heroes at once: the larger it is, the softer it lands, so one special can't wash a crowd white
      const big = 150 * PX;
      for (let j = a0; j < add.length; j++) {
        const i = add[j].i;
        if (i.kind !== Kind.Glow) continue;
        const s = Math.max(i.w, i.h);
        if (s > big) i.inten = (i.inten ?? 1) * Math.pow(big / s, 0.6);
      }
      let cov = 0;
      for (let j = a0; j < add.length; j++) { const i = add[j].i; cov += i.w * i.h * Math.min(2, i.inten ?? 1); }
      cov /= Math.max(1, this.r.iw * this.r.ih);
      this.glowCov = cov;
      const k = Math.max(0, Math.min(1, (cov - 0.7) / 1.1));
      const want = 1.05 - k * k * (3 - 2 * k) * 0.3;
      const P = this.r.post;
      P.glowMax += (want - P.glowMax) * Math.min(1, (want < P.glowMax ? 12 : 3) * Math.max(0.016, this.lastDt ?? 0.016));
    }
    this.drawNumbers(over);
    // the overlay draws after post: anything that would float over the cinematic letterbox bars is dropped
    const lb = this.r.post.letter * 0.14 * this.r.sh;
    if (lb > 1) {
      const sh = this.r.sh;
      for (let i = over.length - 1; i >= 0; i--) {
        const it = over[i].i, cy = it.y + (it.h ?? 0) / 2;
        if (cy < lb || cy > sh - lb) over.splice(i, 1);
      }
    }
    // anything half-transparent in the G-buffer could only fade through an ordered-dither screen door (the
    // checkerboard João ruled out): fading ground decals, rings and props blend for real in the effect pass
    // instead. Depth still tests against the G-buffer, so a decal stays under the heroes standing on it; it is
    // unlit there, so it carries the scene's ambient (and a little of its emissive) itself.
    {
      const amb = this.r.post.amb;
      let w = 0;
      const moved: DrawItem[] = [];
      for (let j = 0; j < geo.length; j++) {
        const it = geo[j], c = it.i.col;
        if (!c || c[3] >= 0.999 || it.i.ground) { geo[w++] = it; continue; }
        const glow = 1 + (it.i.e0 ?? 0) * 0.5;
        moved.push({ ...it, i: { ...it.i, col: [c[0] * amb[0] * glow, c[1] * amb[1] * glow, c[2] * amb[2] * glow, c[3]], inten: 1 } });
      }
      geo.length = w;
      // they sat in the G-buffer, under every effect: draw them first
      if (moved.length) fx.unshift(...moved);
    }
    // sort: geometry by depth handled by depth buffer + painter order for equal depths
    this.r.lights = out.lights.slice(0, 48);
    this.r.render(geo, fx, add, over, this.mulItems);
    this.mulItems = [];
  }

  // ------------------------------------------------------------------ time of day
  /** sky/ambient keyframes; the map's own palette is "day" */
  private static TOD: Record<string, { skyTop: number[]; skyBot: number[]; cloud: number[]; amb: number[]; dark: number; night: number; shadow: number; bloom: number; rain?: number; snow?: number; cast?: number[] }> = {
    snow: { skyTop: [0.42, 0.5, 0.66], skyBot: [0.86, 0.9, 0.97], cloud: [0.96, 0.97, 1], amb: [0.84, 0.92, 1.12], dark: 0.08, night: 0.2, shadow: 0.04, bloom: 1.0, snow: 1, cast: [0.8, 1, 0.35] },
    storm: { skyTop: [0.2, 0.24, 0.34], skyBot: [0.46, 0.5, 0.6], cloud: [0.58, 0.61, 0.7], amb: [0.7, 0.75, 0.88], dark: 0.3, night: 0.35, shadow: 0, bloom: 0.95, rain: 1, cast: [0.8, 1, 0.1] },
    golden: { skyTop: [0.33, 0.4, 0.72], skyBot: [1.0, 0.64, 0.4], cloud: [1.0, 0.82, 0.7], amb: [1.06, 0.9, 0.76], dark: 0, night: 0.1, shadow: 0.22, bloom: 1.0, cast: [2.1, 1, 1.1] },
    dusk: { skyTop: [0.17, 0.15, 0.42], skyBot: [0.93, 0.43, 0.42], cloud: [0.84, 0.58, 0.68], amb: [0.66, 0.55, 0.7], dark: 0.2, night: 0.5, shadow: 0.12, bloom: 0.9, cast: [1.7, 1, 0.75] },
    night: { skyTop: [0.03, 0.05, 0.15], skyBot: [0.14, 0.18, 0.38], cloud: [0.34, 0.38, 0.58], amb: [0.3, 0.35, 0.58], dark: 1, night: 1, shadow: 0, bloom: 0.8, cast: [0.8, 1, 0.25] },
    dawn: { skyTop: [0.3, 0.36, 0.66], skyBot: [0.98, 0.72, 0.7], cloud: [0.95, 0.82, 0.86], amb: [0.9, 0.86, 0.92], dark: 0, night: 0.25, shadow: 0.14, bloom: 0.98, cast: [1.9, -1, 0.95] },
  };
  private todFrom = 'day';
  private todTo = 'day';
  private todK = 1;
  /** the sky turns over the run: day, golden hour, dusk, night, dawn (eases over a few seconds) */
  setTimeOfDay(round: number) {
    const cycle = ['day', 'day', 'golden', 'dusk', 'night', 'night', 'dawn', 'day'];
    const i = Math.max(0, round - 1);
    // after the first full cycle, the two daylight rounds that open each cycle bring a storm
    // and from the second cycle on, the dusk round becomes a hush of snow
    const want = i >= cycle.length && i % cycle.length < 2 ? 'storm' : i >= cycle.length && i % cycle.length === 3 ? 'snow' : cycle[i % cycle.length];
    if (want === this.todTo) return;
    this.todFrom = this.todTo;
    this.todTo = want;
    this.todK = 0;
  }
  /** cast shadow length, direction (+1 = toward the right) and strength, eased with the time of day */
  private cast: [number, number, number] = [1, 1, 1];
  private todPalette(dt: number) {
    this.todK = Math.min(1, this.todK + dt / 4);
    const base = this.map.palette;
    const day = { skyTop: base.skyTop, skyBot: base.skyBot, cloud: base.cloud, amb: base.amb, dark: base.skyDark ?? 0, night: 0, shadow: 0.2, bloom: 1.05, rain: 0, snow: 0, cast: [1, 1, 1] };
    const A = this.todFrom === 'day' ? day : Stage.TOD[this.todFrom];
    const B = this.todTo === 'day' ? day : Stage.TOD[this.todTo];
    const k = this.todK * this.todK * (3 - 2 * this.todK);
    const m = (a: number[], b: number[]) => a.map((v, i) => v + (b[i] - v) * k) as [number, number, number];
    const night = A.night + (B.night - A.night) * k;
    mapEnv.night = night;
    mapEnv.rain = (A.rain ?? 0) + ((B.rain ?? 0) - (A.rain ?? 0)) * k;
    mapEnv.snow = (A.snow ?? 0) + ((B.snow ?? 0) - (A.snow ?? 0)) * k;
    sfx.weather(mapEnv.rain, mapEnv.snow);
    this.r.post.cloudShadow = A.shadow + (B.shadow - A.shadow) * k;
    this.r.post.bloomThr = A.bloom + (B.bloom - A.bloom) * k;
    // the sun's angle: long cast shadows at golden hour, dusk and dawn (dawn light comes from the right), faint under cloud and at night
    const ca = A.cast ?? [1, 1, 1], cb = B.cast ?? [1, 1, 1];
    this.cast = [ca[0] + (cb[0] - ca[0]) * k, ca[1] + (cb[1] - ca[1]) * k, ca[2] + (cb[2] - ca[2]) * k];
    return { skyTop: m(A.skyTop, B.skyTop), skyBot: m(A.skyBot, B.skyBot), cloud: m(A.cloud, B.cloud), amb: m(A.amb, B.amb), skyDark: A.dark + (B.dark - A.dark) * k };
  }

  /** plan-phase placement overlay: eases in while planning, fades out over ~0.4 s when the battle starts */
  private gridAlpha = 0;
  /** level-up: the placement grid breathes in for a moment (1 -> 0) */
  gridFlash = 0;
  /** additive glow coverage of the last frame (screen fractions, intensity-weighted) */
  glowCov = 0;
  private lastDt = 0.016;
  private gridT = -1;
  private drawGrid(_geo: DrawItem[]) {
    const dt = this.gridT < 0 ? 0 : Math.max(0, Math.min(0.1, this.time - this.gridT));
    this.gridT = this.time;
    this.gridAlpha = this.showGrid ? Math.min(1, this.gridAlpha + dt / 0.25) : Math.max(0, this.gridAlpha - dt / 0.4);
    if (this.showGrid && dt === 0 && this.gridAlpha === 0) this.gridAlpha = 1;
    this.gridFlash = Math.max(0, this.gridFlash - dt / 1.1);
    const fl = this.battle ? 0 : Math.sin(Math.PI * Math.min(1, (1 - this.gridFlash) * 1.6)) * (this.gridFlash > 0 ? 1 : 0);
    if ((this.gridAlpha <= 0 && fl <= 0) || !this.out) return;
    const ga = Math.max(this.gridAlpha, fl);
    const a = ga * ga * (3 - 2 * ga);
    this.map.drawGrid?.(this.out, a, this.highlight, this.benchHighlight, !this.noBench);
  }

  private drawUnit(u: VUnit, geo: DrawItem[], over: DrawItem[], fx: DrawItem[] = geo) {
    // the player's units wear their equipped skins (base look until the skin's atlas is ready)
    let key = skinKey(u.hero, unitSkin(u.hero, u.team));
    if (key !== u.hero && !touch(key)) key = u.hero;
    if (!hasSheet(key) || !touch(key)) return;
    const sh = sheet(key);
    const st = this.state(u.key);
    // ease the visible facing toward the sim's so turns sweep instead of snapping
    const want = Math.atan2(u.fx, u.fz);
    if (st.face === undefined || u.dead) st.face = want;
    else {
      const dt = Math.max(0, this.time - (st.faceT ?? this.time));
      let dd = want - st.face;
      dd = Math.atan2(Math.sin(dd), Math.cos(dd));
      const step = TURN_RATE * dt * (u.anim === 'attack' || u.anim === 'attack2' || u.anim === 'cast' || u.anim === 'special' ? 2 : 1);
      st.face += Math.abs(dd) <= step ? dd : Math.sign(dd) * step;
    }
    st.faceT = this.time;
    const { d, flip } = dirFor(Math.sin(st.face), Math.cos(st.face), dirCount(sh.meta), st.lastDir ?? -1);
    st.lastDir = d;
    let fr: FrameRect;
    let pts: Record<string, [number, number]> | null = null;
    if (u.anim === '__hold' && st.lastFrame) {
      fr = st.lastFrame;
      pts = st.lastPts;
    } else {
      const anim = sh.meta.anims[u.anim] ? u.anim : 'idle';
      fr = frameOf(sh.meta, anim, d, u.animT);
      const a = sh.meta.anims[anim];
      const n = a.frames;
      const f = a.loop ? Math.floor((((u.animT % 1) + 1) % 1) * n) % n : Math.min(n - 1, Math.floor(u.animT * n));
      pts = a.pts?.[d]?.[f] ?? null;
      st.lastFrame = fr;
      st.lastPts = pts;
      st.lastFlip = flip;
    }
    const sx = Math.round(this.cam.sx(u.x)), sy = Math.round(this.cam.sy(u.z, u.y));
    const gy = Math.round(this.cam.sy(u.z, 0));
    const depth = this.cam.depth(u.z);
    // contact shadow (crisp multiply decal, no dither) + a soft cast toward the light's far side, then the team ring
    if (u.alpha > 0.05) {
      const sw = (SHADOW_W[u.hero] ?? 22) * PX * (u.scale ?? 1);
      const shrink = Math.max(0.45, 1 - u.y * 0.3);
      const fade = u.dead ? Math.min(1, u.alpha) : 1;
      const m = (v: number) => 1 - (1 - v) * fade;
      const w = Math.round(sw * shrink) & ~1, h = Math.max(4, Math.round(w * 0.34) & ~1);
      // cast: offset to the lower right (light comes from the upper left), lighter
      const [cl, cd, cs] = this.cast;
      const cw = Math.round(w * 1.15 * cl) & ~1, ch = Math.max(4, Math.round(h * 1.1 * (0.7 + 0.3 / cl)) & ~1);
      const cm = (v: number) => 1 - (1 - v) * fade * Math.min(1.2, cs);
      if (cs > 0.03) this.mulItems.push({ i: { x: sx - cw / 2 + Math.round((w * 0.18 + (cw - w * 1.15) * 0.45) * cd), y: gy - ch / 2 + 1, w: cw, h: ch, kind: Kind.Disc, col: [cm(0.8), cm(0.8), cm(0.86), 1], col2: [cm(0.8), cm(0.8), cm(0.86), 1], depth: 0.986 } });
      // contact: darker core, slightly lighter rim
      this.mulItems.push({ i: { x: sx - w / 2, y: gy - h / 2, w, h, kind: Kind.Disc, p1: 1, col: [m(0.62), m(0.6), m(0.7), 1], col2: [m(0.76), m(0.75), m(0.82), 1], depth: 0.985 } });
      if (u.bars && this.battle && !u.dead) {
        const tc = TEAM_COL[u.team];
        const rw = Math.max(Math.round(20 * PX), w + 6) & ~1, rh = Math.max(Math.round(8 * PX), Math.round(rw * 0.4) & ~1);
        geo.push({ i: { x: sx - rw / 2, y: gy - rh / 2, w: rw, h: rh, kind: Kind.Ring, p1: 1, col: [tc[0], tc[1], tc[2], 1], col2: [tc[0] * 0.55, tc[1] * 0.55, tc[2] * 0.55, 1], e0: 0.25, depth: 0.968 } });
        if (u.key === this.inspect) {
          // inspected in battle: a gold ring that breathes round the team ring, and a small chevron overhead
          const g = 6 + Math.round((0.5 + 0.5 * Math.sin(this.time * 6)) * 3) * 2;
          geo.push({ i: { x: sx - (rw + g) / 2, y: gy - (rh + Math.round(g * 0.4) * 2) / 2, w: rw + g, h: rh + Math.round(g * 0.4) * 2, kind: Kind.Ring, p1: 1, col: [1, 0.86, 0.4, 1], col2: [0.7, 0.45, 0.1, 1], e0: 0.4, depth: 0.967 } });
        }
      }
    }
    const sc = u.scale ?? 1;
    st.lastScale = sc;
    const ox = Math.round((flip ? -(fr[2] + fr[4]) : fr[4]) * sc);
    const flash = u.flash;
    const nightFill = 1 + mapEnv.night * 0.5;
    // a see-through hero (dying, untargetable) blends for real in the effect pass instead of a screen-door
    // dither in the G-buffer; it is unlit there, so it carries the scene's ambient light itself
    const see = u.alpha < 0.999;
    const amb = see ? this.r.post.amb : [1, 1, 1];
    (see ? fx : geo).push({
      tex: sh.color!, ntex: sh.nrm!,
      i: {
        x: sx + ox, y: sy + Math.round(fr[5] * sc), w: Math.round(fr[2] * sc), h: Math.round(fr[3] * sc), u: fr[0], v: fr[1], uw: fr[2], vh: fr[3], flip,
        // after dark the heroes keep a little extra fill so they stay readable against the night
        col: [u.tint[0] * nightFill * amb[0], u.tint[1] * nightFill * amb[1], u.tint[2] * nightFill * 1.04 * amb[2], u.alpha], col2: [u.flashCol?.[0] ?? 1, u.flashCol?.[1] ?? 1, u.flashCol?.[2] ?? 1, flash], depth, e0: u.lifted ? 0.2 : 0,
        // skins carry much more glowing art than base heroes: damp their emissive so a crowded fight doesn't bloom into white blobs
        e3: key !== u.hero ? SKIN_EMIS : 0,
      },
    });
    if (u.lifted) return;
    // overlay bars
    const top = sy + Math.min(Math.round(-34 * PX), Math.round(fr[5] * sc) + 2);
    if (u.bars && this.battle) this.drawBars(u, sx, top, over);
    else if (!this.battle && u.star > 1) this.drawStars(u, sx, top, over);
  }

  /** internal px -> screen px (follows zoom + shake) */
  private toScreen(ix: number, iy: number): [number, number] {
    const P = this.r.post;
    const u = ix / this.r.iw - P.shake[0] / this.r.iw, v = 1 - iy / this.r.ih + P.shake[1] / this.r.ih;
    const su = (u - P.focus[0]) * P.zoom + P.focus[0];
    const sv = (v - P.focus[1]) * P.zoom + P.focus[1];
    return [su * this.r.sw, (1 - sv) * this.r.sh];
  }

  private rect(over: DrawItem[], x: number, y: number, w: number, h: number, col: RGBA) {
    const s = this.r.scale * this.zoomNow * PX;
    over.push({ i: { x: Math.round(x), y: Math.round(y), w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)), kind: Kind.Square, col } });
  }

  private drawBars(u: VUnit, sx: number, sy: number, over: DrawItem[]) {
    const s = this.r.scale * this.zoomNow * PX;
    const W = 20;
    const [X, Y] = this.toScreen(sx - (W / 2) * PX, sy - 6 * PX);
    const a = u.alpha;
    const px = (n: number) => n * s;
    const hpF = Math.max(0, Math.min(1, u.hp / u.maxHp));
    // frame (a hero close to death pulses it red)
    const danger = hpF < 0.2 && !u.dead && Math.sin(this.time * 18) > 0;
    this.rect(over, X - px(1), Y - px(1), W + 2, 5, danger ? [0.75, 0.08, 0.1, 0.95 * a] : [0.05, 0.04, 0.09, 0.9 * a]);
    const tot = u.maxHp + u.shield;
    const hpW = Math.round((W * u.hp) / Math.max(u.maxHp, tot));
    const shW = Math.round((W * u.shield) / Math.max(u.maxHp, tot));
    const hc: RGBA = u.team === 0 ? (hpF > 0.35 ? [0.35, 0.92, 0.45, a] : [0.98, 0.78, 0.25, a]) : [0.98, 0.3, 0.32, a];
    this.rect(over, X, Y, W, 2, [0.16, 0.1, 0.16, a]);
    // damage trail: the chunk just lost lingers pale, holds a beat, then drains toward the new value
    const st = this.state(u.key);
    const now = this.time, dt = Math.max(0, Math.min(0.1, now - (st.barT ?? now)));
    st.barT = now;
    if (st.trail === undefined || u.hp >= st.trail) st.trail = u.hp;
    else {
      if (u.hp < (st.barHp ?? u.hp)) st.trailHold = now;
      if (now - (st.trailHold ?? 0) > 0.28) st.trail = Math.max(u.hp, st.trail - Math.max(u.maxHp * 0.35 * dt, (st.trail - u.hp) * 4 * dt));
    }
    st.barHp = u.hp;
    const trW = Math.round((W * st.trail) / Math.max(u.maxHp, tot)) - hpW;
    if (trW > 0) this.rect(over, X + px(hpW), Y, trW, 2, [1, 0.93, 0.82, a]);
    this.rect(over, X, Y, hpW, 2, hc);
    this.rect(over, X, Y, hpW, 1, [Math.min(1, hc[0] + 0.25), Math.min(1, hc[1] + 0.2), Math.min(1, hc[2] + 0.2), a]);
    if (shW > 0) this.rect(over, X + px(hpW), Y, Math.min(shW, W - hpW + 0.0), 2, [0.95, 0.95, 1, a]);
    // tick marks every 300 hp
    for (let h = 300; h < u.maxHp; h += 300) {
      const tx = Math.round((W * h) / Math.max(u.maxHp, tot));
      this.rect(over, X + px(tx), Y, 1, 1, [0.05, 0.04, 0.09, 0.6 * a]);
    }
    // mana
    const mF = Math.max(0, Math.min(1, u.mana / Math.max(1, u.maxMana)));
    this.rect(over, X, Y + px(2), W, 1, [0.1, 0.1, 0.22, a]);
    this.rect(over, X, Y + px(2), Math.round(W * mF), 1, mF >= 1 ? [0.75, 0.95, 1, a] : [0.35, 0.6, 1, a]);
    // special gauge (gold sliver)
    if (u.specialReady) {
      const sF = Math.max(0, Math.min(1, u.special / 100));
      this.rect(over, X, Y + px(3), Math.round(W * sF), 1, sF >= 1 ? [1, 1, 0.7, a] : [1, 0.72, 0.2, a]);
    }
    // star pips
    for (let i = 0; i < u.star; i++) this.rect(over, X - px(1) + px(i * 3), Y - px(3), 2, 2, u.star === 3 ? [0.6, 1, 1, a] : [1, 0.85, 0.3, a]);
    if (u.augs > 0) this.rect(over, X + px(W - 1), Y - px(3), 2, 2, [1, 0.5, 0.95, a]);
  }

  private drawStars(u: VUnit, sx: number, sy: number, over: DrawItem[]) {
    const s = this.r.scale * this.zoomNow * PX;
    const [X, Y] = this.toScreen(sx - u.star * 1.5 * PX, sy - 2 * PX);
    for (let i = 0; i < u.star; i++) {
      this.rect(over, X + i * 3 * s - s, Y - s, 4, 4, [0.05, 0.04, 0.09, 0.9]);
      this.rect(over, X + i * 3 * s, Y, 2, 2, u.star === 3 ? [0.6, 1, 1, 1] : [1, 0.85, 0.3, 1]);
    }
  }

  private drawNumbers(over: DrawItem[]) {
    const f = this.font;
    // reaction words draw last so damage numbers never cover them
    for (const n of [...this.nums.filter((m) => !m.word), ...this.nums.filter((m) => m.word)]) {
      const k = n.t / n.life;
      const rise = E.out(Math.min(1, k * 1.6)) * 0.9;
      const ix = this.cam.sx(n.x + n.vx * k), iy = this.cam.sy(n.z, n.y + rise);
      const pop = n.big ? (k < 0.12 ? 1 + (1 - k / 0.12) * 0.6 : 1) : 1;
      // font pixels track the art pixel grid (scale * PX) so numbers stay readable at the higher art resolution;
      // integer steps on low-density screens, free sizes where the renderer itself scales fractionally
      const raw = this.r.scale * this.zoomNow * PX * (n.big ? 1.35 : 1) * pop * 0.92;
      const s = Number.isInteger(this.r.scale) ? Math.max(1, Math.round(raw)) : Math.max(1, Math.round(raw * 2) / 2);
      const gap = n.word ? 1 : 0;
      const w = (f.width(n.text) + gap * (n.text.length - 1)) * s;
      const [X, Y] = this.toScreen(ix, iy);
      const a = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      let x = Math.round(X - w / 2);
      for (const ch of n.text) {
        const rc = f.rect(ch);
        if (rc) over.push({ tex: f.tex, i: { x, y: Math.round(Y), w: rc[2] * s, h: rc[3] * s, u: rc[0], v: rc[1], uw: rc[2], vh: rc[3], col: [n.col[0], n.col[1], n.col[2], a] } });
        x += (rc ? rc[2] - 2 + gap : 5) * s;
      }
    }
  }
}

/** grow effect items authored at 30 px/unit to the true art resolution, about their own centres */
function scaleItems(list: DrawItem[], from: number) {
  for (let j = from; j < list.length; j++) {
    const it = list[j];
    if (it.keep) continue;
    const i = it.i;
    const w = i.w * PX, h = i.h * PX;
    i.x = Math.round(i.x + i.w / 2 - w / 2);
    i.y = Math.round(i.y + i.h / 2 - h / 2);
    i.w = Math.round(w);
    i.h = Math.round(h);
  }
}
