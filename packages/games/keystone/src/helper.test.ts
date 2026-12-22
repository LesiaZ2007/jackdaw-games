import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { keystone as game } from './rules';
import { helper } from './ui/helper';

it('stops giving word tips when time runs out', () => {
  const playerIds = ['a'];
  const rng = createRng(7);
  let s = game.setup({ playerIds, rng, now: 1000, options: game.defaultOptions(playerIds.length) });
  function check(active: string[]) {
    for (const id of playerIds) {
      const line = helper.now!(game.getPlayerView(s, id), id, game.getTableView(s));
      if (active.includes(id)) {
        expect(line).toMatch(/^.{1,100}$/);
      } else expect(line).toBeNull();
    }
  }
  check(playerIds);
  const timer = game.nextTimer!(s)!;
  s = game.onTimer!(s, timer.id, rng, timer.at);
  check([]);
});
