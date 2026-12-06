/** Registry of hand-drawn heroes (tools/pix/<id>.ts default-exports a HeroArt). */
import type { HeroArt } from './humanoid';
import garrick from './garrick';
import valka from './valka';
import vex from './vex';
import mirelle from './mirelle';
import korrin from './korrin';
import lirael from './lirael';
import seren from './seren';
import oakheart from './oakheart';
import sol from './sol';
import astra from './astra';

export const HEROES: Record<string, HeroArt> = { garrick, valka, vex, mirelle, korrin, lirael, seren, oakheart, sol, astra };
