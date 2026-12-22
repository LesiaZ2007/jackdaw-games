import { coord, duel, requireMove, type Board } from '@jackdaw/boards';
import { z } from 'zod';
import { meta } from './meta';
import { choose } from './bot';
export interface Rack extends Board {
  w: number;
  h: number;
  target: number;
  line: number[];
  previous?: number;
}
export function landing(p: Rack, x: number) {
  for (let i = x + p.w * (p.h - 1); i >= 0; i -= p.w) if (!p.cells[i]) return i;
  return -1;
}
export function connected(p: Rack, t: number) {
  const { w, cells } = p;
  for (const step of [1, w, w + 1, w - 1]) {
    const line = [t];
    for (const d of [-step, step]) {
      for (let i = t + d; cells[i] === cells[t] && Math.abs((i % w) - ((i - d) % w)) <= 1; i += d)
        line.push(i);
    }
    if (line.length >= p.target) return line;
  }
  return [];
}
export const schema = z.object({
  board: z.enum(['7 × 6', '8 × 7', '9 × 7 · five']),
  bestOf: z.enum(['1', '3', '5']).describe('Best of'),
});
export const fourrow = duel<Rack, z.infer<typeof schema>>({
  meta,
  schema,
  defaults: { board: '7 × 6', bestOf: '1' },
  choose,
  series: (o) => Number(o.bestOf),
  measure: 'Discs on the board',
  values: (p) => [1, -1].map((s) => p.cells.filter((v) => v === s).length),
  start({ board }, round) {
    const w = parseInt(board),
      h = w === 7 ? 6 : 7;
    return {
      w,
      h,
      target: w === 9 ? 5 : 4,
      turn: round % 2 ? -1 : 1,
      cells: Array(w * h).fill(0),
      line: [],
    };
  },
  play(p, a) {
    requireMove(a.type === 'move' && a.to >= 0 && a.to < p.w);
    const to = landing(p, a.to);
    requireMove(to >= 0);
    const q = { ...p, cells: p.cells.slice(), last: { to }, previous: p.last?.to, turn: -p.turn };
    q.cells[to] = p.turn;
    q.line = connected(q, to);
    return {
      p: q,
      text: coord(to, p.w, p.h),
      end: q.line.length
        ? { winner: p.turn, reason: p.target + ' in a row' }
        : q.cells.every(Boolean)
          ? { winner: 0, reason: 'The board is full' }
          : undefined,
    };
  },
});
