import type { BotLevel, Rng } from '@jackdaw/engine';
import { allLegalMoves, hasWon, HOLES, OPPOSITE_POINT, POINT_TIPS, type LegalMove } from './board';

/**
 * Heuristic evaluation for one seat after moving on the board.
 * Rewards advancing toward the target triangle tip, penalizes stragglers left behind in the home
 * triangle, and favors central alignment so marbles connect cleanly into hop chains.
 */
function scoreMoveState(
  board: readonly number[],
  seat: number,
  targetPoint: number,
  turnNumber: number,
): number {
  if (hasWon(board, seat, targetPoint)) return 1_000_000;
  const tip = POINT_TIPS[targetPoint]!;
  const homePoint = OPPOSITE_POINT[targetPoint]!;
  const homeTip = POINT_TIPS[homePoint]!;
  const axisX = tip.x - homeTip.x;
  const axisY = tip.y - homeTip.y;
  const axisLen = Math.hypot(axisX, axisY) || 1;
  const ux = axisX / axisLen;
  const uy = axisY / axisLen;

  let total = 0;
  let maxDist = 0;
  let inTarget = 0;
  let leftAtHome = 0;

  for (let i = 0; i < board.length; i++) {
    if (board[i] !== seat) continue;
    const h = HOLES[i]!;
    // Forward projection toward target tip (0 at home tip, ~13.85 at target tip).
    const proj = (h.x - homeTip.x) * ux + (h.y - homeTip.y) * uy;
    // Lateral deviation from center line (gentle centralization bonus).
    const lat = Math.abs((h.x - homeTip.x) * -uy + (h.y - homeTip.y) * ux);
    const distToTip = Math.hypot(tip.x - h.x, tip.y - h.y);
    if (distToTip > maxDist) maxDist = distToTip;
    if (h.point === targetPoint) inTarget++;
    if (h.point === homePoint) leftAtHome++;

    total += proj * 14 - lat * 1.4 - distToTip * 4.5;
  }

  // Discourage abandoning a single straggler far behind.
  total -= maxDist * 6.5;
  total += inTarget * 22;
  // Growing nudge to evacuate the home triangle cleanly after opening turns.
  if (turnNumber > 6) total -= leftAtHome * (turnNumber * 0.9);
  return total;
}

function applyTemp(board: readonly number[], from: number, to: number): number[] {
  const next = board.slice();
  next[to] = next[from]!;
  next[from] = -1;
  return next;
}

/**
 * Choose a legal move for a bot at Easy, Normal, or Hard strength.
 * Includes a mild anti-reversal guard so bots never stall or loop back and forth.
 */
export function chooseMove(params: {
  board: readonly number[];
  seat: number;
  targetPoint: number;
  turnNumber: number;
  lastMove?: { from: number; to: number } | null;
  level: BotLevel;
  rng: Rng;
}): LegalMove | null {
  const { board, seat, targetPoint, turnNumber, lastMove, level, rng } = params;
  const moves = allLegalMoves(board, seat);
  if (moves.length === 0) return null;

  const baseScore = scoreMoveState(board, seat, targetPoint, turnNumber);
  const scored = moves.map((move) => {
    const next = applyTemp(board, move.from, move.to);
    let score = scoreMoveState(next, seat, targetPoint, turnNumber);
    // Avoid immediate undo loops unless it actually wins.
    if (lastMove && move.from === lastMove.to && move.to === lastMove.from && score < 500_000) {
      score -= 180;
    }
    // Slight preference for longer chained hops when scores tie.
    score += Math.max(0, move.path.length - 2) * 0.8;
    // Tiny tie-breaker noise from injected rng so equal moves vary cleanly.
    score += rng.next() * 0.25;
    return { move, score, next, gain: score - baseScore };
  });

  scored.sort((a, b) => b.score - a.score);

  // Always take an immediate win.
  if (scored[0]!.score >= 500_000) return scored[0]!.move;

  if (level === 'easy') {
    const pool = Math.max(1, Math.min(scored.length, Math.ceil(scored.length * 0.32)));
    return scored[rng.int(pool)]!.move;
  }

  if (level === 'normal') {
    // Pick among the top 2 slightly close candidates occasionally for variety.
    if (scored.length > 1 && scored[0]!.score - scored[1]!.score < 2 && rng.next() < 0.22) {
      return scored[1]!.move;
    }
    return scored[0]!.move;
  }

  // Hard: 2-ply self-search over top 10 candidate moves (finds chained-hop setups and avoids dead ends).
  const shortlist = scored.slice(0, Math.min(10, scored.length));
  let best = shortlist[0]!;
  let bestTwoPly = -Infinity;
  for (const cand of shortlist) {
    const followUps = allLegalMoves(cand.next, seat);
    let bestFollow = cand.score;
    for (const f of followUps) {
      const b2 = applyTemp(cand.next, f.from, f.to);
      const s2 = scoreMoveState(b2, seat, targetPoint, turnNumber + 1);
      if (s2 > bestFollow) bestFollow = s2;
    }
    const combined = cand.score * 0.45 + bestFollow * 0.55;
    if (combined > bestTwoPly) {
      bestTwoPly = combined;
      best = cand;
    }
  }
  return best.move;
}
