/** Hex board geometry: 7 columns x 8 rows, pointy-top, odd rows shifted right ("odd-r"). */
export const COLS = 7;
export const ROWS = 8;
export const HEX_W = 1.1;
export const ROW_H = 0.953;
export const BENCH = 9;

export interface Cell {
  col: number;
  row: number;
}

export const cellKey = (col: number, row: number) => row * COLS + col;
export const keyCell = (k: number): Cell => ({ col: k % COLS, row: Math.floor(k / COLS) });

export function inBoard(col: number, row: number) {
  return col >= 0 && col < COLS && row >= 0 && row < ROWS;
}

export function hexX(col: number, row: number) {
  return (col + (row & 1) * 0.5 - 3.25) * HEX_W;
}
export function hexZ(row: number) {
  return (row - 3.5) * ROW_H;
}

function toCube(col: number, row: number): [number, number, number] {
  const x = col - (row - (row & 1)) / 2;
  const z = row;
  return [x, -x - z, z];
}

export function hexDist(c1: number, r1: number, c2: number, r2: number) {
  const a = toCube(c1, r1), b = toCube(c2, r2);
  return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
}

const EVEN = [[1, 0], [0, -1], [-1, -1], [-1, 0], [-1, 1], [0, 1]];
const ODD = [[1, 0], [1, -1], [0, -1], [-1, 0], [0, 1], [1, 1]];

export function neighbors(col: number, row: number): Cell[] {
  const d = row & 1 ? ODD : EVEN;
  const out: Cell[] = [];
  for (const [dc, dr] of d) {
    const c = col + dc, r = row + dr;
    if (inBoard(c, r)) out.push({ col: c, row: r });
  }
  return out;
}

/** cells within radius (inclusive) */
export function cellsInRadius(col: number, row: number, rad: number): Cell[] {
  const out: Cell[] = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (hexDist(col, row, c, r) <= rad) out.push({ col: c, row: r });
  return out;
}

/** nearest board cell to a world position */
export function nearestCell(x: number, z: number): Cell {
  let best = { col: 0, row: 0 }, bd = 1e9;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const dx = hexX(c, r) - x, dz = hexZ(r) - z;
    const d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = { col: c, row: r }; }
  }
  return best;
}

/** point-reflect a cell through the board centre (used to place the opponent's board on top) */
export const mirror = (c: Cell): Cell => ({ col: COLS - 1 - c.col, row: ROWS - 1 - c.row });

/** bench slot world position (player side, below the board) */
export function benchX(i: number) {
  return (i - (BENCH - 1) / 2) * 0.98;
}
export const BENCH_Z = hexZ(ROWS - 1) + 1.35;
