import { createRng } from '@jackdaw/engine';
import { describe, expect, it } from 'vitest';
import { balance } from './rules';
import { helper } from './ui/helper';

describe('On Balance first-time helper', () => {
  it('guides non-judges to pick a card and returns null for the judge during play', () => {
    const ids = ['a', 'b', 'c'];
    const s = balance.setup({
      playerIds: ids,
      options: { target: '5', mode: 'judge', timer: 'off' },
      rng: createRng(3),
      now: 0,
    });
    const table = balance.getTableView(s);
    expect(helper.now!(balance.getPlayerView(s, 'a'), 'a', table)).toBeNull();
    expect(helper.now!(balance.getPlayerView(s, 'b'), 'b', table)).toMatch(/Pick a card/);
  });
});
