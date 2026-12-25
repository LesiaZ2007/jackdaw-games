import { coord, type Board } from '@jackdaw/boards';

export const SIZE = 15;
export const CELLS = SIZE * SIZE;
export const TENGEN = 7 * SIZE + 7; // H8 (112)
/** Renju coordinates use A through O, including I. */
export const LETTERS = 'ABCDEFGHIJKLMNO';

export const AXES: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export type Opening = 'Free' | 'Pro' | 'Swap2';
export type SwapStage = 'play' | 'place3' | 'choose1' | 'place2b' | 'choose2';
export type Color = 1 | -1; // 1 = Black pearl, -1 = White pearl

export interface Renju extends Board {
  opening: Opening;
  showFouls: boolean;
  /** Which duel seat (+1 or -1) plays Black. Swappable in Swap2. */
  black: Color;
  swapStage: SwapStage;
  moves: number;
  passes: number;
  /** Counts of stones placed by seat index [seat0, seat1] or [Black, White] threats; tracks placed pearls for chart. */
  counts: [number, number];
  /** Indices of forbidden points for Black when Black is to move during regular play. */
  forbidden: number[];
  /** Five (or more for White) pearl indices forming the winning strand. */
  winLine?: number[];
  /** Current 4-in-a-row threat lines (arrays of 4 indices). */
  threats: number[][];
}

export const point = (i: number) => coord(i, SIZE, SIZE, LETTERS);
export const colOf = (i: number) => i % SIZE;
export const rowOf = (i: number) => Math.floor(i / SIZE);
export const inBounds = (x: number, y: number) => x >= 0 && x < SIZE && y >= 0 && y < SIZE;
export const idx = (x: number, y: number) => y * SIZE + x;

/** Parse algebraic coordinate like "H8" or "O15" into a cell index. */
export function parsePoint(label: string): number {
  const col = LETTERS.indexOf(label[0]!.toUpperCase());
  const rank = Number(label.slice(1));
  const row = SIZE - rank;
  if (col < 0 || !Number.isInteger(rank) || !inBounds(col, row)) {
    throw new Error(`Invalid Renju coordinate: ${label}`);
  }
  return idx(col, row);
}

/** Star points (hoshi) on a 15x15 Renju board: corners at D4/L4/D12/L12 plus H8. */
export const STAR_POINTS = [
  parsePoint('D12'),
  parsePoint('L12'),
  TENGEN,
  parsePoint('D4'),
  parsePoint('L4'),
];

/** Stone color to be placed next by a move action, or null during pure choice stage. */
export function nextColor(p: Renju): Color | null {
  switch (p.swapStage) {
    case 'play':
      return p.turn === p.black ? 1 : -1;
    case 'place3':
      return p.moves === 1 ? -1 : 1;
    case 'choose1':
      return -1;
    case 'place2b':
      return 1;
    case 'choose2':
      return null;
  }
}

/** Stone color belonging to a duel seat (+1 or -1). */
export function seatColor(p: Renju, side: number): Color {
  return side === p.black ? 1 : -1;
}

/** Check whether placing at cell `to` satisfies the opening placement bounds. */
export function openingAllows(p: Renju, to: number): boolean {
  if (!inBounds(colOf(to), rowOf(to)) || p.cells[to] !== 0) return false;
  if (p.opening !== 'Pro' || p.swapStage !== 'play') return true;
  const x = colOf(to);
  const y = rowOf(to);
  const dist = Math.max(Math.abs(x - 7), Math.abs(y - 7));
  if (p.moves === 0) return to === TENGEN;
  if (p.moves === 1) return dist <= 1;
  if (p.moves === 2) return dist >= 3;
  return true;
}

/** Human-readable opening hint for Pro moves 1-3 or Swap2 stages. */
export function openingPrompt(p: Renju): string | null {
  if (p.swapStage === 'place3') {
    const label = p.moves === 0 ? 'Black' : p.moves === 1 ? 'White' : 'Black';
    return `Place opening ${label} (${p.moves + 1}/3)`;
  }
  if (p.swapStage === 'choose1') return 'Pick a color, or place White then Black';
  if (p.swapStage === 'place2b') return 'Place the extra Black stone';
  if (p.swapStage === 'choose2') return 'Choose Black or White';
  if (p.opening === 'Pro') {
    if (p.moves === 0) return 'Opening: Black must play H8';
    if (p.moves === 1) return 'Opening: White inside G7–I9';
    if (p.moves === 2) return 'Opening: Black outside F6–J10';
  }
  return null;
}

/** Count Black and White stones currently on the board. */
export function stoneCounts(cells: number[]): [number, number] {
  let b = 0;
  let w = 0;
  for (const v of cells) {
    if (v === 1) b++;
    else if (v === -1) w++;
  }
  return [b, w];
}
