import { duel, requireMove, type Board } from '@jackdaw/boards';
import { z } from 'zod';
import { meta } from './meta';
import { choose } from './bot';
import { boardOf, lineOf, mark, options, type Position } from './boards';

export interface Ultimate extends Board, Position {
  /** The three small boards that won it. */
  line?: readonly number[];
  /** With no line, the most boards wins. */
  count: boolean;
}
const schema = z.object({
  tie: z.enum(['boards', 'draw']).describe('If nobody makes a line'),
  boards: z.enum(['1', '3', '5']).describe('Best of'),
});
const WHERE = [
  'top left',
  'top',
  'top right',
  'left',
  'middle',
  'right',
  'bottom left',
  'bottom',
  'bottom right',
];
export const owned = (won: number[], side: number) => won.filter((w) => w === side).length;

export const ultimate = duel<Ultimate, z.infer<typeof schema>>({
  meta,
  schema,
  defaults: { tie: 'boards', boards: '1' },
  choose,
  series: (o) => Number(o.boards),
  measure: 'Boards won',
  values: ({ won }) => [owned(won, 1), owned(won, -1)],
  start(o, round) {
    return {
      cells: Array<number>(81).fill(0),
      won: Array<number>(9).fill(0),
      target: -1,
      turn: round % 2 ? -1 : 1,
      count: o.tie === 'boards',
    };
  },
  play(p, a) {
    requireMove(a.type === 'move' && options(p).includes(a.to));
    const next = mark(p, p.turn, a.to),
      b = boardOf(a.to),
      line = lineOf(next.won, p.turn),
      [us, them] = [owned(next.won, 1), owned(next.won, -1)];
    const full = !line && !options(next).length;
    return {
      p: { ...p, ...next, turn: -p.turn, line, last: { to: a.to } },
      text:
        next.won[b] === p.turn
          ? 'Won the ' + WHERE[b] + ' board'
          : next.won[b]
            ? 'Filled the ' + WHERE[b] + ' board'
            : 'Played in the ' + WHERE[b] + ' board',
      end: line
        ? { winner: p.turn, reason: 'Three boards in a row' }
        : full
          ? {
              winner: p.count ? Math.sign(us - them) : 0,
              reason: us + ' boards to ' + them + ', no line',
            }
          : undefined,
    };
  },
});
