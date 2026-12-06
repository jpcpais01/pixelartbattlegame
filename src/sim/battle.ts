/**
 * Deterministic battle simulation (30 ticks/s). The view steps it live and
 * reads unit state for rendering; kits and augments add behaviour through
 * hooks; SimEvents drive VFX, sounds and cutscenes.
 */
import { HEROES, type HeroDef, type HeroId, type Stats, starMult } from '../data/heroes';
import { Rng } from './rng';
import { COLS, ROWS, hexDist, hexX, hexZ, neighbors, inBoard, cellsInRadius, type Cell } from './hex';
import { KITS } from './kits';
import { applyTraits } from './traits';
import { applyAugments } from './augments';

export const TPS = 30;
export const DT = 1 / TPS;
export const sec = (s: number) => Math.round(s * TPS);
export const OVERTIME = sec(30);
export const MAX_TICKS = sec(60);

export type Team = 0 | 1;
export type DType = 'phys' | 'magic' | 'true';
export type Slot = 'attack' | 'cast' | 'special';

export interface UnitSpec {
  uid: number;
  hero: HeroId;
  star: number;
  team: Team;
  col: number;
  row: number;
  augments: string[];
}

export interface Buff {
  stat: keyof Stats | 'amp' | 'dr' | 'healAmp' | 'vamp';
  add?: number;
  mul?: number;
  until: number;
  key?: string;
}

export interface Status {
  kind: string;
  until: number;
  value: number;
  src: number;
  /** damage-over-time statuses: tick of the next 0.5s pulse */
  next?: number;
}

/** damage-over-time statuses (value = damage per second, pulses every 0.5s) */
export const DOT_KINDS = new Set(['burn', 'bleed', 'poison']);
/** minimum spacing between two legendary cinematics in one battle */
export const LEG_GAP = sec(3);

export interface Action {
  slot: Slot;
  start: number;
  impact: number;
  end: number;
  target: number;
  fired: boolean;
  tx: number;
  tz: number;
  variant: number;
  /** special actions cannot be interrupted by crowd control */
  locked: boolean;
}

export interface Motion {
  fx: number;
  fz: number;
  tx: number;
  tz: number;
  start: number;
  end: number;
  arc: number; // jump height (units)
  kind: 'walk' | 'dash' | 'leap' | 'pull' | 'blink';
}

type Hook<A extends unknown[]> = ((...a: A) => void)[];

export class Unit {
  def: HeroDef;
  base: Stats;
  hp: number;
  mana: number;
  special = 0;
  specialUsed = 0;
  specialMax = 1;
  shields: { amt: number; until: number; key?: string }[] = [];
  statuses = new Map<string, Status>();
  buffs: Buff[] = [];
  alive = true;
  action: Action | null = null;
  motion: Motion | null = null;
  x: number;
  z: number;
  /** elevated (leaps / knockups) for the renderer; logic uses x/z */
  y = 0;
  fx = 0;
  fz = -1;
  target = -1;
  nextAttack = 0;
  attacks = 0;
  hitsTaken = 0;
  retargetAt = 0;
  mem: Record<string, number> = {};
  dmgDealt = 0;
  dmgTaken = 0;
  healed = 0;
  ccImmune = 0; // counter
  reflect = 0;
  deadAt = -1;
  /** last tick the unit moved (for "while not moving" effects) */
  lastMoved = -999;
  // hooks
  onAttackHit: Hook<[Battle, Unit, Unit, number]> = []; // (b, self, target, damage)
  onDamaged: Hook<[Battle, Unit, Unit | null, number, DType]> = [];
  onDealt: Hook<[Battle, Unit, Unit, number, DType, string]> = [];
  onCast: Hook<[Battle, Unit]> = [];
  onSpecial: Hook<[Battle, Unit]> = [];
  onKill: Hook<[Battle, Unit, Unit]> = [];
  onTick: Hook<[Battle, Unit]> = [];
  onAttack: Hook<[Battle, Unit, Unit]> = []; // attack launched
  /** return true to cancel death */
  beforeDeath: ((b: Battle, u: Unit, src: Unit | null) => boolean)[] = [];
  onHealed: Hook<[Battle, Unit, number, number]> = []; // (b, u, healed, overheal)

