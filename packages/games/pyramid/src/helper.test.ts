import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { DRAW } from './board';
import { pyramid } from './rules';
import { helper } from './ui/helper';

describe('first-time hints', () => {
  it('explains 13 first, then the pile', () => {
    const s = pyramid.setup({
      playerIds: ['a'],
      options: { boards: 1, passes: '3' },
      rng: createRng('707972616d6964707972616d69647079'),
      now: 0,
    } as Parameters<typeof pyramid.setup>[0]);
    const now = (state: typeof s) =>
      helper.now!(pyramid.getPlayerView(state, 'a'), 'a', pyramid.getTableView(state));
    expect(now(s)).toMatch(/add up to 13/);
    expect(now({ ...s, moves: { a: [[DRAW]] } })).toMatch(/turn over a card/);
  });
});
