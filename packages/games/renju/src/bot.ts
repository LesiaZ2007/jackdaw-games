import { deepen, type Action } from '@jackdaw/boards';
import type { BotLevel, Rng } from '@jackdaw/engine';
import {
  AXES,
  CELLS,
  SIZE,
  TENGEN,
  colOf,
  idx,
  inBounds,
  nextColor,
  openingAllows,
  rowOf,
  type Color,
  type Renju,
} from './board';
import { evalBlackMove, isForbidden, isWinningMove } from './fouls';

const WIN_SCORE = 1_000_000;

function isLegal(cells: number[], i: number, color: Color): boolean {
  if (cells[i] !== 0) return false;
  if (color === -1) return true;
  const ev = evalBlackMove(cells, i);
  return ev === 'legal' || ev === 'win';
}

/** Generate legal candidate cells within Chebyshev distance 2 of existing stones. */
function candidates(cells: number[], color: Color, p?: Renju): number[] {
  const occupied: number[] = [];
  for (let i = 0; i < CELLS; i++) {
    if (cells[i] !== 0) occupied.push(i);
  }
  if (occupied.length === 0) return [TENGEN];

  const mark = new Uint8Array(CELLS);
  const out: number[] = [];
  for (const s of occupied) {
    const sx = colOf(s);
    const sy = rowOf(s);
    for (let dy = -2; dy <= 2; dy++) {
      const y = sy + dy;
      if (y < 0 || y >= SIZE) continue;
      for (let dx = -2; dx <= 2; dx++) {
        const x = sx + dx;
        if (x < 0 || x >= SIZE) continue;
        const c = idx(x, y);
        if (mark[c] || cells[c] !== 0) continue;
        mark[c] = 1;
        if (p && !openingAllows(p, c)) continue;
        if (!isLegal(cells, c, color)) continue;
        out.push(c);
      }
    }
  }
  if (out.length === 0) {
    for (let i = 0; i < CELLS; i++) {
      if (cells[i] === 0 && (!p || openingAllows(p, i)) && isLegal(cells, i, color)) {
        out.push(i);
      }
    }
  }
  return out;
}

/** Evaluate a single cell's local pattern contribution for `color` (assumes cell is empty). */
function pointScore(cells: number[], i: number, color: Color): number {
  const x = colOf(i);
  const y = rowOf(i);
  let total = 0;
  let openThrees = 0;
  let fours = 0;
  const centerDist = Math.abs(x - 7) + Math.abs(y - 7);
  total += Math.max(0, 14 - centerDist);

  cells[i] = color;
  for (const [dx, dy] of AXES) {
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
    const len = hi - lo + 1;
    const lx = x + (lo - 1) * dx;
    const ly = y + (lo - 1) * dy;
    const rx = x + (hi + 1) * dx;
    const ry = y + (hi + 1) * dy;
    const openL = inBounds(lx, ly) && cells[idx(lx, ly)] === 0;
    const openR = inBounds(rx, ry) && cells[idx(rx, ry)] === 0;
    const openEnds = (openL ? 1 : 0) + (openR ? 1 : 0);

    if (color === 1 ? len === 5 : len >= 5) {
      total += WIN_SCORE;
    } else if (len === 4) {
      if (openEnds === 2) {
        total += 45_000;
        fours++;
      } else if (openEnds === 1) {
        total += 7_500;
        fours++;
      }
    } else if (len === 3) {
      if (openEnds === 2) {
        total += 3_600;
        openThrees++;
      } else if (openEnds === 1) {
        total += 420;
      }
    } else if (len === 2) {
      if (openEnds === 2) total += 260;
      else if (openEnds === 1) total += 40;
    } else if (len === 1 && openEnds === 2) {
      total += 12;
    }
  }
  cells[i] = 0;

  if (fours >= 2 || (fours >= 1 && openThrees >= 1)) total += 38_000;
  else if (openThrees >= 2 && color === -1) total += 24_000;
  return total;
}

