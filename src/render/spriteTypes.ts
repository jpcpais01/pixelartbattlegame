/** [x, y, w, h, ox, oy]: atlas rect + offset of its top-left from the anchor (feet). */
export type FrameRect = [number, number, number, number, number, number];

export interface SpriteMeta {
  id: string;
  pitch: number;
  ppu: number;
  /** run-cycle loops per world unit travelled (hand-drawn heroes) */
  runCycle?: number;
  size: [number, number];
  anims: Record<string, { frames: number; loop: boolean; dirs: FrameRect[][]; pts: Record<string, [number, number]>[][] }>;
  portrait: FrameRect;
  splash: FrameRect;
  /** idle SE frame for full-body cards (in the UI atlas, like portrait and splash) */
  card?: FrameRect;
  /** face square inside the portrait frame: [centre x, centre y, side] (from the rig's head mark) */
  face?: [number, number, number];
}