  constructor(public uid: number, public hero: HeroId, public star: number, public team: Team, public col: number, public row: number, public augments: string[]) {
    this.def = HEROES[hero];
    const m = starMult(star);
    this.base = { ...this.def.stats, hp: Math.round(this.def.stats.hp * m), ad: Math.round(this.def.stats.ad * m) };
    this.hp = this.base.hp;
    this.mana = this.base.manaStart;
    this.x = hexX(col, row);
    this.z = hexZ(col, row);
    this.fz = team === 0 ? -1 : 1;
  }

  get maxHp() {
    return this.stat('hp');
  }

  /** effective stat = (base + adds) * muls, from live buffs */
  stat(s: Buff['stat']): number {
    let add = 0, mul = 1;
    for (const b of this.buffs) {
      if (b.stat !== s) continue;
      if (b.add) add += b.add;
      if (b.mul) mul *= b.mul;
    }
    const bv = s in this.base ? this.base[s as keyof Stats] : s === 'amp' || s === 'healAmp' ? 1 : 0;
    return (bv + add) * mul;
  }

  has(kind: string) {
    return this.statuses.has(kind);
  }
  get shield() {
    let s = 0;
    for (const x of this.shields) s += x.amt;
    return s;
  }
  get cc() {
    return this.has('stun') || this.has('freeze') || this.has('knockup');
  }
  get targetable() {
    return this.alive && !this.has('untargetable');
  }
  get starScale() {
    return this.star - 1; // index into [a,b,c]
  }
  /** pick the per-star value */
  v(arr: number[]) {
    return arr[Math.min(arr.length - 1, this.star - 1)];
  }
}

export type SimEvent =
  | { type: 'act'; t: number; u: number; slot: Slot; target: number; impact: number; end: number; variant: number }
  | { type: 'proj'; t: number; id: number; u: number; target: number; kind: string; end: number; x: number; z: number; y: number; tx: number; tz: number; data?: Record<string, number> }
  | { type: 'dmg'; t: number; u: number; src: number; amount: number; dtype: DType; crit: boolean; tag: string }
  | { type: 'heal'; t: number; u: number; src: number; amount: number }
  | { type: 'shield'; t: number; u: number; amount: number; end: number }
  | { type: 'status'; t: number; u: number; kind: string; end: number; src: number }
  | { type: 'death'; t: number; u: number; src: number }
  | { type: 'revive'; t: number; u: number }
  | { type: 'motion'; t: number; u: number; kind: Motion['kind']; end: number }
  | { type: 'fx'; t: number; name: string; u: number; target: number; x: number; z: number; data: Record<string, number> }
  | { type: 'legendary'; t: number; u: number; aug: string; x: number; z: number; data: Record<string, number> }
  | { type: 'end'; t: number; winner: Team | -1 };

interface Projectile {
  id: number;
  src: Unit;
  target: Unit | null;
  tx: number;
  tz: number;
  end: number;
  onHit: (b: Battle, target: Unit | null, x: number, z: number) => void;
}

interface Scheduled {
  t: number;
  seq: number;
  fn: () => void;
}

export interface Kit {
  /** register passive hooks */
  init?(b: Battle, u: Unit): void;
  /** basic attack: called at impact (melee) or when the projectile lands; default = AD physical */
  attackHit?(b: Battle, u: Unit, t: Unit): void;
  /** projectile visual kind for ranged heroes (may depend on the attack variant) */
  projectile?: string | ((b: Battle, u: Unit, variant: number) => string);
  /** called when a cast / special starts (wind-up), before impact */
  castStart?(b: Battle, u: Unit, a: Action): void;
  specialStart?(b: Battle, u: Unit, a: Action): void;
  /** pick cast target when the cast starts; return a unit uid or -1 (self) */
  castTarget?(b: Battle, u: Unit): number;
  cast(b: Battle, u: Unit, a: Action): void;
  specialTarget?(b: Battle, u: Unit): number;
  special(b: Battle, u: Unit, a: Action): void;
  /** basic attack variants (0..n-1) chosen by the kit, used by view to vary anim/VFX */
  attackVariant?(b: Battle, u: Unit): number;
}

