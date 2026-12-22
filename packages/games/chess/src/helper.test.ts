import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { chess as game } from './rules';
import { helper } from './ui/helper';

it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b'];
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
  check();
  s = game.applyAction(s, game.waitingOn!(s)[0]!, { type: 'move', from: 52, to: 36 }, rng, 1200);
  check();
  s = game.applyAction(s, game.waitingOn!(s)[0]!, { type: 'draw' }, rng, 1300);
  check();
  s = game.applyAction(s, game.waitingOn!(s)[0]!, { type: 'decline' }, rng, 1400);
  check();
});
