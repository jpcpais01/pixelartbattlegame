/**
 * Skins for effects. Wraps every hero kit and legendary cinematic so that
 * whatever a skinned unit spawns (shapes, particles, lights, textured sprites,
 * flashes, tints, sky shifts) is recoloured by its skin's colour filter, and a
 * skinned legendary also gets its own title and ambient particles.
 *
 * Who wears what: units of team 0 (the player) wear the profile's equipped
 * skins; everyone else keeps the default look.
 */
import type { FxCtx, HeroFx, LegendaryFx, Cinematic, Director, ProjDraw } from './api';
import { withFilt, filtC, filtOut, hexc, type Filt, type C3 } from '../vfx';
import { HEROES, type HeroId } from '../../data/heroes';
import type { AugSkin } from '../../data/skins';
import { equippedSkin, equippedAugSkin, profile } from '../../meta/profile';
import { loadSkin } from '../../render/sprites';

const D2R = Math.PI / 180;

function hueOf(hex: string) {
  const [r, g, b] = hexc(hex);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 1e-4) return 0;
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return h * 60;
}

/** skin id worn by a hero on a team (null = default look) */
export function unitSkin(hero: string, team: number): string | null {
  if (team !== 0) return null;
  return equippedSkin(hero)?.id ?? null;
}

/** start loading every equipped skin (called at boot and after equipping) */
export function preloadEquipped() {
  for (const id of Object.values(profile.equip)) if (id) void loadSkin(id);
}

const heroFiltCache = new Map<string, Filt | null>();
function heroFilt(hero: string, skinId: string): Filt | null {
  if (heroFiltCache.has(skinId)) return heroFiltCache.get(skinId)!;
  const s = equippedSkin(hero);
  let f: Filt | null = null;
  if (s) {
    const base = hueOf(HEROES[hero as HeroId].color);
    const rot = s.fx.hue === null ? 0 : ((((s.fx.hue - base) % 360) + 540) % 360) - 180;
    f = { hue: rot * D2R, sat: s.fx.sat };
  }
  heroFiltCache.set(skinId, f);
  return f;
}

function filtOfUnit(c: FxCtx, uid: number): Filt | null {
  if (uid < 0) return null;
  const hero = c.hero(uid);
  if (!hero) return null;
  const id = unitSkin(hero, c.team(uid));
  return id ? heroFilt(hero, id) : null;
}

/** director whose colour moves follow the filter; optional renamed title */
function filtDir(d: Director, f: Filt, sk?: AugSkin): Director {
  return {
    ...d,
    flash: (col, a, dur) => d.flash(filtC(col, f), a, dur),
    tint: (col, i, h, o) => d.tint(filtC(col, f), i, h, o),
    sky: (top, bot, cloud, dark, i, h, o) => d.sky(filtC(top, f), filtC(bot, f), filtC(cloud, f), dark, i, h, o),
    title: (n, s, col, dur) => d.title(sk ? sk.title : n, s, sk ? sk.color : col, dur),
  };
}
const filtCtx = (c: FxCtx, f: Filt, sk?: AugSkin): FxCtx => ({ ...c, dir: filtDir(c.dir, f, sk) });

function under<T>(c: FxCtx, uid: number, fn: (c: FxCtx) => T): T {
  const f = filtOfUnit(c, uid);
  if (!f) return fn(c);
  return withFilt(f, () => fn(filtCtx(c, f)));
}

function wrapProj(p: ProjDraw): ProjDraw {
  return {
    ...p,
    fly: (c, s, dt, out) => filtOut(out, filtOfUnit(c, s.src), (o) => under(c, s.src, (cc) => p.fly(cc, s, dt, o))),
    land: p.land ? (c, s) => under(c, s.src, (cc) => p.land!(cc, s)) : undefined,
  };
}

export function wrapHero(h: HeroFx): HeroFx {
  const w: HeroFx = { ...h };
  if (h.act) w.act = (c, e) => under(c, e.u, (cc) => h.act!(cc, e));
  if (h.impact) w.impact = (c, e) => under(c, e.u, (cc) => h.impact!(cc, e));
  if (h.hit) w.hit = (c, e) => under(c, e.src, (cc) => h.hit!(cc, e));
  if (h.idle) w.idle = (c, uid, dt, out) => filtOut(out, filtOfUnit(c, uid), (o) => under(c, uid, (cc) => h.idle!(cc, uid, dt, o)));
  if (h.fx) w.fx = Object.fromEntries(Object.entries(h.fx).map(([k, f]) => [k, (c: FxCtx, e: Parameters<typeof f>[1]) => under(c, e.u, (cc) => f(cc, e))]));
  if (h.projectiles) w.projectiles = Object.fromEntries(Object.entries(h.projectiles).map(([k, p]) => [k, wrapProj(p)]));
  return w;
}

/** the default kit too (heroes without their own handler for an action) */
export function wrapCommon<T extends Record<string, unknown>>(common: T) {
  const m = common as unknown as Record<string, (...a: unknown[]) => unknown>;
  const by: Record<string, (a: unknown[]) => number> = {
    act: (a) => (a[1] as { u: number }).u,
    impact: (a) => (a[1] as { u: number }).u,
    specialFlourish: (a) => (a[1] as { u: number }).u,
    hit: (a) => (a[1] as { src: number }).src,
  };
  for (const [k, uidOf] of Object.entries(by)) {
    const f = m[k];
    if (typeof f !== 'function') continue;
    m[k] = (...a: unknown[]) => under(a[0] as FxCtx, uidOf(a), (cc) => f.call(common, cc, ...a.slice(1)));
  }
  const pj = (common as unknown as { projectiles?: Record<string, ProjDraw> }).projectiles;
  if (pj) for (const k of Object.keys(pj)) pj[k] = wrapProj(pj[k]);
}

