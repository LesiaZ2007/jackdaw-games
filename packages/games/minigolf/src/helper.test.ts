import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { minigolf } from './rules';
import { helper } from './ui/helper';

describe('minigolf first-time helper', () => {
  it('guides the player on stroke 1, later strokes, and returns null when finished', () => {
    const s = minigolf.setup({
      playerIds: ['a', 'b'],
      options: { holes: '3' },
      rng: createRng(1),
      now: 0,
    });
    expect(helper.now!(s, 'a', s)).toMatch(/Drag back/);
    const done = {
      ...s,
      balls: { ...s.balls, a: { ...s.balls.a!, done: true, sunk: true, strokes: 2 } },
    };
    expect(helper.now!(done, 'a', done)).toBeNull();
    const mid = {
      ...s,
      balls: { ...s.balls, a: { ...s.balls.a!, strokes: 2 } },
    };
    expect(helper.now!(mid, 'a', mid)).toMatch(/Stroke 3 of 7/);
  });
});
