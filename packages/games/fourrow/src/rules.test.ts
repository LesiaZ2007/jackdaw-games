import { it, expect } from 'vitest';
import { createRng } from '@jackdaw/engine';
import { exercise } from '@jackdaw/boards/testing';
import { fourrow, connected } from './rules';
import { choose } from './bot';
const { act, start } = exercise(fourrow, (p, rng) => ({
  type: 'move',
  to: rng.pick(p.cells.slice(0, p.w).flatMap((v, i) => (v ? [] : [i]))),
}));
it('drops, blocks, scores and alternates the opener', () => {
  let s = start({ board: '8 × 7', bestOf: '3' });
  for (const to of [0, 1, 0, 1, 0]) s = act(s, { type: 'move', to });
  expect(choose(s.p, 'hard', createRng(4))).toEqual({ type: 'move', to: 0 });
  s = act(act(s, { type: 'move', to: 2 }), { type: 'move', to: 0 });
  expect(s.p.line).toHaveLength(4);
  expect(s.p.previous).toBe(50);
  expect(fourrow.partialResult!(s)?.winners).toEqual(['Wren']);
  const next = fourrow.onTimer!(s, 'round', createRng(2), 5200);
  expect(next.p.turn).toBe(-1);
  expect(fourrow.partialResult!(next)?.reveal).toMatchObject({ board: { p: s.p } });
});
it('requires five on the wide rack and never wraps rows', () => {
  const s = start({ board: '9 × 7 · five', bestOf: '1' });
  for (const i of [7, 8, 9, 10, 11]) s.p.cells[i] = 1;
  expect(connected(s.p, 8)).toEqual([]);
  for (const i of [0, 10, 20, 30, 40]) s.p.cells[i] = 1;
  expect(connected(s.p, 0)).toHaveLength(5);
});
