/**
 * Collection: every hero and its looks (animated preview, equip), and the
 * legendary cutscene skins.
 */
import { h, clear } from './core';
import { icon } from './icons';
import { heroCanvas } from './art';
import { sfx } from '../audio/sfx';
import { HERO_IDS, HEROES, type HeroId } from '../data/heroes';
import { skinsOf, AUG_SKINS, AUG_NAMES, RARITY, HERO_SKINS, type HeroSkin, type AugSkin } from '../data/skins';
import { owns, equip, equippedSkin, equippedAugSkin, profile } from '../meta/profile';
import { skinsChanged } from '../view/fx/skinned';
import { cosArt, heroAnim, rarityTag, price, AUG_ICON, previewBattle, previewBtn, type Hub, type HubTabImpl } from './meta';
import { SKIN_PRICE } from './store';

let focus: HeroId | null = null;

function heroDetail(body: HTMLElement, hub: Hub, hero: HeroId) {
  const d = HEROES[hero];
  const looks: (HeroSkin | null)[] = [null, ...skinsOf(hero)];
  let sel: HeroSkin | null = equippedSkin(hero);
  const stage = h('div', { class: 'cl-stage' });
  const info = h('div', { class: 'cl-info' });
  let anim = heroAnim(sel?.id ?? hero, 150, 120, { scale: 2, dir: 1 });
  const draw = () => {
    clear(stage);
    anim = heroAnim(sel?.id ?? hero, 150, 120, { scale: 2, dir: 1 });
    stage.append(
      h('button', { class: 'btn icon-btn cl-rot l', onclick: () => { sfx.play('click', 0.5, 1.3); anim.turn(1); } }, '‹'),
      anim.el,
      h('button', { class: 'btn icon-btn cl-rot r', onclick: () => { sfx.play('click', 0.5, 1.3); anim.turn(-1); } }, '›'));
    stage.style.setProperty('--lc', sel ? sel.color : d.color);
    clear(info);
    const eq = equippedSkin(hero);
    const isEq = (sel?.id ?? null) === (eq?.id ?? null);
    const can = !sel || owns(sel.id);
    info.append(
      h('div', { class: 'cl-name' }, sel ? rarityTag(sel.rarity) : h('span', { class: 'mt-rt r-rare' }, 'DEFAULT'), h('b', null, sel ? sel.name : `${d.name} ${d.title}`)),
      h('div', { class: 'dim cl-line' }, sel ? sel.line : d.role),
      ...(sel ? [previewBtn(sel)] : []),
      can
        ? h('button', { class: 'btn ' + (isEq ? 'off' : 'gold') + ' big wide', onclick: () => {
          if (isEq) return;
          equip(hero, sel?.id ?? null, 'hero'); skinsChanged(); sfx.play('augment'); draw(); drawLooks();
        } }, h('b', null, isEq ? 'Equipped' : 'Equip'))
        : h('div', { class: 'cl-get' },
          h('button', { class: 'btn summon wide', onclick: () => { sfx.play('click'); hub.go('summon'); } }, icon('star', { color: '#1e0a3a' }), h('b', null, 'Summon')),
          h('button', { class: 'btn wide', onclick: () => { sfx.play('click'); hub.go('store'); } }, price('dust', SKIN_PRICE.dust[sel!.rarity as 'epic' | 'legendary']))));
  };
  const lookRow = h('div', { class: 'cl-looks' });
  const drawLooks = () => {
    clear(lookRow);
    const eq = equippedSkin(hero);
    for (const s of looks) {
      const own = !s || owns(s.id);
      const r = s ? s.rarity : 'rare';
      lookRow.appendChild(h('button', { class: `mt-card r-${r} cl-look` + ((sel?.id ?? null) === (s?.id ?? null) ? ' sel' : '') + (own ? '' : ' locked'), onclick: () => { sfx.play('click', 0.7, 1.2); sel = s; draw(); drawLooks(); } },
        h('div', { class: 'art' }, cosArt(s ?? { kind: 'default', hero }, 78, 66)),
        (eq?.id ?? null) === (s?.id ?? null) ? h('div', { class: 'own mini' }, 'ON') : null,
        own ? null : h('div', { class: 'cl-lock' }, icon('lock')),
        h('div', { class: 'nm mini' }, s ? s.name.toUpperCase() : 'DEFAULT')));
    }
  };
  drawLooks();
  draw();
  body.append(
    h('div', { class: 'cl-top' }, h('button', { class: 'btn', onclick: () => { sfx.play('click', 0.7, 0.85); focus = null; hub.go('collection'); } }, icon('back'), h('span', null, 'All heroes'))),
    stage, info, h('div', { class: 'mt-sec mini' }, h('b', null, 'LOOKS')), lookRow);
}