// ------------------------------------------------------------------ legendary skins
function augSkinFor(c: FxCtx, uid: number, aug: string): AugSkin | null {
  if (c.team(uid) !== 0) return null;
  return equippedAugSkin(aug);
}
const augFilt = (s: AugSkin): Filt => ({ hue: s.rot * D2R, sat: s.sat, mono: s.mono });

/** ambient particles over the battlefield while a skinned cinematic plays */
function garnish(c: FxCtx, s: AugSkin, at: { x: number; z: number }, t: number, dt: number, mem: { acc: number }) {
  mem.acc += dt;
  const cols = s.garnish.colors.map(hexc) as C3[];
  while (mem.acc > 0.05) {
    mem.acc -= 0.05;
    if (t > 5.5) continue;
    const r = c.vfx.rand;
    const x = at.x + (r() - 0.5) * 9, z = at.z + (r() - 0.5) * 7;
    const rise = s.garnish.rise;
    c.vfx.burst({
      x, z, y: rise >= 0 ? 0.1 + r() * 0.6 : 2.2 + r() * 1.2, n: 1, speed: [0.05, 0.35], up: rise >= 0 ? [0.3 * rise, 1.2 * rise] : [-0.9, -0.3],
      life: [0.9, 1.6], size: s.garnish.kind === 'petal' ? [2, 3] : [1, 2], colors: cols, kind: s.garnish.kind === 'glow' ? 'glow' : s.garnish.kind === 'spark' ? 'spark' : s.garnish.kind,
      gravity: rise < 0 ? 0.25 : -0.05, drag: 0.6, swirl: 0.2, inten: 1.4,
    });
  }
}

export function wrapLegendary(id: string, L: LegendaryFx): LegendaryFx {
  const w: LegendaryFx = { ...L };
  w.start = (c, e) => {
    const sk = augSkinFor(c, e.u, id);
    if (!sk) return L.start(c, e);
    const f = augFilt(sk);
    const cin = withFilt(f, () => L.start(filtCtx(c, f, sk), e));
    const mem = { acc: 0 };
    const out: Cinematic = {
      dur: cin.dur,
      update: (c2, t, dt) => withFilt(f, () => {
        cin.update(filtCtx(c2, f, sk), t, dt);
        garnish(c2, sk, e, t, dt, mem);
      }),
      draw: cin.draw ? (c2, t, o) => filtOut(o, f, (oo) => cin.draw!(filtCtx(c2, f, sk), t, oo)) : undefined,
      end: cin.end ? (c2) => withFilt(f, () => cin.end!(filtCtx(c2, f, sk))) : undefined,
    };
    return out;
  };
  if (L.fx) w.fx = Object.fromEntries(Object.entries(L.fx).map(([k, fn]) => [k, (c: FxCtx, e: Parameters<typeof fn>[1]) => {
    const sk = e.u >= 0 ? augSkinFor(c, e.u, id) : null;
    if (!sk) return fn(c, e);
    const f = augFilt(sk);
    return withFilt(f, () => fn(filtCtx(c, f, sk), e));
  }]));
  return w;
}

/** drop cached filters after the player equips something */
export function skinsChanged() {
  heroFiltCache.clear();
  preloadEquipped();
}

// ------------------------------------------------------------------ legendary hero skin auras
/**
 * A legendary hero skin is a presence on the board, not just a palette: it
 * sheds a slow column of motes in its own colours around the body. Rising
 * embers suit warm skins, star glints cold or dark ones, sparks the rest.
 */
const auraAcc = new Map<number, number>();
const auraKind = new Map<string, 'ember' | 'star' | 'spark'>();
function kindOf(s: { id: string; color: string }) {
  let k = auraKind.get(s.id);
  if (!k) {
    const h = hueOf(s.color);
    k = h < 60 || h > 330 ? 'ember' : h > 180 && h < 300 ? 'star' : 'spark';
    auraKind.set(s.id, k);
  }
  return k;
}
export function skinAura(c: FxCtx, uid: number, dt: number) {
  const hero = c.hero(uid);
  if (!hero) return;
  const s = unitSkin(hero, c.team(uid)) ? equippedSkin(hero) : null;
  if (!s || s.rarity !== 'legendary') return;
  const p = c.pos(uid);
  if (!p) return;
  const r = c.vfx.rand;
  let a = (auraAcc.get(uid) ?? r() * 0.2) + dt;
  const kind = kindOf(s);
  const cols = [hexc(s.color), hexc(s.color), hexc(s.color2)] as C3[];
  while (a > 0.22) {
    a -= 0.22;
    const ang = r() * 6.2832, rad = 0.25 + r() * 0.3;
    c.vfx.burst({
      x: p.x + Math.cos(ang) * rad, z: p.z + Math.sin(ang) * rad * 0.6, y: 0.1 + r() * 1.1, n: 1,
      speed: [0.02, 0.12], up: kind === 'ember' ? [0.5, 0.9] : [0.15, 0.4], life: [0.8, 1.4],
      size: kind === 'star' ? [1, 2] : [1, 1.5], colors: cols, kind, gravity: -0.05, drag: 0.8, swirl: 0.15, inten: 0.9, additive: true,
    });
  }
  auraAcc.set(uid, a);
}

/** colour of a hero's special-name callout: the worn skin's colour, else the hero's */
export function calloutColor(hero: string, team: number): string {
  const id = unitSkin(hero, team);
  const s = id ? equippedSkin(hero) : null;
  return s ? s.color : HEROES[hero as HeroId]?.color ?? '#ffffff';
}
