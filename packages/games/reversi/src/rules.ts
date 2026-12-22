import { coord, duel, requireMove, type Board } from '@jackdaw/boards';
import { z } from 'zod';
import { meta } from './meta';
import { choose } from './bot';
import { moves, place, count } from './disc';
export interface Reversi extends Board {
  hints: boolean;
  flips: number[];
  passed: boolean;
}
const schema = z.object({ hints: z.boolean().describe('Show legal moves') });
export const reversi = duel<Reversi, z.infer<typeof schema>>({
  meta,
  schema,
  defaults: { hints: true },
  choose,
  measure: 'Discs',
  values: count,
  start({ hints }) {
    const cells = Array<number>(64).fill(0);
    cells[27] = cells[36] = -1;
    cells[28] = cells[35] = 1;
    return { cells, hints, turn: 1, passed: false, flips: [] };
  },
  play(p, a) {
    requireMove(a.type === 'move');
    const m = moves(p.cells, p.turn).find((m) => m.to === a.to);
    requireMove(m);
    const cells = place(p.cells, p.turn, m),
      blocked = !moves(cells, -p.turn).length;
    const over = blocked && !moves(cells, p.turn).length,
      passed = blocked && !over;
    const [b, w] = count({ cells });
    return {
      p: {
        ...p,
        cells,
        turn: passed ? p.turn : -p.turn,
        flips: m.flips,
        last: { to: m.to },
        passed,
      },
      text:
        coord(m.to, 8) +
        ' · ' +
        m.flips.length +
        ' flipped' +
        (passed ? ' · ' + (p.turn === 1 ? 'White' : 'Black') + ' must pass' : ''),
      end: over ? { winner: Math.sign(b - w), reason: 'Black ' + b + ', White ' + w } : undefined,
    };
  },
});
