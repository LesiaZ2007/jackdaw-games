/**
 * All 21 free polyomino pieces (1 to 5 squares) for Cornerstones.
 * Every piece stores normalized [x, y] coordinates with min x = 0, min y = 0.
 */
export type Coord = readonly [x: number, y: number];

export interface PieceDef {
  id: string;
  name: string;
  size: 1 | 2 | 3 | 4 | 5;
  cells: readonly Coord[];
}

export const PIECES: readonly PieceDef[] = [
  // 1 square (1)
  { id: 'I1', name: 'Unit', size: 1, cells: [[0, 0]] },
  // 2 squares (1)
  {
    id: 'I2',
    name: 'Pair',
    size: 2,
    cells: [
      [0, 0],
      [1, 0],
    ],
  },
  // 3 squares (2)
  {
    id: 'I3',
    name: 'Bar 3',
    size: 3,
    cells: [
      [0, 0],
      [1, 0],
      [2, 0],
    ],
  },
  {
    id: 'V3',
    name: 'Corner 3',
    size: 3,
    cells: [
      [0, 0],
      [0, 1],
      [1, 1],
    ],
  },
  // 4 squares (5)
  {
    id: 'I4',
    name: 'Bar 4',
    size: 4,
    cells: [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ],
  },
  {
    id: 'O4',
    name: 'Block',
    size: 4,
    cells: [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
    ],
  },
  {
    id: 'T4',
    name: 'Tee 4',
    size: 4,
    cells: [
      [0, 0],
      [1, 0],
      [2, 0],
      [1, 1],
    ],
  },
  {
    id: 'L4',
    name: 'Ell 4',
    size: 4,
    cells: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
    ],
  },
  {
    id: 'Z4',
    name: 'Step 4',
    size: 4,
    cells: [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1],
    ],
  },
  // 5 squares (12)
  {
    id: 'I5',
    name: 'Bar 5',
    size: 5,
    cells: [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
      [4, 0],
    ],
  },
  {
    id: 'L5',
    name: 'Ell 5',
    size: 5,
    cells: [
      [0, 0],
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 3],
    ],
  },
  {
    id: 'Y5',
    name: 'Branch',
    size: 5,
    cells: [
      [0, 1],
      [1, 0],
      [1, 1],
      [1, 2],
      [1, 3],
    ],
  },
  {
    id: 'N5',
    name: 'Zig',
    size: 5,
    cells: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
      [1, 3],
    ],
  },
  {
    id: 'P5',
    name: 'Flag',
    size: 5,
    cells: [
      [0, 0],
      [1, 0],
      [0, 1],
      [1, 1],
      [0, 2],
    ],
  },
  {
    id: 'U5',
    name: 'Arch',
    size: 5,
    cells: [
      [0, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
  },
  {
    id: 'T5',
    name: 'Tee 5',
    size: 5,
    cells: [
      [0, 0],
      [1, 0],
      [2, 0],
      [1, 1],
      [1, 2],
    ],
  },
  {
    id: 'V5',
    name: 'Corner 5',
    size: 5,
    cells: [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 2],
      [2, 2],
    ],
  },
  {
    id: 'W5',
    name: 'Stair',
    size: 5,
    cells: [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
      [2, 2],
    ],
  },
  {
    id: 'X5',
    name: 'Cross',
    size: 5,
    cells: [
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1],
      [1, 2],
    ],
  },
  {
    id: 'Z5',
    name: 'Hook',
    size: 5,
    cells: [
      [0, 0],
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 2],
    ],
  },
  {
    id: 'F5',
    name: 'Knot',
    size: 5,
    cells: [
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
      [1, 2],
    ],
  },
];

export const PIECE_BY_ID: Record<string, PieceDef> = Object.fromEntries(
  PIECES.map((p) => [p.id, p]),
);

export const ALL_PIECE_IDS: readonly string[] = PIECES.map((p) => p.id);
export const TOTAL_SQUARES = PIECES.reduce((sum, p) => sum + p.size, 0); // 89

/** Normalize coordinates so minX = 0, minY = 0, sorted stably. */
export function normalizeCells(cells: readonly Coord[]): Coord[] {
  let minX = Infinity;
  let minY = Infinity;
  for (const [x, y] of cells) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
  }
  return cells
    .map(([x, y]) => [x - minX, y - minY] as const)
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/** Apply rotation (0..3 clockwise 90° steps) and optional horizontal flip. */
export function transformCells(
  cells: readonly Coord[],
  rotation: number,
  flipped: boolean,
): Coord[] {
  let pts: Coord[] = cells.map(([x, y]) => [flipped ? -x : x, y]);
  const r = ((rotation % 4) + 4) % 4;
  for (let i = 0; i < r; i++) {
    // 90° clockwise in screen coordinates (x right, y down): (x, y) -> (-y, x)
    pts = pts.map(([x, y]) => [-y, x]);
  }
  return normalizeCells(pts);
}

export function pieceBounds(cells: readonly Coord[]): { width: number; height: number } {
  let maxX = 0;
  let maxY = 0;
  for (const [x, y] of cells) {
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { width: maxX + 1, height: maxY + 1 };
}

export interface Orientation {
  rotation: 0 | 1 | 2 | 3;
  flipped: boolean;
  cells: readonly Coord[];
  width: number;
  height: number;
}

const ORIENTATION_CACHE = new Map<string, Orientation[]>();

/** All distinct orientations of a piece (1 to 8). */
export function uniqueOrientations(pieceId: string): Orientation[] {
  const cached = ORIENTATION_CACHE.get(pieceId);
  if (cached) return cached;
  const def = PIECE_BY_ID[pieceId];
  if (!def) return [];
  const seen = new Set<string>();
  const out: Orientation[] = [];
  for (const flipped of [false, true]) {
    for (const rotation of [0, 1, 2, 3] as const) {
      const cells = transformCells(def.cells, rotation, flipped);
      const key = cells.map(([x, y]) => `${x},${y}`).join(';');
      if (seen.has(key)) continue;
      seen.add(key);
      const { width, height } = pieceBounds(cells);
      out.push({ rotation, flipped, cells, width, height });
    }
  }
  ORIENTATION_CACHE.set(pieceId, out);
  return out;
}

/** The four inlaid stone identities, each with its own cut pattern. */
export const STONES = [
  { id: 'porphyry', name: 'Porphyry', pattern: 'diamond' },
  { id: 'serpentine', name: 'Serpentine', pattern: 'chevron' },
  { id: 'ochre', name: 'Ochre-grey', pattern: 'inlay' },
  { id: 'slate', name: 'Slate blue', pattern: 'ashlar' },
] as const;

export type StoneId = (typeof STONES)[number]['id'];