/** Static board evaluation from `perspective`'s point of view. */
function evaluate(cells: number[], perspective: Color): number {
  let score = 0;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const c = cells[idx(x, y)] as 0 | Color;
      if (c === 0) continue;
      const sign = c === perspective ? 1 : -1;
      for (const [dx, dy] of AXES) {
        const px = x - dx;
        const py = y - dy;
        if (inBounds(px, py) && cells[idx(px, py)] === c) continue;
        let len = 0;
        while (
          inBounds(x + len * dx, y + len * dy) &&
          cells[idx(x + len * dx, y + len * dy)] === c
        ) {
          len++;
        }
        const openL = inBounds(px, py) && cells[idx(px, py)] === 0;
        const rx = x + len * dx;
        const ry = y + len * dy;
        const openR = inBounds(rx, ry) && cells[idx(rx, ry)] === 0;
        const ends = (openL ? 1 : 0) + (openR ? 1 : 0);
        if (c === 1 ? len === 5 : len >= 5) {
          score += sign * WIN_SCORE;
        } else if (len === 4) {
          score += sign * (ends === 2 ? 22_000 : ends === 1 ? 3_400 : 0);
        } else if (len === 3) {
          score += sign * (ends === 2 ? 1_800 : ends === 1 ? 210 : 0);
        } else if (len === 2) {
          score += sign * (ends === 2 ? 140 : ends === 1 ? 20 : 0);
        }
      }
      // Subtle center preference.
      score += sign * Math.max(0, 6 - (Math.abs(x - 7) + Math.abs(y - 7)) * 0.5);
    }
  }
  return score;
}

/** Order candidate moves by attack + defense heuristic score. */
function orderMoves(cells: number[], color: Color, list: number[], limit: number): number[] {
  const opp = -color as Color;
  const scored = list.map((i) => ({
    i,
    s: pointScore(cells, i, color) * 1.12 + pointScore(cells, i, opp),
  }));
  scored.sort((a, b) => b.s - a.s);
  return scored.slice(0, limit).map((x) => x.i);
}

/** Find immediate winning move for `color`, if one exists. */
function findImmediateWin(cells: number[], color: Color, list: number[]): number | undefined {
  for (const i of list) {
    if (isWinningMove(cells, i, color)) return i;
  }
  return undefined;
}

/** Check if placing `color` at `i` creates at least one legal four threat (returns its winning reply). */
function forcedFourReply(cells: number[], i: number, color: Color): number | null {
  const x = colOf(i);
  const y = rowOf(i);
  for (const [dx, dy] of AXES) {
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const ex = x + k * dx;
      const ey = y + k * dy;
      if (!inBounds(ex, ey)) continue;
      const e = idx(ex, ey);
      if (cells[e] !== 0) continue;
      if (isWinningMove(cells, e, color)) {
        if (color === -1 || !isForbidden(cells, e)) return e;
      }
    }
  }
  return null;
}

/** Shallow VCF (victory by continuous fours) search bounded by depth and clock/node tick. */
function searchVcf(
  cells: number[],
  color: Color,
  depth: number,
  tick: () => void,
): number | undefined {
  if (depth <= 0) return undefined;
  tick();
  const list = candidates(cells, color);
  const win = findImmediateWin(cells, color, list);
  if (win !== undefined) return win;
  if (depth === 1) return undefined;

  const opp = -color as Color;
  const ordered = orderMoves(cells, color, list, 10);
  for (const move of ordered) {
    tick();
    cells[move] = color;
    const reply = forcedFourReply(cells, move, color);
    if (reply === null) {
      cells[move] = 0;
      continue;
    }
    // Check if opponent has a winning reply already on this square; if not, force the block.
    if (isWinningMove(cells, reply, opp)) {
      cells[move] = 0;
      continue;
    }
    // If placing `move` creates a straight four (two winning cells), it wins immediately.
    let threats = 0;
    const mx = colOf(move);
    const my = rowOf(move);
    for (const [dx, dy] of AXES) {
      for (let k = -4; k <= 4; k++) {
        if (k === 0) continue;
        const ex = mx + k * dx;
        const ey = my + k * dy;
        if (!inBounds(ex, ey)) continue;
        const e = idx(ex, ey);
        if (cells[e] === 0 && isWinningMove(cells, e, color)) {
          threats++;
          if (threats >= 2) break;
        }
      }
      if (threats >= 2) break;
    }
    if (threats >= 2) {
      cells[move] = 0;
      return move;
    }

    cells[reply] = opp;
    const next = searchVcf(cells, color, depth - 1, tick);
    cells[reply] = 0;
    cells[move] = 0;
    if (next !== undefined) return move;
  }
  return undefined;
}

