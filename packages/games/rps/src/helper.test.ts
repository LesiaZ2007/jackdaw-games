import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { rps as game } from './rules';
import { helper } from './ui/helper';

it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b'];
  const rng = createRng(7);
  let s = game.setup({
    playerIds,
    rng,
    now: 1000,
    options: { ...game.defaultOptions(playerIds.length), rounds: 1 },
  });
  function check(active: string[] = game.waitingOn!(s)) {
    for (const id of playerIds) {
      const line = helper.now!(game.getPlayerView(s, id), id, game.getTableView(s));
      if (active.includes(id)) {
        expect(line).toMatch(/^.{1,100}$/);
      } else expect(line).toBeNull();
    }
  }
  check();
  for (const id of playerIds) {
    s = game.applyAction(s, id, { type: 'pick', pick: 'rock' }, rng, 1100);
    check();
  }
});
