/**
 * Bakes the legendary-A cinematic assets into public/art/fx/legendaryA/.
 * Usage: npx tsx tools/bake/fx/legendaryA/bake.ts [sword|dragon|eclipse|blades ...]  (no args = all)
 *        dragon:fly,roar  bakes a preview of only those actions (does not write the atlas)
 */
import { writeAtlas, preview } from './pack';
import { bakeSword } from './sword';
import { bakeDragon } from './dragon';
import { bakeEclipse } from './eclipse';
import { bakeBlades } from './blades';

const args = process.argv.slice(2);
const want = new Set(args.map((a) => a.split(':')[0]));
const all = want.size === 0;
const t0 = Date.now();
if (all || want.has('sword')) {
  const f = bakeSword();
  writeAtlas('verdict', f);
  preview('/tmp/legA/prev-sword.png', f, 2, 1);
}
if (all || want.has('dragon')) {
  const sel = args.find((a) => a.startsWith('dragon:'))?.split(':')[1]?.split(',');
  const f = bakeDragon(sel);
  if (!sel) writeAtlas('dragon', f, 1400);
  preview('/tmp/legA/prev-dragon.png', f, 2, 2);
}
if (all || want.has('eclipse')) {
  const f = bakeEclipse();
  writeAtlas('eclipse', f);
  preview('/tmp/legA/prev-eclipse.png', f, 3, 5);
}
if (all || want.has('blades')) {
  const f = bakeBlades();
  writeAtlas('blades', f);
  preview('/tmp/legA/prev-blades.png', f, 3, 8);
}
console.log('done', Date.now() - t0, 'ms');
