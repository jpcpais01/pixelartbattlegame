/**
 * Requiem of Falling Stars: a faceted star-shard (crystal core + four long
 * spikes and four short ones), spinning. Anims: spin 8f loop.
 * Usage: npx tsx tools/bake/fx/legendaryB/star.ts [--preview]
 */
import { Builder, render, type Material } from '../../sdf';
import { hex } from '../../color';
import type { V3 } from '../../mat';
import { pack, preview, type Item, type Img } from './pack';

const mats: Record<string, Material> = {
  core: { ramp: [hex('#6a7cff'), hex('#9fb4ff'), hex('#d8e4ff'), hex('#ffffff'), hex('#ffffff')], emissive: 1, sheen: 0.9 },
  facet: { ramp: [hex('#2a1a6a'), hex('#4a36b8'), hex('#7a6aff'), hex('#b8c4ff'), hex('#f4f6ff')], emissive: 0.9, metal: 1, sheen: 1 },
  spike: { ramp: [hex('#3a2a9a'), hex('#6a7cff'), hex('#a8d0ff'), hex('#e8f4ff'), hex('#ffffff')], emissive: 1, metal: 0.6 },
};
const matNames = Object.keys(mats);
const matArr = matNames.map((m) => mats[m]);
const rig = { root: { parent: null, offset: [0, 0, 0] as V3 } };

const items: Item[] = [];
const prev: Img[] = [];
const N = 8;
for (let f = 0; f < N; f++) {
  const b = new Builder(rig, {}, (f / N) * 90, matNames, 1);
  // faceted core: two rotated boxes = a chunky octagonal gem
  b.box('root', [0, 0, 0], [0.2, 0.2, 0.2], 0.03, 'facet', { group: 'gem', rot: [45, 0, 45] });
  b.box('root', [0, 0, 0], [0.17, 0.17, 0.17], 0.03, 'facet', { group: 'gem', rot: [0, 45, 0] });
  b.sphere('root', [0, 0, 0.05], 0.17, 'core', { group: 'core' });
  // long spikes (up/down/left/right in the gem's plane), short diagonal ones
  const L: [V3, number][] = [[[0, 1, 0], 0.62], [[0, -1, 0], 0.62], [[1, 0, 0], 0.5], [[-1, 0, 0], 0.5]];
  for (const [d, len] of L) b.cone('root', [d[0] * 0.12, d[1] * 0.12, 0], [d[0] * len, d[1] * len, 0], 0.09, 0.008, 'spike', { group: 'spk', k: 0.02 });
  const s2 = Math.SQRT1_2;
  for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.cone('root', [dx * 0.1 * s2, dy * 0.1 * s2, 0.02], [dx * 0.3 * s2, dy * 0.3 * s2, 0.02], 0.06, 0.008, 'spike', { group: 'spk2', k: 0.02 });
  const W = 48, H = 48, ax = 24, ay = 24;
  const fr = render(b, matArr, { pitch: 35, ppu: 30, w: W, h: H, ax, ay });
  items.push({ anim: 'spin', frame: f, img: fr, ax, ay });
  prev.push(fr);
}
pack('star', items);
if (process.argv.includes('--preview')) preview('/tmp/legB/star-prev.png', prev, 6, 8);
