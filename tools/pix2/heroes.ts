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
