import { expect, it } from 'vitest';
import { createRng } from '@jackdaw/engine';
import { exercise } from '@jackdaw/boards/testing';
import { ultimate } from './rules';
import { choose } from './bot';
import { boardOf, mark, options, spotOf, squares } from './boards';

const { act, start } = exercise(ultimate, (p, rng) => ({ type: 'move', to: rng.pick(options(p)) }));
const at = (board: number, spot: number) => squares[board]![spot]!;

it('numbers boards and squares the same way', () => {
  expect(boardOf(40)).toBe(4);
  expect(spotOf(40)).toBe(4);
  expect([boardOf(80), spotOf(80), boardOf(8), spotOf(8)]).toEqual([8, 8, 2, 2]);
});
it('sends the next player to the matching board', () => {
  const s = act(start(), { type: 'move', to: at(4, 0) });
  expect(s.p.target).toBe(0);
  expect(() => act(s, { type: 'move', to: at(4, 1) })).toThrow();
  expect(act(s, { type: 'move', to: at(0, 5) }).p.target).toBe(5);
});
it('frees the choice when that board is finished', () => {
  let p = { cells: Array<number>(81).fill(0), won: Array<number>(9).fill(0), target: -1 };
  for (const spot of [0, 1]) p = mark(p, 1, at(3, spot));
  p = mark(p, 1, at(3, 2));
  expect(p.won[3]).toBe(1);
  p = mark(p, -1, at(5, 3));
  expect(p.target).toBe(-1);
  expect(options(p).some((i) => boardOf(i) === 3)).toBe(false);
});
it('wins with three boards in a row, and the bot takes it', () => {
  const s = start();
  s.p.won = [1, 1, 0, -1, 0, -1, 0, 0, 0];
  s.p.cells[at(2, 0)] = s.p.cells[at(2, 1)] = 1;
  s.p.target = 2;
  for (const level of ['normal', 'hard'] as const)
    expect(choose(s.p, level, createRng(3))).toEqual({ type: 'move', to: at(2, 2) });
  const end = act(s, { type: 'move', to: at(2, 2) });
  expect(end.rounds[0]).toEqual({ winner: 1, reason: 'Three boards in a row' });
  expect(end.p.line).toEqual([0, 1, 2]);
});
it('counts boards when nobody makes a line, unless that is a draw', () => {
  for (const tie of ['boards', 'draw'] as const) {
    const s = start({ tie, boards: '1' });
    s.p.won = [1, -1, 1, 1, -1, -1, -1, 1, 0];
    for (const spot of [0, 1, 2, 3, 4, 5, 6, 7])
      s.p.cells[at(8, spot)] = [1, -1, 1, 1, -1, -1, -1, 1][spot]!;
    s.p.target = 8;
    const end = act(s, { type: 'move', to: at(8, 8) });
    expect(end.p.won[8]).toBe(2);
    expect(end.rounds[0]!.winner).toBe(0);
  }
  const s = start();
  s.p.won = [1, -1, 1, 1, -1, -1, -1, 1, 0];
  s.p.cells[at(8, 0)] = s.p.cells[at(8, 4)] = 1;
  s.p.target = 8;
  expect(act(s, { type: 'move', to: at(8, 8) }).rounds[0]).toEqual({
    winner: 1,
    reason: '5 boards to 4, no line',
  });
});
