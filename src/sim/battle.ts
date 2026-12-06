/**
 * Deterministic battle simulation (30 ticks/s). The view steps it live and
 * reads unit state for rendering; kits and augments add behaviour through
 * hooks; SimEvents drive VFX, sounds and cutscenes.
 */
import { HEROES, type HeroDef, type HeroId, type Stats, starMult } from '../data/heroes';
import { Rng } from './rng';
import { hexX, hexZ, cellsInRadius, nearestCell, hd, reachOf, clampArena, DIR16, HEX_W, type P } from './hex';

/** zone fx that mark lingering enemy ground (see Battle.hazards); taunt domes are left out on purpose */
const HAZARDS = new Set(['healingRain', 'maelstrom', 'eventHorizon', 'grove', 'meteorImpact', 'eyeOfStorm', 'tidepool', 'plagueFlask', 'miasmaBloom', 'magmaCleave', 'duneCollapse']);
/** rotations tried when stepping out of a zone: straight out, then +-45 and +-90 degrees (cos, sin literals: no trig in the sim) */
const DODGE_ROT: [number, number][] = [[1, 0], [0.7071, 0.7071], [0.7071, -0.7071], [0, 1], [0, -1]];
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
  /** a freeze that has already been shattered */
  used?: boolean;
}

/** damage-over-time statuses (value = damage per second, pulses every 0.5s) */
/** body radius (world units) for heroes that are not the standard 0.38 */
const RAD: Partial<Record<HeroId, number>> = { oakheart: 0.48, brakka: 0.46, drakhar: 0.46, korrin: 0.42, seren: 0.42, glim: 0.42, gorrum: 0.42, tobin: 0.4, pip: 0.32, fenn: 0.32 };
export const DOT_KINDS = new Set(['burn', 'bleed', 'poison']);
/** minimum spacing between two elemental reactions on one unit */
const REACT_GAP = sec(1.5);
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
  /** free movement: velocity (world units/s), body radius, position at the start of the tick (view interpolation) */
  vx = 0;
  vz = 0;
  rad = 0.38;
  px = 0;
  pz = 0;
  /** physical shove (world units/s), decays fast: hit reactions and lunges, applied even mid-action */
  kx = 0;
  kz = 0;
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
    this.x = this.px = hexX(col, row);
    this.z = this.pz = hexZ(col, row);
    this.fz = team === 0 ? -1 : 1;
    this.rad = RAD[hero] ?? 0.38;
  }
  /** melee heroes walk into contact (no basic-attack projectile) */
  get melee() {
    return this.def.projSpeed <= 0;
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
  private projs: Projectile[] = [];
  private sched: Scheduled[] = [];
  private seq = 0;
  private projId = 0;
  /** flags for traits/augments (e.g. fate's grace used) */
  flags: Record<string, number> = {};
  /** tick overtime starts: 30 s, earlier for tiny early-round fights (a 1v1 tank duel would otherwise drag on) */
  ot: number;
  constructor(specs: UnitSpec[], seed: number, public opts: { traits?: [Record<string, number>, Record<string, number>] } = {}) {
    this.rng = new Rng(seed);
    this.ot = Math.min(OVERTIME, sec(16 + 2 * specs.length));
    for (const s of [...specs].sort((a, b) => a.uid - b.uid)) {
      const u = new Unit(s.uid, s.hero, s.star, s.team, s.col, s.row, s.augments);
      this.units.push(u);
      this.byId.set(u.uid, u);
    }
    // classes, kits, augments
    applyTraits(this);
    for (const u of this.units) KITS[u.hero]?.init?.(this, u);
    applyAugments(this);
    for (const u of this.units) u.hp = u.maxHp;
    for (const u of this.units) if (u.mem.giant) u.rad *= 1.3;
  }

  // ------------------------------------------------------------ helpers
  get time() {
    return this.tick * DT;
  }
  emit(e: SimEvent) {
    this.events.push(e);
  }
  /** lingering enemy ground zones (from zone fx with a radius and duration): units step out of them when they can */
  hazards: { x: number; z: number; r: number; team: Team; until: number }[] = [];
  fx(name: string, o: { u?: Unit | number; target?: Unit | number; x?: number; z?: number; data?: Record<string, number> } = {}) {
    const uid = typeof o.u === 'number' ? o.u : o.u?.uid ?? -1;
    if (HAZARDS.has(name) && o.x !== undefined && o.z !== undefined && o.data?.r && o.data?.dur) {
      const src = this.byId.get(uid);
      if (src) this.hazards.push({ x: o.x, z: o.z, r: reachOf(o.data.r), team: src.team, until: this.tick + sec(o.data.dur) });
    }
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
  /** distance in hex units (continuous: free movement) */
  dist(a: P, b: P) {
    return hd(a, b);
  }
  /** world distance between two points */
  wd(a: P, b: P) {
    return Math.sqrt((a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z));
  }
  /** units within hex radius r of a point (measured to the edge of their body) */
  private within(p: P, o: Unit, r: number) {
    return this.wd(p, o) - o.rad * 0.5 <= reachOf(r);
  }
  inRadius(team: Team | -1, p: P, r: number, enemiesOf?: Team): Unit[] {
    return this.units.filter((o) => o.alive && (team === -1 || o.team === team) && (enemiesOf === undefined || o.team !== enemiesOf) && this.within(p, o, r));
  }
  enemiesNear(u: Unit, p: P, r: number) {
    return this.units.filter((o) => o.targetable && o.team !== u.team && this.within(p, o, r));
  }
  alliesNear(u: Unit, p: P, r: number) {
    return this.units.filter((o) => o.alive && o.team === u.team && this.within(p, o, r));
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
  /** the enemy with the most other enemies within r around it (for area specials) */
  bestCluster(u: Unit, r: number, maxRange = 99): { x: number; z: number; n: number; uid: number } {
    let best = { x: u.x, z: u.z, n: 0, uid: -1 };
    for (const e of this.enemies(u)) {
      if (this.dist(u, e) > maxRange) continue;
      const n = this.enemiesNear(u, e, r).length;
      if (n > best.n) best = { x: e.x, z: e.z, n, uid: e.uid };
    }
    return best;
  }
  /** true when a body of radius `rad` at p overlaps no living unit (except `skip`) */
  spotFree(p: P, rad: number, skip?: Unit) {
    for (const o of this.units) {
      if (!o.alive || o === skip) continue;
      if (this.wd(p, o) < rad + o.rad - 0.04) return false;
    }
    return true;
  }
  /** nearest free spot to p for a body of radius rad (rings of 16 directions) */
  freeSpotNear(p: P, rad: number, skip?: Unit): P {
    const c = clampArena({ x: p.x, z: p.z });
    if (this.spotFree(c, rad, skip)) return c;
    for (let ring = 1; ring <= 8; ring++) {
      const d = ring * 0.3;
      for (const [dx, dz] of DIR16) {
        const q = clampArena({ x: p.x + dx * d, z: p.z + dz * d });
        if (this.spotFree(q, rad, skip)) return q;
      }
    }
    return c;
  }
  /** relocate a unit (dashes, leaps, blinks, pulls) to a free spot near (x, z) */
  moveTo(u: Unit, x: number, z: number, kind: Motion['kind'], dur: number, arc = 0) {
    const to = this.freeSpotNear({ x, z }, u.rad, u);
    const vis = this.visualPos(u);
    u.x = to.x;
    u.z = to.z;
    u.vx = u.vz = 0;
    const c = nearestCell(u.x, u.z);
    u.col = c.col;
    u.row = c.row;
    const end = this.tick + Math.max(1, sec(dur));
    u.motion = { fx: vis.x, fz: vis.z, tx: u.x, tz: u.z, start: this.tick, end, arc, kind };
    u.lastMoved = this.tick;
    this.emit({ type: 'motion', t: this.tick, u: u.uid, kind, end });
    return true;
  }
  /** where a unit currently appears (mid-dash units are between their endpoints) */
  visualPos(u: Unit): P {
    const m = u.motion;
    if (!m || this.tick >= m.end) return { x: u.x, z: u.z };
    const k = (this.tick - m.start) / Math.max(1, m.end - m.start);
    return { x: m.fx + (m.tx - m.fx) * k, z: m.fz + (m.tz - m.fz) * k };
  }
  /** shove u along (dx, dz) (normalised here) at `v` world units/s; decays over ~0.2 s, travels ~v * 0.12 */
  shove(u: Unit, dx: number, dz: number, v: number) {
    if (!u.alive || u.ccImmune > 0 || u.motion || u.has('knockup') || u.has('root') || u.mem.giant) return;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l < 1e-4) return;
    const k = v * (0.38 / Math.max(0.3, u.rad)) / l;
    u.kx += dx * k;
    u.kz += dz * k;
    const m = Math.sqrt(u.kx * u.kx + u.kz * u.kz);
    if (m > 4) { u.kx *= 4 / m; u.kz *= 4 / m; }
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
    this.elemental(u, kind, src);
    if (!u.alive) return;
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
    // overtime: healing fades out (to 25% by ~8 s in) while damage ramps up, so stalled duels end
    const ot = this.tick > this.ot ? Math.max(0.25, 1 - (this.tick - this.ot) / sec(10)) : 1;
    const a = amt * u.stat('healAmp') * (u.has('grievous') ? 0.5 : 1) * ot;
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
      if (this.tick > this.ot) amt *= 1 + (this.tick - this.ot) / sec(6);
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
    if (src && !o.tag?.startsWith('x:') && o.tag !== 'reflect') for (const h of src.onDealt) h(this, src, t, amt, dtype, o.tag ?? (o.attack ? 'attack' : ''));
    for (const h of t.onDamaged) h(this, t, src, amt, dtype);
    if (src && t.reflect > 0 && o.tag !== 'reflect' && !o.tag?.startsWith('x:') && src.alive) this.damage(t, src, amt * t.reflect, 'true', { tag: 'reflect', noVamp: true });
    if (t.hp <= 0) this.kill(t, src);
    else if (src && src !== t && !flat && !DOT_KINDS.has(o.tag ?? '')) {
      this.react(src, t, amt, !!o.attack, crit);
      // Shatter: another hero's blow breaks a freeze (once per freeze) for a burst of true damage
      const fr = t.statuses.get('freeze');
      if (fr && !fr.used && fr.src !== src.uid && src.team !== t.team && this.tick >= (t.mem.rxT ?? 0)) {
        fr.used = true;
        t.mem.rxT = this.tick + REACT_GAP;
        this.fx('shatter', { u: src, target: t, x: t.x, z: t.z });
        this.damage(src, t, t.maxHp * 0.06 + amt * 0.35, 'true', { tag: 'x:shatter', noVamp: true });
      }
    }
    return amt;
  }

  /**
   * Elemental reactions between two different heroes' statuses on one target:
   * Melt (fire meets ice): burst of magic damage, the older element is consumed.
   * Blight (fire meets poison): the poison bursts, splashing the target's allies.
   */
  private elemental(u: Unit, kind: string, srcId: number) {
    if (srcId < 0 || this.tick < (u.mem.rxT ?? 0)) return;
    const src = this.byId.get(srcId);
    if (!src || src.team === u.team) return;
    const other = (k: string) => { const s = u.statuses.get(k); return s && s.src !== srcId ? s : null; };
    if (kind === 'burn' && (other('chill') || other('freeze'))) {
      u.statuses.delete('chill');
      this.melt(src, u);
    } else if ((kind === 'chill' || kind === 'freeze') && other('burn')) {
      u.statuses.delete('burn');
      this.melt(src, u);
    } else if ((kind === 'burn' && other('poison')) || (kind === 'poison' && other('burn'))) {
      u.statuses.delete('poison');
      u.mem.rxT = this.tick + REACT_GAP;
      this.fx('blight', { u: src, target: u, x: u.x, z: u.z });
      const dmg = u.maxHp * 0.05 + 40 * src.star;
      for (const o of this.inRadius(u.team, u, 1.5)) if (o.targetable) this.damage(src, o, o === u ? dmg : dmg * 0.6, 'magic', { tag: 'x:blight', noVamp: true });
    }
  }
  private melt(src: Unit, u: Unit) {
    u.mem.rxT = this.tick + REACT_GAP;
    this.fx('melt', { u: src, target: u, x: u.x, z: u.z });
    this.damage(src, u, u.maxHp * 0.07 + 50 * src.star, 'magic', { tag: 'x:melt', noVamp: true });
  }

  /** physical hit reactions: melee blows and big spells knock the victim back a step */
  private react(src: Unit, t: Unit, amt: number, attack: boolean, crit: boolean) {
    const dx = t.x - src.x, dz = t.z - src.z;
    if (attack) {
      if (!src.melee && !crit) { this.shove(t, dx, dz, 0.35); return; }
      let v = src.melee ? 0.9 : 0.6;
      if (crit) v *= 2;
      if (src.rad >= 0.42 || src.mem.giant) v *= 1.5;
      this.shove(t, dx, dz, v);
    } else if (amt >= t.maxHp * 0.08) {
      this.shove(t, dx, dz, Math.min(2.6, 0.8 + (amt / t.maxHp) * 6));
    }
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
    this.emit({ type: 'death', t: this.tick, u: t.uid, src: src?.uid ?? -1 });
    if (src) for (const h of src.onKill) h(this, src, t);
  }

  revive(u: Unit, hpFrac: number) {
    if (u.alive) return;
    const c = this.freeSpotNear(u, u.rad, u);
    u.alive = true;
    u.x = u.px = c.x;
    u.z = u.pz = c.z;
    u.vx = u.vz = 0;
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
    if (this.hazards.length) this.hazards = this.hazards.filter((h) => h.until > T);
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
    for (const u of this.units) { u.px = u.x; u.pz = u.z; }
    for (const u of this.units) {
      if (!u.alive) continue;
      this.tickUnit(u);
    }
    // shoves (hit reactions, lunges) slide units a few pixels, even mid-swing
    for (const u of this.units) {
      if (!u.alive || (u.kx === 0 && u.kz === 0)) continue;
      if (u.motion || u.has('knockup')) { u.kx = u.kz = 0; continue; }
      u.x += u.kx * DT;
      u.z += u.kz * DT;
      clampArena(u);
      u.kx *= 0.72;
      u.kz *= 0.72;
      if (u.kx * u.kx + u.kz * u.kz < 0.01) u.kx = u.kz = 0;
    }
    this.separate();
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
    if (u.cc) { u.vx = u.vz = 0; return; }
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
    // specials are staggered (one per team every 0.8 s, one on the field every 0.4 s) so each big moment reads on its own
    if (u.special >= 100 && u.specialUsed < u.specialMax && !u.has('silence') && this.enemies(u).length
      && T >= (this.flags['spNext' + u.team] ?? 0) && T >= (this.flags.spNext ?? 0)) {
      this.flags['spNext' + u.team] = T + sec(0.8);
      this.flags.spNext = T + sec(0.4);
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
    if (!tgt) { this.brake(u); return; }
    const reach = this.attackReach(u, tgt);
    if (this.wd(u, tgt) <= reach) {
      // anyone who can keep hitting from outside an enemy ground zone steps out of it
      if (this.dodge(u, tgt, reach)) return;
      // hunters step back out of a melee brawl between shots
      if (this.kite(u)) return;
      this.brake(u);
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
      if (u.melee) {
        const slot = this.meleeSlot(u, tgt);
        if (this.gapClose(u, tgt, slot)) return;
        this.steer(u, (this.role(u) !== 'tank' ? this.flank(u, tgt) : null) ?? slot, tgt);
      } else this.steer(u, this.rangedGoal(u, tgt), tgt);
    } else this.brake(u);
  }

  /** forward direction of a team on the board (team 0 starts at the bottom, larger z) */
  private fwd(team: Team) {
    return team === 0 ? -1 : 1;
  }

  /**
   * ranged approach: walk to the edge of range, not into the target, and in the opening
   * seconds stay behind the frontline (the advance reads as a formation, tanks first)
   */
  private rangedGoal(u: Unit, t: Unit): P {
    const reach = this.attackReach(u, t);
    const dx = u.x - t.x, dz = u.z - t.z;
    const l = Math.sqrt(dx * dx + dz * dz) || 1;
    const stand = Math.max(0.6, reach - 0.3);
    let goal: P = { x: t.x + (dx / l) * stand, z: t.z + (dz / l) * stand };
    if (this.tick < sec(3.5)) {
      const f = this.fwd(u.team);
      let front = -1e9;
      for (const a of this.units) if (a.alive && a.team === u.team && a.melee) front = Math.max(front, a.z * f);
      if (front > -1e9) {
        const cap = front - 0.55;
        if (goal.z * f > cap) goal = { x: goal.x, z: cap * f };
      }
    }
    // don't walk into an enemy zone when a spot on its rim still reaches the target
    const hz = this.hazards.length ? this.hazardAt(u, goal) : null;
    if (hz) {
      const gx = goal.x - hz.x, gz = goal.z - hz.z, gl = Math.sqrt(gx * gx + gz * gz) || 1;
      const out = hz.r + u.rad * 0.3 + 0.25;
      const q = clampArena({ x: hz.x + (gx / gl) * out, z: hz.z + (gz / gl) * out });
      if (this.wd(q, t) <= reach - 0.05 && !this.hazardAt(u, q)) return q;
    }
    return clampArena({ x: goal.x, z: goal.z });
  }

  /**
   * divers and fighters chasing a target behind enemy bodies swing wide round the side
   * instead of grinding through the scrum (side is sticky; the open side is preferred)
   */
  private flank(u: Unit, t: Unit): P | null {
    const dx = t.x - u.x, dz = t.z - u.z;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l < 1.5) { u.mem.flank = 0; return null; }
    const wx = dx / l, wz = dz / l;
    let block = 0;
    for (const e of this.units) {
      if (!e.alive || e === t || e === u || e.team === u.team) continue;
      const rx = e.x - u.x, rz = e.z - u.z;
      const a = rx * wx + rz * wz;
      if (a < 0.2 || a > l - 0.3) continue;
      if (Math.abs(-rx * wz + rz * wx) < u.rad + e.rad + 0.25) block++;
    }
    if (!block) { u.mem.flank = 0; return null; }
    if (!u.mem.flank) {
      // count bodies on each side of the line
      let left = 0, right = 0;
      for (const e of this.units) {
        if (!e.alive || e === u || e === t) continue;
        const rx = e.x - u.x, rz = e.z - u.z;
        const a = rx * wx + rz * wz;
        if (a < 0 || a > l + 0.5) continue;
        if (-rx * wz + rz * wx > 0) left++; else right++;
      }
      u.mem.flank = left < right ? 1 : left > right ? -1 : (u.uid & 1 ? 1 : -1);
    }
    const side = u.mem.flank;
    const off = Math.min(1.9, 0.9 + block * 0.45);
    // waypoint beside the blockers, a little short of the target
    const along = Math.max(0.6, l * 0.55);
    const q = clampArena({ x: u.x + wx * along - wz * side * off, z: u.z + wz * along + wx * side * off });
    if (this.wd(u, q) < 0.35) return null;
    return q;
  }

  /** blademasters dash the last stretch onto a target that is a few steps away (cooldown) */
  private gapClose(u: Unit, t: Unit, slot: P): boolean {
    const T = this.tick;
    if (!u.def.classes.includes('blademaster') || T < sec(1) || T < (u.mem.dashCd ?? 0) || u.has('slow')) return false;
    const d = this.wd(u, slot);
    if (d < 1.6 || d > 3.6) return false;
    // only when the lane is clear (no dashing through bodies)
    const dx = slot.x - u.x, dz = slot.z - u.z;
    for (const o of this.units) {
      if (!o.alive || o === u || o === t) continue;
      const rx = o.x - u.x, rz = o.z - u.z;
      const a = (rx * dx + rz * dz) / d;
      if (a < 0 || a > d) continue;
      if (Math.abs((-rx * dz + rz * dx) / d) < u.rad + o.rad) return false;
    }
    u.mem.dashCd = T + sec(6);
    this.face(u, t.x, t.z);
    this.moveTo(u, slot.x, slot.z, 'dash', Math.max(0.18, d / 11));
    return true;
  }

  // ------------------------------------------------------------ free movement + AI
  /** world distance at which u can hit t with a basic attack */
  attackReach(u: Unit, t: Unit) {
    const r = Math.max(1, Math.round(u.stat('range')));
    return u.melee ? u.rad + t.rad + 0.22 + (r - 1) * HEX_W : r * HEX_W + t.rad * 0.5;
  }

  /** combat role from classes and range: tanks peel, divers dive the backline, ranged pick off the weak */
  role(u: Unit): 'tank' | 'diver' | 'fighter' | 'ranged' {
    if (!u.melee) return 'ranged';
    const c = u.def.classes;
    if (c.includes('ironclad')) return 'tank';
    if (c.includes('blademaster')) return 'diver';
    return 'fighter';
  }

  pickTarget(u: Unit): Unit | null {
    const cur = this.byId.get(u.target);
    const T = this.tick;
    const curOk = !!cur && cur.targetable && cur.team !== u.team;
    if (curOk && (T < u.retargetAt || u.has('taunt'))) return cur!;
    // already trading blows: stay on it (switching mid-fight reads as dithering)
    if (curOk && this.wd(u, cur!) <= this.attackReach(u, cur!) + 0.15) { u.retargetAt = T + sec(0.8); return cur!; }
    const role = this.role(u);
    let best: Unit | null = null, bs = 1e9;
    for (const e of this.units) {
      if (!e.targetable || e.team === u.team) continue;
      const d = this.wd(u, e);
      // frontliners hold their lane (sideways distance costs more), so the clash spreads across the field
      const dx = e.x - u.x, dz = e.z - u.z;
      const ld = role === 'tank' || role === 'fighter' ? Math.sqrt(dx * dx * 2.1 + dz * dz) : d;
      const hurt = 1 - e.hp / Math.max(1, e.maxHp);
      let sc = ld;
      const v = this.byId.get(e.target);
      const onBack = !!v && v.team === u.team && !v.melee && v.alive;
      // a target one or two hits from death is worth a short detour (finish it before the healer does)
      const ehp = e.hp + e.shield;
      if ((role === 'ranged' || role === 'diver') && ehp <= u.stat('ad') * 1.6 && d < this.attackReach(u, e) + 2.2) sc -= 1.6;
      if (role === 'diver') sc -= (e.melee ? 0 : 2.4) + hurt * 1.4;
      else if (role === 'ranged') {
        // pick off the wounded, help whoever is diving our backline, and focus what our frontline is on
        sc -= hurt * 1.3;
        if (onBack && d < 3.5) sc -= 1.2;
        let focus = 0;
        for (const a of this.units) if (a.alive && a.team === u.team && a.melee && a.target === e.uid) focus++;
        sc -= Math.min(2, focus) * 0.35;
      } else {
        if (onBack && d < 3.4) sc -= role === 'tank' ? 1.8 : 0.9; // peel for the backline
        // a target already ringed by three of our melee is full: look for open work nearby instead of queueing
        // behind them (big armies otherwise ball up around the first contact)
        if (e !== cur) {
          let ring = 0;
          for (const a of this.units) if (a !== u && a.alive && a.team === u.team && a.melee && a.target === e.uid) ring++;
          if (ring >= 3) sc += (ring - 2) * 0.9;
        }
      }
      if (e === cur) sc -= 1.2;
      sc += (e.uid % 97) * 1e-4;
      if (sc < bs) { bs = sc; best = e; }
    }
    u.target = best?.uid ?? -1;
    u.retargetAt = T + sec(0.8);
    return best;
  }

  /** the free spot around t that u should walk to: close, uncrowded, sticky */
  private meleeSlot(u: Unit, t: Unit): P {
    const ring = u.rad + t.rad + 0.1;
    let best: P = t, bs = 1e9, bi = -1;
    for (let i = 0; i < 16; i++) {
      const q = { x: t.x + DIR16[i][0] * ring, z: t.z + DIR16[i][1] * ring };
      const c = clampArena({ x: q.x, z: q.z });
      let sc = this.wd(u, q) + (Math.abs(c.x - q.x) + Math.abs(c.z - q.z)) * 8;
      // the camera looks down the z axis: a slot straight behind or in front of the target stacks the two
      // sprites on screen, so prefer the flanks (behind is worst: the attacker vanishes behind its target)
      const dz = DIR16[i][1];
      sc += dz < 0 ? -dz * 0.55 : dz * 0.3;
      for (const o of this.units) {
        if (!o.alive || o === u || o === t) continue;
        const ov = o.rad + u.rad + 0.06 - this.wd(o, q);
        if (ov > 0) sc += ov * 7;
      }
      if (this.hazards.length && this.hazardAt(u, c)) sc += 1.5;
      if (i === u.mem.slot) sc -= 0.35;
      if (sc < bs) { bs = sc; best = c; bi = i; }
    }
    u.mem.slot = bi;
    return best;
  }

  private speedOf(u: Unit) {
    return Math.max(0.5, u.stat('speed') * (u.has('slow') ? 0.6 : 1)) * HEX_W * 0.92;
  }

  /** walk toward goal with arrival, separation and side-stepping around bodies in the way */
  private steer(u: Unit, goal: P, tgt: Unit | null) {
    const spd = this.speedOf(u);
    const dx = goal.x - u.x, dz = goal.z - u.z;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l < 0.02) { this.brake(u); return; }
    const wx = dx / l, wz = dz / l;
    const arrive = Math.min(1, l / 0.35);
    let ax = wx, az = wz;
    const diver = this.role(u) === 'diver';
    for (const o of this.units) {
      if (!o.alive || o === u || o === tgt) continue;
      const rx = o.x - u.x, rz = o.z - u.z;
      const d = Math.sqrt(rx * rx + rz * rz) || 1e-4;
      // divers give enemy frontliners a wide berth (they flank round them)
      const min = u.rad + o.rad + 0.12 + (diver && o.team !== u.team ? 0.45 : 0);
      if (d > min + 1.4) continue;
      if (d < min) {
        const k = ((min - d) / min) * 1.6;
        ax -= (rx / d) * k;
        az -= (rz / d) * k;
      }
      const ahead = rx * wx + rz * wz;
      if (ahead > 0 && ahead < Math.min(1.5, l + 0.2)) {
        const lat = -rx * wz + rz * wx; // + = to the left of the heading
        if (Math.abs(lat) < min) {
          const side = Math.abs(lat) < 0.03 ? (u.uid & 1 ? 1 : -1) : lat > 0 ? -1 : 1;
          const k = (1 - ahead / 1.5) * (1 - Math.abs(lat) / min) * 1.4;
          ax += -wz * side * k;
          az += wx * side * k;
        }
      }
    }
    const al = Math.sqrt(ax * ax + az * az) || 1;
    const tvx = (ax / al) * spd * arrive, tvz = (az / al) * spd * arrive;
    // acceleration: ease into and out of a run instead of snapping
    u.vx += (tvx - u.vx) * 0.3;
    u.vz += (tvz - u.vz) * 0.3;
    this.integrate(u, spd);
  }

  private integrate(u: Unit, spd: number) {
    const ox = u.x, oz = u.z;
    u.x += u.vx * DT;
    u.z += u.vz * DT;
    clampArena(u);
    const mx = u.x - ox, mz = u.z - oz;
    const m2 = mx * mx + mz * mz;
    if (m2 > 1e-5) {
      u.lastMoved = this.tick;
      // face where we are going once really moving (turns are eased by velocity smoothing)
      if (m2 > (spd * DT * 0.3) * (spd * DT * 0.3)) this.face(u, u.x + u.vx, u.z + u.vz);
    }
  }

  /** come to a quick but not instant stop */
  private brake(u: Unit) {
    if (u.vx === 0 && u.vz === 0) return;
    u.vx *= 0.45;
    u.vz *= 0.45;
    if (u.vx * u.vx + u.vz * u.vz < 0.01) { u.vx = 0; u.vz = 0; return; }
    this.integrate(u, this.speedOf(u));
  }

  /** an enemy ground zone covering point p (for unit u), if any */
  private hazardAt(u: Unit, p: P) {
    for (const h of this.hazards) if (h.team !== u.team && this.wd(p, h) < h.r + u.rad * 0.3) return h;
    return null;
  }

  /**
   * standing in an enemy zone (burning ground, poison cloud, storm): step to the nearest spot just outside it
   * from which the current target is still in reach; otherwise hold and trade (cooldown keeps it from dithering)
   */
  private dodge(u: Unit, t: Unit, reach: number) {
    const T = this.tick;
    if (T < (u.mem.dodgeEnd ?? -1)) {
      this.steer(u, { x: u.mem.dgx, z: u.mem.dgz }, null);
      return true;
    }
    if (!this.hazards.length || u.has('root') || u.has('taunt') || T < (u.mem.dodgeCd ?? 0)) return false;
    const h = this.hazardAt(u, u);
    if (!h) return false;
    let dx = u.x - h.x, dz = u.z - h.z;
    const l = Math.sqrt(dx * dx + dz * dz);
    if (l < 1e-3) { dx = u.uid & 1 ? 1 : -1; dz = 0; } else { dx /= l; dz /= l; }
    const out = h.r + u.rad * 0.3 + 0.25;
    u.mem.dodgeCd = T + sec(1.5);
    for (const [c, sn] of DODGE_ROT) {
      const rx = dx * c - dz * sn, rz = dx * sn + dz * c;
      const q = clampArena({ x: h.x + rx * out, z: h.z + rz * out });
      if (Math.abs(q.x - h.x - rx * out) + Math.abs(q.z - h.z - rz * out) > 0.3) continue;
      if (this.hazardAt(u, q) || this.wd(q, t) > reach - 0.05) continue;
      const d = this.wd(u, q);
      if (d > 2.2) continue;
      u.mem.dgx = q.x; u.mem.dgz = q.z;
      u.mem.dodgeEnd = T + sec(Math.min(1, d / this.speedOf(u) + 0.1));
      this.steer(u, q, null);
      return true;
    }
    return false;
  }

  /** hunters back off from a melee attacker between shots (short bursts, with a cooldown) */
  private kite(u: Unit) {
    const T = this.tick;
    if (u.has('root') || u.melee) return false;
    const hunter = u.def.classes.includes('hunter');
    if (T < (u.mem.kiteEnd ?? -1)) {
      this.steer(u, { x: u.x + (u.mem.kx ?? 0), z: u.z + (u.mem.kz ?? 0) }, null);
      return true;
    }
    if (T < (u.mem.kiteCd ?? 0) || T > u.nextAttack - sec(0.35)) return false;
    let th: Unit | null = null, td = 1e9;
    for (const e of this.units) {
      if (!e.targetable || e.team === u.team || !e.melee || e.target !== u.uid) continue;
      const d = this.wd(u, e) - u.rad - e.rad;
      if (d < 0.7 && d < td) { td = d; th = e; }
    }
    if (!th) return false;
    let kx = u.x - th.x, kz = u.z - th.z + (u.team === 0 ? 0.4 : -0.4);
    const kl = Math.sqrt(kx * kx + kz * kz) || 1;
    kx = (kx / kl) * 1.2; kz = (kz / kl) * 1.2;
    const c = clampArena({ x: u.x + kx, z: u.z + kz });
    if (Math.abs(c.x - u.x - kx) + Math.abs(c.z - u.z - kz) > 0.5) return false; // cornered
    u.mem.kx = kx; u.mem.kz = kz;
    u.mem.kiteEnd = T + sec(0.45);
    // a wounded backliner backs off more eagerly
    const low = u.hp < u.maxHp * 0.35 ? 0.6 : 1;
    u.mem.kiteCd = T + sec((hunter ? 3 : 5.5) * low);
    this.steer(u, { x: u.x + kx, z: u.z + kz }, null);
    return true;
  }

  /** push overlapping bodies apart (busy or rooted units are heavier) */
  private separate() {
    const T = this.tick;
    const us = this.units.filter((o) => o.alive && !(o.motion && T < o.motion.end) && !o.has('knockup'));
    const heavy = (o: Unit) => (o.action || o.cc || o.has('root') ? 0.25 : 1);
    for (let it = 0; it < 2; it++) {
      for (let i = 0; i < us.length; i++) for (let j = i + 1; j < us.length; j++) {
        const a = us[i], b = us[j];
        let dx = b.x - a.x, dz = b.z - a.z;
        const min = a.rad + b.rad;
        const d2 = dx * dx + dz * dz;
        if (d2 >= min * min) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-4) { dx = a.uid < b.uid ? 0.01 : -0.01; dz = 0.003; d = Math.sqrt(dx * dx + dz * dz); }
        const ov = min - d, nx = dx / d, nz = dz / d;
        const wa = heavy(a), wb = heavy(b), w = wa + wb;
        a.x -= nx * ov * (wa / w); a.z -= nz * ov * (wa / w);
        b.x += nx * ov * (wb / w); b.z += nz * ov * (wb / w);
        clampArena(a); clampArena(b);
      }
    }
    for (const o of this.units) {
      if (!o.alive) continue;
      const c = nearestCell(o.x, o.z);
      o.col = c.col;
      o.row = c.row;
    }
  }

  private startAction(u: Unit, slot: Slot, target: number, dur: number, impactFrac: number, locked: boolean, variant = 0) {
    const T = this.tick;
    const t = this.byId.get(target);
    if (t) this.face(u, t.x, t.z);
    const end = T + Math.max(2, sec(dur));
    const impact = T + Math.max(1, Math.round((end - T) * impactFrac));
    u.action = { slot, start: T, impact, end, target, fired: false, tx: t?.x ?? u.x, tz: t?.z ?? u.z, variant, locked };
    u.vx = u.vz = 0;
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
      // melee lunge: the body commits into the swing
      if (u.melee) this.shove(u, t.x - u.x, t.z - u.z, 0.7);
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

  /** run to the end (headless) */
  runToEnd(): Team | -1 {
    while (this.winner === null) this.step();
    return this.winner;
  }
}

export { cellsInRadius };
