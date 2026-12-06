/**
 * Hero sprite sheets. Boot loads only the metadata and each hero's small UI
 * atlas (portrait, splash, card frame). The big battle atlases (colour +
 * normal/emissive, several MB of texture each) are uploaded to the GPU on
 * demand for the heroes actually on screen, and the least recently used ones
 * are released when more than MAX_TEX heroes are resident, so memory stays
 * bounded on phones no matter how many heroes the roster has.
 */
import { type GL, type Tex, texFromImage, loadImage } from './gl';
import type { FrameRect, SpriteMeta } from './spriteTypes';
import { SPRITES } from '../gen/sprites';

export interface SpriteSheet {
  meta: SpriteMeta;
  /** battle atlas textures: null until uploaded (see ensureTex) */
  color: Tex | null;
  nrm: Tex | null;
  /** UI atlas (portrait, card, splash) */
  img: HTMLImageElement;
}

const sheets = new Map<string, SpriteSheet>();
const pending = new Map<string, Promise<void>>();
const used = new Map<string, number>();
const failedAt = new Map<string, number>();
let GLC: GL | null = null;
const now = () => performance.now();
/** hero atlases kept on the GPU at once (a 10v10 board can show up to 15 distinct heroes) */
const MAX_TEX = 12;
/** a hero drawn within this many ms is never evicted (a 10v10 can show 15 at once) */
const KEEP_MS = 4000;

export async function loadSheets(gl: GL, ids: string[], onProgress?: (f: number) => void): Promise<void> {
  GLC = gl;
  let done = 0;
  await Promise.all(
    ids.map(async (id) => {
      const meta = SPRITES[id];
      if (!meta) throw new Error('no sprite meta for ' + id);
      const img = await loadImage(`/art/heroes/${id}_ui.webp`);
      sheets.set(id, { meta, color: null, nrm: null, img });
      onProgress?.(++done / ids.length);
    }),
  );
}

/**
 * Hero skins (`<hero>@<skin>`, see src/data/skins.ts) load on demand: a lean
 * json of frame rects (the skeleton points are the base hero's) plus the small
 * UI atlas; the battle atlases then follow the same lazy path as base heroes.
 */
const skinLoads = new Map<string, Promise<boolean>>();
export function loadSkin(key: string): Promise<boolean> {
  let p = skinLoads.get(key);
  if (p) return p;
  const hero = key.split('@')[0];
  const base = SPRITES[hero];
  p = (async () => {
    if (!base) return false;
    try {
      const [lean, img] = await Promise.all([
        fetch(`/art/heroes/${key}.json`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); }),
        loadImage(`/art/heroes/${key}_ui.webp`),
      ]);
      const anims: SpriteMeta['anims'] = {};
      for (const [k, a] of Object.entries(base.anims)) anims[k] = { ...a, dirs: lean.anims[k] ?? a.dirs };
      const meta: SpriteMeta = { ...base, id: key, size: lean.size, portrait: lean.portrait, card: lean.card, splash: lean.splash, face: lean.face ?? base.face, anims };
      sheets.set(key, { meta, color: null, nrm: null, img });
      return true;
    } catch (err) {
      console.warn('skin failed to load', key, err);
      return false;
    }
  })();
  skinLoads.set(key, p);
  return p;
}

/** the sheet key to draw for a hero wearing `skin` (falls back to the base look until the skin is ready) */
export function skinKey(hero: string, skin: string | null | undefined): string {
  if (!skin || !GLC) return hero;
  if (sheets.has(skin)) return skin;
  void loadSkin(skin);
  return hero;
}

/**
 * Decode an atlas off the main thread straight into the layout WebGL wants (straight alpha), so the
 * upload is a plain copy. An <img> decodes premultiplied, and WebGL then un-premultiplies (and for the
 * RGB565 normals converts) every texel on the main thread: tens of ms per atlas on a phone.
 */
async function decodeAtlas(url: string): Promise<TexImageSource & { width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const blob = await fetch(url).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); });
      return await createImageBitmap(blob, { premultiplyAlpha: 'none' });
    } catch { /* fall back to <img> below */ }
  }
  return loadImage(url);
}

/**
 * GPU uploads are queued and done one texture per animation frame, so a new battle with ten unseen
 * heroes streams them in over a few frames instead of freezing on one long burst.
 */
