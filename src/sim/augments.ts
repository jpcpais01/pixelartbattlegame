import type { Battle } from './battle';
import { AUGS, KITS_LATE } from '../data/augments';
import { KITS } from './kits';

export function applyAugments(b: Battle) {
  KITS_LATE.k = KITS;
  for (const u of b.units) u.augments.forEach((id, i) => AUGS[id]?.apply(b, u, `#${i}`));
}
