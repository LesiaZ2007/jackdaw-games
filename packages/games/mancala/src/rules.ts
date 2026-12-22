import { duel, requireMove, type Board } from '@jackdaw/boards';
import { z } from 'zod';
import { meta } from './meta';
import { choose } from './bot';
import { options, sow } from './sow';

export interface Mancala extends Board {
  /** Where the last hand of seeds fell, for the sowing to be drawn. */
  path: number[];
  took: number;
  again: boolean;
}
const schema = z.object({
  seeds: z.enum(['3', '4', '5']).describe('Seeds in each pit'),
  boards: z.enum(['1', '3', '5']).describe('Best of'),
});
const plural = (n: number) => n + (n === 1 ? ' seed' : ' seeds');

export const mancala = duel<Mancala, z.infer<typeof schema>>({
  meta,
  schema,
  defaults: { seeds: '4', boards: '1' },
  choose,
  series: (o) => Number(o.boards),
  measure: 'Seeds in store',
  values: ({ cells }) => [cells[6]!, cells[13]!],
  // The opening is an advantage, so the sides take turns to have it.
  start({ seeds }, round) {
    const cells = Array.from({ length: 14 }, (_, i) => (i % 7 === 6 ? 0 : Number(seeds)));
    return { cells, turn: round % 2 ? -1 : 1, path: [], took: 0, again: false };
  },
  play(p, a) {
    requireMove(a.type === 'move' && options(p.cells, p.turn).includes(a.to));
    const s = sow(p.cells, p.turn, a.to),
      [mine, theirs] = [s.cells[6]!, s.cells[13]!];
    const text =
      'Sowed ' +
      s.path.length +
      (s.took ? ' and captured ' + s.took : s.again ? ', then goes again' : '');
    return {
      p: {
        cells: s.cells,
        turn: s.again ? p.turn : -p.turn,
        path: s.path,
        took: s.took,
        again: s.again,
        last: { to: s.path.at(-1)!, from: a.to },
      },
      text,
      end: s.over
        ? {
            winner: Math.sign(mine - theirs),
            reason:
              mine === theirs
                ? plural(mine) + ' each'
                : Math.max(mine, theirs) + ' seeds to ' + Math.min(mine, theirs),
          }
        : undefined,
    };
  },
});
