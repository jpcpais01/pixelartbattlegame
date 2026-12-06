/**
 * Modal sheets: hero / unit info, class details, standings, generic panels.
 * One sheet at a time; slides up from the bottom over a dithered scrim.
 */
import { h, clear, kitHtml, ordinal } from './core';
import { icon } from './icons';
import { heroCanvas } from './art';
import { HEROES, starMult, type HeroId } from '../data/heroes';
import { CLASSES, BREAKS, tierFor, type ClassId } from '../data/classes';
import { AUGS, TIER_INFO } from '../data/augments';
import { ELEMENTS, ELEMENT_INFO } from '../data/elements';
import type { Game, UnitInst } from '../game/game';
import { sfx } from '../audio/sfx';

const costCol = ['#9aa7bd', '#4fd189', '#3fa2ff', '#c46bff', '#ffb02e'];

export interface SheetHost {
  game: Game | null;
  buy?(slot: number): void;
  sell?(u: UnitInst): void;
}

export class Sheets {
  root: HTMLElement;
  private cur: HTMLElement | null = null;
  private onClose: (() => void) | null = null;

  constructor(parent: HTMLElement, public host: SheetHost) {
    this.root = h('div', { class: 'sheets' });
    parent.appendChild(this.root);
  }

  isOpen() {
    return !!this.cur;
  }

