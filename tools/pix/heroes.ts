/** Registry of hand-drawn heroes (tools/pix/<id>.ts default-exports a HeroArt). */
import type { HeroArt } from './humanoid';
import garrick from './garrick';

export const HEROES: Record<string, HeroArt> = { garrick };
