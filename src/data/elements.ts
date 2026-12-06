/**
 * Elements a hero's kit applies (for the hero sheet). Reactions happen when two DIFFERENT heroes'
 * elements meet on one target (src/sim/battle.ts elemental()): Frost + Fire = Melt, a blow on a frozen
 * foe = Shatter, Fire + Venom = Blight. Keep in step with the kits' status() calls.
 */
import type { HeroId } from './heroes';

export type Element = 'fire' | 'frost' | 'venom';
export const ELEMENT_INFO: Record<Element, { name: string; color: string; tip: string }> = {
  fire: { name: 'Fire', color: '#ff9a4a', tip: 'Melts frost from another hero; sets off venom as a Blight burst.' },
  frost: { name: 'Frost', color: '#8fdcff', tip: 'Melts with another hero\'s fire; frozen foes Shatter when another hero strikes them.' },
  venom: { name: 'Venom', color: '#a6f05a', tip: 'Bursts into a Blight when another hero\'s fire touches it.' },
};
export const ELEMENTS: Partial<Record<HeroId, Element[]>> = {
  sol: ['fire'],
  drakhar: ['fire'],
  valka: ['frost'],
  tobin: ['frost'],
  zahra: ['frost'],
  glim: ['frost'],
  chronia: ['frost'],
  fenn: ['venom', 'frost'],
};
