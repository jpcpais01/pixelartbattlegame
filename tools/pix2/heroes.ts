/** Registry of frame-by-frame heroes (tools/pix2/<id>.ts default-exports a Hero2). */
import type { Hero2 } from './hero';
import halvard from './halvard';
import elowen from './elowen';
import hilde from './hilde';
import sayo from './sayo';
import rook from './rook';
import vesper from './vesper';
import grimmet from './grimmet';
import sable from './sable';
import tomo from './tomo';
import lumi from './lumi';

export const HEROES2: Record<string, Hero2> = { halvard, elowen, hilde, sayo, rook, vesper, grimmet, sable, tomo, lumi };

/** `hero` or `hero@skin`: the hero with that skin applied (skins mutate module state, one per process) */
export function heroArg(arg: string): { H: Hero2; id: string; skin: string; key: string } {
  const [id, skin = ''] = arg.split('@');
  const H = HEROES2[id];
  if (!H) throw new Error('unknown hero ' + id);
  if (skin) {
    if (!H.skins?.includes(skin) || !H.skin) throw new Error('unknown skin ' + arg);
    H.skin(skin);
  }
  return { H, id, skin, key: skin ? `${id}@${skin}` : id };
}
