import { expect, it } from 'vitest';
import { createRng } from '@jackdaw/engine';
import { exercise } from '@jackdaw/boards/testing';
import { mancala } from './rules';
import { choose } from './bot';
import { options, sow } from './sow';

const { act, start } = exercise(mancala, (p, rng) => ({
  type: 'move',
  to: rng.pick(options(p.cells, p.turn)),
}));
const tray = (mine: number[], store: number, theirs: number[], other: number) => [
  ...mine,
  store,
  ...theirs,
  other,
];

it('goes again when the last seed lands in the store', () => {
  const s = act(start(), { type: 'move', to: 2 });
  expect(s.p.cells).toEqual(tray([4, 4, 0, 5, 5, 5], 1, [4, 4, 4, 4, 4, 4], 0));
  expect(s.p.turn).toBe(1);
  expect(act(s, { type: 'move', to: 0 }).p.turn).toBe(-1);
});
it('refuses an empty pit, a store and the other side', () => {
  const s = act(start(), { type: 'move', to: 2 });
  for (const to of [2, 6, 9, 13]) expect(() => act(s, { type: 'move', to })).toThrow();
});
it('captures across from an empty pit, and only when there is something there', () => {
  const full = sow(tray([1, 0, 0, 0, 0, 3], 0, [0, 0, 2, 0, 5, 0], 0), 1, 0);
  expect(full.took).toBe(6);
  expect(full.cells[6]).toBe(6);
  const bare = sow(tray([1, 0, 0, 0, 0, 3], 0, [0, 0, 2, 0, 0, 0], 0), 1, 0);
  expect(bare.took).toBe(0);
  expect(bare.cells[1]).toBe(1);
});
it('skips the other store on a long lap', () => {
  const s = sow(tray([0, 0, 0, 0, 0, 9], 0, [1, 1, 1, 1, 1, 1], 0), 1, 5);
  expect(s.cells[13]).toBe(0);
  expect(s.path.at(-1)).toBe(1);
});
it('ends when a side is empty and keeps every seed', () => {
  const s = sow(tray([0, 0, 0, 0, 0, 1], 20, [2, 2, 2, 2, 2, 2], 15), 1, 5);
  expect(s.over).toBe(true);
  expect(s.cells[6]).toBe(21);
  expect(s.cells[13]).toBe(27);
  let game = start();
  const rng = createRng(8);
  while (!game.pauseUntil) {
    game = act(game, { type: 'move', to: rng.pick(options(game.p.cells, game.p.turn)) });
    expect(game.p.cells.reduce((a, b) => a + b)).toBe(48);
  }
});
it('hard goes again first, then takes the big capture', () => {
  const cells = tray([1, 0, 0, 0, 0, 1], 5, [1, 0, 0, 0, 9, 0], 5);
  const free = choose({ cells, turn: 1 }, 'hard', createRng(1));
  expect(free).toEqual({ type: 'move', to: 5 });
  const next = sow(cells, 1, 5);
  expect(next.again).toBe(true);
  expect(choose({ cells: next.cells, turn: 1 }, 'hard', createRng(1))).toEqual({
    type: 'move',
    to: 0,
  });
});
