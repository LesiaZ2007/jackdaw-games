import { describe, expect, it } from 'vitest';
import type { BoardView, Mark, Volley } from '../rules';
import { rewind } from './shown';

const board = (marks: Record<number, Mark>, over: Partial<BoardView> = {}): BoardView => ({
  cells: Array.from({ length: 100 }, (_, i) => marks[i] ?? 'blank'),
  wrecks: [],
  afloat: 5,
  ready: true,
  ...over,
});
const wreck = { id: 'destroyer' as const, dir: 'h' as const, cells: [4, 5] };
const log: Volley[] = [
  { seq: 1, by: 'a', at: 'b', shots: [{ cell: 4, result: 'hit' }], sunk: [] },
  {
    seq: 2,
    by: 'a',
    at: 'b',
    shots: [{ cell: 5, result: 'sunk', ship: 'destroyer' }],
    sunk: [wreck],
  },
  { seq: 3, by: 'a', at: 'b', shots: [{ cell: 40, result: 'miss' }], sunk: [] },
];
const now = {
  a: board({}),
  b: board({ 4: 'sunk', 5: 'sunk', 40: 'miss' }, { wrecks: [wreck], afloat: 4 }),
};
const marked = (b: BoardView | undefined) =>
  Object.fromEntries((b?.cells ?? []).flatMap((m, i) => (m === 'blank' ? [] : [[i, m]])));

describe('rewind', () => {
  it('changes nothing once every shell has landed', () => {
    expect(rewind(now, log, 3)).toBe(now);
  });
  it('takes back a miss and keeps the wreck', () => {
    const b = rewind(now, log, 2).b;
    expect(marked(b)).toEqual({ 4: 'sunk', 5: 'sunk' });
    expect(b?.wrecks).toHaveLength(1);
  });
  it('raises a ship and leaves its earlier hits burning', () => {
    const b = rewind(now, log, 1).b;
    expect(marked(b)).toEqual({ 4: 'hit' });
    expect(b?.wrecks).toEqual([]);
    expect(b?.afloat).toBe(5);
  });
  it('clears the sea before the first shot, and leaves the view alone', () => {
    expect(marked(rewind(now, log, 0).b)).toEqual({});
    expect(marked(now.b)).toEqual({ 4: 'sunk', 5: 'sunk', 40: 'miss' });
  });
});
