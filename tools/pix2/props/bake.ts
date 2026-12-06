/**
 * Bakes the painted set pieces of the legendary cinematics into public/art/fx/legendaryC/.
 *   npx tsx tools/pix2/props/bake.ts [forge|lantern|brush|aurora|bell|moon ...]   (no args = all)
 * Previews go to /tmp/props/<name>.png.
 */
import { writeAtlas, preview, type Trimmed } from './pack';
import { bakeForge } from './forge';
import { bakeLanterns } from './lantern';
import { bakeBrush } from './brush';
import { bakeAurora } from './aurora';
import { bakeBell } from './bell';
import { bakeMoon } from './moon';

const SETS: Record<string, { bake: () => Trimmed[]; sc: number; cols: number }> = {
  forge: { bake: bakeForge, sc: 2, cols: 3 },
  lantern: { bake: bakeLanterns, sc: 4, cols: 4 },
  brush: { bake: bakeBrush, sc: 2, cols: 4 },
  aurora: { bake: bakeAurora, sc: 3, cols: 4 },
  bell: { bake: bakeBell, sc: 2, cols: 5 },
  moon: { bake: bakeMoon, sc: 2, cols: 4 },
};
const want = process.argv.slice(2);
for (const [name, s] of Object.entries(SETS)) {
  if (want.length && !want.includes(name)) continue;
  const f = s.bake();
  writeAtlas(name, f);
  preview(`/tmp/props/${name}.png`, f, s.sc, s.cols);
}
