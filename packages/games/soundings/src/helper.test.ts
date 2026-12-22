import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { soundings as game } from './rules';
import { helper } from './ui/helper';

it('keeps the puzzle tip short as play progresses', () => {
  const playerIds = ['a'];
  const rng = createRng(7);
  let s = game.setup({ playerIds, rng, now: 1000, options: game.defaultOptions(playerIds.length) });
  function check(active: string[] = game.waitingOn!(s)) {
    for (const id of playerIds) {
      const line = helper.now!(game.getPlayerView(s, id), id, game.getTableView(s));
      if (active.includes(id)) {
        expect(line).toMatch(/^.{1,100}$/);
      } else expect(line).toBeNull();
    }
  }
  const cell = game.getPlayerView(s, 'a').chart!.cells.indexOf(null);
  check();
  s = game.applyAction(s, 'a', { type: 'open', board: 0, cells: [cell] }, rng, 2000);
  check();
});
