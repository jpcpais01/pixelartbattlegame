/** [x, y, w, h, ox, oy]: atlas rect + offset of its top-left from the anchor (feet). */
export type FrameRect = [number, number, number, number, number, number];

export interface SpriteMeta {
  id: string;
  pitch: number;
  ppu: number;
  size: [number, number];
  anims: Record<string, { frames: number; loop: boolean; dirs: FrameRect[][]; pts: Record<string, [number, number]>[][] }>;
  portrait: FrameRect;
  splash: FrameRect;
}
