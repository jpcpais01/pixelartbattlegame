/**
 * Effect registry. Every file in ./heroes/<heroId>.ts default-exports a HeroFx,
 * every file in ./legendary/<augmentId>.ts default-exports a LegendaryFx.
 * Files are picked up automatically, so effect authors only add files.
 */
import type { HeroFx, LegendaryFx } from './api';

const idOf = (path: string) => path.split('/').pop()!.replace(/\.ts$/, '');

function collect<T>(mods: Record<string, unknown>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [path, m] of Object.entries(mods)) {
    const id = idOf(path);
    if (id.startsWith('_')) continue;
    const def = (m as { default?: T }).default;
    if (def) out[id] = def;
  }
  return out;
}

export const HERO_FX: Record<string, HeroFx> = collect<HeroFx>(import.meta.glob('./heroes/*.ts', { eager: true }));
export const LEGENDARY_FX: Record<string, LegendaryFx> = collect<LegendaryFx>(import.meta.glob('./legendary/*.ts', { eager: true }));
