import { AXES, SIZE, colOf, idx, inBounds, rowOf, type Color } from './board';

export type BlackEval = 'legal' | 'win' | 'overline' | 'double-four' | 'double-three';

export function foulMessage(kind: Exclude<BlackEval, 'legal' | 'win'>): string {
  switch (kind) {
    case 'overline':
      return 'Forbidden for Black: overline (6 or more in a row).';
    case 'double-four':
      return 'Forbidden for Black: double-four (4-4).';
    case 'double-three':
      return 'Forbidden for Black: double-three (3-3).';
  }
}

export function foulShort(kind: Exclude<BlackEval, 'legal' | 'win'>): string {
  switch (kind) {
    case 'overline':
      return 'Overline';
    case 'double-four':
      return '4-4';
    case 'double-three':
      return '3-3';
  }
}

/**
 * Returns the contiguous run offsets [lo, hi] (inclusive) of `color` passing through (x, y)
 * along axis (dx, dy). Assumes cells[idx(x, y)] === color.
 */
function runBounds(
  cells: number[],
  x: number,
  y: number,
  dx: number,
  dy: number,
  color: Color,
): [number, number] {
  let lo = 0;
  while (
    inBounds(x + (lo - 1) * dx, y + (lo - 1) * dy) &&
    cells[idx(x + (lo - 1) * dx, y + (lo - 1) * dy)] === color
  ) {
    lo--;
  }
  let hi = 0;
  while (
    inBounds(x + (hi + 1) * dx, y + (hi + 1) * dy) &&
    cells[idx(x + (hi + 1) * dx, y + (hi + 1) * dy)] === color
  ) {
    hi++;
  }
  return [lo, hi];
}

/** Return winning line indices passing through `p` for `color`, or null if no win. */
export function findWinLine(cells: number[], p: number, color: Color): number[] | null {
  const x = colOf(p);
  const y = rowOf(p);
  if (cells[p] !== color) return null;
  for (const [dx, dy] of AXES) {
    const [lo, hi] = runBounds(cells, x, y, dx, dy, color);
    const len = hi - lo + 1;
    if (color === 1 ? len === 5 : len >= 5) {
      const line: number[] = [];
      for (let k = lo; k <= hi; k++) line.push(idx(x + k * dx, y + k * dy));
      return line;
    }
  }
  return null;
}

/** Check if placing `color` at empty cell `p` produces a winning line (exact 5 for Black, 5+ for White). */
export function isWinningMove(cells: number[], p: number, color: Color): boolean {
  if (cells[p] !== 0) return false;
  cells[p] = color;
  const win = findWinLine(cells, p, color) !== null;
  cells[p] = 0;
  return win;
}

/**
 * Count fours created by Black stone already placed at `p` along axis (dx, dy).
 * A single straight four (_ B B B B _) yields two completing cells at offset distance 5
 * with 4 Black stones strictly between them, and must count as 1 four (not 2).
 */
export function countFours(cells: number[], p: number, dx: number, dy: number): number {
  const x = colOf(p);
  const y = rowOf(p);
  const completing: number[] = [];
  for (let k = -4; k <= 4; k++) {
    if (k === 0) continue;
    const ex = x + k * dx;
    const ey = y + k * dy;
    if (!inBounds(ex, ey)) continue;
    const e = idx(ex, ey);
    if (cells[e] !== 0) continue;
    cells[e] = 1;
    const [lo, hi] = runBounds(cells, x, y, dx, dy, 1);
    cells[e] = 0;
    if (lo <= k && k <= hi && hi - lo + 1 === 5) {
      completing.push(k);
    }
  }
  if (completing.length === 0) return 0;
  if (completing.length === 1) return 1;
  if (completing.length === 2) {
    const a = completing[0]!;
    const b = completing[1]!;
    if (b - a === 5) {
      let allBlack = true;
      for (let k = a + 1; k < b; k++) {
        if (cells[idx(x + k * dx, y + k * dy)] !== 1) {
          allBlack = false;
          break;
        }
      }
      if (allBlack) return 1;
    }
  }
  return 2;
}

/**
 * Check whether Black stone already placed at `p` forms a true open three on axis (dx, dy).
 * Requires an empty cell `e` within ±4 steps such that placing Black at `e` creates a
 * straight four (_ B B B B _) containing both `p` and `e`, where both outer squares are
 * empty and unblocked from making exact 5, and `e` itself is not a forbidden Black move.
 */
