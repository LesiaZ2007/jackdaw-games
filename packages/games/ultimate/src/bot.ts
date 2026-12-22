import { deepen, type Action, type Board } from '@jackdaw/boards';
import type { BotLevel, Rng } from '@jackdaw/engine';
import { LINES, lineOf, mark, options, squares, type Position } from './boards';

const place = [3, 2, 3, 2, 4, 2, 3, 2, 3];
/** Lines still winnable for each side, worth more the fuller they are. */
function lines(cells: number[]) {
  let score = 0;
  for (const [a, b, c] of LINES) {
    const row = [cells[a]!, cells[b]!, cells[c]!];
    if (row.includes(2)) continue;
    const us = row.filter((v) => v === 1).length,
      them = row.filter((v) => v === -1).length;
    if (us && !them) score += us * us;
    if (them && !us) score -= them * them;
  }
  return score;
}
function worth(p: Position) {
  let score = lines(p.won) * 24;
  for (let b = 0; b < 9; b++) {
    const w = p.won[b]!;
    if (w === 1 || w === -1) score += w * place[b]! * 9;
    else if (!w) score += lines(squares[b]!.map((i) => p.cells[i]!)) * place[b]! * 0.5;
  }
  return score;
}

export function choose(p: Board & Position, level: BotLevel, rng: Rng): Action {
  const all = options(p);
  const win = all.find((i) => lineOf(mark(p, p.turn, i).won, p.turn));
  if (win !== undefined && level !== 'easy') return { type: 'move', to: win };
  if (level === 'easy' || (level === 'normal' && rng.next() < 0.15))
    return { type: 'move', to: rng.pick(all) };
  const to = deepen(
    all[0]!,
    level === 'hard' ? 9 : 2,
    level === 'hard' ? 4000 : 500,
    (depth, tick, prev) => {
      function solve(q: Position, side: number, d: number, alpha: number, beta: number): number {
        tick();
        if (!d) return worth(q) * side;
        const next = options(q);
        if (!next.length) return 0;
        for (const i of next) {
          const m = mark(q, side, i);
          const score = lineOf(m.won, side) ? 9000 + d : -solve(m, -side, d - 1, -beta, -alpha);
          if (score > alpha) alpha = score;
          if (alpha >= beta) break;
        }
        return alpha;
      }
      let best = -Infinity,
        pick = prev;
      for (const i of [prev, ...all.filter((x) => x !== prev)]) {
        const score = -solve(mark(p, p.turn, i), -p.turn, depth - 1, -Infinity, -best);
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
