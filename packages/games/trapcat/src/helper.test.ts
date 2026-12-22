import { createRng } from '@jackdaw/engine';
import { expect, it } from 'vitest';
import { trapcat as game } from './rules';
import { helper } from './ui/helper';

it('guides each active player and stays quiet for the others', () => {
  const playerIds = ['a', 'b'];
  const rng = createRng(7);
  let s = game.setup({
    playerIds,
    rng,
    now: 1000,
    options: { ...game.defaultOptions(playerIds.length), mode: 'someone is the cat' },
  });
  function check(active: string[] = game.waitingOn!(s)) {
    for (const id of playerIds) {
      const line = helper.now!(game.getPlayerView(s, id), id, game.getTableView(s));
      if (active.includes(id)) {
        expect(line).toMatch(/^.{1,100}$/);
      } else expect(line).toBeNull();
    }
  }
  for (let i = 0; i < 4; i++) {
    check();
    const playerId = game.waitingOn!(s)[0];
    if (!playerId) break;
    const action = game.bot!({
      playerId,
      playerIds,
      view: game.getPlayerView(s, playerId),
      tableView: game.getTableView(s),
      rng,
      now: 1100 + i,
      level: 'normal',
    });
    expect(action).toBeTruthy();
    s = game.applyAction(s, playerId, action!, rng, 1100 + i);
  }
  check();
});