export class Battle {
  tick = 0;
  units: Unit[] = [];
  byId = new Map<number, Unit>();
  rng: Rng;
  events: SimEvent[] = [];
  winner: Team | -1 | null = null;
  occ: Int32Array = new Int32Array(COLS * ROWS).fill(-1);
  private projs: Projectile[] = [];
  private sched: Scheduled[] = [];
  private seq = 0;
  private projId = 0;
  /** flags for traits/augments (e.g. fate's grace used) */
  flags: Record<string, number> = {};
  /** names of players for UI */
  constructor(specs: UnitSpec[], seed: number, public opts: { traits?: [Record<string, number>, Record<string, number>] } = {}) {
    this.rng = new Rng(seed);
    for (const s of [...specs].sort((a, b) => a.uid - b.uid)) {
      const u = new Unit(s.uid, s.hero, s.star, s.team, s.col, s.row, s.augments);
      this.units.push(u);
      this.byId.set(u.uid, u);
      this.occ[s.row * COLS + s.col] = u.uid;
    }
    // classes, kits, augments
    applyTraits(this);
    for (const u of this.units) KITS[u.hero]?.init?.(this, u);
    applyAugments(this);
    for (const u of this.units) u.hp = u.maxHp;
  }

  // ------------------------------------------------------------ helpers
  get time() {
    return this.tick * DT;
  }
  emit(e: SimEvent) {
    this.events.push(e);
  }
  fx(name: string, o: { u?: Unit | number; target?: Unit | number; x?: number; z?: number; data?: Record<string, number> } = {}) {
    const uid = typeof o.u === 'number' ? o.u : o.u?.uid ?? -1;
    const tid = typeof o.target === 'number' ? o.target : o.target?.uid ?? -1;
    this.emit({ type: 'fx', t: this.tick, name, u: uid, target: tid, x: o.x ?? 0, z: o.z ?? 0, data: o.data ?? {} });
  }
  schedule(delayTicks: number, fn: () => void) {
    this.sched.push({ t: this.tick + Math.max(1, Math.round(delayTicks)), seq: this.seq++, fn });
  }
  allies(u: Unit) {
    return this.units.filter((o) => o.alive && o.team === u.team);
  }
  enemies(u: Unit) {
    return this.units.filter((o) => o.targetable && o.team !== u.team);
  }
  dist(a: Unit, b: Unit) {
    return hexDist(a.col, a.row, b.col, b.row);
  }
  inRadius(team: Team | -1, col: number, row: number, r: number, enemiesOf?: Team): Unit[] {
    return this.units.filter((o) => o.alive && (team === -1 || o.team === team) && (enemiesOf === undefined || o.team !== enemiesOf) && hexDist(col, row, o.col, o.row) <= r);
  }
  enemiesNear(u: Unit, col: number, row: number, r: number) {
    return this.units.filter((o) => o.targetable && o.team !== u.team && hexDist(col, row, o.col, o.row) <= r);
  }
  alliesNear(u: Unit, col: number, row: number, r: number) {
    return this.units.filter((o) => o.alive && o.team === u.team && hexDist(col, row, o.col, o.row) <= r);
  }
  nearestEnemy(u: Unit): Unit | null {
    let best: Unit | null = null, bd = 1e9;
    for (const o of this.units) {
      if (!o.targetable || o.team === u.team) continue;
      const d = this.dist(u, o) * 100 + (o.uid % 97) * 0.01;
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  farthestEnemy(u: Unit, maxR = 99): Unit | null {
    let best: Unit | null = null, bd = -1;
    for (const o of this.enemies(u)) {
      const d = this.dist(u, o);
      if (d <= maxR && d > bd) { bd = d; best = o; }
    }
    return best;
  }
  lowestAlly(u: Unit, exclude?: Unit): Unit | null {
    let best: Unit | null = null, bv = 2;
    for (const o of this.allies(u)) {
      if (o === exclude) continue;
      const f = o.hp / o.maxHp;
      if (f < bv) { bv = f; best = o; }
    }
    return best;
  }
  /** cell with the most enemies within r (for area specials) */
  bestCluster(u: Unit, r: number, maxRange = 99): { col: number; row: number; n: number } {
    let best = { col: u.col, row: u.row, n: 0 };
    for (const e of this.enemies(u)) {
      if (this.dist(u, e) > maxRange) continue;
      const n = this.enemiesNear(u, e.col, e.row, r).length;
      if (n > best.n) best = { col: e.col, row: e.row, n };
    }
    return best;
  }
  cellFree(col: number, row: number) {
    return inBoard(col, row) && this.occ[row * COLS + col] === -1;
  }
  /** nearest free cell to (col,row), preferring ones adjacent to it */
  freeCellNear(col: number, row: number, from?: Unit): Cell | null {
    let best: Cell | null = null, bd = 1e9;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      if (!this.cellFree(c, r)) continue;
      let d = hexDist(col, row, c, r) * 10;
      if (from) d += hexDist(from.col, from.row, c, r) * 0.1;
      if (d < bd) { bd = d; best = { col: c, row: r }; }
    }
    return best;
  }
  /** relocate a unit to a cell (teleports, dashes, pulls); returns false if impossible */
  placeAt(u: Unit, col: number, row: number, kind: Motion['kind'], dur: number, arc = 0) {
    if (!this.cellFree(col, row) && this.occ[row * COLS + col] !== u.uid) return false;
    this.occ[u.row * COLS + u.col] = -1;
    this.occ[row * COLS + col] = u.uid;
    const fx = u.motion && this.tick < u.motion.end ? u.x : hexX(u.col, u.row);
    const fz = u.motion && this.tick < u.motion.end ? u.z : hexZ(u.col, u.row);
    u.col = col;
    u.row = row;
    u.x = hexX(col, row);
    u.z = hexZ(col, row);
    const end = this.tick + Math.max(1, sec(dur));
    u.motion = { fx, fz, tx: u.x, tz: u.z, start: this.tick, end, arc, kind };
    u.lastMoved = this.tick;
    this.emit({ type: 'motion', t: this.tick, u: u.uid, kind, end });
    return true;
  }
  face(u: Unit, x: number, z: number) {
    const dx = x - u.x, dz = z - u.z;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l > 0.01) { u.fx = dx / l; u.fz = dz / l; }
  }

