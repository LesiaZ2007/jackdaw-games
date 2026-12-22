import { it, expect } from 'vitest';
import { exercise } from '@jackdaw/boards/testing';
import { reversi } from './rules';
import { choose } from './bot';
import { createRng } from '@jackdaw/engine';
import { moves, count, place } from './disc';
const { act, start } = exercise(reversi, (p, rng) => ({
  type: 'move',
  to: rng.pick(moves(p.cells, p.turn)).to,
}));
it('offers four openings, then flips the bracket', () => {
  const s = start();
  expect(moves(s.p.cells, 1).map((m) => m.to)).toEqual([19, 26, 37, 44]);
  const q = act(s, { type: 'move', to: 19 });
  expect(count(q.p)).toEqual([4, 1]);
  expect(q.p.flips).toEqual([27]);
  expect(() => act(s, { type: 'move', to: 0 })).toThrow();
});
it('passes a blocked side and stops when neither can move', () => {
  const s = start();
  s.p.cells.fill(1);
  s.p.cells[0] = s.p.cells[7] = 0;
  s.p.cells[1] = s.p.cells[6] = -1;
  const q = act(s, { type: 'move', to: 0 });
  expect(q.p.passed).toBe(true);
  expect(q.p.turn).toBe(1);
  expect(act(q, { type: 'move', to: 7 }).rounds[0]?.winner).toBe(1);
});

it('finds the exact margin with five empty squares', () => {
  const rng = createRng(233);
  let s = start();
  while (s.p.cells.includes(0) && s.p.cells.filter((x) => !x).length > 5 && !s.pauseUntil)
    s = act(s, { type: 'move', to: rng.pick(moves(s.p.cells, s.p.turn)).to });
  function solve(cells: number[], side: number, passed = false): number {
    const options = moves(cells, side);
    if (!options.length)
      return passed ? side * cells.reduce((sum, x) => sum + x, 0) : -solve(cells, -side, true);
    return Math.max(...options.map((m) => -solve(place(cells, side, m), -side)));
  }
  const a = choose(s.p, 'hard', rng);
  if (a.type !== 'move') throw Error();
  const { cells, turn } = s.p;
  const best = moves(cells, turn).find((m) => m.to === a.to)!;
  expect(-solve(place(cells, turn, best), -turn)).toBe(solve(cells, turn));
});
