import type { BotLevel, Rng } from '@jackdaw/engine';
import { PIECE_BY_ID } from './pieces';
import {
  cellAt,
  findLegalMoves,
  getCornerAnchors,
  hasDiagNeighbor,
  hasOrthoNeighbor,
  type Blocks4Action,
  type Blocks4View,
  type LegalMove,
} from './rules';

/** Count how many new corner anchor squares this move would expose on the board. */
function evaluateMove(
  v: Blocks4View,
  seat: number,
  move: LegalMove,
  oppAnchors: Set<string>,
  level: BotLevel,
): number {
  const size = v.size;
  const center = (size - 1) / 2;
  const pieceSize = PIECE_BY_ID[move.pieceId]!.size;

  let score = pieceSize * 4.2;

  // Center proximity (especially early in the game)
  let distSum = 0;
  for (const [cx, cy] of move.cells) {
    distSum += Math.hypot(cx - center, cy - center);
  }
  const avgDist = distSum / move.cells.length;
  const progress = v.log.length / (v.ids.length * 14);
  const centerWeight = Math.max(0.1, 0.7 - progress * 0.6);
  score -= avgDist * centerWeight;

  // Estimate newly opened corners and blocked opponent corners.
  const placed = new Set(move.cells.map(([x, y]) => `${x},${y}`));
  const seenDiag = new Set<string>();
  let newCorners = 0;
  let blockedOpp = 0;

  for (const [cx, cy] of move.cells) {
    if (oppAnchors.has(`${cx},${cy}`)) blockedOpp++;
    for (const [dx, dy] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
      const key = `${nx},${ny}`;
      if (seenDiag.has(key) || placed.has(key)) continue;
      seenDiag.add(key);
      if (cellAt(v.board, size, nx, ny) !== -1) continue;
      // Verify it doesn't touch our stone orthogonally (existing or newly placed).
      let adjOrtho = hasOrthoNeighbor(v.board, size, nx, ny, seat);
      if (!adjOrtho) {
        for (const [ox, oy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const) {
          if (placed.has(`${nx + ox},${ny + oy}`)) {
            adjOrtho = true;
            break;
          }
        }
      }
      if (!adjOrtho && !hasDiagNeighbor(v.board, size, nx, ny, seat)) {
        newCorners++;
      }
    }
  }

  score += newCorners * (level === 'hard' ? 1.8 : 1.1);
  if (level === 'hard') {
    score += blockedOpp * 2.6;
  } else if (level === 'normal') {
    score += blockedOpp * 0.8;
  }

  // Slight preference for saving the single Unit piece for the very end.
  if (move.pieceId === 'I1' && (v.remaining[v.ids[seat]!]?.length ?? 0) > 2) {
    score -= 3;
  }
  return score;
}

export function chooseMove(
  v: Blocks4View,
  playerId: string,
  level: BotLevel,
  rng: Rng,
): Blocks4Action | null {
  if (v.over || v.turn !== playerId) return null;
  const seat = v.ids.indexOf(playerId);
  if (seat < 0) return null;

  const moves = findLegalMoves(v, seat, level === 'easy' ? 10 : level === 'normal' ? 18 : 28);
  if (moves.length === 0) return null;

  if (level === 'easy') {
    // Easy bot plays a random move, slightly biased toward larger pieces.
    const sorted = [...moves].sort(
      (a, b) => PIECE_BY_ID[b.pieceId]!.size - PIECE_BY_ID[a.pieceId]!.size,
    );
    const pool = sorted.slice(0, Math.max(1, Math.ceil(sorted.length * 0.6)));
    const pick = pool[rng.int(pool.length)]!;
    return {
      type: 'place',
      seq: v.seq,
      pieceId: pick.pieceId,
      rotation: pick.rotation,
      flipped: pick.flipped,
      x: pick.x,
      y: pick.y,
    };
  }

  // Gather opponent anchor squares so bots can block aggressively.
  const oppAnchors = new Set<string>();
  for (let i = 0; i < v.ids.length; i++) {
    if (i === seat) continue;
    const oid = v.ids[i]!;
    if (v.stuck[oid]) continue;
    const anchors = getCornerAnchors(v.board, v.size, i, v.starts[i]!, !!v.placedFirst[oid]);
    for (const [ax, ay] of anchors) oppAnchors.add(`${ax},${ay}`);
  }

  let best = moves[0]!;
  let bestScore = -Infinity;
  for (const m of moves) {
    const s = evaluateMove(v, seat, m, oppAnchors, level) + rng.int(100) / 1000;
    if (s > bestScore) {
      bestScore = s;
      best = m;
    }
  }

  return {
    type: 'place',
    seq: v.seq,
    pieceId: best.pieceId,
    rotation: best.rotation,
    flipped: best.flipped,
    x: best.x,
    y: best.y,
  };
}