  // ------------------------------------------------------------ combat primitives
  buff(u: Unit, b: Omit<Buff, 'until'> & { dur: number }) {
    if (b.key) u.buffs = u.buffs.filter((x) => x.key !== b.key);
    u.buffs.push({ stat: b.stat, add: b.add, mul: b.mul, key: b.key, until: b.dur < 0 ? 1e9 : this.tick + sec(b.dur) });
  }

  status(u: Unit, kind: string, dur: number, value = 0, src = -1) {
    if (!u.alive) return;
    const cc = kind === 'stun' || kind === 'freeze' || kind === 'knockup' || kind === 'root' || kind === 'taunt';
    if (cc && u.ccImmune > 0) return;
    if (cc && u.action?.locked) {
      if (kind !== 'taunt' && kind !== 'root') return;
    }
    const until = this.tick + sec(dur);
    const cur = u.statuses.get(kind);
    if (cur && cur.until >= until && cur.value >= value) return;
    const st: Status = { kind, until: Math.max(until, cur?.until ?? 0), value: Math.max(value, cur?.value ?? 0), src };
    // keep the pulse rhythm of a running damage-over-time effect when it is refreshed
    if (DOT_KINDS.has(kind)) st.next = cur?.next ?? this.tick + 15;
    u.statuses.set(kind, st);
    if (kind === 'stun' || kind === 'freeze' || kind === 'knockup') {
      if (u.action && !u.action.locked) u.action = null;
    }
    if (kind === 'taunt' && src >= 0) u.target = src;
    this.emit({ type: 'status', t: this.tick, u: u.uid, kind, end: until, src });
  }