  /** open a sheet; `cls` adds a variant (e.g. 'center' for dialogs) */
  open(content: HTMLElement | HTMLElement[], o: { cls?: string; title?: string; onClose?: () => void; noClose?: boolean } = {}) {
    this.close(true);
    const scrim = h('div', { class: 'scrim', onclick: () => { if (!o.noClose) { sfx.play('click', 0.6, 0.8); this.close(); } } });
    const body = h('div', { class: 'sheet-body' });
    const kids = Array.isArray(content) ? content : [content];
    body.append(...kids);
    const sheet = h('div', { class: 'sheet panel ' + (o.cls ?? '') },
      o.title || !o.noClose ? h('div', { class: 'sheet-head' },
        o.title ? h('b', { class: 'sheet-title' }, o.title) : h('span'),
        o.noClose ? null : h('button', { class: 'btn icon-btn close', 'aria-label': 'Close', onclick: () => { sfx.play('click', 0.6, 0.8); this.close(); } }, icon('close'))) : null,
      body);
    const wrap = h('div', { class: 'sheet-wrap ' + (o.cls ?? '') }, scrim, sheet);
    this.root.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('in'));
    this.cur = wrap;
    this.onClose = o.onClose ?? null;
    return sheet;
  }

  close(instant = false) {
    const c = this.cur;
    if (!c) return;
    this.cur = null;
    const cb = this.onClose;
    this.onClose = null;
    if (instant) c.remove();
    else {
      c.classList.remove('in');
      c.classList.add('out');
      setTimeout(() => c.remove(), 220);
    }
    cb?.();
  }

  // ------------------------------------------------------------------ hero / unit
  heroInfo(hero: HeroId, o: { unit?: UnitInst; shopSlot?: number } = {}) {
    const d = HEROES[hero];
    const u = o.unit;
    const star = u?.star ?? 1;
    const m = starMult(star);
    const st = d.stats;
    const g = this.host.game;
    const statRow = (pairs: [string, string][]) => h('div', { class: 'stats-grid' }, pairs.map(([l, v]) => h('div', { class: 'stat' }, h('span', { class: 'mini dim' }, l), h('b', { class: 'mono' }, v))));
    const kit = (label: string, k: { name: string; desc: string }, cls: string) =>
      h('div', { class: 'kit ' + cls },
        h('div', { class: 'kit-h' }, h('span', { class: 'kit-tag mini' }, label), h('b', null, k.name)),
        h('p', { class: 'kit-d', html: kitHtml(k.desc, star) }));
    const owned = g ? g.units(g.me).filter((x) => x.hero === hero) : [];
    const head = h('div', { class: 'hero-head', style: `--hc:${d.color};--tc:${costCol[d.cost - 1]}` },
      h('div', { class: 'hero-splash' }, heroCanvas(hero, 64, 78, { focusY: 0.36 })),
      h('div', { class: 'hero-meta' },
        h('b', { class: 't2 hero-name' }, d.name),
        h('span', { class: 'dim' }, d.title),
        h('div', { class: 'hero-tags' },
          d.classes.map((c) => h('button', { class: 'tag', style: `--cc:${CLASSES[c].color}`, onclick: () => { sfx.play('click'); this.classInfo(c); } }, icon(CLASSES[c].icon, { mini: true, color: CLASSES[c].color }), CLASSES[c].name)),
          (ELEMENTS[hero] ?? []).map((e) => h('span', { class: 'tag elem', title: ELEMENT_INFO[e].tip, style: `--cc:${ELEMENT_INFO[e].color}` }, ELEMENT_INFO[e].name))),
        h('div', { class: 'hero-row' },
          h('span', { class: 'stars' }, [1, 2, 3].map((s) => icon('star', { mini: true, color: s <= star ? (star === 3 ? '#8ff6ff' : '#ffd45a') : '#3b3170' }))),
          h('span', { class: 'costpill mono' }, icon('coin', { mini: true, color: '#ffc93a' }), String(d.cost)),
          h('span', { class: 'mini dim role' }, d.role.toUpperCase())),
        !u && owned.length ? h('span', { class: 'mini owned' }, `OWNED: ${owned.map((x) => '★'.repeat(x.star)).join('  ')}`) : null));
    const augs = u?.augments.length
      ? h('div', { class: 'augs' }, h('div', { class: 'sec-h mini' }, 'AUGMENTS'), u.augments.map((id) => {
        const a = AUGS[id];
        const t = TIER_INFO[a.tier];
        return h('div', { class: 'aug-line', style: `--ac:${t.color}` }, icon(a.icon, { color: t.color }), h('div', null, h('b', null, a.name), h('p', { class: 'dim' }, a.desc)));
      }))
      : null;
    const actions: HTMLElement[] = [];
    if (u && this.host.sell) {
      const val = g!.sellValue(u);
      actions.push(h('button', { class: 'btn wide sellb', onclick: () => { this.host.sell!(u); this.close(); } }, icon('sell'), h('b', null, 'Sell'), h('span', { class: 'mono' }, `+${val}`), icon('coin', { mini: true, color: '#ffc93a' })));
    }
    if (o.shopSlot !== undefined && this.host.buy) {
      const can = g ? g.me.gold >= d.cost : false;
      actions.push(h('button', { class: 'btn gold wide' + (can ? '' : ' off'), onclick: () => { this.host.buy!(o.shopSlot!); this.close(); } }, h('b', null, 'Recruit'), h('span', { class: 'mono' }, String(d.cost)), icon('coin', { mini: true, color: '#7a4316' })));
    }
    const body = [
      head,
      statRow([['HP', String(Math.round(st.hp * m))], ['AD', String(Math.round(st.ad * m))], ['ARMOR', String(st.armor)], ['MR', String(st.mr)]]),
      statRow([['ATK SPD', st.as.toFixed(2)], ['RANGE', String(st.range)], ['MANA', `${st.manaStart}/${st.mana}`], ['CRIT', `${Math.round(st.crit * 100)}%`]]),
      kit('PASSIVE', d.passive, 'k-pas'),
      kit('ATTACK', d.attack, 'k-atk'),
      kit('ABILITY', d.ability, 'k-abi'),
      kit('SPECIAL', d.special, 'k-spe'),
      augs,
      actions.length ? h('div', { class: 'sheet-actions' }, actions) : null,
    ].filter(Boolean) as HTMLElement[];
    this.open(body, { cls: 'hero' });
  }

  unitInfo(u: UnitInst) {
    this.heroInfo(u.hero, { unit: u });
  }

  // ------------------------------------------------------------------ class
  classInfo(c: ClassId) {
    const d = CLASSES[c];
    const g = this.host.game;
    const n = g ? g.classCountsOf(g.me)[c] : 0;
    const t = tierFor(n);
    const heroes = (Object.keys(HEROES) as HeroId[]).filter((hid) => HEROES[hid].classes.includes(c)).sort((a, b) => HEROES[a].cost - HEROES[b].cost);
    const onBoard = new Set(g ? g.me.board.filter(Boolean).map((u) => u!.hero) : []);
    const body = [
      h('div', { class: 'cls-head', style: `--cc:${d.color}` },
        h('span', { class: 'cls-badge' }, icon(d.icon, { color: d.color, scale: 2 })),
        h('div', null, h('b', { class: 't2' }, d.name), h('p', { class: 'dim' }, d.blurb)),
        h('b', { class: 'cls-count t2b' }, String(n))),
      h('div', { class: 'tiers' }, d.tiers.map((tt, i) => h('div', { class: 'tier' + (i === t ? ' cur' : n >= tt.n ? ' got' : '') , style: `--cc:${d.color}` },
        h('span', { class: 'tier-n mono' }, String(BREAKS[i])), h('p', null, tt.desc)))),
      h('div', { class: 'sec-h mini' }, 'HEROES · COUNTS EVERY UNIT ON THE FIELD'),
      h('div', { class: 'cls-heroes' }, heroes.map((hid) => h('button', { class: 'cls-hero' + (onBoard.has(hid) ? ' on' : ''), style: `--tc:${costCol[HEROES[hid].cost - 1]}`, onclick: () => { sfx.play('click'); this.heroInfo(hid); } },
        heroCanvas(hid, 30, 30, { gray: !onBoard.has(hid) }), h('span', { class: 'mini' }, HEROES[hid].name.toUpperCase())))),
    ];
    this.open(body, { cls: 'cls' });
  }

  // ------------------------------------------------------------------ standings
  standings() {
    const g = this.host.game;
    if (!g) return;
    const rows = g.standings().map((pl, i) => h('div', { class: 'st-row' + (pl.id === 0 ? ' me' : '') + (pl.alive ? '' : ' dead') },
      h('span', { class: 'st-rank mono' }, pl.alive ? String(i + 1) : ordinal(pl.place)),
      h('span', { class: 'sav big', style: `--pc:${pl.color}` }, h('b', null, pl.name.slice(0, 1).toUpperCase())),
      h('div', { class: 'st-mid' },
        h('div', { class: 'st-top' }, h('b', null, pl.id === 0 && pl.name !== 'You' ? `${pl.name} (you)` : pl.name), h('span', { class: 'mini dim' }, `LV ${pl.level}`)),
        h('div', { class: 'sbar wide' }, h('i', { style: `width:${Math.max(0, pl.hp)}%` })),
        // scouting: the board they fielded, priciest first, star pips under each face
        pl.alive ? h('div', { class: 'st-team' }, pl.board.filter((u): u is UnitInst => !!u)
          .sort((a, b) => HEROES[b.hero].cost - HEROES[a.hero].cost || b.star - a.star)
          .map((u) => h('span', { class: 'st-u', style: `--tc:${costCol[HEROES[u.hero].cost - 1]}` }, heroCanvas(u.hero, 14, 14), h('i', { class: 'st-s' + u.star })))) : null),
      h('div', { class: 'st-right' },
        h('b', { class: 'mono' }, pl.alive ? String(pl.hp) : '—'),
        pl.lastResult ? h('span', { class: 'mini ' + pl.lastResult }, pl.lastResult === 'win' ? 'WON' : pl.lastResult === 'loss' ? 'LOST' : 'DRAW') : null)));
    this.open([h('div', { class: 'st-list' }, rows)], { title: 'Standings', cls: 'stand-sheet' });
  }

  /** a simple confirm dialog */
  confirm(title: string, text: string, yes: string, onYes: () => void) {
    const body = [
      h('p', { class: 'confirm-t' }, text),
      h('div', { class: 'sheet-actions' },
        h('button', { class: 'btn wide', onclick: () => { sfx.play('click'); this.close(); } }, h('b', null, 'Cancel')),
        h('button', { class: 'btn danger wide', onclick: () => { sfx.play('click'); this.close(true); onYes(); } }, h('b', null, yes))),
    ];
    this.open(body, { title, cls: 'center' });
  }
}

export { clear };