function augRow(s: AugSkin) {
  const own = owns(s.id);
  const on = equippedAugSkin(s.aug)?.id === s.id;
  const el = h('div', { class: `mt-card r-legendary cl-aug` + (own ? '' : ' locked') },
    h('button', { class: 'art cl-aug-play', onclick: () => { sfx.play('click'); previewBattle(s); } }, cosArt(s, 64, 56), h('i', { class: 'cl-play' }, icon('play'))),
    h('div', { class: 'cl-aug-t' },
      h('b', null, s.name), h('div', { class: 'mini dim' }, AUG_NAMES[s.aug].toUpperCase()),
      h('div', { class: 'dim cl-line' }, s.line)),
    own
      ? h('button', { class: 'btn ' + (on ? '' : 'gold'), style: 'min-width:calc(var(--px)*54)', onclick: () => {
        equip(s.aug, on ? null : s.id, 'aug'); sfx.play(on ? 'click' : 'augment'); el.replaceWith(augRow(s));
      } }, h('b', null, on ? 'Unequip' : 'Equip'))
      : h('div', { class: 'cl-lock2' }, icon('lock'), h('span', { class: 'mini dim' }, 'SUMMON')));
  void AUG_ICON;
  return el;
}

export const collectionTab: HubTabImpl = {
  title: 'Collection', ic: 'crown',
  render(body, hub) {
    installCollStyle();
    if (focus) { heroDetail(body, hub, focus); return; }
    const total = HERO_SKINS.length + AUG_SKINS.length;
    const have = profile.owned.length;
    body.append(h('div', { class: 'cl-prog' }, h('span', { class: 'mini dim' }, 'COLLECTED'), h('div', { class: 'cl-bar' }, h('i', { style: `width:${Math.round((have / total) * 100)}%` })), h('b', null, `${have}/${total}`)));
    body.append(h('div', { class: 'mt-sec mini' }, h('b', null, 'HEROES'), h('span', null, 'TAP TO PREVIEW AND EQUIP')));
    body.append(h('div', { class: 'cl-grid' }, HERO_IDS.map((id) => {
      const sk = skinsOf(id);
      const eq = equippedSkin(id);
      return h('button', { class: 'cl-hero', style: `--hc:${eq ? eq.color : HEROES[id].color}`, onclick: () => { sfx.play('click'); focus = id; hub.go('collection'); } },
        eq ? cosArt(eq, 50, 50) : heroCanvas(id, 50, 50, { full: true }),
        h('div', { class: 'cl-dots' }, sk.map((s) => h('i', { class: owns(s.id) ? 'on r-' + s.rarity : '', style: owns(s.id) ? `background:${RARITY[s.rarity].color}` : '' }))),
        h('span', { class: 'mini' }, HEROES[id].name.toUpperCase()));
    })));
    body.append(h('div', { class: 'mt-sec mini' }, h('b', null, 'LEGENDARY CUTSCENES'), h('span', null, 'PLAY WHEN YOUR HERO CASTS THEM')));
    body.append(h('div', { class: 'cl-augs' }, AUG_SKINS.map(augRow)));
  },
};

