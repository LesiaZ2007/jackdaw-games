import { deepen, type Action } from '@jackdaw/boards';
import type { BotLevel, Rng } from '@jackdaw/engine';
import { attacked, inCheck, legal, make, type Position, type Move } from './position';
const value = [0, 100, 320, 335, 500, 925, 20000];
const tables = value.map((v, piece) =>
  Array.from({ length: 64 }, (_, i) => {
    const y = i >> 3,
      x = i % 8,
      c = 7 - Math.abs(x - 3.5) - Math.abs(y - 3.5);
    return (
      v +
      [
        0,
        (6 - y) * 9 + c * 3,
        c * 10,
        c * 6,
        y === 1 ? 24 : c,
        c * 2,
        y === 7 && (x === 6 || x === 2) ? 38 : -c * 7,
      ][piece]!
    );
  }),
);
function evaluate(p: Position) {
  let total = 0;
  for (let i = 0; i < 64; i++) {
    const v = p.cells[i]!;
    if (v) total += Math.sign(v) * tables[Math.abs(v)]![v > 0 ? i : i ^ 56]!;
  }
  return p.turn * total;
}
function order(p: Position, m: Move) {
  return (
    (m.promotion ?? 0) * 2000 +
    (m.castle ? 0 : 10 * value[Math.abs(p.cells[m.to]!)]!) -
    value[Math.abs(p.cells[m.from]!)]!
  );
}
// Only count legal replies. A pinned attacker cannot take a queen.
export function looseQueen(q: Position) {
  return (
    q.cells.some((v, i) => v === -5 * q.turn && attacked(q.cells, i, q.turn)) &&
    legal(q, true).some((m) => q.cells[m.to] === -5 * q.turn)
  );
}
export function choose(p: Position, level: BotLevel, rng: Rng): Action {
  const moves = legal(p);
  if (level === 'easy') return { type: 'move', ...rng.pick(moves) };
  const roots = moves
    .map((m) => {
      const q = make(p, m);
      return { m, q, safe: !looseQueen(q), score: -evaluate(q) };
    })
    .sort((a, b) => b.score - a.score);
  const safe = roots.filter((x) => x.safe),
    pool = level === 'hard' && safe.length ? safe : roots;
  if (level === 'normal' && rng.next() < 0.18)
    return { type: 'move', ...rng.pick(pool.slice(0, 5)).m };
  const best = deepen(
    pool[0]!,
    level === 'hard' ? 6 : 2,
    level === 'hard' ? 900 : 250,
    (d, tick, prev) => {
      function search(
        q: Position,
        depth: number,
        alpha: number,
        beta: number,
        ply: number,
      ): number {
        tick();
        const check = inCheck(q);
        if (depth <= 0 && !check) {
          const stand = evaluate(q);
          if (stand >= beta || depth <= -4) return stand;
          alpha = Math.max(alpha, stand);
        }
        const ms = legal(q, depth <= 0 && !check);
        if (!ms.length) return check ? ply - 100000 : depth > 0 ? 0 : alpha;
        if (depth <= -5) return evaluate(q);
        ms.sort((a, b) => order(q, b) - order(q, a));
        for (const m of ms) {
          const score = -search(make(q, m), depth - 1, -beta, -alpha, ply + 1);
          if (score >= beta) return score;
          alpha = Math.max(score, alpha);
        }
        return alpha;
      }
      let high = -Infinity,
        choice = prev;
      for (const x of [prev, ...pool.filter((x) => x !== prev)]) {
        const score = -search(x.q, d - 1, -Infinity, -high, 1);
        if (score > high) {
          high = score;
          choice = x;
        }
      }
      return choice;
    },
    level === 'hard' ? 34 : 10,
  );
  return { type: 'move', ...best.m };
}
