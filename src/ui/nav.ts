/**
 * The bottom navigation bar shared by the home screen and the meta hub:
 * Store · Summon · [Battle] · Heroes · Codex. Battle is the raised medallion
 * in the middle (the home screen). Whoever owns the screen decides what a tab
 * does; the home screen registers hooks for tabs that leave the hub.
 */
import { h, p } from './core';
import { icon } from './icons';
import { frameCss, INK, type FrameSpec } from './art';
import { sfx } from '../audio/sfx';
import { profile, dailyReady } from '../meta/profile';

export type NavId = 'store' | 'summon' | 'battle' | 'collection' | 'codex';

const TABS: { id: NavId; label: string; ic: string; color?: string }[] = [
  { id: 'store', label: 'STORE', ic: 'coin' },
  { id: 'summon', label: 'SUMMON', ic: 'star', color: '#c9a8ff' },
  { id: 'battle', label: 'BATTLE', ic: 'swords' },
  { id: 'collection', label: 'HEROES', ic: 'crown' },
  { id: 'codex', label: 'CODEX', ic: 'book' },
];

/** set by the home screen: what Battle and Codex do while the hub is open */
export const navHooks: { battle?: () => void; codex?: () => void } = {};

/** red pips: store gift waiting, or enough shards for a summon */
export function navBadge(id: NavId): string | null {
  if (id === 'store' && (dailyReady() || !profile.welcome)) return '!';
  if (id === 'summon') {
    const n = Math.floor(profile.shards / 160) + profile.tickets;
    if (n > 0) return n > 9 ? '9+' : String(n);
  }
  return null;
}

export function navBar(active: NavId, go: (id: NavId) => void) {
  installNavStyle();
  const el = h('nav', { class: 'nv' },
    TABS.map((t) => {
      const on = t.id === active;
      const badge = navBadge(t.id);
      const mid = t.id === 'battle';
      return h('button', { class: 'nv-tab' + (on ? ' on' : '') + (mid ? ' mid' : ''), 'data-t': t.id, 'aria-label': t.label, onclick: () => { if (on && !mid) return; sfx.unlock(); sfx.play('click', 1, mid ? 0.85 : 1); go(t.id); } },
        mid ? h('span', { class: 'nv-medal' }, icon(t.ic, { scale: 2, color: on ? '#ffe9a8' : '#c9c0e8' })) : h('span', { class: 'nv-ic' }, icon(t.ic, { color: on ? undefined : t.color ?? undefined })),
        h('span', { class: 'nv-l mini' }, t.label),
        badge ? h('i', { class: 'nv-pip mini' }, badge) : null);
    }));
  return el;
}

let installed = false;
function installNavStyle() {
  if (installed) return;
  installed = true;
  const P = p;
  const bar: FrameSpec = { rings: [{ c: INK }, { c: '#8a6a2a', top: '#ffd77a', bot: '#4a3216' }, { c: '#1a1430' }], fill: '#120e24', chamfer: 0 };
  const medal: FrameSpec = { rings: [{ c: INK }, { c: '#4a3f86', top: '#8d7ed8', bot: '#231c4a' }, { c: '#151127' }], fill: '#2a2252', chamfer: 5 };
  const medalOn: FrameSpec = { rings: [{ c: INK }, { c: '#c47a1c', top: '#fff3c0', bot: '#7a3e0e' }, { c: '#ffcf4f', top: '#ffe68f', bot: '#d8862a' }, { c: '#7a3e0e' }], fill: '#b8641a', chamfer: 5 };
  const el = document.createElement('style');
  el.textContent = `
.nv{${frameCss('nv-bar', bar)}border-bottom-width:0;position:relative;z-index:3;width:100%;max-width:${P(440)};display:flex;align-items:flex-end;padding:0 ${P(2)} calc(var(--sab) + ${P(1)});pointer-events:auto}
.nv-tab{flex:1;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:${P(2)};height:${P(30)};padding-bottom:${P(3)};color:var(--tx3);pointer-events:auto}
.nv-tab::after{content:'';position:absolute;inset:min(0px,calc(50% - 22px))}
.nv-tab:not(.mid).on{color:var(--gold2);background:linear-gradient(180deg,rgba(255,212,90,0) 0,rgba(255,212,90,.16) 100%)}
.nv-tab:not(.mid).on::before{content:'';position:absolute;left:${P(6)};right:${P(6)};bottom:0;height:${P(2)};background:var(--gold);box-shadow:0 ${P(-1)} 0 #fff0b0 inset}
.nv-tab:not(.mid).on .nv-ic{transform:translateY(${P(-2)}) scale(1);animation:nv-hop .35s steps(4)}
.nv-ic{display:block;height:${P(13)}}
.nv-tab:not(.on) .nv-ic{filter:saturate(.55) brightness(.8)}
.nv-l{letter-spacing:${P(0.5)}}
.nv-tab.mid{flex:1.25}
.nv-medal{${frameCss('nv-medal', medal)}position:absolute;left:50%;bottom:${P(10)};width:${P(40)};height:${P(40)};margin-left:${P(-20)};transition:transform .15s}
.nv-medal>.ic{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}
.nv-tab.mid.on .nv-medal{${frameCss('nv-medalOn', medalOn)}animation:nv-glow 2.4s steps(12) infinite}
.nv-tab.mid.on{color:var(--gold)}
.nv-tab.mid:active .nv-medal{transform:translateY(${P(1)})}
.nv-pip{position:absolute;top:${P(2)};left:calc(50% + ${P(5)});min-width:${P(9)};height:${P(9)};padding:${P(1)} ${P(1)} 0;background:#ff4f6a;color:#fff;box-shadow:inset 0 0 0 ${P(1)} var(--ink),inset 0 ${P(-2)} 0 #b8203a;text-align:center;animation:nv-pip 1.6s steps(2) infinite}
.nv-tab.mid .nv-pip{top:auto;bottom:${P(42)}}
@keyframes nv-hop{0%{transform:translateY(0)}50%{transform:translateY(${P(-4)})}100%{transform:translateY(${P(-2)})}}
@keyframes nv-glow{0%,100%{filter:drop-shadow(0 0 ${P(2)} rgba(255,200,66,.45))}50%{filter:drop-shadow(0 0 ${P(6)} rgba(255,200,66,.85))}}
@keyframes nv-pip{0%,100%{transform:none}50%{transform:translateY(${P(-1)})}}
`;
  document.head.appendChild(el);
}