const uploads: (() => void)[] = [];
let pumping = false;
function pump() {
  const job = uploads.shift();
  if (job) job();
  if (uploads.length) requestAnimationFrame(pump);
  else pumping = false;
}
function queueUpload(job: () => void) {
  uploads.push(job);
  if (!pumping) { pumping = true; requestAnimationFrame(pump); }
}

/** upload the battle atlases of these heroes (no-op for resident ones); resolves when all are ready */
export function ensureTex(ids: Iterable<string>): Promise<void> {
  const jobs: Promise<void>[] = [];
  for (const id of new Set(ids)) {
    const s = sheets.get(id);
    used.set(id, now());
    if (!s || s.color || !GLC) continue;
    let p = pending.get(id);
    if (!p && now() - (failedAt.get(id) ?? -1e9) < 5000) continue; // offline: retry every few seconds, not every frame
    if (!p) {
      const gl = GLC;
      p = Promise.all([decodeAtlas(`/art/heroes/${id}.webp`), decodeAtlas(`/art/heroes/${id}_n.webp`)])
        .then(([c, n]) => new Promise<void>((res) => {
          let color: Tex | null = null;
          queueUpload(() => { color = texFromImage(gl, c); });
          queueUpload(() => {
            s.nrm = texFromImage(gl, n, false, true);
            s.color = color;
            for (const im of [c, n]) if ('close' in im) (im as ImageBitmap).close();
            pending.delete(id);
            evict();
            res();
          });
        }))
        .catch((err) => {
          // a failed load must not wedge the hero forever: forget it so a later touch retries
          pending.delete(id);
          failedAt.set(id, now());
          console.warn('atlas failed to load', id, err);
        });
      pending.set(id, p);
    }
    jobs.push(p);
  }
  return Promise.all(jobs).then(() => undefined);
}

/** mark a hero as in use this frame (keeps its textures resident) and start its upload if needed */
export function touch(id: string): boolean {
  const s = sheets.get(id);
  if (!s) return false;
  used.set(id, now());
  if (!s.color) void ensureTex([id]);
  return !!s.color;
}

function evict() {
  const res = [...sheets.entries()].filter(([, s]) => s.color);
  if (res.length <= MAX_TEX || !GLC) return;
  res.sort((a, b) => (used.get(a[0]) ?? 0) - (used.get(b[0]) ?? 0));
  const t = now();
  for (const [id, s] of res.slice(0, res.length - MAX_TEX)) {
    if (t - (used.get(id) ?? 0) < KEEP_MS) continue;
    GLC.deleteTexture(s.color!.tex);
    GLC.deleteTexture(s.nrm!.tex);
    s.color = s.nrm = null;
  }
}

export function sheet(id: string): SpriteSheet {
  const s = sheets.get(id);
  if (!s) throw new Error('sheet not loaded: ' + id);
  return s;
}

export function hasSheet(id: string) {
  return sheets.has(id);
}

/**
 * Facing from a ground direction. Hand-drawn sheets have 8 true facings
 * (0=S 1=SE 2=E 3=NE 4=N 5=NW 6=W 7=SW); older baked sheets have 5 and
 * mirror the east ones for the west. `prev` adds hysteresis so a unit walking
 * along a sector boundary does not flicker between two facings.
 */
export function dirFor(fx: number, fz: number, n = 5, prev = -1): { d: number; flip: boolean } {
  // yaw: 0 = facing +z (toward viewer), 90 = +x
  const a0 = (Math.atan2(fx, fz) * 180) / Math.PI; // -180..180
  if (n === 8) {
    const a = (a0 + 360) % 360;
    if (prev >= 0) {
      const diff = Math.abs(((a - prev * 45 + 540) % 360) - 180);
      if (diff < 22.5 + 8) return { d: prev, flip: false };
    }
    return { d: Math.round(a / 45) % 8, flip: false };
  }
  const flip = a0 < 0;
  const d = Math.min(4, Math.round(Math.abs(a0) / 45));
  return { d, flip };
}

/** number of facings a sheet carries */
export const dirCount = (meta: SpriteMeta) => (meta.anims.idle ?? Object.values(meta.anims)[0]).dirs.length;

export function frameOf(meta: SpriteMeta, anim: string, d: number, t: number): FrameRect {
  const a = meta.anims[anim] ?? meta.anims.idle;
  const n = a.frames;
  let f: number;
  if (a.loop) f = Math.floor((((t % 1) + 1) % 1) * n) % n;
  else f = Math.min(n - 1, Math.max(0, Math.floor(t * n)));
  return a.dirs[d][f];
}
