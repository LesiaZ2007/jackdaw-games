/**
 * Original 10×10 boustrophedon board layout for Snakes and Ladders.
 * Every ladder pairs a virtue at its base with its higher square; every snake pairs a vice at
 * its head with its lower square. Two snakes sit in the final row (squares 95 and 99), and no
 * two paths share endpoints or cross each other.
 */

export interface Jump {
  kind: 'ladder' | 'snake';
  from: number;
  to: number;
  label: string;
  /** Short interpretive note shown when a counter travels along this path. */
  note: string;
}

export const BOARD_SIZE = 10;
export const GOAL = 100;

export const LADDERS: readonly Jump[] = [
  { kind: 'ladder', from: 4, to: 25, label: 'Generosity', note: 'Open hands lift you early.' },
  {
    kind: 'ladder',
    from: 13,
    to: 46,
    label: 'Patience',
    note: 'Steady steps find the long climb.',
  },
  { kind: 'ladder', from: 21, to: 60, label: 'Humility', note: 'Lowly ground opens a clear path.' },
  {
    kind: 'ladder',
    from: 28,
    to: 49,
    label: 'Kindness',
    note: 'Goodwill carries you past the bends.',
  },
  { kind: 'ladder', from: 36, to: 57, label: 'Honesty', note: 'A straight path saves a row.' },
  { kind: 'ladder', from: 50, to: 69, label: 'Restraint', note: 'Measured steps rise cleanly.' },
  { kind: 'ladder', from: 71, to: 92, label: 'Wisdom', note: 'Clear sight reaches the final row.' },
  {
    kind: 'ladder',
    from: 78,
    to: 97,
    label: 'Devotion',
    note: 'Persistence brings the summit near.',
  },
];

export const SNAKES: readonly Jump[] = [
  { kind: 'snake', from: 32, to: 10, label: 'Impatience', note: 'Haste returns you to the start.' },
  { kind: 'snake', from: 43, to: 18, label: 'Envy', note: 'Watching rivals pulls you back.' },
  { kind: 'snake', from: 54, to: 34, label: 'Vanity', note: 'Empty praise drops two rows.' },
  { kind: 'snake', from: 66, to: 45, label: 'Greed', note: 'Grasping too fast loses the middle.' },
  { kind: 'snake', from: 73, to: 52, label: 'Anger', note: 'A hot step slides straight down.' },
  { kind: 'snake', from: 88, to: 67, label: 'Pride', note: 'Standing tall invites a fall.' },
  {
    kind: 'snake',
    from: 95,
    to: 75,
    label: 'Sloth',
    note: 'Easing up near the goal costs a bend.',
  },
  {
    kind: 'snake',
    from: 99,
    to: 61,
    label: 'Arrogance',
    note: 'One step short brings the deepest drop.',
  },
];

export const JUMPS: readonly Jump[] = [...LADDERS, ...SNAKES];

export const JUMP_BY_FROM: ReadonlyMap<number, Jump> = new Map(JUMPS.map((j) => [j.from, j]));

/** Square number (1..100) to grid coordinates: col 0..9 left→right, row 0..9 top→bottom. */
export function squareCoords(square: number): { row: number; col: number } {
  const i = Math.max(0, Math.min(GOAL - 1, square - 1));
  const fromBottom = Math.floor(i / BOARD_SIZE);
  const offset = i % BOARD_SIZE;
  const col = fromBottom % 2 === 0 ? offset : BOARD_SIZE - 1 - offset;
  return { row: BOARD_SIZE - 1 - fromBottom, col };
}

/** Center of a square in board coordinates (0..10 on both axes). */
export function squareCenter(square: number): { x: number; y: number } {
  const { row, col } = squareCoords(square);
  return { x: col + 0.5, y: row + 0.5 };
}

/** Square numbers arranged visually top-to-bottom, left-to-right (for rendering). */
export function boardCells(): number[] {
  const out: number[] = [];
  for (let row = 0; row < BOARD_SIZE; row++) {
    const fromBottom = BOARD_SIZE - 1 - row;
    for (let col = 0; col < BOARD_SIZE; col++) {
      const offset = fromBottom % 2 === 0 ? col : BOARD_SIZE - 1 - col;
      out.push(fromBottom * BOARD_SIZE + offset + 1);
    }
  }
  return out;
}
