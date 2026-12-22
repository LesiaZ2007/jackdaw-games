import { duel, requireMove } from '@jackdaw/boards';
import { z } from 'zod';
import { meta } from './meta';
import {
  type Chess,
  fen,
  canMate,
  shuffled,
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
export const clocks = [
  'No clock',
  'Bullet 1+0',
  'Blitz 3+2',
  'Blitz 5+0',
  'Rapid 10+5',
  'Classical 30+0',
] as const;
export const variants = ['Standard', 'Chess960'] as const;
const schema = z.object({ clock: z.enum(clocks), variant: z.enum(variants).optional() });
export const chess = duel<Chess, z.infer<typeof schema>>({
  meta,
  schema,
  defaults: { clock: 'No clock', variant: 'Standard' },
  clock: ({ clock }) => {
    if (clock === 'No clock') return [0, 0];
    const [minutes, seconds] = clock.split(' ')[1]!.split('+').map(Number);
    return [minutes! * 60000, seconds! * 1000];
  },
  start: ({ variant }, _round, rng) => ({
    ...(variant === 'Chess960' ? shuffled(rng.int(960)) : fen(start)),
    taken: '',
    check: false,
  }),
  key,
  choose,
  moveList: true,
  measure: 'Material',
  values: (p) =>
    [1, -1].map((s) => p.cells.reduce((a, v) => a + ([0, 1, 3, 3, 5, 9, 0][s * v] ?? 0), 0)),
  flag: (p) => ({
    winner: canMate(p, -p.turn) ? -p.turn : 0,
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
    const took = m.castle
      ? 0
      : p.cells[m.to] || (m.to === p.ep && p.cells[m.from] === p.turn ? -p.turn : 0);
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
      p: {
        ...q,
        last: { from: m.from, to: m.castle?.king ?? m.to },
        companion: m.castle && { from: m.castle.from, to: m.castle.to },
        taken: p.taken + (took ? figure(took) : ''),
        check,
      },
      text: notation(p, m, ms, !!took) + (mate ? '#' : check ? '+' : ''),
      key: k,
      end: reason ? { reason, winner: mate ? p.turn : 0 } : undefined,
    };
  },
});