  /** incapacitate a unit regardless of crowd-control immunity (halos, rebirths, time stop) */
  hold(u: Unit, dur: number, src = -1) {
    if (!u.alive) return;
    const until = this.tick + sec(dur);
    const cur = u.statuses.get('stun');
    u.statuses.set('stun', { kind: 'stun', until: Math.max(until, cur?.until ?? 0), value: 0, src });
    if (u.action && !u.action.locked) u.action = null;
    this.emit({ type: 'status', t: this.tick, u: u.uid, kind: 'stun', end: until, src });
  }

  shieldUnit(u: Unit, amt: number, dur: number, src?: Unit, key?: string) {
    if (!u.alive || amt <= 0) return;
    const a = Math.round(amt * u.stat('healAmp'));
    if (key) u.shields = u.shields.filter((s) => s.key !== key);
    u.shields.push({ amt: a, until: this.tick + sec(dur), key });
    this.emit({ type: 'shield', t: this.tick, u: u.uid, amount: a, end: this.tick + sec(dur) });
    void src;
  }

  heal(u: Unit, amt: number, src?: Unit) {
    if (!u.alive || amt <= 0) return;
    const a = amt * u.stat('healAmp') * (u.has('grievous') ? 0.5 : 1);
    const real = Math.min(a, u.maxHp - u.hp);
    u.hp += real;
    if (src) src.healed += real;
    if (real >= 1) this.emit({ type: 'heal', t: this.tick, u: u.uid, src: src?.uid ?? -1, amount: Math.round(real) });
    for (const h of u.onHealed) h(this, u, real, a - real);
  }

  /** core damage pipeline */
  damage(src: Unit | null, t: Unit, raw: number, dtype: DType, o: { attack?: boolean; crit?: boolean; tag?: string; noVamp?: boolean; canCrit?: boolean } = {}): number {
    if (!t.alive || raw <= 0) return 0;
    if (t.has('untargetable') && o.tag !== 'pierce') return 0;
    let amt = raw;
    let crit = !!o.crit;
    // bonus damage ('x:...' = a % of a hit that was already amplified) and reflected damage are dealt as-is
    const flat = o.tag === 'reflect' || !!o.tag?.startsWith('x:');
    if (!flat) {
      if (src && (o.attack || o.canCrit) && !crit && this.rng.chance(src.stat('crit'))) crit = true;
      if (crit && src) amt *= src.stat('critDmg');
      if (src) amt *= src.stat('amp');
      if (this.tick > OVERTIME) amt *= 1 + (this.tick - OVERTIME) / sec(8);
      if (t.has('mark')) amt *= 1 + t.statuses.get('mark')!.value;
      amt *= Math.max(0.1, 1 - t.stat('dr'));
    }
    if (dtype === 'phys') amt *= 100 / (100 + Math.max(0, t.stat('armor') - (t.has('sunder') ? 30 : 0)));
    else if (dtype === 'magic') amt *= 100 / (100 + Math.max(0, t.stat('mr') - (t.has('shred') ? 30 : 0)));
    amt = Math.max(1, Math.round(amt));
    // shields
    let rest = amt;
    for (const s of t.shields) {
      if (rest <= 0) break;
      const k = Math.min(s.amt, rest);
      s.amt -= k;
      rest -= k;
    }
    t.shields = t.shields.filter((s) => s.amt > 0);
    t.hp -= rest;
    t.dmgTaken += amt;
    if (src) src.dmgDealt += amt;
    // mana + special charge from taking damage
    if (!t.action || t.action.slot !== 'cast') t.mana = Math.min(t.stat('mana'), t.mana + Math.min(12, raw * 0.025));
    t.special = Math.min(100, t.special + Math.min(3, (amt / t.maxHp) * 40));
    this.emit({ type: 'dmg', t: this.tick, u: t.uid, src: src?.uid ?? -1, amount: amt, dtype, crit, tag: o.tag ?? (o.attack ? 'attack' : '') });
    if (src && !o.noVamp) {
      const vamp = src.stat('vamp');
      if (vamp > 0) this.heal(src, amt * vamp, src);
    }
    // bonus damage (tag 'x:...') does not re-trigger on-damage-dealt effects
    if (src && !o.tag?.startsWith('x:')) for (const h of src.onDealt) h(this, src, t, amt, dtype, o.tag ?? (o.attack ? 'attack' : ''));
    for (const h of t.onDamaged) h(this, t, src, amt, dtype);
    if (src && t.reflect > 0 && o.tag !== 'reflect' && src.alive) this.damage(t, src, amt * t.reflect, 'true', { tag: 'reflect', noVamp: true });
    if (t.hp <= 0) this.kill(t, src);
    return amt;
  }

