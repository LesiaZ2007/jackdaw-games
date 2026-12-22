import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { yacht as game } from './rules';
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
  for (let after = 0; after < 3; after++) {
    s = game.applyAction(s, 'a', { type: 'roll', round: s.round, after, keep: [] }, rng, 1200);
    check();
  }
  const playerId = 'a';
  const move = game.bot!({
    playerId,
    playerIds,
    view: game.getPlayerView(s, playerId),
    tableView: game.getTableView(s),
    rng,
    now: 1400,
    level: 'normal',
  })!;
  s = game.applyAction(s, playerId, move, rng, 1400);
  check();
});
