import { duel, requireMove } from '@jackdaw/boards';
import { z } from 'zod';
import { meta } from './meta';
import {
  type Chess,
  fen,
  figure,
  inCheck,
  insufficient,
  key,
  legal,
  make,
  notation,
  start,
} from './position';
import { choose } from './bot';
const schema = z.object({ clock: z.enum(['None', '5', '10', '15+10']) });
export const chess = duel<Chess, z.infer<typeof schema>>({
  meta,
  schema,
  defaults: { clock: 'None' },
  clock: ({ clock }) => [
    clock === 'None' ? 0 : parseInt(clock) * 60000,
    clock === '15+10' ? 10000 : 0,
  ],
  start: () => ({ ...fen(start), taken: '', check: false }),
  key,
  choose,
  moveList: true,
  measure: 'Material',
  values: (p) =>
    [1, -1].map((s) => p.cells.reduce((a, v) => a + ([0, 1, 3, 3, 5, 9, 0][s * v] ?? 0), 0)),
  flag: (p) => ({
    winner:
      insufficient(p) || p.cells.every((v) => v * p.turn >= 0 || Math.abs(v) === 6) ? 0 : -p.turn,
    reason: 'Time ran out',
  }),
  play(p, a, keys) {
    requireMove(a.type === 'move');
    const ms = legal(p),
      m = ms.find((m) => m.to === a.to && m.from === a.from && m.promotion === a.promotion);
    requireMove(m);
    const q = make(p, m),
      replies = legal(q),
      check = inCheck(q),
      k = key(q, replies);
    const took = p.cells[m.to] || (m.to === p.ep && p.cells[m.from] === p.turn ? -p.turn : 0);
    const mate = check && !replies.length;
    const reason = mate
      ? 'Checkmate'
      : !replies.length
        ? 'Stalemate'
        : insufficient(q)
          ? 'Insufficient material'
          : q.quiet >= 100
            ? 'Fifty-move draw'
            : keys.filter((x) => x === k).length >= 2
              ? 'Threefold repetition'
              : '';
    return {
      p: { ...q, last: m, taken: p.taken + (took ? figure(took) : ''), check },
      text: notation(p, m, ms, !!took) + (mate ? '#' : check ? '+' : ''),
      key: k,
      end: reason ? { reason, winner: mate ? p.turn : 0 } : undefined,
    };
  },
});