  kill(t: Unit, src: Unit | null) {
    if (!t.alive) return;
    for (const h of t.beforeDeath) {
      if (h(this, t, src)) {
        if (t.hp <= 0) t.hp = 1;
        return;
      }
    }
    t.alive = false;
    t.hp = 0;
    t.deadAt = this.tick;
    t.action = null;
    t.shields = [];
    this.occ[t.row * COLS + t.col] = -1;
    this.emit({ type: 'death', t: this.tick, u: t.uid, src: src?.uid ?? -1 });
    if (src) for (const h of src.onKill) h(this, src, t);
  }

  revive(u: Unit, hpFrac: number) {
    if (u.alive) return;
    const c = this.cellFree(u.col, u.row) ? { col: u.col, row: u.row } : this.freeCellNear(u.col, u.row);
    if (!c) return;
    u.alive = true;
    u.col = c.col;
    u.row = c.row;
    u.x = hexX(c.col, c.row);
    u.z = hexZ(c.col, c.row);
    this.occ[c.row * COLS + c.col] = u.uid;
    u.hp = u.maxHp * hpFrac;
    u.statuses.clear();
    u.deadAt = -1;
    this.emit({ type: 'revive', t: this.tick, u: u.uid });
  }

  projectile(src: Unit, target: Unit | null, kind: string, speed: number, onHit: Projectile['onHit'], o: { tx?: number; tz?: number; y?: number; data?: Record<string, number>; minTime?: number } = {}) {
    const tx = target ? target.x : o.tx ?? src.x;
    const tz = target ? target.z : o.tz ?? src.z;
    const d = Math.hypot(tx - src.x, tz - src.z) / 1.05;
    const dur = Math.max(o.minTime ?? 0.12, d / Math.max(0.5, speed));
    const p: Projectile = { id: ++this.projId, src, target, tx, tz, end: this.tick + Math.max(1, sec(dur)), onHit };
    this.projs.push(p);
    this.emit({ type: 'proj', t: this.tick, id: p.id, u: src.uid, target: target?.uid ?? -1, kind, end: p.end, x: src.x, z: src.z, y: o.y ?? 1, tx, tz, data: o.data });
    return p;
  }

  /** true when a new legendary cinematic may start now (they are spaced LEG_GAP apart so they never pile up) */
  legendaryReady() {
    return this.tick >= (this.flags.legNext ?? 0);
  }
  legendary(u: Unit, aug: string, x: number, z: number, data: Record<string, number> = {}) {
    this.flags.legNext = Math.max(this.flags.legNext ?? 0, this.tick) + LEG_GAP;
    this.emit({ type: 'legendary', t: this.tick, u: u.uid, aug, x, z, data });
  }

  // ------------------------------------------------------------ step
  step() {
    if (this.winner !== null) return;
    this.tick++;
    const T = this.tick;
    // scheduled
    if (this.sched.length) {
      const due = this.sched.filter((s) => s.t <= T).sort((a, b) => a.t - b.t || a.seq - b.seq);
      if (due.length) {
        this.sched = this.sched.filter((s) => s.t > T);
        for (const s of due) s.fn();
      }
    }
    // projectiles
    if (this.projs.length) {
      const land = this.projs.filter((p) => p.end <= T);
      if (land.length) {
        this.projs = this.projs.filter((p) => p.end > T);
        for (const p of land) {
          const tgt = p.target && p.target.alive ? p.target : null;
          p.onHit(this, tgt, tgt ? tgt.x : p.tx, tgt ? tgt.z : p.tz);
        }
      }
    }
    for (const u of this.units) {
      if (!u.alive) continue;
      this.tickUnit(u);
    }
    // end check
    const a0 = this.units.some((u) => u.alive && u.team === 0);
    const a1 = this.units.some((u) => u.alive && u.team === 1);
    if (!a0 || !a1 || T >= MAX_TICKS) {
      this.winner = a0 && !a1 ? 0 : a1 && !a0 ? 1 : -1;
      this.emit({ type: 'end', t: T, winner: this.winner });
    }
  }

