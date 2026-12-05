// Every tools/bake/heroes/<id>.ts (except this file) default-exports a HeroArt.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { HeroArt } from '../kit';

const dir = path.dirname(fileURLToPath(import.meta.url));
export const HEROES: Record<string, HeroArt> = {};
for (const f of fs.readdirSync(dir).sort()) {
  if (!f.endsWith('.ts') || f === 'index.ts' || f.startsWith('_')) continue;
  const mod = await import(pathToFileURL(path.join(dir, f)).href);
  const art: HeroArt = mod.default;
  if (art?.id) HEROES[art.id] = art;
}
