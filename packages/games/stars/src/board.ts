/**
 * Exact 121-hole Chinese Checkers star geometry in axial hex coordinates (q, r), with s = -q - r.
 * A hole lies in the star iff max(|q|, |r|, |s|) <= 8 and at least two axes satisfy |axis| <= 4.
 */

export interface Hole {
  index: number;
  q: number;
  r: number;
  s: number;
  /** Projected SVG coordinates centered on (0, 0) with unit pitch between neighbors. */
  x: number;
  y: number;
  /** Which triangle point (0..5) this hole belongs to, or -1 for the center hexagon. */
  point: number;
}

export const DIRS: readonly (readonly [number, number])[] = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

const SQRT3_2 = Math.sqrt(3) / 2;

export function pointOf(q: number, r: number, s: number): number {
  if (r > 4) return 0; // South
  if (s < -4) return 1; // Southeast
  if (q > 4) return 2; // Northeast
  if (r < -4) return 3; // North
  if (s > 4) return 4; // Northwest
  if (q < -4) return 5; // Southwest
  return -1;
}

export const OPPOSITE_POINT: readonly number[] = [3, 4, 5, 0, 1, 2];

/** Starting triangle points for valid player counts (5 is unsupported). */
export function seatsForCount(n: number): number[] | null {
  if (n === 2) return [0, 3];
  if (n === 3) return [0, 2, 4];
  if (n === 4) return [1, 2, 4, 5];
  if (n === 6) return [0, 1, 2, 3, 4, 5];
  return null;
}

/** Build the 121-hole star deterministically, ordered row by row from top to bottom. */
function buildStar(): {
  holes: Hole[];
  indexByKey: Map<string, number>;
  points: number[][];
  tips: { q: number; r: number; s: number; x: number; y: number }[];
} {
  const holes: Hole[] = [];
  const raw: { q: number; r: number; s: number; x: number; y: number; point: number }[] = [];
  for (let r = -8; r <= 8; r++) {
    for (let q = -8; q <= 8; q++) {
      const s = -q - r;
      const aq = Math.abs(q);
      const ar = Math.abs(r);
      const as = Math.abs(s);
      if (Math.max(aq, ar, as) <= 8 && Number(aq <= 4) + Number(ar <= 4) + Number(as <= 4) >= 2) {
        raw.push({
          q,
          r,
          s,
          x: q + r * 0.5,
          y: r * SQRT3_2,
          point: pointOf(q, r, s),
        });
      }
    }
  }
  const indexByKey = new Map<string, number>();
  const points: number[][] = [[], [], [], [], [], []];
  raw.forEach((h, index) => {
    holes.push({ ...h, index });
    indexByKey.set(`${h.q},${h.r}`, index);
    if (h.point >= 0) points[h.point]!.push(index);
  });

  // Outer tip hole of each triangle (distance 8 from center).
  const tips = points.map((ids) => {
    let best = holes[ids[0]!]!;
    let bestDist = -1;
    for (const id of ids) {
      const h = holes[id]!;
      const d = Math.hypot(h.x, h.y);
      if (d > bestDist) {
        bestDist = d;
        best = h;
      }
    }
    return { q: best.q, r: best.r, s: best.s, x: best.x, y: best.y };
  });

  return { holes, indexByKey, points, tips };
}

const STAR = buildStar();

export const HOLES: readonly Hole[] = STAR.holes;
export const HOLE_COUNT = STAR.holes.length;
export const POINTS: readonly (readonly number[])[] = STAR.points;
export const POINT_TIPS: readonly { q: number; r: number; s: number; x: number; y: number }[] =
  STAR.tips;

export const holeAt = (q: number, r: number): number => STAR.indexByKey.get(`${q},${r}`) ?? -1;

/**
 * Hex distance between two holes.
 */
export function hexDist(a: number, b: number): number {
  const ha = HOLES[a]!;
  const hb = HOLES[b]!;
  return Math.max(Math.abs(ha.q - hb.q), Math.abs(ha.r - hb.r), Math.abs(ha.s - hb.s));
}

/**
 * Returns every legal destination from `from` (single steps and chained hops), mapped to the
 * sequence of holes visited `[from, ..., to]`.
 */
export function reachableMoves(board: readonly number[], from: number): Map<number, number[]> {
  const paths = new Map<number, number[]>();
  const h0 = HOLES[from];
  if (!h0 || (board[from] ?? -1) < 0) return paths;

  // Single steps to adjacent empty holes.
  for (const [dq, dr] of DIRS) {
    const ni = holeAt(h0.q + dq, h0.r + dr);
    if (ni >= 0 && board[ni] === -1) {
      paths.set(ni, [from, ni]);
    }
  }

  // Chained hops (BFS over occupied adjacent holes -> empty landing holes).
  const queue: number[] = [from];
  const hopPath = new Map<number, number[]>([[from, [from]]]);
  while (queue.length > 0) {
    const cur = queue.shift()!;
    const hc = HOLES[cur]!;
    const curPath = hopPath.get(cur)!;
    for (const [dq, dr] of DIRS) {
      const mid = holeAt(hc.q + dq, hc.r + dr);
      if (mid < 0 || board[mid] === -1) continue;
      const land = holeAt(hc.q + dq * 2, hc.r + dr * 2);
      if (land < 0 || board[land] !== -1 || hopPath.has(land)) continue;
      const nextPath = [...curPath, land];
      hopPath.set(land, nextPath);
      if (!paths.has(land)) paths.set(land, nextPath);
      queue.push(land);
    }
  }

  return paths;
}

/** All legal moves for `seat` across all its marbles on the board. */
export interface LegalMove {
  from: number;
  to: number;
  path: number[];
}

export function allLegalMoves(board: readonly number[], seat: number): LegalMove[] {
  const moves: LegalMove[] = [];
  for (let i = 0; i < HOLE_COUNT; i++) {
    if (board[i] !== seat) continue;
    const reach = reachableMoves(board, i);
    for (const [to, path] of reach) {
      moves.push({ from: i, to, path });
    }
  }
  return moves;
}

/** Standard anti-blocking win check: target triangle full and at least one marble is this seat's. */
export function hasWon(board: readonly number[], seat: number, targetPoint: number): boolean {
  const target = POINTS[targetPoint]!;
  let own = 0;
  for (const idx of target) {
    const occ = board[idx] ?? -1;
    if (occ === -1) return false;
    if (occ === seat) own++;
  }
  return own > 0;
}

/** Count how many of `seat`'s marbles have reached its target triangle. */
export function countHome(board: readonly number[], seat: number, targetPoint: number): number {
  let count = 0;
  for (const idx of POINTS[targetPoint]!) {
    if (board[idx] === seat) count++;
  }
  return count;
}

/** Progress score toward the target tip (higher = further along). */
export function seatProgress(board: readonly number[], seat: number, targetPoint: number): number {
  const tip = POINT_TIPS[targetPoint]!;
  const homePoint = OPPOSITE_POINT[targetPoint]!;
  const homeTip = POINT_TIPS[homePoint]!;
  const maxDist = Math.hypot(tip.x - homeTip.x, tip.y - homeTip.y);
  let sum = 0;
  for (let i = 0; i < HOLE_COUNT; i++) {
    if (board[i] !== seat) continue;
    const h = HOLES[i]!;
    sum += maxDist - Math.hypot(tip.x - h.x, tip.y - h.y);
  }
  return sum;
}