  private tickUnit(u: Unit) {
    const T = this.tick;
    // expire statuses / buffs / shields
    for (const [k, s] of u.statuses) {
      // damage over time pulses every 0.5s for value/2, including the pulse on the final tick
      if (s.next !== undefined && T >= s.next && s.next <= s.until) {
        s.next += 15;
        const src = this.byId.get(s.src) ?? null;
        this.damage(src, u, s.value * 0.5, k === 'bleed' ? 'true' : 'magic', { tag: k, noVamp: k !== 'bleed' });
        if (!u.alive) return;
      }
      if (s.until <= T) u.statuses.delete(k);
    }
    if (u.buffs.length) u.buffs = u.buffs.filter((b) => b.until > T);
    if (u.shields.length) u.shields = u.shields.filter((s) => s.until > T && s.amt > 0);
    for (const h of u.onTick) h(this, u);
    if (!u.alive) return;
    // special gauge
    if (u.specialUsed < u.specialMax) u.special = Math.min(100, u.special + DT * 6.5);
    // motion
    if (u.motion && T >= u.motion.end) u.motion = null;
    // taunt target override
    const taunt = u.statuses.get('taunt');
    if (taunt) {
      const src = this.byId.get(taunt.src);
      if (src && src.targetable) u.target = src.uid;
    }
    if (u.cc) return;
    // actions
    if (u.action) {
      const a = u.action;
      if (!a.fired && T >= a.impact) {
        a.fired = true;
        this.fireAction(u, a);
        if (!u.alive) return;
      }
      if (T >= a.end) u.action = null;
      else return;
    }
    if (u.motion) return; // mid-step
    const kit = KITS[u.hero];
    // special
    if (u.special >= 100 && u.specialUsed < u.specialMax && !u.has('silence') && this.enemies(u).length) {
      u.special = 0;
      u.specialUsed++;
      const tid = kit.specialTarget ? kit.specialTarget(this, u) : this.pickTarget(u)?.uid ?? -1;
      this.startAction(u, 'special', tid, u.def.specialTime, 0.6, true);
      for (const h of u.onSpecial) h(this, u);
      return;
    }
    // cast
    if (u.mana >= u.stat('mana') && !u.has('silence') && this.enemies(u).length) {
      u.mana = 0;
      const tid = kit.castTarget ? kit.castTarget(this, u) : this.pickTarget(u)?.uid ?? -1;
      this.startAction(u, 'cast', tid, u.def.castTime, 0.5, false);
      return;
    }
    // target
    const tgt = this.pickTarget(u);
    if (!tgt) return;
    const range = Math.round(u.stat('range'));
    if (this.dist(u, tgt) <= range) {
      this.face(u, tgt.x, tgt.z);
      if (T >= u.nextAttack) {
        const as = Math.min(5, Math.max(0.2, u.stat('as') * (u.has('chill') ? 0.75 : 1)));
        const period = 1 / as;
        u.nextAttack = T + sec(period);
        const dur = Math.min(period * 0.92, 0.85);
        const variant = kit.attackVariant ? kit.attackVariant(this, u) : 0;
        this.startAction(u, 'attack', tgt.uid, dur, 0.5, false, variant);
        for (const h of u.onAttack) h(this, u, tgt);
      }
    } else if (!u.has('root')) {
      this.stepToward(u, tgt, range);
    }
  }

  pickTarget(u: Unit): Unit | null {
    const cur = this.byId.get(u.target);
    const T = this.tick;
    if (cur && cur.targetable && cur.team !== u.team && (T < u.retargetAt || u.has('taunt'))) return cur;
    const n = this.nearestEnemy(u);
    // keep current target if it's in range and as close as the nearest
    if (cur && cur.targetable && cur.team !== u.team && n && this.dist(u, cur) <= Math.max(this.dist(u, n), Math.round(u.stat('range')))) {
      u.retargetAt = T + sec(1);
      return cur;
    }
    u.target = n?.uid ?? -1;
    u.retargetAt = T + sec(1);
    return n;
  }