function negamax(
  cells: number[],
  color: Color,
  depth: number,
  alpha: number,
  beta: number,
  width: number,
  tick: () => void,
): number {
  tick();
  if (depth === 0) return evaluate(cells, color);
  const list = candidates(cells, color);
  if (list.length === 0) return 0;
  const win = findImmediateWin(cells, color, list);
  if (win !== undefined) return WIN_SCORE - (10 - depth);

  const ordered = orderMoves(cells, color, list, width);
  let best = -WIN_SCORE * 2;
  for (const m of ordered) {
    cells[m] = color;
    const score = -negamax(cells, -color as Color, depth - 1, -beta, -alpha, width, tick);
    cells[m] = 0;
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function chooseMoveForColor(p: Renju, color: Color, level: BotLevel, rng: Rng): Action {
  const cells = p.cells.slice();
  const list = candidates(cells, color, p);
  if (list.length === 0) return { type: 'pass' };

  // Immediate win is always taken.
  const winNow = findImmediateWin(cells, color, list);
  if (winNow !== undefined) return { type: 'move', to: winNow };

  // Check opponent immediate winning threats (on legal cells for us).
  const opp = -color as Color;
  const oppThreats = list.filter((i) => isWinningMove(cells, i, opp));
  if (oppThreats.length > 0) {
    if (level !== 'easy' || rng.next() < 0.7) {
      return { type: 'move', to: rng.pick(oppThreats) };
    }
  }

  if (level === 'easy') {
    const top = orderMoves(cells, color, list, 6);
    if (top.length === 0) return { type: 'pass' };
    // Weighted pick among top 6 with jitter.
    const weights = top.map((m, i) => ({ m, w: Math.max(1, 7 - i) + rng.next() * 2 }));
    const total = weights.reduce((a, b) => a + b.w, 0);
    let pick = rng.next() * total;
    for (const item of weights) {
      pick -= item.w;
      if (pick <= 0) return { type: 'move', to: item.m };
    }
    return { type: 'move', to: top[0]! };
  }

  if (level === 'normal') {
    // A search that runs out of time stops with its moves still on its board, so each gets a copy.
    // Shallow VCF (depth 4) capped within Normal budget.
    const vcfFallback: number | undefined = undefined;
    const vcfMove = deepen<number | undefined>(
      vcfFallback,
      1,
      1_200,
      (_d, tick) => searchVcf(p.cells.slice(), color, 4, tick),
      8,
    );
    if (vcfMove !== undefined) return { type: 'move', to: vcfMove };

    const top = orderMoves(cells, color, list, 12);
    const bestMove = deepen<number>(
      top[0]!,
      2,
      3_500,
      (depth, tick) => {
        let best = top[0]!;
        let bestScore = -WIN_SCORE * 2;
        for (const m of top) {
          cells[m] = color;
          const score =
            -negamax(cells, opp, depth - 1, -WIN_SCORE * 2, -bestScore, 10, tick) + rng.next() * 35;
          cells[m] = 0;
          if (score > bestScore) {
            bestScore = score;
            best = m;
          }
        }
        return best;
      },
      24,
    );
    return { type: 'move', to: bestMove };
  }

  // Hard: VCF (depth 6, 10 ms sub-budget) -> iterative deepening negamax (depth 3-5, 12k nodes, 40 ms cap).
  const vcfMove = deepen<number | undefined>(
    undefined,
    1,
    4_000,
    (_d, tick) => searchVcf(p.cells.slice(), color, 6, tick),
    10,
  );
  if (vcfMove !== undefined) return { type: 'move', to: vcfMove };

  const top = orderMoves(cells, color, list, 14);
  const bestMove = deepen<number>(
    top[0]!,
    5,
    12_000,
    (depth, tick) => {
      const width = depth >= 4 ? 10 : 12;
      let best = top[0]!;
      let bestScore = -WIN_SCORE * 2;
      for (const m of top) {
        cells[m] = color;
        const score = -negamax(cells, opp, depth - 1, -WIN_SCORE * 2, -bestScore, width, tick);
        cells[m] = 0;
        if (score > bestScore) {
          bestScore = score;
          best = m;
        }
      }
      return best;
    },
    35,
  );
  return { type: 'move', to: bestMove };
}

export function choose(p: Renju, level: BotLevel, rng: Rng): Action {
  if (p.swapStage === 'choose1') {
    const balance = evaluate(p.cells, 1);
    const threshold = level === 'easy' ? 40 : 160;
    if (balance > threshold) return { type: 'agree' }; // Take Black
    if (balance < -threshold) return { type: 'pass' }; // Take White
    // Otherwise add two stones (place White first).
    return chooseMoveForColor(p, -1, level, rng);
  }
  if (p.swapStage === 'choose2') {
    const balance = evaluate(p.cells, 1);
    return balance >= 0 ? { type: 'agree' } : { type: 'pass' };
  }
  const color = nextColor(p);
  if (color === null) return { type: 'agree' };
  return chooseMoveForColor(p, color, level, rng);
}
