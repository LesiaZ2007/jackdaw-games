import { deepen, type Action, type Board } from '@jackdaw/boards';
import type { BotLevel, Rng } from '@jackdaw/engine';
import { count, moves, place } from './disc';
const corners = [0, 7, 56, 63];
function weight(i: number, b: number[]) {
  if (corners.includes(i)) return 250;
  if (
    corners.some(
      (c) => !b[c] && Math.abs((i >> 3) - (c >> 3)) < 2 && Math.abs((i % 8) - (c % 8)) < 2,
    )
  )
    return -45;
  return i % 8 === 0 || i % 8 === 7 || i < 8 || i > 55 ? 10 : 0;
}
export function choose(p: Board, level: BotLevel, rng: Rng): Action {
  const ms = moves(p.cells, p.turn).sort((a, b) => weight(b.to, p.cells) - weight(a.to, p.cells));
  if (level === 'easy' || (level === 'normal' && rng.next() < 0.16))
    return { type: 'move', to: rng.pick(ms).to };
  const left = p.cells.filter((x) => !x).length;
  const exact = level === 'hard' && left <= 6;
  const best = deepen(
    ms[0]!,
    exact ? 1 : level === 'hard' ? Math.min(left, 10) : 2,
    level === 'hard' ? 1350 : 400,
    (depth, tick, prev) => {
      function solve(
        b: number[],
        s: number,
        d: number,
        alpha: number,
        beta: number,
        pass = false,
      ): number {
        tick();
        const options = moves(b, s);
        if (!options.length) {
          if (!pass && d > 0) return -solve(b, -s, d, -beta, -alpha, true);
          if (pass || !moves(b, -s).length) {
            const [black, white] = count({ cells: b });
            return (black - white) * s * 10000;
          }
        }
        if (!d)
          return (
            14 * (options.length - moves(b, -s).length) +
            b.reduce((sum, v, i) => sum + v * s * (weight(i, b) + 1), 0)
          );
        options.sort((a, c) => weight(c.to, b) - weight(a.to, b));
        for (const m of options) {
          alpha = Math.max(alpha, -solve(place(b, s, m), -s, d - 1, -beta, -alpha));
          if (alpha >= beta) break;
        }
        return alpha;
      }
      let high = -Infinity,
        choice = prev;
      for (const m of [prev, ...ms.filter((x) => x !== prev)]) {
        const score = -solve(
          place(p.cells, p.turn, m),
          -p.turn,
          (exact ? left : depth) - 1,
          -Infinity,
          -high,
        );
        if (score > high) {
          high = score;
          choice = m;
        }
      }
      return choice;
    },
  );
  return { type: 'move', to: best.to };
}