  private startAction(u: Unit, slot: Slot, target: number, dur: number, impactFrac: number, locked: boolean, variant = 0) {
    const T = this.tick;
    const t = this.byId.get(target);
    if (t) this.face(u, t.x, t.z);
    const end = T + Math.max(2, sec(dur));
    const impact = T + Math.max(1, Math.round((end - T) * impactFrac));
    u.action = { slot, start: T, impact, end, target, fired: false, tx: t?.x ?? u.x, tz: t?.z ?? u.z, variant, locked };
    this.emit({ type: 'act', t: T, u: u.uid, slot, target, impact, end, variant });
    const kit = KITS[u.hero];
    if (slot === 'cast') kit.castStart?.(this, u, u.action);
    else if (slot === 'special') kit.specialStart?.(this, u, u.action);
  }

  private fireAction(u: Unit, a: Action) {
    const kit = KITS[u.hero];
    if (a.slot === 'attack') {
      const t = this.byId.get(a.target);
      if (!t || !t.alive) return;
      u.attacks++;
      u.mana = Math.min(u.stat('mana'), u.mana + 10);
      u.special = Math.min(100, u.special + 2.5);
      if (u.def.projSpeed > 0) {
        const pk = typeof kit.projectile === 'function' ? kit.projectile(this, u, a.variant) : kit.projectile ?? u.hero;
        this.projectile(u, t, pk, u.def.projSpeed, (b, tt) => {
          if (tt) this.basicHit(u, tt);
        });
      } else this.basicHit(u, t);
    } else if (a.slot === 'cast') {
      kit.cast(this, u, a);
      for (const h of u.onCast) h(this, u);
      u.special = Math.min(100, u.special + 6);
    } else {
      kit.special(this, u, a);
    }
  }

  /** a basic attack lands */
  basicHit(u: Unit, t: Unit) {
    if (!u.alive || !t.alive) return;
    const kit = KITS[u.hero];
    if (kit.attackHit) kit.attackHit(this, u, t);
    else this.damage(u, t, u.stat('ad'), 'phys', { attack: true });
    for (const h of u.onAttackHit) h(this, u, t, u.stat('ad'));
  }

  private stepToward(u: Unit, tgt: Unit, range: number) {
    // BFS from u over free cells to any cell within range of tgt
    const start = u.row * COLS + u.col;
    const prev = new Int32Array(COLS * ROWS).fill(-2);
    prev[start] = -1;
    const q = [start];
    let goal = -1;
    while (q.length) {
      const k = q.shift()!;
      const c = k % COLS, r = (k / COLS) | 0;
      if (k !== start && hexDist(c, r, tgt.col, tgt.row) <= range) { goal = k; break; }
      for (const n of neighbors(c, r)) {
        const nk = n.row * COLS + n.col;
        if (prev[nk] !== -2) continue;
        if (this.occ[nk] !== -1) continue;
        prev[nk] = k;
        q.push(nk);
      }
    }
    let next = -1;
    if (goal >= 0) {
      let k = goal;
      while (prev[k] !== start && prev[k] >= 0) k = prev[k];
      next = k;
    } else {
      // blocked: step to any free neighbour that gets closer
      let bd = hexDist(u.col, u.row, tgt.col, tgt.row);
      for (const n of neighbors(u.col, u.row)) {
        if (!this.cellFree(n.col, n.row)) continue;
        const d = hexDist(n.col, n.row, tgt.col, tgt.row);
        if (d < bd) { bd = d; next = n.row * COLS + n.col; }
      }
    }
    if (next < 0) return;
    const nc = next % COLS, nr = (next / COLS) | 0;
    this.face(u, hexX(nc, nr), hexZ(nc, nr));
    const spd = Math.max(0.5, u.stat('speed') * (u.has('slow') ? 0.6 : 1));
    this.placeAt(u, nc, nr, 'walk', 1 / spd);
  }

  /** run to the end (headless) */
  runToEnd(): Team | -1 {
    while (this.winner === null) this.step();
    return this.winner;
  }
}

export { cellsInRadius };