function hasOpenThree(cells: number[], p: number, dx: number, dy: number): boolean {
  const x = colOf(p);
  const y = rowOf(p);
  for (let k = -4; k <= 4; k++) {
    if (k === 0) continue;
    const ex = x + k * dx;
    const ey = y + k * dy;
    if (!inBounds(ex, ey)) continue;
    const e = idx(ex, ey);
    if (cells[e] !== 0) continue;

    // Test whether placing Black at e creates a straight four containing both p and e.
    cells[e] = 1;
    const [lo, hi] = runBounds(cells, x, y, dx, dy, 1);
    const len = hi - lo + 1;
    let straightFour = false;
    if (lo <= k && k <= hi && len === 4) {
      const lx = x + (lo - 1) * dx;
      const ly = y + (lo - 1) * dy;
      const rx = x + (hi + 1) * dx;
      const ry = y + (hi + 1) * dy;
      if (
        inBounds(lx, ly) &&
        cells[idx(lx, ly)] === 0 &&
        inBounds(rx, ry) &&
        cells[idx(rx, ry)] === 0
      ) {
        const l2x = x + (lo - 2) * dx;
        const l2y = y + (lo - 2) * dy;
        const r2x = x + (hi + 2) * dx;
        const r2y = y + (hi + 2) * dy;
        const leftSafe = !inBounds(l2x, l2y) || cells[idx(l2x, l2y)] !== 1;
        const rightSafe = !inBounds(r2x, r2y) || cells[idx(r2x, r2y)] !== 1;
        if (leftSafe && rightSafe) straightFour = true;
      }
    }
    cells[e] = 0;

    if (!straightFour) continue;
    // Recursively verify completing the straight four at `e` is itself legal for Black.
    // Note `cells[p]` is already 1 and `cells[e]` is 0 before recursing.
    if (!isForbidden(cells, e)) return true;
  }
  return false;
}

/**
 * Evaluate placing a Black stone at empty cell `p` (mutates `cells` temporarily and restores it).
 * Evaluation order: exact-5 win -> overline -> double-four -> double-three -> legal.
 */
export function evalBlackMove(cells: number[], p: number): BlackEval {
  if (cells[p] !== 0) return 'overline';
  const x = colOf(p);
  const y = rowOf(p);
  cells[p] = 1;
  try {
    let overline = false;
    for (const [dx, dy] of AXES) {
      const [lo, hi] = runBounds(cells, x, y, dx, dy, 1);
      const len = hi - lo + 1;
      if (len === 5) return 'win';
      if (len >= 6) overline = true;
    }
    if (overline) return 'overline';

    let fours = 0;
    for (const [dx, dy] of AXES) {
      fours += countFours(cells, p, dx, dy);
      if (fours >= 2) return 'double-four';
    }

    let threes = 0;
    for (const [dx, dy] of AXES) {
      if (hasOpenThree(cells, p, dx, dy)) {
        threes++;
        if (threes >= 2) return 'double-three';
      }
    }
    return 'legal';
  } finally {
    cells[p] = 0;
  }
}

export function isForbidden(cells: number[], p: number): boolean {
  const res = evalBlackMove(cells, p);
  return res !== 'legal' && res !== 'win';
}

/** Compute all forbidden intersections for Black on the current board. */
export function findForbidden(cells: number[]): number[] {
  const out: number[] = [];
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (cells[i] === 0 && isForbidden(cells, i)) out.push(i);
  }
  return out;
}

/** Find all contiguous runs of exactly 4 stones of either color that still have an open winning end. */
export function findThreats(cells: number[]): number[][] {
  const out: number[][] = [];
  const seen = new Set<string>();
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const color = cells[idx(x, y)] as 0 | Color;
      if (color === 0) continue;
      for (const [dx, dy] of AXES) {
        const px = x - dx;
        const py = y - dy;
        if (inBounds(px, py) && cells[idx(px, py)] === color) continue;
        const [lo, hi] = runBounds(cells, x, y, dx, dy, color);
        const len = hi - lo + 1;
        if (len !== 4) continue;
        const lx = x + (lo - 1) * dx;
        const ly = y + (lo - 1) * dy;
        const rx = x + (hi + 1) * dx;
        const ry = y + (hi + 1) * dy;
        const canLeft =
          inBounds(lx, ly) &&
          cells[idx(lx, ly)] === 0 &&
          (color === -1 || !inBounds(lx - dx, ly - dy) || cells[idx(lx - dx, ly - dy)] !== 1);
        const canRight =
          inBounds(rx, ry) &&
          cells[idx(rx, ry)] === 0 &&
          (color === -1 || !inBounds(rx + dx, ry + dy) || cells[idx(rx + dx, ry + dy)] !== 1);
        if (!canLeft && !canRight) continue;
        const line: number[] = [];
        for (let k = lo; k <= hi; k++) line.push(idx(x + k * dx, y + k * dy));
        const key = `${line[0]}-${line[3]}`;
        if (!seen.has(key)) {
          seen.add(key);
          out.push(line);
        }
      }
    }
  }
  return out;
}

/** Check whether a cell participates in a four-in-a-row threat for quick UI or bot use. */
export function hasThreatAt(cells: number[], p: number, color: Color): boolean {
  const x = colOf(p);
  const y = rowOf(p);
  for (const [dx, dy] of AXES) {
    const [lo, hi] = runBounds(cells, x, y, dx, dy, color);
    if (hi - lo + 1 === 4) {
      const lx = x + (lo - 1) * dx;
      const ly = y + (lo - 1) * dy;
      const rx = x + (hi + 1) * dx;
      const ry = y + (hi + 1) * dy;
      if (
        (inBounds(lx, ly) && cells[idx(lx, ly)] === 0) ||
        (inBounds(rx, ry) && cells[idx(rx, ry)] === 0)
      ) {
        return true;
      }
    }
  }
  return false;
}