let styled = false;
function installCollStyle() {
  if (styled) return;
  styled = true;
  const P = (n: number) => `calc(var(--px) * ${n})`;
  const el = document.createElement('style');
  el.textContent = `
.cl-prog{display:flex;align-items:center;gap:${P(4)};margin-top:${P(4)}}
.cl-bar{flex:1;height:${P(6)};background:#0d0a18;box-shadow:inset 0 0 0 ${P(1)} #3b3170}
.cl-bar i{display:block;height:100%;background:linear-gradient(90deg,#8a5ad8,#ffd45a);box-shadow:inset 0 0 0 ${P(1)} var(--ink)}
.cl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(${P(54)},1fr));gap:${P(3)}}
.cl-hero{pointer-events:auto;display:flex;flex-direction:column;align-items:center;gap:${P(1)};padding:${P(2)} 0 ${P(3)};background:rgba(14,11,28,.85);box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 0 0 ${P(2)} #2e2659;position:relative}
.cl-hero:active{transform:scale(.96)}
.cl-hero canvas{display:block}
.cl-dots{display:flex;gap:${P(2)};height:${P(4)}}
.cl-dots i{width:${P(4)};height:${P(4)};background:#1e1838;box-shadow:inset 0 0 0 ${P(1)} #3b3170}
.cl-dots i.on{box-shadow:inset 0 0 0 ${P(1)} var(--ink)}
.cl-top{display:flex;margin:${P(2)} 0 ${P(2)}}
.cl-stage{position:relative;display:flex;justify-content:center;align-items:flex-end;height:${P(124)};background:radial-gradient(ellipse 50% 18% at 50% 92%,color-mix(in srgb,var(--lc) 45%,transparent),transparent 70%),radial-gradient(ellipse 60% 60% at 50% 60%,color-mix(in srgb,var(--lc) 22%,transparent),transparent 70%)}
.cl-rot{position:absolute;top:50%;transform:translateY(-50%);font-weight:700;font-size:${P(20)}}
.cl-rot.l{left:0}.cl-rot.r{right:0}
.cl-info{display:flex;flex-direction:column;align-items:center;gap:${P(3)};text-align:center;margin-top:${P(2)}}
.cl-name{display:flex;align-items:center;gap:${P(3)}}
.cl-name b{font-weight:700;font-size:${P(20)};line-height:${P(20)}}
.cl-line{max-width:${P(260)}}
.cl-get{display:flex;gap:${P(3)};width:100%}
.cl-looks{display:grid;grid-template-columns:repeat(3,1fr);gap:${P(3)}}
.cl-look.sel{outline:${P(1)} solid #fff0b0;outline-offset:${P(1)}}
.cl-look.locked .art canvas{filter:grayscale(.75) brightness(.55)}
.cl-lock{position:absolute;z-index:2;top:${P(26)};left:50%;transform:translateX(-50%)}
.cl-augs{display:flex;flex-direction:column;gap:${P(3)}}
.cl-aug{flex-direction:row;align-items:center;gap:${P(4)}}
.cl-aug .art{margin:${P(-3)} 0 ${P(-3)} ${P(-3)}}
.cl-aug-play{position:relative;border:0;padding:0;background:none;cursor:pointer;pointer-events:auto}
.cl-play{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:${P(18)};height:${P(18)};background:rgba(7,6,13,.7);box-shadow:inset 0 0 0 ${P(1)} #ffe08a;animation:clplay 1.6s ease-in-out infinite}
@keyframes clplay{50%{transform:translate(-50%,-50%) scale(1.12)}}
.cl-aug.locked .art canvas{filter:grayscale(.75) brightness(.55)}
.cl-aug-t{flex:1;min-width:0;display:flex;flex-direction:column;gap:${P(1)}}
.cl-aug-t .cl-line{white-space:nowrap;overflow:hidden}
.cl-lock2{display:flex;flex-direction:column;align-items:center;gap:${P(1)};min-width:${P(54)}}
`;
  document.head.appendChild(el);
}
