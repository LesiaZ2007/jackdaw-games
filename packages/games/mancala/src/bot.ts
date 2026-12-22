import { deepen, type Action, type Board } from '@jackdaw/boards';
import type { BotLevel, Rng } from '@jackdaw/engine';
import { options, sow, storeOf } from './sow';

const lead = (cells: number[], side: number) => cells[storeOf(side)]! - cells[storeOf(-side)]!;

export function choose({ cells, turn }: Board, level: BotLevel, rng: Rng): Action {
  const all = options(cells, turn);
  if (level === 'easy' || (level === 'normal' && rng.next() < 0.2))
    return { type: 'move', to: rng.pick(all) };
  const to = deepen(
    all[0]!,
    level === 'hard' ? 12 : 3,
    level === 'hard' ? 9000 : 900,
    (depth, tick, prev) => {
      function solve(b: number[], side: number, d: number, alpha: number, beta: number): number {
        tick();
        if (!d) return lead(b, side);
        for (const i of options(b, side).reverse()) {
          const s = sow(b, side, i);
          const score = s.over
            ? lead(s.cells, side) * 4
            : s.again
              ? solve(s.cells, side, d - 1, alpha, beta)
              : -solve(s.cells, -side, d - 1, -beta, -alpha);
          if (score > alpha) alpha = score;
          if (alpha >= beta) break;
        }
        return alpha;
      }
      let best = -Infinity,
        pick = prev;
      for (const i of [prev, ...all.filter((x) => x !== prev)]) {
        const s = sow(cells, turn, i);
        const score = s.over
          ? lead(s.cells, turn) * 4
          : s.again
            ? solve(s.cells, turn, depth, best, 999)
            : -solve(s.cells, -turn, depth - 1, -999, -best);
        if (score > best) {
          best = score;
          pick = i;
        }
      }
      return pick;
    },
  );
  return { type: 'move', to };
}
